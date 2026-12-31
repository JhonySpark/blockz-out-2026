import * as Phaser from 'phaser';
import type { AppContext } from '../appContext';
import { createSmallIconButton, fitIcon, KIT_FONT } from '../ui/kitHelpers';

/**
 * Adventure Map scene styled with CasualStrategyUI_Res_v1.2 (9-slice panels & buttons).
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

    this.add.image(width / 2, height / 2, 'uiBgSky').setDisplaySize(width, height);

    const allLevels = levels.getAllLevels();
    const cols = config.maxLevelsInRow || 8;
    const rows = config.maxRows || 8;
    const perStage = cols * rows;
    const totalStages = Math.max(1, Math.ceil(allLevels.length / perStage));
    if (this.stageIndex >= totalStages) this.stageIndex = 0;

    // Back & Editor buttons
    createSmallIconButton(this, 60, 64, 72, 'uiSmallBtnBlue', 'uiIconBack', () => {
      audio.playSfx('click');
      this.scene.start('MainMenu');
    });

    // Stage Ribbon (9-slice)
    this.add.nineslice(width / 2, 66, 'uiRibbonYellow', undefined, 340, 74, 85, 85, 0, 0);
    this.add
      .text(width / 2, 62, i18n.t('STAGE', { stage: this.stageIndex + 1 }), {
        fontFamily: KIT_FONT,
        fontSize: '30px',
        color: '#ffffff',
        stroke: '#593300',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    createSmallIconButton(this, width - 60, 64, 72, 'uiSmallBtnPurple', 'uiIconBuild', () => {
      audio.playSfx('click');
      this.ctx.onOpenEditor?.();
    });

    // 9-slice Panel framing the 8x8 level grid
    this.add.nineslice(width / 2, 605, 'uiPanelBg', undefined, 684, 860, 56, 56, 60, 60);

    const startIdx = this.stageIndex * perStage;
    const unlocked = storage.getUnlockedLevel();
    const gridW = 616;
    const cellSize = gridW / cols;
    const startX = (width - gridW) / 2 + cellSize / 2;
    const startY = 240;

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

      let btnKey = 'uiSmallBtnDim';
      if (isCurrent) btnKey = 'uiSmallBtnYellow';
      else if (completedType === 'CollectItems') btnKey = 'uiSmallBtnGreen';
      else if (completedType === 'Score' || lvlNum < unlocked) btnKey = 'uiSmallBtnBlue';

      const tile = this.add.nineslice(x, y, btnKey, undefined, 68, 68, 22, 22, 22, 26);
      if (!isUnlocked) tile.setAlpha(0.65);

      if (isUnlocked) {
        this.add
          .text(x, y - 2, `${lvlNum}`, {
            fontFamily: KIT_FONT,
            fontSize: '23px',
            color: '#ffffff',
            stroke: '#0f172a',
            strokeThickness: 5,
          })
          .setOrigin(0.5);

        if (isCurrent) {
          fitIcon(this.add.image(x + 22, y - 22, 'uiIconStar'), 24, 24);
        }

        const zone = this.add.zone(x, y, 68, 68).setInteractive({ useHandCursor: true });
        zone.on('pointerup', () => {
          audio.playSfx('click');
          this.ctx.launchParams = { mode: 'Adventure', levelNumber: lvlNum };
          this.scene.start('Game');
        });
      } else {
        fitIcon(this.add.image(x, y - 2, 'uiIconLock'), 28, 28).setAlpha(0.8);
      }
    }

    // Stage Pagination
    if (totalStages > 1) {
      const navY = 1135;
      createSmallIconButton(
        this,
        width / 2 - 110,
        navY,
        74,
        this.stageIndex > 0 ? 'uiSmallBtnBlue' : 'uiSmallBtnDim',
        'uiIconChevLeft',
        () => {
          if (this.stageIndex <= 0) return;
          audio.playSfx('click');
          this.stageIndex--;
          this.scene.restart();
        },
      );
      createSmallIconButton(
        this,
        width / 2 + 110,
        navY,
        74,
        this.stageIndex < totalStages - 1 ? 'uiSmallBtnBlue' : 'uiSmallBtnDim',
        'uiIconChevRight',
        () => {
          if (this.stageIndex >= totalStages - 1) return;
          audio.playSfx('click');
          this.stageIndex++;
          this.scene.restart();
        },
      );
    }
  }
}
