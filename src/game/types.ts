/** Game modes: Classic, GemsOut (Adventure), TimeAttack, StarHunter (+ Adventure alias). */
export type GameMode = 'Classic' | 'GemsOut' | 'TimeAttack' | 'StarHunter' | 'Adventure';

/** Power-up identifiers. */
export type PowerUpId = 'rotate' | 'swap' | 'bomb' | 'hammer';

/** Level objective types matching Unity ELevelType. */
export type LevelType = 'Classic' | 'Score' | 'CollectItems';

/** Gameplay lifecycle states matching Unity EGameState. */
export type GamePhase =
  | 'PrepareGame'
  | 'Tutorial'
  | 'Playing'
  | 'Paused'
  | 'PreFailed'
  | 'Failed'
  | 'WinWaiting'
  | 'PreWin'
  | 'Win';

/** A 2D grid coordinate. */
export interface GridPos {
  row: number;
  col: number;
}

/** Multi-layer bevel color palette for a block (from Unity ItemTemplate). */
export interface ItemPalette {
  id: number;
  name: string;
  backgroundColor: string;
  underlayColor: string;
  bottomColor: string;
  topColor: string;
  leftColor: string;
  rightColor: string;
  overlayColor: string;
}

/** Collectible bonus item definition (from Unity BonusItemTemplate). */
export interface BonusItemDef {
  id: number;
  name: string;
  sprite: string;
}

/** 5x5 boolean shape template (from Unity ShapeTemplate). */
export interface ShapeDef {
  id: string;
  grid: boolean[][];
  scoreForSpawn: number;
  chanceForSpawn: number;
  spawnFromLevel: number;
}

/** A single row in a serialized Level definition. */
export interface LevelRowDef {
  /** ItemTemplate ID per column, or -1 if empty. */
  cells: number[];
  bonusItems: boolean[];
  disabled: boolean[];
  highlighted: boolean[];
}

/** Target definition in a Level. */
export interface TargetDef {
  type: 'score' | 'bonus';
  bonusItemId: number | null;
  amount: number;
}

/** Complete level definition (built-in or custom). */
export interface LevelDef {
  id: number | string;
  name: string;
  rows: number;
  columns: number;
  levelType: LevelType;
  targets: TargetDef[];
  grid: LevelRowDef[];
}

/** Runtime state of a single board cell. */
export interface CellState {
  row: number;
  col: number;
  /** ItemTemplate ID (0..6) or -1 if empty. */
  itemId: number;
  /** BonusItem ID (0..5) or null if none. */
  bonusItemId: number | null;
  disabled: boolean;
  highlighted: boolean;
  /** True when pre-populated by the level definition (protected from Hammer/Bomb power-ups). */
  initialBlock: boolean;
}

/** A single active block inside a spawned shape instance. */
export interface ShapeBlock {
  /** Local offset relative to the shape's top-left active bounding box. */
  row: number;
  col: number;
  itemId: number;
  bonusItemId: number | null;
}

/** A concrete shape instance sitting in one of the 3 deck slots. */
export interface DeckShape {
  uid: string;
  templateId: string;
  /** Normalized active cells (origin at minRow, minCol). */
  blocks: ShapeBlock[];
  width: number;
  height: number;
}

/** Runtime target progress. */
export interface TargetProgress {
  type: 'score' | 'bonus';
  bonusItemId: number | null;
  remaining: number;
  total: number;
}

/** Game tuning config (from data/config.json). */
export interface GameConfig {
  seed: number;
  startingCoins: number;
  coinsForAd: number;
  scorePerLine: number;
  resetComboAfterMoves: number;
  continuePrice: number;
  failedTimerStart: number;
  maxLevelsInRow: number;
  maxRows: number;
  spinCost: number;
  luckySpinCooldownMs?: number;
  timeAttackSeconds?: number;
  timeAttackBonusPerLine?: number;
  starHunterThresholds?: number[];
  powerUpPrices?: Record<PowerUpId, number>;
  dailyBonusRewards: number[];
  spinRewards: number[];
}

/** Result of placing a shape on the board. */
export interface PlacementResult {
  placed: boolean;
  placedCells: GridPos[];
  clearedRows: number[];
  clearedCols: number[];
  clearedCells: CellState[];
  linesCleared: number;
  pointsAwarded: number;
  combo: number;
  collectedBonuses: Array<{ bonusItemId: number; pos: GridPos }>;
}

/** Serializable Classic mode save state (matches Unity GameState). */
export interface ClassicSaveState {
  score: number;
  bestScore: number;
  rows: number;
  columns: number;
  cells: Array<{ itemId: number; bonusItemId: number | null }>;
  combo: number;
  missCounter: number;
}
