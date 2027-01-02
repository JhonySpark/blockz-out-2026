import { Board } from './board';
import { rngInt, type RngFn } from './rng';
import { ScoreTracker } from './scoring';
import { rotateShapeCW, ShapeSpawner, type SpawnerContext } from './spawner';
import { TargetTracker } from './targets';
import type {
  CellState,
  ClassicSaveState,
  DeckShape,
  GameConfig,
  GameMode,
  GamePhase,
  LevelDef,
  PlacementResult,
  ShapeDef,
} from './types';

export interface SessionOptions {
  mode: GameMode;
  level: LevelDef;
  levelNumber: number;
  shapes: ShapeDef[];
  colorItemIds: number[];
  config: GameConfig;
  rng: RngFn;
  singleColorMode?: boolean;
  isTutorial?: boolean;
  classicRestore?: ClassicSaveState | null;
}

/**
 * Pure TypeScript GameSession orchestrating board, 3-slot deck, Hold slot,
 * power-ups (Rotate, Swap, Giga-Bomb, Hammer), scoring, targets, TimeAttack timer,
 * StarHunter progress, win/lose detection, and revive flow.
 */
export class GameSession {
  public readonly mode: GameMode;
  public readonly level: LevelDef;
  public readonly levelNumber: number;
  public readonly board: Board;
  public readonly scoreTracker: ScoreTracker;
  public readonly targetTracker: TargetTracker;
  public readonly spawner: ShapeSpawner;
  public readonly config: GameConfig;
  public readonly singleColorMode: boolean;
  public readonly oneColorId: number;
  public readonly colorItemIds: number[];

  public phase: GamePhase;
  public deck: [DeckShape | null, DeckShape | null, DeckShape | null] = [null, null, null];
  public holdShape: DeckShape | null = null;
  public moveCount = 0;
  public maxCombo = 0;
  public revived = false;
  public timeRemaining: number;

  constructor(opts: SessionOptions) {
    this.mode = opts.mode;
    this.level = opts.level;
    this.levelNumber = opts.levelNumber;
    this.config = opts.config;
    this.colorItemIds = opts.colorItemIds;
    this.singleColorMode = opts.singleColorMode ?? false;
    this.oneColorId = opts.colorItemIds[rngInt(opts.rng, 0, opts.colorItemIds.length)] ?? 1;
    this.timeRemaining = opts.config.timeAttackSeconds ?? 120;

    this.scoreTracker = new ScoreTracker(opts.config.scorePerLine, opts.config.resetComboAfterMoves);
    this.targetTracker = new TargetTracker(opts.level);
    this.spawner = new ShapeSpawner(opts.shapes, opts.rng);

    const bonusTargetIds = this.targetTracker.targets
      .filter(t => t.type === 'bonus' && t.bonusItemId !== null)
      .map(t => t.bonusItemId as number);

    if (opts.mode === 'Classic' && opts.classicRestore) {
      this.board = new Board(opts.classicRestore.rows, opts.classicRestore.columns);
      let idx = 0;
      for (let r = 0; r < this.board.rows; r++) {
        for (let c = 0; c < this.board.columns; c++) {
          const saved = opts.classicRestore.cells[idx++];
          if (saved) {
            this.board.cells[r][c].itemId = saved.itemId;
            this.board.cells[r][c].bonusItemId = saved.bonusItemId;
          }
        }
      }
      this.scoreTracker.score = opts.classicRestore.score;
      this.scoreTracker.combo = opts.classicRestore.combo;
      this.scoreTracker.missCounter = opts.classicRestore.missCounter;
    } else {
      this.board = Board.fromLevel(opts.level, bonusTargetIds);
    }

    this.phase = opts.isTutorial ? 'Tutorial' : 'PrepareGame';
    this.refillDeck();
  }

  public get isGemsOutMode(): boolean {
    return this.mode === 'GemsOut' || this.mode === 'Adventure';
  }

  private getSpawnerContext(): SpawnerContext {
    return {
      mode: this.isGemsOutMode ? 'Adventure' : 'Classic',
      levelType: this.level.levelType,
      levelNumber: this.levelNumber,
      classicScore: this.scoreTracker.score,
      singleColorMode: this.singleColorMode,
      oneColorId: this.oneColorId,
      colorItemIds: this.colorItemIds,
      targets: this.targetTracker.targets,
      board: this.board,
    };
  }

  public startPlaying(): void {
    if (this.phase === 'PrepareGame' || this.phase === 'Tutorial' || this.phase === 'Paused') {
      this.phase = 'Playing';
    }
  }

  public pause(): void {
    if (this.phase === 'Playing') this.phase = 'Paused';
  }

  public resume(): void {
    if (this.phase === 'Paused') this.phase = 'Playing';
  }

  public refillDeck(): void {
    this.deck = this.spawner.refillDeck(this.getSpawnerContext());
  }

  /** Checks whether a given deck slot can currently fit anywhere on the board. */
  public canDeckSlotFit(slotIndex: number): boolean {
    const shape = this.deck[slotIndex];
    if (!shape) return false;
    return this.board.canPlaceShapeAnywhere(shape);
  }

