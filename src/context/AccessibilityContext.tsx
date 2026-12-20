import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { TextScaleLevel } from '../types/popsocial';
import { useAppLanguage } from './AppLanguageContext';
import { videoAudioDubEngine } from '../utils/contentTranslation';
import { newsAnchorSpeechEngine } from '../utils/newsAudioEngine';
import {
  notifyAppMediaAudioClaimed,
  registerAppAudioPauseHandler,
} from '../utils/singleAudioManager';
import {
  clampFemaleSpeechPitch,
  clampFemaleSpeechRate,
  normalizeBrandNameForSpeech,
  normalizeVoiceLang,
  pinkTikkyVoiceSettings,
  selectBestVoice,
  waitForVoices,
} from '../services/PinkTikkyVoiceSettings';

interface AccessibilityContextValue {
  disabilityMode: boolean;
  setDisabilityMode: (enabled: boolean) => void;
  toggleDisabilityMode: () => void;
  voiceModalOpen: boolean;
  setVoiceModalOpen: (open: boolean) => void;
  textScale: TextScaleLevel;
  cycleTextScale: () => void;
  setTextScale: (scale: TextScaleLevel) => void;
  liveCaptionsEnabled: boolean;
  toggleLiveCaptions: () => void;
  signLanguageEnabled: boolean;
  toggleSignLanguage: () => void;
  settingsModalOpen: boolean;
  setSettingsModalOpen: (open: boolean) => void;
  activeCaption: string;
  announce: (message: string, shouldSpeak?: boolean) => void;
  speakText: (text: string, options?: { force?: boolean }) => void;
  isSpeaking: boolean;
}

const AccessibilityContext = createContext<AccessibilityContextValue | null>(null);

const hasActiveUnmutedMediaPlayback = (): boolean => {
  if (typeof document === 'undefined') return false;
  if (videoAudioDubEngine.isDubbingActive()) return true;
  if (newsAnchorSpeechEngine.isActive()) return true;
  const mediaEls = document.querySelectorAll<HTMLMediaElement>('video, audio');
  for (const el of mediaEls) {
    if (!el.paused && !el.muted && el.volume > 0.01) {
      return true;
    }
  }
  return false;
};

const INTERACTIVE_NARRATE_SELECTOR =
  'button, a, [role="button"], [role="tab"], [role="switch"], [role="menuitem"], [role="link"], [role="checkbox"], [role="radio"], input, textarea, select, label, h1, h2, h3, [aria-label], [title]';

