import type { AppContext } from '../appContext';
import { SPRITE_URLS } from '../assetsManifest';
import type { LanguageCode } from '../services/storage';

/**
 * Renders responsive, mobile-friendly modal popups styled with the
 * CasualStrategyUI_Res_v1.2 kit (panels, buttons, toggles, icons, LuckiestGuy font).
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

  private openCard(title: string, bodyHtml: string, onMount?: (el: HTMLElement) => void): void {
    if (!this.root) return;
    this.close();
    this.ctx.audio.playSfx('bannerIn');

    const backdrop = document.createElement('div');
    backdrop.style.cssText = `
      position: fixed; inset: 0; background: rgba(6, 10, 22, 0.8);
      display: flex; align-items: center; justify-content: center;
      padding: 16px; z-index: 40; backdrop-filter: blur(4px);
    `;

    const card = document.createElement('div');
    card.style.cssText = `
      width: min(440px, 100%);
      background: url("${SPRITE_URLS.uiPanelBg}") center/100% 100% no-repeat;
      padding: 26px 24px 24px;
      color: #fff; position: relative;
      max-height: 90vh; overflow-y: auto;
      font-family: 'LuckiestGuy', 'Segoe UI', sans-serif;
    `;

    card.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;">
        <h2 style="margin:0;font-size:24px;letter-spacing:0.8px;color:#ffd54f;text-shadow:0 3px 0 #0f172a;">${title}</h2>
        <button data-close style="background:url('${SPRITE_URLS.uiBtnClose}') center/contain no-repeat;border:none;width:42px;height:42px;cursor:pointer;"></button>
      </div>
      <div>${bodyHtml}</div>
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

  public showSettings(onChanged?: () => void): void {
    const { i18n, storage, audio } = this.ctx;
    const snap = storage.snapshot;

    const toggleRow = (id: string, label: string, checked: boolean) => `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 14px;background:rgba(12,20,45,0.55);border-radius:14px;margin-bottom:10px;">
        <span style="font-size:18px;text-shadow:0 2px 0 #0f172a;">${label}</span>
        <button id="${id}" data-checked="${checked}" style="width:76px;height:36px;border:none;background:url('${
      checked ? SPRITE_URLS.uiToggleOn : SPRITE_URLS.uiToggleOff
    }') center/contain no-repeat;cursor:pointer;"></button>
      </div>
    `;

    const body = `
      ${toggleRow('opt-sound', i18n.t('SOUNDS'), snap.soundEnabled)}
      ${toggleRow('opt-music', i18n.t('MUSIC'), snap.musicEnabled)}
      ${toggleRow('opt-vib', i18n.t('VIBRATION'), snap.vibrationEnabled)}
      <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 14px;background:rgba(12,20,45,0.55);border-radius:14px;margin-bottom:16px;">
        <span style="font-size:18px;text-shadow:0 2px 0 #0f172a;">Language</span>
        <select id="opt-lang" style="background:#1c2c58;color:#fff;border:2px solid #5f7ec9;border-radius:10px;padding:6px 12px;font-family:inherit;font-size:15px;">
          <option value="en" ${snap.language === 'en' ? 'selected' : ''}>English</option>
          <option value="es" ${snap.language === 'es' ? 'selected' : ''}>Español</option>
          <option value="pt" ${snap.language === 'pt' ? 'selected' : ''}>Português</option>
        </select>
      </div>
      <div style="display:flex;gap:10px;">
        <button id="btn-open-editor" style="flex:1;height:52px;border:none;background:url('${SPRITE_URLS.uiBtnPurple}') center/100% 100% no-repeat;color:#fff;font-family:inherit;font-size:17px;text-shadow:0 2px 0 #0f172a;cursor:pointer;">Level Editor</button>
        <button id="btn-close-ok" style="flex:1;height:52px;border:none;background:url('${SPRITE_URLS.uiBtnGreen}') center/100% 100% no-repeat;color:#fff;font-family:inherit;font-size:17px;text-shadow:0 2px 0 #0f172a;cursor:pointer;">${i18n.t('OK')}</button>
      </div>
    `;

    this.openCard(i18n.t('SETTINGS'), body, el => {
      let sound = snap.soundEnabled;
      let music = snap.musicEnabled;
      let vib = snap.vibrationEnabled;

      const wireToggle = (id: string, get: () => boolean, set: (v: boolean) => void) => {
        const btn = el.querySelector(`#${id}`) as HTMLButtonElement;
        btn.addEventListener('click', () => {
          const next = !get();
          set(next);
          btn.style.backgroundImage = `url('${next ? SPRITE_URLS.uiToggleOn : SPRITE_URLS.uiToggleOff}')`;
          storage.setAudioSettings(sound, music, vib);
          audio.syncMusic();
          onChanged?.();
        });
      };

      wireToggle('opt-sound', () => sound, v => (sound = v));
      wireToggle('opt-music', () => music, v => (music = v));
      wireToggle('opt-vib', () => vib, v => (vib = v));

      const langEl = el.querySelector('#opt-lang') as HTMLSelectElement;
      langEl.addEventListener('change', () => {
        i18n.setLanguage(langEl.value as LanguageCode);
        onChanged?.();
        this.showSettings(onChanged);
      });
      el.querySelector('#btn-open-editor')?.addEventListener('click', () => {
        this.close();
        this.ctx.onOpenEditor?.();
      });
      el.querySelector('#btn-close-ok')?.addEventListener('click', () => this.close());
    });
  }

  public showDailyBonus(onCoinsChanged?: () => void): void {
    const { i18n, config, storage, audio, todayIso } = this.ctx;
    const canClaim = storage.canClaimDailyBonus(todayIso);
    const currentIdx = storage.snapshot.dailyBonus.streakIndex;

    const cells = config.dailyBonusRewards
      .map((amt, idx) => {
        const isCurrent = idx === currentIdx;
        const claimed = idx < currentIdx;
        const bg = isCurrent ? SPRITE_URLS.uiSmallBtnYellow : claimed ? SPRITE_URLS.uiSmallBtnDim : SPRITE_URLS.uiSmallBtnBlue;
        return `
          <div style="background:url('${bg}') center/100% 100% no-repeat;padding:12px 8px;text-align:center;opacity:${claimed ? 0.55 : 1};">
            <div style="font-size:13px;text-shadow:0 2px 0 #0f172a;margin-bottom:4px;">${i18n.t('DAY')} ${idx + 1}</div>
            <img src="${SPRITE_URLS.uiIconGold}" style="width:32px;height:32px;object-fit:contain;" />
            <div style="font-size:17px;text-shadow:0 2px 0 #0f172a;margin-top:2px;">+${amt}</div>
          </div>
        `;
      })
      .join('');

    const body = `
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px;">${cells}</div>
      <button id="btn-claim-daily" ${canClaim ? '' : 'disabled'} style="width:100%;height:56px;border:none;background:url('${
      canClaim ? SPRITE_URLS.uiBtnGreen : SPRITE_URLS.uiBtnDim
    }') center/100% 100% no-repeat;color:#fff;font-family:inherit;font-size:19px;text-shadow:0 2px 0 #0f172a;cursor:${
      canClaim ? 'pointer' : 'not-allowed'
    };">
        ${canClaim ? i18n.t('GETFREE') : 'Claimed Today'}
      </button>
    `;

    this.openCard(i18n.t('DAILYREWARD'), body, el => {
      el.querySelector('#btn-claim-daily')?.addEventListener('click', () => {
        if (!storage.canClaimDailyBonus(todayIso)) return;
        const reward = config.dailyBonusRewards[currentIdx] ?? 10;
        storage.claimDailyBonus(todayIso, reward, config.dailyBonusRewards.length);
        audio.playSfx('coins');
        onCoinsChanged?.();
        this.close();
      });
    });
  }

  public showLuckySpin(onCoinsChanged?: () => void): void {
    const { i18n, config, storage, audio, todayIso } = this.ctx;
    const isFree = storage.canFreeSpin(todayIso);
    const cost = isFree ? 0 : config.spinCost;
    const rewards = config.spinRewards;

    const wheelItems = rewards
      .map(
        (amt, i) => `
        <div data-slice="${i}" style="padding:12px 8px;background:url('${SPRITE_URLS.uiSmallBtnBlue}') center/100% 100% no-repeat;text-align:center;">
          <img src="${SPRITE_URLS.uiIconGold}" style="width:28px;height:28px;" />
          <div style="font-size:16px;text-shadow:0 2px 0 #0f172a;">+${amt}</div>
        </div>
      `,
      )
      .join('');

    const body = `
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px;">${wheelItems}</div>
      <div id="spin-result" style="text-align:center;min-height:26px;font-size:20px;color:#ffd54f;text-shadow:0 2px 0 #0f172a;margin-bottom:10px;"></div>
      <button id="btn-spin" style="width:100%;height:56px;border:none;background:url('${SPRITE_URLS.uiBtnYellow}') center/100% 100% no-repeat;color:#fff;font-family:inherit;font-size:19px;text-shadow:0 2px 0 #593300;cursor:pointer;">
        ${isFree ? i18n.t('FREESPIN') : `${i18n.t('OK')} (${cost} Coins)`}
      </button>
    `;

    this.openCard('LUCKY SPIN', body, el => {
      const btn = el.querySelector('#btn-spin') as HTMLButtonElement;
      const resultEl = el.querySelector('#spin-result') as HTMLElement;
      btn.addEventListener('click', () => {
        if (!isFree && !storage.consumeCoins(cost)) {
          resultEl.textContent = 'Not enough coins!';
          return;
        }
        if (isFree) storage.markFreeSpinUsed(todayIso);
        btn.disabled = true;
        audio.playSfx('spinBonus');

        const winIdx = Math.floor(Math.random() * rewards.length);
        const slices = Array.from(el.querySelectorAll('[data-slice]')) as HTMLElement[];
        let step = 0;
        const totalSteps = 12 + winIdx;
        const timer = window.setInterval(() => {
          slices.forEach(s => (s.style.filter = 'none'));
          slices[step % slices.length].style.filter = 'brightness(1.4) drop-shadow(0 0 8px #ffd54f)';
          if (step >= totalSteps) {
            window.clearInterval(timer);
            const won = rewards[winIdx];
            storage.addCoins(won);
            audio.playSfx('coins');
            resultEl.textContent = `+${won} Coins!`;
            onCoinsChanged?.();
          }
          step++;
        }, 85);
      });
    });
  }

  public showCoinsShop(onCoinsChanged?: () => void): void {
    const { i18n, config, storage, audio } = this.ctx;
    const packs = [
      { coins: config.coinsForAd, label: `${i18n.t('GETFREE')} (+${config.coinsForAd})`, price: i18n.t('FREE'), btn: SPRITE_URLS.uiSmallBtnGreen },
      { coins: 50, label: '50 Coins', price: '$0.99', btn: SPRITE_URLS.uiSmallBtnBlue },
      { coins: 150, label: '150 Coins', price: '$2.99', btn: SPRITE_URLS.uiSmallBtnPurple },
      { coins: 500, label: '500 Coins', price: '$7.99', btn: SPRITE_URLS.uiSmallBtnYellow },
    ];

    const body = packs
      .map(
        (p, idx) => `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 14px;background:rgba(12,20,45,0.55);border-radius:14px;margin-bottom:10px;">
        <div style="display:flex;align-items:center;gap:12px;">
          <img src="${SPRITE_URLS.uiIconGoldBig}" style="width:36px;height:36px;object-fit:contain;" />
          <span style="font-size:18px;text-shadow:0 2px 0 #0f172a;">${p.label}</span>
        </div>
        <button data-pack="${idx}" style="min-width:96px;height:44px;padding:0 14px;border:none;background:url('${p.btn}') center/100% 100% no-repeat;color:#fff;font-family:inherit;font-size:16px;text-shadow:0 2px 0 #0f172a;cursor:pointer;">${p.price}</button>
      </div>
    `,
      )
      .join('');

    this.openCard(i18n.t('COINSSHOP'), body, el => {
      el.querySelectorAll('[data-pack]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number((btn as HTMLElement).dataset.pack);
          const pack = packs[idx];
          storage.addCoins(pack.coins);
          audio.playSfx('coins');
          onCoinsChanged?.();
          this.close();
        });
      });
    });
  }
}
