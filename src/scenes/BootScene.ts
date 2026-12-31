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

    // Decorative corner blocks (no navigation function)
    const decoColors = [0xff5e5e, 0xf6d134, 0x14c328, 0x2c65f4, 0xc85aef, 0xffa632];
    const decoCoords = [
      [54, 90, 0], [108, 90, 0], [54, 144, 0],
      [width - 54, 90, 1], [width - 108, 90, 1], [width - 54, 144, 1],
      [54, height - 340, 2], [54, height - 286, 2], [108, height - 286, 2],
      [width - 54, height - 340, 3], [width - 54, height - 286, 3], [width - 108, height - 286, 3],
    ];
    for (const [dx, dy, ci] of decoCoords) {
      const box = this.add.rectangle(dx, dy, 46, 46, decoColors[ci % decoColors.length], 0.85);
      box.setStrokeStyle(3, 0xffffff, 0.35);
    }

    // Center logo
    this.add
      .text(width / 2, height / 2 - 40, 'BLOCKZ OUT', {
        fontFamily: 'Lilita One, Segoe UI, sans-serif',
        fontSize: '82px',
        color: '#ffd54f',
        stroke: '#121b38',
        strokeThickness: 16,
      })
      .setOrigin(0.5);
    this.add
      .text(width / 2, height / 2 + 28, 'HYPERCASUAL PUZZLE', {
        fontFamily: 'Lilita One, Segoe UI, sans-serif',
        fontSize: '24px',
        color: '#9ec5ff',
        letterSpacing: 4,
      })
      .setOrigin(0.5);

    // Footer horizontal progress bar + "Carregando..."
    const barBg = this.add.rectangle(width / 2, height - 165, 440, 28, 0x162040).setOrigin(0.5);
    barBg.setStrokeStyle(3, 0x4c6cb8, 1);
    const barFill = this.add.rectangle(width / 2 - 214, height - 165, 0, 18, 0x4cd964).setOrigin(0, 0.5);

    const loadingText = this.add
      .text(width / 2, height - 118, 'Carregando...', {
        fontFamily: 'Lilita One, Segoe UI, sans-serif',
        fontSize: '26px',
        color: '#ffffff',
        stroke: '#121b38',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    this.load.on('progress', (p: number) => {
      barFill.width = 428 * p;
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
      const m = (params.get('mode') as 'Classic' | 'GemsOut' | 'TimeAttack' | 'StarHunter' | null) ?? 'Classic';
      const lvl = Number(params.get('level') ?? 1) || 1;
      this.ctx.launchParams = { mode: m, levelNumber: lvl };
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
