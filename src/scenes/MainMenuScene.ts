import * as Phaser from 'phaser';
import type { AppContext } from '../appContext';
import type { CanonicalMode } from '../services/storage';
import {
  createCasualCard,
  createGuiButton9Slice,
  createGuiRibbon9Slice,
  createHudPill,
  GUI_FONT,
} from '../ui/guiHelpers';

interface ModeMeta {
  id: CanonicalMode;
  title: string;
  goal: string;
  accentHex: number;
  icon: string;
  sublabel: string;
}

const MODES: ModeMeta[] = [
  {
    id: 'TimeAttack',
    title: 'TIME ATTACK',
    goal: 'Faça o máximo de pontos antes do tempo acabar!',
    accentHex: 0xf97316,
    icon: 'guiIconHourglass',
    sublabel: '2 MIN • +4s POR LINHA',
  },
  {
    id: 'StarHunter',
    title: 'STAR HUNTER',
    goal: 'Encha a barra de estrelas batendo metas!',
    accentHex: 0xfacc15,
    icon: 'guiIconStarOn',
    sublabel: 'COLETE ESTRELAS • COMBOS',
  },
  {
    id: 'GemsOut',
    title: 'GEMS OUT',
    goal: 'Colete todas as gemas e avance de nível!',
    accentHex: 0x22c55e,
    icon: 'guiIconGem',
    sublabel: '120 FASES • COLETA DE GEMAS',
  },
  {
    id: 'Classic',
    title: 'CLÁSSICO',
    goal: 'Remova o máximo de blocos sem limite de tempo!',
    accentHex: 0x38bdf8,
    icon: 'guiPictoPlay',
    sublabel: 'INFINITO • GRADE 8×8',
  },
];

/**
 * Polished portrait Home / Main Menu scene in vibrant casual mobile style.
 */
export class MainMenuScene extends Phaser.Scene {
  private readonly ctx: AppContext;
  private selectedIndex = 1; // Star Hunter centered, Time Attack left, Gems Out right
  private coinsText!: Phaser.GameObjects.Text;
  private playerNameText!: Phaser.GameObjects.Text;
  private cardContainer!: Phaser.GameObjects.Container;
  private selectorContainer!: Phaser.GameObjects.Container;

  constructor(ctx: AppContext) {
    super('MainMenu');
    this.ctx = ctx;
  }

  create(): void {
    const { width, height } = this.scale;
    const { storage, audio, modal, todayIso } = this.ctx;

    this.input.once('pointerup', () => audio.startMusic());

    // Rich background + subtle rotating sunbeams behind logo/card
    this.add.image(width / 2, height / 2, 'mainBg').setDisplaySize(width, height);
    const rays = this.add.image(width / 2, 540, 'rays').setScale(1.35).setAlpha(0.16);
    this.tweens.add({ targets: rays, angle: 360, duration: 28000, repeat: -1 });

    // Top Header Bar
    this.createTopBar(width);

    // Game Logo positioned lower, closer to center
    this.add
      .text(width / 2, 285, 'BLOCKZ OUT', {
        fontFamily: GUI_FONT,
        fontSize: '78px',
        color: '#ffd54f',
        stroke: '#0d1b3e',
        strokeThickness: 16,
      })
      .setOrigin(0.5);

    // Side Shortcut Stacks aligned alongside the lowered card
    this.createSideShortcuts(width);

    // Center Mode Card lowered
    this.cardContainer = this.add.container(width / 2, 635);
    this.renderModeCard();

    // Prominent Hero Play Button
    this.createPlayButton(width / 2, 975);

    // Full-width Bottom Tab Bar (all 4 modes, raised active tab)
    this.selectorContainer = this.add.container(0, 0);
    this.renderModeSelector();

    if (storage.canClaimDailyBonus(todayIso) && !this.registry.get('dailyShown')) {
      this.registry.set('dailyShown', true);
      this.time.delayedCall(400, () => modal.showDailyBonus(() => this.refreshHud()));
    }
  }

