const MAP_POINTS_KEY = 'blockz_out_dev_map_points_v1';
const ELEMENT_POS_KEY = 'blockz_out_dev_element_pos_v1';

type MapPointsStore = Record<string, Array<[number, number]>>;
type ElementPosStore = Record<string, { x: number; y: number }>;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

/** Loads saved dev points for a map chapter, falling back to built-in coordinates. */
export function loadMapChapterPoints(
  chapterBgKey: string,
  fallback: Array<[number, number]>,
): Array<[number, number]> {
  const store = readJson<MapPointsStore>(MAP_POINTS_KEY, {});
  const saved = store[chapterBgKey];
  if (Array.isArray(saved) && saved.length === fallback.length) {
    return saved.map(([x, y]) => [Math.round(x), Math.round(y)]);
  }
  return fallback.map(([x, y]) => [x, y]);
}

/** Saves dev points for a map chapter so they persist across Play, chapter switches, and reloads. */
export function saveMapChapterPoints(chapterBgKey: string, points: Array<[number, number]>): void {
  const store = readJson<MapPointsStore>(MAP_POINTS_KEY, {});
  store[chapterBgKey] = points.map(([x, y]) => [Math.round(x), Math.round(y)]);
  writeJson(MAP_POINTS_KEY, store);
}

/** Clears saved overrides for a map chapter, restoring defaults. */
export function resetMapChapterPoints(chapterBgKey: string): void {
  const store = readJson<MapPointsStore>(MAP_POINTS_KEY, {});
  delete store[chapterBgKey];
  writeJson(MAP_POINTS_KEY, store);
}

export function saveDevElementPos(sceneKey: string, name: string, x: number, y: number): void {
  if (!name) return;
  const store = readJson<ElementPosStore>(ELEMENT_POS_KEY, {});
  store[`${sceneKey}:${name}`] = { x: Math.round(x), y: Math.round(y) };
  writeJson(ELEMENT_POS_KEY, store);
}

export function loadDevElementPos(sceneKey: string, name: string): { x: number; y: number } | null {
  if (!name) return null;
  const store = readJson<ElementPosStore>(ELEMENT_POS_KEY, {});
  return store[`${sceneKey}:${name}`] ?? null;
}
