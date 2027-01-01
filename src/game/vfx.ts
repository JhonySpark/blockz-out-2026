import * as Phaser from 'phaser';
import type { CellState } from './types';

const VFX_DEPTH_BEAM = 42;
const VFX_DEPTH_SHARDS = 58;
const VFX_DEPTH_FIRE = 64;
const VFX_DEPTH_TOOL = 74;

/**
 * Generates lightweight procedural canvas textures used for fireballs, smoke,
 * sparks, and shockwave rings. Safe across WebGL and Canvas renderers.
 */
export function ensureVfxTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists('vfxFirePuff')) {
    const tex = scene.textures.createCanvas('vfxFirePuff', 96, 96);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(48, 48, 4, 48, 48, 46);
      grad.addColorStop(0, 'rgba(255, 255, 230, 1)');
      grad.addColorStop(0.28, 'rgba(255, 210, 60, 0.95)');
      grad.addColorStop(0.6, 'rgba(255, 95, 18, 0.72)');
      grad.addColorStop(0.85, 'rgba(200, 24, 8, 0.25)');
      grad.addColorStop(1, 'rgba(140, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 96, 96);
      tex.refresh();
    }
  }

  if (!scene.textures.exists('vfxSmokePuff')) {
    const tex = scene.textures.createCanvas('vfxSmokePuff', 96, 96);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(48, 48, 8, 48, 48, 46);
      grad.addColorStop(0, 'rgba(42, 42, 54, 0.72)');
      grad.addColorStop(0.55, 'rgba(30, 30, 40, 0.42)');
      grad.addColorStop(1, 'rgba(20, 20, 28, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 96, 96);
      tex.refresh();
    }
  }

  if (!scene.textures.exists('vfxSparkDot')) {
    const tex = scene.textures.createCanvas('vfxSparkDot', 32, 32);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(0.35, 'rgba(255, 224, 102, 0.95)');
      grad.addColorStop(0.75, 'rgba(255, 102, 0, 0.45)');
      grad.addColorStop(1, 'rgba(255, 60, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 32, 32);
      tex.refresh();
    }
  }

  if (!scene.textures.exists('vfxRing')) {
    const tex = scene.textures.createCanvas('vfxRing', 128, 128);
    if (tex) {
      const ctx = tex.getContext();
      ctx.strokeStyle = 'rgba(255, 238, 170, 0.95)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(64, 64, 52, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 120, 30, 0.55)';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(64, 64, 52, 0, Math.PI * 2);
      ctx.stroke();
      tex.refresh();
    }
  }
}

interface BallisticOptions {
  vx: number;
  vy: number;
  gravity: number;
  spinDeg: number;
  duration: number;
  endScale?: number;
  endAlpha?: number;
}

/**
 * Animates a display object along a crisp ballistic gravity arc using a single tween.
 */
function animateBallistic(
  scene: Phaser.Scene,
  target: Phaser.GameObjects.Image,
  opts: BallisticOptions,
): void {
  const startX = target.x;
  const startY = target.y;
  const startScaleX = target.scaleX;
  const startScaleY = target.scaleY;
  const startAngle = target.angle;
  const endScale = opts.endScale ?? 0.2;
  const endAlpha = opts.endAlpha ?? 0;

  scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration: opts.duration,
    ease: 'Linear',
    onUpdate: tw => {
      if (!target.active) return;
      const t = tw.getValue() ?? 0;
      const sec = (t * opts.duration) / 1000;
      target.x = startX + opts.vx * sec;
      target.y = startY + opts.vy * sec + 0.5 * opts.gravity * sec * sec;
      target.angle = startAngle + opts.spinDeg * sec;
      const s = Phaser.Math.Linear(1, endScale, t * t);
      target.setScale(startScaleX * s, startScaleY * s);
      if (t > 0.55) {
        const fadeT = (t - 0.55) / 0.45;
        target.setAlpha(Phaser.Math.Linear(1, endAlpha, fadeT));
      }
    },
    onComplete: () => {
      if (target.active) target.destroy();
    },
  });
}

