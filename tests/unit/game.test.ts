import { describe, expect, it } from 'vitest';
import configData from '../../data/config.json';
import levelsData from '../../data/levels.json';
import shapesData from '../../data/shapes.json';
import { Board } from '../../src/game/board';
import { calculateGemsOutStars, calculateMatchRewards, getXpRequiredForLevel } from '../../src/game/progression';
import { makeRng } from '../../src/game/rng';
import { ScoreTracker } from '../../src/game/scoring';
import { GameSession } from '../../src/game/session';
import { normalizeShapeTemplate } from '../../src/game/spawner';
import type { GameConfig, LevelDef, ShapeDef } from '../../src/game/types';
import { LevelRepository } from '../../src/services/levelRepository';
import { StorageService } from '../../src/services/storage';

const config = configData as GameConfig;
const levels = levelsData as LevelDef[];
const shapes = shapesData as ShapeDef[];

describe('Board', () => {
  it('detects and clears full horizontal and vertical lines simultaneously', () => {
    const board = new Board(8, 8);
    // Fill row 0 except (0, 7) and col 7 except (0, 7)
    for (let c = 0; c < 7; c++) board.cells[0][c].itemId = 1;
    for (let r = 1; r < 8; r++) board.cells[r][7].itemId = 2;

    const singleShape = normalizeShapeTemplate(shapes.find(s => s.id === 'Single')!, 3);
    expect(board.canPlaceShapeAt(singleShape, 0, 7)).toBe(true);
    board.placeShapeAt(singleShape, 0, 7);

    const { rows, cols } = board.getFilledLines();
    expect(rows).toEqual([0]);
    expect(cols).toEqual([7]);

    const cleared = board.clearLines(rows, cols);
    expect(cleared.length).toBe(15); // 8 + 8 - 1 intersection
    expect(board.isCellEmpty(0, 7)).toBe(true);
    expect(board.isCellEmpty(0, 0)).toBe(true);
    expect(board.isCellEmpty(7, 7)).toBe(true);
  });

  it('prevents placement on disabled or occupied cells', () => {
    const board = new Board(8, 8);
    board.cells[2][2].disabled = true;
    const single = normalizeShapeTemplate(shapes.find(s => s.id === 'Single')!, 1);
    expect(board.canPlaceShapeAt(single, 2, 2)).toBe(false);
  });
});

describe('ScoreTracker', () => {
  it('applies combo multiplier and resets after 3 non-clearing moves', () => {
    const tracker = new ScoreTracker(10, 3);
    expect(tracker.recordPlacement(1)).toEqual({ points: 10, combo: 1 });
    expect(tracker.recordPlacement(2)).toEqual({ points: 40, combo: 2 });
    expect(tracker.recordPlacement(0)).toEqual({ points: 0, combo: 2 });
    expect(tracker.recordPlacement(0)).toEqual({ points: 0, combo: 2 });
    // 3rd miss resets combo to 0
    expect(tracker.recordPlacement(0)).toEqual({ points: 0, combo: 0 });
    expect(tracker.score).toBe(50);
  });
});

describe('GameSession', () => {
  it('completes an Adventure Score level when target is reached', () => {
    const scoreLevel: LevelDef = {
      id: 999,
      name: 'TestScore',
      rows: 8,
      columns: 8,
      levelType: 'Score',
      targets: [{ type: 'score', bonusItemId: null, amount: 10 }],
      grid: Array.from({ length: 8 }, () => ({
        cells: Array(8).fill(-1),
        bonusItems: Array(8).fill(false),
        disabled: Array(8).fill(false),
        highlighted: Array(8).fill(false),
      })),
    };
    // Pre-fill row 0 except (0,0)
    for (let c = 1; c < 8; c++) scoreLevel.grid[0].cells[c] = 1;

    const single = shapes.find(s => s.id === 'Single')!;
    const session = new GameSession({
      mode: 'Adventure',
      level: scoreLevel,
      levelNumber: 1,
      shapes: [single],
      colorItemIds: [1, 2, 3],
      config,
      rng: makeRng(42),
    });
    session.startPlaying();

    const res = session.placeFromDeck(0, 0, 0);
    expect(res.placed).toBe(true);
    expect(res.linesCleared).toBe(1);
    expect(res.pointsAwarded).toBe(10);
    expect(session.phase).toBe('WinWaiting');
  });

  it('guarantees at least one fitting shape on deck refill and revive', () => {
    const almostFull: LevelDef = {
      id: 998,
      name: 'AlmostFull',
      rows: 8,
      columns: 8,
      levelType: 'Classic',
      targets: [],
      grid: Array.from({ length: 8 }, () => ({
        cells: Array(8).fill(1),
        bonusItems: Array(8).fill(false),
        disabled: Array(8).fill(false),
        highlighted: Array(8).fill(false),
      })),
    };
    // Leave only one empty cell at (4,4)
    almostFull.grid[4].cells[4] = -1;

    const session = new GameSession({
      mode: 'Classic',
      level: almostFull,
      levelNumber: 1,
      shapes,
      colorItemIds: [1, 2, 3],
      config,
      rng: makeRng(7),
    });
    session.startPlaying();
    expect(session.hasAnyValidMove()).toBe(true);
  });
});

