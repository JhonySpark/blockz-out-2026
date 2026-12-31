import type { AppContext } from '../appContext';
import { SPRITE_URLS } from '../assetsManifest';
import type { LevelDef, LevelType, ShapeDef } from '../game/types';

type BrushMode = 'paint' | 'bonus' | 'erase' | 'highlight' | 'disable';

/**
 * Full-featured Level & Shape Editor overlay with parity to Unity's
 * LevelEditor, LevelSwitcher, and ShapeEditor.
 */
export class LevelEditorUI {
  private readonly root: HTMLElement | null;
  private readonly ctx: AppContext;
  private container: HTMLElement | null = null;

  private activeTab: 'level' | 'shape' = 'level';
  private currentLevelIndex = 0;
  private draftLevel!: LevelDef;
  private brush: BrushMode = 'paint';
  private selectedColorId = 1;
  private emptyPercent = 65;
  private symmetrical = true;

  private currentShapeIndex = 0;
  private draftShapes: ShapeDef[] = [];

  constructor(root: HTMLElement | null, ctx: AppContext) {
    this.root = root;
    this.ctx = ctx;
  }

  public open(): void {
    if (!this.root) return;
    this.close();

    const allLevels = this.ctx.levels.getAllLevels();
    this.currentLevelIndex = Math.min(this.currentLevelIndex, Math.max(0, allLevels.length - 1));
    this.draftLevel = structuredClone(allLevels[this.currentLevelIndex]);
    this.draftShapes = structuredClone(this.ctx.levels.getAllShapes());
    this.currentShapeIndex = Math.min(this.currentShapeIndex, Math.max(0, this.draftShapes.length - 1));

    const wrap = document.createElement('div');
    wrap.id = 'level-editor-panel';
    wrap.style.cssText = `
      position: fixed; inset: 0; background: #0f172a; color: #f8fafc;
      z-index: 60; display: flex; flex-direction: column; overflow: hidden;
      font-family: 'Segoe UI', system-ui, sans-serif;
    `;
    this.root.appendChild(wrap);
    this.container = wrap;
    this.render();
  }

  public close(): void {
    this.container?.remove();
    this.container = null;
  }