/**
 * Spawns an exploding block + flying shards + bright sparks at `(cx, cy)`.
 */
export function spawnExplodingBlock(
  scene: Phaser.Scene,
  cx: number,
  cy: number,
  cellSize: number,
  itemId: number,
  bonusItemId: number | null,
  impulse?: { dirX: number; dirY: number; power: number },
): void {
  ensureVfxTextures(scene);
  const texKey = `block_${Math.max(0, itemId)}`;

  // 1. Brief impact flash at block center
  const flash = scene.add
    .image(cx, cy, 'fxCircleGlow')
    .setDisplaySize(cellSize * 1.15, cellSize * 1.15)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0xfff3b0)
    .setDepth(VFX_DEPTH_SHARDS + 1);
  scene.tweens.add({
    targets: flash,
    scaleX: flash.scaleX * 1.9,
    scaleY: flash.scaleY * 1.9,
    alpha: 0,
    duration: 210,
    ease: 'Cubic.easeOut',
    onComplete: () => flash.destroy(),
  });

  // 2. Main flying block body popping out and tumbling
  const dirX = impulse ? impulse.dirX : Phaser.Math.FloatBetween(-1, 1);
  const dirY = impulse ? impulse.dirY : Phaser.Math.FloatBetween(-1.2, -0.35);
  const power = impulse ? impulse.power : Phaser.Math.FloatBetween(190, 320);

  const flyingBlock = scene.add
    .image(cx, cy, texKey)
    .setDisplaySize(cellSize * 0.86, cellSize * 0.86)
    .setDepth(VFX_DEPTH_SHARDS);

  animateBallistic(scene, flyingBlock, {
    vx: dirX * power + Phaser.Math.FloatBetween(-75, 75),
    vy: dirY * power - Phaser.Math.FloatBetween(120, 220),
    gravity: 1350,
    spinDeg: Phaser.Math.Between(-520, 520),
    duration: Phaser.Math.Between(460, 620),
    endScale: 0.25,
    endAlpha: 0,
  });

  // 3. Four corner shards blasting apart
  const offsets = [
    [-0.25, -0.25],
    [0.25, -0.25],
    [-0.25, 0.25],
    [0.25, 0.25],
  ];
  for (const [ox, oy] of offsets) {
    const sx = cx + ox * cellSize;
    const sy = cy + oy * cellSize;
    const shard = scene.add
      .image(sx, sy, texKey)
      .setDisplaySize(cellSize * 0.42, cellSize * 0.42)
      .setDepth(VFX_DEPTH_SHARDS);

    const shardVx = (ox * 2.4 + (impulse ? impulse.dirX * 1.1 : 0)) * Phaser.Math.FloatBetween(160, 290);
    const shardVy = (oy * 1.6 + (impulse ? impulse.dirY * 1.0 : -0.9)) * Phaser.Math.FloatBetween(160, 290) - 130;

    animateBallistic(scene, shard, {
      vx: shardVx + Phaser.Math.FloatBetween(-45, 45),
      vy: shardVy,
      gravity: 1480,
      spinDeg: Phaser.Math.Between(-760, 760),
      duration: Phaser.Math.Between(420, 580),
      endScale: 0.12,
      endAlpha: 0,
    });
  }

  // 4. Crisp golden star sparks
  for (let i = 0; i < 3; i++) {
    const ang = Phaser.Math.FloatBetween(0, Math.PI * 2);
    const spd = Phaser.Math.FloatBetween(120, 260);
    const spark = scene.add
      .image(cx, cy, i === 0 ? 'fxStarYellow' : 'vfxSparkDot')
      .setDisplaySize(i === 0 ? 22 : 16, i === 0 ? 22 : 16)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(VFX_DEPTH_SHARDS + 2);

    animateBallistic(scene, spark, {
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 90,
      gravity: 680,
      spinDeg: Phaser.Math.Between(-360, 360),
      duration: Phaser.Math.Between(280, 420),
      endScale: 0.05,
      endAlpha: 0,
    });
  }

  // 5. Collectible gem pop-out if present
  if (bonusItemId !== null) {
    const gem = scene.add
      .image(cx, cy, `bonus${bonusItemId}`)
      .setDisplaySize(cellSize * 0.72, cellSize * 0.72)
      .setDepth(VFX_DEPTH_SHARDS + 4);
    scene.tweens.add({
      targets: gem,
      y: cy - 110,
      scaleX: gem.scaleX * 1.4,
      scaleY: gem.scaleY * 1.4,
      alpha: 0,
      duration: 560,
      ease: 'Back.easeOut',
      onComplete: () => gem.destroy(),
    });
  }
}

