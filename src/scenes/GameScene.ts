import * as Phaser from 'phaser';
import type { AppContext } from '../appContext';
import { calculateMatchRewards, type LevelUpRewardItem, type XpGainResult } from '../game/progression';
import { makeRng } from '../game/rng';
import { GameSession } from '../game/session';
import type { DeckShape, GridPos, PlacementResult, PowerUpId } from '../game/types';
import {
  ensureVfxTextures,
  playBombThrowAndExplode,
  playHammerStrike,
  playLineClearExplosion,
  playRotateDeckFx,
  playSwapDeckFx,
  spawnFuseSparks,
} from '../game/vfx';
import { seedFrom } from '../hook';
import { getSafeTopLogicalPx } from '../services/pwa';
import {
  createCasualCard,
  createGuiButton9Slice,
  createGuiRibbon9Slice,
  createHudPill,
  GUI_FONT,
} from '../ui/guiHelpers';

const LOGICAL_W = 720;
const CONTENT_W = 664;
const CONTENT_LEFT = (LOGICAL_W - CONTENT_W) / 2; // 28
const BOARD_MAX_PX = 624;
const DECK_SLOT_XS = [115, 279, 443];
const HOLD_X = 620;
const DRAG_VERTICAL_OFFSET = 130;
const FONT = GUI_FONT;

const POWER_META: Array<{ id: PowerUpId; label: string; icon: string; color: number }> = [
  { id: 'rotate', label: 'GIRAR', icon: 'guiPictoRefresh', color: 0x38bdf8 },
  { id: 'swap', label: 'TROCAR', icon: 'guiIconEnergy', color: 0xa855f7 },
  { id: 'bomb', label: 'BOMBA', icon: 'guiIconBomb', color: 0xef4444 },
  { id: 'hammer', label: 'MARTELO', icon: 'guiIconHammer', color: 0xf59e0b },
];

/**
 * Main Gameplay Scene supporting 4 modes (Classic, GemsOut, TimeAttack, StarHunter),
 * 3 deck slots + Hold slot, 4 power-ups, Pause with confirmation, and Game Over/Revive.
 */
export class GameScene extends Phaser.Scene {
  private readonly ctx: AppContext;
  private session!: GameSession;

  private cellSize = 73;
  private boardLeft = 68;
  private boardTop = 213;
  private boardCenterY = 528;
  private headerTopY = 8;
  private stripY = 178;
  private deckY = 944;
  private powerY = 1152;
  private safeTop = 0;

  private cellSprites: Array<Array<{ block: Phaser.GameObjects.Image | null; bonus: Phaser.GameObjects.Image | null }>> = [];
  private previewSprites: Phaser.GameObjects.Image[] = [];
  private lineHighlightRects: Phaser.GameObjects.Rectangle[] = [];
  private deckContainers: Array<Phaser.GameObjects.Container | null> = [null, null, null];
  private holdContainer: Phaser.GameObjects.Container | null = null;
  private holdHighlightRect: Phaser.GameObjects.Graphics | null = null;
  private isHoveringHold = false;
  private pressedPowerId: PowerUpId | null = null;
  private dragContainer: Phaser.GameObjects.Container | null = null;
  private draggingSource: { type: 'deck'; slot: number } | { type: 'hold' } | null = null;
  private hoverOrigin: GridPos | null = null;
  private activeTargetPower: 'bomb' | 'hammer' | null = null;
  private draggingPower: 'bomb' | 'hammer' | null = null;
  private powerDragMoved = false;
  private powerDragStartX = 0;
  private powerDragStartY = 0;
  private powerAnimBusy = false;
  private powerCursorContainer: Phaser.GameObjects.Container | null = null;
  private powerCursorFlame: Phaser.GameObjects.Image | null = null;
  private powerCursorTween: Phaser.Tweens.Tween | null = null;
  private powerAreaGraphics: Phaser.GameObjects.Graphics | null = null;
  private highlightedTargetCells: GridPos[] = [];
  private powerHoverCell: GridPos | null = null;
  private fuseSparkAccum = 0;
  private targetHintText: Phaser.GameObjects.Text | null = null;

  private scoreText!: Phaser.GameObjects.Text;
  private barFillSlice: Phaser.GameObjects.NineSlice | null = null;
  private barFillScale = 1;
  private barTrackLeft = 0;
  private barTrackW = 480;
  private barCenterText: Phaser.GameObjects.Text | null = null;
  private starMarkerContainer: Phaser.GameObjects.Container | null = null;
  private starMarkerText: Phaser.GameObjects.Text | null = null;
  private starTargetText: Phaser.GameObjects.Text | null = null;
  private targetTextNodes: Map<string, Phaser.GameObjects.Text> = new Map();
  private targetContainer!: Phaser.GameObjects.Container;
  private powerBarContainer!: Phaser.GameObjects.Container;
  private boardOutline!: Phaser.GameObjects.Graphics;

  private popupContainer: Phaser.GameObjects.Container | null = null;
  private countdownTimer: Phaser.Time.TimerEvent | null = null;
  private matchRewardGranted = false;
  private timeAccum = 0;

  constructor(ctx: AppContext) {
    super('Game');
    this.ctx = ctx;
  }

  create(): void {
    const { width, height } = this.scale;
    const { mode, levelNumber } = this.ctx.launchParams;
    const { levels, storage, config } = this.ctx;

    const bgIndex = 1 + ((levelNumber - 1) % 5);
    const bgImg = this.add.image(width / 2, height / 2, `bg${bgIndex}`);
    bgImg.setScale(Math.max(width / Math.max(1, bgImg.width), height / Math.max(1, bgImg.height)));

    const isGems = mode === 'GemsOut' || mode === 'Adventure';
    const levelDef = isGems ? levels.getLevelByNumber(levelNumber) : levels.getClassicLevel();
    const colorIds = this.ctx.items.filter(i => i.id > 0).map(i => i.id);
    const rng = makeRng(seedFrom(config.seed) + (isGems ? levelNumber * 31 : 0));

    this.activeTargetPower = null;
    this.draggingPower = null;
    this.powerAnimBusy = false;
    this.matchRewardGranted = false;
    this.powerHoverCell = null;
    this.highlightedTargetCells = [];
    this.timeAccum = 0;
    this.fuseSparkAccum = 0;
    ensureVfxTextures(this);

    this.session = new GameSession({
      mode,
      level: levelDef,
      levelNumber,
      shapes: levels.getAllShapes(),
      colorItemIds: colorIds,
      config,
      rng,
      singleColorMode: false,
      isTutorial: false,
      classicRestore: mode === 'Classic' ? storage.snapshot.classicSave : null,
    });
    this.session.startPlaying();

    this.computeBoardMetrics();
    this.createHud();
    this.createBoardVisuals();
    this.syncBoardVisuals();
    this.rebuildDeckAndHoldVisuals();
    this.powerBarContainer = this.add.container(0, 0);
    this.rebuildPowerBar();
    this.setupDragInput();

    this.events.once('shutdown', () => {
      this.persistClassicIfPlaying();
    });
  }

  update(_time: number, delta: number): void {
    if (this.session.mode === 'TimeAttack' && this.session.phase === 'Playing') {
      this.timeAccum += delta / 1000;
      if (this.timeAccum >= 0.25) {
        const step = this.timeAccum;
        this.timeAccum = 0;
        const expired = this.session.tickTime(step);
        this.refreshModeIndicators();
        if (expired) {
          this.showPreFailedPopup();
        }
      }
    }

    // Animate lit bomb fuse flame & sparks while holding/aiming the bomb
    if (this.activeTargetPower === 'bomb' && this.powerCursorContainer && this.powerCursorContainer.visible) {
      if (this.powerCursorFlame) {
        this.powerCursorFlame.setScale(0.75 + Math.random() * 0.45);
        this.powerCursorFlame.setAngle(Phaser.Math.Between(-25, 25));
      }
      this.fuseSparkAccum += delta;
      if (this.fuseSparkAccum >= 55) {
        this.fuseSparkAccum = 0;
        spawnFuseSparks(this, this.powerCursorContainer.x + 15, this.powerCursorContainer.y - 34, 1);
      }
    }
  }

  private computeBoardMetrics(): void {
    const h = this.scale.height;
    this.safeTop = getSafeTopLogicalPx();

    const availH = Math.max(1160, h - this.safeTop);

    const headerH = 104;
    const gapHeaderToStrip = 18;
    const stripH = 78;
    const gapStripToBoard = 22;
    const framePad = 44; // 20px top + 24px bottom
    const gapBoardToDeck = 24;
    const deckH = 168;
    const gapDeckToPower = 24;
    const powerH = 128;

    const fixedChromeH =
      headerH + gapHeaderToStrip + stripH + gapStripToBoard + framePad + gapBoardToDeck + deckH + gapDeckToPower + powerH;
    const maxBoardForHeight = availH - fixedChromeH - 24;
    const targetBoardPx = Math.min(BOARD_MAX_PX, Math.max(512, maxBoardForHeight));

    const maxDim = Math.max(this.session.board.rows, this.session.board.columns);
    this.cellSize = Math.floor(targetBoardPx / maxDim);
    const boardW = this.cellSize * this.session.board.columns;
    const boardH = this.cellSize * this.session.board.rows;

    // Center the ENTIRE gameplay stack vertically in the usable screen area
    const totalStackH = fixedChromeH + boardH;
    const stackTop = Math.floor(this.safeTop + Math.max(8, (availH - totalStackH) / 2));

    this.headerTopY = stackTop;
    this.stripY = Math.floor(stackTop + headerH + gapHeaderToStrip + stripH / 2);
    this.boardLeft = Math.floor((LOGICAL_W - boardW) / 2);
    this.boardTop = Math.floor(stackTop + headerH + gapHeaderToStrip + stripH + gapStripToBoard + 20);
    this.boardCenterY = Math.floor(this.boardTop + boardH / 2);
    this.deckY = Math.floor(this.boardTop + boardH + 24 + gapBoardToDeck + deckH / 2);
    this.powerY = Math.floor(this.deckY + deckH / 2 + gapDeckToPower + powerH / 2);
  }

  private getModeTitle(): string {
    switch (this.session.mode) {
      case 'GemsOut':
      case 'Adventure':
        return 'GEMS OUT';
      case 'TimeAttack':
        return 'TIME ATTACK';
      case 'StarHunter':
        return 'STAR HUNTER';
      default:
        return 'CLÁSSICO';
    }
  }

