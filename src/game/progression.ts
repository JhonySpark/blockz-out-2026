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

/** XP required to advance from `level` to `level + 1` (balanced mid-core pacing). */
export function getXpRequiredForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return 120 + (safeLevel - 1) * 90;
}

/**
 * Computes the 1–3 star rating for a completed Gems Out level.
 * Tighter par moves & combo requirements so 3 stars feel truly earned.
 */
export function calculateGemsOutStars(params: {
  moveCount: number;
  maxCombo: number;
  revived: boolean;
  totalTargetAmount: number;
  isScoreLevel: boolean;
}): { stars: 1 | 2 | 3; parMoves: number } {
  const parMoves = params.isScoreLevel
    ? Math.max(8, Math.ceil(params.totalTargetAmount / 18) + 3)
    : Math.max(7, Math.ceil(params.totalTargetAmount * 1.45) + 4);

  if (
    !params.revived &&
    (params.moveCount <= parMoves || (params.maxCombo >= 4 && params.moveCount <= Math.ceil(parMoves * 1.2)))
  ) {
    return { stars: 3, parMoves };
  }
  if (params.moveCount <= Math.ceil(parMoves * 1.4) || params.maxCombo >= 3) {
    return { stars: 2, parMoves };
  }
  return { stars: 1, parMoves };
}

/**
 * Computes BZ Coins and Player XP earned at the end of any match.
 * Coin faucets are intentionally tight so BZ Coins and power-ups retain real value.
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
    const coins = 8 + stars * 4 + Math.min(10, Math.floor(params.score / 40));
    const xp = 35 + stars * 20 + Math.min(30, Math.floor(params.score / 15));
    return { stars, coins, xp, parMoves };
  }

  if (params.score <= 0 && params.moveCount <= 0) {
    return { stars: 0, coins: 0, xp: 0, parMoves: 0 };
  }

  const coins = Math.max(3, Math.min(20, Math.floor(params.score / 45) + (params.won ? 5 : 0)));
  const xp = Math.max(12, Math.min(95, Math.floor(params.score / 8) + params.moveCount * 2));
  return { stars: 0, coins, xp, parMoves: 0 };
}

/**
 * Rewards granted when the player reaches `newLevel`.
 * Power-ups are scarce and valuable: regular levels grant coins + 1 tactical item,
 * and every 5 levels grants a rare destructive item (Hammer at 5/15/..., Bomb at 10/20/...).
 */
export function getRewardsForPlayerLevel(newLevel: number): LevelUpRewardItem[] {
  const isTenMilestone = newLevel % 10 === 0;
  const isFiveMilestone = newLevel % 5 === 0;

  if (isTenMilestone) {
    return [
      { type: 'coins', amount: Math.min(250, 100 + newLevel * 10), label: 'BZ Coins' },
      { type: 'powerup', powerUpId: 'bomb', amount: 1, label: 'Giga-Bomba' },
    ];
  }

  if (isFiveMilestone) {
    return [
      { type: 'coins', amount: Math.min(180, 65 + newLevel * 10), label: 'BZ Coins' },
      { type: 'powerup', powerUpId: 'hammer', amount: 1, label: 'Martelinho' },
    ];
  }

  const coins = Math.min(120, 25 + newLevel * 10);
  if (newLevel % 2 === 0) {
    return [
      { type: 'coins', amount: coins, label: 'BZ Coins' },
      { type: 'powerup', powerUpId: 'swap', amount: 1, label: 'Troca-Peça' },
    ];
  }

  return [
    { type: 'coins', amount: coins, label: 'BZ Coins' },
    { type: 'powerup', powerUpId: 'rotate', amount: 1, label: 'Gira-Peça' },
  ];
}
