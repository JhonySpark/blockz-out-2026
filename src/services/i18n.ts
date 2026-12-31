import localizationData from '../../data/localization.json';
import type { LanguageCode, StorageService } from './storage';

type Dict = Record<string, string>;
const DICTIONARIES = localizationData as Record<LanguageCode, Dict>;

/**
 * Localization service supporting English, Spanish, and Portuguese
 * with `{placeholder}` interpolation (e.g. `STAGE {stage}`).
 */
export class I18nService {
  private readonly storage: StorageService;

  constructor(storage: StorageService) {
    this.storage = storage;
  }

  public get language(): LanguageCode {
    return this.storage.snapshot.language;
  }

  public setLanguage(lang: LanguageCode): void {
    this.storage.setLanguage(lang);
  }

  public t(key: string, params?: Record<string, string | number>): string {
    const dict = DICTIONARIES[this.language] ?? DICTIONARIES.en;
    let text = dict[key] ?? DICTIONARIES.en[key] ?? key;
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        text = text.replaceAll(`{${k}}`, String(v));
      }
    }
    return text;
  }
}
