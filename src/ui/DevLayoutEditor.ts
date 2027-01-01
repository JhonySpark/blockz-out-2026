import * as Phaser from 'phaser';
import {
  resetMapChapterPoints,
  saveDevElementPos,
  saveMapChapterPoints,
} from './devLayoutStorage';

interface EditableTarget {
  id: string;
  label: string;
  obj: Phaser.GameObjects.GameObject & { x: number; y: number };
  isMapNode: boolean;
  mapPointIndex?: number;
  mapChapterKey?: string;
}

const LOGICAL_W = 720;
const LOGICAL_H = 1280;

/**
 * Development-only visual position editor overlay.
 * Activated via `F2` key or the corner toggle button (only mounted when `import.meta.env.DEV` is true).
 * Allows clicking any element on screen or picking from the list, adjusting X/Y with sliders
 * and fine nudge buttons, and copying coordinates or full chapter `points` arrays.
 */
export class DevLayoutEditor {
  private readonly root: HTMLElement;
  private readonly game: Phaser.Game;
  private active = false;

  private toggleBtn!: HTMLButtonElement;
  private panel!: HTMLDivElement;
  private highlightBox!: HTMLDivElement;
  private clickShield!: HTMLDivElement;

  private targets: EditableTarget[] = [];
  private selected: EditableTarget | null = null;
  private dragging = false;
  private dragOffsetX = 0;
  private dragOffsetY = 0;

  constructor(root: HTMLElement, game: Phaser.Game) {
    this.root = root;
    this.game = game;
    this.mountControls();
    window.addEventListener('pointermove', e => this.handleCanvasDrag(e));
    window.addEventListener('pointerup', () => {
      if (this.dragging) {
        this.dragging = false;
        this.persistCurrentLayout(false);
      }
    });
    window.addEventListener('pointercancel', () => {
      if (this.dragging) {
        this.dragging = false;
        this.persistCurrentLayout(false);
      }
    });
    window.addEventListener('keydown', e => {
      if (e.key === 'F2') {
        e.preventDefault();
        this.toggle();
      } else if (e.key === 'Escape' && this.active) {
        this.setActive(false);
      }
    });
  }

  private mountControls(): void {
    // Discreet DEV toggle button at bottom-left corner (above tab bar)
    const btn = document.createElement('button');
    btn.id = 'dev-layout-toggle';
    btn.textContent = '📐 POS (F2)';
    btn.title = 'Abrir Editor de Posições (F2)';
    btn.style.cssText = `
      position: fixed; left: 8px; bottom: 8px; z-index: 95;
      padding: 6px 10px; border-radius: 10px; border: 2px solid #38bdf8;
      background: rgba(7, 19, 43, 0.9); color: #38bdf8;
      font-family: 'Segoe UI', system-ui, sans-serif; font-size: 12px; font-weight: 700;
      cursor: pointer; box-shadow: 0 4px 12px rgba(0,0,0,0.5);
    `;
    btn.addEventListener('click', () => this.toggle());
    this.root.appendChild(btn);
    this.toggleBtn = btn;

    // Transparent click-catcher over the canvas when editor is active (intercepts clicks to select elements)
    const shield = document.createElement('div');
    shield.style.cssText = `
      position: fixed; inset: 0; z-index: 80; display: none; cursor: crosshair;
      background: rgba(0, 0, 0, 0.04);
    `;
    shield.addEventListener('pointerdown', e => {
      e.stopPropagation();
      e.preventDefault();
      this.handleCanvasPick(e);
    });
    shield.addEventListener('pointerup', e => {
      e.stopPropagation();
      e.preventDefault();
      this.dragging = false;
    });
    shield.addEventListener('click', e => {
      e.stopPropagation();
      e.preventDefault();
    });
    this.root.appendChild(shield);
    this.clickShield = shield;

    // Selection reticle highlight box
    const hl = document.createElement('div');
    hl.style.cssText = `
      position: fixed; z-index: 85; display: none; pointer-events: none;
      width: 56px; height: 56px; margin-left: -28px; margin-top: -28px;
      border: 2.5px dashed #f43f5e; border-radius: 10px;
      box-shadow: 0 0 0 2px rgba(255,255,255,0.85), inset 0 0 12px rgba(244,63,94,0.35);
    `;
    hl.innerHTML = `<div style="position:absolute;left:50%;top:50%;width:8px;height:8px;margin:-4px 0 0 -4px;border-radius:50%;background:#f43f5e;border:1.5px solid #fff;"></div>`;
    this.root.appendChild(hl);
    this.highlightBox = hl;

    // Compact floating editor panel on right side
    const panel = document.createElement('div');
    panel.style.cssText = `
      position: fixed; right: 10px; top: 10px; z-index: 90; display: none;
      width: min(295px, calc(100vw - 20px)); max-height: calc(100vh - 20px); overflow-y: auto;
      background: rgba(11, 22, 46, 0.94); border: 2px solid #38bdf8; border-radius: 16px;
      padding: 12px; color: #f8fafc; font-family: 'Segoe UI', system-ui, sans-serif;
      box-shadow: 0 16px 40px rgba(0,0,0,0.65); backdrop-filter: blur(6px);
    `;
    this.root.appendChild(panel);
    this.panel = panel;
  }