/**
 * Plays explosive line-clear beam flashes + cascading flying blocks for every cleared cell.
 */
export function playLineClearExplosion(
  scene: Phaser.Scene,
  boardLeft: number,
  boardTop: number,
  cellSize: number,
  rows: number,
  cols: number,
  clearedRows: number[],
  clearedCols: number[],
  clearedCells: CellState[],
): void {
  ensureVfxTextures(scene);

  // Bright energy beams across cleared rows
  for (const r of clearedRows) {
    const beam = scene.add
      .rectangle(
        boardLeft + (cols * cellSize) / 2,
        boardTop + r * cellSize + cellSize / 2,
        cols * cellSize,
        cellSize * 0.85,
        0xfff3b0,
        0.85,
      )
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(VFX_DEPTH_BEAM);

    scene.tweens.add({
      targets: beam,
      scaleY: 0.05,
      alpha: 0,
      duration: 280,
      ease: 'Cubic.easeOut',
      onComplete: () => beam.destroy(),
    });
  }

  // Bright energy beams down cleared columns
  for (const c of clearedCols) {
    const beam = scene.add
      .rectangle(
        boardLeft + c * cellSize + cellSize / 2,
        boardTop + (rows * cellSize) / 2,
        cellSize * 0.85,
        rows * cellSize,
        0xfff3b0,
        0.85,
      )
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(VFX_DEPTH_BEAM);

    scene.tweens.add({
      targets: beam,
      scaleX: 0.05,
      alpha: 0,
      duration: 280,
      ease: 'Cubic.easeOut',
      onComplete: () => beam.destroy(),
    });
  }

  // Staggered block explosions across cleared cells for juicy domino feel
  const centerCol = (cols - 1) / 2;
  const centerRow = (rows - 1) / 2;
  clearedCells.forEach((cell, idx) => {
    const cx = boardLeft + cell.col * cellSize + cellSize / 2;
    const cy = boardTop + cell.row * cellSize + cellSize / 2;
    const dx = cell.col - centerCol;
    const dy = cell.row - centerRow;
    const len = Math.max(0.5, Math.hypot(dx, dy));
    const delay = Math.min(130, idx * 14);

    scene.time.delayedCall(delay, () => {
      spawnExplodingBlock(scene, cx, cy, cellSize, cell.itemId, cell.bonusItemId, {
        dirX: dx / len,
        dirY: dy / len - 0.55,
        power: Phaser.Math.FloatBetween(210, 320),
      });
    });
  });
}

/**
 * Emits a tiny burst of sizzling orange/gold sparks at the bomb fuse tip.
 */
