import * as Phaser from 'phaser';
import type { AppContext } from '../appContext';
import { makeRng } from '../game/rng';
import { GameSession } from '../game/session';
import type { DeckShape, GridPos, PlacementResult } from '../game/types';
import { seedFrom } from '../hook';
import { createSmallIconButton, fitIcon, KIT_FONT } from '../ui/kitHelpers';

const LOGICAL_W = 720;
const BOARD_MAX_PX = 624;
const BOARD_CENTER_Y = 540;
const DECK_Y = 1085;
const DRAG_VERTICAL_OFFSET = 130;
const BG_KEYS = ['uiBgBlue', 'uiBgSky', 'uiBgPurple', 'uiBgBrown', 'uiBgLightGray'] as const;

/**
 * Main Gameplay Scene for both Classic (Endless) and Adventure (Levels) modes.
 */
export class GameScene extends Phaser.Scene {
  private readonly ctx: AppContext;
  private session!: GameSession;

  private cellSize = 78;
  private boardLeft = 48;
  private boardTop = 228;

  private cellSprites: Array<Array<{ block: Phaser.GameObjects.Image | null; bonus: Phaser.GameObjects.Image | null }>> = [];
  private previewSprites: Phaser.GameObjects.Image[] = [];
  private lineHighlightRects: Phaser.GameObjects.Rectangle[] = [];
  private deckContainers: Array<Phaser.GameObjects.Container | null> = [null, null, null];
  private dragContainer: Phaser.GameObjects.Container | null = null;
  private draggingSlot: number | null = null;
  private hoverOrigin: GridPos | null = null;

  private scoreText!: Phaser.GameObjects.Text;
  private bestOrLevelText!: Phaser.GameObjects.Text;
  private targetTextNodes: Map<string, Phaser.GameObjects.Text> = new Map();
  private targetContainer!: Phaser.GameObjects.Container;
  private targetBg!: Phaser.GameObjects.NineSlice;
  private boardOutline!: Phaser.GameObjects.Image;

  private popupContainer: Phaser.GameObjects.Container | null = null;
  private countdownTimer: Phaser.Time.TimerEvent | null = null;

  constructor(ctx: AppContext) {
    super('Game');
    this.ctx = ctx;
  }

  create(): void {
    const { width, height } = this.scale;
    const { mode, levelNumber } = this.ctx.launchParams;
    const { levels, storage, config } = this.ctx;

    // Background cycled per level using CasualStrategyUI backgrounds
    const bgKey = BG_KEYS[(levelNumber - 1) % BG_KEYS.length];
    this.add.image(width / 2, height / 2, bgKey).setDisplaySize(width, height);

    const levelDef = mode === 'Classic' ? levels.getClassicLevel() : levels.getLevelByNumber(levelNumber);
    const colorIds = this.ctx.items.filter(i => i.id > 0).map(i => i.id);
    const rng = makeRng(seedFrom(config.seed) + (mode === 'Adventure' ? levelNumber * 31 : 0));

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
    this.rebuildDeckVisuals();
    this.setupDragInput();

    // Save Classic progress on scene shutdown
    this.events.once('shutdown', () => {
      this.persistClassicIfPlaying();
    });
  }

  private computeBoardMetrics(): void {
    const maxDim = Math.max(this.session.board.rows, this.session.board.columns);
    this.cellSize = Math.floor(BOARD_MAX_PX / maxDim);
    const boardW = this.cellSize * this.session.board.columns;
    const boardH = this.cellSize * this.session.board.rows;
    this.boardLeft = Math.floor((LOGICAL_W - boardW) / 2);
    this.boardTop = Math.floor(BOARD_CENTER_Y - boardH / 2);
  }

