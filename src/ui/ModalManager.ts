import type { AppContext } from '../appContext';
import { SPRITE_URLS } from '../assetsManifest';
import type { PowerUpId } from '../game/types';
import {
  canInstallPwa,
  isIosDevice,
  isStandalonePwa,
  markInstallPromptDismissed,
  promptInstallPwa,
} from '../services/pwa';
import type { CanonicalMode, LanguageCode } from '../services/storage';

const APP_VERSION = 'v2.0.0';

const POWER_CATALOG: Array<{ id: PowerUpId; name: string; icon: string; border: string; desc: string }> = [
  { id: 'rotate', name: 'Gira-Peça', icon: SPRITE_URLS.guiPictoRefresh, border: '#3b82f6', desc: 'Gira as peças 90°' },
  { id: 'swap', name: 'Troca-Peça', icon: SPRITE_URLS.guiIconEnergy, border: '#a855f7', desc: 'Troca o lote atual' },
  { id: 'bomb', name: 'Giga-Bomba', icon: SPRITE_URLS.guiIconBomb, border: '#ef4444', desc: 'Explode área 3×3' },
  { id: 'hammer', name: 'Martelinho', icon: SPRITE_URLS.guiIconHammer, border: '#f59e0b', desc: 'Quebra 1 bloco' },
];

const MODE_LABELS: Array<{ id: CanonicalMode; label: string }> = [
  { id: 'TimeAttack', label: 'Time Attack' },
  { id: 'StarHunter', label: 'Star Hunter' },
  { id: 'GemsOut', label: 'Gems Out' },
];

/**
 * Renders all 6 support screens (Ranking, Shop, Inventory, Daily Bonus, Lucky Spin, Settings)
 * into `#ui-overlay` using the hypercasual GUI Pro aesthetic.
 */
export class ModalManager {
  private readonly root: HTMLElement | null;
  private readonly ctx: AppContext;
  private activeBackdrop: HTMLElement | null = null;
  private unlockTimer: number | null = null;

  constructor(root: HTMLElement | null, ctx: AppContext) {
    this.root = root;
    this.ctx = ctx;
  }

  private lockCanvasInput(): void {
    if (this.unlockTimer !== null) {
      window.clearTimeout(this.unlockTimer);
      this.unlockTimer = null;
    }
    this.ctx.onSetCanvasInputEnabled?.(false);
  }

  private unlockCanvasInputDelayed(): void {
    if (this.unlockTimer !== null) window.clearTimeout(this.unlockTimer);
    // Wait past the current pointerup/click event cycle so closing a modal never triggers canvas clicks underneath
    this.unlockTimer = window.setTimeout(() => {
      this.unlockTimer = null;
      if (!this.activeBackdrop) {
        this.ctx.onSetCanvasInputEnabled?.(true);
      }
    }, 100);
  }

  public hasOpenModal(): boolean {
    return this.activeBackdrop !== null;
  }

