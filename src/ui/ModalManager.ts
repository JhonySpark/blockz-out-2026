import type { AppContext } from '../appContext';
import { SPRITE_URLS } from '../assetsManifest';
import type { PowerUpId } from '../game/types';
import type { CanonicalMode, LanguageCode } from '../services/storage';

const APP_VERSION = 'v2.0.0';

const POWER_CATALOG: Array<{ id: PowerUpId; name: string; icon: string; border: string; desc: string }> = [
  { id: 'rotate', name: 'Gira-Peça', icon: SPRITE_URLS.guiPictoRefresh, border: '#3b82f6', desc: 'Gira as peças 90°' },
  { id: 'swap', name: 'Troca-Peça', icon: SPRITE_URLS.guiIconEnergy, border: '#a855f7', desc: 'Troca o lote atual' },
  { id: 'bomb', name: 'Giga-Bomba', icon: SPRITE_URLS.guiIconBomb, border: '#ef4444', desc: 'Explode área 3×3' },
  { id: 'hammer', name: 'Martelinho', icon: SPRITE_URLS.guiIconHammer, border: '#f59e0b', desc: 'Quebra 1 bloco' },
];

const MODE_LABELS: Array<{ id: CanonicalMode; label: string }> = [
  { id: 'Classic', label: 'Clássico' },
  { id: 'GemsOut', label: 'Gems Out' },
  { id: 'TimeAttack', label: 'Time Attack' },
  { id: 'StarHunter', label: 'Star Hunter' },
];

/**
 * Renders all 6 support screens (Ranking, Shop, Inventory, Daily Bonus, Lucky Spin, Settings)
 * into `#ui-overlay` using the hypercasual GUI Pro aesthetic.
 */
export class ModalManager {
  private readonly root: HTMLElement | null;
  private readonly ctx: AppContext;
  private activeBackdrop: HTMLElement | null = null;

  constructor(root: HTMLElement | null, ctx: AppContext) {
    this.root = root;
    this.ctx = ctx;
  }

  public close(): void {
    if (this.activeBackdrop) {
      this.activeBackdrop.remove();
      this.activeBackdrop = null;
      this.ctx.audio.playSfx('bannerOut');
    }
  }

