import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  SUPPORTED_CONTENT_LANGUAGES,
  getContentLanguageOption,
  syncAppLanguageDefault,
  type ContentLanguageCode,
  type ContentLanguageOption,
} from '../utils/contentTranslation';
import { getAppTranslation, type AppUITranslation } from '../utils/appTranslations';
import {
  appLangToVoiceLang,
  pinkTikkyVoiceSettings,
  voiceLangToAppLang,
} from '../services/PinkTikkyVoiceSettings';

const APP_LANG_STORAGE_KEY = 'unisociety_app_language_v2';

const isValidLang = (val: unknown): val is ContentLanguageCode =>
  typeof val === 'string' && SUPPORTED_CONTENT_LANGUAGES.some((item) => item.code === val);

const readStoredAppLanguage = (): ContentLanguageCode => {
  if (typeof window === 'undefined') return 'th';
  try {
    const voiceAppLang = voiceLangToAppLang(pinkTikkyVoiceSettings.getSettings().lang);
    const raw = window.localStorage.getItem(APP_LANG_STORAGE_KEY);
    if (isValidLang(raw)) {
      return voiceAppLang ?? raw;
    }
    // Migrate legacy TH/EN values if present
    if (raw === 'EN') return 'en';
    if (raw === 'TH') return 'th';
    if (voiceAppLang) return voiceAppLang;
  } catch {
    // Ignore storage read errors
  }
  return voiceLangToAppLang(pinkTikkyVoiceSettings.getSettings().lang) ?? 'th';
};

interface AppLanguageContextValue {
  appLang: ContentLanguageCode;
  setAppLang: (lang: ContentLanguageCode) => void;
  langMeta: ContentLanguageOption;
  t: AppUITranslation;
}

const AppLanguageContext = createContext<AppLanguageContextValue | null>(null);

export const AppLanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [appLang, setAppLangState] = useState<ContentLanguageCode>(() => readStoredAppLanguage());

  const setAppLang = useCallback((nextLang: ContentLanguageCode) => {
    if (!isValidLang(nextLang)) return;
    setAppLangState(nextLang);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(APP_LANG_STORAGE_KEY, nextLang);
      } catch {
        // Ignore storage write errors
      }
    }
    // Manual UI change -> sync immediately to Single Source of Truth & cancel stale speech
    pinkTikkyVoiceSettings.setLang(appLangToVoiceLang(nextLang), { cancelSpeech: true });
  }, []);

  // Two-Way Sync: Voice command / auto-detected language switch -> update visible App UI immediately
  useEffect(() => {
    return pinkTikkyVoiceSettings.subscribe((voiceSettings) => {
      const targetAppLang = voiceLangToAppLang(voiceSettings.lang);
      if (!targetAppLang) return;
      setAppLangState((prev) => {
        if (prev === targetAppLang) return prev;
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(APP_LANG_STORAGE_KEY, targetAppLang);
          } catch {
            // Ignore storage write errors
          }
        }
        return targetAppLang;
      });
    });
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = getContentLanguageOption(appLang).speechLocale;
    }
    syncAppLanguageDefault(appLang);
  }, [appLang]);

  const value = useMemo<AppLanguageContextValue>(() => {
    const langMeta = getContentLanguageOption(appLang);
    const t = getAppTranslation(appLang);
    return { appLang, setAppLang, langMeta, t };
  }, [appLang, setAppLang]);

  return <AppLanguageContext.Provider value={value}>{children}</AppLanguageContext.Provider>;
};

export function useAppLanguage(): AppLanguageContextValue {
  const ctx = useContext(AppLanguageContext);
  if (!ctx) {
    throw new Error('useAppLanguage must be used within AppLanguageProvider');
  }
  return ctx;
}