  public close(): void {
    if (this.activeBackdrop) {
      this.activeBackdrop.remove();
      this.activeBackdrop = null;
      this.ctx.audio.playSfx('bannerOut');
      this.unlockCanvasInputDelayed();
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
    this.lockCanvasInput();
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

  /** Ranking matching the clean horizontal list reference: underline tabs, highlighted player row at top, medals for 1/2/3 */
  public showRanking(initialMode: CanonicalMode = 'GemsOut'): void {
    const modeKey: CanonicalMode = initialMode === 'Classic' ? 'GemsOut' : initialMode;
    const entries = this.ctx.storage.getLeaderboard(modeKey);
    const playerEntry = entries.find(e => e.isPlayer) ?? {
      rank: 10,
      name: this.ctx.storage.snapshot.playerName,
      score: this.ctx.storage.getBestScore(modeKey),
      isPlayer: true,
    };

    const avatarColors = ['#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#ef4444', '#06b6d4', '#ec4899'];

    const renderRankBadge = (rank: number) => {
      if (rank === 1) return `<img src="${SPRITE_URLS.guiMedalGold}" style="width:34px;height:34px;object-fit:contain;" />`;
      if (rank === 2) return `<img src="${SPRITE_URLS.guiMedalSilver}" style="width:34px;height:34px;object-fit:contain;" />`;
      if (rank === 3) return `<img src="${SPRITE_URLS.guiMedalBronze}" style="width:34px;height:34px;object-fit:contain;" />`;
      return `<span style="font-size:20px;color:#ffffff;text-shadow:0 2px 0 #04122b;">${rank}</span>`;
    };

    const renderRow = (e: typeof playerEntry, highlight = false, idx = 0) => {
      const avBg = highlight ? '#0ea5e9' : avatarColors[idx % avatarColors.length];
      const initials = (e.name || 'J').slice(0, 2).toUpperCase();
      return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 12px;border-radius:12px;margin-bottom:6px;background:${
          highlight
            ? 'linear-gradient(90deg,#1fb6ff 0%,#0b8ce0 100%)'
            : 'linear-gradient(90deg,#0c4594 0%,#093575 100%)'
        };border:2px solid ${highlight ? '#7dd3fc' : '#1854ab'};box-shadow:0 3px 0 rgba(0,0,0,0.28);">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <div style="width:36px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
              ${highlight ? `<span style="font-size:20px;color:#fff;text-shadow:0 2px 0 #042b52;">${e.rank}</span>` : renderRankBadge(e.rank)}
            </div>
            <div style="width:36px;height:36px;border-radius:10px;background:${avBg};border:2px solid rgba(255,255,255,0.45);display:flex;align-items:center;justify-content:center;font-size:15px;color:#fff;flex-shrink:0;text-shadow:0 1px 0 rgba(0,0,0,0.45);">
              ${initials}
            </div>
            <span style="font-size:17px;color:#ffffff;text-shadow:0 2px 0 #04122b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${e.name}${e.isPlayer && !highlight ? ' (Você)' : ''}
            </span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            <span style="font-size:18px;color:#ffffff;text-shadow:0 2px 0 #04122b;">${e.score.toLocaleString('pt-BR')}</span>
            <img src="${SPRITE_URLS.guiIconTrophy}" style="width:24px;height:24px;object-fit:contain;" />
          </div>
        </div>
      `;
    };

    const tabsHtml = MODE_LABELS.map(
      m => `
      <button data-rank-mode="${m.id}" style="flex:1;background:transparent;border:none;padding:10px 4px 8px;color:${
        m.id === modeKey ? '#ffffff' : '#7ea8e8'
      };font-family:'Lilita One',sans-serif;font-size:15px;cursor:pointer;border-bottom:${
        m.id === modeKey ? '4px solid #ffffff' : '4px solid transparent'
      };text-shadow:0 2px 0 #04122b;white-space:nowrap;">${m.label}</button>
    `,
    ).join('');

    const rowsHtml = entries.map((e, i) => renderRow(e, false, i)).join('');

    const body = `
      <div style="display:flex;background:#062559;margin:-16px -18px 10px;padding:0 8px;border-bottom:2px solid #04183b;">
        ${tabsHtml}
      </div>
      <div style="margin-bottom:8px;">
        ${renderRow(playerEntry, true, 0)}
      </div>
      <div style="max-height:330px;overflow-y:auto;padding-right:2px;">
        ${rowsHtml}
      </div>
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

  /** Mobile-first 1-tap Shop: Items tab with prominent BZ Coins banner; Coins tab with 6 tiered packs + promo bundles */
  public showCoinsShop(onChanged?: () => void, initialTab: 'coins' | 'items' = 'items'): void {
    const { config, storage, audio } = this.ctx;
    const prices = config.powerUpPrices ?? { rotate: 10, swap: 10, bomb: 20, hammer: 15 };

    const coinOffers = [
      { coins: Math.max(15, config.coinsForAd), icon: SPRITE_URLS.guiIconGold0, price: 'VER AD', badge: 'GRÁTIS', badgeBg: '#22c55e' },
      { coins: 100, icon: SPRITE_URLS.guiIconGold0, price: 'R$ 4,90', badge: '', badgeBg: '' },
      { coins: 300, icon: SPRITE_URLS.guiIconGold1, price: 'R$ 12,90', badge: '-15%', badgeBg: '#3b82f6' },
      { coins: 750, icon: SPRITE_URLS.guiIconGold1, price: 'R$ 24,90', badge: 'POPULAR -25%', badgeBg: '#ef4444' },
      { coins: 2000, icon: SPRITE_URLS.guiIconGold2, price: 'R$ 49,90', badge: '-40%', badgeBg: '#a855f7' },
      { coins: 5000, icon: SPRITE_URLS.guiIconChestGold, price: 'R$ 99,90', badge: 'MELHOR -50%', badgeBg: '#ec4899' },
    ];

    const promoBundles: Array<{
      title: string;
      desc: string;
      oldPrice: string;
      price: string;
      discount: string;
      coins: number;
      items: Partial<Record<PowerUpId, number>>;
      icon: string;
      gradient: string;
    }> = [
      {
        title: 'Pacote Iniciante',
        desc: '+500 BZ + 3× de cada Poder',
        oldPrice: 'R$ 24,90',
        price: 'R$ 9,90',
        discount: '-60%',
        coins: 500,
        items: { rotate: 3, swap: 3, bomb: 3, hammer: 3 },
        icon: SPRITE_URLS.guiIconGift,
        gradient: 'linear-gradient(90deg,#16a34a,#0d9488)',
      },
      {
        title: 'Mega Oferta VIP',
        desc: '+1.500 BZ + 5× Bomba + 5× Martelo',
        oldPrice: 'R$ 59,90',
        price: 'R$ 29,90',
        discount: '-50%',
        coins: 1500,
        items: { bomb: 5, hammer: 5 },
        icon: SPRITE_URLS.guiIconChestGold,
        gradient: 'linear-gradient(90deg,#ea580c,#d97706)',
      },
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

      // High-visibility CTA banner inviting player to the BZ Coins Shop
      const coinsBanner = `
        <button data-shop-tab="coins" class="gui-modal-btn" style="width:100%;background:linear-gradient(90deg,#f59e0b 0%,#fbbf24 55%,#f97316 100%);border:3px solid #fef08a;border-radius:18px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;cursor:pointer;text-align:left;color:#fff;margin-top:2px;">
          <div style="display:flex;align-items:center;gap:12px;">
            <img src="${SPRITE_URLS.guiIconGold2}" style="width:52px;height:52px;object-fit:contain;filter:drop-shadow(0 3px 3px rgba(0,0,0,0.35));" />
            <div>
              <div style="font-size:18px;color:#fff;text-shadow:0 2px 0 #78350f;">LOJA DE BZ COINS</div>
              <div style="font-size:12px;color:#451a03;">Pacotes promocionais com até 50% OFF!</div>
            </div>
          </div>
          <span style="background:#16a34a;color:#fff;padding:7px 12px;border-radius:10px;font-size:14px;border:2px solid #bbf7d0;white-space:nowrap;">VER ▶</span>
        </button>
      `;

      tabContent = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px;">${itemsGrid}</div>
        ${coinsBanner}
      `;
    } else {
      // 6 tiered BZ Coin cards with progressive discount badges
      const gridHtml = coinOffers
        .map(
          (o, idx) => `
        <button data-coin-offer="${idx}" class="gui-modal-btn" style="background:linear-gradient(180deg,#ffd83d 0%,#f59e0b 100%);border:2.5px solid #fef08a;border-radius:15px;padding:0;overflow:visible;display:flex;flex-direction:column;cursor:pointer;text-align:center;color:#fff;position:relative;margin-top:6px;">
          ${
            o.badge
              ? `<span style="position:absolute;top:-10px;left:50%;transform:translateX(-50%);background:${o.badgeBg};color:#fff;font-size:10px;padding:2px 7px;border-radius:8px;border:1.5px solid #fff;white-space:nowrap;box-shadow:0 2px 4px rgba(0,0,0,0.4);">${o.badge}</span>`
              : ''
          }
          <div style="padding:12px 4px 6px;display:flex;flex-direction:column;align-items:center;width:100%;">
            <div style="font-size:17px;color:#fff;text-shadow:0 2px 0 #78350f;">${o.coins.toLocaleString('pt-BR')}</div>
            <img src="${o.icon}" style="width:44px;height:44px;object-fit:contain;margin:4px 0;" />
          </div>
          <div style="width:100%;background:#d97706;border-top:2px solid #92400e;border-radius:0 0 12px 12px;padding:7px 4px;font-size:13px;color:#fff;text-shadow:0 2px 0 #78350f;">${o.price}</div>
        </button>
      `,
        )
        .join('');

      const promosHtml = promoBundles
        .map(
          (b, idx) => `
        <button data-promo-bundle="${idx}" class="gui-modal-btn" style="width:100%;position:relative;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:11px 12px;background:${b.gradient};border:2.5px solid rgba(255,255,255,0.45);border-radius:15px;color:#fff;cursor:pointer;text-align:left;margin-bottom:8px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <img src="${b.icon}" style="width:42px;height:42px;object-fit:contain;" />
            <div>
              <div style="display:flex;align-items:center;gap:6px;">
                <span style="font-size:15px;text-shadow:0 2px 0 rgba(0,0,0,0.4);">${b.title}</span>
                <span style="background:#ef4444;color:#fff;font-size:11px;padding:1px 6px;border-radius:6px;">${b.discount}</span>
              </div>
              <div style="font-size:11px;opacity:0.95;">${b.desc}</div>
            </div>
          </div>
          <div style="text-align:right;white-space:nowrap;">
            <div style="font-size:11px;text-decoration:line-through;opacity:0.8;">${b.oldPrice}</div>
            <div style="background:#ffca28;color:#2b1900;padding:4px 9px;border-radius:8px;font-size:13px;">${b.price}</div>
          </div>
        </button>
      `,
        )
        .join('');

      const noAdsDone = storage.snapshot.noAds;
      tabContent = `
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px;">${gridHtml}</div>
        <div style="font-size:13px;color:#93c5fd;margin-bottom:6px;letter-spacing:0.6px;">PACOTES PROMOCIONAIS</div>
        ${promosHtml}
        <button id="btn-buy-noads" ${noAdsDone ? 'disabled' : ''} class="gui-modal-btn" style="width:100%;display:flex;align-items:center;justify-content:space-between;padding:11px 14px;background:linear-gradient(90deg,#7c3aed,#db2777);border-radius:15px;color:#fff;cursor:${noAdsDone ? 'default' : 'pointer'};text-align:left;margin-top:4px;">
          <div>
            <div style="font-size:16px;">Remover Anúncios</div>
            <div style="font-size:11px;opacity:0.9;">Jogue sem interrupções</div>
          </div>
          <span style="padding:6px 12px;border-radius:10px;background:${noAdsDone ? '#4cd964' : '#ffca28'};color:#1a1200;font-size:13px;">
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

      el.querySelectorAll('[data-promo-bundle]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number((btn as HTMLElement).dataset.promoBundle);
          const bundle = promoBundles[idx];
          storage.addCoins(bundle.coins);
          for (const [k, v] of Object.entries(bundle.items)) {
            if (v) storage.addPowerUp(k as PowerUpId, v);
          }
          audio.playSfx('coins');
          onChanged?.();
          this.showCoinsShop(onChanged, 'coins');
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

  /** Daily Bonus using the standard clean project modal header + real BZ Coins & Power-Up rewards for Days 1-7 */
  public showDailyBonus(onCoinsChanged?: () => void): void {
    const { storage, audio, todayIso } = this.ctx;
    const canClaim = storage.canClaimDailyBonus(todayIso);
    const currentIdx = storage.snapshot.dailyBonus.streakIndex % 7;

    interface DailyRewardDef {
      label: string;
      icon: string;
      coins: number;
      items?: Partial<Record<PowerUpId, number>>;
      subtitle?: string;
    }

    const dailyRewards: DailyRewardDef[] = [
      { label: '15 BZ', icon: SPRITE_URLS.guiIconGold0, coins: 15 },
      { label: '25 BZ', icon: SPRITE_URLS.guiIconGold0, coins: 25 },
      { label: 'Girar ×1', icon: SPRITE_URLS.guiPictoRefresh, coins: 0, items: { rotate: 1 } },
      { label: '40 BZ', icon: SPRITE_URLS.guiIconGold1, coins: 40 },
      { label: 'Trocar ×1', icon: SPRITE_URLS.guiIconEnergy, coins: 0, items: { swap: 1 } },
      { label: '60 BZ', icon: SPRITE_URLS.guiIconGold1, coins: 60 },
      {
        label: 'Baú Especial',
        subtitle: '+100 BZ + 1× Bomba + 1× Martelo!',
        icon: SPRITE_URLS.guiIconChestGold,
        coins: 100,
        items: { bomb: 1, hammer: 1 },
      },
    ];

    const renderDay = (r: DailyRewardDef, idx: number, fullWidth = false) => {
      const isCurrent = idx === currentIdx;
      const claimed = idx < currentIdx;
      const bg = fullWidth
        ? 'linear-gradient(180deg,#c026d3 0%,#7e22ce 100%)'
        : isCurrent
          ? 'linear-gradient(180deg,#1e88ff 0%,#0f52ba 100%)'
          : 'linear-gradient(180deg,#0f63c7 0%,#0b4694 100%)';
      const border = isCurrent ? '3px solid #ffffff' : '2px solid #08285c';
      return `
        <div ${isCurrent && canClaim ? 'data-claim-tile' : ''} style="position:relative;${
          fullWidth
            ? 'grid-column:1 / -1;display:flex;align-items:center;justify-content:space-between;padding:12px 16px;'
            : 'padding:10px 6px 10px;text-align:center;'
        }background:${bg};border:${border};border-radius:14px;box-shadow:${
          isCurrent ? '0 0 16px rgba(255,255,255,0.55)' : '0 3px 0 rgba(0,0,0,0.3)'
        };cursor:${isCurrent && canClaim ? 'pointer' : 'default'};">
          ${
            isCurrent
              ? `<div style="position:absolute;top:-13px;left:50%;transform:translateX(-50%);background:#ffd83d;color:#2b1900;font-size:11px;padding:2px 10px;border-radius:8px;border:2px solid #071b40;white-space:nowrap;z-index:3;">${
                  canClaim ? 'HOJE!' : 'AMANHÃ'
                }</div>`
              : ''
          }
          ${
            fullWidth
              ? `
                <div style="display:flex;align-items:center;gap:12px;">
                  <img src="${r.icon}" style="width:52px;height:52px;object-fit:contain;" />
                  <div style="text-align:left;">
                    <div style="font-size:12px;color:#fde68a;">DIA 7</div>
                    <div style="font-size:19px;color:#fff;text-shadow:0 2px 0 #3b0764;">${r.label}</div>
                    <div style="font-size:12px;color:#f3e8ff;">${r.subtitle ?? ''}</div>
                  </div>
                </div>
                <span style="font-size:12px;background:#ffca28;color:#2b1900;padding:4px 10px;border-radius:8px;">ESPECIAL</span>
              `
              : `
                <div style="font-size:11px;color:#bde0ff;text-align:left;">DIA ${idx + 1}</div>
                <img src="${r.icon}" style="width:42px;height:42px;object-fit:contain;margin:5px 0 3px;" />
                <div style="font-size:15px;color:#fff;text-shadow:0 2px 0 #04122b;">${r.label}</div>
              `
          }
          ${
            claimed
              ? `<img src="${SPRITE_URLS.guiIconClearStamp}" style="position:absolute;inset:0;margin:auto;width:58px;height:58px;object-fit:contain;pointer-events:none;" />`
              : ''
          }
        </div>
      `;
    };

    const grid6 = dailyRewards.slice(0, 6).map((r, i) => renderDay(r, i, false)).join('');
    const day7 = renderDay(dailyRewards[6], 6, true);

    const body = `
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:8px 0 14px;">
        ${grid6}
        ${day7}
      </div>
      <button id="btn-claim-daily" class="gui-modal-btn" ${canClaim ? '' : 'disabled'} style="width:100%;padding:13px;border-radius:14px;background:${
        canClaim ? 'linear-gradient(180deg,#5ce06b,#2fb844)' : '#4a5568'
      };color:#fff;font-size:18px;cursor:${canClaim ? 'pointer' : 'not-allowed'};">
        ${canClaim ? 'RESGATAR PRÊMIO' : 'JÁ RESGATADO HOJE ✓'}
      </button>
    `;

    this.openCard('BÔNUS DIÁRIO', body, { widthPx: 440 }, el => {
      const doClaim = () => {
        if (!storage.canClaimDailyBonus(todayIso)) return;
        const reward = dailyRewards[currentIdx] ?? dailyRewards[0];
        storage.claimDailyBonus(todayIso, reward.coins, dailyRewards.length);
        if (reward.items) {
          for (const [k, v] of Object.entries(reward.items)) {
            if (v) storage.addPowerUp(k as PowerUpId, v);
          }
        }
        audio.playSfx('coins');
        onCoinsChanged?.();
        this.close();
      };

      el.querySelector('#btn-claim-daily')?.addEventListener('click', doClaim);
      el.querySelector('[data-claim-tile]')?.addEventListener('click', doClaim);
    });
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

    // Balanced 8-slice wheel: cash EV = 27.5 BZ, total EV = 48.1 BZ < spinCost (50 BZ) — no infinite loop!
    const prizes: WheelPrize[] = [
      { label: '15', icon: SPRITE_URLS.guiIconGold, type: 'coins', amount: 15 },
      { label: '25', icon: SPRITE_URLS.guiIconGold, type: 'coins', amount: 25 },
      { label: '1', icon: SPRITE_URLS.guiPictoRefresh, type: 'power', amount: 1, powerId: 'rotate' },
      { label: '40', icon: SPRITE_URLS.guiIconGold, type: 'coins', amount: 40 },
      { label: '120', icon: SPRITE_URLS.guiIconGold1, type: 'coins', amount: 120 },
      { label: '20', icon: SPRITE_URLS.guiIconGold, type: 'coins', amount: 20 },
      { label: '1', icon: SPRITE_URLS.guiIconEnergy, type: 'power', amount: 1, powerId: 'swap' },
      { label: '1', icon: SPRITE_URLS.guiIconHammer, type: 'power', amount: 1, powerId: 'hammer' },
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
    this.lockCanvasInput();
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

      <div style="display:flex;gap:8px;margin-bottom:10px;">
        <button id="btn-rate" class="gui-modal-btn" style="flex:1;padding:10px;border-radius:12px;background:#f59e0b;color:#2b1900;font-size:14px;cursor:pointer;">Avaliar na Play Store</button>
        <button id="btn-open-editor" class="gui-modal-btn" style="flex:1;padding:10px;border-radius:12px;background:#7c3aed;color:#fff;font-size:14px;cursor:pointer;">Level Editor</button>
      </div>

      ${
        !isStandalonePwa() && (canInstallPwa() || isIosDevice())
          ? `<button id="btn-install-pwa" class="gui-modal-btn" style="width:100%;padding:11px;border-radius:12px;margin-bottom:10px;background:linear-gradient(180deg,#4ade80,#16a34a);color:#fff;font-size:15px;cursor:pointer;">Instalar App (Tela Cheia)</button>`
          : ''
      }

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

      el.querySelector('#btn-install-pwa')?.addEventListener('click', () => {
        this.showInstallPwaPrompt();
      });
    });
  }

  /**
   * Mobile PWA Install Modal matching the GUI Pro UI Kit:
   * - Android/Chrome: 1-tap native install via `beforeinstallprompt`
   * - iOS Safari: clear 2-step "Add to Home Screen" guide
   */
  public showInstallPwaPrompt(onDone?: () => void): void {
    const canNativeInstall = canInstallPwa();
    const ios = isIosDevice() && !canNativeInstall;

    const iosStepsHtml = `
      <div style="background:rgba(4,16,42,0.7);border:2px solid #2563eb;border-radius:14px;padding:12px 14px;margin-bottom:14px;text-align:left;font-size:14px;line-height:1.45;color:#dbeafe;">
        <div style="margin-bottom:8px;display:flex;align-items:center;gap:8px;">
          <span style="display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:#3b82f6;color:#fff;font-size:13px;flex-shrink:0;">1</span>
          <span>Toque em <strong style="color:#ffd54f;">Compartilhar</strong> na barra inferior do Safari.</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:#3b82f6;color:#fff;font-size:13px;flex-shrink:0;">2</span>
          <span>Escolha <strong style="color:#ffd54f;">"Adicionar à Tela de Início"</strong> e abra pelo ícone!</span>
        </div>
      </div>
    `;

    const body = `
      <div style="text-align:center;">
        <div style="width:86px;height:86px;margin:2px auto 12px;border-radius:22px;background:linear-gradient(180deg,#1d4ed8,#0b2563);border:3px solid #60a5fa;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 24px rgba(0,0,0,0.45);">
          <img src="${SPRITE_URLS.guiIconGem}" style="width:58px;height:58px;object-fit:contain;filter:drop-shadow(0 4px 8px rgba(0,0,0,0.45));" />
        </div>

        <div style="font-size:21px;color:#ffd54f;margin-bottom:6px;text-shadow:0 2px 0 #051129;">
          Jogue em Tela Cheia!
        </div>
        <div style="font-size:14px;color:#cbd5e1;line-height:1.4;margin-bottom:14px;">
          Instale o <strong style="color:#fff;">Blockz Out</strong> no seu celular para abrir direto da tela inicial, sem barras do navegador.
        </div>

        ${ios ? iosStepsHtml : ''}

        <div style="display:flex;gap:10px;">
          <button id="pwa-dismiss" class="gui-modal-btn" style="flex:1;padding:12px 10px;border-radius:14px;background:linear-gradient(180deg,#64748b,#475569);color:#fff;font-size:16px;cursor:pointer;">
            AGORA NÃO
          </button>
          <button id="pwa-install" class="gui-modal-btn" style="flex:1.4;padding:12px 10px;border-radius:14px;background:linear-gradient(180deg,#4ade80,#16a34a);color:#fff;font-size:17px;cursor:pointer;text-shadow:0 2px 0 #0f4c24;">
            ${canNativeInstall ? 'INSTALAR' : 'ENTENDI'}
          </button>
        </div>
      </div>
    `;

    this.openCard('INSTALAR APP', body, { widthPx: 410 }, el => {
      el.querySelector('#pwa-dismiss')?.addEventListener('click', () => {
        this.ctx.audio.playSfx('click');
        markInstallPromptDismissed();
        this.close();
        onDone?.();
      });

      el.querySelector('#pwa-install')?.addEventListener('click', async () => {
        this.ctx.audio.playSfx('click');
        if (canNativeInstall) {
          const accepted = await promptInstallPwa();
          if (!accepted) markInstallPromptDismissed();
        } else {
          markInstallPromptDismissed();
        }
        this.close();
        onDone?.();
      });
    });
  }
}
