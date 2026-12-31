import * as Phaser from 'phaser';

export const KIT_FONT = 'LuckiestGuy, Segoe UI, sans-serif';

/**
 * Scales a Phaser Image proportionally to fit inside (maxW x maxH) without distortion.
 */
export function fitIcon(img: Phaser.GameObjects.Image, maxW: number, maxH: number): Phaser.GameObjects.Image {
  if (img.width > 0 && img.height > 0) {
    const scale = Math.min(maxW / img.width, maxH / img.height);
    img.setScale(scale);
  }
  return img;
}

/**
 * Creates a crisp 9-slice PopBtn (source 182x136) with safe margins so
 * vertical corners never overlap or deform.
 */
export function createPopButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  btnKey: string,
  label: string,
  iconKey: string | null,
  onClick: () => void,
): Phaser.GameObjects.Container {
  const container = scene.add.container(x, y);
  const vMargin = Math.min(32, Math.floor(h * 0.34));
  const bg = scene.add.nineslice(0, 0, btnKey, undefined, w, h, 38, 38, vMargin, vMargin);
  const items: Phaser.GameObjects.GameObject[] = [bg];

  const fontSize = h >= 96 ? 32 : 26;
  if (iconKey) {
    const icon = fitIcon(scene.add.image(-w / 2 + 54, -3, iconKey), 56, h * 0.54);
    const txt = scene.add
      .text(22, -2, label, {
        fontFamily: KIT_FONT,
        fontSize: `${fontSize}px`,
        color: '#ffffff',
        stroke: '#0f172a',
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    items.push(icon, txt);
  } else {
    const txt = scene.add
      .text(0, -2, label, {
        fontFamily: KIT_FONT,
        fontSize: `${fontSize}px`,
        color: '#ffffff',
        stroke: '#0f172a',
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    items.push(txt);
  }

  container.add(items);

  const hit = scene.add.zone(x, y, w, h).setInteractive({ useHandCursor: true });
  hit.on('pointerdown', () => container.setScale(0.96));
  hit.on('pointerout', () => container.setScale(1));
  hit.on('pointerup', () => {
    container.setScale(1);
    onClick();
  });

  return container;
}

/**
 * Creates a crisp square 9-slice small button (source 84x84) with proportionally centered icon.
 */
export function createSmallIconButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  size: number,
  btnKey: string,
  iconKey: string,
  onClick: () => void,
): Phaser.GameObjects.Container {
  const container = scene.add.container(x, y);
  const m = Math.min(20, Math.floor(size * 0.28));
  const bg = scene.add.nineslice(0, 0, btnKey, undefined, size, size, m, m, m, m + 2);
  const icon = fitIcon(scene.add.image(0, -2, iconKey), size * 0.52, size * 0.52);
  container.add([bg, icon]);

  const hit = scene.add.zone(x, y, size, size).setInteractive({ useHandCursor: true });
  hit.on('pointerdown', () => container.setScale(0.94));
  hit.on('pointerout', () => container.setScale(1));
  hit.on('pointerup', () => {
    container.setScale(1);
    onClick();
  });

  return container;
}
