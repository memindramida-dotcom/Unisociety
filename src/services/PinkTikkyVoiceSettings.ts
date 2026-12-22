/**
 * PinkTikkyVoiceSettings.ts
 * Centralized Single Source of Truth for Pink Tikky's Global Multilingual Voice System
 *
 * Responsibilities:
 * 1. Persistent Voice Settings (`localStorage` key: `unisociety_voice_settings`)
 *    supporting ANY global BCP-47 locale (th-TH, en-US, ja-JP, ko-KR, zh-CN, es-ES,
 *    fr-FR, de-DE, vi-VN, id-ID, ar-SA, hi-IN, pt-BR, ru-RU, it-IT, etc.) with safe
 *    in-memory fallback Map.
 * 2. Two-Way Reactive Synchronization between manual UI controls and natural voice commands.
 * 3. Async `waitForVoices()` + Strict Global Female Voice Priority selector that NEVER
 *    falls back to a mismatched English male voice when another language is active.
 * 4. Fast Language Auto-Detector (`detectLanguageBcp47`) for instant multilingual Q&A.
 * 5. Flexible Conversational Intent Matching (Global Languages, Rate, Mute/Unmute,
 *    Stop/Pause Conversation, and Core App Navigation) + Diverse Keep-Alive Prompts.
 *
 * Copyright © 2026 Ms. Ramida Moonchai — All Rights Reserved.
 */

import { useEffect, useState } from 'react';
import type { ContentLanguageCode } from '../utils/contentTranslation';

/** Any canonical BCP-47 language locale (e.g. 'th-TH', 'en-US', 'ja-JP', 'ko-KR', 'zh-CN', 'es-ES', 'fr-FR') */
export type VoiceLang = string;
export type VoiceGender = 'female' | 'male';

export interface PinkTikkyVoiceSettingsState {
  lang: VoiceLang;
  voiceGender: VoiceGender;
  rate: number;
  pitch: number;
  isMuted: boolean;
}

export type PinkTikkyNavigationTarget =
  | 'legal'
  | 'home'
  | 'popsocial'
  | 'modern-trade'
  | 'logistics'
  | 'pro-assets';

export type PinkTikkyVoiceIntent =
  | { type: 'SET_LANG'; lang: VoiceLang; appLang: ContentLanguageCode | null }
  | { type: 'ADJUST_RATE'; direction: 'slower' | 'faster' | 'normal' }
  | { type: 'SET_MUTE'; muted: boolean }
  | { type: 'STOP_CONVERSATION' }
  | { type: 'NAVIGATE'; target: PinkTikkyNavigationTarget };

export interface AppliedVoiceIntentResult {
  intent: PinkTikkyVoiceIntent;
  nextSettings: PinkTikkyVoiceSettingsState;
  shouldSpeak: boolean;
  confirmationText: string;
}

export const VOICE_SETTINGS_STORAGE_KEY = 'unisociety_voice_settings';
export const PINK_TIKKY_MIC_CLAIMED_EVENT = 'pink-tikky-mic-claimed';
export const PINK_TIKKY_MIC_RELEASED_EVENT = 'pink-tikky-mic-released';
const LEGACY_APP_LANG_STORAGE_KEY = 'unisociety_app_language_v2';

export function notifyPinkTikkyMicClaimed(ownerId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent<{ ownerId: string }>(PINK_TIKKY_MIC_CLAIMED_EVENT, {
        detail: { ownerId },
      })
    );
  } catch {
    // Ignore custom event errors safely
  }
}

export function notifyPinkTikkyMicReleased(ownerId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent<{ ownerId: string }>(PINK_TIKKY_MIC_RELEASED_EVENT, {
        detail: { ownerId },
      })
    );
  } catch {
    // Ignore custom event errors safely
  }
}

export const MIN_SPEECH_RATE = 0.7;
export const MAX_SPEECH_RATE = 1.3;
export const MIN_SPEECH_PITCH = 0.8;
export const MAX_SPEECH_PITCH = 1.3;
export const FEMALE_VOICE_MIN_RATE = 0.95;
export const FEMALE_VOICE_MAX_RATE = 1.0;
export const FEMALE_VOICE_MIN_PITCH = 1.15;
export const FEMALE_VOICE_MAX_PITCH = 1.25;
export const RATE_STEP = 0.12;

export const DEFAULT_VOICE_SETTINGS: Readonly<PinkTikkyVoiceSettingsState> = Object.freeze({
  lang: 'th-TH',
  voiceGender: 'female',
  rate: 0.98,
  pitch: 1.18,
  isMuted: false,
});

export interface GlobalLanguageDescriptor {
  bcp47: VoiceLang;
  prefix: string;
  appLang: ContentLanguageCode | null;
  nativeName: string;
  thaiName: string;
  switchConfirmation: string;
}

export const GLOBAL_LANGUAGES: ReadonlyArray<GlobalLanguageDescriptor> = [
  {
    bcp47: 'th-TH',
    prefix: 'th',
    appLang: 'th',
    nativeName: 'ไทย',
    thaiName: 'ภาษาไทย',
    switchConfirmation: 'เปลี่ยนเป็นภาษาไทยเรียบร้อยแล้วค่ะ Pink Tikky พร้อมดูแลแล้วค่ะ',
  },
  {
    bcp47: 'en-US',
    prefix: 'en',
    appLang: 'en',
    nativeName: 'English',
    thaiName: 'ภาษาอังกฤษ',
    switchConfirmation: 'Switched to English! Pink Tikky is ready to assist you.',
  },
  {
    bcp47: 'ja-JP',
    prefix: 'ja',
    appLang: 'ja',
    nativeName: '日本語',
    thaiName: 'ภาษาญี่ปุ่น',
    switchConfirmation: '日本語に切り替えました！Pink Tikkyがお手伝いしますね。',
  },
  {
    bcp47: 'ko-KR',
    prefix: 'ko',
    appLang: 'ko',
    nativeName: '한국어',
    thaiName: 'ภาษาเกาหลี',
    switchConfirmation: '한국어로 변경했어요! Pink Tikky가 도와드릴게요.',
  },
  {
    bcp47: 'zh-CN',
    prefix: 'zh',
    appLang: 'zh',
    nativeName: '中文',
    thaiName: 'ภาษาจีน',
    switchConfirmation: '已切换为中文！Pink Tikky随时为您服务。',
  },
  {
    bcp47: 'es-ES',
    prefix: 'es',
    appLang: 'es',
    nativeName: 'Español',
    thaiName: 'ภาษาสเปน',
    switchConfirmation: '¡Cambiado a español! Pink Tikky está lista para ayudarte.',
  },
  {
    bcp47: 'fr-FR',
    prefix: 'fr',
    appLang: 'fr',
    nativeName: 'Français',
    thaiName: 'ภาษาฝรั่งเศส',
    switchConfirmation: 'Passé en français ! Pink Tikky est prête à vous aider.',
  },
  {
    bcp47: 'de-DE',
    prefix: 'de',
    appLang: 'de',
    nativeName: 'Deutsch',
    thaiName: 'ภาษาเยอรมัน',
    switchConfirmation: 'Auf Deutsch umgestellt! Pink Tikky hilft Ihnen gerne weiter.',
  },
  {
    bcp47: 'vi-VN',
    prefix: 'vi',
    appLang: 'vi',
    nativeName: 'Tiếng Việt',
    thaiName: 'ภาษาเวียดนาม',
    switchConfirmation: 'Đã chuyển sang tiếng Việt! Pink Tikky sẵn sàng hỗ trợ bạn.',
  },
  {
    bcp47: 'id-ID',
    prefix: 'id',
    appLang: 'id',
    nativeName: 'Bahasa Indonesia',
    thaiName: 'ภาษาอินโดนีเซีย',
    switchConfirmation: 'Beralih ke Bahasa Indonesia! Pink Tikky siap membantu Anda.',
  },
  {
    bcp47: 'pt-BR',
    prefix: 'pt',
    appLang: null,
    nativeName: 'Português',
    thaiName: 'ภาษาโปรตุเกส',
    switchConfirmation: 'Alterado para português! Pink Tikky está pronta para ajudar.',
  },
  {
    bcp47: 'it-IT',
    prefix: 'it',
    appLang: null,
    nativeName: 'Italiano',
    thaiName: 'ภาษาอิตาลี',
    switchConfirmation: 'Passato all’italiano! Pink Tikky è pronta ad aiutarti.',
  },
  {
    bcp47: 'ru-RU',
    prefix: 'ru',
    appLang: null,
    nativeName: 'Русский',
    thaiName: 'ภาษารัสเซีย',
    switchConfirmation: 'Переключено на русский язык! Pink Tikky готова помочь вам.',
  },
  {
    bcp47: 'ar-SA',
    prefix: 'ar',
    appLang: null,
    nativeName: 'العربية',
    thaiName: 'ภาษาอาหรับ',
    switchConfirmation: 'تم التبديل إلى اللغة العربية! Pink Tikky جاهزة لمساعدتك.',
  },
  {
    bcp47: 'hi-IN',
    prefix: 'hi',
    appLang: null,
    nativeName: 'हिन्दी',
    thaiName: 'ภาษาฮินดี',
    switchConfirmation: 'हिंदी भाषा चुन ली गई है! Pink Tikky आपकी मदद के लिए तैयार है।',
  },
];

