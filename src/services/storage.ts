import {
  getRewardsForPlayerLevel,
  getXpRequiredForLevel,
  type LevelUpRewardItem,
  type XpGainResult,
} from '../game/progression';
import type { ClassicSaveState, GameMode, LevelDef, LevelType, PowerUpId, ShapeDef } from '../game/types';

export type LanguageCode = 'en' | 'es' | 'pt';
export type CanonicalMode = 'Classic' | 'GemsOut' | 'TimeAttack' | 'StarHunter';

export interface LeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  isPlayer: boolean;
}

export interface PlayerSaveData {
  version: number;
  playerName: string;
  googleConnected: boolean;
  coins: number;
  playerLevel: number;
  playerXp: number;
  bestScore: number;
  bestScores: Record<CanonicalMode, number>;
  starsTotal: number;
  levelStars: Record<string, number>;
  inventory: Record<PowerUpId, number>;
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
  lastFreeSpinAt: number;
  noAds: boolean;
  customLevels: LevelDef[];
  customShapes: ShapeDef[] | null;
}

const STORAGE_KEY = 'blockz_out_save_v1';

export function normalizeMode(mode: GameMode): CanonicalMode {
  return mode === 'Adventure' ? 'GemsOut' : mode;
}

/**
 * Safe persistence service wrapping localStorage with an in-memory fallback
 * so it works seamlessly in browsers, mobile WebViews (Capacitor), and tests.
 */
export class StorageService {
  private memoryFallback = new Map<string, string>();
  private data: PlayerSaveData;

  constructor(startingCoins = 50) {
    this.data = this.createDefault(startingCoins);
    this.load();
  }

