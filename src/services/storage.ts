import type { ClassicSaveState, LevelDef, LevelType, ShapeDef } from '../game/types';

export type LanguageCode = 'en' | 'es' | 'pt';

export interface PlayerSaveData {
  version: number;
  coins: number;
  bestScore: number;
  unlockedLevel: number;
  completedLevelTypes: Record<string, LevelType>;
  classicSave: ClassicSaveState | null;
  tutorialDone: boolean;
  soundEnabled: boolean;
  musicEnabled: boolean;
  vibrationEnabled: boolean;
  language: LanguageCode;
  dailyBonus: {
    lastClaimDate: string | null;
    streakIndex: number;
  };
  lastFreeSpinDate: string | null;
  noAds: boolean;
  customLevels: LevelDef[];
  customShapes: ShapeDef[] | null;
}

const STORAGE_KEY = 'blockz_out_save_v1';

/**
 * Safe persistence service wrapping localStorage with an in-memory fallback
 * so it works seamlessly in browsers, mobile WebViews (Capacitor), and tests.
 */
export class StorageService {
  private memoryFallback = new Map<string, string>();
  private data: PlayerSaveData;

  constructor(startingCoins = 10) {
    this.data = this.createDefault(startingCoins);
    this.load();
  }

  private createDefault(startingCoins: number): PlayerSaveData {
    return {
      version: 1,
      coins: startingCoins,
      bestScore: 0,
      unlockedLevel: 1,
      completedLevelTypes: {},
      classicSave: null,
      tutorialDone: false,
      soundEnabled: true,
      musicEnabled: true,
      vibrationEnabled: true,
      language: 'en',
      dailyBonus: { lastClaimDate: null, streakIndex: 0 },
      lastFreeSpinDate: null,
      noAds: false,
      customLevels: [],
      customShapes: null,
    };
  }

  private readRaw(): string | null {
    try {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem(STORAGE_KEY);
      }
    } catch {
      // ignore storage access errors
    }
    return this.memoryFallback.get(STORAGE_KEY) ?? null;
  }

  private writeRaw(val: string): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, val);
        return;
      }
    } catch {
      // ignore storage access errors
    }
    this.memoryFallback.set(STORAGE_KEY, val);
  }

  public load(): void {
    const raw = this.readRaw();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
      this.data = { ...this.data, ...parsed };
    } catch {
      // keep defaults if corrupted
    }
  }

  public save(): void {
    this.writeRaw(JSON.stringify(this.data));
  }

  public get snapshot(): Readonly<PlayerSaveData> {
    return this.data;
  }

  public getCoins(): number {
    return this.data.coins;
  }

  public addCoins(amount: number): number {
    this.data.coins = Math.max(0, this.data.coins + amount);
    this.save();
    return this.data.coins;
  }

  public consumeCoins(amount: number): boolean {
    if (this.data.coins < amount) return false;
    this.data.coins -= amount;
    this.save();
    return true;
  }

  public getBestScore(): number {
    return this.data.bestScore;
  }

  public updateBestScore(score: number): boolean {
    if (score > this.data.bestScore) {
      this.data.bestScore = score;
      this.save();
      return true;
    }
    return false;
  }

  public getUnlockedLevel(): number {
    return this.data.unlockedLevel;
  }

  public unlockLevel(levelNum: number, completedType?: LevelType, completedLevelNum?: number): void {
    if (levelNum > this.data.unlockedLevel) {
      this.data.unlockedLevel = levelNum;
    }
    if (completedType && completedLevelNum !== undefined) {
      this.data.completedLevelTypes[String(completedLevelNum)] = completedType;
    }
    this.save();
  }

  public getCompletedLevelType(levelNum: number): LevelType | undefined {
    return this.data.completedLevelTypes[String(levelNum)];
  }

  public setClassicSave(state: ClassicSaveState | null): void {
    this.data.classicSave = state;
    this.save();
  }

  public setTutorialDone(done: boolean): void {
    this.data.tutorialDone = done;
    this.save();
  }

  public setAudioSettings(sound: boolean, music: boolean, vibration: boolean): void {
    this.data.soundEnabled = sound;
    this.data.musicEnabled = music;
    this.data.vibrationEnabled = vibration;
    this.save();
  }

  public setLanguage(lang: LanguageCode): void {
    this.data.language = lang;
    this.save();
  }

  public canClaimDailyBonus(todayIso: string): boolean {
    return this.data.dailyBonus.lastClaimDate !== todayIso;
  }

  public claimDailyBonus(todayIso: string, rewardCoins: number, totalDays: number): number {
    this.data.dailyBonus.lastClaimDate = todayIso;
    this.data.dailyBonus.streakIndex = (this.data.dailyBonus.streakIndex + 1) % totalDays;
    this.data.coins += rewardCoins;
    this.save();
    return this.data.coins;
  }

  public canFreeSpin(todayIso: string): boolean {
    return this.data.lastFreeSpinDate !== todayIso;
  }

  public markFreeSpinUsed(todayIso: string): void {
    this.data.lastFreeSpinDate = todayIso;
    this.save();
  }

  public setNoAds(val: boolean): void {
    this.data.noAds = val;
    this.save();
  }

  public getCustomLevels(): LevelDef[] {
    return this.data.customLevels;
  }

  public saveCustomLevels(levels: LevelDef[]): void {
    this.data.customLevels = levels;
    this.save();
  }

  public getCustomShapes(): ShapeDef[] | null {
    return this.data.customShapes;
  }

  public saveCustomShapes(shapes: ShapeDef[]): void {
    this.data.customShapes = shapes;
    this.save();
  }

  public resetAll(startingCoins = 10): void {
    this.data = this.createDefault(startingCoins);
    this.save();
  }
}