  private openCard(
    title: string,
    bodyHtml: string,
    opts?: { topLeftHtml?: string; widthPx?: number },
    onMount?: (el: HTMLElement) => void,
  ): void {
    if (!this.root) return;
    this.close();
    this.ctx.audio.playSfx('bannerIn');

    const backdrop = document.createElement('div');
    backdrop.style.cssText = `
      position: fixed; inset: 0; background: rgba(8, 12, 24, 0.80);
      display: flex; align-items: center; justify-content: center;
      padding: 14px; z-index: 40; backdrop-filter: blur(4px);
    `;

    const card = document.createElement('div');
    const maxW = opts?.widthPx ?? 430;
    card.style.cssText = `
      width: min(${maxW}px, 100%); background: linear-gradient(180deg, #0b3a82 0%, #07285e 100%);
      border: 3px solid #2a7fff; border-radius: 22px; overflow: hidden;
      color: #fff; box-shadow: 0 22px 55px rgba(0,0,0,0.72), inset 0 2px 0 rgba(255,255,255,0.18);
      position: relative; max-height: 92vh; display: flex; flex-direction: column;
      font-family: 'Lilita One', 'Segoe UI', system-ui, sans-serif;
    `;

    card.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:14px 16px 12px;background:#083378;border-bottom:2px solid #041b45;position:relative;">
        <div style="min-width:44px;z-index:1;">${opts?.topLeftHtml ?? ''}</div>
        <h2 class="gui-modal-title" style="position:absolute;left:50%;transform:translateX(-50%);pointer-events:none;">${title}</h2>
        <div style="min-width:44px;display:flex;justify-content:flex-end;z-index:1;">
          <button data-close class="gui-modal-btn" style="background:linear-gradient(180deg,#5b6b8a,#3d4b66);width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;">
            <img src="${SPRITE_URLS.guiPictoClose}" style="width:16px;height:16px;object-fit:contain;" />
          </button>
        </div>
      </div>
      <div style="padding:16px 18px 18px;overflow-y:auto;">${bodyHtml}</div>
    `;

    backdrop.appendChild(card);
    this.root.appendChild(backdrop);
    this.activeBackdrop = backdrop;

    card.querySelector('[data-close]')?.addEventListener('click', () => {
      this.ctx.audio.playSfx('click');
      this.close();
    });
    backdrop.addEventListener('click', e => {
      if (e.target === backdrop) this.close();
    });

    onMount?.(card);
  }

  private coinsBadgeHtml(): string {
    return `
      <div style="display:inline-flex;align-items:center;gap:6px;background:rgba(10,16,34,0.65);border:1px solid #4c6cb8;border-radius:999px;padding:4px 10px;">
        <img src="${SPRITE_URLS.guiIconGold}" style="width:20px;height:20px;object-fit:contain;" />
        <span style="font-size:15px;color:#ffd54f;">${this.ctx.storage.getCoins()}</span>
      </div>
    `;
  }

  /** Ranking: Title + X, Podium (1st center) + 4th-10th list + Mode selector in footer */
  public showRanking(initialMode: CanonicalMode = 'Classic'): void {
    const entries = this.ctx.storage.getLeaderboard(initialMode);
    const p1 = entries[0];
    const p2 = entries[1];
    const p3 = entries[2];
    const rest = entries.slice(3);

    const podiumCard = (entry: typeof p1 | undefined, place: number, h: number, color: string) => `
      <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;">
        <div style="font-size:13px;color:${entry?.isPlayer ? '#4cd964' : '#fff'};margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:105px;">
          ${entry ? entry.name : '-'}
        </div>
        <div style="width:100%;height:${h}px;background:${color};border-radius:12px 12px 4px 4px;border:2px solid rgba(255,255,255,0.35);display:flex;flex-direction:column;align-items:center;justify-content:center;">
          <div style="font-size:20px;color:#1a1200;">#${place}</div>
          <div style="font-size:14px;color:#1a1200;">${entry ? entry.score : 0}</div>
        </div>
      </div>
    `;

    const listHtml = rest
      .map(
        e => `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:7px 12px;border-radius:10px;margin-bottom:5px;background:${
        e.isPlayer ? 'rgba(76,217,100,0.22)' : 'rgba(0,0,0,0.25)'
      };border:${e.isPlayer ? '1px solid #4cd964' : '1px solid transparent'};">
        <span style="font-size:15px;">#${e.rank} &nbsp; ${e.name}${e.isPlayer ? ' (Você)' : ''}</span>
        <span style="color:#ffd54f;font-size:15px;">${e.score}</span>
      </div>
    `,
      )
      .join('');

    const footerModes = MODE_LABELS.map(
      m => `
      <button data-rank-mode="${m.id}" class="gui-modal-btn" style="flex:1;padding:7px 4px;border-radius:10px;font-size:12px;cursor:pointer;background:${
        m.id === initialMode ? '#ffca28' : '#24345c'
      };color:${m.id === initialMode ? '#2b1900' : '#fff'};">${m.label}</button>
    `,
    ).join('');

    const body = `
      <div style="display:flex;align-items:flex-end;gap:8px;margin-bottom:12px;padding:6px 4px;">
        ${podiumCard(p2, 2, 74, 'linear-gradient(180deg,#e2e8f0,#94a3b8)')}
        ${podiumCard(p1, 1, 98, 'linear-gradient(180deg,#ffe066,#f59e0b)')}
        ${podiumCard(p3, 3, 62, 'linear-gradient(180deg,#fdba74,#c2410c)')}
      </div>
      <div style="max-height:220px;overflow-y:auto;margin-bottom:12px;">${listHtml}</div>
      <div style="display:flex;gap:6px;">${footerModes}</div>
    `;

    this.openCard('RANKING', body, { widthPx: 450 }, el => {
      el.querySelectorAll('[data-rank-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
          this.ctx.audio.playSfx('click');
          const mode = (btn as HTMLElement).dataset.rankMode as CanonicalMode;
          this.showRanking(mode);
        });
      });
    });
  }

  /** Mobile-first 1-tap Shop matching Reference Image 1 (underline tabs, whole card = 1 tap purchase) */
  public showCoinsShop(onChanged?: () => void, initialTab: 'coins' | 'items' = 'items'): void {
    const { config, storage, audio } = this.ctx;
    const prices = config.powerUpPrices ?? { rotate: 10, swap: 10, bomb: 20, hammer: 15 };

    const coinOffers = [
      { coins: config.coinsForAd, icon: SPRITE_URLS.guiIconGold0, price: 'VER AD', badge: 'GRÁTIS' },
      { coins: 100, icon: SPRITE_URLS.guiIconGold1, price: 'R$ 4,90', badge: '' },
      { coins: 350, icon: SPRITE_URLS.guiIconGold2, price: 'R$ 14,90', badge: 'POPULAR' },
    ];

    const packs: Array<{ title: string; desc: string; priceCoins: number; icon: string; items: Partial<Record<PowerUpId, number>> }> = [
      { title: 'Pacote Tático', desc: '3× Girar + 3× Trocar', priceCoins: 45, icon: SPRITE_URLS.guiIconEnergy, items: { rotate: 3, swap: 3 } },
      { title: 'Pacote Destruição', desc: '3× Bomba + 3× Martelo', priceCoins: 80, icon: SPRITE_URLS.guiIconChestGold, items: { bomb: 3, hammer: 3 } },
    ];

    const tabBtn = (id: 'items' | 'coins', label: string) => `
      <button data-shop-tab="${id}" style="flex:1;background:transparent;border:none;padding:10px 6px 8px;color:${
        initialTab === id ? '#ffffff' : '#7ea8e8'
      };font-family:'Lilita One',sans-serif;font-size:17px;cursor:pointer;border-bottom:${
        initialTab === id ? '4px solid #ffffff' : '4px solid transparent'
      };text-shadow:0 2px 0 #04122b;">${label}</button>
    `;

    const tabsHtml = `
      <div style="display:flex;background:#062559;margin:-16px -18px 12px;padding:0 12px;border-bottom:2px solid #04183b;">
        ${tabBtn('items', 'ITENS')}
        ${tabBtn('coins', 'BZ COINS')}
      </div>
      <div id="shop-feedback" style="text-align:center;min-height:18px;font-size:14px;color:#4ade80;margin-bottom:8px;"></div>
    `;

    let tabContent = '';

    if (initialTab === 'items') {
      // 1-tap cards: tap anywhere on the card to buy +1
      const itemsGrid = POWER_CATALOG.map(item => {
        const unitPrice = prices[item.id] ?? 10;
        const owned = storage.getPowerUpCount(item.id);
        return `
          <button data-buy-item="${item.id}" data-qty="1" data-cost="${unitPrice}" class="gui-modal-btn" style="background:linear-gradient(180deg,#1a72e8 0%,#0f4cb5 100%);border:2.5px solid #5ca7ff;border-radius:16px;padding:0;overflow:hidden;display:flex;flex-direction:column;cursor:pointer;text-align:center;color:#fff;">
            <div style="padding:10px 8px 8px;display:flex;flex-direction:column;align-items:center;position:relative;width:100%;">
              <div style="font-size:15px;text-shadow:0 2px 0 #072252;">${item.name}</div>
              <img src="${item.icon}" style="width:52px;height:52px;object-fit:contain;margin:6px 0;" />
              <span style="position:absolute;right:8px;bottom:6px;font-size:15px;color:#fff;text-shadow:0 2px 0 #04122b;">x${owned}</span>
            </div>
            <div style="width:100%;background:#0a388c;border-top:2px solid #072661;padding:8px 6px;display:flex;align-items:center;justify-content:center;gap:6px;">
              <img src="${SPRITE_URLS.guiIconGold}" style="width:20px;height:20px;object-fit:contain;" />
              <span style="font-size:17px;color:#ffffff;text-shadow:0 2px 0 #04122b;">${unitPrice}</span>
            </div>
          </button>
        `;
      }).join('');

      const packsGrid = packs
        .map(
          (p, idx) => `
        <button data-item-pack="${idx}" class="gui-modal-btn" style="background:linear-gradient(180deg,#9333ea 0%,#6b21a8 100%);border:2.5px solid #d8b4fe;border-radius:16px;padding:0;overflow:hidden;display:flex;flex-direction:column;cursor:pointer;text-align:center;color:#fff;">
          <div style="padding:10px 8px 8px;display:flex;flex-direction:column;align-items:center;">
            <div style="font-size:14px;color:#fde68a;text-shadow:0 2px 0 #3b0764;">${p.title}</div>
            <img src="${p.icon}" style="width:44px;height:44px;object-fit:contain;margin:5px 0;" />
            <div style="font-size:11px;color:#f3e8ff;">${p.desc}</div>
          </div>
          <div style="width:100%;background:#4c1d95;border-top:2px solid #3b0764;padding:8px 6px;display:flex;align-items:center;justify-content:center;gap:6px;">
            <img src="${SPRITE_URLS.guiIconGold}" style="width:20px;height:20px;object-fit:contain;" />
            <span style="font-size:17px;color:#ffffff;text-shadow:0 2px 0 #2e1065;">${p.priceCoins}</span>
          </div>
        </button>
      `,
        )
        .join('');

      tabContent = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px;">${itemsGrid}</div>
        <div style="font-size:13px;color:#93c5fd;margin-bottom:8px;letter-spacing:0.6px;">PACOTES ESPECIAIS</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">${packsGrid}</div>
      `;
    } else {
      // 1-tap Gold Pack cards matching Reference Image 1
      const gridHtml = coinOffers
        .map(
          (o, idx) => `
        <button data-coin-offer="${idx}" class="gui-modal-btn" style="background:linear-gradient(180deg,#ffd83d 0%,#f59e0b 100%);border:2.5px solid #fef08a;border-radius:16px;padding:0;overflow:hidden;display:flex;flex-direction:column;cursor:pointer;text-align:center;color:#fff;position:relative;">
          <div style="padding:10px 6px 8px;display:flex;flex-direction:column;align-items:center;width:100%;">
            <div style="font-size:18px;color:#fff;text-shadow:0 2px 0 #78350f;">${o.coins}</div>
            <img src="${o.icon}" style="width:48px;height:48px;object-fit:contain;margin:6px 0;" />
          </div>
          <div style="width:100%;background:#d97706;border-top:2px solid #92400e;padding:8px 4px;font-size:14px;color:#fff;text-shadow:0 2px 0 #78350f;">${o.price}</div>
        </button>
      `,
        )
        .join('');

      const noAdsDone = storage.snapshot.noAds;
      tabContent = `
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px;">${gridHtml}</div>
        <button id="btn-buy-noads" ${noAdsDone ? 'disabled' : ''} class="gui-modal-btn" style="width:100%;display:flex;align-items:center;justify-content:space-between;padding:12px 14px;background:linear-gradient(90deg,#7c3aed,#db2777);border-radius:16px;color:#fff;cursor:${noAdsDone ? 'default' : 'pointer'};text-align:left;">
          <div>
            <div style="font-size:17px;">Remover Anúncios</div>
            <div style="font-size:12px;opacity:0.9;">Jogue sem interrupções</div>
          </div>
          <span style="padding:7px 12px;border-radius:10px;background:${noAdsDone ? '#4cd964' : '#ffca28'};color:#1a1200;font-size:14px;">
            ${noAdsDone ? 'ATIVO ✓' : 'R$ 19,90'}
          </span>
        </button>
      `;
    }

    this.openCard('LOJA', tabsHtml + tabContent, { topLeftHtml: this.coinsBadgeHtml(), widthPx: 440 }, el => {
      const feedbackEl = el.querySelector('#shop-feedback') as HTMLElement;

      el.querySelectorAll('[data-shop-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
          audio.playSfx('click');
          const nextTab = (btn as HTMLElement).dataset.shopTab as 'coins' | 'items';
          this.showCoinsShop(onChanged, nextTab);
        });
      });

      el.querySelectorAll('[data-buy-item]').forEach(btn => {
        btn.addEventListener('click', () => {
          const ds = (btn as HTMLElement).dataset;
          const id = ds.buyItem as PowerUpId;
          const qty = Number(ds.qty);
          const cost = Number(ds.cost);
          if (!storage.consumeCoins(cost)) {
            feedbackEl.style.color = '#ff6b6b';
            feedbackEl.textContent = 'BZ Coins insuficientes!';
            return;
          }
          storage.addPowerUp(id, qty);
          audio.playSfx('coins');
          onChanged?.();
          this.showCoinsShop(onChanged, 'items');
        });
      });

      el.querySelectorAll('[data-coin-offer]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number((btn as HTMLElement).dataset.coinOffer);
          storage.addCoins(coinOffers[idx].coins);
          audio.playSfx('coins');
          onChanged?.();
          this.showCoinsShop(onChanged, 'coins');
        });
      });

      el.querySelectorAll('[data-item-pack]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number((btn as HTMLElement).dataset.itemPack);
          const pack = packs[idx];
          if (!storage.consumeCoins(pack.priceCoins)) {
            feedbackEl.style.color = '#ff6b6b';
            feedbackEl.textContent = 'BZ Coins insuficientes!';
            return;
          }
          for (const [k, v] of Object.entries(pack.items)) {
            if (v) storage.addPowerUp(k as PowerUpId, v);
          }
          audio.playSfx('coins');
          onChanged?.();
          this.showCoinsShop(onChanged, 'items');
        });
      });

      el.querySelector('#btn-buy-noads')?.addEventListener('click', () => {
        storage.setNoAds(true);
        audio.playSfx('coins');
        onChanged?.();
        this.showCoinsShop(onChanged, 'coins');
      });
    });
  }

  /** Mobile-first Inventory matching Reference Image 3 (square rarity-bordered icon tiles + detail bar) */
  public showInventory(onOpenShop?: () => void, selectedIdx = 0): void {
    const { storage, audio } = this.ctx;
    const selectedItem = POWER_CATALOG[selectedIdx] ?? POWER_CATALOG[0];

    const slots = [0, 1, 2, 3, 4, 5].map(idx => {
      const item = POWER_CATALOG[idx];
      if (!item) {
        return `
          <button data-inv-add style="aspect-ratio:1/1;background:#0a3275;border:2.5px solid #174da3;border-radius:14px;display:flex;align-items:center;justify-content:center;color:#5ca7ff;font-size:32px;cursor:pointer;">+</button>
        `;
      }
      const qty = storage.getPowerUpCount(item.id);
      const isSelected = idx === selectedIdx;
      return `
        <button data-inv-select="${idx}" style="aspect-ratio:1/1;position:relative;background:linear-gradient(180deg,#16499e 0%,#0c2e6b 100%);border:3.5px solid ${
          isSelected ? '#ffffff' : item.border
        };border-radius:14px;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:${
          isSelected ? '0 0 12px rgba(255,255,255,0.55)' : '0 3px 0 rgba(0,0,0,0.35)'
        };padding:8px;">
          <img src="${item.icon}" style="width:74%;height:74%;object-fit:contain;" />
          <span style="position:absolute;right:7px;bottom:4px;font-family:'Lilita One',sans-serif;font-size:18px;color:#ffffff;text-shadow:-1px -1px 0 #040b18, 1px -1px 0 #040b18, -1px 1px 0 #040b18, 1px 1px 0 #040b18, 0 2px 0 #040b18;">${qty}</span>
        </button>
      `;
    });

    const body = `
      <div style="display:flex;background:#062559;margin:-16px -18px 14px;padding:0 12px;border-bottom:2px solid #04183b;">
        <div style="padding:8px 18px;color:#fff;font-size:16px;border-bottom:4px solid #fff;">TODOS</div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px;">
        ${slots.join('')}
      </div>
      <div style="background:#062354;border:2px solid #1f5ec2;border-radius:16px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <img src="${selectedItem.icon}" style="width:42px;height:42px;object-fit:contain;" />
          <div>
            <div style="font-size:17px;color:#ffd54f;">${selectedItem.name} (x${storage.getPowerUpCount(selectedItem.id)})</div>
            <div style="font-size:12px;color:#93c5fd;">${selectedItem.desc}</div>
          </div>
        </div>
        <button data-inv-add class="gui-modal-btn" style="padding:9px 14px;border-radius:12px;background:linear-gradient(180deg,#5ce06b,#2fb844);color:#fff;font-size:14px;cursor:pointer;white-space:nowrap;">LOJA</button>
      </div>
    `;

    this.openCard('INVENTÁRIO', body, {}, el => {
      el.querySelectorAll('[data-inv-select]').forEach(btn => {
        btn.addEventListener('click', () => {
          audio.playSfx('click');
          const idx = Number((btn as HTMLElement).dataset.invSelect);
          this.showInventory(onOpenShop, idx);
        });
      });
      el.querySelectorAll('[data-inv-add]').forEach(btn => {
        btn.addEventListener('click', () => {
          audio.playSfx('click');
          this.close();
          onOpenShop?.();
        });
      });
    });
  }

  /** Daily Bonus matching Reference Image 2 (orange ribbon header, "HOJE" callout badge, Clear Stamp, purple Day 7) */
  public showDailyBonus(onCoinsChanged?: () => void): void {
    const { config, storage, audio, todayIso } = this.ctx;
    const canClaim = storage.canClaimDailyBonus(todayIso);
    const currentIdx = storage.snapshot.dailyBonus.streakIndex;
    const rewards = config.dailyBonusRewards.slice(0, 7);

    const renderDay = (amt: number, idx: number, fullWidth = false) => {
      const isCurrent = idx === currentIdx;
      const claimed = idx < currentIdx;
      const bg = fullWidth
        ? 'linear-gradient(180deg,#c026d3 0%,#7e22ce 100%)'
        : isCurrent
          ? 'linear-gradient(180deg,#1e88ff 0%,#0f52ba 100%)'
          : 'linear-gradient(180deg,#0f63c7 0%,#0b4694 100%)';
      const border = isCurrent ? '3px solid #ffffff' : '2px solid #08285c';
      const iconUrl = fullWidth ? SPRITE_URLS.guiIconChestGold : SPRITE_URLS.guiIconGold1;
      return `
        <div ${isCurrent && canClaim ? 'data-claim-tile' : ''} style="position:relative;${
          fullWidth ? 'grid-column:1 / -1;display:flex;align-items:center;justify-content:space-between;padding:12px 18px;' : 'padding:8px 8px 10px;text-align:center;'
        }background:${bg};border:${border};border-radius:14px;box-shadow:${
          isCurrent ? '0 0 16px rgba(255,255,255,0.55)' : '0 3px 0 rgba(0,0,0,0.3)'
        };cursor:${isCurrent && canClaim ? 'pointer' : 'default'};">
          ${
            isCurrent
              ? `<div style="position:absolute;top:-14px;left:50%;transform:translateX(-50%);background:#ffd83d;color:#2b1900;font-size:11px;padding:2px 10px;border-radius:8px;border:2px solid #071b40;white-space:nowrap;z-index:3;">${
                  canClaim ? 'HOJE!' : 'AMANHÃ'
                }</div>`
              : ''
          }
          <div style="font-size:12px;color:#bde0ff;text-align:left;">DIA ${idx + 1}</div>
          <div style="display:flex;align-items:center;justify-content:center;gap:6px;margin:${fullWidth ? '0' : '6px 0 2px'};">
            <img src="${iconUrl}" style="width:${fullWidth ? '44px' : '40px'};height:${fullWidth ? '44px' : '40px'};object-fit:contain;" />
            <span style="font-size:19px;color:#fff;text-shadow:0 2px 0 #04122b;">${amt}</span>
          </div>
          ${fullWidth ? `<span style="font-size:13px;color:#fde68a;">Super Baú!</span>` : ''}
          ${
            claimed
              ? `<img src="${SPRITE_URLS.guiIconClearStamp}" style="position:absolute;inset:0;margin:auto;width:58px;height:58px;object-fit:contain;pointer-events:none;" />`
              : ''
          }
        </div>
      `;
    };

    const grid6 = rewards.slice(0, 6).map((amt, i) => renderDay(amt, i, false)).join('');
    const day7 = rewards[6] !== undefined ? renderDay(rewards[6], 6, true) : '';

    if (!this.root) return;
    this.close();
    this.ctx.audio.playSfx('bannerIn');

    const backdrop = document.createElement('div');
    backdrop.style.cssText = `
      position: fixed; inset: 0; background: rgba(8, 12, 24, 0.80);
      display: flex; align-items: center; justify-content: center;
      padding: 14px; z-index: 40; backdrop-filter: blur(4px);
    `;

    const card = document.createElement('div');
    card.style.cssText = `
      width: min(440px, 100%); background: linear-gradient(180deg, #073984 0%, #05255e 100%);
      border: 3px solid #2a7fff; border-radius: 22px; padding: 38px 16px 16px;
      color: #fff; box-shadow: 0 22px 55px rgba(0,0,0,0.72);
      position: relative; font-family: 'Lilita One', 'Segoe UI', system-ui, sans-serif;
    `;

    card.innerHTML = `
      <div style="position:absolute;top:-24px;left:50%;transform:translateX(-50%);background:linear-gradient(180deg,#ff9a2e 0%,#f06510 100%);border:3px solid #7a2d00;border-radius:14px;padding:6px 22px;text-align:center;box-shadow:0 4px 0 rgba(0,0,0,0.35);white-space:nowrap;">
        <div class="gui-modal-title" style="font-size:22px;">★ Bônus Diário ★</div>
        <div style="font-size:11px;color:#7a2d00;margin-top:-2px;">Reinicia a cada 7 dias</div>
      </div>
      <button data-close class="gui-modal-btn" style="position:absolute;top:-14px;right:-10px;background:linear-gradient(180deg,#5b6b8a,#3d4b66);width:38px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;">
        <img src="${SPRITE_URLS.guiPictoClose}" style="width:16px;height:16px;object-fit:contain;" />
      </button>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:10px 0 14px;">
        ${grid6}
        ${day7}
      </div>
      <button id="btn-claim-daily" class="gui-modal-btn" ${canClaim ? '' : 'disabled'} style="width:100%;padding:13px;border-radius:14px;background:${
        canClaim ? 'linear-gradient(180deg,#5ce06b,#2fb844)' : '#4a5568'
      };color:#fff;font-size:18px;cursor:${canClaim ? 'pointer' : 'not-allowed'};">
        ${canClaim ? 'RESGATAR PRÊMIO' : 'JÁ RESGATADO HOJE ✓'}
      </button>
    `;

    backdrop.appendChild(card);
    this.root.appendChild(backdrop);
    this.activeBackdrop = backdrop;

    const doClaim = () => {
      if (!storage.canClaimDailyBonus(todayIso)) return;
      const reward = rewards[currentIdx] ?? 10;
      storage.claimDailyBonus(todayIso, reward, rewards.length);
      audio.playSfx('coins');
      onCoinsChanged?.();
      this.close();
    };

    card.querySelector('[data-close]')?.addEventListener('click', () => {
      audio.playSfx('click');
      this.close();
    });
    backdrop.addEventListener('click', e => {
      if (e.target === backdrop) this.close();
    });
    card.querySelector('#btn-claim-daily')?.addEventListener('click', doClaim);
    card.querySelector('[data-claim-tile]')?.addEventListener('click', doClaim);
  }

  /** Real 8-slice spinning Lucky Spin wheel using GUI Pro Play_Roulette_* and Title_Ribbon_Bg_Orange */
  public showLuckySpin(onCoinsChanged?: () => void): void {
    const { config, storage, audio, todayIso } = this.ctx;
    const cooldownMs = config.luckySpinCooldownMs ?? 14400000;
    const cost = config.spinCost;

    interface WheelPrize {
      label: string;
      icon: string;
      type: 'coins' | 'power';
      amount: number;
      powerId?: PowerUpId;
    }

    const prizes: WheelPrize[] = [
      { label: '100', icon: SPRITE_URLS.guiIconGold, type: 'coins', amount: 100 },
      { label: '2', icon: SPRITE_URLS.guiPictoRefresh, type: 'power', amount: 2, powerId: 'rotate' },
      { label: '1', icon: SPRITE_URLS.guiIconBomb, type: 'power', amount: 1, powerId: 'bomb' },
      { label: '50', icon: SPRITE_URLS.guiIconGold, type: 'coins', amount: 50 },
      { label: '200', icon: SPRITE_URLS.guiIconGold1, type: 'coins', amount: 200 },
      { label: '2', icon: SPRITE_URLS.guiIconHammer, type: 'power', amount: 2, powerId: 'hammer' },
      { label: '2', icon: SPRITE_URLS.guiIconEnergy, type: 'power', amount: 2, powerId: 'swap' },
      { label: '30', icon: SPRITE_URLS.guiIconGold, type: 'coins', amount: 30 },
    ];

    const sliceNodes = prizes
      .map((p, i) => {
        const deg = i * 45;
        return `
          <div style="position:absolute;left:50%;top:50%;width:72px;height:132px;margin-left:-36px;margin-top:-132px;transform-origin:50% 100%;transform:rotate(${deg}deg);display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding-top:16px;pointer-events:none;">
            <img src="${p.icon}" style="width:36px;height:36px;object-fit:contain;filter:drop-shadow(0 2px 2px rgba(0,0,0,0.5));" />
            <span style="font-family:'Lilita One',sans-serif;font-size:18px;color:#fff;margin-top:2px;text-shadow:-1.5px -1.5px 0 #040b18, 1.5px -1.5px 0 #040b18, -1.5px 1.5px 0 #040b18, 1.5px 1.5px 0 #040b18, 0 3px 0 #040b18;">${p.label}</span>
          </div>
        `;
      })
      .join('');

    if (!this.root) return;
    this.close();
    audio.playSfx('bannerIn');

    const backdrop = document.createElement('div');
    backdrop.style.cssText = `
      position: fixed; inset: 0; background: rgba(6, 12, 28, 0.86);
      display: flex; align-items: center; justify-content: center;
      padding: 14px; z-index: 40; backdrop-filter: blur(4px);
    `;

    const wrap = document.createElement('div');
    wrap.style.cssText = `
      width: min(410px, 100%); display: flex; flex-direction: column; align-items: center;
      position: relative; font-family: 'Lilita One', 'Segoe UI', system-ui, sans-serif; color: #fff;
    `;

    wrap.innerHTML = `
      <div style="width:100%;display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <div id="spin-coins-badge">${this.coinsBadgeHtml()}</div>
        <button data-close class="gui-modal-btn" style="background:linear-gradient(180deg,#5b6b8a,#3d4b66);width:38px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;">
          <img src="${SPRITE_URLS.guiPictoClose}" style="width:16px;height:16px;object-fit:contain;" />
        </button>
      </div>

      <div style="position:relative;width:336px;height:74px;margin-bottom:10px;display:flex;align-items:center;justify-content:center;">
        <img src="${SPRITE_URLS.guiTitleRibbonOrange}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none;filter:drop-shadow(0 5px 8px rgba(0,0,0,0.45));" />
        <img src="${SPRITE_URLS.guiTitleRibbonStar}" style="position:relative;width:24px;height:24px;object-fit:contain;margin-top:-10px;margin-right:18px;" />
        <span class="gui-modal-title" style="position:relative;font-size:28px;margin-top:-10px;">Lucky Spin</span>
        <img src="${SPRITE_URLS.guiTitleRibbonStar}" style="position:relative;width:24px;height:24px;object-fit:contain;margin-top:-10px;margin-left:18px;" />
      </div>

      <div style="position:relative;width:316px;height:316px;margin-bottom:14px;">
        <img src="${SPRITE_URLS.guiRouletteBg}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none;filter:drop-shadow(0 12px 24px rgba(0,0,0,0.65));" />
        <div id="roulette-rotor" style="position:absolute;inset:12px;transition:transform 4.0s cubic-bezier(0.14, 0.86, 0.22, 1);transform:rotate(0deg);">
          <img src="${SPRITE_URLS.guiRouletteWheel}" style="width:100%;height:100%;object-fit:contain;display:block;" />
          ${sliceNodes}
        </div>
        <img src="${SPRITE_URLS.guiRouletteArrow}" style="position:absolute;top:-6px;left:50%;transform:translateX(-50%);width:36px;height:48px;object-fit:contain;z-index:5;pointer-events:none;filter:drop-shadow(0 3px 4px rgba(0,0,0,0.5));" />
        <button id="btn-center-spin" style="position:absolute;left:50%;top:50%;width:88px;height:88px;border:none;background:transparent;padding:0;z-index:6;display:flex;align-items:center;justify-content:center;font-family:'Lilita One',sans-serif;">
          <img src="${SPRITE_URLS.guiRouletteBtnSpin}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none;" />
          <span class="gui-modal-title" style="position:relative;font-size:22px;letter-spacing:0.6px;pointer-events:none;">SPIN!</span>
        </button>
      </div>

      <div id="spin-result" style="text-align:center;min-height:26px;color:#ffd54f;font-size:18px;margin-bottom:10px;text-shadow:0 2px 0 #040b18;"></div>

      <div id="spin-actions" style="width:100%;display:flex;gap:10px;"></div>
    `;

    backdrop.appendChild(wrap);
    this.root.appendChild(backdrop);
    this.activeBackdrop = backdrop;

    let spinning = false;
    let currentDeg = 0;
    const rotor = wrap.querySelector('#roulette-rotor') as HTMLElement;
    const resultEl = wrap.querySelector('#spin-result') as HTMLElement;
    const coinsBadgeEl = wrap.querySelector('#spin-coins-badge') as HTMLElement;
    const centerBtn = wrap.querySelector('#btn-center-spin') as HTMLButtonElement;
    const actionsEl = wrap.querySelector('#spin-actions') as HTMLElement;

    const syncSpinUi = (keepResultMessage = false) => {
      const isFree = storage.canFreeSpin(todayIso, cooldownMs);
      const remainingMs = storage.getFreeSpinRemainingMs(cooldownMs);
      const hasEnoughCoins = storage.getCoins() >= cost;
      const canCenterSpin = !spinning && (isFree || hasEnoughCoins);

      coinsBadgeEl.innerHTML = this.coinsBadgeHtml();

      centerBtn.disabled = !canCenterSpin;
      centerBtn.classList.remove('gui-spin-ready', 'gui-spin-disabled');
      centerBtn.classList.add(canCenterSpin ? 'gui-spin-ready' : 'gui-spin-disabled');

      if (!keepResultMessage) {
        resultEl.style.color = '#ffd54f';
        if (isFree) {
          resultEl.textContent = 'Giro grátis disponível!';
        } else {
          const remHours = Math.floor(remainingMs / 3600000);
          const remMins = Math.floor((remainingMs % 3600000) / 60000);
          resultEl.textContent = `Próximo giro grátis em ${remHours}h ${remMins}m`;
        }
      }

      if (isFree) {
        actionsEl.innerHTML = `
          <button id="btn-spin-free" ${spinning ? 'disabled' : ''} class="gui-modal-btn" style="flex:1;padding:13px;border-radius:14px;background:linear-gradient(180deg,#5ce06b,#2fb844);color:#fff;font-size:19px;cursor:${spinning ? 'not-allowed' : 'pointer'};opacity:${spinning ? 0.5 : 1};">GIRAR GRÁTIS</button>
        `;
        actionsEl.querySelector('#btn-spin-free')?.addEventListener('click', () => runSpin('free'));
      } else {
        actionsEl.innerHTML = `
          <button id="btn-spin-ad" ${spinning ? 'disabled' : ''} class="gui-modal-btn" style="flex:1;padding:12px;border-radius:14px;background:linear-gradient(180deg,#ffd83d,#f59e0b);color:#2b1900;font-size:16px;cursor:${spinning ? 'not-allowed' : 'pointer'};opacity:${spinning ? 0.5 : 1};display:flex;align-items:center;justify-content:center;gap:6px;">
            <img src="${SPRITE_URLS.guiIconAd}" style="width:22px;height:22px;" /> ANÚNCIO
          </button>
          <button id="btn-spin-coins" ${spinning || !hasEnoughCoins ? 'disabled' : ''} class="gui-modal-btn" style="flex:1;padding:12px;border-radius:14px;background:linear-gradient(180deg,#3b82f6,#1d4ed8);color:#fff;font-size:16px;cursor:${spinning || !hasEnoughCoins ? 'not-allowed' : 'pointer'};opacity:${spinning || !hasEnoughCoins ? 0.45 : 1};display:flex;align-items:center;justify-content:center;gap:6px;">
            <img src="${SPRITE_URLS.guiIconGold}" style="width:20px;height:20px;" /> ${cost} BZ
          </button>
        `;
        actionsEl.querySelector('#btn-spin-ad')?.addEventListener('click', () => runSpin('ad'));
        actionsEl.querySelector('#btn-spin-coins')?.addEventListener('click', () => runSpin('coins'));
      }
    };

    const runSpin = (mode: 'free' | 'ad' | 'coins') => {
      if (spinning) return;
      if (mode === 'coins') {
        if (!storage.consumeCoins(cost)) {
          resultEl.style.color = '#ff6b6b';
          resultEl.textContent = 'BZ Coins insuficientes!';
          syncSpinUi(true);
          return;
        }
        onCoinsChanged?.();
      } else if (mode === 'free') {
        storage.markFreeSpinUsed(todayIso);
      }

      spinning = true;
      audio.playSfx('spinBonus');
      resultEl.style.color = '#ffd54f';
      resultEl.textContent = 'Girando...';
      syncSpinUi(true);

      const winIdx = Math.floor(Math.random() * prizes.length);
      const targetMod = (360 - winIdx * 45) % 360;
      const baseFull = Math.floor(currentDeg / 360) * 360;
      currentDeg = baseFull + 360 * 5 + targetMod;
      rotor.style.transform = `rotate(${currentDeg}deg)`;

      window.setTimeout(() => {
        const won = prizes[winIdx];
        if (won.type === 'coins') {
          storage.addCoins(won.amount);
          resultEl.style.color = '#4ade80';
          resultEl.textContent = `Você ganhou +${won.amount} BZ Coins!`;
        } else if (won.powerId) {
          storage.addPowerUp(won.powerId, won.amount);
          const pName = POWER_CATALOG.find(p => p.id === won.powerId)?.name ?? 'Item';
          resultEl.style.color = '#4ade80';
          resultEl.textContent = `Você ganhou +${won.amount} ${pName}!`;
        }
        audio.playSfx('coins');
        onCoinsChanged?.();
        spinning = false;
        syncSpinUi(true);
      }, 4050);
    };

    wrap.querySelector('[data-close]')?.addEventListener('click', () => {
      audio.playSfx('click');
      this.close();
    });
    backdrop.addEventListener('click', e => {
      if (e.target === backdrop && !spinning) this.close();
    });
    centerBtn.addEventListener('click', () => {
      if (spinning) return;
      if (storage.canFreeSpin(todayIso, cooldownMs)) runSpin('free');
      else if (storage.getCoins() >= cost) runSpin('coins');
    });

    syncSpinUi(false);
  }

  /** Settings: Sound & Music side-by-side, Language with arrows, Google login, Play Store rating, Version footer */
  public showSettings(onChanged?: () => void): void {
    const { i18n, storage, audio } = this.ctx;
    const snap = storage.snapshot;
    const langs: Array<{ code: LanguageCode; label: string }> = [
      { code: 'pt', label: 'Português' },
      { code: 'en', label: 'English' },
      { code: 'es', label: 'Español' },
    ];
    const langIdx = Math.max(0, langs.findIndex(l => l.code === snap.language));

    const body = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;">
        <label style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:rgba(0,0,0,0.28);border-radius:12px;cursor:pointer;">
          <span>Sons</span>
          <input type="checkbox" id="opt-sound" ${snap.soundEnabled ? 'checked' : ''} style="width:20px;height:20px;accent-color:#4cd964;" />
        </label>
        <label style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:rgba(0,0,0,0.28);border-radius:12px;cursor:pointer;">
          <span>Música</span>
          <input type="checkbox" id="opt-music" ${snap.musicEnabled ? 'checked' : ''} style="width:20px;height:20px;accent-color:#4cd964;" />
        </label>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:rgba(0,0,0,0.28);border-radius:12px;margin-bottom:12px;">
        <span>Idioma</span>
        <div style="display:flex;align-items:center;gap:10px;">
          <button id="lang-prev" class="gui-modal-btn" style="width:32px;height:32px;border-radius:8px;background:#3b5998;color:#fff;cursor:pointer;">◀</button>
          <span style="min-width:86px;text-align:center;">${langs[langIdx].label}</span>
          <button id="lang-next" class="gui-modal-btn" style="width:32px;height:32px;border-radius:8px;background:#3b5998;color:#fff;cursor:pointer;">▶</button>
        </div>
      </div>

      <button id="btn-google" class="gui-modal-btn" style="width:100%;padding:11px;border-radius:12px;margin-bottom:10px;background:${snap.googleConnected ? '#22c55e' : '#3b82f6'};color:#fff;font-size:15px;cursor:pointer;">
        ${snap.googleConnected ? `Google Conectado (${snap.playerName})` : 'Conectar com Google'}
      </button>

      <div style="display:flex;gap:8px;margin-bottom:12px;">
        <button id="btn-rate" class="gui-modal-btn" style="flex:1;padding:10px;border-radius:12px;background:#f59e0b;color:#2b1900;font-size:14px;cursor:pointer;">Avaliar na Play Store</button>
        <button id="btn-open-editor" class="gui-modal-btn" style="flex:1;padding:10px;border-radius:12px;background:#7c3aed;color:#fff;font-size:14px;cursor:pointer;">Level Editor</button>
      </div>

      <div id="settings-msg" style="text-align:center;font-size:13px;color:#4cd964;min-height:18px;"></div>
      <div style="text-align:center;font-size:12px;color:#94a3b8;margin-top:4px;">Versão ${APP_VERSION}</div>
    `;

    this.openCard('CONFIGURAÇÕES', body, {}, el => {
      const soundEl = el.querySelector('#opt-sound') as HTMLInputElement;
      const musicEl = el.querySelector('#opt-music') as HTMLInputElement;
      const msgEl = el.querySelector('#settings-msg') as HTMLElement;

      const sync = () => {
        storage.setAudioSettings(soundEl.checked, musicEl.checked, snap.vibrationEnabled);
        audio.syncMusic();
        onChanged?.();
      };
      soundEl.addEventListener('change', sync);
      musicEl.addEventListener('change', sync);

      const cycleLang = (delta: number) => {
        const nextIdx = (langIdx + delta + langs.length) % langs.length;
        i18n.setLanguage(langs[nextIdx].code);
        onChanged?.();
        this.showSettings(onChanged);
      };
      el.querySelector('#lang-prev')?.addEventListener('click', () => cycleLang(-1));
      el.querySelector('#lang-next')?.addEventListener('click', () => cycleLang(1));

      el.querySelector('#btn-google')?.addEventListener('click', () => {
        storage.setGoogleConnected(!snap.googleConnected);
        onChanged?.();
        this.showSettings(onChanged);
      });

      el.querySelector('#btn-rate')?.addEventListener('click', () => {
        msgEl.textContent = 'Obrigado pelo apoio na Play Store!';
      });

      el.querySelector('#btn-open-editor')?.addEventListener('click', () => {
        this.close();
        this.ctx.onOpenEditor?.();
      });
    });
  }
}
