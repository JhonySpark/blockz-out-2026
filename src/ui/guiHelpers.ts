import * as Phaser from 'phaser';

export const GUI_FONT = 'Lilita One, Segoe UI, sans-serif';

/**
 * Creates a distortion-free 9-slice button from GUI Pro Button01_* (55x145, borders 27/28/65/80).
 */
export function createGuiButton9Slice(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  textureKey: string,
): Phaser.GameObjects.NineSlice {
  const nativeH = 145;
  const scale = height < nativeH ? height / nativeH : 1;
  const sliceW = Math.max(64, width / scale);
  const sliceH = height < nativeH ? nativeH : height;
  const ns = scene.add.nineslice(x, y, textureKey, undefined, sliceW, sliceH, 27, 28, 65, 80);
  if (scale !== 1) ns.setScale(scale);
  return ns;
}

/**
 * Creates a distortion-free 9-slice ribbon from Title_Ribbon_Bg_Blue (borders 129/128/0/0).
 */
export function createGuiRibbon9Slice(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  textureKey = 'guiTitleRibbon',
): Phaser.GameObjects.NineSlice {
  const tex = scene.textures.get(textureKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const nativeH = tex?.height || 86;
  const scale = height / nativeH;
  const sliceW = Math.max(270, width / scale);
  return scene.add.nineslice(x, y, textureKey, undefined, sliceW, nativeH, 129, 128, 0, 0).setScale(scale);
}

/**
 * Creates a polished dark-navy rounded pill for HUD counters (Coins, Score, Best, Timer).
 */
export function createHudPill(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  borderColor = 0x3b82f6,
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const r = Math.min(18, height / 2);
  g.fillStyle(0x071633, 0.88);
  g.fillRoundedRect(x - width / 2, y - height / 2, width, height, r);
  g.lineStyle(2.5, borderColor, 0.9);
  g.strokeRoundedRect(x - width / 2, y - height / 2, width, height, r);
  return g;
}

/**
 * Creates a polished dark-navy casual card/slot with subtle top inner highlight.
 */
export function createCasualCard(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  radius = 18,
  fillColor = 0x0c2454,
  borderColor = 0x38bdf8,
  alpha = 0.92,
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  // Drop shadow
  g.fillStyle(0x040b1a, 0.45);
  g.fillRoundedRect(x - width / 2, y - height / 2 + 5, width, height, radius);
  // Main fill
  g.fillStyle(fillColor, alpha);
  g.fillRoundedRect(x - width / 2, y - height / 2, width, height, radius);
  // Top highlight band
  g.fillStyle(0xffffff, 0.08);
  g.fillRoundedRect(x - width / 2 + 3, y - height / 2 + 3, width - 6, Math.min(26, height * 0.35), Math.max(4, radius - 3));
  // Crisp border
  g.lineStyle(2.5, borderColor, 0.9);
  g.strokeRoundedRect(x - width / 2, y - height / 2, width, height, radius);
  return g;
}
