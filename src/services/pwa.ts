import type * as Phaser from 'phaser';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
const installListeners = new Set<() => void>();
const PWA_DISMISS_KEY = 'blockz_out_pwa_dismissed_at';
const PWA_DISMISS_COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true;
}

export function canInstallPwa(): boolean {
  return deferredInstallPrompt !== null;
}

export function markInstallPromptDismissed(): void {
  try {
    localStorage.setItem(PWA_DISMISS_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }
}

export function shouldAutoPromptInstall(): boolean {
  if (!isMobileDevice() || isStandalonePwa()) return false;
  if (!canInstallPwa() && !isIosDevice()) return false;
  try {
    const raw = localStorage.getItem(PWA_DISMISS_KEY);
    if (raw) {
      const elapsed = Date.now() - Number(raw);
      if (Number.isFinite(elapsed) && elapsed < PWA_DISMISS_COOLDOWN_MS) return false;
    }
  } catch {
    // ignore storage errors
  }
  return true;
}

export function onInstallPromptAvailable(cb: () => void): () => void {
  installListeners.add(cb);
  return () => {
    installListeners.delete(cb);
  };
}

export async function promptInstallPwa(): Promise<boolean> {
  if (!deferredInstallPrompt) return false;
  await deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  return choice.outcome === 'accepted';
}

export async function requestMobileFullscreen(): Promise<void> {
  const doc = document as Document & { webkitFullscreenElement?: Element };
  const root = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };
  if (doc.fullscreenElement || doc.webkitFullscreenElement) return;
  try {
    if (root.requestFullscreen) {
      await root.requestFullscreen();
    } else if (root.webkitRequestFullscreen) {
      await root.webkitRequestFullscreen();
    }
    const orientation = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
    if (orientation?.lock) {
      await orientation.lock('portrait').catch(() => {});
    }
  } catch {
    // Some browsers (e.g. iOS Safari) do not support Fullscreen API; PWA standalone handles it.
  }
}

/**
 * Measures the device's top safe-area inset (Dynamic Island / notch) and converts it
 * into Phaser logical pixels (for logical width 720). Returns 0 on desktop or devices
 * without a top cutout.
 */
export function getSafeTopLogicalPx(): number {
  if (typeof document === 'undefined' || typeof window === 'undefined') return 0;
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;left:0;height:env(safe-area-inset-top,0px);width:0;pointer-events:none;visibility:hidden;';
  document.body.appendChild(probe);
  const cssInsetTop = probe.getBoundingClientRect().height || 0;
  probe.remove();

  const viewW = Math.max(1, window.innerWidth || 390);
  if (cssInsetTop > 0) {
    return Math.min(130, Math.round((cssInsetTop + 6) * (720 / viewW)));
  }
  if (isIosDevice() && isStandalonePwa() && window.screen.height >= 800) {
    return 86;
  }
  return 0;
}

/**
 * Computes responsive logical game height for fixed logical width (720px).
 * On tall mobile portrait screens (e.g. iPhone 16 Pro Max 9:19.5, Android 9:20), expands
 * height up to 1800px so the game fills 100% of the physical viewport edge-to-edge with
 * zero bottom/top letterboxing.
 */
export function computeResponsiveHeight(): number {
  if (typeof window === 'undefined') return 1280;
  const shell = document.getElementById('game-shell');
  const vv = window.visualViewport;
  const standalone = isStandalonePwa();

  const rect = shell?.getBoundingClientRect();
  const w = rect && rect.width > 0 ? rect.width : standalone ? window.innerWidth : vv?.width ?? window.innerWidth;
  const h = standalone
    ? Math.max(rect?.height ?? 0, window.innerHeight, document.documentElement.clientHeight)
    : rect && rect.height > 0
      ? rect.height
      : vv?.height ?? window.innerHeight;

  if (w <= 0 || h <= 0) return 1280;
  const aspect = h / w;
  if (aspect > 1280 / 720) {
    return Math.min(1800, Math.max(1280, Math.round(720 * aspect)));
  }
  return 1280;
}

/**
 * Registers the PWA Service Worker, keeps Phaser Scale synced with mobile dynamic
 * toolbars (`visualViewport`) using responsive logical height, and enters fullscreen
 * on the first tap on mobile browsers.
 */
export function initPwaAndMobileViewport(game: Phaser.Game): void {
  // 1. Register Service Worker for installable PWA support
  if (
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
  ) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // 2. Capture install prompt for Android/Chrome PWA install button
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event as BeforeInstallPromptEvent;
    installListeners.forEach(cb => cb());
  });

  // 3. Keep canvas tightly fitted inside visible mobile viewport (handles URL bar & iOS PWA)
  const shell = document.getElementById('game-shell');
  const syncViewportSize = () => {
    if (shell) {
      if (isStandalonePwa()) {
        // In iOS/Android standalone PWA, let CSS `top:0; bottom:0; height:100lvh` fill 100% edge-to-edge
        shell.style.height = '';
        shell.style.width = '';
      } else if (window.visualViewport) {
        shell.style.height = `${Math.round(window.visualViewport.height)}px`;
        shell.style.width = `${Math.round(window.visualViewport.width)}px`;
      }
    }
    const targetH = computeResponsiveHeight();
    if (Math.abs(game.scale.height - targetH) >= 4) {
      game.scale.setGameSize(720, targetH);
      const active = game.scene.getScenes(true)[0];
      if (active && active.scene.key !== 'Game') {
        active.scene.restart();
      }
    }
    game.scale.refresh();
  };

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncViewportSize);
    window.visualViewport.addEventListener('scroll', syncViewportSize);
  }
  window.addEventListener('resize', syncViewportSize);
  window.addEventListener('orientationchange', () => {
    setTimeout(syncViewportSize, 150);
  });
  game.events.once('ready', () => {
    syncViewportSize();
    setTimeout(syncViewportSize, 250);
  });

  // 4. On mobile browsers (outside standalone PWA), request fullscreen on first user tap
  if (isMobileDevice() && !isStandalonePwa()) {
    const onFirstTap = () => {
      requestMobileFullscreen().finally(() => {
        setTimeout(syncViewportSize, 120);
      });
    };
    window.addEventListener('pointerup', onFirstTap, { once: true, passive: true });
  }
}
