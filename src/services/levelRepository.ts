import builtInLevels from '../../data/levels.json';
import classicLevelData from '../../data/classic-level.json';
import tutorialLevelsData from '../../data/tutorial-levels.json';
import builtInShapes from '../../data/shapes.json';
import type { LevelDef, LevelRowDef, LevelType, ShapeDef } from '../game/types';
import type { StorageService } from './storage';

/**
 * Manages built-in Unity-converted levels/shapes merged with user-created/edited
 * custom levels & shapes, plus procedural level generation (matching Unity LevelEditor).
 */
export class LevelRepository {
  private readonly storage: StorageService;
  private levels: LevelDef[];
  private shapes: ShapeDef[];

  constructor(storage: StorageService) {
    this.storage = storage;
    this.levels = this.mergeLevels();
    this.shapes = this.mergeShapes();
  }

  private mergeLevels(): LevelDef[] {
    const base = structuredClone(builtInLevels) as LevelDef[];
    const custom = this.storage.getCustomLevels();
    const byId = new Map<string, LevelDef>();
    for (const lvl of base) byId.set(String(lvl.id), lvl);
    for (const lvl of custom) byId.set(String(lvl.id), structuredClone(lvl));
    return Array.from(byId.values()).sort((a, b) => Number(a.id) - Number(b.id));
  }

  private mergeShapes(): ShapeDef[] {
    const custom = this.storage.getCustomShapes();
    if (custom && custom.length > 0) return structuredClone(custom);
    return structuredClone(builtInShapes) as ShapeDef[];
  }

  public getAllLevels(): LevelDef[] {
    return this.levels;
  }

  public getLevelByNumber(num: number): LevelDef {
    return (
      this.levels.find(l => Number(l.id) === num) ??
      this.levels[0]
    );
  }

  public getClassicLevel(): LevelDef {
    return structuredClone(classicLevelData) as LevelDef;
  }

  public getTutorialLevels(): LevelDef[] {
    return structuredClone(tutorialLevelsData) as LevelDef[];
  }

  public getAllShapes(): ShapeDef[] {
    return this.shapes;
  }

  public saveLevel(level: LevelDef): void {
    const custom = [...this.storage.getCustomLevels()];
    const idx = custom.findIndex(l => String(l.id) === String(level.id));
    if (idx >= 0) custom[idx] = structuredClone(level);
    else custom.push(structuredClone(level));
    this.storage.saveCustomLevels(custom);
    this.levels = this.mergeLevels();
  }

  public createNewLevel(): LevelDef {
    const maxId = this.levels.reduce((m, l) => Math.max(m, Number(l.id) || 0), 0);
    const nextId = maxId + 1;
    const emptyGrid: LevelRowDef[] = Array.from({ length: 8 }, () => ({
      cells: Array(8).fill(-1),
      bonusItems: Array(8).fill(false),
      disabled: Array(8).fill(false),
      highlighted: Array(8).fill(false),
    }));
    const newLvl: LevelDef = {
      id: nextId,
      name: `Level_${nextId}`,
      rows: 8,
      columns: 8,
      levelType: 'Score',
      targets: [{ type: 'score', bonusItemId: null, amount: 200 }],
      grid: emptyGrid,
    };
    this.saveLevel(newLvl);
    return newLvl;
  }

  public deleteCustomLevel(id: number | string): boolean {
    const custom = this.storage.getCustomLevels().filter(l => String(l.id) !== String(id));
    this.storage.saveCustomLevels(custom);
    this.levels = this.mergeLevels();
    return true;
  }

  public saveShapes(shapes: ShapeDef[]): void {
    this.storage.saveCustomShapes(structuredClone(shapes));
    this.shapes = this.mergeShapes();
  }

  /**
   * Procedural level generator matching Unity LevelEditor.Randomize:
   * - Supports symmetrical 4-way mirroring or independent random placement
   * - Guarantees no pre-filled complete row or column
   * - Randomizes targets for Score or CollectItems
   */
  public generateProceduralLevel(
    base: LevelDef,
    emptyPercentage: number,
    symmetrical: boolean,
    levelType: LevelType,
  ): LevelDef {
    const rows = base.rows;
    const cols = base.columns;
    const fillChance = Math.max(0.05, Math.min(0.85, 1 - emptyPercentage / 100));
    const grid: LevelRowDef[] = Array.from({ length: rows }, () => ({
      cells: Array(cols).fill(-1),
      bonusItems: Array(cols).fill(false),
      disabled: Array(cols).fill(false),
      highlighted: Array(cols).fill(false),
    }));

    const pickItem = () => 1 + Math.floor(Math.random() * 6);
    const maxR = symmetrical ? Math.ceil(rows / 2) : rows;
    const maxC = symmetrical ? Math.ceil(cols / 2) : cols;

    for (let r = 0; r < maxR; r++) {
      for (let c = 0; c < maxC; c++) {
        if (Math.random() < fillChance) {
          const item = pickItem();
          const hasBonus = levelType === 'CollectItems' && Math.random() < 0.2;
          const coords = symmetrical
            ? [
                [r, c],
                [r, cols - 1 - c],
                [rows - 1 - r, c],
                [rows - 1 - r, cols - 1 - c],
              ]
            : [[r, c]];
          for (const [rr, cc] of coords) {
            grid[rr].cells[cc] = item;
            grid[rr].bonusItems[cc] = hasBonus;
          }
        }
      }
    }

    // Break any accidentally full rows or columns
    for (let r = 0; r < rows; r++) {
      if (grid[r].cells.every(v => v !== -1)) {
        const c = Math.floor(Math.random() * cols);
        grid[r].cells[c] = -1;
        grid[r].bonusItems[c] = false;
      }
    }
    for (let c = 0; c < cols; c++) {
      if (grid.every(row => row.cells[c] !== -1)) {
        const r = Math.floor(Math.random() * rows);
        grid[r].cells[c] = -1;
        grid[r].bonusItems[c] = false;
      }
    }

    const targets =
      levelType === 'Score'
        ? [{ type: 'score' as const, bonusItemId: null, amount: 150 + Math.floor(Math.random() * 5) * 50 }]
        : [
            { type: 'bonus' as const, bonusItemId: Math.floor(Math.random() * 3), amount: 5 + Math.floor(Math.random() * 6) },
            { type: 'bonus' as const, bonusItemId: 3 + Math.floor(Math.random() * 3), amount: 5 + Math.floor(Math.random() * 6) },
          ];

    return {
      ...structuredClone(base),
      levelType,
      targets,
      grid,
    };
  }
}
