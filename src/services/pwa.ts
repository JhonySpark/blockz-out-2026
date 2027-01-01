import type * as Phaser from 'phaser';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true;
}

export function canInstallPwa(): boolean {
  return deferredInstallPrompt !== null;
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
 * Registers the PWA Service Worker, keeps Phaser Scale synced with mobile dynamic
 * toolbars (`visualViewport`), and enters fullscreen on the first tap on mobile browsers.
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
  });

  // 3. Keep canvas tightly fitted inside visible mobile viewport (handles URL bar show/hide)
  const shell = document.getElementById('game-shell');
  const syncViewportSize = () => {
    const vv = window.visualViewport;
    if (shell && vv) {
      shell.style.height = `${Math.round(vv.height)}px`;
      shell.style.width = `${Math.round(vv.width)}px`;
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
  game.events.once('ready', syncViewportSize);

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