const PREFIX_TO_BCP47: Record<string, VoiceLang> = {
  th: 'th-TH',
  en: 'en-US',
  ja: 'ja-JP',
  jp: 'ja-JP',
  ko: 'ko-KR',
  kr: 'ko-KR',
  zh: 'zh-CN',
  cn: 'zh-CN',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
  vi: 'vi-VN',
  id: 'id-ID',
  pt: 'pt-BR',
  it: 'it-IT',
  ru: 'ru-RU',
  ar: 'ar-SA',
  hi: 'hi-IN',
  nl: 'nl-NL',
  tr: 'tr-TR',
  ms: 'ms-MY',
  tl: 'fil-PH',
  fil: 'fil-PH',
  my: 'my-MM',
  km: 'km-KH',
  lo: 'lo-LA',
};

const SUPPORTED_APP_LANG_PREFIXES: Record<string, ContentLanguageCode> = {
  th: 'th',
  en: 'en',
  ja: 'ja',
  ko: 'ko',
  zh: 'zh',
  es: 'es',
  fr: 'fr',
  de: 'de',
  vi: 'vi',
  id: 'id',
};

const memoryFallbackStore = new Map<string, string>();

function safeStorageGet(key: string): string | null {
  if (typeof window !== 'undefined') {
    try {
      const value = window.localStorage.getItem(key);
      if (value !== null) return value;
    } catch {
      // Fall through to in-memory Map
    }
  }
  return memoryFallbackStore.get(key) ?? null;
}

function safeStorageSet(key: string, value: string): void {
  memoryFallbackStore.set(key, value);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Safe fallback already persisted in memoryFallbackStore
    }
  }
}

export function clampSpeechRate(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_VOICE_SETTINGS.rate;
  const clamped = Math.min(MAX_SPEECH_RATE, Math.max(MIN_SPEECH_RATE, value));
  return Math.round(clamped * 100) / 100;
}

export function clampSpeechPitch(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_VOICE_SETTINGS.pitch;
  const clamped = Math.min(MAX_SPEECH_PITCH, Math.max(MIN_SPEECH_PITCH, value));
  return Math.round(clamped * 100) / 100;
}

/**
 * Natural feminine speaking rate strictly within 0.95 - 1.0
 */
export function clampFemaleSpeechRate(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_VOICE_SETTINGS.rate;
  const clamped = Math.min(FEMALE_VOICE_MAX_RATE, Math.max(FEMALE_VOICE_MIN_RATE, value));
  return Math.round(clamped * 100) / 100;
}

/**
 * Natural feminine speaking pitch strictly within 1.15 - 1.25
 */
export function clampFemaleSpeechPitch(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_VOICE_SETTINGS.pitch;
  const clamped = Math.min(FEMALE_VOICE_MAX_PITCH, Math.max(FEMALE_VOICE_MIN_PITCH, value));
  return Math.round(clamped * 100) / 100;
}

export function getLangPrefix(lang: string): string {
  return (lang || 'th-TH').trim().toLowerCase().split(/[-_]/)[0] || 'th';
}

/**
 * Normalizes any short code or BCP-47 locale string into a canonical BCP-47 tag
 * without locking the system to only Thai or English.
 */
export function normalizeVoiceLang(input: unknown): VoiceLang {
  if (typeof input !== 'string') return DEFAULT_VOICE_SETTINGS.lang;
  const trimmed = input.trim().replace(/_/g, '-');
  if (!trimmed) return DEFAULT_VOICE_SETTINGS.lang;

  // Full BCP-47 tag (e.g. ja-JP, zh-TW, en-GB, pt-BR, fil-PH)
  const bcpMatch = trimmed.match(/^([a-zA-Z]{2,3})-([a-zA-Z]{2,4})$/);
  if (bcpMatch) {
    const primary = bcpMatch[1].toLowerCase();
    const region = bcpMatch[2].toUpperCase();
    return `${primary}-${region}`;
  }

  const lower = trimmed.toLowerCase();
  if (PREFIX_TO_BCP47[lower]) {
    return PREFIX_TO_BCP47[lower];
  }

  const prefix = lower.split('-')[0];
  if (PREFIX_TO_BCP47[prefix]) {
    return PREFIX_TO_BCP47[prefix];
  }

  if (/^[a-z]{2,3}$/.test(prefix)) {
    return `${prefix}-${prefix.toUpperCase()}`;
  }

  return DEFAULT_VOICE_SETTINGS.lang;
}

export function voiceLangToAppLang(lang: VoiceLang): ContentLanguageCode | null {
  const prefix = getLangPrefix(lang);
  return SUPPORTED_APP_LANG_PREFIXES[prefix] ?? null;
}

export function appLangToVoiceLang(appLang: string): VoiceLang {
  return normalizeVoiceLang(appLang);
}

/**
 * Fast, deterministic global language detector (Unicode script + multilingual cues).
 * Returns canonical BCP-47 locale for TTS & STT sync across all world languages.
 */
export function detectLanguageBcp47(
  rawText: string,
  fallbackLang?: VoiceLang
): VoiceLang {
  const text = (rawText || '').trim();
  const fallback = fallbackLang
    ? normalizeVoiceLang(fallbackLang)
    : pinkTikkyVoiceSettings.getSettings().lang;

  if (!text) return fallback;

  // Strip "Pink Tikky" / "Tikky" brand tokens so English brand name does not skew non-English detection
  const withoutBrand = text
    .replace(/\bpink\s*tikky\b/gi, ' ')
    .replace(/\btikky\b/gi, ' ')
    .replace(/\bunisociety\b/gi, ' ')
    .replace(/\bpopsocial\b/gi, ' ')
    .replace(/\bmodern\s*trade\b/gi, ' ')
    .replace(/\bzero[\s-]?custody\b/gi, ' ')
    .trim();

  const sample = withoutBrand || text;

  // 1. Distinctive non-Latin scripts
  if (/[\u0E00-\u0E7F]/.test(sample)) return 'th-TH';
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(sample)) return 'ja-JP';
  if (/[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/.test(sample)) return 'ko-KR';
  if (/[\u4E00-\u9FFF]/.test(sample)) return 'zh-CN';
  if (/[\u0600-\u06FF]/.test(sample)) return 'ar-SA';
  if (/[\u0900-\u097F]/.test(sample)) return 'hi-IN';
  if (/[\u0400-\u04FF]/.test(sample)) return 'ru-RU';
  if (/[\u1000-\u109F]/.test(sample)) return 'my-MM';
  if (/[\u1780-\u17FF]/.test(sample)) return 'km-KH';
  if (/[\u0E80-\u0EFF]/.test(sample)) return 'lo-LA';

  // 2. Vietnamese diacritics
  if (
    /[ăâđêôơưằắẳẵặầấẩẫậềếểễệồốổỗộờớởỡợừứửữựỳýỷỹỵ]/i.test(sample) ||
    /\b(xin chào|cảm ơn|tiếng việt|bạn khỏe không|giúp tôi)\b/i.test(sample)
  ) {
    return 'vi-VN';
  }

  // 3. European & Southeast Asian Latin-script languages
  const lower = sample.toLowerCase();
  if (
    /[¿¡ñ]/.test(lower) ||
    /\b(hola|gracias|por favor|buenos días|buenas tardes|cómo estás|español|ayuda|quiero|puedes)\b/i.test(
      lower
    )
  ) {
    return 'es-ES';
  }
  if (
    /[çœ]/.test(lower) ||
    /\b(bonjour|salut|merci|s'il vous plaît|comment ça va|français|pouvez-vous|je veux|au revoir)\b/i.test(
      lower
    )
  ) {
    return 'fr-FR';
  }
  if (
    /[ß]/.test(lower) ||
    /\b(hallo|guten tag|danke|bitte|wie geht es|deutsch|kannst du|hilfe|auf wiedersehen)\b/i.test(
      lower
    )
  ) {
    return 'de-DE';
  }
  if (
    /[ãõ]/.test(lower) ||
    /\b(olá|obrigado|obrigada|por favor|tudo bem|português|você|não)\b/i.test(lower)
  ) {
    return 'pt-BR';
  }
  if (/\b(ciao|buongiorno|grazie|per favore|come stai|italiano|arrivederci)\b/i.test(lower)) {
    return 'it-IT';
  }
  if (
    /\b(halo|selamat pagi|selamat siang|terima kasih|apa kabar|bahasa indonesia|tolong|silakan)\b/i.test(
      lower
    )
  ) {
    return 'id-ID';
  }

  // 4. English / Latin default
  if (/[a-zA-Z]{2,}/.test(sample)) {
    return 'en-US';
  }

  return fallback;
}