  private createHud(): void {
    const { audio } = this.ctx;
    const isGems = this.session.isGemsOutMode;

    // Reset dynamic bar refs on scene restart
    this.barFillSlice = null;
    this.barCenterText = null;
    this.starMarkerContainer = null;
    this.starMarkerText = null;
    this.starTargetText = null;

    // Smooth camera/notch top fade with no UI content inside the Dynamic Island area
    if (this.safeTop > 0) {
      const topFade = this.add.graphics().setDepth(15);
      topFade.fillGradientStyle(0x030b1c, 0x030b1c, 0x061b40, 0x061b40, 0.96, 0.96, 0, 0);
      topFade.fillRect(0, 0, LOGICAL_W, this.safeTop + 24);
    }

    // --- 1. TOP SCORE / LEVEL HEADER PANEL (aligned to CONTENT_W = 664) ---
    const hdrTop = this.headerTopY;
    const panelW = CONTENT_W;
    const panelY = hdrTop + 58;
    createCasualCard(this, LOGICAL_W / 2, panelY, panelW, 92, 20, 0x0e44a3, 0x081a3d, 0.98);

    // Top notch badge ("PONTUAÇÃO" or "GEMS OUT")
    const notchG = this.add.graphics();
    notchG.fillStyle(0x0e44a3, 1);
    notchG.fillRoundedRect(LOGICAL_W / 2 - 98, hdrTop, 196, 30, 12);
    notchG.lineStyle(2.5, 0x081a3d, 1);
    notchG.strokeRoundedRect(LOGICAL_W / 2 - 98, hdrTop, 196, 30, 12);

    this.add
      .text(LOGICAL_W / 2, hdrTop + 15, isGems ? 'GEMS OUT' : 'PONTUAÇÃO', {
        fontFamily: FONT,
        fontSize: '18px',
        color: '#ffb020',
        stroke: '#07142b',
        strokeThickness: 5,
        resolution: 2,
      })
      .setOrigin(0.5);

    // Decorative side diamonds flanking the main value
    for (const dx of [-155, 155]) {
      const d = this.add.rectangle(LOGICAL_W / 2 + dx, hdrTop + 62, 18, 18, 0x60a5fa, 1).setAngle(45);
      d.setStrokeStyle(2, 0x07142b, 1);
    }

    // Main centered value (Score or LV X)
    this.scoreText = this.add
      .text(LOGICAL_W / 2, hdrTop + 63, isGems ? `LV ${this.session.levelNumber}` : `${this.session.scoreTracker.score}`, {
        fontFamily: FONT,
        fontSize: '46px',
        color: '#ffffff',
        stroke: '#07142b',
        strokeThickness: 9,
        resolution: 2,
      })
      .setOrigin(0.5);

    // Pause Button on top-right inside header panel
    const pauseX = LOGICAL_W / 2 + panelW / 2 - 46;
    const pauseContainer = this.add.container(pauseX, hdrTop + 60);
    pauseContainer.add([
      this.add.image(0, 0, 'guiBtnCircleNavy').setDisplaySize(58, 58),
      this.add.image(0, -1, 'guiPictoPause').setDisplaySize(26, 26),
    ]);
    const pauseBtn = this.add.zone(pauseX, hdrTop + 60, 66, 66).setInteractive({ useHandCursor: true });
    pauseBtn.on('pointerdown', () => pauseContainer.setScale(0.92));
    pauseBtn.on('pointerout', () => pauseContainer.setScale(1));
    pauseBtn.on('pointerup', () => {
      pauseContainer.setScale(1);
      if (this.session.phase !== 'Playing' || this.draggingSource) return;
      audio.playSfx('click');
      this.session.pause();
      this.showPausePopup();
    });

    // --- 2. INTEGRATED MODE BAR DIRECTLY ABOVE THE BOARD (aligned to CONTENT_W = 664) ---
    const stripY = this.stripY;
    createCasualCard(this, LOGICAL_W / 2, stripY, CONTENT_W, 78, 18, 0x164a9e, 0x38bdf8, 0.94);

    this.targetContainer = this.add.container(LOGICAL_W / 2, stripY);

    if (this.session.mode === 'StarHunter') {
      // Reference Image 1: Horizontal blue slider + moving dark circle marker + big Star on right
      this.barTrackW = 470;
      this.barTrackLeft = LOGICAL_W / 2 - 266;
      this.add
        .nineslice(this.barTrackLeft, stripY, 'guiSlider01Bg', undefined, this.barTrackW, 30, 11, 11, 11, 11)
        .setOrigin(0, 0.5)
        .setTint(0x132242);

      const fillH = 24;
      this.barFillScale = fillH / 48;
      this.barFillSlice = this.add
        .nineslice(this.barTrackLeft + 3, stripY, 'guiSlider01FillBlue', undefined, 32 / this.barFillScale, 48, 14, 15, 23, 25)
        .setOrigin(0, 0.5)
        .setScale(this.barFillScale);

      // Moving dark circle badge showing current score
      const mk = this.add.container(this.barTrackLeft + 24, stripY).setDepth(5);
      const circle = this.add.circle(0, 0, 23, 0x1a2640, 1);
      circle.setStrokeStyle(3, 0x071126, 1);
      this.starMarkerText = this.add
        .text(0, 0, '0', {
          fontFamily: FONT,
          fontSize: '18px',
          color: '#ffffff',
          stroke: '#071126',
          strokeThickness: 4,
        })
        .setOrigin(0.5);
      mk.add([circle, this.starMarkerText]);
      this.starMarkerContainer = mk;

      // Big Star on right end with next threshold inside
      const starX = this.barTrackLeft + this.barTrackW + 24;
      this.add.image(starX, stripY - 2, 'guiIconStarOn').setDisplaySize(64, 64).setDepth(6);
      this.starTargetText = this.add
        .text(starX, stripY + 1, '100', {
          fontFamily: FONT,
          fontSize: '18px',
          color: '#ffffff',
          stroke: '#5c2d00',
          strokeThickness: 5,
        })
        .setOrigin(0.5)
        .setDepth(7);
    } else if (this.session.mode === 'TimeAttack') {
      // Reference Image 4: Hourglass on left + draining horizontal bar + clock centered
      this.barTrackW = 480;
      this.barTrackLeft = LOGICAL_W / 2 - 220;
      this.add
        .nineslice(this.barTrackLeft, stripY, 'guiSlider01Bg', undefined, this.barTrackW, 30, 11, 11, 11, 11)
        .setOrigin(0, 0.5)
        .setTint(0x132242);

      const fillH = 24;
      this.barFillScale = fillH / 48;
      this.barFillSlice = this.add
        .nineslice(this.barTrackLeft + 3, stripY, 'guiSlider01FillBlue', undefined, (this.barTrackW - 6) / this.barFillScale, 48, 14, 15, 23, 25)
        .setOrigin(0, 0.5)
        .setScale(this.barFillScale);

      this.add
        .image(this.barTrackLeft - 14, stripY - 2, 'guiIconHourglass')
        .setDisplaySize(58, 58)
        .setAngle(-12)
        .setDepth(6);

      this.barCenterText = this.add
        .text(this.barTrackLeft + this.barTrackW / 2, stripY - 1, '02:00', {
          fontFamily: FONT,
          fontSize: '22px',
          color: '#ffffff',
          stroke: '#07142b',
          strokeThickness: 5,
        })
        .setOrigin(0.5)
        .setDepth(7);
    } else if (this.session.mode === 'Classic') {
      // Classic: Progress bar toward personal best + Gold Crown on right
      this.barTrackW = 470;
      this.barTrackLeft = LOGICAL_W / 2 - 266;
      this.add
        .nineslice(this.barTrackLeft, stripY, 'guiSlider01Bg', undefined, this.barTrackW, 28, 11, 11, 11, 11)
        .setOrigin(0, 0.5)
        .setTint(0x132242);

      const fillH = 22;
      this.barFillScale = fillH / 48;
      this.barFillSlice = this.add
        .nineslice(this.barTrackLeft + 3, stripY, 'guiSlider01FillBlue', undefined, 28 / this.barFillScale, 48, 14, 15, 23, 25)
        .setOrigin(0, 0.5)
        .setScale(this.barFillScale);

      const crownX = this.barTrackLeft + this.barTrackW + 24;
      this.add.image(crownX, stripY - 2, 'guiIconCrown').setDisplaySize(52, 52).setDepth(6);

      this.barCenterText = this.add
        .text(this.barTrackLeft + this.barTrackW / 2, stripY - 1, 'RECORDE: 0', {
          fontFamily: FONT,
          fontSize: '20px',
          color: '#ffd54f',
          stroke: '#07142b',
          strokeThickness: 5,
        })
        .setOrigin(0.5)
        .setDepth(7);
    }

    this.refreshModeIndicators();

    // Deck Tray backdrop (left: 28, width: 502) + 18px gap + Hold card (width: 144, right: 692) = 664px exact
    createCasualCard(this, CONTENT_LEFT + 251, this.deckY, 502, 168, 22, 0x071738, 0x2563eb, 0.78);

    // Bottom Power-Up Dock backdrop (aligned to CONTENT_W = 664)
    const pDock = this.add.graphics();
    pDock.fillStyle(0x061430, 0.85);
    pDock.fillRoundedRect(CONTENT_LEFT, this.powerY - 64, CONTENT_W, 128, 24);
    pDock.lineStyle(2, 0x2563eb, 0.75);
    pDock.strokeRoundedRect(CONTENT_LEFT, this.powerY - 64, CONTENT_W, 128, 24);
  }

