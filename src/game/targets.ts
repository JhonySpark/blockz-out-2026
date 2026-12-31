import type { LevelDef, TargetProgress } from './types';

/** Tracks Adventure mode level objectives (ScoreTarget & BonusItemTarget). */
export class TargetTracker {
  public readonly targets: TargetProgress[];

  constructor(level: LevelDef) {
    this.targets = level.targets.map(t => ({
      type: t.type,
      bonusItemId: t.bonusItemId,
      remaining: t.amount,
      total: t.amount,
    }));
  }

  public recordScore(points: number): void {
    if (points <= 0) return;
    for (const t of this.targets) {
      if (t.type === 'score' && t.remaining > 0) {
        t.remaining = Math.max(0, t.remaining - points);
      }
    }
  }

  public recordBonusCollected(bonusItemId: number, count = 1): void {
    for (const t of this.targets) {
      if (t.type === 'bonus' && t.bonusItemId === bonusItemId && t.remaining > 0) {
        t.remaining = Math.max(0, t.remaining - count);
      }
    }
  }

  public isComplete(): boolean {
    if (this.targets.length === 0) return false;
    return this.targets.every(t => t.remaining <= 0);
  }
}
