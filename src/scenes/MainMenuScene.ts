import * as Phaser from 'phaser';
import type { AppContext } from '../appContext';
import type { CanonicalMode } from '../services/storage';
import {
  createCasualCard,
  createGuiButton9Slice,
  createHudPill,
  GUI_FONT,
} from '../ui/guiHelpers';

interface ModeMeta {
  id: CanonicalMode;
  title: string;
  goal: string;
  bgKey: string;
  bgTint: number;
  accentHex: number;
  icon: string;
}

const MODES: ModeMeta[] = [
  {
    id: 'TimeAttack',
    title: 'TIME ATTACK',
    goal: 'Corra contra o tempo • +4s por linha!',
    bgKey: 'bg4',
    bgTint: 0xffb36b,
    accentHex: 0xf97316,
    icon: 'guiIconHourglass',
  },
  {
    id: 'StarHunter',
    title: 'STAR HUNTER',
    goal: 'Bata metas e colete estrelas!',
    bgKey: 'mainBg',
    bgTint: 0xffffff,
    accentHex: 0xfacc15,
    icon: 'guiIconStarOn',
  },
  {
    id: 'GemsOut',
    title: 'GEMS OUT',
    goal: 'Avance pela trilha coletando gemas!',
    bgKey: 'bg2',
    bgTint: 0xd8f8ff,
    accentHex: 0x22c55e,
    icon: 'guiIconGem',
  },
];

/**
 * Dynamic full-stage Home / Lobby scene:
 * - No static central card or title box
 * - Each of the 3 modes transforms the entire stage:
 *   - Time Attack: warm energy backdrop + animated Hourglass on glowing pedestal
 *   - Star Hunter: cosmic backdrop + animated Star on glowing pedestal
 *   - Gems Out: interactive winding Level Map trail right on the Home screen
 */
export class MainMenuScene extends Phaser.Scene {
  private readonly ctx: AppContext;
  private selectedIndex = 1; // Starts on Star Hunter (center), Time Attack (left), Gems Out (right)
  private coinsText!: Phaser.GameObjects.Text;
  private playerNameText!: Phaser.GameObjects.Text;
  private bgImage!: Phaser.GameObjects.Image;
  private stageContainer!: Phaser.GameObjects.Container;
  private playButtonContainer!: Phaser.GameObjects.Container;
  private playLabelText!: Phaser.GameObjects.Text;
  private selectorContainer!: Phaser.GameObjects.Container;

  constructor(ctx: AppContext) {
    super('MainMenu');
    this.ctx = ctx;
  }

  create(): void {
    const { width, height } = this.scale;
    const { storage, audio, modal, todayIso } = this.ctx;

    this.input.once('pointerup', () => audio.startMusic());

    // Dynamic full-screen background per mode
    this.bgImage = this.add.image(width / 2, height / 2, MODES[this.selectedIndex].bgKey).setDisplaySize(width, height);

    // Dynamic center stage (Pedestal or Level Trail)
    this.stageContainer = this.add.container(0, 0);

    // Top Header Bar
    this.createTopBar(width);

    // Side Shortcut Stacks (3 left, 3 right)
    this.createSideShortcuts(width);

    // Prominent Hero Play Button positioned lower with clean clearance above bottom tabs
    this.createPlayButton(width / 2, 1042);

    // Full-width 3-tab Bottom Bar
    this.selectorContainer = this.add.container(0, 0);

    this.renderModeStage();
    this.renderModeSelector();

    if (storage.canClaimDailyBonus(todayIso) && !this.registry.get('dailyShown')) {
      this.registry.set('dailyShown', true);
      this.time.delayedCall(400, () => modal.showDailyBonus(() => this.refreshHud()));
    }
  }