function extractAccessibleNarration(rawTarget: EventTarget | null, isThai: boolean): {
  element: HTMLElement | null;
  text: string;
} {
  if (!(rawTarget instanceof Element)) {
    return { element: null, text: '' };
  }
  const el =
    (rawTarget.closest(INTERACTIVE_NARRATE_SELECTOR) as HTMLElement | null) ||
    (rawTarget instanceof HTMLElement ? rawTarget : null);

  if (!el || el.closest('[data-skip-touch-narrate="true"]')) {
    return { element: null, text: '' };
  }

  let baseLabel = (el.getAttribute('aria-label') || '').trim();

  if (!baseLabel) {
    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      baseLabel = labelledBy
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent?.trim() || '')
        .filter(Boolean)
        .join(' ')
        .trim();
    }
  }

  if (!baseLabel) {
    baseLabel = (el.getAttribute('title') || '').trim();
  }

  if (!baseLabel && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
    const placeholder = (el.placeholder || '').trim();
    const val = (el.value || '').trim();
    if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
      const parentLabel = el.closest('label')?.textContent?.trim() || el.name || '';
      baseLabel = parentLabel;
    } else if (val) {
      baseLabel = isThai
        ? `${placeholder ? `${placeholder} ` : ''}ข้อความปัจจุบัน ${val}`
        : `${placeholder ? `${placeholder} ` : ''}current text ${val}`;
    } else if (placeholder) {
      baseLabel = isThai ? `ช่องพิมพ์ ${placeholder}` : `Input ${placeholder}`;
    }
  }

  if (!baseLabel && el instanceof HTMLSelectElement) {
    const selectedText = el.options[el.selectedIndex]?.text?.trim() || '';
    baseLabel = selectedText ? (isThai ? `ตัวเลือก ${selectedText}` : `Selected ${selectedText}`) : '';
  }

  if (!baseLabel) {
    const rawText = (el.innerText || el.textContent || '')
      .replace(/\s+/g, ' ')
      .trim();
    // Avoid reading an entire full-screen page container if user tapped empty background
    if (rawText.length > 0 && rawText.length <= 260) {
      baseLabel = rawText;
    } else if (rawText.length > 260) {
      const tag = el.tagName.toLowerCase();
      if (tag === 'button' || tag === 'a' || el.hasAttribute('role')) {
        baseLabel = rawText.slice(0, 140).trim();
      }
    }
  }

  if (!baseLabel) {
    return { element: el, text: '' };
  }

  const normalized = baseLabel.replace(/\s+/g, ' ').trim().slice(0, 160);
  const stateParts: string[] = [];

  const ariaChecked = el.getAttribute('aria-checked');
  const ariaPressed = el.getAttribute('aria-pressed');
  const ariaSelected = el.getAttribute('aria-selected');
  if (ariaChecked === 'true' || (el instanceof HTMLInputElement && el.checked)) {
    stateParts.push(isThai ? 'เปิดอยู่' : 'on');
  } else if (ariaChecked === 'false') {
    stateParts.push(isThai ? 'ปิดอยู่' : 'off');
  } else if (ariaPressed === 'true') {
    stateParts.push(isThai ? 'กำลังเลือก' : 'pressed');
  } else if (ariaSelected === 'true') {
    stateParts.push(isThai ? 'เลือกอยู่' : 'selected');
  }

  if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') {
    stateParts.push(isThai ? 'ปิดใช้งานชั่วคราว' : 'disabled');
  }

  const finalText = stateParts.length > 0 ? `${normalized} (${stateParts.join(', ')})` : normalized;
  return { element: el, text: finalText };
}

function triggerSubtleHaptic(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore vibration unsupported/blocked errors safely
  }
}