export function spawnFuseSparks(scene: Phaser.Scene, x: number, y: number, count = 2): void {
  ensureVfxTextures(scene);
  for (let i = 0; i < count; i++) {
    const spark = scene.add
      .image(x + Phaser.Math.FloatBetween(-4, 4), y + Phaser.Math.FloatBetween(-4, 4), 'vfxSparkDot')
      .setDisplaySize(Phaser.Math.Between(10, 18), Phaser.Math.Between(10, 18))
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(i % 2 === 0 ? 0xffea70 : 0xff6b2b)
      .setDepth(VFX_DEPTH_TOOL + 4);

    const ang = Phaser.Math.FloatBetween(-Math.PI * 0.9, -Math.PI * 0.1);
    const spd = Phaser.Math.FloatBetween(45, 130);
    animateBallistic(scene, spark, {
      vx: Math.cos(ang) * spd + Phaser.Math.FloatBetween(-35, 35),
      vy: Math.sin(ang) * spd,
      gravity: 420,
      spinDeg: 0,
      duration: Phaser.Math.Between(180, 310),
      endScale: 0.1,
      endAlpha: 0,
    });
  }
}

/**
 * Plays the Hammer wind-up + heavy slam strike onto `(targetX, targetY)`,
 * triggering `onImpact()` at the exact strike frame and shattering the block.
 */
export function playHammerStrike(
  scene: Phaser.Scene,
  targetX: number,
  targetY: number,
  cellSize: number,
  targetCell: CellState,
  onImpact: () => void,
  onComplete: () => void,
): void {
  ensureVfxTextures(scene);

  const hammer = scene.add
    .image(targetX + 38, targetY - 42, 'guiIconHammer')
    .setDisplaySize(108, 108)
    .setOrigin(0.75, 0.78)
    .setAngle(18)
    .setDepth(VFX_DEPTH_TOOL);

  // Step 1: Wind-up backswing
  scene.tweens.add({
    targets: hammer,
    angle: 62,
    scaleX: hammer.scaleX * 1.18,
    scaleY: hammer.scaleY * 1.18,
    x: targetX + 54,
    y: targetY - 62,
    duration: 120,
    ease: 'Cubic.easeOut',
    onComplete: () => {
      // Step 2: Fast slam down onto the block!
      scene.tweens.add({
        targets: hammer,
        angle: -44,
        x: targetX + 18,
        y: targetY + 6,
        duration: 90,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          onImpact();
          scene.cameras.main.shake(150, 0.009);

          // Radial shockwave ring
          const ring = scene.add
            .image(targetX, targetY, 'vfxRing')
            .setDisplaySize(cellSize * 0.6, cellSize * 0.6)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setTint(0xffd54f)
            .setDepth(VFX_DEPTH_FIRE);
          scene.tweens.add({
            targets: ring,
            displayWidth: cellSize * 2.4,
            displayHeight: cellSize * 2.4,
            alpha: 0,
            duration: 280,
            ease: 'Cubic.easeOut',
            onComplete: () => ring.destroy(),
          });

          // Impact dust & sparks burst
          for (let i = 0; i < 12; i++) {
            const ang = (Math.PI * 2 * i) / 12 + Phaser.Math.FloatBetween(-0.2, 0.2);
            const spd = Phaser.Math.FloatBetween(160, 320);
            const sp = scene.add
              .image(targetX, targetY, i % 3 === 0 ? 'fxStarYellow' : 'vfxSparkDot')
              .setDisplaySize(i % 3 === 0 ? 24 : 16, i % 3 === 0 ? 24 : 16)
              .setBlendMode(Phaser.BlendModes.ADD)
              .setDepth(VFX_DEPTH_FIRE + 1);
            animateBallistic(scene, sp, {
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 80,
              gravity: 820,
              spinDeg: Phaser.Math.Between(-400, 400),
              duration: Phaser.Math.Between(280, 440),
              endScale: 0.05,
              endAlpha: 0,
            });
          }

          // Shatter the hit block!
          spawnExplodingBlock(scene, targetX, targetY, cellSize, targetCell.itemId, targetCell.bonusItemId, {
            dirX: Phaser.Math.FloatBetween(-0.6, 0.6),
            dirY: -1.1,
            power: 280,
          });

          // Step 3: Recoil bounce and fade out
          scene.tweens.add({
            targets: hammer,
            angle: 12,
            y: targetY - 34,
            alpha: 0,
            duration: 200,
            ease: 'Back.easeOut',
            onComplete: () => {
              hammer.destroy();
              onComplete();
            },
          });
        },
      });
    },
  });
}

