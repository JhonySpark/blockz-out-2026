import * as Phaser from 'phaser';
import type { AppContext } from '../appContext';
import { createPopButton, createSmallIconButton, fitIcon, KIT_FONT } from '../ui/kitHelpers';

/**
 * Main Menu scene styled with the CasualStrategyUI_Res_v1.2 kit (9-slice + proportional icons).
 */
export class MainMenuScene extends Phaser.Scene {
  private readonly ctx: AppContext;
  private coinsText!: Phaser.GameObjects.Text;
  private bestScoreText!: Phaser.GameObjects.Text;

  constructor(ctx: AppContext) {
    super('MainMenu');
    this.ctx = ctx;
  }

  create(): void {
    const { width, height } = this.scale;
    const { i18n, storage, audio, modal, todayIso } = this.ctx;

    this.input.once('pointerup', () => audio.startMusic());

    // Kit Background + subtle clouds
    this.add.image(width / 2, height / 2, 'uiBgBlue').setDisplaySize(width, height);
    this.add.image(width * 0.18, 220, 'uiCloud1').setScale(0.6).setAlpha(0.2);
    this.add.image(width * 0.84, 340, 'uiCloud2').setScale(0.55).setAlpha(0.2);

    this.createTopBar(width);

    // Title Banner (additive radial glow so edges never clip)
    const titleBox = this.add.container(width / 2, 260);
    const glow = this.add
      .image(0, -16, 'uiResultEff')
      .setDisplaySize(480, 480)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.25);
    this.tweens.add({ targets: glow, angle: 360, duration: 24000, repeat: -1 });

    const title = this.add
      .text(0, -24, 'BLOCKZ OUT', {
        fontFamily: KIT_FONT,
        fontSize: '74px',
        color: '#ffd54f',
        stroke: '#101c3d',
        strokeThickness: 14,
      })
      .setOrigin(0.5);

    // Ribbon scaled proportionally (388x91 -> 460x108) or 9-sliced
    const ribbon = this.add.nineslice(0, 56, 'uiRibbonBlue', undefined, 460, 74, 85, 85, 0, 0);
    const subtitle = this.add
      .text(0, 52, 'BLOCK PUZZLE ADVENTURE', {
        fontFamily: KIT_FONT,
        fontSize: '21px',
        color: '#ffffff',
        stroke: '#0d1a38',
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    titleBox.add([glow, title, ribbon, subtitle]);

    // Best Score Pill (9-slice)
    this.add.nineslice(width / 2, 412, 'uiTextPill', undefined, 340, 62, 42, 42, 24, 24);
    fitIcon(this.add.image(width / 2 - 120, 412, 'uiIconTrophy'), 36, 36);
    this.bestScoreText = this.add
      .text(width / 2 - 86, 414, `${i18n.t('BESTSCORE')}: ${storage.getBestScore()}`, {
        fontFamily: KIT_FONT,
        fontSize: '25px',
        color: '#ffffff',
        stroke: '#0f172a',
        strokeThickness: 4,
      })
      .setOrigin(0, 0.5);

    // Main Action Buttons (9-slice PopBtns)
    createPopButton(this, width / 2, 550, 430, 108, 'uiBtnGreen', i18n.t('ADVENTURE'), 'uiIconWorld', () => {
      audio.playSfx('click');
      this.scene.start('Map');
    });

    createPopButton(this, width / 2, 686, 430, 108, 'uiBtnBlue', i18n.t('CLASSIC'), 'uiIconBattle', () => {
      audio.playSfx('click');
      this.ctx.launchParams = { mode: 'Classic', levelNumber: 1 };
      this.scene.start('Game');
    });

    createPopButton(this, width / 2, 816, 380, 92, 'uiBtnPurple', 'LEVEL EDITOR', 'uiIconBuild', () => {
      audio.playSfx('click');
      this.ctx.onOpenEditor?.();
    });

    // Bottom Lobby Feature Tiles (preserving 152:167 aspect ratio)
    const rowY = 1045;
    this.createLobbyTile(width / 2 - 190, rowY, 'uiIconPack', i18n.t('DAILYREWARD'), () => {
      audio.playSfx('click');
      modal.showDailyBonus(() => this.refreshHud());
    });
    this.createLobbyTile(width / 2, rowY, 'uiIconEvent', 'LUCKY SPIN', () => {
      audio.playSfx('click');
      modal.showLuckySpin(() => this.refreshHud());
    });
    this.createLobbyTile(width / 2 + 190, rowY, 'uiIconShop', i18n.t('SHOP'), () => {
      audio.playSfx('click');
      modal.showCoinsShop(() => this.refreshHud());
    });

    if (storage.canClaimDailyBonus(todayIso) && !this.registry.get('dailyShown')) {
      this.registry.set('dailyShown', true);
      this.time.delayedCall(400, () => modal.showDailyBonus(() => this.refreshHud()));
    }
  }

  private createTopBar(width: number): void {
    const { storage, audio, modal } = this.ctx;

    // Coins pill (9-slice)
    this.add.nineslice(134, 64, 'uiTextPill', undefined, 212, 58, 42, 42, 24, 24);
    fitIcon(this.add.image(60, 64, 'uiIconGold'), 38, 38);
    this.coinsText = this.add
      .text(94, 66, `${storage.getCoins()}`, {
        fontFamily: KIT_FONT,
        fontSize: '28px',
        color: '#ffd54f',
        stroke: '#0f172a',
        strokeThickness: 5,
      })
      .setOrigin(0, 0.5);

    const shopHit = this.add.zone(134, 64, 212, 58).setInteractive({ useHandCursor: true });
    shopHit.on('pointerup', () => {
      audio.playSfx('click');
      modal.showCoinsShop(() => this.refreshHud());
    });

    // Settings SmallBtn
    createSmallIconButton(this, width - 64, 64, 72, 'uiSmallBtnBlue', 'uiIconSetting', () => {
      audio.playSfx('click');
      modal.showSettings(() => this.scene.restart());
    });
  }

  private createLobbyTile(
    x: number,
    y: number,
    iconKey: string,
    label: string,
    onClick: () => void,
  ): void {
    const container = this.add.container(x, y);
    const bg = this.add.image(0, 0, 'uiLobbyBtnBg').setDisplaySize(148, 162);
    const icon = fitIcon(this.add.image(0, -16, iconKey), 82, 82);
    const pill = this.add.nineslice(0, 56, 'uiTextPill', undefined, 142, 36, 32, 32, 16, 16);
    const txt = this.add
      .text(0, 57, label, {
        fontFamily: KIT_FONT,
        fontSize: '14px',
        color: '#ffffff',
        stroke: '#0f172a',
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    container.add([bg, icon, pill, txt]);

    const hit = this.add.zone(x, y, 152, 166).setInteractive({ useHandCursor: true });
    hit.on('pointerdown', () => container.setScale(0.94));
    hit.on('pointerout', () => container.setScale(1));
    hit.on('pointerup', () => {
      container.setScale(1);
      onClick();
    });
  }

  private refreshHud(): void {
    this.coinsText.setText(`${this.ctx.storage.getCoins()}`);
    this.bestScoreText.setText(`${this.ctx.i18n.t('BESTSCORE')}: ${this.ctx.storage.getBestScore()}`);
  }
}