  private formatClock(seconds: number): string {
    const s = Math.ceil(seconds);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  private updateSliderWidth(ratio: number): void {
    if (!this.barFillSlice) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    const maxW = this.barTrackW - 6;
    const displayW = Math.max(24, maxW * clamped);
    this.barFillSlice.setSize(displayW / this.barFillScale, 48);
  }

  private refreshModeIndicators(): void {
    const { storage } = this.ctx;
    this.targetContainer.removeAll(true);
    this.targetTextNodes.clear();

    if (this.session.mode === 'Classic') {
      const score = this.session.scoreTracker.score;
      const best = Math.max(storage.getBestScore('Classic'), score);
      this.scoreText.setText(`${score}`);
      this.barCenterText?.setText(`RECORDE: ${best}`);
      this.updateSliderWidth(best > 0 ? score / best : 0);
      return;
    }

    if (this.session.mode === 'TimeAttack') {
      const maxTime = this.session.config.timeAttackSeconds ?? 120;
      const ratio = Math.min(1, this.session.timeRemaining / maxTime);
      this.scoreText.setText(`${this.session.scoreTracker.score}`);
      this.updateSliderWidth(ratio);
      this.barCenterText?.setText(this.formatClock(this.session.timeRemaining));
      if (this.session.timeRemaining <= 15) {
        this.barFillSlice?.setTint(0xff5252);
        this.barCenterText?.setColor('#ffd54f');
      } else {
        this.barFillSlice?.clearTint();
        this.barCenterText?.setColor('#ffffff');
      }
      return;
    }

    if (this.session.mode === 'StarHunter') {
      const score = this.session.scoreTracker.score;
      const sp = this.session.getStarProgress();
      this.scoreText.setText(`${score}`);
      this.updateSliderWidth(sp.ratio);
      if (this.starMarkerContainer) {
        const markerX = this.barTrackLeft + Math.max(24, (this.barTrackW - 6) * sp.ratio);
        this.starMarkerContainer.setPosition(markerX, this.stripY);
      }
      this.starMarkerText?.setText(`${score}`);
      this.starTargetText?.setText(`${sp.nextThreshold}`);
      return;
    }

    // GemsOut / Adventure (Reference Image 3: clean individual cards evenly spaced!)
    const targets = this.session.targetTracker.targets;
    this.scoreText.setText(`LV ${this.session.levelNumber}`);

    if (targets.length === 1 && targets[0].type === 'score') {
      const total = Math.max(1, targets[0].total);
      const cur = Math.min(total, this.session.scoreTracker.score);
      const barW = 480;
      const bg = this.add.nineslice(-barW / 2, 0, 'guiSlider01Bg', undefined, barW, 30, 11, 11, 11, 11).setOrigin(0, 0.5).setTint(0x132242);
      const scale = 24 / 48;
      const fillW = Math.max(24, (barW - 6) * (cur / total));
      const fill = this.add.nineslice(-barW / 2 + 3, 0, 'guiSlider01FillBlue', undefined, fillW / scale, 48, 14, 15, 23, 25).setOrigin(0, 0.5).setScale(scale);
      const txt = this.add
        .text(0, -1, `${cur} / ${total}`, {
          fontFamily: FONT,
          fontSize: '20px',
          color: '#ffffff',
          stroke: '#07142b',
          strokeThickness: 5,
        })
        .setOrigin(0.5);
      this.targetContainer.add([bg, fill, txt]);
      return;
    }

    // Individual gem cards cleanly fitted inside the 580px strip (supports 1..5 targets without ever overflowing)
    const count = Math.max(1, targets.length);
    const gap = 12;
    const cardW = Math.min(136, Math.floor((576 - (count - 1) * gap) / count));
    const totalW = count * cardW + (count - 1) * gap;
    const startX = -totalW / 2 + cardW / 2;

    targets.forEach((t, i) => {
      const x = startX + i * (cardW + gap);
      if (t.type === 'bonus' && t.bonusItemId !== null) {
        const g = this.add.graphics();
        g.fillStyle(t.remaining <= 0 ? 0x166534 : 0x0b2a66, 0.96);
        g.fillRoundedRect(x - cardW / 2, -26, cardW, 52, 12);
        g.lineStyle(2.5, t.remaining <= 0 ? 0x4ade80 : 0x60a5fa, 1);
        g.strokeRoundedRect(x - cardW / 2, -26, cardW, 52, 12);

        const iconSize = count >= 4 ? 32 : 38;
        const icon = this.add.image(x - cardW * 0.22, 0, `bonus${t.bonusItemId}`).setDisplaySize(iconSize, iconSize);
        const txt = this.add
          .text(x + cardW * 0.16, -1, t.remaining <= 0 ? '✓' : `${t.remaining}`, {
            fontFamily: FONT,
            fontSize: count >= 4 ? '24px' : '28px',
            color: t.remaining <= 0 ? '#4ade80' : '#ffffff',
            stroke: '#07142b',
            strokeThickness: 5,
          })
          .setOrigin(0.5);
        this.targetContainer.add([g, icon, txt]);
        this.targetTextNodes.set(`bonus_${t.bonusItemId}`, txt);
      }
    });
  }

  private createBoardVisuals(): void {
    const boardW = this.cellSize * this.session.board.columns;
    const boardH = this.cellSize * this.session.board.rows;

    const pad = 20;
    this.add.nineslice(
      this.boardLeft + boardW / 2,
      this.boardTop + boardH / 2 + 4,
      'guiPopupNavy',
      undefined,
      boardW + pad * 2,
      boardH + pad * 2 + 8,
      26,
      26,
      25,
      39,
    );

    // Clean golden outer combo glow around the board frame (never leaks white lines between cells)
    this.boardOutline = this.add.graphics().setDepth(2).setVisible(false);
    const frameW = boardW + pad * 2;
    const frameH = boardH + pad * 2 + 8;
    const fx = this.boardLeft - pad;
    const fy = this.boardTop - pad;
    this.boardOutline.lineStyle(10, 0xffd54f, 0.35);
    this.boardOutline.strokeRoundedRect(fx - 4, fy - 4, frameW + 8, frameH + 8, 26);
    this.boardOutline.lineStyle(4, 0xffe066, 0.95);
    this.boardOutline.strokeRoundedRect(fx, fy, frameW, frameH, 22);

    this.cellSprites = [];
    for (let r = 0; r < this.session.board.rows; r++) {
      const rowArr: Array<{ block: Phaser.GameObjects.Image | null; bonus: Phaser.GameObjects.Image | null }> = [];
      for (let c = 0; c < this.session.board.columns; c++) {
        const cell = this.session.board.cells[r][c];
        const cx = this.boardLeft + c * this.cellSize + this.cellSize / 2;
        const cy = this.boardTop + r * this.cellSize + this.cellSize / 2;

        if (!cell.disabled) {
          const isEven = (r + c) % 2 === 0;
          const tileKey = isEven ? 'cell1' : 'cell2';
          this.add
            .image(cx, cy, tileKey)
            .setDisplaySize(this.cellSize - 3, this.cellSize - 3)
            .setTint(isEven ? 0x162242 : 0x1e2d56);
          if (cell.highlighted) {
            const hl = this.add.rectangle(cx, cy, this.cellSize - 4, this.cellSize - 4, 0x609fff, 0.25);
            hl.setStrokeStyle(2, 0x609fff, 0.9);
          }

          // Interactive zone for Bomb / Hammer targeting
          const cellHit = this.add.zone(cx, cy, this.cellSize, this.cellSize).setInteractive({ useHandCursor: true });
          cellHit.on('pointerup', () => this.onBoardCellClicked(r, c));
        }
        rowArr.push({ block: null, bonus: null });
      }
      this.cellSprites.push(rowArr);
    }
  }

  private onBoardCellClicked(r: number, c: number): void {
    if (!this.activeTargetPower || this.draggingPower || this.powerAnimBusy || this.session.phase !== 'Playing') return;
    this.executeTargetPowerAt(this.activeTargetPower, r, c);
  }

  private screenToBoardCell(x: number, y: number): GridPos | null {
    const col = Math.floor((x - this.boardLeft) / this.cellSize);
    const row = Math.floor((y - this.boardTop) / this.cellSize);
    if (row < 0 || row >= this.session.board.rows || col < 0 || col >= this.session.board.columns) {
      return null;
    }
    if (this.session.board.cells[row][col].disabled) return null;
    return { row, col };
  }

  private getTargetAffectedCells(power: 'bomb' | 'hammer', row: number, col: number): GridPos[] {
    const out: GridPos[] = [];
    const inBounds = (r: number, c: number) =>
      r >= 0 && r < this.session.board.rows && c >= 0 && c < this.session.board.columns;
    if (power === 'hammer') {
      if (inBounds(row, col) && !this.session.board.cells[row][col].disabled) {
        out.push({ row, col });
      }
      return out;
    }
    for (let r = row - 1; r <= row + 1; r++) {
      for (let c = col - 1; c <= col + 1; c++) {
        if (inBounds(r, c) && !this.session.board.cells[r][c].disabled) {
          out.push({ row: r, col: c });
        }
      }
    }
    return out;
  }

  private clearPowerTargetPreview(): void {
    this.powerAreaGraphics?.destroy();
    this.powerAreaGraphics = null;
    for (const pos of this.highlightedTargetCells) {
      const slot = this.cellSprites[pos.row]?.[pos.col];
      slot?.block?.clearTint();
      slot?.block?.setAlpha(1);
    }
    this.highlightedTargetCells = [];
    this.powerHoverCell = null;
  }

  private updatePowerTargetPreview(pointer: Phaser.Input.Pointer): void {
    if (!this.activeTargetPower || this.powerAnimBusy) return;

    const aimX = pointer.x;
    const aimY = this.draggingPower ? pointer.y - 75 : pointer.y;

    if (this.powerCursorContainer) {
      this.powerCursorContainer.setVisible(true);
      this.powerCursorContainer.setPosition(aimX, aimY);
    }

    const cell = this.screenToBoardCell(aimX, aimY);
    if (
      cell &&
      this.powerHoverCell &&
      cell.row === this.powerHoverCell.row &&
      cell.col === this.powerHoverCell.col
    ) {
      return;
    }

    this.clearPowerTargetPreview();
    if (!cell) return;

    this.powerHoverCell = cell;
    const affected = this.getTargetAffectedCells(this.activeTargetPower, cell.row, cell.col);
    const hasDestructible = affected.some(p => this.session.board.isPowerUpDestructible(p.row, p.col));

    const g = this.add.graphics().setDepth(35);
    this.powerAreaGraphics = g;

    if (this.activeTargetPower === 'bomb') {
      // Draw 3x3 danger blast zone overlay + outer glowing red-orange frame
      let minR = cell.row;
      let maxR = cell.row;
      let minC = cell.col;
      let maxC = cell.col;

      for (const p of affected) {
        minR = Math.min(minR, p.row);
        maxR = Math.max(maxR, p.row);
        minC = Math.min(minC, p.col);
        maxC = Math.max(maxC, p.col);

        const x = this.boardLeft + p.col * this.cellSize;
        const y = this.boardTop + p.row * this.cellSize;
        const destructible = this.session.board.isPowerUpDestructible(p.row, p.col);

        g.fillStyle(destructible ? 0xff2222 : 0xff6b2b, destructible ? 0.42 : 0.16);
        g.fillRoundedRect(x + 2, y + 2, this.cellSize - 4, this.cellSize - 4, 8);

        if (destructible) {
          this.cellSprites[p.row][p.col].block?.setTint(0xff3b3b);
          this.highlightedTargetCells.push(p);
        }
      }

      const boxX = this.boardLeft + minC * this.cellSize;
      const boxY = this.boardTop + minR * this.cellSize;
      const boxW = (maxC - minC + 1) * this.cellSize;
      const boxH = (maxR - minR + 1) * this.cellSize;
      g.lineStyle(5, hasDestructible ? 0xff3b3b : 0xff9f43, 0.95);
      g.strokeRoundedRect(boxX - 2, boxY - 2, boxW + 4, boxH + 4, 12);
      g.lineStyle(2, 0xffe066, 0.9);
      g.strokeRoundedRect(boxX + 2, boxY + 2, boxW - 4, boxH - 4, 10);
    } else {
      // Hammer: highlight the exact target cell only if player-placed
      const x = this.boardLeft + cell.col * this.cellSize;
      const y = this.boardTop + cell.row * this.cellSize;
      const destructible = this.session.board.isPowerUpDestructible(cell.row, cell.col);

      g.fillStyle(destructible ? 0xff3b3b : 0x94a3b8, destructible ? 0.42 : 0.16);
      g.fillRoundedRect(x + 2, y + 2, this.cellSize - 4, this.cellSize - 4, 8);
      g.lineStyle(5, destructible ? 0xffd54f : 0x94a3b8, 0.95);
      g.strokeRoundedRect(x - 1, y - 1, this.cellSize + 2, this.cellSize + 2, 10);

      if (destructible) {
        this.cellSprites[cell.row][cell.col].block?.setTint(0xff4d4d);
        this.highlightedTargetCells.push(cell);
      }
    }
  }

  private createPowerCursor(power: 'bomb' | 'hammer', x: number, y: number): void {
    this.destroyPowerCursor();

    const container = this.add.container(x, y).setDepth(75);
    this.powerCursorContainer = container;

    if (power === 'hammer') {
      const hammerImg = this.add
        .image(14, -10, 'guiIconHammer')
        .setDisplaySize(86, 86)
        .setOrigin(0.75, 0.78)
        .setAngle(28);
      container.add(hammerImg);

      // Rhythmic hammering ready-swing animation while holding/aiming
      this.powerCursorTween = this.tweens.add({
        targets: hammerImg,
        angle: { from: 38, to: -26 },
        duration: 280,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    } else {
      const glow = this.add
        .image(0, 0, 'fxCircleGlow')
        .setDisplaySize(112, 112)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0xff5a1f)
        .setAlpha(0.55);
      const bombImg = this.add.image(0, 0, 'guiIconBomb').setDisplaySize(82, 82);
      const flame = this.add
        .image(15, -34, 'vfxFirePuff')
        .setDisplaySize(36, 36)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.powerCursorFlame = flame;
      container.add([glow, bombImg, flame]);

      // Urgent pulsing wobble while holding lit bomb
      this.powerCursorTween = this.tweens.add({
        targets: bombImg,
        angle: { from: -9, to: 9 },
        scaleX: { from: bombImg.scaleX * 0.96, to: bombImg.scaleX * 1.07 },
        scaleY: { from: bombImg.scaleY * 0.96, to: bombImg.scaleY * 1.07 },
        duration: 220,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  private destroyPowerCursor(): void {
    this.powerCursorTween?.stop();
    this.powerCursorTween = null;
    this.powerCursorFlame = null;
    this.powerCursorContainer?.destroy();
    this.powerCursorContainer = null;
  }

  private executeTargetPowerAt(power: 'bomb' | 'hammer', r: number, c: number, originX?: number, originY?: number): void {
    const { storage, audio } = this.ctx;
    const targetX = this.boardLeft + c * this.cellSize + this.cellSize / 2;
    const targetY = this.boardTop + r * this.cellSize + this.cellSize / 2;

    if (power === 'hammer') {
      const cell = this.session.board.cells[r]?.[c];
      if (!cell || cell.disabled || cell.itemId === -1) {
        this.spawnFloatingText(targetX, targetY - 24, 'Selecione um bloco!', '#ffd54f');
        return;
      }
      if (cell.initialBlock) {
        this.spawnFloatingText(targetX, targetY - 24, 'Bloco da fase protegido!', '#ff8a65');
        return;
      }
      const snapshot = { ...cell };
      this.powerAnimBusy = true;
      this.clearTargetPowerMode();

      playHammerStrike(
        this,
        targetX,
        targetY,
        this.cellSize,
        snapshot,
        () => {
          const res = this.session.useHammerAt(r, c);
          if (res.cleared > 0) {
            storage.consumePowerUp('hammer');
            audio.playSfx('blockDestruction');
            this.spawnFloatingText(targetX, targetY - 36, `MARTELINHO! +${res.points}`, '#ffd54f');
          }
          this.syncBoardVisuals();
          this.refreshModeIndicators();
          this.rebuildDeckAndHoldVisuals();
          this.rebuildPowerBar();
        },
        () => {
          this.powerAnimBusy = false;
          this.checkEndStatePopups();
        },
      );
      return;
    }

    // Giga-Bomb: check if any player-placed (destructible) block is in the 3x3 blast radius
    const affected = this.getTargetAffectedCells('bomb', r, c);
    const occupiedSnapshots = affected
      .filter(p => this.session.board.isPowerUpDestructible(p.row, p.col))
      .map(p => ({ ...this.session.board.cells[p.row][p.col] }));

    if (occupiedSnapshots.length === 0) {
      this.spawnFloatingText(targetX, targetY - 24, 'Nenhum bloco destrutível!', '#ff8a65');
      return;
    }

    const startX = originX ?? 126 + 2 * 156;
    const startY = originY ?? this.powerY - 14;

    this.powerAnimBusy = true;
    this.clearTargetPowerMode();

    playBombThrowAndExplode(
      this,
      startX,
      startY,
      targetX,
      targetY,
      this.cellSize,
      occupiedSnapshots,
      r,
      c,
      this.boardLeft,
      this.boardTop,
      () => {
        const res = this.session.useBombAt(r, c);
        if (res.cleared > 0) {
          storage.consumePowerUp('bomb');
          audio.playSfx('blockDestruction');
          this.spawnFloatingText(targetX, targetY - 40, `GIGA-BOMBA! +${res.points}`, '#ff6b6b');
        }
        this.syncBoardVisuals();
        this.refreshModeIndicators();
        this.rebuildDeckAndHoldVisuals();
        this.rebuildPowerBar();
      },
      () => {
        this.powerAnimBusy = false;
        this.checkEndStatePopups();
      },
    );
  }

  private syncBoardVisuals(): void {
    for (let r = 0; r < this.session.board.rows; r++) {
      for (let c = 0; c < this.session.board.columns; c++) {
        const cell = this.session.board.cells[r][c];
        const slot = this.cellSprites[r][c];
        const cx = this.boardLeft + c * this.cellSize + this.cellSize / 2;
        const cy = this.boardTop + r * this.cellSize + this.cellSize / 2;

        if (cell.itemId === -1 || cell.disabled) {
          slot.block?.destroy();
          slot.block = null;
          slot.bonus?.destroy();
          slot.bonus = null;
        } else {
          const texKey = `block_${cell.itemId}`;
          if (!slot.block) {
            slot.block = this.add.image(cx, cy, texKey).setDisplaySize(this.cellSize - 3, this.cellSize - 3);
          } else {
            slot.block.setTexture(texKey).setScale(1).setDisplaySize(this.cellSize - 3, this.cellSize - 3).setAlpha(1);
          }

          if (cell.bonusItemId !== null) {
            const bKey = `bonus${cell.bonusItemId}`;
            if (!slot.bonus) {
              slot.bonus = this.add.image(cx, cy, bKey).setDisplaySize(this.cellSize * 0.68, this.cellSize * 0.68);
            } else {
              slot.bonus.setTexture(bKey).setVisible(true);
            }
          } else {
            slot.bonus?.destroy();
            slot.bonus = null;
          }
        }
      }
    }
  }

  private rebuildDeckAndHoldVisuals(): void {
    const slotXs = DECK_SLOT_XS;
    const miniSize = 31;

    for (let i = 0; i < 3; i++) {
      this.deckContainers[i]?.destroy();
      this.deckContainers[i] = null;

      const shape = this.session.deck[i];
      if (!shape) continue;

      const container = this.createShapeContainer(shape, miniSize);
      container.setPosition(slotXs[i], this.deckY);
      container.setAlpha(this.session.canDeckSlotFit(i) ? 1 : 0.28);

      const hit = this.add.zone(0, 0, 142, 160).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (this.session.phase !== 'Playing' || this.activeTargetPower) return;
        this.startDragging({ type: 'deck', slot: i }, shape, pointer);
      });
      container.add(hit);
      this.deckContainers[i] = container;
    }

    // 4th Slot: Hold ("Segurar") aligned cleanly with the deck tray
    this.holdContainer?.destroy();
    this.holdHighlightRect = null;
    this.isHoveringHold = false;
    const hc = this.add.container(HOLD_X, this.deckY);
    const holdBg = createCasualCard(this, 0, 0, 144, 168, 22, 0x0b214d, 0x38bdf8, 0.94);
    const holdGlow = this.add.graphics();
    holdGlow.fillStyle(0x22c55e, 0.2);
    holdGlow.fillRoundedRect(-72, -84, 144, 168, 22);
    holdGlow.lineStyle(5, 0x4ade80, 1);
    holdGlow.strokeRoundedRect(-72, -84, 144, 168, 22);
    holdGlow.setVisible(false);
    this.holdHighlightRect = holdGlow;
    const holdTitle = this.add
      .text(0, -60, 'SEGURAR', {
        fontFamily: FONT,
        fontSize: '16px',
        color: '#93c5fd',
        stroke: '#061229',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    hc.add([holdBg, holdGlow, holdTitle]);

    if (this.session.holdShape) {
      const held = this.session.holdShape;
      const shapeVisual = this.createShapeContainer(held, 27);
      shapeVisual.setPosition(0, 12);
      shapeVisual.setAlpha(this.session.canHoldFit() ? 1 : 0.35);
      hc.add(shapeVisual);

      const holdHit = this.add.zone(0, 12, 128, 128).setInteractive({ useHandCursor: true });
      holdHit.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (this.session.phase !== 'Playing' || this.activeTargetPower) return;
        this.startDragging({ type: 'hold' }, held, pointer);
      });
      hc.add(holdHit);
    } else {
      hc.add(
        this.add
          .text(0, 12, 'ARRASTE\nAQUI', {
            fontFamily: FONT,
            fontSize: '14px',
            color: '#64748b',
            align: 'center',
          })
          .setOrigin(0.5),
      );
    }
    this.holdContainer = hc;
  }

  private rebuildPowerBar(): void {
    this.powerBarContainer.removeAll(true);
    const { storage, audio, modal } = this.ctx;

    const startX = 120;
    const stepX = 160;

    POWER_META.forEach((p, idx) => {
      const x = startX + idx * stepX;
      const count = storage.getPowerUpCount(p.id);
      const isActive = this.activeTargetPower === p.id;

      const btn = this.add.container(x, this.powerY);
      const isBomb = p.id === 'bomb';
      const bg = isActive
        ? createGuiButton9Slice(this, 0, 0, 142, 104, 'guiBtnYellow')
        : createCasualCard(this, 0, 0, 142, 104, 18, 0x0e285c, p.color, 0.96);

      const children: Phaser.GameObjects.GameObject[] = [bg];

      const iconSize = isBomb ? 54 : 46;
      const icon = this.add.image(0, -14, p.icon).setDisplaySize(iconSize, iconSize);
      const label = this.add
        .text(0, 26, p.label, {
          fontFamily: FONT,
          fontSize: '16px',
          color: isActive ? '#3b2400' : '#ffffff',
          stroke: '#061229',
          strokeThickness: isActive ? 0 : 4,
          resolution: 2,
        })
        .setOrigin(0.5);

      const badgeColor = count > 0 ? p.color : 0x22c55e;
      const badge = this.add.circle(46, -38, 18, badgeColor, 1);
      badge.setStrokeStyle(2, 0xffffff, 0.9);
      const badgeTxt = this.add
        .text(46, -38, count > 0 ? `${count}` : '+', {
          fontFamily: FONT,
          fontSize: '18px',
          color: '#ffffff',
        })
        .setOrigin(0.5);

      children.push(icon, label, badge, badgeTxt);
      btn.add(children);

      const hit = this.add.zone(x, this.powerY, 128, 108).setInteractive({ useHandCursor: true });
      if (p.id === 'bomb' || p.id === 'hammer') {
        const targetId = p.id;
        hit.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
          if (this.session.phase !== 'Playing' || this.powerAnimBusy || this.draggingSource) return;
          audio.playSfx('click');
          if (count <= 0) {
            modal.showCoinsShop(() => this.rebuildPowerBar(), 'items');
            return;
          }
          if (this.activeTargetPower === targetId) {
            this.clearTargetPowerMode();
            this.rebuildPowerBar();
            return;
          }
          this.draggingPower = targetId;
          this.powerDragMoved = false;
          this.powerDragStartX = pointer.x;
          this.powerDragStartY = pointer.y;
          this.activatePowerUp(targetId, pointer);
        });
      } else {
        const instantId = p.id;
        hit.on('pointerdown', () => {
          if (this.session.phase !== 'Playing' || this.powerAnimBusy || this.draggingSource) return;
          this.pressedPowerId = instantId;
          btn.setScale(0.93);
        });
        hit.on('pointerout', () => {
          if (this.pressedPowerId === instantId) this.pressedPowerId = null;
          btn.setScale(1);
        });
        hit.on('pointerup', () => {
          btn.setScale(1);
          const wasPressedHere = this.pressedPowerId === instantId;
          this.pressedPowerId = null;
          if (!wasPressedHere || this.session.phase !== 'Playing' || this.powerAnimBusy || this.draggingSource) return;
          audio.playSfx('click');
          if (count <= 0) {
            modal.showCoinsShop(() => this.rebuildPowerBar(), 'items');
            return;
          }
          this.activatePowerUp(instantId);
        });
      }
      this.powerBarContainer.add([btn, hit]);
    });
  }

  private activatePowerUp(id: PowerUpId, pointer?: Phaser.Input.Pointer): void {
    const { storage, audio } = this.ctx;
    const slotXs = DECK_SLOT_XS;

    if (id === 'rotate') {
      if (this.powerAnimBusy) return;
      const targets: Array<{ container: Phaser.GameObjects.Container; x: number; y: number }> = [];
      for (let i = 0; i < 3; i++) {
        const c = this.deckContainers[i];
        if (c && this.session.deck[i]) {
          targets.push({ container: c, x: slotXs[i], y: this.deckY });
        }
      }
      if (this.holdContainer && this.session.holdShape) {
        // Rotate only the held shape visual inside holdContainer (index 3 after holdBg, holdGlow, holdTitle)
        const heldVisual = this.holdContainer.list.find(obj => obj instanceof Phaser.GameObjects.Container);
        if (heldVisual instanceof Phaser.GameObjects.Container) {
          targets.push({ container: heldVisual, x: HOLD_X, y: this.deckY + 12 });
        }
      }
      if (targets.length === 0) return;

      this.clearTargetPowerMode();
      this.powerAnimBusy = true;
      audio.playSfx('placeShape');

      playRotateDeckFx(this, targets, () => {
        if (this.session.useRotatePower()) {
          storage.consumePowerUp('rotate');
          this.rebuildDeckAndHoldVisuals();
          this.rebuildPowerBar();
        }
        this.powerAnimBusy = false;
      });
      return;
    }

    if (id === 'swap') {
      if (this.powerAnimBusy) return;
      this.clearTargetPowerMode();
      this.powerAnimBusy = true;
      audio.playSfx('placeShape');

      const oldSlots = slotXs.map((x, i) => ({
        container: this.deckContainers[i],
        x,
        y: this.deckY,
      }));

      playSwapDeckFx(
        this,
        oldSlots,
        () => {
          if (this.session.useSwapPower()) {
            storage.consumePowerUp('swap');
            audio.playSfx('spinBonus', 0.65);
            this.rebuildDeckAndHoldVisuals();
            this.rebuildPowerBar();
          }
          return slotXs.map((x, i) => ({
            container: this.deckContainers[i],
            x,
            y: this.deckY,
          }));
        },
        () => {
          this.powerAnimBusy = false;
        },
      );
      return;
    }

    // Arm targeting mode for bomb or hammer with live animated cursor
    this.clearPowerTargetPreview();
    this.activeTargetPower = id;
    this.targetHintText?.destroy();
    this.targetHintText = this.add
      .text(
        LOGICAL_W / 2,
        this.stripY + 48,
        id === 'bomb'
          ? 'ARRASTE OU TOQUE NO TABULEIRO • EXPLOSÃO 3×3'
          : 'ARRASTE OU TOQUE EM UM BLOCO PARA QUEBRAR',
        {
          fontFamily: FONT,
          fontSize: '18px',
          color: '#ffd54f',
          stroke: '#0d152a',
          strokeThickness: 5,
        },
      )
      .setOrigin(0.5)
      .setDepth(70);

    const startX = pointer ? pointer.x : LOGICAL_W / 2;
    const startY = pointer ? (this.draggingPower ? pointer.y - 75 : pointer.y) : this.boardCenterY;
    this.createPowerCursor(id, startX, startY);
    this.rebuildPowerBar();
  }

  private clearTargetPowerMode(): void {
    this.activeTargetPower = null;
    this.draggingPower = null;
    this.powerDragMoved = false;
    this.clearPowerTargetPreview();
    this.destroyPowerCursor();
    this.targetHintText?.destroy();
    this.targetHintText = null;
  }

  private createShapeContainer(shape: DeckShape, blockSize: number): Phaser.GameObjects.Container {
    const container = this.add.container(0, 0);
    const totalW = shape.width * blockSize;
    const totalH = shape.height * blockSize;
    const offsetX = -totalW / 2 + blockSize / 2;
    const offsetY = -totalH / 2 + blockSize / 2;

    for (const b of shape.blocks) {
      const bx = offsetX + b.col * blockSize;
      const by = offsetY + b.row * blockSize;
      const img = this.add.image(bx, by, `block_${b.itemId}`).setDisplaySize(blockSize - 2, blockSize - 2);
      container.add(img);
      if (b.bonusItemId !== null) {
        const bonusImg = this.add
          .image(bx, by, `bonus${b.bonusItemId}`)
          .setDisplaySize(blockSize * 0.68, blockSize * 0.68);
        container.add(bonusImg);
      }
    }
    return container;
  }

  private setupDragInput(): void {
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.activeTargetPower && !this.powerAnimBusy) {
        if (this.draggingPower) {
          const dist = Math.hypot(pointer.x - this.powerDragStartX, pointer.y - this.powerDragStartY);
          if (dist > 18) this.powerDragMoved = true;
        }
        this.updatePowerTargetPreview(pointer);
        return;
      }
      if (!this.draggingSource || !this.dragContainer) return;
      this.updateDragPosition(pointer);
    });

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (this.draggingPower) {
        const power = this.draggingPower;
        const moved = this.powerDragMoved;
        this.draggingPower = null;
        this.powerDragMoved = false;

        if (moved) {
          const cell = this.screenToBoardCell(pointer.x, pointer.y - 75);
          if (cell) {
            this.executeTargetPowerAt(power, cell.row, cell.col, pointer.x, pointer.y - 75);
          } else {
            this.clearTargetPowerMode();
            this.rebuildPowerBar();
          }
        }
        return;
      }
      if (!this.draggingSource) return;
      this.finishDragging(pointer);
    });
  }

  private startDragging(
    source: { type: 'deck'; slot: number } | { type: 'hold' },
    shape: DeckShape,
    pointer: Phaser.Input.Pointer,
  ): void {
    this.draggingSource = source;
    if (source.type === 'deck') {
      this.deckContainers[source.slot]?.setVisible(false);
    }

    this.dragContainer = this.createShapeContainer(shape, this.cellSize);
    this.dragContainer.setDepth(50);
    this.updateDragPosition(pointer);
  }

  private getActiveDragShape(): DeckShape | null {
    if (!this.draggingSource) return null;
    return this.draggingSource.type === 'deck'
      ? this.session.deck[this.draggingSource.slot]
      : this.session.holdShape;
  }

  private updateDragPosition(pointer: Phaser.Input.Pointer): void {
    const shape = this.getActiveDragShape();
    if (!shape || !this.dragContainer) return;

    const dragX = pointer.x;
    const dragY = pointer.y - DRAG_VERTICAL_OFFSET;
    this.dragContainer.setPosition(dragX, dragY);

    const topLeftX = dragX - (shape.width * this.cellSize) / 2;
    const topLeftY = dragY - (shape.height * this.cellSize) / 2;
    const originCol = Math.round((topLeftX - this.boardLeft) / this.cellSize);
    const originRow = Math.round((topLeftY - this.boardTop) / this.cellSize);

    this.clearPreview();
    if (this.session.board.canPlaceShapeAt(shape, originRow, originCol)) {
      this.hoverOrigin = { row: originRow, col: originCol };
      this.showPlacementPreview(shape, originRow, originCol);
      this.isHoveringHold = false;
    } else {
      this.hoverOrigin = null;
      this.isHoveringHold =
        this.draggingSource?.type === 'deck' &&
        Math.abs(pointer.x - HOLD_X) <= 70 &&
        Math.abs(pointer.y - this.deckY) <= 84;
    }
    this.holdHighlightRect?.setVisible(this.isHoveringHold);
  }

  private showPlacementPreview(shape: DeckShape, originRow: number, originCol: number): void {
    const hypothetical: GridPos[] = [];
    for (const b of shape.blocks) {
      const r = originRow + b.row;
      const c = originCol + b.col;
      hypothetical.push({ row: r, col: c });
      const cx = this.boardLeft + c * this.cellSize + this.cellSize / 2;
      const cy = this.boardTop + r * this.cellSize + this.cellSize / 2;
      const ghost = this.add
        .image(cx, cy, `block_${b.itemId}`)
        .setDisplaySize(this.cellSize - 3, this.cellSize - 3)
        .setAlpha(0.45)
        .setDepth(10);
      this.previewSprites.push(ghost);
    }

    const { rows, cols } = this.session.board.getFilledLines(hypothetical);
    for (const r of rows) {
      const rect = this.add
        .rectangle(
          this.boardLeft + (this.session.board.columns * this.cellSize) / 2,
          this.boardTop + r * this.cellSize + this.cellSize / 2,
          this.session.board.columns * this.cellSize,
          this.cellSize - 2,
          0xffffff,
          0.25,
        )
        .setDepth(15);
      this.lineHighlightRects.push(rect);
    }
    for (const c of cols) {
      const rect = this.add
        .rectangle(
          this.boardLeft + c * this.cellSize + this.cellSize / 2,
          this.boardTop + (this.session.board.rows * this.cellSize) / 2,
          this.cellSize - 2,
          this.session.board.rows * this.cellSize,
          0xffffff,
          0.25,
        )
        .setDepth(15);
      this.lineHighlightRects.push(rect);
    }
  }

  private clearPreview(): void {
    this.previewSprites.forEach(s => s.destroy());
    this.previewSprites = [];
    this.lineHighlightRects.forEach(r => r.destroy());
    this.lineHighlightRects = [];
  }

  private finishDragging(_pointer: Phaser.Input.Pointer): void {
    const source = this.draggingSource;
    const origin = this.hoverOrigin;
    const dropOnHold = this.isHoveringHold;

    this.dragContainer?.destroy();
    this.dragContainer = null;
    this.draggingSource = null;
    this.hoverOrigin = null;
    this.isHoveringHold = false;
    this.pressedPowerId = null;
    this.holdHighlightRect?.setVisible(false);
    this.clearPreview();

    if (!source) return;

    // 1. Board placement ALWAYS takes priority when a valid preview is active
    if (origin) {
      const result =
        source.type === 'deck'
          ? this.session.placeFromDeck(source.slot, origin.row, origin.col)
          : this.session.placeFromHold(origin.row, origin.col);
      if (result.placed) {
        this.onShapePlaced(result);
        return;
      }
    }

    // 2. Only store in Hold ("Segurar") when NOT placing on the board and Hold is highlighted
    if (source.type === 'deck' && dropOnHold) {
      if (this.session.holdFromDeck(source.slot)) {
        this.ctx.audio.playSfx('click');
        this.rebuildDeckAndHoldVisuals();
        this.checkEndStatePopups();
        return;
      }
    }

    if (source.type === 'deck') {
      this.deckContainers[source.slot]?.setVisible(true);
    }
  }

  private onShapePlaced(result: PlacementResult): void {
    const { audio, storage } = this.ctx;
    audio.playSfx('placeShape');
    audio.vibrate(14);

    if (result.linesCleared > 0) {
      audio.playSfx('blockDestruction');
      audio.playCombo(result.combo);
      this.cameras.main.shake(150, 0.006 * Math.min(3, result.linesCleared));
      playLineClearExplosion(
        this,
        this.boardLeft,
        this.boardTop,
        this.cellSize,
        this.session.board.rows,
        this.session.board.columns,
        result.clearedRows,
        result.clearedCols,
        result.clearedCells,
      );

      if (result.combo > 1) {
        this.boardOutline.setVisible(true);
        this.spawnFloatingText(
          LOGICAL_W / 2,
          this.boardCenterY - 40,
          `COMBO x${result.combo}!  +${result.pointsAwarded}`,
          '#ffd54f',
        );
      } else {
        this.spawnFloatingText(LOGICAL_W / 2, this.boardCenterY - 40, `+${result.pointsAwarded}`, '#4cd964');
      }
    } else {
      this.boardOutline.setVisible(this.session.scoreTracker.combo > 1);
    }

    storage.updateBestScore(this.session.scoreTracker.score, this.session.mode);
    if (this.session.mode === 'Classic') {
      this.persistClassicIfPlaying();
    }

    this.syncBoardVisuals();
    this.refreshModeIndicators();
    this.rebuildDeckAndHoldVisuals();
    this.checkEndStatePopups();
  }

  private checkEndStatePopups(): void {
    const { storage } = this.ctx;
    if (this.session.phase === 'WinWaiting') {
      this.time.delayedCall(450, () => {
        this.session.confirmWin();
        storage.unlockLevel(
          this.session.levelNumber + 1,
          this.session.level.levelType,
          this.session.levelNumber,
        );
        this.showWinPopup();
      });
    } else if (this.session.phase === 'PreFailed') {
      this.time.delayedCall(300, () => this.showPreFailedPopup());
    }
  }

  private spawnFloatingText(x: number, y: number, message: string, color: string): void {
    const txt = this.add
      .text(x, y, message, {
        fontFamily: FONT,
        fontSize: '40px',
        color,
        stroke: '#0d1526',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(60);

    this.tweens.add({
      targets: txt,
      y: y - 90,
      alpha: 0,
      duration: 900,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  private persistClassicIfPlaying(): void {
    if (this.session.mode !== 'Classic') return;
    if (this.session.phase === 'Playing' || this.session.phase === 'Paused') {
      const state = this.session.exportClassicState(this.ctx.storage.getBestScore('Classic'));
      this.ctx.storage.setClassicSave(state);
    } else if (this.session.phase === 'Failed') {
      this.ctx.storage.setClassicSave(null);
    }
  }

  private clearPopup(): void {
    this.countdownTimer?.remove(false);
    this.countdownTimer = null;
    this.popupContainer?.destroy();
    this.popupContainer = null;
  }

  private createPopupBase(title: string, height = 580): Phaser.GameObjects.Container {
    this.clearPopup();
    this.ctx.audio.playSfx('bannerIn');

    const h = this.scale.height;
    const offsetY = Math.round((h - 1280) / 2);
    const wrapper = this.add.container(0, 0).setDepth(100);
    const dim = this.add.rectangle(LOGICAL_W / 2, h / 2, LOGICAL_W, h, 0x060a16, 0.78).setInteractive();
    const content = this.add.container(0, offsetY);

    const card = this.add.nineslice(LOGICAL_W / 2, 620, 'guiPopupNavy', undefined, 550, height, 26, 26, 25, 39);
    const ribbon = createGuiRibbon9Slice(this, LOGICAL_W / 2, 620 - height / 2 + 10, 400, 70);

    const heading = this.add
      .text(LOGICAL_W / 2, 620 - height / 2 + 9, title, {
        fontFamily: FONT,
        fontSize: '34px',
        color: '#ffd54f',
        stroke: '#0d152a',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    content.add([card, ribbon, heading]);
    wrapper.add([dim, content]);
    this.popupContainer = wrapper;
    return content;
  }

  private addPopupButton(
    root: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    tex: string,
    label: string,
    onClick: () => void,
  ): void {
    const bg = createGuiButton9Slice(this, x, y, w, 76, tex);
    const txt = this.add
      .text(x, y - 4, label, {
        fontFamily: FONT,
        fontSize: '23px',
        color: '#ffffff',
        stroke: '#0d152a',
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    const zone = this.add.zone(x, y, w, 76).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => {
      this.ctx.audio.playSfx('click');
      onClick();
    });
    root.add([bg, txt, zone]);
  }

  /** Tela 4 — Pausa com 4 botões empilhados e confirmação Sim/Não para Recomeçar ou Desistir */
  private showPausePopup(): void {
    const root = this.createPopupBase('PAUSA', 560);
    this.addPopupButton(root, LOGICAL_W / 2, 470, 390, 'guiBtnGreen', 'CONTINUAR', () => {
      this.clearPopup();
      this.session.resume();
    });
    this.addPopupButton(root, LOGICAL_W / 2, 560, 390, 'guiBtnBlue', 'RECOMEÇAR', () => {
      this.showPauseConfirm('Tem certeza que deseja recomeçar?', () => {
        this.clearPopup();
        if (this.session.mode === 'Classic') this.ctx.storage.setClassicSave(null);
        this.scene.restart();
      });
    });
    this.addPopupButton(root, LOGICAL_W / 2, 650, 390, 'guiBtnPurple', 'CONFIGURAÇÕES', () => {
      this.ctx.modal.showSettings(() => {});
    });
    this.addPopupButton(root, LOGICAL_W / 2, 740, 390, 'guiBtnRed', 'DESISTIR', () => {
      this.showPauseConfirm('Tem certeza que deseja desistir?', () => {
        this.clearPopup();
        this.scene.start('MainMenu');
      });
    });
  }

  private showPauseConfirm(message: string, onYes: () => void): void {
    const root = this.createPopupBase('CONFIRMAR', 380);
    const msg = this.add
      .text(LOGICAL_W / 2, 585, message, {
        fontFamily: FONT,
        fontSize: '26px',
        color: '#ffffff',
        align: 'center',
        wordWrap: { width: 440 },
      })
      .setOrigin(0.5);
    root.add(msg);
    this.addPopupButton(root, LOGICAL_W / 2 - 115, 710, 200, 'guiBtnGreen', 'SIM', onYes);
    this.addPopupButton(root, LOGICAL_W / 2 + 115, 710, 200, 'guiBtnGray', 'NÃO', () => this.showPausePopup());
  }

  /** Unified Game Over / Defeat modal: Continue (with coin icon), Try Again, and Exit all in one screen */
  private showPreFailedPopup(): void {
    this.showFailedPopup();
  }

  private computeMatchProgression(won: boolean): {
    stars: number;
    coins: number;
    xp: number;
    xpResult: XpGainResult;
  } {
    const { storage } = this.ctx;
    const targets = this.session.targetTracker.targets;
    const isScoreLevel = targets.length === 1 && targets[0].type === 'score';
    const totalTargetAmount = targets.reduce((acc, t) => acc + t.total, 0);

    const rewards = calculateMatchRewards({
      mode: this.session.mode,
      won,
      score: this.session.scoreTracker.score,
      moveCount: this.session.moveCount,
      maxCombo: this.session.maxCombo,
      revived: this.session.revived,
      totalTargetAmount,
      isScoreLevel,
    });

    if (won && this.session.isGemsOutMode && rewards.stars > 0) {
      storage.recordLevelStars(this.session.levelNumber, rewards.stars);
    }
    if (rewards.coins > 0) {
      storage.addCoins(rewards.coins);
    }
    const xpResult = storage.addXp(rewards.xp);
    return {
      stars: rewards.stars,
      coins: rewards.coins,
      xp: rewards.xp,
      xpResult,
    };
  }

  /**
   * Renders the Stage Clear / Game Over player XP bar with Level Shield on the left
   * (matching Reference Image 1) and smoothly animates XP fill from old -> new.
   */
  private addAnimatedXpBar(
    root: Phaser.GameObjects.Container,
    centerX: number,
    y: number,
    xpResult: XpGainResult,
    onFillDone?: () => void,
  ): void {
    const barW = 360;
    const barH = 38;
    const barLeft = centerX - barW / 2 + 24;

    const track = this.add
      .nineslice(barLeft, y, 'guiSlider01Bg', undefined, barW, barH, 11, 11, 11, 11)
      .setOrigin(0, 0.5)
      .setTint(0x132242);

    const fillH = 30;
    const fillScale = fillH / 48;
    const maxFillW = barW - 8;
    const startRatio = Math.max(0, Math.min(1, xpResult.oldXp / Math.max(1, xpResult.oldXpNeeded)));
    const endRatio = xpResult.leveledUp
      ? 1
      : Math.max(0, Math.min(1, xpResult.newXp / Math.max(1, xpResult.newXpNeeded)));

    const fill = this.add
      .nineslice(
        barLeft + 4,
        y,
        'guiSlider01FillBlue',
        undefined,
        Math.max(24, maxFillW * startRatio) / fillScale,
        48,
        14,
        15,
        23,
        25,
      )
      .setOrigin(0, 0.5)
      .setScale(fillScale);

    const xpText = this.add
      .text(barLeft + barW / 2 + 8, y - 1, `${xpResult.oldXp}/${xpResult.oldXpNeeded}`, {
        fontFamily: FONT,
        fontSize: '21px',
        color: '#ffffff',
        stroke: '#07142b',
        strokeThickness: 5,
      })
      .setOrigin(0.5);

    const shieldX = barLeft - 14;
    const shield = this.add.image(shieldX, y, 'guiIconLevelBadge').setDisplaySize(66, 76);
    const shieldTxt = this.add
      .text(shieldX, y - 4, `${xpResult.oldLevel}`, {
        fontFamily: FONT,
        fontSize: '30px',
        color: '#ffffff',
        stroke: '#061a38',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    root.add([track, fill, xpText, shield, shieldTxt]);

    // Animate XP bar smoothly after a short delay
    this.time.delayedCall(380, () => {
      if (!fill.active) return;
      const targetXp = xpResult.leveledUp ? xpResult.oldXpNeeded : xpResult.newXp;
      this.tweens.addCounter({
        from: 0,
        to: 1,
        duration: 680,
        ease: 'Cubic.easeOut',
        onUpdate: tw => {
          if (!fill.active) return;
          const t = tw.getValue() ?? 0;
          const curRatio = Phaser.Math.Linear(startRatio, endRatio, t);
          const curW = Math.max(24, maxFillW * curRatio);
          fill.setSize(curW / fillScale, 48);
          const curVal = Math.round(Phaser.Math.Linear(xpResult.oldXp, targetXp, t));
          xpText.setText(`${curVal}/${xpResult.oldXpNeeded}`);
        },
        onComplete: () => {
          if (!fill.active) return;
          if (xpResult.leveledUp) {
            shieldTxt.setText(`${xpResult.newLevel}`);
            xpText.setText(`${xpResult.newXp}/${xpResult.newXpNeeded}`);
            this.tweens.add({
              targets: shield,
              scaleX: shield.scaleX * 1.24,
              scaleY: shield.scaleY * 1.24,
              duration: 160,
              yoyo: true,
              ease: 'Back.easeOut',
            });
            this.tweens.add({
              targets: shieldTxt,
              scaleX: 1.24,
              scaleY: 1.24,
              duration: 160,
              yoyo: true,
              ease: 'Back.easeOut',
            });
          }
          if (onFillDone) {
            this.time.delayedCall(260, onFillDone);
          }
        },
      });
    });
  }

  private addRewardPills(root: Phaser.GameObjects.Container, y: number, coins: number, xp: number): void {
    const items: Array<{ icon: string; text: string; color: string }> = [];
    if (coins > 0) items.push({ icon: 'guiIconGold', text: `+${coins}`, color: '#ffd54f' });
    if (xp > 0) items.push({ icon: 'guiIconStarOn', text: `+${xp} XP`, color: '#7dd3fc' });
    if (items.length === 0) return;

    const pillW = 195;
    const gap = 20;
    const startX = LOGICAL_W / 2 - ((items.length - 1) * (pillW + gap)) / 2;

    items.forEach((it, idx) => {
      const px = startX + idx * (pillW + gap);
      const pill = createCasualCard(this, px, y, pillW, 56, 16, 0x0b224f, 0x38bdf8, 0.96);
      const icon = this.add.image(px - 48, y, it.icon).setDisplaySize(34, 34);
      const txt = this.add
        .text(px + 14, y - 1, it.text, {
          fontFamily: FONT,
          fontSize: '25px',
          color: it.color,
          stroke: '#07142b',
          strokeThickness: 5,
          resolution: 2,
        })
        .setOrigin(0.5);
      root.add([pill, icon, txt]);
    });
  }

  /** Unified Defeat / Game Over modal: shows rewards, XP bar, Continue (with coin icon), Try Again, and Exit in one step. */
  private showFailedPopup(): void {
    const { config, storage, audio } = this.ctx;
    if (this.session.mode === 'StarHunter' && !this.matchRewardGranted) {
      storage.addStars(this.session.getStarProgress().stars);
    }

    const prog = this.matchRewardGranted
      ? {
          stars: 0,
          coins: 0,
          xp: 0,
          xpResult: {
            oldLevel: storage.getPlayerLevel(),
            oldXp: storage.getPlayerXp(),
            oldXpNeeded: storage.getXpNeeded(),
            newLevel: storage.getPlayerLevel(),
            newXp: storage.getPlayerXp(),
            newXpNeeded: storage.getXpNeeded(),
            leveledUp: false,
            levelsGained: [],
            levelUpRewards: [],
          },
        }
      : this.computeMatchProgression(false);
    this.matchRewardGranted = true;

    const root = this.createPopupBase('FIM DE JOGO', 640);
    const info = this.add
      .text(LOGICAL_W / 2, 412, `PONTUAÇÃO: ${this.session.scoreTracker.score}`, {
        fontFamily: FONT,
        fontSize: '36px',
        color: '#ffffff',
        stroke: '#0d152a',
        strokeThickness: 6,
        resolution: 2,
      })
      .setOrigin(0.5);
    root.add(info);

    this.addRewardPills(root, 488, prog.coins, prog.xp);

    let levelUpShown = false;
    const triggerLevelUp = () => {
      if (levelUpShown || !prog.xpResult.leveledUp) return;
      levelUpShown = true;
      this.showLevelUpPopup(prog.xpResult, () => {
        // Stay on Game Over modal ready to continue, retry, or exit
      });
    };

    this.addAnimatedXpBar(root, LOGICAL_W / 2, 582, prog.xpResult, triggerLevelUp);

    // Primary Action: CONTINUAR with real Coin Icon + Price (no "BZ" text)
    const contY = 716;
    const contW = 440;
    const contBg = createGuiButton9Slice(this, LOGICAL_W / 2, contY, contW, 82, 'guiBtnGreen');
    const contLbl = this.add
      .text(LOGICAL_W / 2 - 58, contY - 4, 'CONTINUAR', {
        fontFamily: FONT,
        fontSize: '28px',
        color: '#ffffff',
        stroke: '#0c3b16',
        strokeThickness: 6,
        resolution: 2,
      })
      .setOrigin(0.5);

    const pricePill = this.add.graphics();
    pricePill.fillStyle(0x0a2e14, 0.72);
    pricePill.fillRoundedRect(LOGICAL_W / 2 + 54, contY - 26, 124, 46, 12);
    pricePill.lineStyle(2, 0x86efac, 0.7);
    pricePill.strokeRoundedRect(LOGICAL_W / 2 + 54, contY - 26, 124, 46, 12);

    const coinIcon = this.add.image(LOGICAL_W / 2 + 86, contY - 3, 'guiIconGold').setDisplaySize(32, 32);
    const priceTxt = this.add
      .text(LOGICAL_W / 2 + 136, contY - 3, `${config.continuePrice}`, {
        fontFamily: FONT,
        fontSize: '26px',
        color: '#ffd54f',
        stroke: '#07142b',
        strokeThickness: 5,
        resolution: 2,
      })
      .setOrigin(0.5);

    const contZone = this.add.zone(LOGICAL_W / 2, contY, contW, 82).setInteractive({ useHandCursor: true });
    contZone.on('pointerup', () => {
      audio.playSfx('click');
      if (!storage.consumeCoins(config.continuePrice)) {
        this.ctx.modal.showCoinsShop(() => {}, 'coins');
        return;
      }
      this.clearPopup();
      this.session.revive();
      this.rebuildDeckAndHoldVisuals();
      this.refreshModeIndicators();
    });
    root.add([contBg, contLbl, pricePill, coinIcon, priceTxt, contZone]);

    // Secondary Actions side-by-side: SAIR (left) & TENTAR DE NOVO (right) — 1 tap, no extra confirmation modal!
    this.addPopupButton(root, LOGICAL_W / 2 - 115, 822, 210, 'guiBtnGray', 'SAIR', () => {
      this.clearPopup();
      this.session.confirmFail();
      if (this.session.mode === 'Classic') storage.setClassicSave(null);
      this.scene.start('MainMenu');
    });
    this.addPopupButton(root, LOGICAL_W / 2 + 115, 822, 210, 'guiBtnBlue', 'TENTAR DE NOVO', () => {
      this.clearPopup();
      this.session.confirmFail();
      if (this.session.mode === 'Classic') storage.setClassicSave(null);
      this.scene.restart();
    });
  }

  /**
   * Stage Clear modal inspired by Reference Image 1:
   * Orange star ribbon + 3 animated arched stars + BZ/XP rewards + animated XP bar.
   */
  private showWinPopup(): void {
    const { audio, levels } = this.ctx;
    this.clearPopup();
    audio.playSfx('coins');

    const prog = this.computeMatchProgression(true);

    const h = this.scale.height;
    const offsetY = Math.round((h - 1280) / 2);
    const wrapper = this.add.container(0, 0).setDepth(100);
    this.popupContainer = wrapper;

    const dim = this.add.rectangle(LOGICAL_W / 2, h / 2, LOGICAL_W, h, 0x050a18, 0.86).setInteractive();
    const root = this.add.container(0, offsetY);
    wrapper.add([dim, root]);

    // Top Orange Ribbon with stars on both ends (Reference Image 1)
    const ribbonY = 232;
    const ribbonW = 540;
    const ribbonH = 96;
    const rScale = ribbonH / 160;
    const ribbon = this.add
      .nineslice(LOGICAL_W / 2, ribbonY, 'guiTitleRibbonOrange', undefined, ribbonW / rScale, 160, 100, 100, 0, 0)
      .setScale(rScale);
    const starLeft = this.add.image(LOGICAL_W / 2 - 206, ribbonY - 6, 'guiTitleRibbonStar').setDisplaySize(34, 34);
    const starRight = this.add.image(LOGICAL_W / 2 + 206, ribbonY - 6, 'guiTitleRibbonStar').setDisplaySize(34, 34);
    const title = this.add
      .text(LOGICAL_W / 2, ribbonY - 7, 'FASE CONCLUÍDA!', {
        fontFamily: FONT,
        fontSize: '36px',
        color: '#ffffff',
        stroke: '#3b1500',
        strokeThickness: 8,
      })
      .setOrigin(0.5);
    root.add([ribbon, starLeft, starRight, title]);

    // 3 Big Arched Stars (center larger & elevated)
    const starLayout = [
      { x: LOGICAL_W / 2 - 134, y: 404, size: 120, angle: -14 },
      { x: LOGICAL_W / 2, y: 368, size: 156, angle: 0 },
      { x: LOGICAL_W / 2 + 134, y: 404, size: 120, angle: 14 },
    ];

    starLayout.forEach((cfg, idx) => {
      // Dark silhouette base for every star
      const base = this.add
        .image(cfg.x, cfg.y, 'guiIconStarOn')
        .setDisplaySize(cfg.size, cfg.size)
        .setAngle(cfg.angle)
        .setTint(0x162447)
        .setAlpha(0.75);
      root.add(base);

      if (idx < prog.stars) {
        const glow = this.add
          .image(cfg.x, cfg.y, 'fxCircleGlow')
          .setDisplaySize(cfg.size * 1.45, cfg.size * 1.45)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setTint(0xffd54f)
          .setAlpha(0);
        const lit = this.add
          .image(cfg.x, cfg.y, 'guiIconStarOn')
          .setDisplaySize(cfg.size, cfg.size)
          .setAngle(cfg.angle)
          .setScale(0);
        root.add([glow, lit]);

        const targetScaleX = cfg.size / lit.width;
        const targetScaleY = cfg.size / lit.height;
        this.time.delayedCall(180 + idx * 210, () => {
          if (!lit.active) return;
          audio.playCombo(idx + 1);
          this.tweens.add({
            targets: lit,
            scaleX: targetScaleX,
            scaleY: targetScaleY,
            duration: 340,
            ease: 'Back.easeOut',
          });
          this.tweens.add({
            targets: glow,
            alpha: { from: 0.9, to: 0.28 },
            duration: 420,
            ease: 'Cubic.easeOut',
          });
        });
      }
    });

    // Performance subtitle explaining star count
    const perfText = this.add
      .text(
        LOGICAL_W / 2,
        498,
        `NÍVEL ${this.session.levelNumber}  •  JOGADAS: ${this.session.moveCount}  •  COMBO MÁX: x${Math.max(1, this.session.maxCombo)}`,
        {
          fontFamily: FONT,
          fontSize: '19px',
          color: '#cbd5e1',
          stroke: '#07142b',
          strokeThickness: 4,
        },
      )
      .setOrigin(0.5);
    root.add(perfText);

    // Rewards earned in this match (+BZ & +XP)
    this.addRewardPills(root, 566, prog.coins, prog.xp);

    // Animated Player XP Bar (Reference Image 1)
    let levelUpShown = false;
    const triggerLevelUp = () => {
      if (levelUpShown || !prog.xpResult.leveledUp) return;
      levelUpShown = true;
      this.showLevelUpPopup(prog.xpResult, () => {
        // Returns cleanly to Stage Clear buttons after claiming Level Up
      });
    };
    this.addAnimatedXpBar(root, LOGICAL_W / 2, 668, prog.xpResult, triggerLevelUp);

    // Action Buttons
    const hasNext = this.session.levelNumber < levels.getAllLevels().length;
    if (hasNext) {
      this.addPopupButton(root, LOGICAL_W / 2, 815, 370, 'guiBtnGreen', 'PRÓXIMO NÍVEL', () => {
        this.clearPopup();
        this.ctx.launchParams = { mode: 'GemsOut', levelNumber: this.session.levelNumber + 1 };
        this.scene.restart();
      });
    }
    this.addPopupButton(root, LOGICAL_W / 2, 912, 370, 'guiBtnBlue', 'MAPA', () => {
      this.clearPopup();
      this.scene.start('MainMenu');
    });
  }

  /**
   * Full-screen LEVEL UP! celebration modal inspired by Reference Image 2:
   * Smooth fade-in backdrop + dramatic shield slam with shockwave & sparkles +
   * animated "LEVEL UP!" title + cascading REWARDS cards + Continue button.
   */
  private showLevelUpPopup(xpResult: XpGainResult, onContinue: () => void): void {
    const { audio } = this.ctx;
    audio.playSfx('spinBonus');

    const h = this.scale.height;
    const offsetY = Math.round((h - 1280) / 2);
    const splitY = 760 + offsetY;
    const wrapper = this.add.container(0, 0).setDepth(160).setAlpha(0);
    this.tweens.add({
      targets: wrapper,
      alpha: 1,
      duration: 220,
      ease: 'Cubic.easeOut',
    });

    // Two-tone royal navy backdrop matching Reference Image 2 (covers any dynamic height)
    const topBg = this.add.rectangle(LOGICAL_W / 2, splitY / 2, LOGICAL_W, splitY, 0x0c3470, 0.98).setInteractive();
    const bottomH = Math.max(400, h - splitY);
    const bottomBg = this.add.rectangle(LOGICAL_W / 2, splitY + bottomH / 2, LOGICAL_W, bottomH, 0x071a3b, 0.99);
    const dividerLine = this.add.rectangle(LOGICAL_W / 2, splitY, LOGICAL_W, 4, 0x1d4ed8, 0.55);

    const overlay = this.add.container(0, offsetY);
    wrapper.add([topBg, bottomBg, dividerLine, overlay]);

    // Rotating cyan-blue light burst blooming behind shield
    const rays = this.add
      .image(LOGICAL_W / 2, 410, 'rays')
      .setDisplaySize(760, 760)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0x38bdf8)
      .setAlpha(0);
    const raysScaleX = rays.scaleX;
    const raysScaleY = rays.scaleY;
    rays.setScale(raysScaleX * 0.25, raysScaleY * 0.25);

    const glow = this.add
      .image(LOGICAL_W / 2, 410, 'fxGlow')
      .setDisplaySize(540, 540)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0x38bdf8)
      .setAlpha(0);
    const glowScaleX = glow.scaleX;
    const glowScaleY = glow.scaleY;
    glow.setScale(glowScaleX * 0.3, glowScaleY * 0.3);

    this.tweens.add({
      targets: rays,
      angle: 360,
      duration: 18000,
      repeat: -1,
      ease: 'Linear',
    });

    const subtitle = this.add
      .text(LOGICAL_W / 2, 172, 'Você alcançou o próximo nível!', {
        fontFamily: FONT,
        fontSize: '30px',
        color: '#ffffff',
        stroke: '#061530',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setAlpha(0);

    // Giant Level Shield: slams smoothly from above with shockwave + gentle float
    const shieldGroup = this.add.container(LOGICAL_W / 2, 330).setScale(1.75).setAlpha(0);
    const shieldImg = this.add.image(0, 0, 'guiIconLevelFrame').setDisplaySize(224, 242);
    const levelTxt = this.add
      .text(0, -10, `${xpResult.newLevel}`, {
        fontFamily: FONT,
        fontSize: '96px',
        color: '#ffffff',
        stroke: '#061a38',
        strokeThickness: 12,
      })
      .setOrigin(0.5);
    shieldGroup.add([shieldImg, levelTxt]);

    // Shockwave ring + bright flash triggered on shield landing
    const impactFlash = this.add
      .image(LOGICAL_W / 2, 410, 'fxCircleGlow')
      .setDisplaySize(160, 160)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xe0f2fe)
      .setAlpha(0);
    const impactRing = this.add
      .image(LOGICAL_W / 2, 410, 'vfxRing')
      .setDisplaySize(140, 140)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0x7dd3fc)
      .setAlpha(0);

    this.time.delayedCall(90, () => {
      if (!shieldGroup.active) return;
      this.tweens.add({
        targets: shieldGroup,
        y: 410,
        scaleX: 1,
        scaleY: 1,
        alpha: 1,
        duration: 320,
        ease: 'Cubic.easeOut',
        onComplete: () => {
          if (!shieldGroup.active) return;
          this.cameras.main.shake(120, 0.005);

          // Bloom rays & glow on landing
          this.tweens.add({
            targets: rays,
            scaleX: raysScaleX,
            scaleY: raysScaleY,
            alpha: 0.28,
            duration: 380,
            ease: 'Cubic.easeOut',
          });
          this.tweens.add({
            targets: glow,
            scaleX: glowScaleX,
            scaleY: glowScaleY,
            alpha: 0.72,
            duration: 340,
            ease: 'Cubic.easeOut',
          });

          // Impact flash & shockwave ring
          impactFlash.setAlpha(0.95);
          this.tweens.add({
            targets: impactFlash,
            displayWidth: 520,
            displayHeight: 520,
            alpha: 0,
            duration: 360,
            ease: 'Cubic.easeOut',
          });
          impactRing.setAlpha(0.9);
          this.tweens.add({
            targets: impactRing,
            displayWidth: 480,
            displayHeight: 480,
            alpha: 0,
            duration: 420,
            ease: 'Cubic.easeOut',
          });

          // Celebratory sparkle burst radiating from behind the shield
          for (let i = 0; i < 12; i++) {
            const ang = (Math.PI * 2 * i) / 12 + Phaser.Math.FloatBetween(-0.18, 0.18);
            const dist = Phaser.Math.FloatBetween(150, 260);
            const burstStar = this.add
              .image(LOGICAL_W / 2, 410, i % 2 === 0 ? 'fxStarYellow' : 'vfxSparkDot')
              .setDisplaySize(i % 2 === 0 ? 24 : 16, i % 2 === 0 ? 24 : 16)
              .setBlendMode(Phaser.BlendModes.ADD)
              .setTint(i % 3 === 0 ? 0xfde047 : 0x7dd3fc);
            overlay.add(burstStar);
            this.tweens.add({
              targets: burstStar,
              x: LOGICAL_W / 2 + Math.cos(ang) * dist,
              y: 410 + Math.sin(ang) * dist,
              angle: Phaser.Math.Between(-180, 180),
              alpha: 0,
              duration: Phaser.Math.Between(420, 620),
              ease: 'Cubic.easeOut',
              onComplete: () => burstStar.destroy(),
            });
          }

          // Subtle living float after landing
          this.tweens.add({
            targets: shieldGroup,
            y: 403,
            duration: 1400,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut',
          });
        },
      });
    });

    // 4 twinkling sparkles around the shield (Reference Image 2)
    const sparkles: Phaser.GameObjects.Image[] = [];
    const sparkCoords = [
      { x: LOGICAL_W / 2 - 150, y: 315, s: 22 },
      { x: LOGICAL_W / 2 + 150, y: 375, s: 34 },
      { x: LOGICAL_W / 2 - 140, y: 492, s: 34 },
      { x: LOGICAL_W / 2 + 132, y: 505, s: 20 },
    ];
    sparkCoords.forEach((sp, i) => {
      const star = this.add
        .image(sp.x, sp.y, 'fxStarYellow')
        .setDisplaySize(sp.s, sp.s)
        .setTint(0xe0f2fe)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0);
      const baseSx = star.scaleX;
      const baseSy = star.scaleY;
      this.time.delayedCall(340 + i * 70, () => {
        if (!star.active) return;
        this.tweens.add({
          targets: star,
          alpha: { from: 0.35, to: 1 },
          scaleX: { from: baseSx * 0.75, to: baseSx * 1.25 },
          scaleY: { from: baseSy * 0.75, to: baseSy * 1.25 },
          duration: 620 + i * 140,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      });
      sparkles.push(star);
    });

    const heading = this.add
      .text(LOGICAL_W / 2, 620, 'LEVEL UP!', {
        fontFamily: FONT,
        fontSize: '74px',
        color: '#ffffff',
        stroke: '#061530',
        strokeThickness: 12,
      })
      .setOrigin(0.5)
      .setScale(0.35)
      .setAlpha(0);

    // Pop in title & slide in subtitle cleanly
    this.time.delayedCall(260, () => {
      if (!heading.active) return;
      this.tweens.add({
        targets: heading,
        scaleX: 1,
        scaleY: 1,
        alpha: 1,
        duration: 340,
        ease: 'Back.easeOut',
      });
      this.tweens.add({
        targets: subtitle,
        y: 195,
        alpha: 1,
        duration: 280,
        ease: 'Cubic.easeOut',
      });
    });

    // Rewards Section Header ("── ◆ RECOMPENSAS ◆ ──")
    const rewY = 815;
    const rewLabel = this.add
      .text(LOGICAL_W / 2, rewY, 'RECOMPENSAS', {
        fontFamily: FONT,
        fontSize: '22px',
        color: '#93c5fd',
        stroke: '#061530',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    const leftLine = this.add.rectangle(LOGICAL_W / 2 - 165, rewY, 130, 3, 0x3b82f6, 0.65);
    const rightLine = this.add.rectangle(LOGICAL_W / 2 + 165, rewY, 130, 3, 0x3b82f6, 0.65);

    overlay.add([
      rays,
      glow,
      impactRing,
      impactFlash,
      subtitle,
      shieldGroup,
      ...sparkles,
      heading,
      rewLabel,
      leftLine,
      rightLine,
    ]);

    // Reward Cards (Reference Image 2 square dark-blue cards)
    const rewards: LevelUpRewardItem[] = xpResult.levelUpRewards;
    const cardW = 152;
    const cardH = 160;
    const gap = 22;
    const startX = LOGICAL_W / 2 - ((rewards.length - 1) * (cardW + gap)) / 2;
    const cardsY = 935;

    const iconForReward = (r: LevelUpRewardItem): string => {
      if (r.type === 'coins') return 'guiIconGold';
      switch (r.powerUpId) {
        case 'rotate':
          return 'guiPictoRefresh';
        case 'swap':
          return 'guiIconEnergy';
        case 'bomb':
          return 'guiIconBomb';
        default:
          return 'guiIconHammer';
      }
    };

    rewards.forEach((r, idx) => {
      const cx = startX + idx * (cardW + gap);
      const cardGroup = this.add.container(cx, cardsY).setScale(0);
      const cardBg = createCasualCard(this, 0, 0, cardW, cardH, 20, 0x0e2a5e, 0x3b82f6, 0.98);
      const icon = this.add.image(0, -24, iconForReward(r)).setDisplaySize(72, 72);
      const amtTxt = this.add
        .text(0, 38, r.type === 'coins' ? `${r.amount}` : `+${r.amount}`, {
          fontFamily: FONT,
          fontSize: '28px',
          color: r.type === 'coins' ? '#ffd54f' : '#ffffff',
          stroke: '#061530',
          strokeThickness: 5,
        })
        .setOrigin(0.5);
      const subTxt = this.add
        .text(0, 62, r.label.toUpperCase(), {
          fontFamily: FONT,
          fontSize: '13px',
          color: '#93c5fd',
        })
        .setOrigin(0.5);

      cardGroup.add([cardBg, icon, amtTxt, subTxt]);
      overlay.add(cardGroup);

      this.time.delayedCall(260 + idx * 120, () => {
        if (!cardGroup.active) return;
        this.tweens.add({
          targets: cardGroup,
          scaleX: 1,
          scaleY: 1,
          duration: 320,
          ease: 'Back.easeOut',
        });
      });
    });

    // Bright Green "CONTINUAR" button at bottom
    this.addPopupButton(overlay, LOGICAL_W / 2, 1110, 340, 'guiBtnGreen', 'CONTINUAR', () => {
      wrapper.destroy();
      onContinue();
    });
  }
}
