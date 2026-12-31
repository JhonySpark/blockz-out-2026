import * as Phaser from 'phaser';
import type { AppContext } from '../appContext';
import { AUDIO_URLS, SPRITE_URLS } from '../assetsManifest';
import type { ItemPalette } from '../game/types';
import { params } from '../hook';

/**
 * Preloads all sprites and audio, bakes beveled block textures from ItemTemplate
 * color palettes, and routes to the initial scene.
 */
export class BootScene extends Phaser.Scene {
  private readonly ctx: AppContext;

  constructor(ctx: AppContext) {
    super('Boot');
    this.ctx = ctx;
  }

  preload(): void {
    const { width, height } = this.scale;
    const barBg = this.add.rectangle(width / 2, height / 2 + 40, 360, 18, 0x1c2541).setOrigin(0.5);
    const barFill = this.add.rectangle(width / 2 - 176, height / 2 + 40, 0, 12, 0x4cd964).setOrigin(0, 0.5);
    const loadingText = this.add
      .text(width / 2, height / 2, this.ctx.i18n.t('LOADING'), {
        fontFamily: 'LuckiestGuy, Segoe UI, sans-serif',
        fontSize: '32px',
        color: '#ffd54f',
        stroke: '#0d1730',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    this.load.on('progress', (p: number) => {
      barFill.width = 352 * p;
    });
    this.load.on('complete', () => {
      barBg.destroy();
      barFill.destroy();
      loadingText.destroy();
    });

    for (const [key, url] of Object.entries(SPRITE_URLS)) {
      this.load.image(key, url);
    }
    for (const [key, url] of Object.entries(AUDIO_URLS)) {
      this.load.audio(key, url);
    }
  }

  create(): void {
    this.bakeBlockTextures(this.ctx.items);
    this.ctx.audio.bindSoundManager(this.sound);

    const asked = params.get('scene');
    if (asked === 'Game') {
      this.ctx.launchParams = { mode: 'Classic', levelNumber: 1 };
      this.scene.start('Game');
    } else if (asked === 'Map') {
      this.scene.start('Map');
    } else {
      this.scene.start('MainMenu');
    }
  }

  /**
   * Renders a 128x128 beveled block texture for each ItemPalette, matching
   * Unity's 7-color multi-layer block prefab.
   */
  private bakeBlockTextures(items: ItemPalette[]): void {
    const size = 128;
    const bevel = 14;
    const r = 16;

    for (const item of items) {
      const key = `block_${item.id}`;
      if (this.textures.exists(key)) continue;

      const canvasTex = this.textures.createCanvas(key, size, size);
      if (!canvasTex) continue;
      const g = canvasTex.getContext();

      // Outer background / border
      g.fillStyle = item.backgroundColor;
      this.roundRect(g, 0, 0, size, size, r);
      g.fill();

      // Underlay
      g.fillStyle = item.underlayColor;
      this.roundRect(g, 3, 3, size - 6, size - 6, r - 2);
      g.fill();

      // Top bevel
      g.fillStyle = item.topColor;
      g.beginPath();
      g.moveTo(3, 3);
      g.lineTo(size - 3, 3);
      g.lineTo(size - bevel, bevel);
      g.lineTo(bevel, bevel);
      g.closePath();
      g.fill();

      // Bottom bevel
      g.fillStyle = item.bottomColor;
      g.beginPath();
      g.moveTo(3, size - 3);
      g.lineTo(size - 3, size - 3);
      g.lineTo(size - bevel, size - bevel);
      g.lineTo(bevel, size - bevel);
      g.closePath();
      g.fill();

      // Left bevel
      g.fillStyle = item.leftColor;
      g.beginPath();
      g.moveTo(3, 3);
      g.lineTo(bevel, bevel);
      g.lineTo(bevel, size - bevel);
      g.lineTo(3, size - 3);
      g.closePath();
      g.fill();

      // Right bevel
      g.fillStyle = item.rightColor;
      g.beginPath();
      g.moveTo(size - 3, 3);
      g.lineTo(size - bevel, bevel);
      g.lineTo(size - bevel, size - bevel);
      g.lineTo(size - 3, size - 3);
      g.closePath();
      g.fill();

      // Center face
      g.fillStyle = item.overlayColor;
      this.roundRect(g, bevel, bevel, size - bevel * 2, size - bevel * 2, 6);
      g.fill();

      // Subtle top-left specular highlight
      g.fillStyle = 'rgba(255,255,255,0.18)';
      this.roundRect(g, bevel + 4, bevel + 4, size - bevel * 2 - 8, 18, 4);
      g.fill();

      canvasTex.refresh();
    }
  }

  private roundRect(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
  ): void {
    g.beginPath();
    g.moveTo(x + radius, y);
    g.arcTo(x + w, y, x + w, y + h, radius);
    g.arcTo(x + w, y + h, x, y + h, radius);
    g.arcTo(x, y + h, x, y, radius);
    g.arcTo(x, y, x + w, y, radius);
    g.closePath();
  }
}