export function normalizeBrandNameForSpeech(rawText: string): string {
  return (rawText || '')
    .replace(/น้อง\s*พิ้?งค?์?\s*ทิกกี้/gi, 'Pink Tikky')
    .replace(/พิ้?งค?์?\s*ทิกกี้/gi, 'Pink Tikky')
    .replace(/ทิกกี้/gi, 'Tikky')
    .replace(/[*_`#>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cancelActiveSpeechSynthesis(force = false): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const synth = window.speechSynthesis;
    if (force || synth.speaking || synth.pending) {
      synth.cancel();
    }
  } catch {
    // Ignore browser speech cancel exceptions safely
  }
}

function getBrowserDefaultVoiceLang(): VoiceLang {
  if (typeof navigator !== 'undefined') {
    const browserLang =
      navigator.language ||
      (Array.isArray(navigator.languages) ? navigator.languages[0] : '');
    if (browserLang) {
      return normalizeVoiceLang(browserLang);
    }
  }
  return DEFAULT_VOICE_SETTINGS.lang;
}

function loadInitialVoiceSettings(): PinkTikkyVoiceSettingsState {
  const raw = safeStorageGet(VOICE_SETTINGS_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<PinkTikkyVoiceSettingsState>;
      return {
        lang: parsed.lang ? normalizeVoiceLang(parsed.lang) : getBrowserDefaultVoiceLang(),
        voiceGender: 'female',
        rate: clampFemaleSpeechRate(
          typeof parsed.rate === 'number' ? parsed.rate : DEFAULT_VOICE_SETTINGS.rate
        ),
        pitch: clampFemaleSpeechPitch(
          typeof parsed.pitch === 'number' ? parsed.pitch : DEFAULT_VOICE_SETTINGS.pitch
        ),
        isMuted: Boolean(parsed.isMuted),
      };
    } catch {
      // Fall through to defaults
    }
  }

  const storedAppLang = safeStorageGet(LEGACY_APP_LANG_STORAGE_KEY);
  const initialLang: VoiceLang = storedAppLang
    ? normalizeVoiceLang(storedAppLang)
    : getBrowserDefaultVoiceLang();

  const initial: PinkTikkyVoiceSettingsState = {
    ...DEFAULT_VOICE_SETTINGS,
    lang: initialLang,
    voiceGender: 'female',
  };
  safeStorageSet(VOICE_SETTINGS_STORAGE_KEY, JSON.stringify(initial));
  return initial;
}

type VoiceSettingsListener = (settings: PinkTikkyVoiceSettingsState) => void;

class PinkTikkyVoiceSettingsManager {
  private state: PinkTikkyVoiceSettingsState;
  private listeners = new Set<VoiceSettingsListener>();

  constructor() {
    this.state = loadInitialVoiceSettings();
  }

  public getSettings(): PinkTikkyVoiceSettingsState {
    return { ...this.state };
  }

  public subscribe(listener: VoiceSettingsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private persistAndNotify(shouldCancelSpeech: boolean): PinkTikkyVoiceSettingsState {
    const snapshot = { ...this.state };
    safeStorageSet(VOICE_SETTINGS_STORAGE_KEY, JSON.stringify(snapshot));

    if (shouldCancelSpeech) {
      cancelActiveSpeechSynthesis();
    }

    this.listeners.forEach((listener) => {
      try {
        listener(snapshot);
      } catch {
        // Protect other subscribers from consumer errors
      }
    });
    return snapshot;
  }

  public updateSettings(
    patch: Partial<PinkTikkyVoiceSettingsState>,
    options?: { cancelSpeech?: boolean }
  ): PinkTikkyVoiceSettingsState {
    const prev = this.state;
    const next: PinkTikkyVoiceSettingsState = {
      lang: patch.lang !== undefined ? normalizeVoiceLang(patch.lang) : prev.lang,
      voiceGender: 'female',
      rate: patch.rate !== undefined ? clampFemaleSpeechRate(patch.rate) : prev.rate,
      pitch: patch.pitch !== undefined ? clampFemaleSpeechPitch(patch.pitch) : prev.pitch,
      isMuted: patch.isMuted !== undefined ? Boolean(patch.isMuted) : prev.isMuted,
    };

    const changed =
      next.lang !== prev.lang ||
      next.voiceGender !== prev.voiceGender ||
      next.rate !== prev.rate ||
      next.pitch !== prev.pitch ||
      next.isMuted !== prev.isMuted;

    if (!changed && !options?.cancelSpeech) {
      return { ...this.state };
    }

    this.state = next;
    const mustCancel =
      Boolean(options?.cancelSpeech) ||
      (next.isMuted && !prev.isMuted);

    return this.persistAndNotify(mustCancel);
  }

  public setLang(
    lang: string,
    options?: { cancelSpeech?: boolean }
  ): PinkTikkyVoiceSettingsState {
    const normalized = normalizeVoiceLang(lang);
    return this.updateSettings(
      { lang: normalized },
      { cancelSpeech: options?.cancelSpeech ?? true }
    );
  }

  public setVoiceGender(_voiceGender: VoiceGender): PinkTikkyVoiceSettingsState {
    return this.updateSettings({ voiceGender: 'female' }, { cancelSpeech: true });
  }

  public setRate(rate: number): PinkTikkyVoiceSettingsState {
    return this.updateSettings({ rate: clampSpeechRate(rate) });
  }

  public adjustRate(delta: number): PinkTikkyVoiceSettingsState {
    return this.updateSettings({ rate: clampSpeechRate(this.state.rate + delta) });
  }

  public setPitch(pitch: number): PinkTikkyVoiceSettingsState {
    return this.updateSettings({ pitch: clampSpeechPitch(pitch) });
  }

  public setMuted(isMuted: boolean): PinkTikkyVoiceSettingsState {
    return this.updateSettings({ isMuted: Boolean(isMuted) }, { cancelSpeech: Boolean(isMuted) });
  }

  public resetDefaults(): PinkTikkyVoiceSettingsState {
    return this.updateSettings({ ...DEFAULT_VOICE_SETTINGS }, { cancelSpeech: true });
  }
}

export const pinkTikkyVoiceSettings = new PinkTikkyVoiceSettingsManager();

/**
 * React hook bound directly to the Single Source of Truth `pinkTikkyVoiceSettings`.
 */
export function usePinkTikkyVoiceSettings(): PinkTikkyVoiceSettingsState {
  const [settings, setSettings] = useState<PinkTikkyVoiceSettingsState>(() =>
    pinkTikkyVoiceSettings.getSettings()
  );

  useEffect(() => {
    setSettings(pinkTikkyVoiceSettings.getSettings());
    return pinkTikkyVoiceSettings.subscribe((next) => {
      setSettings(next);
    });
  }, []);

  return settings;
}

let cachedLoadedVoices: SpeechSynthesisVoice[] = [];
let mobileSpeechUnlocked = false;
let voicesWarmupBound = false;
let sharedUnlockAudioCtx: AudioContext | null = null;
let activeStaticAudioEl: HTMLAudioElement | null = null;

/**
 * Returns currently cached SpeechSynthesis voices synchronously (never blocks user gesture).
 */
export function getCachedLoadedVoices(): SpeechSynthesisVoice[] {
  return cachedLoadedVoices;
}

/**
 * Stops any currently playing static HTML5 <audio> clip (`public/audio/*`).
 */
export function stopStaticAudioClip(): void {
  if (!activeStaticAudioEl) return;
  try {
    activeStaticAudioEl.pause();
    activeStaticAudioEl.currentTime = 0;
  } catch {
    // Ignore media element errors safely
  }
  activeStaticAudioEl = null;
}

/**
 * Zero-cost standard HTML5 <audio> player for static clips placed in `public/audio/*`.
 * Works consistently across Pi Browser WebView, Chrome, Android, and iOS.
 */
export function playStaticAudioClip(
  url: string,
  options?: {
    volume?: number;
    playbackRate?: number;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  }
): boolean {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    options?.onError?.();
    return false;
  }
  const cleanUrl = (url || '').trim();
  if (!cleanUrl) {
    options?.onError?.();
    return false;
  }
  stopStaticAudioClip();
  try {
    const audio = new Audio(cleanUrl);
    audio.preload = 'auto';
    (audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
    audio.volume = typeof options?.volume === 'number' ? Math.min(1, Math.max(0, options.volume)) : 1;
    if (typeof options?.playbackRate === 'number' && Number.isFinite(options.playbackRate)) {
      audio.playbackRate = Math.min(1.5, Math.max(0.7, options.playbackRate));
    }
    let ended = false;
    const finish = (isError: boolean) => {
      if (ended) return;
      ended = true;
      if (activeStaticAudioEl === audio) activeStaticAudioEl = null;
      if (isError) options?.onError?.();
      else options?.onEnd?.();
    };
    audio.onplaying = () => options?.onStart?.();
    audio.onended = () => finish(false);
    audio.onerror = () => finish(true);
    activeStaticAudioEl = audio;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => finish(true));
    }
    return true;
  } catch {
    options?.onError?.();
    return false;
  }
}

/**
 * Pre-warms browser speechSynthesis voices list immediately so neural female voices
 * (Premwadee, Kanya, Pattara, Google ภาษาไทย, Aria, Samantha) are already hydrated before first tap.
 */
function bindVoiceWarmup(): void {
  if (voicesWarmupBound || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  voicesWarmupBound = true;
  const synth = window.speechSynthesis;
  const load = () => {
    try {
      const list = synth.getVoices();
      if (list && list.length > 0) {
        cachedLoadedVoices = list;
      }
    } catch {
      // Ignore browser quirks
    }
  };
  load();
  try {
    synth.addEventListener?.('voiceschanged', load);
    const prevOnVoicesChanged = synth.onvoiceschanged;
    synth.onvoiceschanged = (ev) => {
      if (typeof prevOnVoicesChanged === 'function') {
        prevOnVoicesChanged.call(synth, ev);
      }
      load();
    };
  } catch {
    // Older WebViews
  }
}

bindVoiceWarmup();

/**
 * Mobile & WebView Autoplay Unlock (iOS Safari / Android Chrome / Pi Browser):
 * Must be called inside a user click/touch gesture. Unlocks both Web Audio / HTML5 Audio
 * and Web Speech `speechSynthesis` once so subsequent playback is never silently blocked.
 */
export function unlockMobileSpeechAutoplay(): void {
  if (typeof window === 'undefined') return;

  // 1. Unlock standard Web Audio API (for cross-browser WebView audio activation)
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      if (!sharedUnlockAudioCtx) {
        sharedUnlockAudioCtx = new AudioCtx();
      }
      if (sharedUnlockAudioCtx.state === 'suspended') {
        void sharedUnlockAudioCtx.resume().catch(() => {});
      }
    }
  } catch {
    // Ignore restricted AudioContext environments safely
  }

  // 2. Unlock Web Speech API
  if (!('speechSynthesis' in window)) return;
  bindVoiceWarmup();
  const synth = window.speechSynthesis;
  try {
    if (synth.paused) {
      synth.resume();
    }
    if (!mobileSpeechUnlocked && !synth.speaking && !synth.pending) {
      const warmup = new SpeechSynthesisUtterance('');
      warmup.volume = 0;
      warmup.rate = 10;
      synth.speak(warmup);
      mobileSpeechUnlocked = true;
    }
  } catch {
    // Ignore Safari/WebView quirks
  }
}