  private createTopBar(width: number): void {
    const { storage, audio, modal } = this.ctx;

    // Clean top bar with balanced proportions matching Reference Image 2 (no energy, no gems)
    const barH = 104;
    const bar = this.add.graphics();
    bar.fillStyle(0x061b40, 0.78);
    bar.fillRect(0, 0, width, barH);
    bar.lineStyle(2, 0x1d4ed8, 0.45);
    bar.lineBetween(0, barH, width, barH);

    // LEFT: Level Shield + Player Name + GUI Pro Slider_Basic01 (Bg + Fill_Blue)
    const levelNum = storage.getUnlockedLevel();
    const xpBarX = 62;
    const xpBarY = 70;
    const xpBarW = 200;
    const xpBarH = 28;
    const xpRatio = Math.min(1, ((levelNum - 1) % 10 + 1) / 10);

    // Slider background (22x22, 9-slice 11/11/11/11)
    this.add
      .nineslice(xpBarX, xpBarY, 'guiSlider01Bg', undefined, xpBarW, xpBarH, 11, 11, 11, 11)
      .setOrigin(0, 0.5)
      .setTint(0x132242);

    // Slider blue fill (29x48 native, scaled cleanly to height 24px inside the bg)
    const fillH = 24;
    const fillScale = fillH / 48;
    const fillDisplayW = Math.max(24, (xpBarW - 6) * xpRatio);
    this.add
      .nineslice(xpBarX + 3, xpBarY, 'guiSlider01FillBlue', undefined, fillDisplayW / fillScale, 48, 14, 15, 23, 25)
      .setOrigin(0, 0.5)
      .setScale(fillScale);

    // Level Shield overlapping left end of XP bar
    this.add.image(44, 54, 'guiIconLevelFrame').setDisplaySize(54, 66);
    this.add
      .text(44, 51, `${levelNum}`, {
        fontFamily: GUI_FONT,
        fontSize: '26px',
        color: '#ffffff',
        stroke: '#07142b',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    this.playerNameText = this.add
      .text(78, 36, storage.snapshot.playerName, {
        fontFamily: GUI_FONT,
        fontSize: '21px',
        color: '#ffffff',
        stroke: '#050d1c',
        strokeThickness: 5,
      })
      .setOrigin(0, 0.5);

    this.add
      .text(xpBarX + xpBarW / 2 + 6, xpBarY - 1, `NV ${levelNum}/120`, {
        fontFamily: GUI_FONT,
        fontSize: '16px',
        color: '#ffffff',
        stroke: '#050d1c',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    // RIGHT (before Settings): Proportional Coin Bar (Reference Image 1)
    const coinBarW = 192;
    const coinBarH = 40;
    const coinBarX = width - 196;
    const coinBarY = 52;

    const cbG = this.add.graphics();
    cbG.fillStyle(0x26100a, 0.96);
    cbG.fillRoundedRect(coinBarX - coinBarW / 2, coinBarY - coinBarH / 2, coinBarW, coinBarH, 9);

    // Orange-yellow '+' button on left inside the pill
    this.add.image(coinBarX - coinBarW / 2 + 20, coinBarY, 'guiResBtnYellow').setDisplaySize(32, 34);
    this.add.image(coinBarX - coinBarW / 2 + 20, coinBarY - 1, 'guiResIconAdd').setDisplaySize(15, 15).setTint(0x7a3408);

    // Coin count in crisp white
    this.coinsText = this.add
      .text(coinBarX + 58, coinBarY - 1, storage.getCoins().toLocaleString('en-US'), {
        fontFamily: GUI_FONT,
        fontSize: '22px',
        color: '#ffffff',
        stroke: '#140804',
        strokeThickness: 4,
      })
      .setOrigin(1, 0.5);

    // Gold coin overlapping the right edge
    this.add.image(coinBarX + coinBarW / 2 - 2, coinBarY, 'guiIconGold').setDisplaySize(46, 50);

    const shopHit = this.add.zone(coinBarX, coinBarY, coinBarW + 16, coinBarH + 10).setInteractive({ useHandCursor: true });
    shopHit.on('pointerup', () => {
      audio.playSfx('click');
      modal.showCoinsShop(() => this.refreshHud());
    });

    // FAR RIGHT: Proportional Flush-Right Settings Tab (Reference Image 2)
    const setW = 70;
    const setH = 68;
    const setX = width - setW / 2;
    const setY = 52;
    const settingsBtn = this.add.container(setX, setY);
    const flushScale = setH / 132;
    const flushBg = this.add
      .nineslice(0, 0, 'guiBtnFlushRight', undefined, setW / flushScale, 132, 30, 0, 20, 20)
      .setScale(flushScale);
    const gearIcon = this.add.image(3, -1, 'guiPictoSettings').setDisplaySize(34, 34);
    settingsBtn.add([flushBg, gearIcon]);

    const hit = this.add.zone(setX, setY, setW, setH).setInteractive({ useHandCursor: true });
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

    // Left stack (3 balanced tiles): Lucky Spin, No Ads, Daily Gift
    this.createSideTile(62, 485, 'guiPictoRefresh', 'SPIN', 0xf59e0b, () => {
      audio.playSfx('click');
      modal.showLuckySpin(() => this.refreshHud());
    }, 0xffd54f);
    this.createSideTile(
      62,
      605,
      'guiIconAd',
      storage.snapshot.noAds ? 'VIP' : 'NO ADS',
      storage.snapshot.noAds ? 0x22c55e : 0xef4444,
      () => {
        audio.playSfx('click');
        modal.showCoinsShop(() => this.refreshHud());
      },
    );
    this.createSideTile(62, 725, 'guiIconGift', 'DIÁRIO', 0x22c55e, () => {
      audio.playSfx('click');
      modal.showDailyBonus(() => this.refreshHud());
    });

    // Right stack (3 balanced tiles): Items, Shop, Ranking
    this.createSideTile(width - 62, 485, 'guiIconBag', 'ITENS', 0xa855f7, () => {
      audio.playSfx('click');
      modal.showInventory(() => modal.showCoinsShop(() => this.refreshHud(), 'items'));
    });
    this.createSideTile(width - 62, 605, 'guiIconShop', 'LOJA', 0x38bdf8, () => {
      audio.playSfx('click');
      modal.showCoinsShop(() => this.refreshHud(), 'items');
    });
    this.createSideTile(width - 62, 725, 'guiIconTrophy', 'RANK', 0xfacc15, () => {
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
    const container = this.add.container(x, y);
    const bg = createCasualCard(this, 0, 0, 92, 98, 18, 0x0a1e47, borderColor, 0.92);
    const icon = this.add.image(0, -12, iconKey).setDisplaySize(46, 46);
    if (iconTint !== undefined) icon.setTint(iconTint);
    const txt = this.add
      .text(0, 31, label, {
        fontFamily: GUI_FONT,
        fontSize: '15px',
        color: '#ffffff',
        stroke: '#061229',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    container.add([bg, icon, txt]);

    const hit = this.add.zone(x, y, 92, 98).setInteractive({ useHandCursor: true });
    hit.on('pointerdown', () => container.setScale(0.94));
    hit.on('pointerout', () => container.setScale(1));
    hit.on('pointerup', () => {
      container.setScale(1);
      onClick();
    });
  }

  private renderModeCard(): void {
    this.cardContainer.removeAll(true);
    const mode = MODES[this.selectedIndex];
    const best = this.ctx.storage.getBestScore(mode.id);

    const card = this.add.nineslice(0, 0, 'guiPopupNavy', undefined, 430, 445, 26, 26, 25, 39);
    const titleRibbon = createGuiRibbon9Slice(this, 0, -210, 345, 64);
    const titleTxt = this.add
      .text(0, -213, mode.title, {
        fontFamily: GUI_FONT,
        fontSize: '28px',
        color: '#ffd54f',
        stroke: '#0d152a',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    // Best Score Pill inside card
    const bestPill = createHudPill(this, 0, -142, 240, 40, mode.accentHex);
    const crown = this.add.image(-92, -142, 'guiIconCrown').setDisplaySize(28, 28);
    const bestLabel = this.add
      .text(12, -143, `RECORDE: ${best}`, {
        fontFamily: GUI_FONT,
        fontSize: '21px',
        color: '#ffffff',
        stroke: '#071126',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    // Rounded Preview Window with radial glow + decorative mini-blocks + mode icon
    const previewG = this.add.graphics();
    previewG.fillStyle(0x071530, 0.96);
    previewG.fillRoundedRect(-176, -104, 352, 210, 18);
    previewG.lineStyle(3, mode.accentHex, 0.9);
    previewG.strokeRoundedRect(-176, -104, 352, 210, 18);

    const glow = this.add.circle(0, -12, 74, mode.accentHex, 0.16);
    const previewIcon = this.add.image(0, -16, mode.icon).setDisplaySize(102, 102);

    // Decorative beveled blocks flanking the preview icon
    const decoBlocks = [
      this.add.image(-122, -46, 'block_1').setDisplaySize(32, 32).setAlpha(0.85),
      this.add.image(-122, -12, 'block_2').setDisplaySize(32, 32).setAlpha(0.85),
      this.add.image(-88, -12, 'block_3').setDisplaySize(32, 32).setAlpha(0.85),
      this.add.image(122, -46, 'block_4').setDisplaySize(32, 32).setAlpha(0.85),
      this.add.image(88, -46, 'block_5').setDisplaySize(32, 32).setAlpha(0.85),
      this.add.image(122, -12, 'block_6').setDisplaySize(32, 32).setAlpha(0.85),
    ];

    const subText = this.add
      .text(
        0,
        74,
        mode.id === 'GemsOut' ? `NÍVEL ATUAL: ${this.ctx.storage.getUnlockedLevel()} • 120 FASES` : mode.sublabel,
        {
          fontFamily: GUI_FONT,
          fontSize: '17px',
          color: '#93c5fd',
        },
      )
      .setOrigin(0.5);

    // Rounded Goal Strip
    const goalG = this.add.graphics();
    goalG.fillStyle(mode.accentHex, 0.95);
    goalG.fillRoundedRect(-176, 122, 352, 60, 14);
    goalG.lineStyle(2, 0xffffff, 0.35);
    goalG.strokeRoundedRect(-176, 122, 352, 60, 14);

    const goalTxt = this.add
      .text(0, 152, mode.goal, {
        fontFamily: GUI_FONT,
        fontSize: '17px',
        color: '#ffffff',
        stroke: '#0d152a',
        strokeThickness: 4,
        align: 'center',
        wordWrap: { width: 328 },
      })
      .setOrigin(0.5);

    this.cardContainer.add([
      card,
      titleRibbon,
      titleTxt,
      bestPill,
      crown,
      bestLabel,
      previewG,
      glow,
      ...decoBlocks,
      previewIcon,
      subText,
      goalG,
      goalTxt,
    ]);
  }

  private createPlayButton(x: number, y: number): void {
    const { audio, storage } = this.ctx;
    const btn = this.add.container(x, y);
    const bg = createGuiButton9Slice(this, 0, 0, 360, 106, 'guiBtnGreen');
    const icon = this.add.image(-100, -5, 'guiPictoPlay').setDisplaySize(42, 42);
    const label = this.add
      .text(16, -5, 'JOGAR', {
        fontFamily: GUI_FONT,
        fontSize: '42px',
        color: '#ffffff',
        stroke: '#0c3b16',
        strokeThickness: 7,
      })
      .setOrigin(0.5);
    btn.add([bg, icon, label]);

    // Gentle breathing pulse
    this.tweens.add({
      targets: btn,
      scaleX: 1.03,
      scaleY: 1.03,
      duration: 950,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const hit = this.add.zone(x, y, 360, 106).setInteractive({ useHandCursor: true });
    hit.on('pointerup', () => {
      audio.playSfx('click');
      const selected = MODES[this.selectedIndex].id;
      if (selected === 'GemsOut') {
        this.ctx.launchParams = { mode: 'GemsOut', levelNumber: storage.getUnlockedLevel() };
        this.scene.start('Map');
      } else {
        this.ctx.launchParams = { mode: selected, levelNumber: 1 };
        this.scene.start('Game');
      }
    });
  }

  private renderModeSelector(): void {
    this.selectorContainer.removeAll(true);
    const { audio } = this.ctx;
    const { width, height } = this.scale;

    const barH = 112;
    const barTop = height - barH;
    const raisedH = 136;
    const raisedTop = height - raisedH;

    // 4 tabs spanning 100% of width (active tab slightly wider: 210px, others 170px -> 720px total)
    const activeW = 210;
    const idleW = (width - activeW) / (MODES.length - 1);

    // Base bar background
    const baseG = this.add.graphics();
    baseG.fillStyle(0x082254, 0.98);
    baseG.fillRect(0, barTop, width, barH);
    // Subtle top glossy highlight inside bar
    baseG.fillStyle(0x1e4ea8, 0.35);
    baseG.fillRect(0, barTop + 4, width, 16);
    // Crisp golden-blue top border line across the bar
    baseG.lineStyle(4, 0xffd54f, 1);
    baseG.lineBetween(0, barTop, width, barTop);
    this.selectorContainer.add(baseG);

    let cursorX = 0;
    MODES.forEach((m, idx) => {
      const isSelected = idx === this.selectedIndex;
      const w = isSelected ? activeW : idleW;
      const cx = cursorX + w / 2;

      if (!isSelected) {
        // Vertical divider on right edge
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
            fontSize: '15px',
            color: '#b8d0ff',
            stroke: '#040d21',
            strokeThickness: 4,
          })
          .setOrigin(0.5);
        this.selectorContainer.add([icon, idleLabel]);
      } else {
        // Raised active tab popping above the bar (matches Clash/Royal Match style in our navy/gold palette)
        const tabG = this.add.graphics();
        // Outer shadow
        tabG.fillStyle(0x040d21, 0.55);
        tabG.fillRoundedRect(cursorX - 2, raisedTop - 2, w + 4, raisedH + 10, { tl: 22, tr: 22, bl: 0, br: 0 });
        // Bright royal blue fill
        tabG.fillStyle(0x1557c7, 1);
        tabG.fillRoundedRect(cursorX, raisedTop, w, raisedH + 6, { tl: 20, tr: 20, bl: 0, br: 0 });
        // Top highlight sheen
        tabG.fillStyle(0x3b82f6, 0.55);
        tabG.fillRoundedRect(cursorX + 4, raisedTop + 4, w - 8, 28, { tl: 16, tr: 16, bl: 6, br: 6 });
        // Gold border around the raised tab
        tabG.lineStyle(4, 0xffd54f, 1);
        tabG.strokeRoundedRect(cursorX + 1, raisedTop + 1, w - 2, raisedH + 8, { tl: 20, tr: 20, bl: 0, br: 0 });

        const icon = this.add.image(cx, raisedTop + 48, m.icon).setDisplaySize(64, 64);
        const label = this.add
          .text(cx, height - 24, m.title, {
            fontFamily: GUI_FONT,
            fontSize: '21px',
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
        this.renderModeCard();
        this.renderModeSelector();
      });
      this.selectorContainer.add(hit);

      cursorX += w;
    });
  }

  private refreshHud(): void {
    this.coinsText.setText(this.ctx.storage.getCoins().toLocaleString('en-US'));
    this.playerNameText.setText(this.ctx.storage.snapshot.playerName);
    this.renderModeCard();
  }
}
