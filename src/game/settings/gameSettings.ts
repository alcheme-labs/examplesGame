import type { Locale } from "../i18n";

export const SETTINGS_STORAGE_KEY = "last-ignition.settings";

export interface GameSettings {
  locale: Locale;
  masterVolume: number;
  muted: boolean;
}

export function createDefaultSettings(locale: Locale): GameSettings {
  return {
    locale,
    masterVolume: 0.8,
    muted: false
  };
}

export function clampVolume(value: number) {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0.8));
}

export function updateSettings(settings: GameSettings, patch: Partial<GameSettings>): GameSettings {
  return {
    ...settings,
    ...patch,
    masterVolume: patch.masterVolume === undefined ? settings.masterVolume : clampVolume(patch.masterVolume)
  };
}

export function serializeSettings(settings: GameSettings) {
  return JSON.stringify(settings);
}

export function parseStoredSettings(raw: string | null | undefined, fallbackLocale: Locale): GameSettings {
  if (!raw) {
    return createDefaultSettings(fallbackLocale);
  }

  try {
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const locale = parsed.locale === "zh" || parsed.locale === "en" ? parsed.locale : fallbackLocale;
    return updateSettings(createDefaultSettings(locale), {
      locale,
      masterVolume: typeof parsed.masterVolume === "number" ? parsed.masterVolume : undefined,
      muted: parsed.muted === true
    });
  } catch {
    return createDefaultSettings(fallbackLocale);
  }
}