  public toggle(): void {
    this.setActive(!this.active);
  }

  public setActive(on: boolean): void {
    this.active = on;
    this.dragging = false;
    this.toggleBtn.style.background = on ? '#f43f5e' : 'rgba(7, 19, 43, 0.9)';
    this.toggleBtn.style.color = on ? '#ffffff' : '#38bdf8';
    this.toggleBtn.style.borderColor = on ? '#fda4af' : '#38bdf8';
    this.clickShield.style.display = on ? 'block' : 'none';
    this.panel.style.display = on ? 'block' : 'none';

    if (on) {
      // Completely disable Phaser canvas input while in DEV POS mode
      this.game.input.enabled = false;
      this.scanActiveScene();
      if (!this.selected && this.targets.length > 0) {
        this.selected = this.targets[0];
      }
      this.renderPanel();
      this.updateHighlight();
    } else {
      this.highlightBox.style.display = 'none';
      // Re-enable Phaser input after the current pointer/click finishes
      window.setTimeout(() => {
        if (!this.active) this.game.input.enabled = true;
      }, 100);
    }
  }

  private getActiveScene(): Phaser.Scene | null {
    const active = this.game.scene.getScenes(true);
    return active[0] ?? null;
  }

  private scanActiveScene(): void {
    const scene = this.getActiveScene();
    this.targets = [];
    if (!scene) return;

    const seen = new Set<Phaser.GameObjects.GameObject>();
    const visit = (list: Phaser.GameObjects.GameObject[], prefix = '') => {
      for (const obj of list) {
        if (seen.has(obj)) continue;
        seen.add(obj);

        const anyObj = obj as unknown as {
          x?: number;
          y?: number;
          name?: string;
          type?: string;
          visible?: boolean;
          list?: Phaser.GameObjects.GameObject[];
          getData?: (k: string) => unknown;
          text?: string;
          texture?: { key?: string };
        };

        if (anyObj.visible === false) continue;

        const devLabel = typeof anyObj.getData === 'function' ? (anyObj.getData('devLabel') as string | undefined) : undefined;
        const mapIdx = typeof anyObj.getData === 'function' ? (anyObj.getData('mapPointIndex') as number | undefined) : undefined;
        const mapChapterKey = typeof anyObj.getData === 'function' ? (anyObj.getData('mapChapterKey') as string | undefined) : undefined;

        if (mapIdx !== undefined && typeof anyObj.x === 'number' && typeof anyObj.y === 'number') {
          this.targets.push({
            id: `map_${mapIdx}`,
            label: devLabel ?? `Nó Mapa #${mapIdx + 1}`,
            obj: obj as Phaser.GameObjects.GameObject & { x: number; y: number },
            isMapNode: true,
            mapPointIndex: mapIdx,
            mapChapterKey,
          });
          // Don't recurse into map node children; move the whole node as one unit
          continue;
        }

        if (anyObj.type === 'Container' && Array.isArray(anyObj.list)) {
          if (devLabel && typeof anyObj.x === 'number' && typeof anyObj.y === 'number') {
            this.targets.push({
              id: `c_${this.targets.length}`,
              label: devLabel,
              obj: obj as Phaser.GameObjects.GameObject & { x: number; y: number },
              isMapNode: false,
            });
          }
          visit(anyObj.list, devLabel ? `${devLabel}/` : prefix);
          continue;
        }

        // Skip full-screen background images and unnamed graphics/zones
        if (anyObj.type === 'Zone' || anyObj.type === 'Graphics') continue;
        if (typeof anyObj.x === 'number' && typeof anyObj.y === 'number') {
          if (anyObj.type === 'Image' && anyObj.x === LOGICAL_W / 2 && anyObj.y === LOGICAL_H / 2) continue;
          const baseName =
            devLabel ||
            anyObj.name ||
            (anyObj.text ? `Texto "${anyObj.text.slice(0, 14)}"` : anyObj.texture?.key ? `Img (${anyObj.texture.key})` : anyObj.type ?? 'Obj');
          this.targets.push({
            id: `o_${this.targets.length}`,
            label: `${prefix}${baseName}`,
            obj: obj as Phaser.GameObjects.GameObject & { x: number; y: number },
            isMapNode: false,
          });
        }
      }
    };

    visit(scene.children.list);
    // Sort map nodes first in order 1..10
    this.targets.sort((a, b) => {
      if (a.isMapNode && b.isMapNode) return (a.mapPointIndex ?? 0) - (b.mapPointIndex ?? 0);
      if (a.isMapNode) return -1;
      if (b.isMapNode) return 1;
      return 0;
    });
  }