  private render(): void {
    if (!this.container) return;

    this.container.innerHTML = `
      <header style="display:flex;align-items:center;justify-content:space-between;padding:10px 16px;background:#1e293b;border-bottom:1px solid #334155;">
        <div style="display:flex;gap:8px;align-items:center;">
          <strong style="font-size:17px;color:#ffd54f;margin-right:8px;">Blockz Out Studio</strong>
          <button data-tab="level" style="padding:6px 14px;border:none;border-radius:8px;cursor:pointer;font-weight:700;background:${this.activeTab === 'level' ? '#3b82f6' : '#334155'};color:#fff;">Level Editor</button>
          <button data-tab="shape" style="padding:6px 14px;border:none;border-radius:8px;cursor:pointer;font-weight:700;background:${this.activeTab === 'shape' ? '#3b82f6' : '#334155'};color:#fff;">Shape Editor</button>
        </div>
        <button id="ed-close" style="padding:6px 14px;border:none;border-radius:8px;background:#ef4444;color:#fff;font-weight:700;cursor:pointer;">Back to Game</button>
      </header>
      <main id="ed-body" style="flex:1;overflow-y:auto;padding:14px;display:flex;flex-wrap:wrap;gap:16px;justify-content:center;align-items:flex-start;"></main>
    `;

    this.container.querySelector('#ed-close')?.addEventListener('click', () => this.close());
    this.container.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.activeTab = (btn as HTMLElement).dataset.tab as 'level' | 'shape';
        this.render();
      });
    });

    const body = this.container.querySelector('#ed-body') as HTMLElement;
    if (this.activeTab === 'level') {
      this.renderLevelEditor(body);
    } else {
      this.renderShapeEditor(body);
    }
  }

  private renderLevelEditor(body: HTMLElement): void {
    const allLevels = this.ctx.levels.getAllLevels();
    const lvl = this.draftLevel;

    // Left Column: Grid Canvas
    const gridCard = document.createElement('div');
    gridCard.style.cssText = 'background:#1e293b;padding:16px;border-radius:16px;border:1px solid #334155;';

    const cellPx = Math.max(30, Math.min(48, Math.floor(380 / Math.max(lvl.rows, lvl.columns))));
    let gridHtml = `<div style="display:grid;grid-template-columns:repeat(${lvl.columns},${cellPx}px);gap:3px;background:#0f172a;padding:8px;border-radius:10px;">`;

    for (let r = 0; r < lvl.rows; r++) {
      for (let c = 0; c < lvl.columns; c++) {
        const itemId = lvl.grid[r]?.cells[c] ?? -1;
        const hasBonus = lvl.grid[r]?.bonusItems[c] ?? false;
        const disabled = lvl.grid[r]?.disabled[c] ?? false;
        const highlighted = lvl.grid[r]?.highlighted[c] ?? false;

        const palette = itemId >= 0 ? this.ctx.items.find(i => i.id === itemId) : null;
        const bg = disabled ? '#090d16' : palette ? palette.overlayColor : '#283548';
        const border = highlighted ? '2px solid #60a5fa' : disabled ? '1px dashed #475569' : '1px solid #334155';

        gridHtml += `
          <div data-cell="${r},${c}" style="width:${cellPx}px;height:${cellPx}px;background:${bg};border:${border};border-radius:6px;display:flex;align-items:center;justify-content:center;cursor:pointer;position:relative;font-size:11px;">
            ${disabled ? '<span style="color:#64748b;">✕</span>' : ''}
            ${hasBonus ? `<img src="${SPRITE_URLS.bonus0}" style="width:70%;height:70%;pointer-events:none;" />` : ''}
          </div>
        `;
      }
    }
    gridHtml += '</div>';
    gridHtml += `<div style="margin-top:8px;font-size:12px;color:#94a3b8;">Left-click: apply brush • Right-click: toggle disable</div>`;
    gridCard.innerHTML = gridHtml;

    gridCard.querySelectorAll('[data-cell]').forEach(el => {
      const [r, c] = (el as HTMLElement).dataset.cell!.split(',').map(Number);
      el.addEventListener('click', () => {
        this.applyLevelBrush(r, c);
        this.render();
      });
      el.addEventListener('contextmenu', e => {
        e.preventDefault();
        lvl.grid[r].disabled[c] = !lvl.grid[r].disabled[c];
        if (lvl.grid[r].disabled[c]) {
          lvl.grid[r].cells[c] = -1;
          lvl.grid[r].bonusItems[c] = false;
        }
        this.render();
      });
    });

    // Right Column: Controls
    const controls = document.createElement('div');
    controls.style.cssText = 'width:min(420px,100%);display:flex;flex-direction:column;gap:12px;';

    const colorSwatches = this.ctx.items
      .map(
        it => `
        <button data-color="${it.id}" title="${it.name}" style="width:32px;height:32px;border-radius:8px;border:${
          this.selectedColorId === it.id && this.brush === 'paint' ? '3px solid #fff' : '1px solid #475569'
        };background:${it.overlayColor};cursor:pointer;"></button>
      `,
      )
      .join('');

    const bonusTargetsHtml =
      lvl.levelType === 'CollectItems'
        ? this.ctx.bonuses
            .map(b => {
              const existing = lvl.targets.find(t => t.type === 'bonus' && t.bonusItemId === b.id);
              const val = existing?.amount ?? 0;
              return `
                <div style="display:flex;align-items:center;gap:6px;background:#0f172a;padding:4px 8px;border-radius:8px;">
                  <img src="${SPRITE_URLS[`bonus${b.id}` as keyof typeof SPRITE_URLS]}" style="width:22px;height:22px;" />
                  <input data-bonus-target="${b.id}" type="number" min="0" max="99" value="${val}" style="width:48px;background:#1e293b;color:#fff;border:1px solid #475569;border-radius:6px;padding:2px 4px;" />
                </div>
              `;
            })
            .join('')
        : `<label style="display:flex;align-items:center;gap:8px;">Score Target:
            <input id="ed-score-target" type="number" min="10" step="10" value="${lvl.targets[0]?.amount ?? 200}" style="width:90px;background:#0f172a;color:#fff;border:1px solid #475569;border-radius:6px;padding:4px 8px;" />
           </label>`;

    controls.innerHTML = `
      <section style="background:#1e293b;padding:12px;border-radius:12px;border:1px solid #334155;">
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
          <button id="lvl-prev" style="padding:6px 10px;border:none;border-radius:6px;background:#334155;color:#fff;cursor:pointer;">◀</button>
          <span style="font-weight:700;">Level ${lvl.id} / ${allLevels.length}</span>
          <button id="lvl-next" style="padding:6px 10px;border:none;border-radius:6px;background:#334155;color:#fff;cursor:pointer;">▶</button>
          <button id="lvl-new" style="padding:6px 10px;border:none;border-radius:6px;background:#10b981;color:#fff;font-weight:700;cursor:pointer;">+ New</button>
          <button id="lvl-del" style="padding:6px 10px;border:none;border-radius:6px;background:#ef4444;color:#fff;font-weight:700;cursor:pointer;">Del</button>
        </div>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
          <button id="lvl-save" style="flex:1;padding:8px;border:none;border-radius:8px;background:#3b82f6;color:#fff;font-weight:700;cursor:pointer;">Save Level</button>
          <button id="lvl-play" style="flex:1;padding:8px;border:none;border-radius:8px;background:#22c55e;color:#052e16;font-weight:800;cursor:pointer;">▶ Play Test</button>
          <button id="lvl-export" style="padding:8px 10px;border:none;border-radius:8px;background:#475569;color:#fff;cursor:pointer;">Export JSON</button>
        </div>
      </section>

      <section style="background:#1e293b;padding:12px;border-radius:12px;border:1px solid #334155;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;gap:8px;align-items:center;">
          <label>Rows <input id="ed-rows" type="number" min="4" max="12" value="${lvl.rows}" style="width:52px;background:#0f172a;color:#fff;border:1px solid #475569;border-radius:6px;padding:4px;" /></label>
          <label>Cols <input id="ed-cols" type="number" min="4" max="12" value="${lvl.columns}" style="width:52px;background:#0f172a;color:#fff;border:1px solid #475569;border-radius:6px;padding:4px;" /></label>
          <button id="ed-resize" style="padding:5px 10px;border:none;border-radius:6px;background:#3b82f6;color:#fff;cursor:pointer;">Resize</button>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <span>Type:</span>
          <select id="ed-type" style="background:#0f172a;color:#fff;border:1px solid #475569;border-radius:6px;padding:4px 8px;">
            <option value="Score" ${lvl.levelType === 'Score' ? 'selected' : ''}>Score</option>
            <option value="CollectItems" ${lvl.levelType === 'CollectItems' ? 'selected' : ''}>CollectItems</option>
          </select>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">${bonusTargetsHtml}</div>
      </section>

      <section style="background:#1e293b;padding:12px;border-radius:12px;border:1px solid #334155;">
        <div style="font-weight:700;margin-bottom:6px;">Brushes</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">${colorSwatches}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button data-brush="bonus" style="padding:6px 10px;border:none;border-radius:6px;background:${this.brush === 'bonus' ? '#f59e0b' : '#334155'};color:#fff;cursor:pointer;">+ Bonus</button>
          <button data-brush="erase" style="padding:6px 10px;border:none;border-radius:6px;background:${this.brush === 'erase' ? '#ef4444' : '#334155'};color:#fff;cursor:pointer;">Erase (X)</button>
          <button data-brush="highlight" style="padding:6px 10px;border:none;border-radius:6px;background:${this.brush === 'highlight' ? '#3b82f6' : '#334155'};color:#fff;cursor:pointer;">Highlight</button>
          <button data-brush="disable" style="padding:6px 10px;border:none;border-radius:6px;background:${this.brush === 'disable' ? '#64748b' : '#334155'};color:#fff;cursor:pointer;">Disable</button>
          <button id="ed-clear" style="padding:6px 10px;border:none;border-radius:6px;background:#475569;color:#fff;cursor:pointer;">Clear All</button>
        </div>
      </section>

      <section style="background:#1e293b;padding:12px;border-radius:12px;border:1px solid #334155;">
        <div style="font-weight:700;margin-bottom:6px;">Procedural Generator</div>
        <label style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
          Empty %: <span id="ed-empty-val">${this.emptyPercent}%</span>
          <input id="ed-empty" type="range" min="10" max="95" value="${this.emptyPercent}" style="flex:1;" />
        </label>
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input id="ed-sym" type="checkbox" ${this.symmetrical ? 'checked' : ''} /> Symmetrical
          </label>
          <button id="ed-randomize" style="padding:7px 14px;border:none;border-radius:8px;background:#8b5cf6;color:#fff;font-weight:700;cursor:pointer;">Randomize</button>
        </div>
      </section>
    `;

    body.appendChild(gridCard);
    body.appendChild(controls);

    // Wire events
    controls.querySelector('#lvl-prev')?.addEventListener('click', () => {
      if (this.currentLevelIndex > 0) {
        this.currentLevelIndex--;
        this.draftLevel = structuredClone(allLevels[this.currentLevelIndex]);
        this.render();
      }
    });
    controls.querySelector('#lvl-next')?.addEventListener('click', () => {
      if (this.currentLevelIndex < allLevels.length - 1) {
        this.currentLevelIndex++;
        this.draftLevel = structuredClone(allLevels[this.currentLevelIndex]);
        this.render();
      }
    });
    controls.querySelector('#lvl-new')?.addEventListener('click', () => {
      const created = this.ctx.levels.createNewLevel();
      this.currentLevelIndex = this.ctx.levels.getAllLevels().length - 1;
      this.draftLevel = structuredClone(created);
      this.render();
    });
    controls.querySelector('#lvl-del')?.addEventListener('click', () => {
      this.ctx.levels.deleteCustomLevel(lvl.id);
      const updated = this.ctx.levels.getAllLevels();
      this.currentLevelIndex = Math.min(this.currentLevelIndex, updated.length - 1);
      this.draftLevel = structuredClone(updated[this.currentLevelIndex]);
      this.render();
    });
    controls.querySelector('#lvl-save')?.addEventListener('click', () => {
      this.ctx.levels.saveLevel(this.draftLevel);
    });
    controls.querySelector('#lvl-play')?.addEventListener('click', () => {
      this.ctx.levels.saveLevel(this.draftLevel);
      this.close();
      this.ctx.onSceneNavigate?.('Game', {
        mode: 'Adventure',
        levelNumber: Number(this.draftLevel.id),
        fromEditor: true,
      });
    });
    controls.querySelector('#lvl-export')?.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(this.draftLevel, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${this.draftLevel.name}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    controls.querySelector('#ed-resize')?.addEventListener('click', () => {
      const nr = Math.max(4, Math.min(12, Number((controls.querySelector('#ed-rows') as HTMLInputElement).value)));
      const nc = Math.max(4, Math.min(12, Number((controls.querySelector('#ed-cols') as HTMLInputElement).value)));
      this.resizeDraftGrid(nr, nc);
      this.render();
    });

    controls.querySelector('#ed-type')?.addEventListener('change', e => {
      lvl.levelType = (e.target as HTMLSelectElement).value as LevelType;
      if (lvl.levelType === 'Score') {
        lvl.targets = [{ type: 'score', bonusItemId: null, amount: 200 }];
      } else {
        lvl.targets = [{ type: 'bonus', bonusItemId: 0, amount: 5 }];
      }
      this.render();
    });

    controls.querySelector('#ed-score-target')?.addEventListener('change', e => {
      const amt = Math.max(10, Number((e.target as HTMLInputElement).value));
      lvl.targets = [{ type: 'score', bonusItemId: null, amount: amt }];
    });

    controls.querySelectorAll('[data-bonus-target]').forEach(inp => {
      inp.addEventListener('change', () => {
        const list: LevelDef['targets'] = [];
        controls.querySelectorAll('[data-bonus-target]').forEach(el => {
          const bId = Number((el as HTMLElement).dataset.bonusTarget);
          const amt = Math.max(0, Number((el as HTMLInputElement).value));
          if (amt > 0) list.push({ type: 'bonus', bonusItemId: bId, amount: amt });
        });
        lvl.targets = list;
      });
    });

    controls.querySelectorAll('[data-color]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.selectedColorId = Number((btn as HTMLElement).dataset.color);
        this.brush = 'paint';
        this.render();
      });
    });
    controls.querySelectorAll('[data-brush]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.brush = (btn as HTMLElement).dataset.brush as BrushMode;
        this.render();
      });
    });
    controls.querySelector('#ed-clear')?.addEventListener('click', () => {
      for (const row of lvl.grid) {
        row.cells.fill(-1);
        row.bonusItems.fill(false);
        row.disabled.fill(false);
        row.highlighted.fill(false);
      }
      this.render();
    });

    const emptySlider = controls.querySelector('#ed-empty') as HTMLInputElement;
    emptySlider.addEventListener('input', () => {
      this.emptyPercent = Number(emptySlider.value);
      const lbl = controls.querySelector('#ed-empty-val');
      if (lbl) lbl.textContent = `${this.emptyPercent}%`;
    });
    controls.querySelector('#ed-sym')?.addEventListener('change', e => {
      this.symmetrical = (e.target as HTMLInputElement).checked;
    });
    controls.querySelector('#ed-randomize')?.addEventListener('click', () => {
      this.draftLevel = this.ctx.levels.generateProceduralLevel(
        this.draftLevel,
        this.emptyPercent,
        this.symmetrical,
        this.draftLevel.levelType,
      );
      this.render();
    });
  }

  private applyLevelBrush(r: number, c: number): void {
    const row = this.draftLevel.grid[r];
    if (!row) return;
    if (this.brush === 'paint') {
      row.disabled[c] = false;
      row.cells[c] = this.selectedColorId;
    } else if (this.brush === 'bonus') {
      row.disabled[c] = false;
      row.cells[c] = 0;
      row.bonusItems[c] = !row.bonusItems[c];
    } else if (this.brush === 'erase') {
      row.cells[c] = -1;
      row.bonusItems[c] = false;
      row.disabled[c] = false;
    } else if (this.brush === 'highlight') {
      row.highlighted[c] = !row.highlighted[c];
    } else if (this.brush === 'disable') {
      row.disabled[c] = !row.disabled[c];
      if (row.disabled[c]) {
        row.cells[c] = -1;
        row.bonusItems[c] = false;
      }
    }
  }

  private resizeDraftGrid(newRows: number, newCols: number): void {
    const old = this.draftLevel.grid;
    this.draftLevel.rows = newRows;
    this.draftLevel.columns = newCols;
    this.draftLevel.grid = Array.from({ length: newRows }, (_, r) => ({
      cells: Array.from({ length: newCols }, (_, c) => old[r]?.cells[c] ?? -1),
      bonusItems: Array.from({ length: newCols }, (_, c) => old[r]?.bonusItems[c] ?? false),
      disabled: Array.from({ length: newCols }, (_, c) => old[r]?.disabled[c] ?? false),
      highlighted: Array.from({ length: newCols }, (_, c) => old[r]?.highlighted[c] ?? false),
    }));
  }

  private renderShapeEditor(body: HTMLElement): void {
    const shape = this.draftShapes[this.currentShapeIndex];
    if (!shape) return;

    const card = document.createElement('div');
    card.style.cssText = 'background:#1e293b;padding:16px;border-radius:16px;border:1px solid #334155;width:min(420px,100%);';

    let gridHtml = `<div style="display:grid;grid-template-columns:repeat(5,52px);gap:6px;justify-content:center;margin:14px 0;">`;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const active = shape.grid[r]?.[c] ?? false;
        gridHtml += `<button data-scell="${r},${c}" style="width:52px;height:52px;border-radius:10px;border:1px solid #475569;background:${
          active ? '#3b82f6' : '#0f172a'
        };cursor:pointer;"></button>`;
      }
    }
    gridHtml += '</div>';

    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <button id="sh-prev" style="padding:6px 12px;border:none;border-radius:6px;background:#334155;color:#fff;cursor:pointer;">◀</button>
        <strong>${shape.id} (${this.currentShapeIndex + 1}/${this.draftShapes.length})</strong>
        <button id="sh-next" style="padding:6px 12px;border:none;border-radius:6px;background:#334155;color:#fff;cursor:pointer;">▶</button>
      </div>
      ${gridHtml}
      <div style="display:flex;flex-direction:column;gap:8px;">
        <label style="display:flex;justify-content:space-between;">Score for Spawn:
          <input id="sh-score" type="number" min="0" value="${shape.scoreForSpawn}" style="width:90px;background:#0f172a;color:#fff;border:1px solid #475569;border-radius:6px;padding:4px;" />
        </label>
        <label style="display:flex;justify-content:space-between;">Chance (0-1):
          <input id="sh-chance" type="number" min="0.05" max="1" step="0.05" value="${shape.chanceForSpawn}" style="width:90px;background:#0f172a;color:#fff;border:1px solid #475569;border-radius:6px;padding:4px;" />
        </label>
        <label style="display:flex;justify-content:space-between;">Spawn from Level:
          <input id="sh-level" type="number" min="1" value="${shape.spawnFromLevel}" style="width:90px;background:#0f172a;color:#fff;border:1px solid #475569;border-radius:6px;padding:4px;" />
        </label>
        <div style="display:flex;gap:8px;margin-top:6px;">
          <button id="sh-clear" style="flex:1;padding:8px;border:none;border-radius:8px;background:#475569;color:#fff;cursor:pointer;">Clear</button>
          <button id="sh-save" style="flex:1;padding:8px;border:none;border-radius:8px;background:#22c55e;color:#052e16;font-weight:800;cursor:pointer;">Save Shapes</button>
        </div>
      </div>
    `;

    body.appendChild(card);

    card.querySelectorAll('[data-scell]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [r, c] = (btn as HTMLElement).dataset.scell!.split(',').map(Number);
        shape.grid[r][c] = !shape.grid[r][c];
        this.render();
      });
    });
    card.querySelector('#sh-prev')?.addEventListener('click', () => {
      if (this.currentShapeIndex > 0) {
        this.currentShapeIndex--;
        this.render();
      }
    });
    card.querySelector('#sh-next')?.addEventListener('click', () => {
      if (this.currentShapeIndex < this.draftShapes.length - 1) {
        this.currentShapeIndex++;
        this.render();
      }
    });
    card.querySelector('#sh-score')?.addEventListener('change', e => {
      shape.scoreForSpawn = Math.max(0, Number((e.target as HTMLInputElement).value));
    });
    card.querySelector('#sh-chance')?.addEventListener('change', e => {
      shape.chanceForSpawn = Math.max(0.05, Math.min(1, Number((e.target as HTMLInputElement).value)));
    });
    card.querySelector('#sh-level')?.addEventListener('change', e => {
      shape.spawnFromLevel = Math.max(1, Number((e.target as HTMLInputElement).value));
    });
    card.querySelector('#sh-clear')?.addEventListener('click', () => {
      shape.grid = Array.from({ length: 5 }, () => Array(5).fill(false));
      this.render();
    });
    card.querySelector('#sh-save')?.addEventListener('click', () => {
      this.ctx.levels.saveShapes(this.draftShapes);
    });
  }
}