  /** Checks whether the held shape can currently fit anywhere on the board. */
  public canHoldFit(): boolean {
    if (!this.holdShape) return false;
    return this.board.canPlaceShapeAnywhere(this.holdShape);
  }

  /**
   * Moves `deck[slotIndex]` into `holdShape`. If `holdShape` already exists, swaps them.
   * Refills deck if all 3 deck slots become empty.
   */
  public holdFromDeck(slotIndex: number): boolean {
    if (this.phase !== 'Playing') return false;
    const shape = this.deck[slotIndex];
    if (!shape) return false;

    const prevHold = this.holdShape;
    this.holdShape = shape;
    this.deck[slotIndex] = prevHold;

    if (this.deck.every(s => s === null)) {
      this.refillDeck();
    }
    if (!this.hasAnyValidMove()) {
      this.phase = 'PreFailed';
    }
    return true;
  }

  /** Places the held shape at (originRow, originCol). */
  public placeFromHold(originRow: number, originCol: number): PlacementResult {
    if (!this.holdShape) return this.emptyResult();
    const res = this.placeShapeInternal(this.holdShape, originRow, originCol, () => {
      this.holdShape = null;
    });
    return res;
  }

  /** Attempts to place the shape from `slotIndex` at (originRow, originCol). */
  public placeFromDeck(slotIndex: number, originRow: number, originCol: number): PlacementResult {
    const shape = this.deck[slotIndex];
    if (!shape) return this.emptyResult();
    return this.placeShapeInternal(shape, originRow, originCol, () => {
      this.deck[slotIndex] = null;
    });
  }

  private emptyResult(): PlacementResult {
    return {
      placed: false,
      placedCells: [],
      clearedRows: [],
      clearedCols: [],
      clearedCells: [],
      linesCleared: 0,
      pointsAwarded: 0,
      combo: this.scoreTracker.combo,
      collectedBonuses: [],
    };
  }

  private placeShapeInternal(
    shape: DeckShape,
    originRow: number,
    originCol: number,
    consumeSource: () => void,
  ): PlacementResult {
    if (this.phase !== 'Playing' && this.phase !== 'Tutorial') return this.emptyResult();
    if (!this.board.canPlaceShapeAt(shape, originRow, originCol)) return this.emptyResult();

    const placedCells = this.board.placeShapeAt(shape, originRow, originCol);
    consumeSource();
    this.moveCount += 1;

    const { rows, cols } = this.board.getFilledLines();
    const linesCleared = rows.length + cols.length;
    const clearedCells = linesCleared > 0 ? this.board.clearLines(rows, cols) : [];

    const { points, combo } = this.scoreTracker.recordPlacement(linesCleared);
    if (combo > this.maxCombo) this.maxCombo = combo;
    const collectedBonuses = this.processClearedCells(clearedCells, points);

    if (this.mode === 'TimeAttack' && linesCleared > 0) {
      const maxTime = this.config.timeAttackSeconds ?? 90;
      const bonus = linesCleared * (this.config.timeAttackBonusPerLine ?? 3);
      this.timeRemaining = Math.min(maxTime, this.timeRemaining + bonus);
    }

    if (this.deck.every(s => s === null)) {
      this.refillDeck();
    }

    this.evaluateEndConditions();

    return {
      placed: true,
      placedCells,
      clearedRows: rows,
      clearedCols: cols,
      clearedCells,
      linesCleared,
      pointsAwarded: points,
      combo,
      collectedBonuses,
    };
  }

  private processClearedCells(
    clearedCells: CellState[],
    points: number,
  ): Array<{ bonusItemId: number; pos: { row: number; col: number } }> {
    const collectedBonuses: Array<{ bonusItemId: number; pos: { row: number; col: number } }> = [];
    if (this.isGemsOutMode) {
      if (points > 0) this.targetTracker.recordScore(points);
      for (const cell of clearedCells) {
        if (cell.bonusItemId !== null) {
          this.targetTracker.recordBonusCollected(cell.bonusItemId, 1);
          collectedBonuses.push({
            bonusItemId: cell.bonusItemId,
            pos: { row: cell.row, col: cell.col },
          });
        }
      }
    }
    return collectedBonuses;
  }

  private evaluateEndConditions(): void {
    if (this.isGemsOutMode && this.targetTracker.isComplete()) {
      this.phase = 'WinWaiting';
    } else if (!this.hasAnyValidMove()) {
      this.phase = 'PreFailed';
    }
  }

  /** Power-up: Rotate all active deck shapes 90° clockwise. */
  public useRotatePower(): boolean {
    if (this.phase !== 'Playing') return false;
    let changed = false;
    for (let i = 0; i < 3; i++) {
      const s = this.deck[i];
      if (s) {
        this.deck[i] = rotateShapeCW(s);
        changed = true;
      }
    }
    if (this.holdShape) {
      this.holdShape = rotateShapeCW(this.holdShape);
      changed = true;
    }
    return changed;
  }