  private createHud(): void {
    const { i18n, storage, audio } = this.ctx;
    const { mode, levelNumber } = this.ctx.launchParams;

    // Pause SmallBtn (9-slice + proportional icon)
    createSmallIconButton(this, 60, 64, 72, 'uiSmallBtnBlue', 'uiIconPause', () => {
      if (this.session.phase !== 'Playing') return;
      audio.playSfx('click');
      this.session.pause();
      this.showPausePopup();
    });

    // Top-right Mode / Best / Level pill (9-slice)
    if (mode === 'Classic') {
      this.add.nineslice(LOGICAL_W - 125, 64, 'uiTextPill', undefined, 194, 58, 42, 42, 24, 24);
      fitIcon(this.add.image(LOGICAL_W - 188, 64, 'uiIconTrophy'), 34, 34);
      this.bestOrLevelText = this.add
        .text(LOGICAL_W - 156, 66, `${Math.max(storage.getBestScore(), this.session.scoreTracker.score)}`, {
          fontFamily: KIT_FONT,
          fontSize: '28px',
          color: '#ffd54f',
          stroke: '#0f172a',
          strokeThickness: 5,
        })
        .setOrigin(0, 0.5);
    } else {
      this.add.nineslice(LOGICAL_W - 128, 66, 'uiRibbonYellow', undefined, 224, 62, 70, 70, 0, 0);
      this.bestOrLevelText = this.add
        .text(LOGICAL_W - 128, 63, i18n.t('LEVEL', { level: levelNumber }), {
          fontFamily: KIT_FONT,
          fontSize: '23px',
          color: '#ffffff',
          stroke: '#593300',
          strokeThickness: 5,
        })
        .setOrigin(0.5);
    }

    // Center Score / Target HUD pill (9-slice, dynamically sized in refreshTargetHud)
    this.targetBg = this.add.nineslice(LOGICAL_W / 2, 142, 'uiPanelSmallTop', undefined, 320, 76, 24, 24, 18, 18);
    this.scoreText = this.add
      .text(LOGICAL_W / 2, 144, `${this.session.scoreTracker.score}`, {
        fontFamily: KIT_FONT,
        fontSize: '42px',
        color: '#ffffff',
        stroke: '#0f172a',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.targetContainer = this.add.container(LOGICAL_W / 2, 144);
    this.refreshTargetHud();
  }

  private refreshTargetHud(): void {
    this.targetContainer.removeAll(true);
    this.targetTextNodes.clear();

    if (this.session.mode === 'Classic') {
      this.targetBg.setSize(300, 76);
      this.scoreText.setVisible(true);
      this.scoreText.setText(`${this.session.scoreTracker.score}`);
      return;
    }

    const targets = this.session.targetTracker.targets;
    if (targets.length === 1 && targets[0].type === 'score') {
      this.targetBg.setSize(340, 76);
      this.scoreText.setVisible(true);
      this.scoreText.setText(`${this.session.scoreTracker.score} / ${targets[0].total}`);
      return;
    }

    this.scoreText.setVisible(false);
    const spacing = targets.length >= 4 ? 124 : 136;
    const pillW = Math.max(260, targets.length * spacing + 54);
    this.targetBg.setSize(pillW, 76);
    const startX = -((targets.length - 1) * spacing) / 2;

    targets.forEach((t, i) => {
      const x = startX + i * spacing;
      if (t.type === 'bonus' && t.bonusItemId !== null) {
        const icon = fitIcon(this.add.image(x - 22, 0, `bonus${t.bonusItemId}`), 44, 44);
        const txt = this.add
          .text(x + 12, 2, `${t.remaining}`, {
            fontFamily: KIT_FONT,
            fontSize: '30px',
            color: t.remaining <= 0 ? '#4cd964' : '#ffffff',
            stroke: '#101830',
            strokeThickness: 5,
          })
          .setOrigin(0, 0.5);
        this.targetContainer.add([icon, txt]);
        this.targetTextNodes.set(`bonus_${t.bonusItemId}`, txt);
      }
    });
  }

  private createBoardVisuals(): void {
    const boardW = this.cellSize * this.session.board.columns;
    const boardH = this.cellSize * this.session.board.rows;

    // Outer frame (tinted dark navy, as Unity sprites are white 9-slice templates)
    this.add
      .image(this.boardLeft + boardW / 2, this.boardTop + boardH / 2, 'fieldBorder')
      .setDisplaySize(boardW + 26, boardH + 26)
      .setTint(0x111b36);

    // Subtle crisp border around the board
    const borderFrame = this.add.graphics();
    borderFrame.lineStyle(3, 0x3b5998, 0.9);
    borderFrame.strokeRoundedRect(this.boardLeft - 10, this.boardTop - 10, boardW + 20, boardH + 20, 18);

    // Combo glow outline
    this.boardOutline = this.add
      .image(this.boardLeft + boardW / 2, this.boardTop + boardH / 2, 'fieldOutline')
      .setDisplaySize(boardW + 44, boardH + 44)
      .setVisible(false);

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
            .setTint(isEven ? 0x1a2749 : 0x22325c);
          if (cell.highlighted) {
            const hl = this.add.rectangle(cx, cy, this.cellSize - 4, this.cellSize - 4, 0x609fff, 0.25);
            hl.setStrokeStyle(2, 0x609fff, 0.9);
          }
        }
        rowArr.push({ block: null, bonus: null });
      }
      this.cellSprites.push(rowArr);
    }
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

