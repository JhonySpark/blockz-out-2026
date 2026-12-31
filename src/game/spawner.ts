import { Board } from './board';
import { rngInt, type RngFn } from './rng';
import type { DeckShape, GameMode, LevelType, ShapeBlock, ShapeDef, TargetProgress } from './types';

let uidSeq = 1;

/** Converts a 5x5 boolean ShapeDef into normalized active blocks. */
export function normalizeShapeTemplate(
  template: ShapeDef,
  itemId: number,
  uid?: string,
): DeckShape {
  const coords: Array<{ r: number; c: number }> = [];
  let minR = 5;
  let maxR = -1;
  let minC = 5;
  let maxC = -1;

  for (let r = 0; r < template.grid.length; r++) {
    for (let c = 0; c < template.grid[r].length; c++) {
      if (template.grid[r][c]) {
        coords.push({ r, c });
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
      }
    }
  }

  if (coords.length === 0) {
    return { uid: uid ?? `shape-${uidSeq++}`, templateId: template.id, blocks: [], width: 0, height: 0 };
  }

  const blocks: ShapeBlock[] = coords.map(({ r, c }) => ({
    row: r - minR,
    col: c - minC,
    itemId,
    bonusItemId: null,
  }));

  return {
    uid: uid ?? `shape-${uidSeq++}`,
    templateId: template.id,
    blocks,
    height: maxR - minR + 1,
    width: maxC - minC + 1,
  };
}

/** Rotates a normalized DeckShape 90 degrees clockwise. */
export function rotateShapeCW(shape: DeckShape): DeckShape {
  if (shape.blocks.length === 0) return shape;
  const oldH = shape.height;
  const rotatedBlocks: ShapeBlock[] = shape.blocks.map(b => ({
    row: b.col,
    col: oldH - 1 - b.row,
    itemId: b.itemId,
    bonusItemId: b.bonusItemId,
  }));
  return {
    uid: shape.uid,
    templateId: shape.templateId,
    blocks: rotatedBlocks,
    width: shape.height,
    height: shape.width,
  };
}

export interface SpawnerContext {
  mode: GameMode;
  levelType: LevelType;
  levelNumber: number;
  classicScore: number;
  singleColorMode: boolean;
  oneColorId: number;
  /** Valid colored item IDs (typically 1..6, excluding 0 which is grey). */
  colorItemIds: number[];
  targets: TargetProgress[];
  board: Board;
}

/**
 * Shape spawner & 3-slot deck manager matching Unity's ItemFactory + CellDeckManager:
 * - Weighted random selection filtered by spawnFromLevel (Adventure) or scoreForSpawn (Classic)
 * - Avoids duplicate templates within a 3-shape batch
 * - Guarantees at least 1 shape in the 3-shape batch fits on the current board
 * - Attaches collectible bonus items (1/3 chance on 1-2 non-adjacent blocks) in CollectItems mode
 */
export class ShapeSpawner {
  private readonly templates: ShapeDef[];
  private readonly rng: RngFn;

  constructor(templates: ShapeDef[], rng: RngFn) {
    this.templates = templates;
    this.rng = rng;
  }

  public getEligibleTemplates(ctx: SpawnerContext): ShapeDef[] {
    const filtered = this.templates.filter(t => {
      if (ctx.mode === 'Adventure') {
        return t.spawnFromLevel <= ctx.levelNumber;
      }
      return t.scoreForSpawn <= ctx.classicScore;
    });
    return filtered.length > 0 ? filtered : this.templates;
  }

  private pickWeightedTemplate(pool: ShapeDef[]): ShapeDef {
    const totalWeight = pool.reduce((sum, t) => sum + Math.max(0.01, t.chanceForSpawn), 0);
    let roll = this.rng() * totalWeight;
    for (const t of pool) {
      roll -= Math.max(0.01, t.chanceForSpawn);
      if (roll <= 0) return t;
    }
    return pool[pool.length - 1];
  }

  private pickItemId(ctx: SpawnerContext): number {
    if (ctx.singleColorMode) return ctx.oneColorId;
    const ids = ctx.colorItemIds;
    return ids[rngInt(this.rng, 0, ids.length)];
  }