/**
 * Reliable Async Voice Loading (awaits `onvoiceschanged` / `voiceschanged`):
 * Ensures browser voices (especially neural/female voices for `targetLang`) finish loading
 * before speaking so the browser never falls back to a default male voice.
 */
export function waitForVoices(
  timeoutMs: number = 850,
  targetLang?: VoiceLang
): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return Promise.resolve([]);
  }

  const synth = window.speechSynthesis;
  const isReady = (list: SpeechSynthesisVoice[]): boolean => {
    if (!list || list.length === 0) return false;
    if (!targetLang) return true;
    return hasVerifiedFemaleVoiceLoaded(list, targetLang);
  };

  const initial = synth.getVoices();
  if (initial && initial.length > 0) {
    cachedLoadedVoices = initial;
    if (isReady(initial)) {
      return Promise.resolve(initial);
    }
  }
  if (!targetLang && cachedLoadedVoices.length > 0) {
    return Promise.resolve(cachedLoadedVoices);
  }

  return new Promise<SpeechSynthesisVoice[]>((resolve) => {
    let settled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let timeoutTimer: ReturnType<typeof setTimeout> | null = null;
    const prevOnVoicesChanged = synth.onvoiceschanged;

    const cleanup = () => {
      if (pollTimer !== null) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      if (timeoutTimer !== null) {
        clearTimeout(timeoutTimer);
        timeoutTimer = null;
      }
      try {
        synth.removeEventListener('voiceschanged', handleVoicesChanged);
      } catch {
        // Older WebViews only support onvoiceschanged
      }
      try {
        if (synth.onvoiceschanged === onVoicesChangedBridge) {
          synth.onvoiceschanged = prevOnVoicesChanged;
        }
      } catch {
        // Ignore read-only handler quirks
      }
    };

    const finish = (voices: SpeechSynthesisVoice[]) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (voices.length > 0) {
        cachedLoadedVoices = voices;
      }
      resolve(voices);
    };

    const handleVoicesChanged = () => {
      const loaded = synth.getVoices();
      if (loaded && loaded.length > 0) {
        cachedLoadedVoices = loaded;
        if (isReady(loaded)) {
          finish(loaded);
        }
      }
    };

    const onVoicesChangedBridge = (ev: Event) => {
      if (typeof prevOnVoicesChanged === 'function') {
        prevOnVoicesChanged.call(synth, ev);
      }
      handleVoicesChanged();
    };

    try {
      synth.addEventListener?.('voiceschanged', handleVoicesChanged);
    } catch {
      // Handled via onvoiceschanged below
    }
    try {
      synth.onvoiceschanged = onVoicesChangedBridge;
    } catch {
      // Handled via addEventListener / pollTimer
    }

    pollTimer = setInterval(() => {
      const loaded = synth.getVoices();
      if (loaded && loaded.length > 0) {
        cachedLoadedVoices = loaded;
        if (isReady(loaded)) {
          finish(loaded);
        }
      }
    }, 80);

    timeoutTimer = setTimeout(() => {
      const finalVoices = synth.getVoices();
      finish(finalVoices && finalVoices.length > 0 ? finalVoices : cachedLoadedVoices);
    }, Math.max(220, timeoutMs));
  });
}

const GLOBAL_MALE_VOICE_RE =
  /(pattara|niwat|narong|somchai|somsak|sarawut|anirut|chatchai|kittisak|nattapong|sittichai|suriya|preecha|th-th-x-mol|google uk english male|microsoft .* male|david|mark|daniel|alex|george|fred|james|richard|christopher|eric|ryan|roger|steffan|andrew|brian|aaron|albert|arthur|gordon|oliver|rishi|reed|eddy|grandpa|junior|ralph|bruce|otoya|ichiro|keita|daichi|naoki|injoon|hyunsu|yunxi|yunjian|yunyang|kangkang|danny|pablo|alvaro|jorge|diego|raul|thomas|henri|paul|nicolas|stefan|conrad|killian|markus|namminh|ardi|andika|antonio|fabio|cosimo|luca|sean|ravi|dmitry|pavel|hamed|prabhat|madhur|hemant)/i;

const EXPLICIT_FEMALE_TAG_RE = /(?:^|[^a-z])(female|woman|girl|หญิง|女|여)(?:[^a-z]|$)/i;
const EXPLICIT_MALE_TAG_RE = /(?:^|[^a-z])(male|man|boy|guy|ผู้ชาย|男|남)(?:[^a-z]|$)/i;

/**
 * Checks BOTH voice.name and voice.voiceURI so Android "#male_3-local" and Windows "Microsoft Pattara"
 * are permanently blocked while explicitly female voices like "#female_1-local" are allowed.
 */
export function isMaleSpeechVoice(voice: SpeechSynthesisVoice): boolean {
  const combined = `${voice.name || ''} ${voice.voiceURI || ''}`.trim();
  if (!combined) return false;
  if (EXPLICIT_FEMALE_TAG_RE.test(combined)) return false;
  if (EXPLICIT_MALE_TAG_RE.test(combined)) return true;
  return GLOBAL_MALE_VOICE_RE.test(combined);
}