/**
 * Plays the Giga-Bomb parabolic throw animation with sizzling fuse sparks,
 * followed by a layered fireball explosion + shockwave + radial flying blocks.
 */
export function playBombThrowAndExplode(
  scene: Phaser.Scene,
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
  cellSize: number,
  clearedCells: CellState[],
  centerRow: number,
  centerCol: number,
  boardLeft: number,
  boardTop: number,
  onDetonate: () => void,
  onComplete: () => void,
): void {
  ensureVfxTextures(scene);

  const bombGroup = scene.add.container(startX, startY).setDepth(VFX_DEPTH_TOOL);
  const bombImg = scene.add.image(0, 0, 'guiIconBomb').setDisplaySize(84, 84);
  const fuseFlame = scene.add
    .image(14, -34, 'vfxFirePuff')
    .setDisplaySize(34, 34)
    .setBlendMode(Phaser.BlendModes.ADD);
  bombGroup.add([bombImg, fuseFlame]);

  const throwDuration = 290;
  const arcHeight = 125;
  let lastSparkMs = 0;

  // Step 1: Parabolic throw arc into target cell
  scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration: throwDuration,
    ease: 'Sine.easeInOut',
    onUpdate: tw => {
      const t = tw.getValue() ?? 0;
      const x = Phaser.Math.Linear(startX, targetX, t);
      const linearY = Phaser.Math.Linear(startY, targetY, t);
      const arc = Math.sin(t * Math.PI) * arcHeight;
      bombGroup.setPosition(x, linearY - arc);

      const scaleBoost = 1 + Math.sin(t * Math.PI) * 0.32;
      bombGroup.setScale(scaleBoost);
      bombImg.setAngle(t * 360);
      fuseFlame.setScale(0.8 + Math.random() * 0.5);

      const now = scene.time.now;
      if (now - lastSparkMs > 35) {
        lastSparkMs = now;
        spawnFuseSparks(scene, x + 10, linearY - arc - 28, 2);
      }
    },
    onComplete: () => {
      // Step 2: Landing swell + hot red flash right before detonation
      bombImg.setAngle(0);
      bombImg.setTint(0xff6b4a);
      spawnFuseSparks(scene, targetX + 12, targetY - 30, 5);

      scene.tweens.add({
        targets: bombGroup,
        scaleX: 1.42,
        scaleY: 1.42,
        duration: 105,
        ease: 'Back.easeIn',
        onComplete: () => {
          bombGroup.destroy();
          onDetonate();

          // Step 3: MASSIVE FIREBALL EXPLOSION!
          scene.cameras.main.shake(260, 0.018);

          // Warm screen flash over explosion area
          const flashCircle = scene.add
            .image(targetX, targetY, 'fxCircleGlow')
            .setDisplaySize(cellSize * 2.2, cellSize * 2.2)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setTint(0xfff6c2)
            .setDepth(VFX_DEPTH_FIRE + 4);
          scene.tweens.add({
            targets: flashCircle,
            displayWidth: cellSize * 5.2,
            displayHeight: cellSize * 5.2,
            alpha: 0,
            duration: 280,
            ease: 'Cubic.easeOut',
            onComplete: () => flashCircle.destroy(),
          });

          // Expanding shockwave ring
          const ring = scene.add
            .image(targetX, targetY, 'vfxRing')
            .setDisplaySize(cellSize * 0.8, cellSize * 0.8)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setTint(0xff8c2b)
            .setDepth(VFX_DEPTH_FIRE + 3);
          scene.tweens.add({
            targets: ring,
            displayWidth: cellSize * 4.4,
            displayHeight: cellSize * 4.4,
            alpha: 0,
            duration: 360,
            ease: 'Cubic.easeOut',
            onComplete: () => ring.destroy(),
          });

          // Dark rising smoke puffs behind flames
          for (let i = 0; i < 8; i++) {
            const ang = (Math.PI * 2 * i) / 8 + Phaser.Math.FloatBetween(-0.25, 0.25);
            const dist = Phaser.Math.FloatBetween(cellSize * 0.3, cellSize * 1.15);
            const smoke = scene.add
              .image(targetX + Math.cos(ang) * dist * 0.35, targetY + Math.sin(ang) * dist * 0.35, 'vfxSmokePuff')
              .setDisplaySize(cellSize * 1.1, cellSize * 1.1)
              .setAlpha(0.75)
              .setDepth(VFX_DEPTH_FIRE - 1);
            scene.tweens.add({
              targets: smoke,
              x: targetX + Math.cos(ang) * dist * 1.4,
              y: targetY + Math.sin(ang) * dist * 1.4 - 45,
              displayWidth: cellSize * 2.1,
              displayHeight: cellSize * 2.1,
              alpha: 0,
              duration: Phaser.Math.Between(460, 660),
              ease: 'Cubic.easeOut',
              onComplete: () => smoke.destroy(),
            });
          }

          // Layered blazing fireballs (additive orange/red/gold)
          const fireTints = [0xfff2a6, 0xffb32c, 0xff5a1f, 0xe62212];
          for (let i = 0; i < 12; i++) {
            const ang = (Math.PI * 2 * i) / 12 + Phaser.Math.FloatBetween(-0.22, 0.22);
            const dist = i < 3 ? Phaser.Math.FloatBetween(0, 22) : Phaser.Math.FloatBetween(cellSize * 0.45, cellSize * 1.35);
            const size = Phaser.Math.FloatBetween(cellSize * 0.9, cellSize * 1.65);
            const fire = scene.add
              .image(targetX, targetY, 'vfxFirePuff')
              .setDisplaySize(size * 0.45, size * 0.45)
              .setBlendMode(Phaser.BlendModes.ADD)
              .setTint(fireTints[i % fireTints.length])
              .setDepth(VFX_DEPTH_FIRE + (i % 2));

            scene.tweens.add({
              targets: fire,
              x: targetX + Math.cos(ang) * dist,
              y: targetY + Math.sin(ang) * dist - Phaser.Math.FloatBetween(8, 30),
              displayWidth: size * 1.45,
              displayHeight: size * 1.45,
              angle: Phaser.Math.Between(-90, 90),
              alpha: 0,
              duration: Phaser.Math.Between(300, 500),
              ease: 'Cubic.easeOut',
              onComplete: () => fire.destroy(),
            });
          }

          // 22 high-velocity fire embers & sparks
          for (let i = 0; i < 22; i++) {
            const ang = Phaser.Math.FloatBetween(0, Math.PI * 2);
            const spd = Phaser.Math.FloatBetween(180, 460);
            const ember = scene.add
              .image(targetX, targetY, i % 4 === 0 ? 'fxStarYellow' : 'vfxSparkDot')
              .setDisplaySize(i % 4 === 0 ? 24 : Phaser.Math.Between(12, 22), i % 4 === 0 ? 24 : Phaser.Math.Between(12, 22))
              .setBlendMode(Phaser.BlendModes.ADD)
              .setTint(i % 2 === 0 ? 0xffdd55 : 0xff5511)
              .setDepth(VFX_DEPTH_FIRE + 5);

            animateBallistic(scene, ember, {
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 120,
              gravity: 960,
              spinDeg: Phaser.Math.Between(-480, 480),
              duration: Phaser.Math.Between(360, 620),
              endScale: 0.05,
              endAlpha: 0,
            });
          }

          // Blast all destroyed 3x3 blocks radially outward!
          for (const cell of clearedCells) {
            const cx = boardLeft + cell.col * cellSize + cellSize / 2;
            const cy = boardTop + cell.row * cellSize + cellSize / 2;
            const dr = cell.row - centerRow;
            const dc = cell.col - centerCol;
            const dist = Math.hypot(dc, dr);
            const dirX = dist > 0.01 ? dc / dist : Phaser.Math.FloatBetween(-0.6, 0.6);
            const dirY = dist > 0.01 ? dr / dist : -1;

            spawnExplodingBlock(scene, cx, cy, cellSize, cell.itemId, cell.bonusItemId, {
              dirX,
              dirY: dirY - 0.35,
              power: dist > 0.01 ? 360 : 300,
            });
          }

          scene.time.delayedCall(260, onComplete);
        },
      });
    },
  });
}