  private createDefault(startingCoins: number): PlayerSaveData {
    return {
      version: 3,
      playerName: 'Jogador',
      googleConnected: false,
      coins: startingCoins,
      playerLevel: 1,
      playerXp: 0,
      bestScore: 0,
      bestScores: {
        Classic: 0,
        GemsOut: 0,
        TimeAttack: 0,
        StarHunter: 0,
      },
      starsTotal: 0,
      levelStars: {},
      inventory: {
        rotate: 20,
        swap: 20,
        bomb: 20,
        hammer: 20,
      },
      unlockedLevel: 1,
      completedLevelTypes: {},
      classicSave: null,
      tutorialDone: false,
      soundEnabled: true,
      musicEnabled: true,
      vibrationEnabled: true,
      language: 'pt',
      dailyBonus: { lastClaimDate: null, streakIndex: 0 },
      lastFreeSpinDate: null,
      lastFreeSpinAt: 0,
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
      this.data = {
        ...this.data,
        ...parsed,
        bestScores: { ...this.data.bestScores, ...(parsed.bestScores ?? {}) },
        levelStars: { ...this.data.levelStars, ...(parsed.levelStars ?? {}) },
        inventory: { ...this.data.inventory, ...(parsed.inventory ?? {}) },
        dailyBonus: { ...this.data.dailyBonus, ...(parsed.dailyBonus ?? {}) },
      };
      // One-time migration to v3: boost existing player inventory to at least 20 of each item
      if ((parsed.version ?? 1) < 3) {
        this.data.inventory.rotate = Math.max(20, this.data.inventory.rotate ?? 0);
        this.data.inventory.swap = Math.max(20, this.data.inventory.swap ?? 0);
        this.data.inventory.bomb = Math.max(20, this.data.inventory.bomb ?? 0);
        this.data.inventory.hammer = Math.max(20, this.data.inventory.hammer ?? 0);
        this.data.version = 3;
        this.save();
      }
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

  public getBestScore(mode: GameMode = 'Classic'): number {
    const key = normalizeMode(mode);
    return Math.max(key === 'Classic' ? this.data.bestScore : 0, this.data.bestScores[key] ?? 0);
  }

  public updateBestScore(score: number, mode: GameMode = 'Classic'): boolean {
    const key = normalizeMode(mode);
    let updated = false;
    if (score > (this.data.bestScores[key] ?? 0)) {
      this.data.bestScores[key] = score;
      updated = true;
    }
    if (key === 'Classic' && score > this.data.bestScore) {
      this.data.bestScore = score;
      updated = true;
    }
    if (updated) this.save();
    return updated;
  }

  public addStars(count: number): void {
    if (count <= 0) return;
    this.data.starsTotal += count;
    this.save();
  }

  public getLevelStars(levelNum: number): number {
    return this.data.levelStars[String(levelNum)] ?? 0;
  }

  /** Saves best star rating (1..3) for a Gems Out level and adds any newly earned stars to starsTotal. */
  public recordLevelStars(levelNum: number, stars: number): number {
    const clamped = Math.max(0, Math.min(3, Math.floor(stars)));
    const prev = this.getLevelStars(levelNum);
    if (clamped > prev) {
      this.data.levelStars[String(levelNum)] = clamped;
      this.data.starsTotal += clamped - prev;
      this.save();
    }
    return this.data.levelStars[String(levelNum)] ?? prev;
  }

  public getPlayerLevel(): number {
    return Math.max(1, this.data.playerLevel || 1);
  }

  public getPlayerXp(): number {
    return Math.max(0, this.data.playerXp || 0);
  }

  public getXpNeeded(): number {
    return getXpRequiredForLevel(this.getPlayerLevel());
  }

  /**
   * Awards player XP, handles multi-level rollovers, automatically grants
   * level-up rewards (coins + power-ups), and returns full transition details for UI animations.
   */
  public addXp(amount: number): XpGainResult {
    const oldLevel = this.getPlayerLevel();
    const oldXp = this.getPlayerXp();
    const oldXpNeeded = getXpRequiredForLevel(oldLevel);

    let level = oldLevel;
    let xp = oldXp + Math.max(0, Math.floor(amount));
    const levelsGained: number[] = [];
    const mergedRewards: LevelUpRewardItem[] = [];

    while (xp >= getXpRequiredForLevel(level)) {
      xp -= getXpRequiredForLevel(level);
      level += 1;
      levelsGained.push(level);
      const rewards = getRewardsForPlayerLevel(level);
      for (const r of rewards) {
        if (r.type === 'coins') {
          this.data.coins += r.amount;
        } else if (r.type === 'powerup' && r.powerUpId) {
          this.data.inventory[r.powerUpId] = (this.data.inventory[r.powerUpId] ?? 0) + r.amount;
        }
        const existing = mergedRewards.find(
          m => m.type === r.type && m.powerUpId === r.powerUpId,
        );
        if (existing) {
          existing.amount += r.amount;
        } else {
          mergedRewards.push({ ...r });
        }
      }
    }

    this.data.playerLevel = level;
    this.data.playerXp = xp;
    this.save();

    return {
      oldLevel,
      oldXp,
      oldXpNeeded,
      newLevel: level,
      newXp: xp,
      newXpNeeded: getXpRequiredForLevel(level),
      leveledUp: levelsGained.length > 0,
      levelsGained,
      levelUpRewards: mergedRewards,
    };
  }

  public getPowerUpCount(id: PowerUpId): number {
    return this.data.inventory[id] ?? 0;
  }

  public addPowerUp(id: PowerUpId, amount = 1): number {
    this.data.inventory[id] = Math.max(0, (this.data.inventory[id] ?? 0) + amount);
    this.save();
    return this.data.inventory[id];
  }

  public consumePowerUp(id: PowerUpId): boolean {
    const cur = this.data.inventory[id] ?? 0;
    if (cur <= 0) return false;
    this.data.inventory[id] = cur - 1;
    this.save();
    return true;
  }

  public setGoogleConnected(connected: boolean, playerName?: string): void {
    this.data.googleConnected = connected;
    if (playerName) this.data.playerName = playerName;
    else if (connected && this.data.playerName === 'Jogador') this.data.playerName = 'Google Player';
    this.save();
  }

  public getLeaderboard(mode: GameMode): LeaderboardEntry[] {
    const key = normalizeMode(mode);
    const seedEntries: Record<CanonicalMode, Array<{ name: string; score: number }>> = {
      Classic: [
        { name: 'AnaPaula', score: 2450 },
        { name: 'LucasBR', score: 1980 },
        { name: 'MestreBloco', score: 1640 },
        { name: 'SkyWalker', score: 1320 },
        { name: 'JuhGamer', score: 980 },
        { name: 'Pedro_99', score: 750 },
        { name: 'KiraPlay', score: 540 },
        { name: 'NandoX', score: 420 },
        { name: 'LiaPuzzle', score: 280 },
      ],
      GemsOut: [
        { name: 'GemMaster', score: 1850 },
        { name: 'CrystalPro', score: 1520 },
        { name: 'RubyStar', score: 1290 },
        { name: 'Davi_BR', score: 1050 },
        { name: 'SofiaGame', score: 890 },
        { name: 'RafaTop', score: 670 },
        { name: 'BiaZ', score: 490 },
        { name: 'LeoBlock', score: 340 },
        { name: 'Caio99', score: 190 },
      ],
      TimeAttack: [
        { name: 'FlashCube', score: 1620 },
        { name: 'TurboMax', score: 1410 },
        { name: 'SpeedyBR', score: 1180 },
        { name: 'ViniFast', score: 940 },
        { name: 'GabiRush', score: 780 },
        { name: 'Theo_X', score: 610 },
        { name: 'NinaPlay', score: 430 },
        { name: 'IgorZ', score: 290 },
        { name: 'Duda10', score: 160 },
      ],
      StarHunter: [
        { name: 'StarLord', score: 2100 },
        { name: 'NovaBR', score: 1740 },
        { name: 'CosmoKid', score: 1450 },
        { name: 'LunaPlay', score: 1120 },
        { name: 'ArthurZ', score: 860 },
        { name: 'MelStar', score: 640 },
        { name: 'Gui_07', score: 470 },
        { name: 'TaisBR', score: 310 },
        { name: 'EnzoPro', score: 150 },
      ],
    };

    const playerScore = this.getBestScore(key);
    const merged = [
      ...seedEntries[key].map(e => ({ ...e, isPlayer: false })),
      { name: this.data.playerName || 'Você', score: playerScore, isPlayer: true },
    ]
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);

    return merged.map((e, idx) => ({
      rank: idx + 1,
      name: e.name,
      score: e.score,
      isPlayer: e.isPlayer,
    }));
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

  public canFreeSpin(todayIso: string, cooldownMs = 14400000, now = Date.now()): boolean {
    if (this.data.lastFreeSpinAt > 0) {
      return now - this.data.lastFreeSpinAt >= cooldownMs;
    }
    return this.data.lastFreeSpinDate !== todayIso;
  }

  public getFreeSpinRemainingMs(cooldownMs = 14400000, now = Date.now()): number {
    if (this.data.lastFreeSpinAt <= 0) return 0;
    return Math.max(0, cooldownMs - (now - this.data.lastFreeSpinAt));
  }

  public markFreeSpinUsed(todayIso: string, now = Date.now()): void {
    this.data.lastFreeSpinDate = todayIso;
    this.data.lastFreeSpinAt = now;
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

  public resetAll(startingCoins = 50): void {
    this.data = this.createDefault(startingCoins);
    this.save();
  }
}
