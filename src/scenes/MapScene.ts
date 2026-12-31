import * as Phaser from 'phaser';
import type { AppContext } from '../appContext';
import { createGuiButton9Slice, createGuiRibbon9Slice, GUI_FONT } from '../ui/guiHelpers';

/**
 * Adventure / Gems Out Map scene with distortion-free GUI Pro buttons and stage grid.
 */
export class MapScene extends Phaser.Scene {
  private readonly ctx: AppContext;
  private stageIndex = 0;

  constructor(ctx: AppContext) {
    super('Map');
    this.ctx = ctx;
  }

  create(): void {
    const { width, height } = this.scale;
    const { levels, storage, i18n, audio, config } = this.ctx;

    this.add.image(width / 2, height / 2, 'bg1').setDisplaySize(width, height);

    const allLevels = levels.getAllLevels();
    const cols = config.maxLevelsInRow || 8;
    const rows = config.maxRows || 8;
    const perStage = cols * rows;
    const totalStages = Math.max(1, Math.ceil(allLevels.length / perStage));

    if (this.stageIndex >= totalStages) this.stageIndex = 0;

    // Header: Back circle button + Title Ribbon + Editor button
    const backContainer = this.add.container(60, 64);
    backContainer.add([
      this.add.image(0, 0, 'guiBtnCircleNavy').setDisplaySize(68, 68),
      this.add.image(-2, -1, 'guiPictoBack').setDisplaySize(34, 34),
    ]);
    const backHit = this.add.zone(60, 64, 72, 72).setInteractive({ useHandCursor: true });
    backHit.on('pointerup', () => {
      audio.playSfx('click');
      this.scene.start('MainMenu');
    });

    createGuiRibbon9Slice(this, width / 2, 64, 300, 60);
    this.add
      .text(width / 2, 61, i18n.t('STAGE', { stage: this.stageIndex + 1 }), {
        fontFamily: GUI_FONT,
        fontSize: '28px',
        color: '#ffd54f',
        stroke: '#121b33',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    const edContainer = this.add.container(width - 78, 64);
    edContainer.add([
      createGuiButton9Slice(this, 0, 0, 118, 56, 'guiBtnPurple'),
      this.add
        .text(0, -3, 'EDITOR', {
          fontFamily: GUI_FONT,
          fontSize: '18px',
          color: '#ffffff',
          stroke: '#0d152a',
          strokeThickness: 4,
        })
        .setOrigin(0.5),
    ]);
    const edHit = this.add.zone(width - 78, 64, 118, 56).setInteractive({ useHandCursor: true });
    edHit.on('pointerup', () => {
      audio.playSfx('click');
      this.ctx.onOpenEditor?.();
    });

    // Backing panel tightly wrapping the 8x8 Grid
    this.add.nineslice(width / 2, 535, 'guiPopupNavy', undefined, 668, 690, 26, 26, 25, 39).setAlpha(0.94);

    const startIdx = this.stageIndex * perStage;
    const unlocked = storage.getUnlockedLevel();
    const gridW = 624;
    const cellSize = gridW / cols;
    const startX = (width - gridW) / 2 + cellSize / 2;
    const startY = 250;

    for (let i = 0; i < perStage; i++) {
      const level = allLevels[startIdx + i];
      if (!level) break;
      const lvlNum = Number(level.id);
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = startX + c * cellSize;
      const y = startY + r * cellSize;

      const isUnlocked = lvlNum <= unlocked;
      const isCurrent = lvlNum === unlocked;
      const completedType = storage.getCompletedLevelType(lvlNum);

      let btnTex = 'guiBtnGray';
      if (isCurrent) btnTex = 'guiBtnYellow';
      else if (completedType === 'CollectItems') btnTex = 'guiBtnGreen';
      else if (completedType === 'Score' || lvlNum < unlocked) btnTex = 'guiBtnBlue';

      const tile = createGuiButton9Slice(this, x, y, 68, 68, btnTex);
      tile.setAlpha(isUnlocked ? 1 : 0.45);

      this.add
        .text(x, y - 3, `${lvlNum}`, {
          fontFamily: GUI_FONT,
          fontSize: '22px',
          color: isCurrent ? '#3b2400' : isUnlocked ? '#ffffff' : '#94a3b8',
          stroke: isCurrent ? '#fff3c4' : '#0f172a',
          strokeThickness: isCurrent ? 2 : 4,
        })
        .setOrigin(0.5);

      if (isUnlocked) {
        const zone = this.add.zone(x, y, 68, 68).setInteractive({ useHandCursor: true });
        zone.on('pointerup', () => {
          audio.playSfx('click');
          this.ctx.launchParams = { mode: 'GemsOut', levelNumber: lvlNum };
          this.scene.start('Game');
        });
      }
    }

    if (totalStages > 1) {
      const navY = 1145;
      this.createNavBtn(width / 2 - 140, navY, '◀ PREV', this.stageIndex > 0, () => {
        audio.playSfx('click');
        this.stageIndex--;
        this.scene.restart();
      });
      this.createNavBtn(width / 2 + 140, navY, 'NEXT ▶', this.stageIndex < totalStages - 1, () => {
        audio.playSfx('click');
        this.stageIndex++;
        this.scene.restart();
      });
    }
  }

  private createNavBtn(
    x: number,
    y: number,
    label: string,
    enabled: boolean,
    onClick: () => void,
  ): void {
    const tex = enabled ? 'guiBtnBlue' : 'guiBtnGray';
    const container = this.add.container(x, y);
    container.add([
      createGuiButton9Slice(this, 0, 0, 196, 72, tex).setAlpha(enabled ? 1 : 0.55),
      this.add
        .text(0, -4, label, {
          fontFamily: GUI_FONT,
          fontSize: '22px',
          color: enabled ? '#ffffff' : '#94a3b8',
          stroke: '#0f172a',
          strokeThickness: 4,
        })
        .setOrigin(0.5),
    ]);
    if (enabled) {
      const hit = this.add.zone(x, y, 196, 72).setInteractive({ useHandCursor: true });
      hit.on('pointerup', onClick);
    }
  }
}