  private getWorldPos(obj: Phaser.GameObjects.GameObject & { x: number; y: number }): { x: number; y: number } {
    let wx = obj.x;
    let wy = obj.y;
    let parent = obj.parentContainer;
    while (parent) {
      wx += parent.x;
      wy += parent.y;
      parent = parent.parentContainer;
    }
    return { x: wx, y: wy };
  }

  private clientToLogical(clientX: number, clientY: number): { lx: number; ly: number } | null {
    const rect = this.game.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      lx: ((clientX - rect.left) / rect.width) * LOGICAL_W,
      ly: ((clientY - rect.top) / rect.height) * LOGICAL_H,
    };
  }

  private handleCanvasPick(e: PointerEvent): void {
    const pt = this.clientToLogical(e.clientX, e.clientY);
    if (!pt) return;

    this.scanActiveScene();
    let best: EditableTarget | null = null;
    let bestDist = 72; // max pick radius in logical px

    for (const t of this.targets) {
      const wp = this.getWorldPos(t.obj);
      const d = Math.hypot(wp.x - pt.lx, wp.y - pt.ly);
      const weighted = t.isMapNode ? d * 0.75 : d;
      if (weighted < bestDist) {
        bestDist = weighted;
        best = t;
      }
    }

    if (best) {
      this.selected = best;
      const wp = this.getWorldPos(best.obj);
      this.dragOffsetX = pt.lx - wp.x;
      this.dragOffsetY = pt.ly - wp.y;
      this.dragging = true;
      this.renderPanel();
      this.updateHighlight();
    }
  }

  private handleCanvasDrag(e: PointerEvent): void {
    if (!this.active || !this.dragging || !this.selected) return;
    const pt = this.clientToLogical(e.clientX, e.clientY);
    if (!pt) return;

    const targetWorldX = pt.lx - this.dragOffsetX;
    const targetWorldY = pt.ly - this.dragOffsetY;

    // Convert desired world position back to local coordinates inside parentContainer (if any)
    let parentX = 0;
    let parentY = 0;
    let parent = this.selected.obj.parentContainer;
    while (parent) {
      parentX += parent.x;
      parentY += parent.y;
      parent = parent.parentContainer;
    }

    const localX = Math.max(0, Math.min(LOGICAL_W, Math.round(targetWorldX - parentX)));
    const localY = Math.max(0, Math.min(LOGICAL_H, Math.round(targetWorldY - parentY)));
    this.setSelectedPos(localX, localY);

    // Sync sliders & numeric inputs live without re-rendering the entire panel
    const sliderX = this.panel.querySelector('#dev-slider-x') as HTMLInputElement | null;
    const sliderY = this.panel.querySelector('#dev-slider-y') as HTMLInputElement | null;
    const numX = this.panel.querySelector('#dev-num-x') as HTMLInputElement | null;
    const numY = this.panel.querySelector('#dev-num-y') as HTMLInputElement | null;
    if (sliderX) sliderX.value = String(localX);
    if (sliderY) sliderY.value = String(localY);
    if (numX) numX.value = String(localX);
    if (numY) numY.value = String(localY);
  }

  private updateHighlight(): void {
    if (!this.active || !this.selected) {
      this.highlightBox.style.display = 'none';
      return;
    }
    const canvas = this.game.canvas;
    const rect = canvas.getBoundingClientRect();
    const wp = this.getWorldPos(this.selected.obj);
    const sx = rect.left + (wp.x / LOGICAL_W) * rect.width;
    const sy = rect.top + (wp.y / LOGICAL_H) * rect.height;

    this.highlightBox.style.display = 'block';
    this.highlightBox.style.left = `${sx}px`;
    this.highlightBox.style.top = `${sy}px`;
  }

  private setSelectedPos(newX: number, newY: number): void {
    if (!this.selected) return;
    this.selected.obj.x = Math.round(newX);
    this.selected.obj.y = Math.round(newY);
    this.updateHighlight();
    this.persistCurrentLayout(false);
  }

  private async persistCurrentLayout(showToast = true, writeToSource = false): Promise<void> {
    const statusEl = this.panel.querySelector('#dev-status') as HTMLElement | null;
    const mapNodes = this.targets.filter(t => t.isMapNode && t.mapChapterKey);
    if (mapNodes.length > 0 && mapNodes[0].mapChapterKey) {
      const chapterKey = mapNodes[0].mapChapterKey;
      const ordered = [...mapNodes].sort((a, b) => (a.mapPointIndex ?? 0) - (b.mapPointIndex ?? 0));
      const pts: Array<[number, number]> = ordered.map(n => [Math.round(n.obj.x), Math.round(n.obj.y)]);
      saveMapChapterPoints(chapterKey, pts);

      if (writeToSource) {
        try {
          const res = await fetch('/__dev/save-map-chapters', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ bgKey: chapterKey, points: pts }),
          });
          if (res.ok) {
            resetMapChapterPoints(chapterKey);
            if (statusEl) statusEl.textContent = '✓ Salvo no código (data/map-chapters.json)!';
            return;
          }
        } catch {
          // fallback message below
        }
        if (statusEl) statusEl.textContent = 'Salvo local (rode via npm run dev p/ gravar no arquivo)';
        return;
      }
    } else if (this.selected) {
      const sceneKey = this.getActiveScene()?.scene.key ?? 'Scene';
      const name = this.selected.obj.name || this.selected.label;
      saveDevElementPos(sceneKey, name, this.selected.obj.x, this.selected.obj.y);
    }
    if (showToast && statusEl) {
      statusEl.textContent = '✓ Posições salvas localmente!';
    }
  }

  private renderPanel(): void {
    const sceneKey = this.getActiveScene()?.scene.key ?? '?';
    const sel = this.selected;
    const curX = sel ? Math.round(sel.obj.x) : 0;
    const curY = sel ? Math.round(sel.obj.y) : 0;
    const hasMapNodes = this.targets.some(t => t.isMapNode);

    const optionsHtml = this.targets
      .map(
        t => `<option value="${t.id}" ${sel?.id === t.id ? 'selected' : ''}>${t.isMapNode ? '📍 ' : ''}${t.label}</option>`,
      )
      .join('');

    this.panel.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <strong style="font-size:13px;color:#38bdf8;">📐 DEV POS • ${sceneKey}</strong>
        <div style="display:flex;gap:4px;">
          <button id="dev-rescan" style="padding:3px 7px;border:none;border-radius:6px;background:#1e3a8a;color:#fff;font-size:11px;cursor:pointer;">↻</button>
          <button id="dev-close" style="padding:3px 8px;border:none;border-radius:6px;background:#ef4444;color:#fff;font-size:11px;cursor:pointer;">✕</button>
        </div>
      </div>

      <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">Clique e arraste na tela ou ajuste nos sliders:</div>
      <select id="dev-target-select" style="width:100%;padding:6px 8px;border-radius:8px;background:#1e293b;color:#fff;border:1px solid #475569;font-size:12px;margin-bottom:10px;">
        ${optionsHtml || '<option>Nenhum elemento</option>'}
      </select>

      ${
        sel
          ? `
        <div style="background:rgba(0,0,0,0.3);border-radius:10px;padding:8px;margin-bottom:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
            <span style="font-size:12px;font-weight:700;color:#ffd54f;">X</span>
            <div style="display:flex;align-items:center;gap:4px;">
              <button data-nudge="-5,0" style="padding:2px 6px;border:none;border-radius:5px;background:#334155;color:#fff;font-size:11px;cursor:pointer;">-5</button>
              <button data-nudge="-1,0" style="padding:2px 6px;border:none;border-radius:5px;background:#334155;color:#fff;font-size:11px;cursor:pointer;">-1</button>
              <input id="dev-num-x" type="number" value="${curX}" style="width:54px;padding:2px 4px;border-radius:5px;border:1px solid #475569;background:#0f172a;color:#fff;font-size:12px;text-align:center;" />
              <button data-nudge="1,0" style="padding:2px 6px;border:none;border-radius:5px;background:#334155;color:#fff;font-size:11px;cursor:pointer;">+1</button>
              <button data-nudge="5,0" style="padding:2px 6px;border:none;border-radius:5px;background:#334155;color:#fff;font-size:11px;cursor:pointer;">+5</button>
            </div>
          </div>
          <input id="dev-slider-x" type="range" min="0" max="${LOGICAL_W}" value="${curX}" style="width:100%;accent-color:#38bdf8;margin-bottom:10px;" />

          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
            <span style="font-size:12px;font-weight:700;color:#ffd54f;">Y</span>
            <div style="display:flex;align-items:center;gap:4px;">
              <button data-nudge="0,-5" style="padding:2px 6px;border:none;border-radius:5px;background:#334155;color:#fff;font-size:11px;cursor:pointer;">-5</button>
              <button data-nudge="0,-1" style="padding:2px 6px;border:none;border-radius:5px;background:#334155;color:#fff;font-size:11px;cursor:pointer;">-1</button>
              <input id="dev-num-y" type="number" value="${curY}" style="width:54px;padding:2px 4px;border-radius:5px;border:1px solid #475569;background:#0f172a;color:#fff;font-size:12px;text-align:center;" />
              <button data-nudge="0,1" style="padding:2px 6px;border:none;border-radius:5px;background:#334155;color:#fff;font-size:11px;cursor:pointer;">+1</button>
              <button data-nudge="0,5" style="padding:2px 6px;border:none;border-radius:5px;background:#334155;color:#fff;font-size:11px;cursor:pointer;">+5</button>
            </div>
          </div>
          <input id="dev-slider-y" type="range" min="0" max="${LOGICAL_H}" value="${curY}" style="width:100%;accent-color:#f43f5e;" />
        </div>
      `
          : ''
      }

      <div style="display:flex;flex-direction:column;gap:6px;">
        <button id="dev-save-all" style="padding:8px;border:none;border-radius:8px;background:#16a34a;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">💾 Salvar no Código</button>
        <button id="dev-copy-one" style="padding:7px;border:none;border-radius:8px;background:#2563eb;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Copiar [X, Y] do Selecionado</button>
        ${
          hasMapNodes
            ? `
              <button id="dev-copy-map" style="padding:7px;border:none;border-radius:8px;background:#7c3aed;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Copiar Array de 10 Pontos</button>
              <button id="dev-reset-map" style="padding:6px;border:none;border-radius:8px;background:#475569;color:#e2e8f0;font-size:11px;cursor:pointer;">↺ Resetar Capítulo</button>
            `
            : ''
        }
      </div>
      <div id="dev-status" style="margin-top:6px;font-size:11px;color:#4ade80;min-height:15px;text-align:center;">Auto-save ativo</div>
    `;

    this.panel.querySelector('#dev-close')?.addEventListener('click', () => this.setActive(false));
    this.panel.querySelector('#dev-rescan')?.addEventListener('click', () => {
      this.scanActiveScene();
      this.renderPanel();
      this.updateHighlight();
    });

    this.panel.querySelector('#dev-target-select')?.addEventListener('change', e => {
      const id = (e.target as HTMLSelectElement).value;
      this.selected = this.targets.find(t => t.id === id) ?? null;
      this.renderPanel();
      this.updateHighlight();
    });

    const sliderX = this.panel.querySelector('#dev-slider-x') as HTMLInputElement | null;
    const sliderY = this.panel.querySelector('#dev-slider-y') as HTMLInputElement | null;
    const numX = this.panel.querySelector('#dev-num-x') as HTMLInputElement | null;
    const numY = this.panel.querySelector('#dev-num-y') as HTMLInputElement | null;
    const statusEl = this.panel.querySelector('#dev-status') as HTMLElement;

    const syncInputs = (x: number, y: number) => {
      this.setSelectedPos(x, y);
      if (sliderX) sliderX.value = String(Math.round(x));
      if (sliderY) sliderY.value = String(Math.round(y));
      if (numX) numX.value = String(Math.round(x));
      if (numY) numY.value = String(Math.round(y));
    };

    sliderX?.addEventListener('input', () => syncInputs(Number(sliderX.value), Number(sliderY?.value ?? 0)));
    sliderY?.addEventListener('input', () => syncInputs(Number(sliderX?.value ?? 0), Number(sliderY.value)));
    numX?.addEventListener('input', () => syncInputs(Number(numX.value), Number(numY?.value ?? 0)));
    numY?.addEventListener('input', () => syncInputs(Number(numX?.value ?? 0), Number(numY.value)));

    this.panel.querySelectorAll('[data-nudge]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!this.selected) return;
        const [dx, dy] = (btn as HTMLElement).dataset.nudge!.split(',').map(Number);
        syncInputs(this.selected.obj.x + dx, this.selected.obj.y + dy);
      });
    });

    this.panel.querySelector('#dev-save-all')?.addEventListener('click', () => {
      void this.persistCurrentLayout(true, true);
    });

    this.panel.querySelector('#dev-reset-map')?.addEventListener('click', () => {
      const node = this.targets.find(t => t.isMapNode && t.mapChapterKey);
      if (node?.mapChapterKey) {
        resetMapChapterPoints(node.mapChapterKey);
        statusEl.textContent = 'Capítulo resetado! Recarregando...';
        this.getActiveScene()?.scene.restart();
        window.setTimeout(() => {
          this.scanActiveScene();
          this.renderPanel();
          this.updateHighlight();
        }, 120);
      }
    });

    this.panel.querySelector('#dev-copy-one')?.addEventListener('click', async () => {
      if (!this.selected) return;
      const text = `[${Math.round(this.selected.obj.x)}, ${Math.round(this.selected.obj.y)}]`;
      await this.copyText(text);
      statusEl.textContent = `Copiado: ${text}`;
    });

    this.panel.querySelector('#dev-copy-map')?.addEventListener('click', async () => {
      const nodes = this.targets.filter(t => t.isMapNode);
      const coords = nodes.map(n => `[${Math.round(n.obj.x)}, ${Math.round(n.obj.y)}]`);
      const formatted = `points: [\n  ${coords.slice(0, 5).join(', ')},\n  ${coords.slice(5).join(', ')},\n]`;
      await this.copyText(formatted);
      statusEl.textContent = `Copiados ${nodes.length} pontos do capítulo!`;
    });
  }

  private async copyText(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      console.log('[DevLayoutEditor]', text);
    }
  }
}