export const AccessibilityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { appLang, langMeta, t } = useAppLanguage();
  const [disabilityMode, setDisabilityModeState] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [textScale, setTextScale] = useState<TextScaleLevel>('normal');
  const [liveCaptionsEnabled, setLiveCaptionsEnabled] = useState(false);
  const [signLanguageEnabled, setSignLanguageEnabled] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [activeCaption, setActiveCaption] = useState(() => t.welcomeCaption);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const prevLangRef = useRef(appLang);
  const speakGenerationRef = useRef(0);

  // Sync HTML attributes for dynamic text scaling & disability assist mode
  useEffect(() => {
    document.documentElement.setAttribute('data-text-scale', textScale);
  }, [textScale]);

  useEffect(() => {
    document.documentElement.setAttribute(
      'data-disability-mode',
      disabilityMode ? 'true' : 'false'
    );
  }, [disabilityMode]);

  // Immediately sync Live Captions & speech engine whenever user switches app language
  useEffect(() => {
    if (prevLangRef.current !== appLang) {
      prevLangRef.current = appLang;
      const switchedMsg = `${t.languageSwitchedPrefix} ${langMeta.nativeName}`;
      setActiveCaption(switchedMsg);

      // Cancel stale speech in the previous language unless video dubbing owns speechSynthesis
      if (
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        !videoAudioDubEngine.isDubbingActive() &&
        !newsAnchorSpeechEngine.isActive()
      ) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore cancel errors
        }
        setIsSpeaking(false);
      }
    }
  }, [appLang, langMeta.nativeName, t.languageSwitchedPrefix]);

  // Stop Accessibility Assist TTS if video dubbing, Floating YouTube, or mute engages
  useEffect(() => {
    const unsubDub = videoAudioDubEngine.subscribe((snap) => {
      if (snap.state === 'speaking' || snap.state === 'loading') {
        setIsSpeaking(false);
      }
    });
    const unsubSingleAudio = registerAppAudioPauseHandler(() => {
      speakGenerationRef.current += 1;
      setIsSpeaking(false);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore cancel errors
        }
      }
    });
    const unsubVoiceSettings = pinkTikkyVoiceSettings.subscribe((voiceSettings) => {
      if (voiceSettings.isMuted) {
        speakGenerationRef.current += 1;
        setIsSpeaking(false);
      }
    });
    return () => {
      unsubDub();
      unsubSingleAudio();
      unsubVoiceSettings();
    };
  }, []);

  const speakText = useCallback(
    (text: string, options?: { force?: boolean }) => {
      const cleaned = normalizeBrandNameForSpeech(text);
      if (!cleaned) return;
      setActiveCaption(cleaned);

      const voiceSettings = pinkTikkyVoiceSettings.getSettings();
      if (voiceSettings.isMuted && !options?.force) {
        return;
      }

      // Avoid speaking over active unmuted video/music/dubbing/news narration unless explicitly requested
      if (!options?.force && hasActiveUnmutedMediaPlayback()) {
        return;
      }

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const generation = ++speakGenerationRef.current;

        const runSpeak = async () => {
          try {
            // If explicitly forced while video dubbing or news anchor is active, stop them cleanly first
            if (options?.force) {
              if (videoAudioDubEngine.isDubbingActive()) {
                videoAudioDubEngine.stop();
              }
              if (newsAnchorSpeechEngine.isActive()) {
                newsAnchorSpeechEngine.stop();
              }
            }
            notifyAppMediaAudioClaimed();
            if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
              window.speechSynthesis.cancel();
            }

            const targetLocale = normalizeVoiceLang(
              langMeta.speechLocale ||
                (typeof navigator !== 'undefined' ? navigator.language : 'th-TH')
            );
            const voices = await waitForVoices(950, targetLocale);
            if (generation !== speakGenerationRef.current) return;

            const latestSettings = pinkTikkyVoiceSettings.getSettings();
            if (latestSettings.isMuted && !options?.force) return;

            const utterance = new SpeechSynthesisUtterance(cleaned);
            const matchedVoice = selectBestVoice(voices, targetLocale, 'female');

            utterance.lang = matchedVoice?.lang || targetLocale;
            if (matchedVoice) {
              utterance.voice = matchedVoice;
            }
            utterance.rate = clampFemaleSpeechRate(latestSettings.rate);
            utterance.pitch = clampFemaleSpeechPitch(latestSettings.pitch);
            utterance.onstart = () => {
              if (generation === speakGenerationRef.current) setIsSpeaking(true);
            };
            utterance.onend = () => {
              if (generation === speakGenerationRef.current) setIsSpeaking(false);
            };
            utterance.onerror = () => {
              if (generation === speakGenerationRef.current) setIsSpeaking(false);
            };
            window.speechSynthesis.speak(utterance);
          } catch {
            if (generation === speakGenerationRef.current) setIsSpeaking(false);
          }
        };

        void runSpeak();
      }
    },
    [appLang, langMeta.speechLocale]
  );

  const announce = useCallback(
    (message: string, shouldSpeak = false) => {
      setActiveCaption(message);
      if (shouldSpeak || disabilityMode) {
        speakText(message, { force: shouldSpeak });
      }
    },
    [disabilityMode, speakText]
  );

  const lastNarratedRef = useRef<{ element: HTMLElement | null; text: string; at: number }>({
    element: null,
    text: '',
    at: 0,
  });

  // Global Touch-to-Speak, Tap-to-Read, Focus-to-Read & Explore-by-Touch Screen Narrator
  // Specifically empowers blind / low-vision / non-speaking users who navigate by touch & hearing
  useEffect(() => {
    if (!disabilityMode || typeof document === 'undefined') return;

    const isThai = langMeta.speechLocale.toLowerCase().startsWith('th');

    const narrateTarget = (target: EventTarget | null, dedupeMs: number, hapticMs: number) => {
      const { element, text } = extractAccessibleNarration(target, isThai);
      if (!element || !text) return;

      const now = Date.now();
      const prev = lastNarratedRef.current;
      if (
        (prev.element === element || prev.text === text) &&
        now - prev.at < dedupeMs
      ) {
        return;
      }

      lastNarratedRef.current = { element, text, at: now };
      if (hapticMs > 0) {
        triggerSubtleHaptic(hapticMs);
      }
      speakText(text, { force: true });
    };

    const handlePointerDown = (e: PointerEvent) => {
      narrateTarget(e.target, 500, 14);
    };

    const handleClick = (e: MouseEvent) => {
      narrateTarget(e.target, 550, 0);
    };

    const handleFocusIn = (e: FocusEvent) => {
      narrateTarget(e.target, 600, 0);
    };

    let lastExploreCheckAt = 0;
    const handleTouchMove = (e: TouchEvent) => {
      const now = Date.now();
      if (now - lastExploreCheckAt < 180) return;
      lastExploreCheckAt = now;
      const touch = e.touches?.[0];
      if (!touch) return;
      const touchedEl = document.elementFromPoint(touch.clientX, touch.clientY);
      if (!touchedEl) return;
      const { element } = extractAccessibleNarration(touchedEl, isThai);
      // Only speak when sliding finger onto a DIFFERENT element (TalkBack / VoiceOver Explore-by-Touch)
      if (element && element !== lastNarratedRef.current.element) {
        narrateTarget(element, 350, 10);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown, { capture: true, passive: true });
    document.addEventListener('click', handleClick, { capture: true, passive: true });
    document.addEventListener('focusin', handleFocusIn, { capture: true, passive: true });
    document.addEventListener('touchmove', handleTouchMove, { capture: true, passive: true });

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, { capture: true });
      document.removeEventListener('click', handleClick, { capture: true });
      document.removeEventListener('focusin', handleFocusIn, { capture: true });
      document.removeEventListener('touchmove', handleTouchMove, { capture: true });
    };
  }, [disabilityMode, langMeta.speechLocale, speakText]);

  const setDisabilityMode = useCallback(
    (enabled: boolean) => {
      setDisabilityModeState(enabled);
      if (enabled) {
        setTextScale((prev) => (prev === 'normal' ? 'large' : prev));
        setLiveCaptionsEnabled(true);
        setActiveCaption(t.disabilityOnCaption);
        triggerSubtleHaptic(35);
        speakText(t.disabilityOnCaption, { force: true });
      } else {
        setActiveCaption(t.disabilityOffCaption);
        triggerSubtleHaptic([20, 40, 20]);
        speakText(t.disabilityOffCaption, { force: true });
      }
    },
    [speakText, t.disabilityOffCaption, t.disabilityOnCaption]
  );

  const toggleDisabilityMode = useCallback(() => {
    setDisabilityMode(!disabilityMode);
  }, [disabilityMode, setDisabilityMode]);

  const cycleTextScale = useCallback(() => {
    const next: TextScaleLevel =
      textScale === 'normal' ? 'large' : textScale === 'large' ? 'xlarge' : 'normal';
    const label =
      next === 'large'
        ? t.scaleLargeCaption
        : next === 'xlarge'
          ? t.scaleXLargeCaption
          : t.scaleNormalCaption;
    setTextScale(next);
    announce(label);
  }, [announce, t.scaleLargeCaption, t.scaleNormalCaption, t.scaleXLargeCaption, textScale]);

  const toggleLiveCaptions = useCallback(() => {
    const next = !liveCaptionsEnabled;
    setLiveCaptionsEnabled(next);
    announce(next ? t.captionsOnCaption : t.captionsOffCaption);
  }, [announce, liveCaptionsEnabled, t.captionsOffCaption, t.captionsOnCaption]);

  const toggleSignLanguage = useCallback(() => {
    const next = !signLanguageEnabled;
    setSignLanguageEnabled(next);
    announce(next ? t.signOnCaption : t.signOffCaption);
  }, [announce, signLanguageEnabled, t.signOffCaption, t.signOnCaption]);

  return (
    <AccessibilityContext.Provider
      value={{
        disabilityMode,
        setDisabilityMode,
        toggleDisabilityMode,
        voiceModalOpen,
        setVoiceModalOpen,
        textScale,
        cycleTextScale,
        setTextScale,
        liveCaptionsEnabled,
        toggleLiveCaptions,
        signLanguageEnabled,
        toggleSignLanguage,
        settingsModalOpen,
        setSettingsModalOpen,
        activeCaption,
        announce,
        speakText,
        isSpeaking,
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
};

export function useAccessibility(): AccessibilityContextValue {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error('useAccessibility must be used within AccessibilityProvider');
  }
  return ctx;
}