  private createTopBar(width: number): void {
    const { storage, audio, modal } = this.ctx;

    const barH = 104;
    const bar = this.add.graphics().setDepth(20);
    bar.fillStyle(0x061b40, 0.8);
    bar.fillRect(0, 0, width, barH);
    bar.lineStyle(2, 0x1d4ed8, 0.45);
    bar.lineBetween(0, barH, width, barH);

    // LEFT: Level Shield + Player Name + GUI Pro Slider_Basic01
    const levelNum = storage.getUnlockedLevel();
    const xpBarX = 62;
    const xpBarY = 70;
    const xpBarW = 200;
    const xpBarH = 28;
    const xpRatio = Math.min(1, (((levelNum - 1) % 10) + 1) / 10);

    this.add
      .nineslice(xpBarX, xpBarY, 'guiSlider01Bg', undefined, xpBarW, xpBarH, 11, 11, 11, 11)
      .setOrigin(0, 0.5)
      .setTint(0x132242)
      .setDepth(21);

    const fillH = 24;
    const fillScale = fillH / 48;
    const fillDisplayW = Math.max(24, (xpBarW - 6) * xpRatio);
    this.add
      .nineslice(xpBarX + 3, xpBarY, 'guiSlider01FillBlue', undefined, fillDisplayW / fillScale, 48, 14, 15, 23, 25)
      .setOrigin(0, 0.5)
      .setScale(fillScale)
      .setDepth(22);

    this.add.image(44, 54, 'guiIconLevelFrame').setDisplaySize(54, 66).setDepth(23);
    this.add
      .text(44, 51, `${levelNum}`, {
        fontFamily: GUI_FONT,
        fontSize: '26px',
        color: '#ffffff',
        stroke: '#07142b',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(24);

    this.playerNameText = this.add
      .text(78, 36, storage.snapshot.playerName, {
        fontFamily: GUI_FONT,
        fontSize: '21px',
        color: '#ffffff',
        stroke: '#050d1c',
        strokeThickness: 5,
      })
      .setOrigin(0, 0.5)
      .setDepth(23);

    this.add
      .text(xpBarX + xpBarW / 2 + 6, xpBarY - 1, `NV ${levelNum}/120`, {
        fontFamily: GUI_FONT,
        fontSize: '16px',
        color: '#ffffff',
        stroke: '#050d1c',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(23);

    // RIGHT (before Settings): Coin Bar
    const coinBarW = 192;
    const coinBarH = 40;
    const coinBarX = width - 196;
    const coinBarY = 52;

    const cbG = this.add.graphics().setDepth(21);
    cbG.fillStyle(0x26100a, 0.96);
    cbG.fillRoundedRect(coinBarX - coinBarW / 2, coinBarY - coinBarH / 2, coinBarW, coinBarH, 9);

    this.add.image(coinBarX - coinBarW / 2 + 20, coinBarY, 'guiResBtnYellow').setDisplaySize(32, 34).setDepth(22);
    this.add
      .image(coinBarX - coinBarW / 2 + 20, coinBarY - 1, 'guiResIconAdd')
      .setDisplaySize(15, 15)
      .setTint(0x7a3408)
      .setDepth(23);

    this.coinsText = this.add
      .text(coinBarX + 58, coinBarY - 1, storage.getCoins().toLocaleString('en-US'), {
        fontFamily: GUI_FONT,
        fontSize: '22px',
        color: '#ffffff',
        stroke: '#140804',
        strokeThickness: 4,
      })
      .setOrigin(1, 0.5)
      .setDepth(22);

    this.add.image(coinBarX + coinBarW / 2 - 2, coinBarY, 'guiIconGold').setDisplaySize(46, 50).setDepth(23);

    const shopHit = this.add.zone(coinBarX, coinBarY, coinBarW + 16, coinBarH + 10).setInteractive({ useHandCursor: true }).setDepth(25);
    shopHit.on('pointerup', () => {
      audio.playSfx('click');
      modal.showCoinsShop(() => this.refreshHud(), 'coins');
    });

    // FAR RIGHT: Flush-Right Settings Tab
    const setW = 70;
    const setH = 68;
    const setX = width - setW / 2;
    const setY = 52;
    const settingsBtn = this.add.container(setX, setY).setDepth(23);
    const flushScale = setH / 132;
    const flushBg = this.add
      .nineslice(0, 0, 'guiBtnFlushRight', undefined, setW / flushScale, 132, 30, 0, 20, 20)
      .setScale(flushScale);
    const gearIcon = this.add.image(3, -1, 'guiPictoSettings').setDisplaySize(34, 34);
    settingsBtn.add([flushBg, gearIcon]);

    const hit = this.add.zone(setX, setY, setW, setH).setInteractive({ useHandCursor: true }).setDepth(25);
    hit.on('pointerdown', () => settingsBtn.setScale(0.95));
    hit.on('pointerout', () => settingsBtn.setScale(1));
    hit.on('pointerup', () => {
      settingsBtn.setScale(1);
      audio.playSfx('click');
      modal.showSettings(() => this.scene.restart());
    });
  }

  private createSideShortcuts(width: number): void {
    const { audio, modal, storage } = this.ctx;

    // Left stack (3 tiles)
    this.createSideTile(56, 200, 'guiPictoRefresh', 'SPIN', 0xf59e0b, () => {
      audio.playSfx('click');
      modal.showLuckySpin(() => this.refreshHud());
    }, 0xffd54f);
    this.createSideTile(
      56,
      308,
      'guiIconAd',
      storage.snapshot.noAds ? 'VIP' : 'NO ADS',
      storage.snapshot.noAds ? 0x22c55e : 0xef4444,
      () => {
        audio.playSfx('click');
        modal.showCoinsShop(() => this.refreshHud(), 'coins');
      },
    );
    this.createSideTile(56, 416, 'guiIconGift', 'DIÁRIO', 0x22c55e, () => {
      audio.playSfx('click');
      modal.showDailyBonus(() => this.refreshHud());
    });

    // Right stack (3 tiles)
    this.createSideTile(width - 56, 200, 'guiIconBag', 'ITENS', 0xa855f7, () => {
      audio.playSfx('click');
      modal.showInventory(() => modal.showCoinsShop(() => this.refreshHud(), 'items'));
    });
    this.createSideTile(width - 56, 308, 'guiIconShop', 'LOJA', 0x38bdf8, () => {
      audio.playSfx('click');
      modal.showCoinsShop(() => this.refreshHud(), 'items');
    });
    this.createSideTile(width - 56, 416, 'guiIconTrophy', 'RANK', 0xfacc15, () => {
      audio.playSfx('click');
      modal.showRanking(MODES[this.selectedIndex].id);
    });
  }

  private createSideTile(
    x: number,
    y: number,
    iconKey: string,
    label: string,
    borderColor: number,
    onClick: () => void,
    iconTint?: number,
  ): void {
    const container = this.add.container(x, y).setDepth(20);
    const bg = createCasualCard(this, 0, 0, 84, 90, 16, 0x0a1e47, borderColor, 0.9);
    const icon = this.add.image(0, -11, iconKey).setDisplaySize(42, 42);
    if (iconTint !== undefined) icon.setTint(iconTint);
    const txt = this.add
      .text(0, 28, label, {
        fontFamily: GUI_FONT,
        fontSize: '14px',
        color: '#ffffff',
        stroke: '#061229',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    container.add([bg, icon, txt]);

    const hit = this.add.zone(x, y, 86, 92).setInteractive({ useHandCursor: true }).setDepth(22);
    hit.on('pointerdown', () => container.setScale(0.93));
    hit.on('pointerout', () => container.setScale(1));
    hit.on('pointerup', () => {
      container.setScale(1);
      onClick();
    });
  }

  /** Renders the full-screen themed stage for the active mode (Pedestal or Interactive Level Trail). */
  private renderModeStage(): void {
    this.stageContainer.removeAll(true);
    const mode = MODES[this.selectedIndex];
    const { width, height } = this.scale;

    this.bgImage.setTexture(mode.bgKey).setDisplaySize(width, height).setTint(mode.bgTint);

    if (mode.id === 'GemsOut') {
      this.renderGemsOutTrailStage();
      this.playLabelText.setText(`NÍVEL ${this.ctx.storage.getUnlockedLevel()}`);
    } else {
      this.renderPedestalStage(mode);
      this.playLabelText.setText('JOGAR');
    }
  }

  /** Pedestal showcase stage for Time Attack (Hourglass) and Star Hunter (Star) with clean vertical rhythm. */
  private renderPedestalStage(mode: ModeMeta): void {
    const cx = this.scale.width / 2;
    const pedY = 795;
    const heroY = 590;
    const best = this.ctx.storage.getBestScore(mode.id);

    // 1. Rotating sunbeams / energy rays centered on hero
    const rays = this.add.image(cx, heroY, 'rays').setScale(1.45).setAlpha(0.26).setTint(mode.accentHex);
    this.tweens.add({ targets: rays, angle: 360, duration: 22000, repeat: -1 });
    this.stageContainer.add(rays);

    // 2. Organic, varied floating particles (varied positions, sizes, angles, and speeds)
    const organicParticles: Array<[number, number, number, number, number, number]> = [
      // [x, y, size, angle, floatDelta, durationMs]
      [148, 435, 22, -24, 18, 1750],
      [562, 488, 34, 19, 26, 2300],
      [118, 575, 36, 32, 22, 2100],
      [525, 645, 20, -15, 16, 1650],
      [212, 718, 28, -34, 24, 2450],
      [592, 738, 32, 27, 20, 1950],
      [235, 495, 18, 12, 15, 2600],
      [498, 412, 26, -28, 22, 2050],
    ];
    organicParticles.forEach(([px, py, size, angle, deltaY, dur], idx) => {
      const p =
        mode.id === 'StarHunter'
          ? this.add.image(px, py, 'guiIconStarOn').setDisplaySize(size, size).setAlpha(0.72).setAngle(angle)
          : this.add.image(px, py, `block_${1 + (idx % 6)}`).setDisplaySize(size, size).setAlpha(0.58).setAngle(angle);
      this.tweens.add({
        targets: p,
        y: py - deltaY,
        angle: angle + (idx % 2 === 0 ? 14 : -14),
        alpha: 0.92,
        duration: dur,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      this.stageContainer.add(p);
    });

    // 3. Layered 3D-style glowing pedestal lowered cleanly
    const pedG = this.add.graphics();
    pedG.fillStyle(0x040b1a, 0.52);
    pedG.fillEllipse(cx, pedY + 50, 424, 114);
    pedG.fillStyle(0x162f5c, 1);
    pedG.fillEllipse(cx, pedY + 24, 384, 104);
    pedG.lineStyle(4, mode.accentHex, 0.9);
    pedG.strokeEllipse(cx, pedY + 24, 384, 104);
    pedG.fillStyle(0x234c8f, 1);
    pedG.fillEllipse(cx, pedY + 6, 330, 86);
    pedG.fillStyle(0x0c1e42, 1);
    pedG.fillEllipse(cx, pedY, 270, 68);
    pedG.lineStyle(3, mode.accentHex, 1);
    pedG.strokeEllipse(cx, pedY, 270, 68);
    this.stageContainer.add(pedG);

    const ring = this.add.ellipse(cx, pedY, 236, 54, mode.accentHex, 0.2);
    this.tweens.add({
      targets: ring,
      scaleX: 1.12,
      scaleY: 1.12,
      alpha: 0.45,
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.stageContainer.add(ring);

    // 4. Floating animated Hero Object (clean, no flat circle behind it)
    const hero = this.add.image(cx, heroY, mode.icon).setDisplaySize(224, 224);
    this.tweens.add({
      targets: hero,
      y: heroY - 26,
      duration: 1500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    if (mode.id === 'TimeAttack') {
      hero.setAngle(-8);
      this.tweens.add({
        targets: hero,
        angle: 8,
        duration: 2100,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    } else {
      this.tweens.add({
        targets: hero,
        scaleX: hero.scaleX * 1.06,
        scaleY: hero.scaleY * 1.06,
        duration: 1300,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
    this.stageContainer.add(hero);

    // 5. Higher Mode Title + Record Pill with generous separation from pedestal
    const modeHeading = this.add
      .text(cx, 174, mode.title, {
        fontFamily: GUI_FONT,
        fontSize: '48px',
        color: '#ffd54f',
        stroke: '#07142b',
        strokeThickness: 11,
      })
      .setOrigin(0.5);

    const bestPill = createHudPill(this, cx, 238, 244, 44, mode.accentHex);
    const crown = this.add.image(cx - 92, 238, 'guiIconCrown').setDisplaySize(30, 30);
    const bestTxt = this.add
      .text(cx + 12, 237, `RECORDE: ${best}`, {
        fontFamily: GUI_FONT,
        fontSize: '21px',
        color: '#ffffff',
        stroke: '#071126',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    // Goal description tucked cleanly right above the Play button
    const goalTxt = this.add
      .text(cx, 958, mode.goal, {
        fontFamily: GUI_FONT,
        fontSize: '21px',
        color: '#ffffff',
        stroke: '#07142b',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    this.stageContainer.add([modeHeading, bestPill, crown, bestTxt, goalTxt]);
  }

  /** Interactive winding Level Map Trail right on the Home screen for Gems Out (Reference Image 1). */
  private renderGemsOutTrailStage(): void {
    const { width } = this.scale;
    const { storage, audio } = this.ctx;
    const unlocked = storage.getUnlockedLevel();
    const maxLevels = this.ctx.levels.getAllLevels().length;

    // Show 6 consecutive levels centered around current unlocked level
    const startLvl = Math.max(1, Math.min(maxLevels - 5, unlocked - 2));
    const nodes: Array<{ lvl: number; x: number; y: number }> = [
      { lvl: startLvl, x: width / 2 - 110, y: 890 },
      { lvl: startLvl + 1, x: width / 2 + 95, y: 770 },
      { lvl: startLvl + 2, x: width / 2 - 105, y: 650 },
      { lvl: startLvl + 3, x: width / 2 + 100, y: 530 },
      { lvl: startLvl + 4, x: width / 2 - 90, y: 410 },
      { lvl: startLvl + 5, x: width / 2 + 85, y: 290 },
    ];

    // Scenic winding trail path + soft islands/decorations
    const pathG = this.add.graphics();
    // Decorative translucent grass/river hills
    pathG.fillStyle(0x0ea5e9, 0.22);
    pathG.fillEllipse(120, 660, 260, 140);
    pathG.fillEllipse(610, 440, 260, 140);

    // Outer dark border of winding road
    pathG.lineStyle(52, 0x0b2c66, 0.85);
    pathG.beginPath();
    pathG.moveTo(nodes[0].x, nodes[0].y + 80);
    for (const n of nodes) pathG.lineTo(n.x, n.y);
    pathG.lineTo(nodes[nodes.length - 1].x, nodes[nodes.length - 1].y - 80);
    pathG.strokePath();

    // Inner bright trail path
    pathG.lineStyle(38, 0xfef3c7, 0.92);
    pathG.beginPath();
    pathG.moveTo(nodes[0].x, nodes[0].y + 80);
    for (const n of nodes) pathG.lineTo(n.x, n.y);
    pathG.lineTo(nodes[nodes.length - 1].x, nodes[nodes.length - 1].y - 80);
    pathG.strokePath();
    this.stageContainer.add(pathG);

    // Chapter header + "VER MAPA" shortcut
    const chapPill = createHudPill(this, width / 2, 162, 260, 44, 0x22c55e);
    const chapTxt = this.add
      .text(width / 2, 161, `GEMS OUT • MAPA`, {
        fontFamily: GUI_FONT,
        fontSize: '21px',
        color: '#ffd54f',
        stroke: '#07142b',
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    this.stageContainer.add([chapPill, chapTxt]);

    // Render each level stone node on the trail
    for (const n of nodes) {
      if (n.lvl > maxLevels) continue;
      const isCurrent = n.lvl === unlocked;
      const isDone = n.lvl < unlocked;
      const isUnlocked = n.lvl <= unlocked;

      const nodeG = this.add.graphics();
      // Stone base shadow
      nodeG.fillStyle(0x06142e, 0.5);
      nodeG.fillEllipse(n.x, n.y + 12, 108, 72);
      // Warm rim
      nodeG.fillStyle(isCurrent ? 0xf59e0b : isDone ? 0x1e40af : 0x334155, 1);
      nodeG.fillEllipse(n.x, n.y + 5, 100, 66);
      // Top surface
      nodeG.fillStyle(isCurrent ? 0x22c55e : isDone ? 0x38bdf8 : 0x64748b, 1);
      nodeG.fillEllipse(n.x, n.y - 2, 86, 54);
      nodeG.lineStyle(3, isCurrent ? 0xffffff : 0x07142b, 0.9);
      nodeG.strokeEllipse(n.x, n.y - 2, 86, 54);
      this.stageContainer.add(nodeG);

      const numTxt = this.add
        .text(n.x, n.y - 4, `${n.lvl}`, {
          fontFamily: GUI_FONT,
          fontSize: '28px',
          color: '#ffffff',
          stroke: '#07142b',
          strokeThickness: 6,
        })
        .setOrigin(0.5);
      this.stageContainer.add(numTxt);

      // Stars above completed nodes
      if (isDone) {
        for (const sx of [-24, 0, 24]) {
          this.stageContainer.add(
            this.add.image(n.x + sx, n.y - 36 - (sx === 0 ? 5 : 0), 'guiIconStarOn').setDisplaySize(22, 22),
          );
        }
      }

      // Bouncing pin indicator above current active level
      if (isCurrent) {
        const pin = this.add.image(n.x, n.y - 54, 'guiIconGem').setDisplaySize(44, 44);
        this.tweens.add({
          targets: pin,
          y: n.y - 68,
          duration: 650,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        this.stageContainer.add(pin);
      }

      if (isUnlocked) {
        const hit = this.add.zone(n.x, n.y, 100, 74).setInteractive({ useHandCursor: true });
        hit.on('pointerup', () => {
          audio.playSfx('click');
          this.ctx.launchParams = { mode: 'GemsOut', levelNumber: n.lvl };
          this.scene.start('Game');
        });
        this.stageContainer.add(hit);
      }
    }

    // Small "120 FASES" button to open full MapScene grid if desired
    const mapBtn = this.add.container(width - 96, 945);
    mapBtn.add([
      createGuiButton9Slice(this, 0, 0, 146, 52, 'guiBtnBlue'),
      this.add
        .text(0, -3, '120 FASES', {
          fontFamily: GUI_FONT,
          fontSize: '16px',
          color: '#ffffff',
          stroke: '#07142b',
          strokeThickness: 4,
        })
        .setOrigin(0.5),
    ]);
    const mapHit = this.add.zone(width - 96, 945, 146, 52).setInteractive({ useHandCursor: true });
    mapHit.on('pointerup', () => {
      audio.playSfx('click');
      this.scene.start('Map');
    });
    this.stageContainer.add([mapBtn, mapHit]);
  }

  private createPlayButton(x: number, y: number): void {
    const { audio, storage } = this.ctx;
    const btn = this.add.container(x, y).setDepth(20);
    const bg = createGuiButton9Slice(this, 0, 0, 340, 100, 'guiBtnGreen');
    const icon = this.add.image(-98, -4, 'guiPictoPlay').setDisplaySize(38, 38);
    this.playLabelText = this.add
      .text(16, -4, 'JOGAR', {
        fontFamily: GUI_FONT,
        fontSize: '38px',
        color: '#ffffff',
        stroke: '#0c3b16',
        strokeThickness: 7,
      })
      .setOrigin(0.5);
    btn.add([bg, icon, this.playLabelText]);
    this.playButtonContainer = btn;

    this.tweens.add({
      targets: this.playButtonContainer,
      scaleX: 1.03,
      scaleY: 1.03,
      duration: 950,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const hit = this.add.zone(x, y, 340, 100).setInteractive({ useHandCursor: true }).setDepth(22);
    hit.on('pointerup', () => {
      audio.playSfx('click');
      const selected = MODES[this.selectedIndex].id;
      if (selected === 'GemsOut') {
        this.ctx.launchParams = { mode: 'GemsOut', levelNumber: storage.getUnlockedLevel() };
      } else {
        this.ctx.launchParams = { mode: selected, levelNumber: 1 };
      }
      this.scene.start('Game');
    });
  }

  private renderModeSelector(): void {
    this.selectorContainer.removeAll(true);
    this.selectorContainer.setDepth(30);
    const { audio } = this.ctx;
    const { width, height } = this.scale;

    const barH = 112;
    const barTop = height - barH;
    const raisedH = 136;
    const raisedTop = height - raisedH;

    // 3 tabs spanning 100% of width (active: 270px, 2 idle: 225px each -> 720px)
    const activeW = 270;
    const idleW = (width - activeW) / (MODES.length - 1);

    const baseG = this.add.graphics();
    baseG.fillStyle(0x082254, 0.98);
    baseG.fillRect(0, barTop, width, barH);
    baseG.fillStyle(0x1e4ea8, 0.35);
    baseG.fillRect(0, barTop + 4, width, 16);
    baseG.lineStyle(4, 0xffd54f, 1);
    baseG.lineBetween(0, barTop, width, barTop);
    this.selectorContainer.add(baseG);

    let cursorX = 0;
    MODES.forEach((m, idx) => {
      const isSelected = idx === this.selectedIndex;
      const w = isSelected ? activeW : idleW;
      const cx = cursorX + w / 2;

      if (!isSelected) {
        const div = this.add.graphics();
        div.lineStyle(2, 0x04122e, 0.9);
        div.lineBetween(cursorX + w, barTop + 6, cursorX + w, height);
        this.selectorContainer.add(div);

        const icon = this.add
          .image(cx, barTop + 42, m.icon)
          .setDisplaySize(46, 46)
          .setAlpha(0.88);
        const idleLabel = this.add
          .text(cx, height - 20, m.title, {
            fontFamily: GUI_FONT,
            fontSize: '16px',
            color: '#b8d0ff',
            stroke: '#040d21',
            strokeThickness: 4,
          })
          .setOrigin(0.5);
        this.selectorContainer.add([icon, idleLabel]);
      } else {
        const tabG = this.add.graphics();
        tabG.fillStyle(0x040d21, 0.55);
        tabG.fillRoundedRect(cursorX - 2, raisedTop - 2, w + 4, raisedH + 10, { tl: 22, tr: 22, bl: 0, br: 0 });
        tabG.fillStyle(0x1557c7, 1);
        tabG.fillRoundedRect(cursorX, raisedTop, w, raisedH + 6, { tl: 20, tr: 20, bl: 0, br: 0 });
        tabG.fillStyle(0x3b82f6, 0.55);
        tabG.fillRoundedRect(cursorX + 4, raisedTop + 4, w - 8, 28, { tl: 16, tr: 16, bl: 6, br: 6 });
        tabG.lineStyle(4, 0xffd54f, 1);
        tabG.strokeRoundedRect(cursorX + 1, raisedTop + 1, w - 2, raisedH + 8, { tl: 20, tr: 20, bl: 0, br: 0 });

        const icon = this.add.image(cx, raisedTop + 48, m.icon).setDisplaySize(64, 64);
        const label = this.add
          .text(cx, height - 24, m.title, {
            fontFamily: GUI_FONT,
            fontSize: '22px',
            color: '#ffffff',
            stroke: '#061229',
            strokeThickness: 6,
          })
          .setOrigin(0.5);

        this.selectorContainer.add([tabG, icon, label]);
      }

      const hit = this.add
        .zone(cx, isSelected ? raisedTop + raisedH / 2 : barTop + barH / 2, w, isSelected ? raisedH : barH)
        .setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => {
        if (idx === this.selectedIndex) return;
        audio.playSfx('click');
        this.selectedIndex = idx;
        this.renderModeStage();
        this.renderModeSelector();
      });
      this.selectorContainer.add(hit);

      cursorX += w;
    });
  }

  private refreshHud(): void {
    this.coinsText.setText(this.ctx.storage.getCoins().toLocaleString('en-US'));
    this.playerNameText.setText(this.ctx.storage.snapshot.playerName);
    this.renderModeStage();
  }
}