const LANGUAGE_NAME_HINTS: Record<string, RegExp> = {
  th: /(thai|ไทย)/i,
  en: /(english)/i,
  ja: /(japanese|日本)/i,
  ko: /(korean|한국)/i,
  zh: /(chinese|mandarin|cantonese|中文|普通话|國語|粵語)/i,
  es: /(spanish|español)/i,
  fr: /(french|français)/i,
  de: /(german|deutsch)/i,
  vi: /(vietnamese|tiếng việt)/i,
  id: /(indonesian|bahasa indonesia)/i,
  pt: /(portuguese|português)/i,
  it: /(italian|italiano)/i,
  ru: /(russian|русский)/i,
  ar: /(arabic|العربية)/i,
  hi: /(hindi|हिन्दी)/i,
};

const FEMALE_PRIORITY_BY_PREFIX: Record<string, ReadonlyArray<RegExp>> = {
  th: [
    /premwadee/i,
    /achara/i,
    /google\s*(ภาษาไทย|thai)/i,
    /kanya/i,
    /narisa/i,
    /(?:^|[^a-z])(female|หญิง)(?:[^a-z]|$)/i,
    /(natural|neural|online)/i,
  ],
  en: [
    /samantha/i,
    /victoria/i,
    /zira/i,
    /\baria\b/i,
    /jenny/i,
    /google\s*us\s*english/i,
    /ava|allison|karen|moira|tessa|susan|emma|claire|sara|serena/i,
    /(female)/i,
    /(natural|neural|online)/i,
  ],
  ja: [
    /kyoko/i,
    /nanami/i,
    /haruka/i,
    /ayumi/i,
    /o-ren/i,
    /google\s*(日本語|japanese)/i,
    /(female|女)/i,
    /(natural|neural|online)/i,
  ],
  ko: [
    /yuna/i,
    /sunhi/i,
    /heami/i,
    /sora/i,
    /google\s*(한국|korean)/i,
    /(female|여)/i,
    /(natural|neural|online)/i,
  ],
  zh: [
    /tingting|ting-ting/i,
    /xiaoxiao/i,
    /xiaoyi/i,
    /huihui/i,
    /yaoyao/i,
    /mei-jia|sin-ji|hsiaochen/i,
    /google\s*(普通话|中文|chinese)/i,
    /(female|女)/i,
    /(natural|neural|online)/i,
  ],
  es: [
    /monica|mónica/i,
    /paulina/i,
    /elvira/i,
    /helena/i,
    /lucia|lucía/i,
    /dalia/i,
    /google\s*(español|spanish)/i,
    /(female|natural|neural)/i,
  ],
  fr: [
    /amelie|amélie/i,
    /denise/i,
    /hortense/i,
    /audrey/i,
    /julie/i,
    /google\s*(français|french)/i,
    /(female|natural|neural)/i,
  ],
  de: [
    /anna/i,
    /katja/i,
    /hedda/i,
    /petra/i,
    /amala/i,
    /google\s*(deutsch|german)/i,
    /(female|natural|neural)/i,
  ],
  vi: [/hoaimy/i, /linh/i, /an\b/i, /google/i, /(female|natural|neural)/i],
  id: [/gadis/i, /damayanti/i, /google/i, /(female|natural|neural)/i],
  pt: [/francisca/i, /luciana/i, /maria/i, /google/i, /(female|natural|neural)/i],
  it: [/alice/i, /elsa/i, /isabella/i, /google/i, /(female|natural|neural)/i],
  ru: [/milena/i, /svetlana/i, /irina/i, /google/i, /(female|natural|neural)/i],
  ar: [/zariyah/i, /laila/i, /salma/i, /google/i, /(female|natural|neural)/i],
  hi: [/swara/i, /lekha/i, /kalpana/i, /google/i, /(female|natural|neural)/i],
};

const DEFAULT_FEMALE_PATTERNS: ReadonlyArray<RegExp> = [
  /(female|woman|หญิง|女|여)/i,
  /(natural|neural|online)/i,
  /google/i,
];

/**
 * Strict Global Voice Selector (All BCP-47 Languages + Female Voice Priority):
 * - Filters strictly to voices matching the target language prefix (or localized name).
 * - NEVER falls back to an English voice (or another wrong language) if the browser
 *   lacks a specific voice for `lang`; returns `null` so `utterance.lang = lang` lets the
 *   OS speech engine choose the closest native voice for that language.
 */
export function selectBestVoice(
  voices: SpeechSynthesisVoice[],
  lang: VoiceLang,
  _gender: VoiceGender = 'female'
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;

  const normalizedLang = normalizeVoiceLang(lang).toLowerCase();
  const prefix = getLangPrefix(normalizedLang);
  const nameHint = LANGUAGE_NAME_HINTS[prefix];

  const langVoices = voices.filter((v) => {
    const vLang = (v.lang || '').toLowerCase().replace(/_/g, '-');
    const vName = v.name || '';
    return vLang.startsWith(prefix) || (nameHint ? nameHint.test(vName) : false);
  });

  // Strict Guarantee: NEVER fallback to English or a mismatched language voice
  if (langVoices.length === 0) return null;

  const exactRegionVoices = langVoices.filter(
    (v) => (v.lang || '').toLowerCase().replace(/_/g, '-') === normalizedLang
  );

  // Strict Female Voice Only: permanently exclude ALL known male voices (including Pattara & #male_X voiceURIs)
  const exactFemalePool = exactRegionVoices.filter((v) => !isMaleSpeechVoice(v));
  const allFemalePool = langVoices.filter((v) => !isMaleSpeechVoice(v));
  const searchPools: SpeechSynthesisVoice[][] = [];
  if (exactFemalePool.length > 0) searchPools.push(exactFemalePool);
  if (allFemalePool.length > 0) searchPools.push(allFemalePool);
  if (searchPools.length === 0) return null;

  const priorityPatterns = FEMALE_PRIORITY_BY_PREFIX[prefix] || DEFAULT_FEMALE_PATTERNS;

  for (const pool of searchPools) {
    for (const pattern of priorityPatterns) {
      const match = pool.find((v) => pattern.test(`${v.name || ''} ${v.voiceURI || ''}`));
      if (match) return match;
    }
  }

  return searchPools[0][0] || null;
}

/**
 * Checks whether the currently loaded voice list already contains a verified female voice
 * for the requested language (so we wait for onvoiceschanged before speaking if only male
 * local voices like Microsoft Pattara have hydrated so far).
 */
export function hasVerifiedFemaleVoiceLoaded(
  voices: SpeechSynthesisVoice[],
  lang: VoiceLang
): boolean {
  if (!voices || voices.length === 0) return false;
  const best = selectBestVoice(voices, lang, 'female');
  if (!best || isMaleSpeechVoice(best)) return false;
  const prefix = getLangPrefix(lang);
  const patterns = FEMALE_PRIORITY_BY_PREFIX[prefix] || DEFAULT_FEMALE_PATTERNS;
  const combined = `${best.name || ''} ${best.voiceURI || ''}`;
  return patterns.some((re) => re.test(combined));
}

/**
 * Shared Global Speech Output Utility using Single Source of Truth + waitForVoices() + strict cancel()
 */
export async function speakWithPinkTikkyVoice(
  rawText: string,
  options?: {
    langOverride?: VoiceLang;
    ignoreMute?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  }
): Promise<boolean> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }

  const settings = pinkTikkyVoiceSettings.getSettings();
  if (settings.isMuted && !options?.ignoreMute) {
    return false;
  }

  const spokenText = normalizeBrandNameForSpeech(rawText);
  if (!spokenText) {
    return false;
  }

  const targetLang = options?.langOverride
    ? normalizeVoiceLang(options.langOverride)
    : settings.lang || getBrowserDefaultVoiceLang();
  const synth = window.speechSynthesis;
  const syncVoices = synth.getVoices();
  const useSyncDirectly =
    syncVoices &&
    syncVoices.length > 0 &&
    hasVerifiedFemaleVoiceLoaded(syncVoices, targetLang);
  const voices = useSyncDirectly ? syncVoices : await waitForVoices(2200, targetLang);
  const chosenVoice = selectBestVoice(voices, targetLang, 'female');

  // Interrupt only when changing from an active/pending sentence so idle mobile TTS never stalls
  cancelActiveSpeechSynthesis();
  if (synth.paused) {
    synth.resume();
  }

  const utterance = new SpeechSynthesisUtterance(spokenText);
  utterance.lang = chosenVoice?.lang || targetLang;
  if (chosenVoice) {
    utterance.voice = chosenVoice;
  }
  utterance.rate = clampFemaleSpeechRate(settings.rate);
  utterance.pitch = clampFemaleSpeechPitch(settings.pitch);

  utterance.onstart = () => {
    options?.onStart?.();
  };
  utterance.onend = () => {
    options?.onEnd?.();
  };
  utterance.onerror = () => {
    options?.onError?.();
  };

  try {
    synth.speak(utterance);
    if (synth.paused) {
      synth.resume();
    }
    return true;
  } catch {
    options?.onError?.();
    return false;
  }
}