  /** Power-up: Replace all non-empty deck slots with fresh shapes (at least 1 fits). */
  public useSwapPower(): boolean {
    if (this.phase !== 'Playing') return false;
    const ctx = this.getSpawnerContext();
    const next: [DeckShape | null, DeckShape | null, DeckShape | null] = [null, null, null];
    let hasFit = false;
    for (let i = 0; i < 3; i++) {
      const requireFit = i === 2 && !hasFit;
      const shape = this.spawner.createShape(ctx, next, requireFit);
      next[i] = shape;
      if (this.board.canPlaceShapeAnywhere(shape)) hasFit = true;
    }
    this.deck = next;
    return true;
  }

  /** Power-up: Giga-Bomb clears a 3x3 area around (row, col). */
  public useBombAt(row: number, col: number): { cleared: number; points: number; clearedCells: CellState[] } {
    if (this.phase !== 'Playing') return { cleared: 0, points: 0, clearedCells: [] };
    const clearedCells = this.board.clearArea(row, col, 1);
    if (clearedCells.length === 0) return { cleared: 0, points: 0, clearedCells: [] };
    const points = clearedCells.length * 2;
    this.scoreTracker.score += points;
    this.processClearedCells(clearedCells, points);
    this.evaluateEndConditions();
    return { cleared: clearedCells.length, points, clearedCells };
  }

  /** Power-up: Hammer clears a single occupied cell at (row, col). */
  public useHammerAt(row: number, col: number): { cleared: number; points: number; clearedCells: CellState[] } {
    if (this.phase !== 'Playing') return { cleared: 0, points: 0, clearedCells: [] };
    const snap = this.board.clearSingleCell(row, col);
    if (!snap) return { cleared: 0, points: 0, clearedCells: [] };
    const points = 5;
    this.scoreTracker.score += points;
    this.processClearedCells([snap], points);
    this.evaluateEndConditions();
    return { cleared: 1, points, clearedCells: [snap] };
  }

  /** Advances TimeAttack countdown; transitions to PreFailed if time reaches 0. */
  public tickTime(deltaSec: number): boolean {
    if (this.mode !== 'TimeAttack' || this.phase !== 'Playing') return false;
    this.timeRemaining = Math.max(0, this.timeRemaining - deltaSec);
    if (this.timeRemaining <= 0) {
      this.phase = 'PreFailed';
      return true;
    }
    return false;
  }

  /** Computes StarHunter progress bar and earned stars. */
  public getStarProgress(): { stars: number; nextThreshold: number; ratio: number } {
    const thresholds = this.config.starHunterThresholds ?? [100, 250, 500];
    const score = this.scoreTracker.score;
    let stars = 0;
    let prev = 0;
    let next = thresholds[thresholds.length - 1];

    for (let i = 0; i < thresholds.length; i++) {
      if (score >= thresholds[i]) {
        stars = i + 1;
        prev = thresholds[i];
      } else {
        next = thresholds[i];
        break;
      }
    }
    if (stars >= thresholds.length) {
      const step = thresholds[thresholds.length - 1];
      const extra = Math.floor((score - step) / 250);
      stars = thresholds.length + extra;
      prev = step + extra * 250;
      next = prev + 250;
    }
    const span = Math.max(1, next - prev);
    const ratio = Math.max(0, Math.min(1, (score - prev) / span));
    return { stars, nextThreshold: next, ratio };
  }

  public hasAnyValidMove(): boolean {
    const deckFits = this.deck.some(shape => shape !== null && this.board.canPlaceShapeAnywhere(shape));
    const holdFits = this.holdShape !== null && this.board.canPlaceShapeAnywhere(this.holdShape);
    return deckFits || holdFits;
  }

  /** Revives the player from PreFailed (new fitting shapes + bonus time in TimeAttack). */
  public revive(): void {
    this.revived = true;
    const ctx = this.getSpawnerContext();
    const slots: [DeckShape | null, DeckShape | null, DeckShape | null] = [null, null, null];
    for (let i = 0; i < 3; i++) {
      slots[i] = this.spawner.createShape(ctx, slots, true);
    }
    this.deck = slots;
    if (this.mode === 'TimeAttack' && this.timeRemaining <= 0) {
      this.timeRemaining = 30;
    }
    this.phase = this.hasAnyValidMove() ? 'Playing' : 'Failed';
  }

  public confirmFail(): void {
    if (this.phase === 'PreFailed') this.phase = 'Failed';
  }

  public confirmWin(): void {
    if (this.phase === 'WinWaiting' || this.phase === 'PreWin') this.phase = 'Win';
  }

  /** Serializes Classic mode state for persistence. */
  public exportClassicState(bestScore: number): ClassicSaveState {
    const cells: Array<{ itemId: number; bonusItemId: number | null }> = [];
    for (let r = 0; r < this.board.rows; r++) {
      for (let c = 0; c < this.board.columns; c++) {
        const cell = this.board.cells[r][c];
        cells.push({ itemId: cell.itemId, bonusItemId: cell.bonusItemId });
      }
    }
    return {
      score: this.scoreTracker.score,
      bestScore: Math.max(bestScore, this.scoreTracker.score),
      rows: this.board.rows,
      columns: this.board.columns,
      cells,
      combo: this.scoreTracker.combo,
      missCounter: this.scoreTracker.missCounter,
    };
  }
}