  private rebuildDeckVisuals(): void {
    for (let i = 0; i < 3; i++) {
      this.deckContainers[i]?.destroy();
      this.deckContainers[i] = null;

      const shape = this.session.deck[i];
      if (!shape) continue;

      const slotX = 140 + i * 220;
      const miniSize = 36;
      const container = this.createShapeContainer(shape, miniSize);
      container.setPosition(slotX, DECK_Y);

      const fits = this.session.canDeckSlotFit(i);
      container.setAlpha(fits ? 1 : 0.28);

      const hit = this.add.zone(0, 0, 190, 190).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (this.session.phase !== 'Playing') return;
        this.startDragging(i, pointer);
      });
      container.add(hit);

      this.deckContainers[i] = container;
    }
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
      if (this.draggingSlot === null || !this.dragContainer) return;
      this.updateDragPosition(pointer);
    });

    this.input.on('pointerup', () => {
      if (this.draggingSlot === null) return;
      this.finishDragging();
    });
  }

  private startDragging(slotIndex: number, pointer: Phaser.Input.Pointer): void {
    const shape = this.session.deck[slotIndex];
    if (!shape) return;

    this.draggingSlot = slotIndex;
    this.deckContainers[slotIndex]?.setVisible(false);

    this.dragContainer = this.createShapeContainer(shape, this.cellSize);
    this.dragContainer.setDepth(50);
    this.updateDragPosition(pointer);
  }

  private updateDragPosition(pointer: Phaser.Input.Pointer): void {
    if (this.draggingSlot === null || !this.dragContainer) return;
    const shape = this.session.deck[this.draggingSlot];
    if (!shape) return;

    const dragX = pointer.x;
    const dragY = pointer.y - DRAG_VERTICAL_OFFSET;
    this.dragContainer.setPosition(dragX, dragY);

    // Compute top-left origin cell of the shape
    const topLeftX = dragX - (shape.width * this.cellSize) / 2;
    const topLeftY = dragY - (shape.height * this.cellSize) / 2;
    const originCol = Math.round((topLeftX - this.boardLeft) / this.cellSize);
    const originRow = Math.round((topLeftY - this.boardTop) / this.cellSize);

    this.clearPreview();
    if (this.session.board.canPlaceShapeAt(shape, originRow, originCol)) {
      this.hoverOrigin = { row: originRow, col: originCol };
      this.showPlacementPreview(shape, originRow, originCol);
    } else {
      this.hoverOrigin = null;
    }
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

    // Highlight rows & columns that would clear!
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

  private finishDragging(): void {
    const slot = this.draggingSlot;
    const origin = this.hoverOrigin;

    this.dragContainer?.destroy();
    this.dragContainer = null;
    this.draggingSlot = null;
    this.hoverOrigin = null;
    this.clearPreview();

    if (slot === null) return;

    if (origin) {
      const result = this.session.placeFromDeck(slot, origin.row, origin.col);
      if (result.placed) {
        this.onShapePlaced(result);
        return;
      }
    }

    // Invalid drop: restore deck slot visibility
    this.deckContainers[slot]?.setVisible(true);
  }

  private onShapePlaced(result: PlacementResult): void {
    const { audio, storage } = this.ctx;
    audio.playSfx('placeShape');
    audio.vibrate(14);

    if (result.linesCleared > 0) {
      audio.playSfx('blockDestruction');
      audio.playCombo(result.combo);
      this.cameras.main.shake(120, 0.005 * Math.min(3, result.linesCleared));

      if (result.combo > 1) {
        this.boardOutline.setVisible(true);
        this.spawnFloatingText(
          LOGICAL_W / 2,
          BOARD_CENTER_Y - 40,
          `COMBO x${result.combo}!  +${result.pointsAwarded}`,
          '#ffd54f',
        );
      } else {
        this.spawnFloatingText(LOGICAL_W / 2, BOARD_CENTER_Y - 40, `+${result.pointsAwarded}`, '#4cd964');
      }
    } else {
      this.boardOutline.setVisible(this.session.scoreTracker.combo > 1);
    }

    // Update Classic best score live
    if (this.session.mode === 'Classic') {
      const isNewBest = storage.updateBestScore(this.session.scoreTracker.score);
      if (isNewBest) {
        this.bestOrLevelText.setText(`${this.session.scoreTracker.score}`);
      }
      this.persistClassicIfPlaying();
    }

    this.syncBoardVisuals();
    this.refreshTargetHud();
    this.rebuildDeckVisuals();

    // Check Win / PreFailed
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
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '42px',
        fontStyle: 'bold',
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
      const state = this.session.exportClassicState(this.ctx.storage.getBestScore());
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

  private createDialogPopup(title: string, width = 560, height = 540): Phaser.GameObjects.Container {
    this.clearPopup();
    this.ctx.audio.playSfx('bannerIn');

    const root = this.add.container(0, 0).setDepth(100);
    const dim = this.add.rectangle(LOGICAL_W / 2, 640, LOGICAL_W, 1280, 0x060a16, 0.82).setInteractive();
    const outer = this.add.nineslice(LOGICAL_W / 2, 640, 'uiPanelBg', undefined, width, height, 52, 52, 56, 56);
    const inner = this.add.nineslice(
      LOGICAL_W / 2,
      668,
      'uiPanelBg2',
      undefined,
      width - 48,
      height - 130,
      40,
      40,
      40,
      40,
    );

    const heading = this.add
      .text(LOGICAL_W / 2, 640 - height / 2 + 46, title, {
        fontFamily: KIT_FONT,
        fontSize: '36px',
        color: '#ffffff',
        stroke: '#0f172a',
        strokeThickness: 7,
      })
      .setOrigin(0.5);

    root.add([dim, outer, inner, heading]);
    this.popupContainer = root;
    return root;
  }

  private createResultPopup(title: string, ribbonKey: string): Phaser.GameObjects.Container {
    this.clearPopup();
    this.ctx.audio.playSfx('bannerIn');

    const root = this.add.container(0, 0).setDepth(100);
    const dim = this.add.rectangle(LOGICAL_W / 2, 640, LOGICAL_W, 1280, 0x060a16, 0.82).setInteractive();

    // Exact 6Result.jpg layout: radial glow behind ribbon + UI_Panel_Result shield + proportional ribbon
    const glow = this.add
      .image(LOGICAL_W / 2, 395, 'uiResultEff')
      .setDisplaySize(380, 380)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.55);
    this.tweens.add({ targets: glow, angle: 360, duration: 14000, repeat: -1 });

    const shield = this.add.image(LOGICAL_W / 2, 630, 'uiPanelResult').setDisplaySize(540, 560);
    const ribbon = this.add.image(LOGICAL_W / 2, 390, ribbonKey).setDisplaySize(480, 112);

    const heading = this.add
      .text(LOGICAL_W / 2, 384, title, {
        fontFamily: KIT_FONT,
        fontSize: '38px',
        color: '#ffffff',
        stroke: '#0f172a',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    root.add([dim, glow, shield, ribbon, heading]);
    this.popupContainer = root;
    return root;
  }

  private addPopupButton(
    root: Phaser.GameObjects.Container,
    y: number,
    btnKey: string,
    label: string,
    onClick: () => void,
    w = 340,
    h = 84,
  ): void {
    const container = this.add.container(LOGICAL_W / 2, y);
    const vMargin = Math.min(30, Math.floor(h * 0.34));
    const bg = this.add.nineslice(0, 0, btnKey, undefined, w, h, 38, 38, vMargin, vMargin);
    const txt = this.add
      .text(0, -2, label, {
        fontFamily: KIT_FONT,
        fontSize: '26px',
        color: '#ffffff',
        stroke: '#0f172a',
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    container.add([bg, txt]);

    const zone = this.add.zone(LOGICAL_W / 2, y, w, h).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => container.setScale(0.95));
    zone.on('pointerout', () => container.setScale(1));
    zone.on('pointerup', () => {
      container.setScale(1);
      this.ctx.audio.playSfx('click');
      onClick();
    });
    root.add([container, zone]);
  }

  private showPausePopup(): void {
    const { i18n } = this.ctx;
    const root = this.createDialogPopup('PAUSED', 540, 520);
    this.addPopupButton(root, 540, 'uiBtnGreen', i18n.t('CONTINUE'), () => {
      this.clearPopup();
      this.session.resume();
    });
    this.addPopupButton(root, 645, 'uiBtnBlue', i18n.t('RETRY'), () => {
      this.clearPopup();
      if (this.session.mode === 'Classic') this.ctx.storage.setClassicSave(null);
      this.scene.restart();
    });
    this.addPopupButton(root, 750, 'uiBtnRed', i18n.t('EXITGAME'), () => {
      this.clearPopup();
      this.scene.start(this.session.mode === 'Adventure' ? 'Map' : 'MainMenu');
    });
  }

  private showPreFailedPopup(): void {
    const { i18n, config, storage, audio } = this.ctx;
    const root = this.createDialogPopup(i18n.t('ALMOST'), 560, 560);
    let remaining = config.failedTimerStart;

    const sub = this.add
      .text(LOGICAL_W / 2, 500, `${i18n.t('REVIVEWITHNEWSHAPES')}\n(${remaining}s)`, {
        fontFamily: KIT_FONT,
        fontSize: '25px',
        color: '#1e293b',
        align: 'center',
      })
      .setOrigin(0.5);
    root.add(sub);

    this.addPopupButton(root, 600, 'uiBtnYellow', `${i18n.t('CONTINUE')} (${config.continuePrice})`, () => {
      if (!storage.consumeCoins(config.continuePrice)) {
        this.ctx.modal.showCoinsShop();
        return;
      }
      this.clearPopup();
      this.session.revive();
      this.rebuildDeckVisuals();
    });

    this.addPopupButton(root, 700, 'uiBtnGreen', i18n.t('WHATCHADS'), () => {
      this.clearPopup();
      this.session.revive();
      this.rebuildDeckVisuals();
    });

    this.addPopupButton(root, 800, 'uiBtnDim', i18n.t('NO'), () => {
      this.clearPopup();
      this.session.confirmFail();
      this.persistClassicIfPlaying();
      this.showFailedPopup();
    });

    this.countdownTimer = this.time.addEvent({
      delay: 1000,
      repeat: config.failedTimerStart - 1,
      callback: () => {
        remaining--;
        audio.playSfx('warningTime', 0.5);
        sub.setText(`${i18n.t('REVIVEWITHNEWSHAPES')}\n(${remaining}s)`);
        if (remaining <= 0) {
          this.clearPopup();
          this.session.confirmFail();
          this.persistClassicIfPlaying();
          this.showFailedPopup();
        }
      },
    });
  }

  private showFailedPopup(): void {
    const { i18n, storage } = this.ctx;
    if (this.session.mode === 'Classic') {
      storage.setClassicSave(null);
    }
    const root = this.createResultPopup(i18n.t('YOULOSE'), 'uiRibbonRed');

    const rowBg = this.add.nineslice(LOGICAL_W / 2, 540, 'uiTextRow', undefined, 400, 68, 20, 20, 16, 16);
    const info = this.add
      .text(LOGICAL_W / 2, 542, `${i18n.t('YOURSCORE')}: ${this.session.scoreTracker.score}`, {
        fontFamily: KIT_FONT,
        fontSize: '30px',
        color: '#ffffff',
        stroke: '#0f172a',
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    root.add([rowBg, info]);

    this.addPopupButton(root, 680, 'uiBtnGreen', i18n.t('RETRY'), () => {
      this.clearPopup();
      this.scene.restart();
    }, 320, 86);
    this.addPopupButton(root, 785, 'uiBtnBlue', i18n.t('EXITGAME'), () => {
      this.clearPopup();
      this.scene.start(this.session.mode === 'Adventure' ? 'Map' : 'MainMenu');
    }, 320, 86);
  }

  private showWinPopup(): void {
    const { i18n, audio, levels } = this.ctx;
    audio.playSfx('coins');
    const root = this.createResultPopup(i18n.t('YOUWIN'), 'uiRibbonMint');

    const winIcon = fitIcon(this.add.image(LOGICAL_W / 2, 545, 'uiIconTrophy'), 120, 120);
    root.add(winIcon);

    const hasNext = this.session.levelNumber < levels.getAllLevels().length;
    if (hasNext) {
      this.addPopupButton(root, 685, 'uiBtnGreen', i18n.t('NEXTLEVEL'), () => {
        this.clearPopup();
        this.ctx.launchParams = { mode: 'Adventure', levelNumber: this.session.levelNumber + 1 };
        this.scene.restart();
      }, 320, 86);
    }
    this.addPopupButton(root, 790, 'uiBtnBlue', i18n.t('EXITGAME'), () => {
      this.clearPopup();
      this.scene.start('Map');
    }, 320, 86);
  }
}