/**
 * Polite Farewell Message when the user speaks a Stop / Pause command
 */
export function getStopConversationFarewell(lang: VoiceLang): string {
  const prefix = getLangPrefix(lang);
  switch (prefix) {
    case 'th':
      return 'ได้ค่ะ Pink Tikky ขอพักรอตรงนี้นะคะ หากต้องการคุยต่อเมื่อไหร่ เรียกได้ตลอดเลยค่ะ';
    case 'ja':
      return 'わかりました！Pink Tikkyはここで静かに待っていますね。また話したいときはいつでも呼んでくださいね。';
    case 'ko':
      return '알겠습니다! Pink Tikky는 여기서 조용히 기다릴게요. 다시 이야기하고 싶을 때 언제든 불러주세요.';
    case 'zh':
      return '好的，Pink Tikky会在这里安静地等您。什么时候想继续聊天，随时叫我就好哦。';
    case 'es':
      return 'Claro, Pink Tikky descansará aquí en silencio. Llámame cuando quieras volver a conversar.';
    case 'fr':
      return 'D’accord ! Pink Tikky reste tranquillement ici. Appelez-moi dès que vous souhaitez reprendre la discussion.';
    case 'de':
      return 'Alles klar! Pink Tikky wartet hier ganz ruhig auf Sie. Rufen Sie mich einfach, wenn Sie weiterreden möchten.';
    case 'vi':
      return 'Vâng ạ, Pink Tikky sẽ nghỉ yên tại đây nhé. Khi nào muốn trò chuyện tiếp, bạn cứ gọi mình bất cứ lúc nào.';
    case 'id':
      return 'Baik, Pink Tikky akan menunggu dengan tenang di sini ya. Panggil aku kapan saja kalau ingin mengobrol lagi.';
    default:
      return 'Of course! Pink Tikky will rest quietly right here. Just call me anytime you want to talk again.';
  }
}

/**
 * Diverse Proactive Keep-Alive Prompts (rotated without repetition after 6–8s silence)
 */
const PROACTIVE_KEEP_ALIVE_PROMPTS: Record<string, ReadonlyArray<string>> = {
  th: [
    'ยังอยู่กับ Pink Tikky ไหมคะ อยากให้พาไปดูหน้า PopSocial หรือ Pi Modern Trade Hub ดีคะ',
    'ถ้าอยากรู้เรื่องระบบ Zero-Custody หรือความปลอดภัยของ UniSociety ถาม Pink Tikky ได้เลยนะคะ',
    'หากต้องการพักหรืออยากดูหน้าจอเงียบๆ แค่พูดว่า หยุด ได้เลยนะคะ',
    'มีเรื่องไหนอยากชวน Pink Tikky คุยหรือให้ช่วยค้นหาข้อมูลเพิ่มเติมไหมคะ ถามได้ทุกภาษาเลยค่ะ',
    'อยากให้ Pink Tikky พาไปดูหน้ากฎหมายและข้อกำหนด หรือคุยเรื่องการตลาดและบัญชีดีคะ',
  ],
  en: [
    'Are you still with Pink Tikky? Would you like to explore PopSocial or Pi Modern Trade Hub?',
    'If you are curious about Zero-Custody or how UniSociety keeps you safe, feel free to ask Pink Tikky!',
    'If you prefer to browse quietly or take a break, just say stop anytime.',
    'Would you like to chat about anything or switch to another language? Pink Tikky is listening.',
  ],
  ja: [
    'まだPink Tikkyと一緒にいますか？PopSocialやModern Trade Hubを見てみますか？',
    'UniSocietyの安全性やZero-Custodyについて知りたいことがあれば、いつでもPink Tikkyに聞いてくださいね。',
    '静かに画面を見たいときは、いつでも「止めて」と言ってくださいね。',
  ],
  ko: [
    '아직 Pink Tikky와 함께 계신가요? PopSocial이나 Modern Trade Hub를 구경해 볼까요?',
    'UniSociety의 보안이나 Zero-Custody가 궁금하시면 언제든 Pink Tikky에게 물어보세요.',
    '조용히 화면을 보고 싶으시면 언제든 멈춰 라고 말씀해 주세요.',
  ],
  zh: [
    '您还在和Pink Tikky聊天吗？想先去看看PopSocial还是Modern Trade Hub呢？',
    '如果您想了解UniSociety的安全机制或Zero-Custody，随时问Pink Tikky都可以哦。',
    '如果想安静浏览页面，随时说一声“停止”就可以了哦。',
  ],
  es: [
    '¿Sigues aquí con Pink Tikky? ¿Te gustaría explorar PopSocial o Modern Trade Hub?',
    'Si quieres saber sobre Zero-Custody o la seguridad de UniSociety, pregúntale a Pink Tikky.',
    'Si prefieres navegar en silencio, solo di parar en cualquier momento.',
  ],
  fr: [
    'Êtes-vous toujours avec Pink Tikky ? Voulez-vous découvrir PopSocial ou Modern Trade Hub ?',
    'Si vous souhaitez en savoir plus sur Zero-Custody ou la sécurité d’UniSociety, demandez à Pink Tikky !',
    'Si vous préférez regarder l’écran tranquillement, dites simplement stop à tout moment.',
  ],
};

const keepAliveCursorByPrefix = new Map<string, number>();

export function getNextProactiveKeepAlivePrompt(lang: VoiceLang): string {
  const prefix = getLangPrefix(lang);
  const pool = PROACTIVE_KEEP_ALIVE_PROMPTS[prefix] || PROACTIVE_KEEP_ALIVE_PROMPTS.en;
  const prevIdx = keepAliveCursorByPrefix.get(prefix) ?? -1;
  const nextIdx = (prevIdx + 1) % pool.length;
  keepAliveCursorByPrefix.set(prefix, nextIdx);
  return pool[nextIdx];
}