/**
 * Plays a crisp 90° clockwise spin animation with cyan energy rings and sparks
 * on every active deck/hold shape container when Gira-Peça is activated.
 */
export function playRotateDeckFx(
  scene: Phaser.Scene,
  targets: Array<{ container: Phaser.GameObjects.Container; x: number; y: number }>,
  onComplete: () => void,
): void {
  ensureVfxTextures(scene);
  if (targets.length === 0) {
    onComplete();
    return;
  }

  let finished = 0;
  const total = targets.length;

  targets.forEach((t, idx) => {
    const delay = idx * 35;
    scene.time.delayedCall(delay, () => {
      // Cyan energy ring expanding around the spinning piece
      const ring = scene.add
        .image(t.x, t.y, 'vfxRing')
        .setDisplaySize(54, 54)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0x38bdf8)
        .setAlpha(0.95)
        .setDepth(VFX_DEPTH_FIRE);

      scene.tweens.add({
        targets: ring,
        displayWidth: 148,
        displayHeight: 148,
        angle: 110,
        alpha: 0,
        duration: 300,
        ease: 'Cubic.easeOut',
        onComplete: () => ring.destroy(),
      });

      // Soft cyan glow pulse behind piece
      const glow = scene.add
        .image(t.x, t.y, 'fxCircleGlow')
        .setDisplaySize(90, 90)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0x7dd3fc)
        .setAlpha(0.75)
        .setDepth(VFX_DEPTH_SHARDS);

      scene.tweens.add({
        targets: glow,
        displayWidth: 145,
        displayHeight: 145,
        alpha: 0,
        duration: 260,
        ease: 'Cubic.easeOut',
        onComplete: () => glow.destroy(),
      });

      // Orbiting cyan sparks
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI * 2 * i) / 6;
        const spd = Phaser.Math.FloatBetween(95, 175);
        const sp = scene.add
          .image(t.x + Math.cos(ang) * 24, t.y + Math.sin(ang) * 24, i % 2 === 0 ? 'fxStarYellow' : 'vfxSparkDot')
          .setDisplaySize(16, 16)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setTint(0x38bdf8)
          .setDepth(VFX_DEPTH_FIRE + 1);

        animateBallistic(scene, sp, {
          vx: Math.cos(ang + 0.8) * spd,
          vy: Math.sin(ang + 0.8) * spd - 35,
          gravity: 340,
          spinDeg: 360,
          duration: 290,
          endScale: 0.08,
          endAlpha: 0,
        });
      }

      // Spin the piece container 90° CW with a snappy scale pop
      if (t.container.active) {
        scene.tweens.add({
          targets: t.container,
          angle: 90,
          scaleX: 1.18,
          scaleY: 1.18,
          duration: 140,
          ease: 'Cubic.easeOut',
          onComplete: () => {
            if (!t.container.active) {
              finished++;
              if (finished >= total) onComplete();
              return;
            }
            scene.tweens.add({
              targets: t.container,
              scaleX: 1,
              scaleY: 1,
              duration: 100,
              ease: 'Back.easeOut',
              onComplete: () => {
                finished++;
                if (finished >= total) onComplete();
              },
            });
          },
        });
      } else {
        finished++;
        if (finished >= total) onComplete();
      }
    });
  });
}

