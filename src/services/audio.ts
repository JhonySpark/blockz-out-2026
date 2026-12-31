import * as Phaser from 'phaser';
import type { StorageService } from './storage';

export type SfxKey =
  | 'click'
  | 'placeShape'
  | 'blockDestruction'
  | 'combo1'
  | 'combo2'
  | 'combo3'
  | 'combo4'
  | 'combo5'
  | 'combo6'
  | 'coins'
  | 'chargingCoins'
  | 'accrual'
  | 'spinBonus'
  | 'warningTime'
  | 'bannerIn'
  | 'bannerOut';

/**
 * Audio & Haptic service wrapping Phaser's SoundManager and Navigator.vibrate.
 */
export class AudioService {
  private soundManager: Phaser.Sound.BaseSoundManager | null = null;
  private bgm: Phaser.Sound.BaseSound | null = null;
  private readonly storage: StorageService;

  constructor(storage: StorageService) {
    this.storage = storage;
  }

  public bindSoundManager(manager: Phaser.Sound.BaseSoundManager): void {
    this.soundManager = manager;
  }

  public playSfx(key: SfxKey, volume = 0.7): void {
    if (!this.storage.snapshot.soundEnabled || !this.soundManager) return;
    try {
      if (this.soundManager.game.cache.audio.exists(key)) {
        this.soundManager.play(key, { volume });
      }
    } catch {
      // ignore audio unlock race
    }
  }

  public playCombo(comboCount: number): void {
    const clamped = Math.max(1, Math.min(6, comboCount));
    this.playSfx(`combo${clamped}` as SfxKey, 0.8);
  }

  public startMusic(): void {
    if (!this.storage.snapshot.musicEnabled || !this.soundManager) return;
    try {
      if (!this.soundManager.game.cache.audio.exists('bgm')) return;
      if (!this.bgm) {
        this.bgm = this.soundManager.add('bgm', { loop: true, volume: 0.35 });
      }
      if (!this.bgm.isPlaying) {
        this.bgm.play();
      }
    } catch {
      // ignore
    }
  }

  public stopMusic(): void {
    if (this.bgm && this.bgm.isPlaying) {
      this.bgm.stop();
    }
  }

  public syncMusic(): void {
    if (this.storage.snapshot.musicEnabled) {
      this.startMusic();
    } else {
      this.stopMusic();
    }
  }

  public vibrate(ms = 18): void {
    if (!this.storage.snapshot.vibrationEnabled) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(ms);
      }
    } catch {
      // ignore
    }
  }
}