const LANGUAGE_SWITCH_RULES: ReadonlyArray<{
  bcp47: VoiceLang;
  appLang: ContentLanguageCode | null;
  pattern: RegExp;
}> = [
  {
    bcp47: 'ja-JP',
    appLang: 'ja',
    pattern:
      /(พูดญี่ปุ่น|ภาษาญี่ปุ่น|ขอญี่ปุ่น|เปลี่ยนเป็นญี่ปุ่น|เปลี่ยนเป็นภาษาญี่ปุ่น|สลับเป็นญี่ปุ่น|speak\s*japanese|switch\s*to\s*japanese|in\s*japanese|japanese\s*(?:please|mode|voice)|日本語で|日本語に|にほんご)/i,
  },
  {
    bcp47: 'ko-KR',
    appLang: 'ko',
    pattern:
      /(พูดเกาหลี|ภาษาเกาหลี|ขอเกาหลี|เปลี่ยนเป็นเกาหลี|เปลี่ยนเป็นภาษาเกาหลี|สลับเป็นเกาหลี|speak\s*korean|switch\s*to\s*korean|in\s*korean|korean\s*(?:please|mode|voice)|한국어로|한국어)/i,
  },
  {
    bcp47: 'zh-CN',
    appLang: 'zh',
    pattern:
      /(พูดจีน|ภาษาจีน|ขอจีน|เปลี่ยนเป็นจีน|เปลี่ยนเป็นภาษาจีน|สลับเป็นจีน|speak\s*(?:chinese|mandarin)|switch\s*to\s*(?:chinese|mandarin)|in\s*chinese|说中文|切换中文|中文模式)/i,
  },
  {
    bcp47: 'es-ES',
    appLang: 'es',
    pattern:
      /(พูดสเปน|ภาษาสเปน|ขอสเปน|เปลี่ยนเป็นสเปน|เปลี่ยนเป็นภาษาสเปน|speak\s*spanish|switch\s*to\s*spanish|in\s*spanish|habla\s*español|en\s*español)/i,
  },
  {
    bcp47: 'fr-FR',
    appLang: 'fr',
    pattern:
      /(พูดฝรั่งเศส|ภาษาฝรั่งเศส|ขอฝรั่งเศส|เปลี่ยนเป็นฝรั่งเศส|เปลี่ยนเป็นภาษาฝรั่งเศส|speak\s*french|switch\s*to\s*french|in\s*french|parle\s*français|en\s*français)/i,
  },
  {
    bcp47: 'de-DE',
    appLang: 'de',
    pattern:
      /(พูดเยอรมัน|ภาษาเยอรมัน|เปลี่ยนเป็นเยอรมัน|เปลี่ยนเป็นภาษาเยอรมัน|speak\s*german|switch\s*to\s*german|in\s*german|auf\s*deutsch)/i,
  },
  {
    bcp47: 'vi-VN',
    appLang: 'vi',
    pattern:
      /(พูดเวียดนาม|ภาษาเวียดนาม|เปลี่ยนเป็นเวียดนาม|เปลี่ยนเป็นภาษาเวียดนาม|speak\s*vietnamese|switch\s*to\s*vietnamese|tiếng\s*việt)/i,
  },
  {
    bcp47: 'id-ID',
    appLang: 'id',
    pattern:
      /(พูดอินโด|ภาษาอินโด|เปลี่ยนเป็นอินโด|เปลี่ยนเป็นภาษาอินโด|speak\s*indonesian|switch\s*to\s*indonesian|bahasa\s*indonesia)/i,
  },
  {
    bcp47: 'pt-BR',
    appLang: null,
    pattern:
      /(พูดโปรตุเกส|ภาษาโปรตุเกส|เปลี่ยนเป็นโปรตุเกส|speak\s*portuguese|switch\s*to\s*portuguese|em\s*português)/i,
  },
  {
    bcp47: 'it-IT',
    appLang: null,
    pattern:
      /(พูดอิตาลี|ภาษาอิตาลี|เปลี่ยนเป็นอิตาลี|speak\s*italian|switch\s*to\s*italian|in\s*italiano)/i,
  },
  {
    bcp47: 'ru-RU',
    appLang: null,
    pattern:
      /(พูดรัสเซีย|ภาษารัสเซีย|เปลี่ยนเป็นรัสเซีย|speak\s*russian|switch\s*to\s*russian|по-русски)/i,
  },
  {
    bcp47: 'ar-SA',
    appLang: null,
    pattern:
      /(พูดอาหรับ|ภาษาอาหรับ|เปลี่ยนเป็นอาหรับ|speak\s*arabic|switch\s*to\s*arabic|بالعربية)/i,
  },
  {
    bcp47: 'hi-IN',
    appLang: null,
    pattern:
      /(พูดฮินดี|ภาษาฮินดี|เปลี่ยนเป็นฮินดี|speak\s*hindi|switch\s*to\s*hindi|हिंदी\s*में)/i,
  },
  {
    bcp47: 'en-US',
    appLang: 'en',
    pattern:
      /(พูดอังกฤษ|ภาษาอังกฤษ|ขออังกฤษ|เปลี่ยนเป็นอังกฤษ|เปลี่ยนเป็นภาษาอังกฤษ|สลับเป็นอังกฤษ|อังกฤษหน่อย|speak\s*english|switch\s*to\s*english|change\s*(?:language\s*)?to\s*english|in\s*english|english\s*(?:mode|please|voice))|^(?:english|อังกฤษ)$/i,
  },
  {
    bcp47: 'th-TH',
    appLang: 'th',
    pattern:
      /(พูดไทย|ภาษาไทย|ขอไทย|เปลี่ยนเป็นไทย|เปลี่ยนเป็นภาษาไทย|สลับเป็นไทย|ไทยหน่อย|speak\s*thai|switch\s*to\s*thai|change\s*(?:language\s*)?to\s*thai|in\s*thai|thai\s*(?:language|mode|please|voice))|^(?:thai|ไทย)$/i,
  },
];

/**
 * Checks whether a phrase is an explicit Stop / Pause conversation command in any major language.
 */