  /** Creates a single shape, optionally constrained to templates that fit on `ctx.board`. */
  public createShape(
    ctx: SpawnerContext,
    existingDeck: Array<DeckShape | null>,
    requireFit: boolean,
  ): DeckShape {
    const eligible = this.getEligibleTemplates(ctx);
    const usedIds = new Set(existingDeck.filter((s): s is DeckShape => s !== null).map(s => s.templateId));
    let pool = eligible.filter(t => !usedIds.has(t.id));
    if (pool.length === 0) pool = eligible;

    const itemId = this.pickItemId(ctx);

    if (requireFit) {
      const fittingPool = pool.filter(t => ctx.board.canPlaceShapeAnywhere(normalizeShapeTemplate(t, itemId)));
      const fallbackPool =
        fittingPool.length > 0
          ? fittingPool
          : this.templates.filter(t => ctx.board.canPlaceShapeAnywhere(normalizeShapeTemplate(t, itemId)));
      if (fallbackPool.length > 0) {
        const chosen = this.pickWeightedTemplate(fallbackPool);
        const shape = normalizeShapeTemplate(chosen, itemId);
        this.maybeAttachBonus(shape, ctx, existingDeck);
        return shape;
      }
    }

    const chosen = this.pickWeightedTemplate(pool);
    const shape = normalizeShapeTemplate(chosen, itemId);
    this.maybeAttachBonus(shape, ctx, existingDeck);
    return shape;
  }

  /** Refills all 3 deck slots, guaranteeing at least one shape fits on the board. */
  public refillDeck(ctx: SpawnerContext): [DeckShape, DeckShape, DeckShape] {
    const slots: [DeckShape | null, DeckShape | null, DeckShape | null] = [null, null, null];
    let hasFit = false;

    for (let i = 0; i < 3; i++) {
      const requireFit = i === 2 && !hasFit;
      const shape = this.createShape(ctx, slots, requireFit);
      slots[i] = shape;
      if (ctx.board.canPlaceShapeAnywhere(shape)) {
        hasFit = true;
      }
    }

    return slots as [DeckShape, DeckShape, DeckShape];
  }

  /**
   * Unity ItemFactory.GenerateBonus parity:
   * - Only in CollectItems mode
   * - Computes remaining needed count for each bonus target = remaining - onBoard - inDeck
   * - 1/3 chance to attach to 1 or 2 non-adjacent blocks (switching those blocks to grey itemId 0)
   */
  private maybeAttachBonus(
    shape: DeckShape,
    ctx: SpawnerContext,
    existingDeck: Array<DeckShape | null>,
  ): void {
    if (ctx.levelType !== 'CollectItems' || shape.blocks.length === 0) return;

    const boardCounts = ctx.board.countBonusesOnBoard();
    const deckCounts = new Map<number, number>();
    for (const s of existingDeck) {
      if (!s) continue;
      for (const b of s.blocks) {
        if (b.bonusItemId !== null) {
          deckCounts.set(b.bonusItemId, (deckCounts.get(b.bonusItemId) ?? 0) + 1);
        }
      }
    }

    const neededIds: number[] = [];
    for (const t of ctx.targets) {
      if (t.type !== 'bonus' || t.bonusItemId === null || t.remaining <= 0) continue;
      const alreadyPresent = (boardCounts.get(t.bonusItemId) ?? 0) + (deckCounts.get(t.bonusItemId) ?? 0);
      if (t.remaining - alreadyPresent > 0) {
        neededIds.push(t.bonusItemId);
      }
    }

    if (neededIds.length === 0) return;
    if (rngInt(this.rng, 0, 3) !== 0) return; // 1 in 3 chance

    const chosenBonusId = neededIds[rngInt(this.rng, 0, neededIds.length)];
    const firstIdx = rngInt(this.rng, 0, shape.blocks.length);
    shape.blocks[firstIdx].itemId = 0; // grey base block for bonus items
    shape.blocks[firstIdx].bonusItemId = chosenBonusId;

    // Optional second non-adjacent bonus block if shape has >= 3 blocks
    if (shape.blocks.length >= 3 && rngInt(this.rng, 0, 2) === 0) {
      const first = shape.blocks[firstIdx];
      const candidates = shape.blocks.filter(
        b => Math.abs(b.row - first.row) + Math.abs(b.col - first.col) > 1,
      );
      if (candidates.length > 0) {
        const second = candidates[rngInt(this.rng, 0, candidates.length)];
        second.itemId = 0;
        second.bonusItemId = chosenBonusId;
      }
    }
  }
}
