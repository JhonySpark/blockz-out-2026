import type { GameMode, PowerUpId } from './types';

export interface LevelUpRewardItem {
  type: 'coins' | 'powerup';
  powerUpId?: PowerUpId;
  amount: number;
  label: string;
}

export interface MatchRewardSummary {
  stars: number; // 1..3 for GemsOut victory, 0 otherwise
  coins: number;
  xp: number;
  parMoves: number;
}

export interface XpGainResult {
  oldLevel: number;
  oldXp: number;
  oldXpNeeded: number;
  newLevel: number;
  newXp: number;
  newXpNeeded: number;
  leveledUp: boolean;
  levelsGained: number[];
  levelUpRewards: LevelUpRewardItem[];
}

/** XP required to advance from `level` to `level + 1`. */
export function getXpRequiredForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return 100 + (safeLevel - 1) * 75;
}

/**
 * Computes the 1–3 star rating for a completed Gems Out level based on
 * move efficiency, max combo achieved, and whether the player had to revive.
 */
export function calculateGemsOutStars(params: {
  moveCount: number;
  maxCombo: number;
  revived: boolean;
  totalTargetAmount: number;
  isScoreLevel: boolean;
}): { stars: 1 | 2 | 3; parMoves: number } {
  const parMoves = params.isScoreLevel
    ? Math.max(10, Math.ceil(params.totalTargetAmount / 14) + 5)
    : Math.max(8, params.totalTargetAmount * 2 + 5);

  if (!params.revived && (params.moveCount <= parMoves || params.maxCombo >= 3)) {
    return { stars: 3, parMoves };
  }
  if (params.moveCount <= Math.ceil(parMoves * 1.55) || params.maxCombo >= 2) {
    return { stars: 2, parMoves };
  }
  return { stars: 1, parMoves };
}

/**
 * Computes BZ Coins and Player XP earned at the end of any match.
 */
export function calculateMatchRewards(params: {
  mode: GameMode;
  won: boolean;
  score: number;
  moveCount: number;
  maxCombo: number;
  revived: boolean;
  totalTargetAmount: number;
  isScoreLevel: boolean;
}): MatchRewardSummary {
  const isGems = params.mode === 'GemsOut' || params.mode === 'Adventure';

  if (isGems && params.won) {
    const { stars, parMoves } = calculateGemsOutStars({
      moveCount: params.moveCount,
      maxCombo: params.maxCombo,
      revived: params.revived,
      totalTargetAmount: params.totalTargetAmount,
      isScoreLevel: params.isScoreLevel,
    });
    const coins = 15 + stars * 10 + Math.min(25, Math.floor(params.score / 20));
    const xp = 45 + stars * 25 + Math.min(40, Math.floor(params.score / 10));
    return { stars, coins, xp, parMoves };
  }

  // Non-GemsOut or defeat consolation rewards based on actual effort
  if (params.score <= 0 && params.moveCount <= 0) {
    return { stars: 0, coins: 0, xp: 0, parMoves: 0 };
  }

  const coins = Math.max(5, Math.min(50, Math.floor(params.score / 18) + (params.won ? 10 : 0)));
  const xp = Math.max(15, Math.min(120, Math.floor(params.score / 6) + params.moveCount * 2));
  return { stars: 0, coins, xp, parMoves: 0 };
}

/**
 * Rewards granted when the player reaches `newLevel`.
 * Milestones (every 5 levels) award a generous bonus pack + double coins.
 */
export function getRewardsForPlayerLevel(newLevel: number): LevelUpRewardItem[] {
  const isMilestone = newLevel % 5 === 0;
  const coins = (50 + newLevel * 25) * (isMilestone ? 2 : 1);

  if (isMilestone) {
    return [
      { type: 'coins', amount: coins, label: 'BZ Coins' },
      { type: 'powerup', powerUpId: 'bomb', amount: 2, label: 'Giga-Bomba' },
      { type: 'powerup', powerUpId: 'hammer', amount: 2, label: 'Martelinho' },
    ];
  }

  if (newLevel % 2 === 0) {
    return [
      { type: 'coins', amount: coins, label: 'BZ Coins' },
      { type: 'powerup', powerUpId: 'swap', amount: 2, label: 'Troca-Peça' },
      { type: 'powerup', powerUpId: 'bomb', amount: 1, label: 'Giga-Bomba' },
    ];
  }

  return [
    { type: 'coins', amount: coins, label: 'BZ Coins' },
    { type: 'powerup', powerUpId: 'rotate', amount: 2, label: 'Gira-Peça' },
    { type: 'powerup', powerUpId: 'hammer', amount: 1, label: 'Martelinho' },
  ];
}
