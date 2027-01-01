import configData from '../data/config.json';
import itemsData from '../data/items.json';
import bonusData from '../data/bonus-items.json';
import type { BonusItemDef, GameConfig, GameMode, ItemPalette } from './game/types';
import { AudioService } from './services/audio';
import { I18nService } from './services/i18n';
import { LevelRepository } from './services/levelRepository';
import { StorageService } from './services/storage';
import { ModalManager } from './ui/ModalManager';
import { LevelEditorUI } from './ui/LevelEditorUI';

export interface LaunchGameParams {
  mode: GameMode;
  levelNumber: number;
  fromEditor?: boolean;
}

/**
 * Dependency-injected application container shared across Phaser scenes and UI overlays.
 */
export class AppContext {
  public readonly config: GameConfig;
  public readonly items: ItemPalette[];
  public readonly bonuses: BonusItemDef[];
  public readonly storage: StorageService;
  public readonly audio: AudioService;
  public readonly i18n: I18nService;
  public readonly levels: LevelRepository;
  public readonly modal: ModalManager;
  public readonly editor: LevelEditorUI;

  public launchParams: LaunchGameParams = { mode: 'Classic', levelNumber: 1 };
  public onOpenEditor?: () => void;
  public onSceneNavigate?: (sceneKey: string, params?: LaunchGameParams) => void;
  public onSetCanvasInputEnabled?: (enabled: boolean) => void;

  constructor(overlayRoot: HTMLElement | null) {
    this.config = configData as GameConfig;
    this.items = itemsData as ItemPalette[];
    this.bonuses = bonusData as BonusItemDef[];
    this.storage = new StorageService(this.config.startingCoins);
    this.audio = new AudioService(this.storage);
    this.i18n = new I18nService(this.storage);
    this.levels = new LevelRepository(this.storage);
    this.modal = new ModalManager(overlayRoot, this);
    this.editor = new LevelEditorUI(overlayRoot, this);
  }

  public get todayIso(): string {
    return new Date().toISOString().slice(0, 10);
  }
}
