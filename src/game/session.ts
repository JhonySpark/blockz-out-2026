import { Board } from './board';
import { rngInt, type RngFn } from './rng';
import { ScoreTracker } from './scoring';
import { ShapeSpawner, type SpawnerContext } from './spawner';
import { TargetTracker } from './targets';
import type {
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
 * Pure TypeScript GameSession orchestrating board, deck, scoring, targets,
 * win/lose detection, and revive flow.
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
  public moveCount = 0;

  constructor(opts: SessionOptions) {
    this.mode = opts.mode;
    this.level = opts.level;
    this.levelNumber = opts.levelNumber;
    this.config = opts.config;
    this.colorItemIds = opts.colorItemIds;
    this.singleColorMode = opts.singleColorMode ?? false;
    this.oneColorId = opts.colorItemIds[rngInt(opts.rng, 0, opts.colorItemIds.length)] ?? 1;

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

  private getSpawnerContext(): SpawnerContext {
    return {
      mode: this.mode,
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

  /** Attempts to place the shape from `slotIndex` at (originRow, originCol). */
  public placeFromDeck(slotIndex: number, originRow: number, originCol: number): PlacementResult {
    const emptyResult: PlacementResult = {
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

    if (this.phase !== 'Playing' && this.phase !== 'Tutorial') return emptyResult;
    const shape = this.deck[slotIndex];
    if (!shape || !this.board.canPlaceShapeAt(shape, originRow, originCol)) return emptyResult;

    const placedCells = this.board.placeShapeAt(shape, originRow, originCol);
    this.deck[slotIndex] = null;
    this.moveCount += 1;

    const { rows, cols } = this.board.getFilledLines();
    const linesCleared = rows.length + cols.length;
    const clearedCells = linesCleared > 0 ? this.board.clearLines(rows, cols) : [];

    const { points, combo } = this.scoreTracker.recordPlacement(linesCleared);
    const collectedBonuses: Array<{ bonusItemId: number; pos: { row: number; col: number } }> = [];

    if (this.mode === 'Adventure') {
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

    // Refill deck only when all 3 slots are empty
    if (this.deck.every(s => s === null)) {
      this.refillDeck();
    }

    // Check Win (Adventure) or Lose
    if (this.mode === 'Adventure' && this.targetTracker.isComplete()) {
      this.phase = 'WinWaiting';
    } else if (!this.hasAnyValidMove()) {
      this.phase = 'PreFailed';
    }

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

  public hasAnyValidMove(): boolean {
    return this.deck.some(shape => shape !== null && this.board.canPlaceShapeAnywhere(shape));
  }

  /** Revives the player from PreFailed by replacing all 3 deck slots with guaranteed fitting shapes. */
  public revive(): void {
    const ctx = this.getSpawnerContext();
    const slots: [DeckShape | null, DeckShape | null, DeckShape | null] = [null, null, null];
    for (let i = 0; i < 3; i++) {
      slots[i] = this.spawner.createShape(ctx, slots, true);
    }
    this.deck = slots;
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