describe('Unity Converted Data & LevelRepository', () => {
  it('loads all 120 Unity levels and 16 shapes with valid targets', () => {
    expect(levels.length).toBe(120);
    expect(shapes.length).toBe(16);
    for (const lvl of levels) {
      expect(lvl.targets.length).toBeGreaterThan(0);
      expect(lvl.targets.reduce((a, b) => a + b.amount, 0)).toBeGreaterThan(0);
    }
  });

  it('generates symmetrical procedural levels with no pre-filled lines', () => {
    const storage = new StorageService(10);
    const repo = new LevelRepository(storage);
    const generated = repo.generateProceduralLevel(levels[0], 60, true, 'Score');

    for (let r = 0; r < generated.rows; r++) {
      expect(generated.grid[r].cells.every(v => v !== -1)).toBe(false);
    }
    for (let c = 0; c < generated.columns; c++) {
      expect(generated.grid.every(row => row.cells[c] !== -1)).toBe(false);
    }
  });
});

describe('Hold, Power-ups & New Modes', () => {
  it('supports holding a shape and placing from hold', () => {
    const single = shapes.find(s => s.id === 'Single')!;
    const session = new GameSession({
      mode: 'Classic',
      level: {
        id: 'ClassicTest',
        name: 'ClassicTest',
        rows: 8,
        columns: 8,
        levelType: 'Classic',
        targets: [],
        grid: Array.from({ length: 8 }, () => ({
          cells: Array(8).fill(-1),
          bonusItems: Array(8).fill(false),
          disabled: Array(8).fill(false),
          highlighted: Array(8).fill(false),
        })),
      },
      levelNumber: 1,
      shapes: [single],
      colorItemIds: [1, 2],
      config,
      rng: makeRng(11),
    });
    session.startPlaying();

    expect(session.holdFromDeck(0)).toBe(true);
    expect(session.holdShape).not.toBeNull();
    expect(session.deck[0]).toBeNull();

    const res = session.placeFromHold(0, 0);
    expect(res.placed).toBe(true);
    expect(session.holdShape).toBeNull();
  });

  it('supports Giga-Bomb, Hammer, TimeAttack countdown, and StarHunter progress', () => {
    const single = shapes.find(s => s.id === 'Single')!;
    const emptyLevel: LevelDef = {
      id: 'ModesTest',
      name: 'ModesTest',
      rows: 8,
      columns: 8,
      levelType: 'Classic',
      targets: [],
      grid: Array.from({ length: 8 }, () => ({
        cells: Array(8).fill(-1),
        bonusItems: Array(8).fill(false),
        disabled: Array(8).fill(false),
        highlighted: Array(8).fill(false),
      })),
    };

    const ta = new GameSession({
      mode: 'TimeAttack',
      level: emptyLevel,
      levelNumber: 1,
      shapes: [single],
      colorItemIds: [1],
      config,
      rng: makeRng(5),
    });
    ta.startPlaying();
    ta.board.cells[4][4].itemId = 1;
    ta.board.cells[4][5].itemId = 2;
    expect(ta.useHammerAt(4, 4).cleared).toBe(1);
    expect(ta.useBombAt(4, 5).cleared).toBe(1);
    expect(ta.tickTime(10)).toBe(false);
    expect(ta.tickTime(200)).toBe(true);
    expect(ta.phase).toBe('PreFailed');

    const sh = new GameSession({
      mode: 'StarHunter',
      level: emptyLevel,
      levelNumber: 1,
      shapes: [single],
      colorItemIds: [1],
      config,
      rng: makeRng(5),
    });
    sh.scoreTracker.score = 320;
    expect(sh.getStarProgress().stars).toBe(2);
  });

  it('protects level-initialized blocks from Hammer and Giga-Bomb power-ups', () => {
    const single = shapes.find(s => s.id === 'Single')!;
    const prefilledLevel: LevelDef = {
      id: 'ProtectedTest',
      name: 'ProtectedTest',
      rows: 8,
      columns: 8,
      levelType: 'Score',
      targets: [{ type: 'score', bonusItemId: null, amount: 100 }],
      grid: Array.from({ length: 8 }, () => ({
        cells: Array(8).fill(-1),
        bonusItems: Array(8).fill(false),
        disabled: Array(8).fill(false),
        highlighted: Array(8).fill(false),
      })),
    };
    // Pre-placed block from level definition at (3,3)
    prefilledLevel.grid[3].cells[3] = 2;

    const session = new GameSession({
      mode: 'GemsOut',
      level: prefilledLevel,
      levelNumber: 1,
      shapes: [single],
      colorItemIds: [1],
      config,
      rng: makeRng(9),
    });
    session.startPlaying();

    // Player places a block right next to it at (3,4)
    expect(session.placeFromDeck(0, 3, 4).placed).toBe(true);
    expect(session.board.cells[3][3].initialBlock).toBe(true);
    expect(session.board.cells[3][4].initialBlock).toBe(false);

    // Hammer cannot destroy the level-initialized block
    expect(session.useHammerAt(3, 3).cleared).toBe(0);
    expect(session.board.cells[3][3].itemId).toBe(2);

    // Bomb at (3,3) destroys ONLY the player-placed neighbor (3,4), keeping (3,3) intact
    const bombRes = session.useBombAt(3, 3);
    expect(bombRes.cleared).toBe(1);
    expect(session.board.cells[3][3].itemId).toBe(2);
    expect(session.board.cells[3][4].itemId).toBe(-1);
  });

  it('awards 1-3 stars in Gems Out, grants coins/XP, and triggers Level Up rewards', () => {
    // Efficient win without revive -> 3 stars
    const r3 = calculateGemsOutStars({
      moveCount: 7,
      maxCombo: 2,
      revived: false,
      totalTargetAmount: 4,
      isScoreLevel: false,
    });
    expect(r3.stars).toBe(3);

    // Slow win with revive and no combo -> 1 star
    const r1 = calculateGemsOutStars({
      moveCount: 40,
      maxCombo: 1,
      revived: true,
      totalTargetAmount: 4,
      isScoreLevel: false,
    });
    expect(r1.stars).toBe(1);

    const rewards = calculateMatchRewards({
      mode: 'GemsOut',
      won: true,
      score: 120,
      moveCount: 8,
      maxCombo: 3,
      revived: false,
      totalTargetAmount: 4,
      isScoreLevel: false,
    });
    expect(rewards.stars).toBe(3);
    expect(rewards.coins).toBeGreaterThan(0);
    expect(rewards.xp).toBeGreaterThan(0);

    // Verify StorageService XP rollover and Level Up rewards
    const storage = new StorageService(50);
    const coinsBefore = storage.getCoins();
    const xpNeeded1 = getXpRequiredForLevel(1);
    const xpRes = storage.addXp(xpNeeded1 + 25);

    expect(xpRes.leveledUp).toBe(true);
    expect(xpRes.oldLevel).toBe(1);
    expect(xpRes.newLevel).toBe(2);
    expect(xpRes.newXp).toBe(25);
    expect(xpRes.levelUpRewards.length).toBeGreaterThan(0);
    expect(storage.getCoins()).toBeGreaterThan(coinsBefore);
    expect(storage.recordLevelStars(1, 3)).toBe(3);
    expect(storage.getLevelStars(1)).toBe(3);
  });
});
