import type { CellState, DeckShape, GridPos, LevelDef } from './types';

/**
 * Pure board logic: grid creation, placement validation, line detection,
 * line clearing, and hover-preview calculation.
 */
export class Board {
  public readonly rows: number;
  public readonly columns: number;
  public readonly cells: CellState[][];

  constructor(rows: number, columns: number) {
    this.rows = rows;
    this.columns = columns;
    this.cells = Array.from({ length: rows }, (_, row) =>
      Array.from({ length: columns }, (_, col) => ({
        row,
        col,
        itemId: -1,
        bonusItemId: null,
        disabled: false,
        highlighted: false,
        initialBlock: false,
      })),
    );
  }

  /** Creates a Board populated from a LevelDef. */
  static fromLevel(level: LevelDef, fallbackBonusIds: number[] = []): Board {
    const board = new Board(level.rows, level.columns);
    let bonusCursor = 0;

    for (let r = 0; r < level.rows; r++) {
      const rowDef = level.grid[r];
      if (!rowDef) continue;
      for (let c = 0; c < level.columns; c++) {
        const cell = board.cells[r][c];
        const itemId = rowDef.cells[c] ?? -1;
        const hasBonus = rowDef.bonusItems[c] ?? false;
        cell.disabled = rowDef.disabled[c] ?? false;
        cell.highlighted = rowDef.highlighted[c] ?? false;
        cell.itemId = itemId;
        cell.initialBlock = itemId !== -1 && !cell.disabled;
        if (hasBonus && fallbackBonusIds.length > 0) {
          cell.bonusItemId = fallbackBonusIds[bonusCursor % fallbackBonusIds.length];
          bonusCursor++;
        }
      }
    }
    return board;
  }

  public isInside(row: number, col: number): boolean {
    return row >= 0 && row < this.rows && col >= 0 && col < this.columns;
  }

  public isCellEmpty(row: number, col: number): boolean {
    if (!this.isInside(row, col)) return false;
    const cell = this.cells[row][col];
    return !cell.disabled && cell.itemId === -1;
  }

  /** Checks whether `shape` can be placed with its normalized origin at (originRow, originCol). */
  public canPlaceShapeAt(shape: DeckShape, originRow: number, originCol: number): boolean {
    if (shape.blocks.length === 0) return false;
    for (const block of shape.blocks) {
      const r = originRow + block.row;
      const c = originCol + block.col;
      if (!this.isCellEmpty(r, c)) return false;
    }
    return true;
  }

  /** Returns true if `shape` can fit anywhere on the board. */
  public canPlaceShapeAnywhere(shape: DeckShape): boolean {
    for (let r = 0; r <= this.rows - shape.height; r++) {
      for (let c = 0; c <= this.columns - shape.width; c++) {
        if (this.canPlaceShapeAt(shape, r, c)) return true;
      }
    }
    return false;
  }

  /** Places `shape` at (originRow, originCol). Caller must validate first or check return. */
  public placeShapeAt(shape: DeckShape, originRow: number, originCol: number): GridPos[] {
    if (!this.canPlaceShapeAt(shape, originRow, originCol)) return [];
    const placed: GridPos[] = [];
    for (const block of shape.blocks) {
      const r = originRow + block.row;
      const c = originCol + block.col;
      const cell = this.cells[r][c];
      cell.itemId = block.itemId;
      cell.bonusItemId = block.bonusItemId;
      cell.initialBlock = false;
      placed.push({ row: r, col: c });
    }
    return placed;
  }

  /** Finds all completely filled horizontal rows and vertical columns (Unity FieldManager.GetFilledLines). */
  public getFilledLines(hypotheticalPositions?: GridPos[]): { rows: number[]; cols: number[] } {
    const hypotheticalSet = new Set(
      (hypotheticalPositions ?? []).map(p => `${p.row},${p.col}`),
    );

    const isFilled = (r: number, c: number): boolean => {
      const cell = this.cells[r][c];
      if (cell.disabled) return false;
      return cell.itemId !== -1 || hypotheticalSet.has(`${r},${c}`);
    };

    const filledRows: number[] = [];
    for (let r = 0; r < this.rows; r++) {
      let full = true;
      for (let c = 0; c < this.columns; c++) {
        if (!isFilled(r, c)) {
          full = false;
          break;
        }
      }
      if (full) filledRows.push(r);
    }

    const filledCols: number[] = [];
    for (let c = 0; c < this.columns; c++) {
      let full = true;
      for (let r = 0; r < this.rows; r++) {
        if (!isFilled(r, c)) {
          full = false;
          break;
        }
      }
      if (full) filledCols.push(c);
    }

    return { rows: filledRows, cols: filledCols };
  }

  /** Clears the specified rows and columns and returns snapshots of cleared cells. */
  public clearLines(rows: number[], cols: number[]): CellState[] {
    const toClear = new Map<string, CellState>();

    for (const r of rows) {
      for (let c = 0; c < this.columns; c++) {
        const cell = this.cells[r][c];
        if (!cell.disabled && cell.itemId !== -1) {
          toClear.set(`${r},${c}`, { ...cell });
        }
      }
    }

    for (const c of cols) {
      for (let r = 0; r < this.rows; r++) {
        const cell = this.cells[r][c];
        if (!cell.disabled && cell.itemId !== -1) {
          toClear.set(`${r},${c}`, { ...cell });
        }
      }
    }

    for (const snap of toClear.values()) {
      const cell = this.cells[snap.row][snap.col];
      cell.itemId = -1;
      cell.bonusItemId = null;
      cell.initialBlock = false;
    }

    return Array.from(toClear.values());
  }

  /** Returns true when a cell contains a player-placed block that power-ups (Bomb/Hammer) may destroy. */
  public isPowerUpDestructible(row: number, col: number): boolean {
    if (!this.isInside(row, col)) return false;
    const cell = this.cells[row][col];
    return !cell.disabled && cell.itemId !== -1 && !cell.initialBlock;
  }

  /** Clears a single player-placed occupied cell (Hammer power-up). Level-initialized blocks are protected. */
  public clearSingleCell(row: number, col: number): CellState | null {
    if (!this.isPowerUpDestructible(row, col)) return null;
    const cell = this.cells[row][col];
    const snap = { ...cell };
    cell.itemId = -1;
    cell.bonusItemId = null;
    cell.initialBlock = false;
    return snap;
  }

  /** Clears a square area of radius `radius` around (centerRow, centerCol) (Giga-Bomb power-up). */
  public clearArea(centerRow: number, centerCol: number, radius = 1): CellState[] {
    const cleared: CellState[] = [];
    for (let r = centerRow - radius; r <= centerRow + radius; r++) {
      for (let c = centerCol - radius; c <= centerCol + radius; c++) {
        const snap = this.clearSingleCell(r, c);
        if (snap) cleared.push(snap);
      }
    }
    return cleared;
  }

  /** Counts how many bonus items of each ID are currently on the board. */
  public countBonusesOnBoard(): Map<number, number> {
    const counts = new Map<number, number>();
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.columns; c++) {
        const b = this.cells[r][c].bonusItemId;
        if (b !== null) {
          counts.set(b, (counts.get(b) ?? 0) + 1);
        }
      }
    }
    return counts;
  }

  /** Returns all empty, non-disabled cells. */
  public getEmptyCells(): GridPos[] {
    const empty: GridPos[] = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.columns; c++) {
        if (this.isCellEmpty(r, c)) empty.push({ row: r, col: c });
      }
    }
    return empty;
  }
}