/**
 * Plays a purple electric swap/teleport effect across the 3 deck slots:
 * old shapes implode into a purple burst, `onSwap()` regenerates the deck,
 * and the new shapes pop in with an elastic bounce and sparks.
 */
export function playSwapDeckFx(
  scene: Phaser.Scene,
  oldSlots: Array<{ container: Phaser.GameObjects.Container | null; x: number; y: number }>,
  onSwap: () => Array<{ container: Phaser.GameObjects.Container | null; x: number; y: number }>,
  onComplete: () => void,
): void {
  ensureVfxTextures(scene);

  // Horizontal electric sweep across the deck tray
  const sweep = scene.add
    .rectangle(272, oldSlots[0]?.y ?? 944, 468, 128, 0xc084fc, 0.35)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setDepth(VFX_DEPTH_BEAM);
  scene.tweens.add({
    targets: sweep,
    scaleY: 0.08,
    alpha: 0,
    duration: 240,
    ease: 'Cubic.easeOut',
    onComplete: () => sweep.destroy(),
  });

  // Phase 1: Old shapes shrink/swirl out with purple bursts
  for (const s of oldSlots) {
    const glow = scene.add
      .image(s.x, s.y, 'fxCircleGlow')
      .setDisplaySize(70, 70)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xa855f7)
      .setAlpha(0.85)
      .setDepth(VFX_DEPTH_FIRE);

    scene.tweens.add({
      targets: glow,
      displayWidth: 160,
      displayHeight: 160,
      alpha: 0,
      duration: 260,
      ease: 'Cubic.easeOut',
      onComplete: () => glow.destroy(),
    });

    if (s.container && s.container.active) {
      scene.tweens.add({
        targets: s.container,
        scaleX: 0.1,
        scaleY: 0.1,
        angle: -55,
        alpha: 0,
        duration: 160,
        ease: 'Back.easeIn',
      });
    }
  }

  // Phase 2: Regenerate deck and pop new shapes in with electric rings & sparks
  scene.time.delayedCall(170, () => {
    const newSlots = onSwap();

    newSlots.forEach((s, idx) => {
      const delay = idx * 40;
      if (s.container && s.container.active) {
        const targetAlpha = s.container.alpha;
        s.container.setScale(0.15).setAlpha(0);
        scene.tweens.add({
          targets: s.container,
          scaleX: 1,
          scaleY: 1,
          alpha: targetAlpha,
          delay,
          duration: 240,
          ease: 'Back.easeOut',
        });
      }

      scene.time.delayedCall(delay, () => {
        const ring = scene.add
          .image(s.x, s.y, 'vfxRing')
          .setDisplaySize(46, 46)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setTint(0xd8b4fe)
          .setDepth(VFX_DEPTH_FIRE);
        scene.tweens.add({
          targets: ring,
          displayWidth: 146,
          displayHeight: 146,
          alpha: 0,
          duration: 280,
          ease: 'Cubic.easeOut',
          onComplete: () => ring.destroy(),
        });

        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI * 2 * i) / 6 + Phaser.Math.FloatBetween(-0.2, 0.2);
          const spd = Phaser.Math.FloatBetween(100, 200);
          const sp = scene.add
            .image(s.x, s.y, i % 2 === 0 ? 'fxStarYellow' : 'vfxSparkDot')
            .setDisplaySize(i % 2 === 0 ? 20 : 14, i % 2 === 0 ? 20 : 14)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setTint(i % 3 === 0 ? 0xfde047 : 0xc084fc)
            .setDepth(VFX_DEPTH_FIRE + 1);

          animateBallistic(scene, sp, {
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 50,
            gravity: 460,
            spinDeg: Phaser.Math.Between(-360, 360),
            duration: 300,
            endScale: 0.06,
            endAlpha: 0,
          });
        }
      });
    });

    scene.time.delayedCall(320, onComplete);
  });
}