export function isStopConversationCommand(rawText: string): boolean {
  const normalized = (rawText || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  const compact = normalized.replace(/\s+/g, '');
  if (!normalized) return false;

  // Exclude unmute phrases like "เลิกเงียบ"
  if (/(เลิกเงียบ|เลิกหยุด|unmute|อย่าหยุด|don't stop|do not stop)/i.test(normalized)) {
    return false;
  }

  return (
    /^(?:หยุด|พักก่อน|พอแล้ว|เงียบ|เงียบก่อน|หยุดพูด|หยุดฟัง|หยุดคุย|พักคุย|stop|pause|quiet|silence|sleep)$/.test(
      normalized
    ) ||
    /(หยุดก่อน|หยุดเถอะ|หยุดนะ|หยุดพูด|หยุดฟัง|พักก่อน|พอแล้วค่ะ|พอแล้วครับ|พอแล้วนะ|เงียบก่อน|เงียบนะ|ขอเงียบ|stop\s*(?:talking|speaking|listening|now|please)|pause\s*(?:now|please)|be\s*quiet|quiet\s*please|止めて|やめて|ストップ|静かにして|멈춰|그만|조용히|停止|停下|别说了|安静|para\s*por\s*favor|detente|arrête|silence\s*s'il|stopp|hör\s*auf)/i.test(
      normalized
    ) ||
    /(หยุดพูด|หยุดฟัง|พักก่อน|พอแล้ว|เงียบก่อน)/.test(compact)
  );
}

/**
 * Flexible Conversational Intent Matching (All World Languages):
 * - Stop / Pause Conversation ("หยุด", "พักก่อน", "พอแล้ว", "เงียบ", "stop", "pause", "quiet", etc.)
 * - Switch Language (Thai, English, Japanese, Korean, Chinese, Spanish, French, German, Vietnamese, Indonesian, etc.)
 * - Speech rate adjustments (slower / faster / normal)
 * - Mute / Unmute
 * - Core app navigation (Legal, Home, PopSocial, Modern Trade, PiLogis, Pro & Asset)
 */
export function matchPinkTikkyVoiceIntent(rawText: string): PinkTikkyVoiceIntent | null {
  const normalized = (rawText || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const compact = normalized.replace(/\s+/g, '');
  if (!normalized) return null;

  // 0. Stop / Pause Conversation Command (Highest Priority)
  if (isStopConversationCommand(normalized)) {
    return { type: 'STOP_CONVERSATION' };
  }

  // 1. Switch Language (Global All-Language Support)
  for (const rule of LANGUAGE_SWITCH_RULES) {
    if (rule.pattern.test(normalized) || rule.pattern.test(compact)) {
      return { type: 'SET_LANG', lang: rule.bcp47, appLang: rule.appLang };
    }
  }

  // 2. Speech Rate -> Normal / Default
  if (
    /(ความเร็วปกติ|พูดปกติ|สปีดปกติ|เสียงปกติ|ความเร็วเดิม|normal\s*speed|default\s*speed|reset\s*speed|regular\s*speed)/i.test(
      normalized
    ) ||
    /(ความเร็วปกติ|พูดปกติ|สปีดปกติ)/.test(compact)
  ) {
    return { type: 'ADJUST_RATE', direction: 'normal' };
  }

  // 3. Speech Rate -> Slower
  if (
    /(พูดช้าลง|ช้าลงหน่อย|ช้าลงนิด|ช้าหน่อย|พูดช้าๆ|ช้าๆหน่อย|ลดความเร็ว|เบาความเร็ว|speak\s*slower|talk\s*slower|slow\s*down|\bslower\b|もっとゆっくり|천천히|慢一点)/i.test(
      normalized
    ) ||
    /(พูดช้าลง|ช้าลง|ช้าหน่อย|ลดความเร็ว)/.test(compact)
  ) {
    return { type: 'ADJUST_RATE', direction: 'slower' };
  }

  // 4. Speech Rate -> Faster
  if (
    /(พูดเร็วขึ้น|เร็วขึ้นหน่อย|เร็วขึ้นนิด|เร็วหน่อย|พูดเร็วๆ|เพิ่มความเร็ว|เร่งความเร็ว|speak\s*faster|talk\s*faster|speed\s*up|\bfaster\b|もっと速く|더\s*빨리|快一点)/i.test(
      normalized
    ) ||
    /(พูดเร็วขึ้น|เร็วขึ้น|เร็วหน่อย|เพิ่มความเร็ว|เร่งความเร็ว)/.test(compact)
  ) {
    return { type: 'ADJUST_RATE', direction: 'faster' };
  }

  // 5. Unmute / Enable Voice (check before mute so "เลิกปิดเสียง" / "unmute" matches cleanly)
  if (
    /(เปิดเสียง|พูดได้|พูดเลย|กลับมาพูด|เลิกปิดเสียง|เลิกเงียบ|เปิดไมค์เสียง|\bunmute\b|turn\s*on\s*(?:the\s*)?(?:voice|sound|audio)|voice\s*on|you\s*can\s*speak)/i.test(
      normalized
    ) ||
    /(เปิดเสียง|พูดได้|กลับมาพูด|เลิกปิดเสียง)/.test(compact)
  ) {
    return { type: 'SET_MUTE', muted: false };
  }

  // 6. Mute / Silence Voice Output
  if (
    /(ปิดเสียง|ขอเสียงเบาลง|เบาเสียงลง|งดออกเสียง|ไม่ต้องพูด|\bmute\b|turn\s*off\s*(?:the\s*)?(?:voice|sound|audio)|voice\s*off)/i.test(
      normalized
    ) ||
    /(ปิดเสียง|ขอเสียงเบาลง|งดออกเสียง)/.test(compact)
  ) {
    return { type: 'SET_MUTE', muted: true };
  }

  // 7. Navigation Intents
  if (
    /(พาไปหน้ากฎหมาย|พาไปอ่านข้อกำหนด|หน้ากฎหมาย|อ่านข้อกำหนด|เปิดข้อกำหนด|ข้อกำหนดและนโยบาย|นโยบายความเป็นส่วนตัว|กฎบัตร|go\s*to\s*legal|open\s*legal|read\s*terms|privacy\s*policy|legal\s*charter)/i.test(
      normalized
    ) ||
    /(พาไปหน้ากฎหมาย|พาไปอ่านข้อกำหนด|หน้ากฎหมาย|อ่านข้อกำหนด|เปิดข้อกำหนด)/.test(compact)
  ) {
    return { type: 'NAVIGATE', target: 'legal' };
  }

  if (
    /(กลับหน้าแรก|ไปหน้าแรก|หน้าแรก|หน้าโฮม|กลับโฮม|กลับหน้าหลัก|go\s*home|back\s*(?:to\s*)?home|home\s*page|main\s*screen)/i.test(
      normalized
    ) ||
    /(กลับหน้าแรก|ไปหน้าแรก|หน้าโฮม|กลับโฮม)/.test(compact)
  ) {
    return { type: 'NAVIGATE', target: 'home' };
  }

  if (
    /(ไป\s*pop\s*social|เปิด\s*pop\s*social|ไปป๊อปโซเชียล|เปิดป๊อปโซเชียล|open\s*pop\s*social|go\s*to\s*pop\s*social|ป๊อปโซเชียล)/i.test(
      normalized
    ) ||
    /^(?:pop\s*social)$/.test(normalized)
  ) {
    return { type: 'NAVIGATE', target: 'popsocial' };
  }

  if (
    /(ไป\s*modern\s*trade|เปิด\s*modern\s*trade|open\s*modern\s*trade|go\s*to\s*modern\s*trade|โมเดิร์น\s*เทรด|ไปห้าง|เปิดร้านค้า)/i.test(
      normalized
    ) ||
    /^(?:modern\s*trade|pi\s*modern\s*trade(?:\s*hub)?)$/.test(normalized)
  ) {
    return { type: 'NAVIGATE', target: 'modern-trade' };
  }

  if (
    /(ไป\s*pi\s*logis|เปิด\s*pi\s*logis|pilogis|โลจิสติกส์|พาย\s*โลจิส|open\s*logistics|go\s*to\s*logistics)/i.test(
      normalized
    )
  ) {
    return { type: 'NAVIGATE', target: 'logistics' };
  }

  if (
    /(ไป\s*pro\s*&?\s*assets?|เปิด\s*pro\s*&?\s*assets?|pro\s*assets?|โปร\s*แอสเซต|อสังหาริมทรัพย์)/i.test(
      normalized
    )
  ) {
    return { type: 'NAVIGATE', target: 'pro-assets' };
  }

  return null;
}

/**
 * Applies a Voice Setting Intent (`SET_LANG`, `ADJUST_RATE`, `SET_MUTE`) directly to the
 * Single Source of Truth (`pinkTikkyVoiceSettings`), triggering instant Two-Way UI Sync,
 * and returns a short natural confirmation string in the NEW active language.
 */
export function applyPinkTikkySettingIntent(
  intent: PinkTikkyVoiceIntent
): AppliedVoiceIntentResult | null {
  if (intent.type === 'SET_LANG') {
    const nextSettings = pinkTikkyVoiceSettings.setLang(intent.lang, { cancelSpeech: true });
    const descriptor = GLOBAL_LANGUAGES.find(
      (item) => getLangPrefix(item.bcp47) === getLangPrefix(intent.lang)
    );
    const confirmationText =
      descriptor?.switchConfirmation ||
      `Language switched to ${intent.lang}. Pink Tikky is ready to assist you!`;

    return {
      intent,
      nextSettings,
      shouldSpeak: !nextSettings.isMuted,
      confirmationText,
    };
  }

  if (intent.type === 'ADJUST_RATE') {
    let nextSettings: PinkTikkyVoiceSettingsState;
    if (intent.direction === 'normal') {
      nextSettings = pinkTikkyVoiceSettings.setRate(DEFAULT_VOICE_SETTINGS.rate);
    } else if (intent.direction === 'slower') {
      nextSettings = pinkTikkyVoiceSettings.adjustRate(-RATE_STEP);
    } else {
      nextSettings = pinkTikkyVoiceSettings.adjustRate(RATE_STEP);
    }

    const prefix = getLangPrefix(nextSettings.lang);
    let confirmationText: string;
    if (intent.direction === 'normal') {
      confirmationText =
        prefix === 'th'
          ? 'ปรับความเร็วเสียงกลับมาเป็นปกติเรียบร้อยแล้วค่ะ Pink Tikky พร้อมคุยต่อค่ะ'
          : 'Voice speed is back to normal now. Pink Tikky is ready.';
    } else if (intent.direction === 'slower') {
      confirmationText =
        prefix === 'th'
          ? 'ได้เลยค่ะ Pink Tikky ปรับเสียงพูดให้ช้าลงและฟังสบายขึ้นแล้วนะคะ'
          : prefix === 'ja'
            ? 'はい、Pink Tikkyはもう少しゆっくりお話ししますね。'
            : prefix === 'ko'
              ? '네, Pink Tikky가 조금 더 천천히 말씀드릴게요.'
              : 'Got it! Pink Tikky will speak a little slower for you now.';
    } else {
      confirmationText =
        prefix === 'th'
          ? 'ได้เลยค่ะ Pink Tikky ปรับเสียงพูดให้เร็วขึ้นแล้วนะคะ'
          : prefix === 'ja'
            ? 'はい、Pink Tikkyは少し速くお話ししますね。'
            : prefix === 'ko'
              ? '네, Pink Tikky가 조금 더 빠르게 말씀드릴게요.'
              : 'Got it! Pink Tikky will speak a little faster now.';
    }

    return {
      intent,
      nextSettings,
      shouldSpeak: !nextSettings.isMuted,
      confirmationText,
    };
  }

  if (intent.type === 'SET_MUTE') {
    const nextSettings = pinkTikkyVoiceSettings.setMuted(intent.muted);
    const isTh = getLangPrefix(nextSettings.lang) === 'th';
    const confirmationText = intent.muted
      ? isTh
        ? 'รับทราบค่ะ Pink Tikky ปิดเสียงพูดให้เรียบร้อยแล้วค่ะ'
        : 'Voice output muted. Pink Tikky will stay quiet until you unmute.'
      : isTh
        ? 'เปิดเสียงเรียบร้อยแล้วค่ะ Pink Tikky กลับมาคุยด้วยแล้วนะคะ'
        : 'Voice is back on! Pink Tikky is happy to talk with you again.';

    return {
      intent,
      nextSettings,
      shouldSpeak: !intent.muted,
      confirmationText,
    };
  }

  return null;
}

export function getNavigationConfirmationText(
  target: PinkTikkyNavigationTarget,
  lang: VoiceLang
): string {
  const prefix = getLangPrefix(lang);
  if (prefix === 'th') {
    switch (target) {
      case 'legal':
        return 'กำลังพาไปหน้ากฎหมายและข้อกำหนดให้ค่ะ';
      case 'home':
        return 'กำลังพากลับหน้าแรกของ UniSociety ค่ะ';
      case 'popsocial':
        return 'กำลังพาไปหน้า PopSocial ให้ค่ะ';
      case 'modern-trade':
        return 'กำลังพาไปหน้า Modern Trade Hub ให้ค่ะ';
      case 'logistics':
        return 'กำลังพาไปหน้า PiLogis Hub ให้ค่ะ';
      case 'pro-assets':
        return 'กำลังพาไปหน้า Pro & Assets ให้ค่ะ';
    }
  }
  switch (target) {
    case 'legal':
      return 'Opening the Legal and Trust Charter page now.';
    case 'home':
      return 'Returning to the UniSociety home screen now.';
    case 'popsocial':
      return 'Opening PopSocial now.';
    case 'modern-trade':
      return 'Opening Modern Trade Hub now.';
    case 'logistics':
      return 'Opening PiLogis Hub now.';
    case 'pro-assets':
      return 'Opening Pro and Assets Hub now.';
  }
}
