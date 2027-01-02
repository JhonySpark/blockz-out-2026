import * as Phaser from 'phaser';
import './styles.css';
import { AppContext, type LaunchGameParams } from './appContext';
import { install, manual } from './hook';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { MainMenuScene } from './scenes/MainMenuScene';
import { MapScene } from './scenes/MapScene';
import { computeResponsiveHeight, initPwaAndMobileViewport } from './services/pwa';
import { DevLayoutEditor } from './ui/DevLayoutEditor';

const overlayRoot = document.getElementById('ui-overlay');
const ctx = new AppContext(overlayRoot);

function hasWebGL(): boolean {
  const c = document.createElement('canvas');
  return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
}

const game = new Phaser.Game({
  type: hasWebGL() ? Phaser.WEBGL : Phaser.CANVAS,
  parent: 'game-shell',
  canvas: document.querySelector<HTMLCanvasElement>('#game')!,
  width: 720,
  height: computeResponsiveHeight(),
  backgroundColor: '#041029',
  antialias: true,
  roundPixels: true,
  pixelArt: false,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.NO_CENTER,
  },
  scene: [
    new BootScene(ctx),
    new MainMenuScene(ctx),
    new MapScene(ctx),
    new GameScene(ctx),
  ],
  banner: false,
});

initPwaAndMobileViewport(game);

ctx.onOpenEditor = () => ctx.editor.open();
ctx.onSetCanvasInputEnabled = (enabled: boolean) => {
  game.input.enabled = enabled;
};
if (import.meta.env.DEV && overlayRoot) {
  new DevLayoutEditor(overlayRoot, game);
}
ctx.onSceneNavigate = (sceneKey: string, launchParams?: LaunchGameParams) => {
  if (launchParams) ctx.launchParams = launchParams;
  game.scene.scenes.forEach(s => {
    if (s.scene.isActive() && s.scene.key !== sceneKey) {
      s.scene.stop();
    }
  });
  game.scene.start(sceneKey);
};

// Expose deterministic test hook for Playwright (?manual=1, window.game)
let phaserTime = 0;
if (manual) {
  game.events.once('ready', () => {
    game.loop.sleep();
  });
}

install({
  get scene() {
    const active = game.scene.getScenes(true)[0];
    return active ? active.scene.key : 'Boot';
  },
  get state() {
    return {
      coins: ctx.storage.getCoins(),
      bestScore: ctx.storage.getBestScore(),
      unlockedLevel: ctx.storage.getUnlockedLevel(),
    };
  },
  press() {
    // no-op for pointer-driven puzzle
  },
  hold() {
    // no-op for pointer-driven puzzle
  },
  step(n = 1) {
    for (let i = 0; i < n; i++) {
      phaserTime += 1000 / 60;
      game.step(phaserTime, 1000 / 60);
    }
  },
});
