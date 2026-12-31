/**
 * Pure scoring & combo/streak logic matching Unity LevelManager + GameSettings:
 * - ScorePerLine = 10
 * - ResetComboAfterMoves = 3
 * - On line clear: comboCounter++, missCounter = 0, points = ScorePerLine * linesCount * comboCounter
 * - On placement with 0 lines cleared: missCounter++, if missCounter >= ResetComboAfterMoves -> comboCounter = 0
 */
export class ScoreTracker {
  public score = 0;
  public combo = 0;
  public missCounter = 0;
  private readonly scorePerLine: number;
  private readonly resetComboAfterMoves: number;

  constructor(scorePerLine = 10, resetComboAfterMoves = 3) {
    this.scorePerLine = scorePerLine;
    this.resetComboAfterMoves = resetComboAfterMoves;
  }

  /** Applies a placement's line-clear count and returns points awarded. */
  public recordPlacement(linesCleared: number): { points: number; combo: number } {
    if (linesCleared > 0) {
      this.combo += 1;
      this.missCounter = 0;
      const points = this.scorePerLine * linesCleared * this.combo;
      this.score += points;
      return { points, combo: this.combo };
    }

    this.missCounter += 1;
    if (this.missCounter >= this.resetComboAfterMoves) {
      this.combo = 0;
      this.missCounter = 0;
    }
    return { points: 0, combo: this.combo };
  }

  public reset(): void {
    this.score = 0;
    this.combo = 0;
    this.missCounter = 0;
  }
}
