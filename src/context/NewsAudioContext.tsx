import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  NewsAnalystMessage,
  NewsArticle,
  NewsFocusAngle,
  NewsUserPreferences,
  NewsVoicePersonaId,
} from '../types/news';
import type { AppScreenId, EcosystemPillarId, PopSocialRouteId } from '../types/popsocial';
import {
  buildPinkTikkyStoryChunks,
  newsAnchorSpeechEngine,
} from '../utils/newsAudioEngine';
import {
  streamPinkTikkyLive,
  type PinkTikkyEmotion,
} from '../utils/newsAnalystClient';
import {
  getVisibleMenuLabels,
  tryHumanSocialNavigation,
} from '../utils/pinkTikkyNavigator';
import {
  buildZeroPiiBehaviorSummary,
  recordInteractionBehavior,
} from '../utils/pinkTikkyMemory';
import {
  getLocalizedNewsArticle,
  getNewsStrings,
  resolveNewsLocale,
  type NewsLocale,
} from '../utils/newsLocalization';
import {
  learnPreferencesFromQuestion,
  loadNewsUserPreferences,
  saveNewsUserPreferences,
} from '../utils/newsPreferences';
import { newsRepository } from '../utils/newsRepository';
import {
  classifyHandsFreeVoiceCommand,
  detectSpokenLanguage,
  selectArticlesForVoiceIntent,
  VOICE_LANG_TO_SPEECH_LOCALE,
  type DetectedVoiceLang,
  type PinkTikkyPlayfulAction,
  type PinkTikkyResizeAction,
  type PinkTikkyWalkDirection,
} from '../utils/newsVoiceCommands';
import {
  getContentLanguageOption,
  type ContentLanguageCode,
} from '../utils/contentTranslation';
import {
  getPinkTikkyBilingualBubbleText,
  getPinkTikkyBilingualOnboardingSegments,
  getPinkTikkyDailyGreeting,
} from '../utils/pinkTikkyScripts';
import {
  claimAudioForFloatingYouTube,
  notifyAppMediaAudioClaimed,
  registerAppAudioPauseHandler,
} from '../utils/singleAudioManager';
import { storyAudioEngine } from '../utils/storyMusicEngine';
import { useAppLanguage } from './AppLanguageContext';

export const NEWS_READ_UPDATED_EVENT = 'popsocial-news-read-updated';

export interface HandsFreeExecutionHooks {
  activeScreen?: AppScreenId;
  activeRoute?: PopSocialRouteId;
  isOnNewsPage?: boolean;
  onNavigateHome?: () => void;
  onNavigateRoute?: (route: PopSocialRouteId) => void;
  onOpenPillar?: (pillar: EcosystemPillarId) => void;
  onNavigateLegal?: (tab?: 'privacy' | 'terms') => void;
  onNavigateBack?: () => void;
  onScrollPage?: (direction: 'down' | 'up') => void;
  onCloseActiveOverlay?: () => boolean;
  onHideTikky?: () => void;
  onStandbyTikky?: () => void;
  onShowTikky?: () => void;
  onWalkDirection?: (direction: PinkTikkyWalkDirection) => void;
  onToggleFreeRoam?: (enabled: boolean) => void;
  onResizeTikky?: (action: PinkTikkyResizeAction) => void;
  onResetPosition?: () => void;
  onSetContinuousListening?: (enabled: boolean) => void;
  onGuideCurrentScreen?: () => void;
  onScrollToArticle?: (articleId: string) => void;
  onOpenFieldVideo?: (article: NewsArticle) => void;
  onOpenEvidenceSheet?: (article: NewsArticle, question?: string) => void;
  onDialogueUpdate?: (text: string, emotion?: PinkTikkyEmotion) => void;
  getTikkyState?: () => {
    scalePercent: number;
    freeRoam: boolean;
  };
}

export interface HandsFreeExecutionResult {
  feedback: string;
  shouldWave: boolean;
  action?: PinkTikkyPlayfulAction | 'pointing';
  switchedLocale?: NewsLocale;
  navigated?: boolean;
}

interface NewsAudioContextValue {
  activeArticle: NewsArticle | null;
  queue: NewsArticle[];
  queueIndex: number;
  voicePersonaId: NewsVoicePersonaId;
  newsLocale: NewsLocale;
  activeVoiceLocale: string;
  speechRate: number;
  isPlaying: boolean;
  isPaused: boolean;
  isThinking: boolean;
  voiceMuted: boolean;
  activeViseme: number;
  speechEnergy: number;
  currentChunkIndex: number;
  totalChunks: number;
  currentSpokenText: string;
  lastCompanionReply: string;
  errorMessage: string | null;
  signLanguageEnabled: boolean;
  userPreferences: NewsUserPreferences;
  hasNextInQueue: boolean;
  setVoiceMuted: (muted: boolean) => void;
  setSignLanguageEnabled: (enabled: boolean) => void;
  playArticle: (article: NewsArticle, playlist?: NewsArticle[]) => void;
  playDailyEdition: (articles: NewsArticle[]) => void;
  executeHandsFreeCommand: (
    rawTranscript: string,
    allArticles: NewsArticle[],
    hooks: HandsFreeExecutionHooks
  ) => HandsFreeExecutionResult;
  togglePlayPause: () => void;
  pauseNews: () => void;
  skipToNext: () => NewsArticle | null;
  skipToPrevious: () => NewsArticle | null;
  closeNewsPlayer: () => void;
  setVoicePersona: (personaId: NewsVoicePersonaId) => void;
  setFocusAngle: (angle: NewsFocusAngle) => void;
  recordUserQuestionPreference: (
    question: string,
    category: NewsArticle['category']
  ) => NewsUserPreferences;
  speakCompanionReply: (
    text: string,
    localeOverride?: NewsLocale,
    speechLocaleOverride?: string
  ) => void;
  speakBilingualWelcome: () => void;
}

const NewsAudioContext = createContext<NewsAudioContextValue | null>(null);

function toCanonicalArticle(article: NewsArticle): NewsArticle {
  return newsRepository.getArticleById(article.id) ?? article;
}

function toCanonicalList(articles: NewsArticle[]): NewsArticle[] {
  return articles.map(toCanonicalArticle);
}

const ROUTE_SPEECH_LABELS: Record<PopSocialRouteId, { th: string; en: string }> = {
  hub: { th: 'หน้าหลัก PopSocial Hub', en: 'PopSocial Hub' },
  feed: { th: 'หน้าฟีด PopSocial', en: 'PopSocial Feed' },
  news: { th: 'หน้าข่าวคุณภาพ PopSocial News', en: 'PopSocial Quality News' },
  studio: { th: 'หน้า Pop Studio สำหรับสร้างสรรค์คลิป', en: 'Pop Studio' },
  chat: { th: 'หน้าแชทและห้องประชุมออนไลน์', en: 'Chat and Meeting' },
  profile: { th: 'หน้าโปรไฟล์ส่วนตัวของคุณ', en: 'your Profile page' },
};

export const NewsAudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { appLang, setAppLang } = useAppLanguage();
  const newsLocale = resolveNewsLocale(appLang);

  const [userPreferences, setUserPreferences] = useState<NewsUserPreferences>(() =>
    loadNewsUserPreferences()
  );
  const [voicePersonaId, setVoicePersonaId] = useState<NewsVoicePersonaId>('friendly-brief');
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [activeVoiceLocale, setActiveVoiceLocale] = useState<string>(
    () => getContentLanguageOption(appLang).speechLocale
  );
  const [queue, setQueue] = useState<NewsArticle[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isThinking, setIsThinking] = useState<boolean>(false);
  const [voiceMuted, setVoiceMutedState] = useState<boolean>(false);
  const [activeViseme, setActiveViseme] = useState<number>(0);
  const [speechEnergy, setSpeechEnergy] = useState<number>(0);
  const [currentChunkIndex, setCurrentChunkIndex] = useState<number>(0);
  const [totalChunks, setTotalChunks] = useState<number>(0);
  const [currentSpokenText, setCurrentSpokenText] = useState<string>('');
  const [lastCompanionReply, setLastCompanionReply] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [signLanguageEnabled, setSignLanguageEnabled] = useState<boolean>(false);

  const queueRef = useRef<NewsArticle[]>([]);
  const queueIndexRef = useRef<number>(0);
  const voicePersonaRef = useRef<NewsVoicePersonaId>(voicePersonaId);
  const speechRateRef = useRef<number>(speechRate);
  const activeVoiceLocaleRef = useRef<string>(activeVoiceLocale);
  const signLanguageRef = useRef<boolean>(signLanguageEnabled);
  const appLangRef = useRef(appLang);
  const newsLocaleRef = useRef<NewsLocale>(newsLocale);
  const isPlayingRef = useRef<boolean>(false);
  const voiceMutedRef = useRef<boolean>(false);
  const prevLocaleRef = useRef<NewsLocale>(newsLocale);
  const companionHistoryRef = useRef<NewsAnalystMessage[]>([]);
  const dialogueRequestTokenRef = useRef<number>(0);
  const streamAbortControllerRef = useRef<AbortController | null>(null);

  const abortActiveStream = useCallback(() => {
    if (streamAbortControllerRef.current) {
      try {
        streamAbortControllerRef.current.abort();
      } catch {
        // Ignore abort errors
      }
      streamAbortControllerRef.current = null;
    }
  }, []);

  queueRef.current = queue;
  queueIndexRef.current = queueIndex;
  voicePersonaRef.current = voicePersonaId;
  speechRateRef.current = speechRate;
  activeVoiceLocaleRef.current = activeVoiceLocale;
  signLanguageRef.current = signLanguageEnabled;
  appLangRef.current = appLang;
  newsLocaleRef.current = newsLocale;
  isPlayingRef.current = isPlaying;
  voiceMutedRef.current = voiceMuted;

  const rawActiveArticle = queue[queueIndex] ?? null;
  const activeArticle = useMemo(
    () =>
      rawActiveArticle
        ? getLocalizedNewsArticle(toCanonicalArticle(rawActiveArticle), newsLocale)
        : null,
    [rawActiveArticle, newsLocale]
  );
  const hasNextInQueue = queueIndex + 1 < queue.length;

  const silenceOtherAppAudio = useCallback(() => {
    try {
      storyAudioEngine.stop();
    } catch {
      // Ignore if storyAudioEngine is idle
    }
    try {
      notifyAppMediaAudioClaimed();
    } catch {
      // Ignore audio manager errors
    }
  }, []);

  const setVoiceMuted = useCallback((muted: boolean) => {
    voiceMutedRef.current = muted;
    setVoiceMutedState(muted);
    if (muted) {
      dialogueRequestTokenRef.current += 1;
      abortActiveStream();
      setIsThinking(false);
      newsAnchorSpeechEngine.stop();
      setIsPlaying(false);
      setIsPaused(false);
      setActiveViseme(0);
      setSpeechEnergy(0);
    }
  }, [abortActiveStream]);

  const pauseNews = useCallback(() => {
    dialogueRequestTokenRef.current += 1;
    abortActiveStream();
    setIsThinking(false);
    newsAnchorSpeechEngine.pause();
    setIsPlaying(false);
    setIsPaused(true);
    setActiveViseme(0);
    setSpeechEnergy(0);
  }, [abortActiveStream]);

  // Register with existing singleAudioManager so playing YouTube/Feed audio pauses Pink Tikky
  useEffect(() => {
    return registerAppAudioPauseHandler(() => {
      dialogueRequestTokenRef.current += 1;
      abortActiveStream();
      newsAnchorSpeechEngine.pause();
      setIsPlaying(false);
      setIsPaused(true);
      setActiveViseme(0);
      setSpeechEnergy(0);
    });
  }, [abortActiveStream]);

  useEffect(() => {
    return () => {
      abortActiveStream();
      newsAnchorSpeechEngine.stop();
    };
  }, [abortActiveStream]);

  const startSpeakingArticle = useCallback(
    (article: NewsArticle, persona: NewsVoicePersonaId, localeOverride?: NewsLocale) => {
      const targetLocale = localeOverride ?? newsLocaleRef.current;
      const canonical = toCanonicalArticle(article);
      const strings = getNewsStrings(targetLocale);
      dialogueRequestTokenRef.current += 1;
      abortActiveStream();
      setIsThinking(false);
      if (voiceMutedRef.current) {
        voiceMutedRef.current = false;
        setVoiceMutedState(false);
      }
      silenceOtherAppAudio();
      newsAnchorSpeechEngine.unlockMobileAudio();
      setErrorMessage(null);

      // Synthesize 100% full-length lively storytelling script strictly in targetLocale (TH or EN)
      const chunks = buildPinkTikkyStoryChunks(canonical, targetLocale);
      setCurrentChunkIndex(0);
      setTotalChunks(chunks.length);
      setCurrentSpokenText(chunks[0] ?? getLocalizedNewsArticle(canonical, targetLocale).headline);

      const started = newsAnchorSpeechEngine.start(
        chunks,
        persona,
        targetLocale,
        {
          onChunkStart: (idx, total, chunkText) => {
            setCurrentChunkIndex(idx);
            setTotalChunks(total);
            setCurrentSpokenText(chunkText);
          },
          onVisemeChange: (viseme) => {
            setActiveViseme(viseme);
          },
          onSpeechEnergy: (energy) => {
            setSpeechEnergy(energy);
          },
          onComplete: () => {
            setIsPlaying(false);
            setIsPaused(false);
            setActiveViseme(0);
            setSpeechEnergy(0);
            setCurrentChunkIndex(chunks.length);
            setCurrentSpokenText(strings.storyFinishedCue);

            newsRepository.markArticleRead(canonical.id);
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent(NEWS_READ_UPDATED_EVENT, { detail: { articleId: canonical.id } })
              );
            }
          },
          onError: (msg) => {
            setIsPlaying(false);
            setIsPaused(false);
            setActiveViseme(0);
            setSpeechEnergy(0);
            setErrorMessage(msg);
          },
        },
        0,
        speechRateRef.current
      );

      if (started) {
        setIsPlaying(true);
        setIsPaused(false);
      }
    },
    [abortActiveStream, silenceOtherAppAudio]
  );

  // When user clicks [TH] / [EN] / any language in UI, immediately sync Pink Tikky's voice & SpeechRecognition locale!
  const prevAppLangRef = useRef<ContentLanguageCode>(appLang);
  useEffect(() => {
    if (prevAppLangRef.current !== appLang) {
      prevAppLangRef.current = appLang;
      const nextSpeechLocale = getContentLanguageOption(appLang).speechLocale;
      activeVoiceLocaleRef.current = nextSpeechLocale;
      setActiveVoiceLocale(nextSpeechLocale);
    }

    if (prevLocaleRef.current !== newsLocale) {
      prevLocaleRef.current = newsLocale;
      companionHistoryRef.current = [];
      const wasPlaying = isPlayingRef.current;
      const current = queueRef.current[queueIndexRef.current];
      newsAnchorSpeechEngine.stop();
      setIsThinking(false);
      setActiveViseme(0);
      setSpeechEnergy(0);
      setErrorMessage(null);
      setCurrentSpokenText('');
      if (wasPlaying && current && !voiceMutedRef.current) {
        startSpeakingArticle(toCanonicalArticle(current), voicePersonaRef.current, newsLocale);
      } else {
        setIsPlaying(false);
        setIsPaused(false);
      }
    }
  }, [appLang, newsLocale, startSpeakingArticle]);

  const playArticle = useCallback(
    (article: NewsArticle, playlist?: NewsArticle[]) => {
      const canonicalArticle = toCanonicalArticle(article);
      const effectiveQueue =
        playlist && playlist.length > 0
          ? toCanonicalList(playlist)
          : newsRepository.listArticles().filter((item) => item.isDailyEdition);

      const existingIdx = effectiveQueue.findIndex((item) => item.id === canonicalArticle.id);
      const nextQueue = existingIdx >= 0 ? effectiveQueue : [canonicalArticle, ...effectiveQueue];
      const nextIndex = existingIdx >= 0 ? existingIdx : 0;

      setQueue(nextQueue);
      setQueueIndex(nextIndex);
      startSpeakingArticle(canonicalArticle, voicePersonaRef.current);
    },
    [startSpeakingArticle]
  );

  const playDailyEdition = useCallback(
    (articles: NewsArticle[]) => {
      const canonicalAll = toCanonicalList(articles);
      const list = selectArticlesForVoiceIntent(canonicalAll);
      if (list.length === 0) return;
      setQueue(list);
      setQueueIndex(0);
      startSpeakingArticle(list[0], voicePersonaRef.current);
    },
    [startSpeakingArticle]
  );

  const togglePlayPause = useCallback(() => {
    const current = queueRef.current[queueIndexRef.current];
    if (!current) return;

    if (isPlayingRef.current) {
      newsAnchorSpeechEngine.pause();
      setIsPlaying(false);
      setIsPaused(true);
      setActiveViseme(0);
    } else if (isPaused) {
      if (voiceMutedRef.current) {
        voiceMutedRef.current = false;
        setVoiceMutedState(false);
      }
      silenceOtherAppAudio();
      newsAnchorSpeechEngine.unlockMobileAudio();
      newsAnchorSpeechEngine.resume();
      setIsPlaying(true);
      setIsPaused(false);
    } else {
      startSpeakingArticle(toCanonicalArticle(current), voicePersonaRef.current);
    }
  }, [isPaused, silenceOtherAppAudio, startSpeakingArticle]);

  const skipToNext = useCallback((): NewsArticle | null => {
    const nextIdx = queueIndexRef.current + 1;
    const nextArticle = queueRef.current[nextIdx];
    if (!nextArticle) {
      newsAnchorSpeechEngine.stop();
      setIsPlaying(false);
      setIsPaused(false);
      setActiveViseme(0);
      return null;
    }
    setQueueIndex(nextIdx);
    const canonical = toCanonicalArticle(nextArticle);
    startSpeakingArticle(canonical, voicePersonaRef.current);
    return canonical;
  }, [startSpeakingArticle]);

  const skipToPrevious = useCallback((): NewsArticle | null => {
    const prevIdx = queueIndexRef.current - 1;
    const prevArticle = queueRef.current[prevIdx];
    if (!prevArticle) return null;
    setQueueIndex(prevIdx);
    const canonical = toCanonicalArticle(prevArticle);
    startSpeakingArticle(canonical, voicePersonaRef.current);
    return canonical;
  }, [startSpeakingArticle]);

  const speakCompanionReply = useCallback(
    (text: string, localeOverride?: NewsLocale, speechLocaleOverride?: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      abortActiveStream();
      setCurrentSpokenText(cleaned);
      setLastCompanionReply(cleaned);
      if (voiceMutedRef.current) {
        return;
      }
      const targetLocale = localeOverride ?? newsLocaleRef.current;
      silenceOtherAppAudio();
      newsAnchorSpeechEngine.unlockMobileAudio();
      setErrorMessage(null);
      setIsPaused(false);
      setIsPlaying(true);
      setActiveViseme(2);
      newsAnchorSpeechEngine.speakShortUtterance(
        cleaned,
        voicePersonaRef.current,
        targetLocale,
        {
          onChunkStart: (chunkIdx, total, spokenText) => {
            setCurrentChunkIndex(chunkIdx);
            setTotalChunks(total);
            setCurrentSpokenText(spokenText);
          },
          onVisemeChange: (viseme) => setActiveViseme(viseme),
          onSpeechEnergy: (energy) => setSpeechEnergy(energy),
          onComplete: () => {
            setIsPlaying(false);
            setIsPaused(false);
            setActiveViseme(0);
            setSpeechEnergy(0);
          },
          onError: (msg) => {
            setIsPlaying(false);
            setIsPaused(false);
            setActiveViseme(0);
            setSpeechEnergy(0);
            setErrorMessage(msg);
          },
        },
        speechLocaleOverride,
        speechRateRef.current
      );
    },
    [abortActiveStream, silenceOtherAppAudio]
  );

  /**
   * International Bilingual Onboarding Greeting (EN -> TH):
   * Always speaks warm International English first (en-US female voice), immediately followed by warm Thai (th-TH female voice),
   * WITHOUT altering the user's selected app language!
   */
  const speakBilingualWelcome = useCallback(() => {
    const bubbleText = getPinkTikkyBilingualBubbleText();
    abortActiveStream();
    setCurrentSpokenText(bubbleText);
    setLastCompanionReply(bubbleText);
    if (voiceMutedRef.current) {
      return;
    }
    const segments = getPinkTikkyBilingualOnboardingSegments();
    silenceOtherAppAudio();
    newsAnchorSpeechEngine.unlockMobileAudio();
    setErrorMessage(null);
    setIsPaused(false);
    setIsPlaying(true);
    setActiveViseme(2);
    newsAnchorSpeechEngine.speakBilingualSequence(
      segments,
      voicePersonaRef.current,
      newsLocaleRef.current,
      {
        onChunkStart: (chunkIdx, total, spokenText) => {
          setCurrentChunkIndex(chunkIdx);
          setTotalChunks(total);
          setCurrentSpokenText(spokenText);
        },
        onVisemeChange: (viseme) => setActiveViseme(viseme),
        onSpeechEnergy: (energy) => setSpeechEnergy(energy),
        onComplete: () => {
          setIsPlaying(false);
          setIsPaused(false);
          setActiveViseme(0);
          setSpeechEnergy(0);
        },
        onError: () => {
          setIsPlaying(false);
          setIsPaused(false);
          setActiveViseme(0);
          setSpeechEnergy(0);
        },
      }
    );
  }, [abortActiveStream, silenceOtherAppAudio]);

  const executeHandsFreeCommand = useCallback(
    (
      rawTranscript: string,
      allArticles: NewsArticle[],
      hooks: HandsFreeExecutionHooks
    ): HandsFreeExecutionResult => {
      newsAnchorSpeechEngine.unlockMobileAudio();
      recordInteractionBehavior(rawTranscript);
      const canonicalAll = toCanonicalList(
        allArticles.length > 0 ? allArticles : newsRepository.listArticles()
      );
      const classified = classifyHandsFreeVoiceCommand(rawTranscript);
      const detectedLang = detectSpokenLanguage(rawTranscript);
      const isExplicitSwitch =
        classified.intent === 'SWITCH_LANGUAGE_TH' ||
        classified.intent === 'SWITCH_LANGUAGE_EN' ||
        classified.intent === 'SWITCH_LANGUAGE_ZH' ||
        classified.intent === 'SWITCH_LANGUAGE_JA' ||
        classified.intent === 'SWITCH_LANGUAGE_KO' ||
        classified.intent === 'SWITCH_LANGUAGE_ANY';

      // Auto-Language Detection from User Speech across all supported global languages
      let locale: NewsLocale = newsLocaleRef.current;
      let effectiveSpeechLocale: string =
        activeVoiceLocaleRef.current || (locale === 'en' ? 'en-US' : 'th-TH');
      let didAutoSwitch = false;

      if (!isExplicitSwitch && detectedLang) {
        effectiveSpeechLocale = VOICE_LANG_TO_SPEECH_LOCALE[detectedLang] || effectiveSpeechLocale;
        setActiveVoiceLocale(effectiveSpeechLocale);
        activeVoiceLocaleRef.current = effectiveSpeechLocale;

        const uiSupportedLangs: DetectedVoiceLang[] = ['th', 'en', 'zh', 'ja', 'ko'];
        if (uiSupportedLangs.includes(detectedLang) && detectedLang !== appLangRef.current) {
          const nextAppLang = detectedLang as 'th' | 'en' | 'zh' | 'ja' | 'ko';
          const nextNewsLocale = resolveNewsLocale(nextAppLang);
          appLangRef.current = nextAppLang;
          newsLocaleRef.current = nextNewsLocale;
          prevLocaleRef.current = nextNewsLocale;
          locale = nextNewsLocale;
          didAutoSwitch = true;
          companionHistoryRef.current = [];
          setAppLang(nextAppLang);
        } else {
          locale = detectedLang === 'th' ? 'th' : 'en';
        }
      }

      const isEn = locale === 'en';
      const strings = getNewsStrings(locale);
      const switchedLocaleTag = didAutoSwitch ? locale : undefined;
      const isOnNews = Boolean(hooks.isOnNewsPage);
      const currentList =
        queueRef.current.length > 0
          ? toCanonicalList(queueRef.current)
          : selectArticlesForVoiceIntent(canonicalAll);
      const currentArticle = currentList[queueIndexRef.current] ?? canonicalAll[0] ?? null;

      const runIntent = (): HandsFreeExecutionResult => {
      switch (classified.intent) {
        case 'SWITCH_LANGUAGE_TH': {
          dialogueRequestTokenRef.current += 1;
          setIsThinking(false);
          newsAnchorSpeechEngine.stop();
          companionHistoryRef.current = [];
          appLangRef.current = 'th';
          newsLocaleRef.current = 'th';
          prevLocaleRef.current = 'th';
          activeVoiceLocaleRef.current = 'th-TH';
          setActiveVoiceLocale('th-TH');
          setAppLang('th');

          const confirmThai =
            'ได้เลยค่า! พิ้งค์ทิกกี้เปลี่ยนเป็นภาษาไทยให้แล้วนะคะ คุยหรือปรับการตั้งค่าด้วยเสียงได้เลยค่ะ!';
          speakCompanionReply(confirmThai, 'th', 'th-TH');
          return {
            feedback: confirmThai,
            shouldWave: true,
            action: 'wave-laugh',
            switchedLocale: 'th',
          };
        }

        case 'SWITCH_LANGUAGE_EN': {
          dialogueRequestTokenRef.current += 1;
          setIsThinking(false);
          newsAnchorSpeechEngine.stop();
          companionHistoryRef.current = [];
          appLangRef.current = 'en';
          newsLocaleRef.current = 'en';
          prevLocaleRef.current = 'en';
          activeVoiceLocaleRef.current = 'en-US';
          setActiveVoiceLocale('en-US');
          setAppLang('en');

          const confirmEnglish =
            'Of course! Pink Tikky is now speaking English with you! Just talk to me naturally anytime!';
          speakCompanionReply(confirmEnglish, 'en', 'en-US');
          return {
            feedback: confirmEnglish,
            shouldWave: true,
            action: 'wave-laugh',
            switchedLocale: 'en',
          };
        }

        case 'SWITCH_LANGUAGE_ZH': {
          dialogueRequestTokenRef.current += 1;
          setIsThinking(false);
          newsAnchorSpeechEngine.stop();
          companionHistoryRef.current = [];
          const nextNewsLocale = resolveNewsLocale('zh');
          appLangRef.current = 'zh';
          newsLocaleRef.current = nextNewsLocale;
          prevLocaleRef.current = nextNewsLocale;
          activeVoiceLocaleRef.current = 'zh-CN';
          setActiveVoiceLocale('zh-CN');
          setAppLang('zh');

          const confirmZh =
            '好的！我是小粉虎 Pink Tikky，已经切换为中文语音啦，想聊什么或调整设置都可以直接告诉我哦！';
          speakCompanionReply(confirmZh, nextNewsLocale, 'zh-CN');
          return {
            feedback: confirmZh,
            shouldWave: true,
            action: 'wave-laugh',
            switchedLocale: nextNewsLocale,
          };
        }

        case 'SWITCH_LANGUAGE_JA': {
          dialogueRequestTokenRef.current += 1;
          setIsThinking(false);
          newsAnchorSpeechEngine.stop();
          companionHistoryRef.current = [];
          const nextNewsLocale = resolveNewsLocale('ja');
          appLangRef.current = 'ja';
          newsLocaleRef.current = nextNewsLocale;
          prevLocaleRef.current = nextNewsLocale;
          activeVoiceLocaleRef.current = 'ja-JP';
          setActiveVoiceLocale('ja-JP');
          setAppLang('ja');

          const confirmJa =
            'はい！ピンクティッキーです。日本語に切り替えましたよ！何でも話しかけてくださいね！';
          speakCompanionReply(confirmJa, nextNewsLocale, 'ja-JP');
          return {
            feedback: confirmJa,
            shouldWave: true,
            action: 'wave-laugh',
            switchedLocale: nextNewsLocale,
          };
        }

        case 'SWITCH_LANGUAGE_KO': {
          dialogueRequestTokenRef.current += 1;
          setIsThinking(false);
          newsAnchorSpeechEngine.stop();
          companionHistoryRef.current = [];
          const nextNewsLocale = resolveNewsLocale('ko');
          appLangRef.current = 'ko';
          newsLocaleRef.current = nextNewsLocale;
          prevLocaleRef.current = nextNewsLocale;
          activeVoiceLocaleRef.current = 'ko-KR';
          setActiveVoiceLocale('ko-KR');
          setAppLang('ko');

          const confirmKo =
            '네! 핑크 티키예요. 한국어로 전환해 드렸어요! 편하게 말씀해 주세요!';
          speakCompanionReply(confirmKo, nextNewsLocale, 'ko-KR');
          return {
            feedback: confirmKo,
            shouldWave: true,
            action: 'wave-laugh',
            switchedLocale: nextNewsLocale,
          };
        }

        case 'SWITCH_LANGUAGE_ANY': {
          const targetLoc = classified.targetSpeechLocale || 'en-US';
          dialogueRequestTokenRef.current += 1;
          setIsThinking(false);
          newsAnchorSpeechEngine.stop();
          companionHistoryRef.current = [];
          activeVoiceLocaleRef.current = targetLoc;
          setActiveVoiceLocale(targetLoc);

          const localeToUiCode: Record<string, ContentLanguageCode> = {
            'fr-FR': 'fr',
            'es-ES': 'es',
            'de-DE': 'de',
            'vi-VN': 'vi',
            'id-ID': 'id',
          };
          const matchedUiCode = localeToUiCode[targetLoc];
          if (matchedUiCode) {
            const nextNewsLocale = resolveNewsLocale(matchedUiCode);
            appLangRef.current = matchedUiCode;
            newsLocaleRef.current = nextNewsLocale;
            prevLocaleRef.current = nextNewsLocale;
            prevAppLangRef.current = matchedUiCode;
            setAppLang(matchedUiCode);
          }

          const quickConfirmByLocale: Record<string, string> = {
            'fr-FR': 'Bien sûr ! Je suis Pink Tikky, je parle français avec vous maintenant !',
            'es-ES': '¡Claro que sí! Soy Pink Tikky, ahora hablo español contigo.',
            'de-DE': 'Natürlich! Ich bin Pink Tikky und spreche jetzt Deutsch mit dir!',
            'vi-VN': 'Được ngay ạ! Mình là Pink Tikky, giờ mình nói tiếng Việt cùng bạn nhé!',
            'id-ID': 'Tentu saja! Aku Pink Tikky, sekarang aku berbicara bahasa Indonesia denganmu!',
            'ar-SA': 'بكل سرور! أنا بينك تيكي وسأتحدث معك باللغة العربية الآن!',
            'hi-IN': 'बिल्कुल! मैं पिंक टिक्की हूँ, अब मैं आपसे हिंदी में बात करूँगी!',
            'ru-RU': 'Конечно! Я Пинк Тикки, теперь я говорю с тобой по-русски!',
            'pt-BR': 'Claro! Eu sou a Pink Tikky e agora falo português com você!',
            'it-IT': 'Certamente! Sono Pink Tikky, ora parlo italiano con te!',
          };
          const reply =
            quickConfirmByLocale[targetLoc] ||
            'Got it! Pink Tikky is ready to speak with you in your language!';
          speakCompanionReply(reply, locale, targetLoc);
          return {
            feedback: reply,
            shouldWave: true,
            action: 'wave',
          };
        }

        case 'ASK_TIME': {
          const now = new Date();
          const speechLoc = effectiveSpeechLocale || (isEn ? 'en-US' : 'th-TH');
          const timeText = now.toLocaleTimeString(isEn ? 'en-US' : 'th-TH', {
            hour: '2-digit',
            minute: '2-digit',
          });
          const dateText = now.toLocaleDateString(isEn ? 'en-US' : 'th-TH', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          });
          const reply = isEn
            ? `It is ${timeText} right now, on ${dateText}!`
            : `ตอนนี้เวลา ${timeText} น. วัน${dateText} ค่ะ!`;
          speakCompanionReply(reply, locale, speechLoc);
          return {
            feedback: reply,
            shouldWave: true,
            action: 'wave-laugh',
            switchedLocale: switchedLocaleTag,
          };
        }

        case 'SET_SPEECH_RATE': {
          const speedAction = classified.speechSpeedAction ?? 'normal';
          const nextRate = speedAction === 'faster' ? 1.14 : speedAction === 'slower' ? 0.88 : 1.0;
          speechRateRef.current = nextRate;
          setSpeechRate(nextRate);
          const msg =
            speedAction === 'faster'
              ? isEn
                ? 'Speaking a little faster for you now!'
                : 'ปรับเสียงพูดให้เร็วขึ้นอีกนิดแล้วนะคะ!'
              : speedAction === 'slower'
                ? isEn
                  ? 'Slowing my voice down nice and gentle for you!'
                  : 'ปรับเสียงพูดให้ช้าลงฟังสบายแล้วนะคะ!'
                : isEn
                  ? 'Back to my normal speaking pace!'
                  : 'กลับมาพูดความเร็วปกติแล้วนะคะ!';
          speakCompanionReply(msg, locale, effectiveSpeechLocale);
          return { feedback: msg, shouldWave: true, action: 'wave-laugh', switchedLocale: switchedLocaleTag };
        }

        case 'SET_VOICE_PERSONA': {
          const nextP = classified.voicePersonaId ?? 'friendly-brief';
          voicePersonaRef.current = nextP;
          setVoicePersonaId(nextP);
          const msg =
            nextP === 'formal-anchor'
              ? isEn
                ? 'Switched to my bright news anchor tone!'
                : 'เปลี่ยนเป็นโทนผู้ประกาศสาวสดใสชัดเจนให้แล้วนะคะ!'
              : nextP === 'executive-summary'
                ? isEn
                  ? 'Switched to my lively concise tone!'
                  : 'เปลี่ยนเป็นโทนสดใสกระชับทันใจให้แล้วนะคะ!'
                : isEn
                  ? 'Switched to my cute friendly storytelling voice!'
                  : 'เปลี่ยนเป็นโทนเสือน้อยเล่าข่าวสดใสเป็นกันเองให้แล้วนะคะ!';
          speakCompanionReply(msg, locale, effectiveSpeechLocale);
          return { feedback: msg, shouldWave: true, action: 'wave-laugh', switchedLocale: switchedLocaleTag };
        }

        case 'RESET_POSITION': {
          hooks.onResetPosition?.();
          const msg = isEn
            ? 'Back in my cozy home spot and normal size!'
            : 'กลับมามุมเริ่มต้นและขนาดปกติเรียบร้อยแล้วนะคะ!';
          speakCompanionReply(msg, locale, effectiveSpeechLocale);
          return { feedback: msg, shouldWave: true, action: 'walk', switchedLocale: switchedLocaleTag };
        }

        case 'STANDBY_TIKKY': {
          dialogueRequestTokenRef.current += 1;
          abortActiveStream();
          setIsThinking(false);
          newsAnchorSpeechEngine.stop();
          setIsPlaying(false);
          setIsPaused(false);
          setActiveViseme(0);
          setSpeechEnergy(0);
          hooks.onStandbyTikky?.();
          const standbyMsg = isEn
            ? 'Okay, resting quietly! Call "Pink Tikky" anytime to wake me up.'
            : 'ได้เลยค่ะ น้องพักเงียบๆ ตรงนี้นะคะ เรียก "พิงค์ ทิกกี้" เมื่อไหร่ก็ตื่นทันทีเลยค่ะ';
          return { feedback: standbyMsg, shouldWave: false, action: 'idle', switchedLocale: switchedLocaleTag };
        }

        case 'HIDE_TIKKY': {
          const byeMsg = isEn
            ? 'Okay, Pink Tikky is hiding away now. Just say "Wake up Pink Tikky" anytime you need me again!'
            : 'ได้เลยค่า พิงค์ทิกกี้ซ่อนตัวให้แล้วนะคะ ถ้าอยากเรียกใช้งานใหม่ พูดว่า "พิงค์ ทิกกี้" หรือ "ตื่นได้แล้ว" ได้ทุกเมื่อเลยค่ะ!';
          hooks.onHideTikky?.();
          speakCompanionReply(byeMsg, locale);
          return { feedback: byeMsg, shouldWave: false, switchedLocale: switchedLocaleTag };
        }

        case 'SHOW_TIKKY': {
          if (voiceMutedRef.current) {
            voiceMutedRef.current = false;
            setVoiceMutedState(false);
          }
          hooks.onShowTikky?.();
          const showMsg = getPinkTikkyDailyGreeting(locale);
          speakCompanionReply(showMsg, locale, effectiveSpeechLocale);
          return {
            feedback: showMsg,
            shouldWave: true,
            action: 'wave',
            switchedLocale: switchedLocaleTag,
          };
        }

        case 'WALK_DIRECTION': {
          const dir = classified.walkDirection ?? 'away';
          hooks.onWalkDirection?.(dir);
          const dirLabelTh: Record<PinkTikkyWalkDirection, string> = {
            away: 'เดินหลบไปมุมที่ว่างให้แล้วนะคะ จะได้อ่านหน้าจอได้สบายๆ ค่ะ!',
            left: 'เดินไปด้านซ้ายให้แล้วนะคะ!',
            right: 'เดินไปด้านขวาให้แล้วนะคะ!',
            up: 'เดินขึ้นไปด้านบนให้แล้วนะคะ!',
            down: 'เดินลงมาด้านล่างให้แล้วนะคะ!',
          };
          const dirLabelEn: Record<PinkTikkyWalkDirection, string> = {
            away: 'Stepping out of the way so you have a clear view!',
            left: 'Walking over to the left side!',
            right: 'Walking over to the right side!',
            up: 'Walking up to the upper edge!',
            down: 'Walking down to the lower edge!',
          };
          const msg = isEn ? dirLabelEn[dir] : dirLabelTh[dir];
          speakCompanionReply(msg, locale);
          return {
            feedback: msg,
            shouldWave: false,
            action: 'walk',
            switchedLocale: switchedLocaleTag,
          };
        }

        case 'TOGGLE_FREE_ROAM': {
          const enabled = Boolean(classified.freeRoamEnabled);
          hooks.onToggleFreeRoam?.(enabled);
          const msg = enabled
            ? isEn
              ? 'Yay! Free-roam walking is ON. I will stroll gently along the screen edges without blocking anything!'
              : 'เย้! เปิดโหมดเดินเล่นอิสระแล้วค่ะ พิ้งค์ทิกกี้จะค่อยๆ เดินเลียบขอบจอแบบไม่บังเนื้อหานะคะ!'
            : isEn
              ? 'Got it! I will stay right here quietly.'
              : 'ได้เลยค่ะ พิ้งค์ทิกกี้จะยืนนิ่งๆ ตรงนี้นะคะ!';
          speakCompanionReply(msg, locale);
          return {
            feedback: msg,
            shouldWave: enabled,
            action: enabled ? 'walk' : undefined,
            switchedLocale: switchedLocaleTag,
          };
        }

        case 'RESIZE_TIKKY': {
          const action = classified.resizeAction ?? 'reset';
          hooks.onResizeTikky?.(action);
          const msg =
            action === 'bigger'
              ? isEn
                ? 'Making myself a little bigger for you!'
                : 'ขยายตัวให้ใหญ่ขึ้นอีกนิดแล้วนะคะ ใช้สองนิ้วจีบเข้าออกเพื่อปรับขนาดเองก็ได้เลยค่ะ!'
              : action === 'smaller'
                ? isEn
                  ? 'Shrinking smaller so I take even less space!'
                  : 'ย่อตัวให้เล็กลงแล้วนะคะ จะได้ไม่บังหน้าจอเลยค่ะ!'
                : isEn
                  ? 'Back to my normal cozy size!'
                  : 'กลับมาขนาดปกติแล้วนะคะ!';
          speakCompanionReply(msg, locale);
          return {
            feedback: msg,
            shouldWave: true,
            action: 'wave-laugh',
            switchedLocale: switchedLocaleTag,
          };
        }

        case 'TOGGLE_CONTINUOUS_ON': {
          hooks.onSetContinuousListening?.(true);
          const msg = isEn
            ? 'Continuous hands-free mode is ON! You can keep giving me voice commands right after I finish speaking — no tapping needed!'
            : 'เปิดโหมดฟังต่อเนื่องแฮนด์ฟรีแล้วค่ะ พอพิ้งค์ทิกกี้พูดจบจะรอฟังคำสั่งถัดไปให้อัตโนมัติเลย ไม่ต้องใช้มือจิ้มให้เมื่อยนะคะ!';
          speakCompanionReply(msg, locale);
          return { feedback: msg, shouldWave: true, action: 'wave-laugh' };
        }

        case 'TOGGLE_CONTINUOUS_OFF': {
          hooks.onSetContinuousListening?.(false);
          const msg = isEn
            ? 'Continuous hands-free mode is now off. Tap me anytime you want to talk!'
            : 'ปิดโหมดฟังต่อเนื่องแล้วค่ะ แตะที่พิ้งค์ทิกกี้เมื่อไหร่ก็คุยกันได้ทันทีเลยนะคะ';
          speakCompanionReply(msg, locale);
          return { feedback: msg, shouldWave: false };
        }

        case 'CLOSE_MODAL': {
          const closed = hooks.onCloseActiveOverlay?.() ?? false;
          const msg = closed
            ? isEn
              ? 'All closed for you! What would you like to explore next?'
              : 'ปิดหน้าต่างให้เรียบร้อยแล้วค่ะ อยากให้พิ้งค์ทิกกี้พาไปดูหน้าไหนต่อดีคะ?'
            : isEn
              ? 'There is no open window right now, so you are all clear!'
              : 'ตอนนี้ไม่มีหน้าต่างเปิดซ้อนอยู่แล้วค่ะ ใช้งานหน้าจอนี้ต่อได้สบายเลยนะคะ';
          speakCompanionReply(msg, locale);
          return { feedback: msg, shouldWave: true };
        }

        case 'MUTE_SOUND': {
          setVoiceMuted(true);
          try {
            claimAudioForFloatingYouTube();
          } catch {
            // Ignore audio claim errors
          }
          try {
            storyAudioEngine.stop();
          } catch {
            // Ignore music stop errors
          }
          const msg = isEn
            ? 'Sound is muted cleanly. Say "Unmute" or tap the speaker button whenever you want my voice back!'
            : 'ปิดเสียงให้เรียบร้อยแล้วค่ะ พิ้งค์ทิกกี้จะสื่อสารผ่านข้อความแทนนะคะ ถ้าอยากให้พูดอีกบอก "เปิดเสียง" ได้เลยค่ะ';
          return { feedback: msg, shouldWave: false };
        }

        case 'UNMUTE_SOUND': {
          setVoiceMuted(false);
          const msg = isEn
            ? 'Sound is back on! Pink Tikky is ready to talk with you again!'
            : 'เปิดเสียงกลับมาเรียบร้อยแล้วค่า เสือน้อยพิ้งค์ทิกกี้พร้อมคุยและนำทางให้คุณต่อแล้วนะคะ!';
          speakCompanionReply(msg, locale);
          return { feedback: msg, shouldWave: true, action: 'wave-laugh' };
        }

        case 'GUIDE_SCREEN': {
          hooks.onGuideCurrentScreen?.();
          const msg = isEn
            ? 'Let me walk right over and point out the key highlights on this page for you!'
            : 'เดี๋ยวพิ้งค์ทิกกี้เดินไปชี้จุดสำคัญบนหน้านี้ให้ดูทีละจุดเลยนะคะ!';
          return { feedback: msg, shouldWave: true, action: 'pointing' };
        }

        case 'NAV_HOME': {
          newsAnchorSpeechEngine.stop();
          hooks.onNavigateHome?.();
          const msg = isEn
            ? 'Taking you to the UniSociety Home page! Let me know which pillar or feature you want to explore.'
            : 'กำลังพาไปหน้าหลัก UniSociety แล้วนะคะ อยากให้พิ้งค์ทิกกี้พาไปดูส่วนไหนต่อ บอกได้เลยค่ะ!';
          speakCompanionReply(msg, locale);
          return { feedback: msg, shouldWave: true, action: 'run', navigated: true };
        }

        case 'NAV_ROUTE': {
          const targetRoute = classified.targetRoute ?? 'hub';
          newsAnchorSpeechEngine.stop();
          hooks.onNavigateRoute?.(targetRoute);
          const label = isEn
            ? ROUTE_SPEECH_LABELS[targetRoute].en
            : ROUTE_SPEECH_LABELS[targetRoute].th;
          const msg = isEn
            ? `Heading right over to ${label} for you! Just ask if you would like me to point out anything or scroll together.`
            : `กำลังพาไปที่${label}ให้แล้วนะคะ! อยากให้พิ้งค์ทิกกี้ช่วยเลื่อนดูหรือพาไปหน้าไหนต่อ บอกได้เลยค่ะ`;
          speakCompanionReply(msg, locale, effectiveSpeechLocale);
          return { feedback: msg, shouldWave: true, action: 'run', navigated: true };
        }

        case 'NAV_PILLAR': {
          const pillar = classified.targetPillar ?? 'modern-trade';
          newsAnchorSpeechEngine.stop();
          hooks.onOpenPillar?.(pillar);
          const pillarMsgMap: Record<EcosystemPillarId, { th: string; en: string }> = {
            popsocial: {
              th: 'พามาที่ PopSocial Hub โซเชียลและไลฟ์สไตล์ของ UniSociety แล้วนะคะ!',
              en: 'Taking you to PopSocial Hub on UniSociety!',
            },
            'modern-trade': {
              th: 'พามาที่หน้าตลาด Modern Trade Hub ศูนย์การค้าระดับโลกของ UniSociety แล้วนะคะ! อยากดูสินค้าหรือโซนไหนต่อ บอกพิ้งค์ทิกกี้ได้เลยค่ะ',
              en: 'Here we are at the Modern Trade Hub on UniSociety! Let me know what you would like to explore next!',
            },
            logistics: {
              th: 'พามาที่หน้า Logistic Hub ระบบขนส่งโปร่งใสของ UniSociety แล้วนะคะ พร้อมดูแลตลอดทางเลยค่ะ!',
              en: 'Taking you over to the UniSociety Logistic Hub!',
            },
            'pro-assets': {
              th: 'พามาที่หน้า Pro & Asset Services ศูนย์บริหารสินทรัพย์และบริการมืออาชีพของ UniSociety แล้วนะคะ!',
              en: 'Welcome to Pro & Asset Services on UniSociety!',
            },
          };
          const msg = isEn ? pillarMsgMap[pillar].en : pillarMsgMap[pillar].th;
          speakCompanionReply(msg, locale, effectiveSpeechLocale);
          return { feedback: msg, shouldWave: true, action: 'run', navigated: true };
        }

        case 'NAV_BACK': {
          newsAnchorSpeechEngine.stop();
          if (hooks.onNavigateBack) {
            hooks.onNavigateBack();
          } else if (hooks.activeScreen === 'popsocial' && hooks.activeRoute !== 'hub') {
            hooks.onNavigateRoute?.('hub');
          } else {
            hooks.onNavigateHome?.();
          }
          const msg = isEn
            ? 'Taking you back right away!'
            : 'พาย้อนกลับให้เรียบร้อยแล้วนะคะ อยากไปดูหน้าไหนต่อบอกน้องได้เลยค่ะ!';
          speakCompanionReply(msg, locale, effectiveSpeechLocale);
          return { feedback: msg, shouldWave: true, action: 'walk', navigated: true };
        }

        case 'NAV_LEGAL': {
          const targetTab = classified.targetLegalTab ?? 'privacy';
          newsAnchorSpeechEngine.stop();
          hooks.onNavigateLegal?.(targetTab);
          const msg =
            targetTab === 'terms'
              ? isEn
                ? 'Opening the UniSociety Legal & Trust Charter — Terms of Service for you! Tap my summary button anytime if you would like me to read it aloud.'
                : 'กำลังเปิดหน้ากฎบัตรทางกฎหมายและความเชื่อมั่น UniSociety หมวดข้อกำหนดการให้บริการให้นะคะ กดให้พิ้งค์ทิกกี้สรุปเสียงให้ฟังได้เลยค่ะ!'
              : isEn
                ? 'Opening the UniSociety Legal & Trust Charter — Privacy Policy for you! Every section includes a clear plain-language summary.'
                : 'กำลังเปิดหน้ากฎบัตรทางกฎหมายและความเชื่อมั่น UniSociety หมวดนโยบายความเป็นส่วนตัวให้นะคะ ทุกหมวดมีแถบสรุปภาษาเข้าใจง่ายและเสียงอ่านครบเลยค่ะ!';
          speakCompanionReply(msg, locale, effectiveSpeechLocale);
          return { feedback: msg, shouldWave: true, action: 'run', navigated: true };
        }

        case 'GREET_OR_PLAYFUL': {
          const playful = classified.playfulAction ?? 'wave';
          const playfulReplies: Partial<Record<PinkTikkyPlayfulAction, { th: string; en: string }>> = {
            walk: {
              th: 'เดินเล่นเพลินๆ โชว์เลยค่า!',
              en: 'Taking a cute happy stroll for you!',
            },
            jump: {
              th: 'ฮึบ! กระโดดดีใจดึ๋งๆ ให้ดูเลยค่า!',
              en: 'Boing! Jumping with pure joy for you!',
            },
            clap: {
              th: 'แปะๆ เก่งมากเลยค่ะ ปรบมือให้รัวๆ เลย!',
              en: 'Clap clap! Amazing job, cheering for you!',
            },
            wave: {
              th: 'สวัสดีค่า ยกแขนโบกมือทักทายคุณอยู่นะคะ!',
              en: 'Hello there! Waving hello to you!',
            },
            raise_hand: {
              th: 'ยกมือขึ้นพร้อมลุยแล้วค่า!',
              en: 'Hand up and ready to help!',
            },
            run: {
              th: 'เย้! น้องเสือวิ่งเล่นดุ๊กดิ๊กให้ดูเลยนะคะ!',
              en: 'Wheee! Watch me run playfully for you!',
            },
            laugh: {
              th: 'ฮิฮิ ฮ่าๆ อารมณ์ดีจังเลยค่า!',
              en: 'Hehe haha! That makes me so happy!',
            },
            pout: {
              th: 'ชิ! งอนแล้วนะ พองแก้มหันข้างให้เลย!',
              en: 'Hmph! I am pouting now!',
            },
            cross_arms: {
              th: 'กอดแขนแอ็คท่าเท่ๆ ไว้แล้วค่ะ!',
              en: 'Arms crossed in my cool confident pose!',
            },
            hands_on_hips: {
              th: 'เท้าสะเอวแอ็คท่าสุดมั่นให้ดูเลยค่า!',
              en: 'Hands on hips — striking a proud pose!',
            },
            blow_kiss: {
              th: 'จุ๊บๆ ส่งจูบพร้อมหัวใจสีชมพูให้เลยค่า!',
              en: 'Mwah! Blowing a sweet kiss with pink hearts to you!',
            },
            mini_heart: {
              th: 'ส่งมินิฮาร์ทให้กำลังใจเต็มร้อยเลยนะคะ!',
              en: 'Sending you a sparkly mini heart!',
            },
            dance: {
              th: 'เย้! เดี๋ยวพิงค์ทิกกี้เต้นเชียร์ให้ดูเลยนะคะ!',
              en: 'Yay! Watch Pink Tikky dance for you!',
            },
            spin: {
              th: 'ว้าว! หมุนตัว 360 องศาโชว์รอบตัวเลยนะคะ!',
              en: 'Wheee! Spinning 360 degrees around for you!',
            },
            'turn-back': {
              th: 'แท่นแท้น! หันหลังโชว์กระโปรงจีบ โบว์หลัง กับหางเสือสีชมพูให้ดูเลยค่า!',
              en: 'Ta-da! Look at my pleated skirt, back bow, and wagging tiger tail!',
            },
          };

          const matchedReply = playfulReplies[playful];
          const reply = matchedReply
            ? isEn
              ? matchedReply.en
              : matchedReply.th
            : getPinkTikkyDailyGreeting(locale);
          speakCompanionReply(reply, locale, effectiveSpeechLocale);
          return {
            feedback: reply,
            shouldWave: playful === 'wave' || playful === 'wave-laugh',
            action: playful,
            switchedLocale: switchedLocaleTag,
          };
        }

        case 'PAUSE_STOP':
          dialogueRequestTokenRef.current += 1;
          setIsThinking(false);
          newsAnchorSpeechEngine.pause();
          setIsPlaying(false);
          setIsPaused(true);
          setActiveViseme(0);
          return {
            feedback: strings.cmdPaused,
            shouldWave: false,
          };

        case 'TOGGLE_SIGN_ON':
          setSignLanguageEnabled(true);
          return {
            feedback: strings.cmdSignOn,
            shouldWave: true,
          };

        case 'TOGGLE_SIGN_OFF':
          setSignLanguageEnabled(false);
          return {
            feedback: strings.cmdSignOff,
            shouldWave: false,
          };

        case 'SCROLL_NEXT': {
          // On News page when asking for next story or scrolling news, advance story + auto-scroll
          if (
            isOnNews &&
            (/(ข่าว|เรื่อง|story|news|article|next)/i.test(rawTranscript) ||
              queueRef.current.length > 0)
          ) {
            const listToUse =
              queueRef.current.length > 0 ? toCanonicalList(queueRef.current) : currentList;
            const nextIdx = Math.min(listToUse.length - 1, queueIndexRef.current + 1);
            const nextArt = listToUse[nextIdx];
            if (nextArt && nextIdx !== queueIndexRef.current) {
              setQueue(listToUse);
              setQueueIndex(nextIdx);
              hooks.onScrollToArticle?.(nextArt.id);
              startSpeakingArticle(nextArt, voicePersonaRef.current, locale);
              const localizedNext = getLocalizedNewsArticle(nextArt, locale);
              return {
                feedback: strings.cmdScrolledNext(localizedNext.headline),
                shouldWave: true,
                action: 'walk',
              };
            }
          }
          // On all other pages (or explicit "เลื่อนลง" / "scroll down"): smoothly scroll the viewport!
          if (/(ข่าวถัดไป|ข่าวต่อไป|next story|next news)/i.test(rawTranscript) && !isOnNews) {
            hooks.onNavigateRoute?.('news');
            const listToUse = selectArticlesForVoiceIntent(canonicalAll);
            const nextArt = listToUse[1] ?? listToUse[0];
            if (nextArt) {
              setQueue(listToUse);
              setQueueIndex(listToUse.indexOf(nextArt));
              startSpeakingArticle(nextArt, voicePersonaRef.current, locale);
              const localizedNext = getLocalizedNewsArticle(nextArt, locale);
              return {
                feedback: strings.cmdScrolledNext(localizedNext.headline),
                shouldWave: true,
                action: 'run',
                navigated: true,
              };
            }
          }
          hooks.onScrollPage?.('down');
          const downMsg = isEn ? 'Scrolling down smoothly for you!' : 'เลื่อนหน้าจอลงให้แล้วนะคะ!';
          speakCompanionReply(downMsg, locale);
          return { feedback: downMsg, shouldWave: false, action: 'walk' };
        }

        case 'SCROLL_PREV': {
          if (isOnNews && /(ข่าว|เรื่อง|story|news|article|previous)/i.test(rawTranscript)) {
            const listToUse =
              queueRef.current.length > 0 ? toCanonicalList(queueRef.current) : currentList;
            const prevIdx = Math.max(0, queueIndexRef.current - 1);
            const prevArt = listToUse[prevIdx];
            if (prevArt) {
              setQueue(listToUse);
              setQueueIndex(prevIdx);
              hooks.onScrollToArticle?.(prevArt.id);
              startSpeakingArticle(prevArt, voicePersonaRef.current, locale);
              const localizedPrev = getLocalizedNewsArticle(prevArt, locale);
              return {
                feedback: strings.cmdScrolledPrev(localizedPrev.headline),
                shouldWave: true,
                action: 'walk',
              };
            }
          }
          hooks.onScrollPage?.('up');
          const upMsg = isEn ? 'Scrolling up smoothly for you!' : 'เลื่อนหน้าจอขึ้นให้แล้วนะคะ!';
          speakCompanionReply(upMsg, locale);
          return { feedback: upMsg, shouldWave: false, action: 'walk' };
        }

        case 'OPEN_FIELD_VIDEO': {
          if (!isOnNews) {
            hooks.onNavigateRoute?.('news');
          }
          if (!currentArticle) {
            return { feedback: strings.cmdNoVideoTarget, shouldWave: false };
          }
          const localizedCurr = getLocalizedNewsArticle(currentArticle, locale);
          hooks.onScrollToArticle?.(currentArticle.id);
          hooks.onOpenFieldVideo?.(localizedCurr);
          return {
            feedback: strings.cmdOpenedVideo(localizedCurr.headline),
            shouldWave: true,
          };
        }

        case 'OPEN_EVIDENCE_SHEET': {
          if (!isOnNews) {
            hooks.onNavigateRoute?.('news');
          }
          if (!currentArticle) {
            return { feedback: strings.cmdNoEvidenceTarget, shouldWave: false };
          }
          const localizedCurr = getLocalizedNewsArticle(currentArticle, locale);
          hooks.onOpenEvidenceSheet?.(localizedCurr, classified.questionForSheet);
          return {
            feedback: strings.cmdOpenedEvidence,
            shouldWave: true,
          };
        }

        case 'READ_CURRENT_STORY': {
          if (!isOnNews) {
            hooks.onNavigateRoute?.('news');
          }
          const target = currentArticle ?? canonicalAll[0] ?? null;
          if (!target) {
            return { feedback: strings.cmdNoCategoryMatch, shouldWave: false };
          }
          const listToUse =
            queueRef.current.length > 0 ? toCanonicalList(queueRef.current) : canonicalAll;
          const targetIdx = Math.max(0, listToUse.findIndex((a) => a.id === target.id));
          setQueue(listToUse);
          setQueueIndex(targetIdx);
          hooks.onScrollToArticle?.(target.id);
          startSpeakingArticle(target, voicePersonaRef.current, locale);
          const localizedTarget = getLocalizedNewsArticle(target, locale);
          return {
            feedback: strings.cmdSummonedStory(localizedTarget.headline),
            shouldWave: true,
          };
        }

        case 'SUMMON_STORY': {
          if (!isOnNews) {
            hooks.onNavigateRoute?.('news');
          }
          const searchableArticles = canonicalAll.map((art) => {
            const loc = getLocalizedNewsArticle(art, locale);
            return {
              ...art,
              headline: `${art.headline} ${loc.headline}`,
              deck: `${art.deck} ${loc.deck}`,
              summary: `${art.summary} ${loc.summary}`,
            };
          });
          const matchedSearch = selectArticlesForVoiceIntent(
            searchableArticles,
            classified.categoryFilter,
            classified.searchKeywords
          );
          const matched = matchedSearch.map((m) => toCanonicalArticle(m));
          if (matched.length === 0) {
            return { feedback: strings.cmdNoCategoryMatch, shouldWave: false };
          }
          setQueue(matched);
          setQueueIndex(0);
          hooks.onScrollToArticle?.(matched[0].id);
          startSpeakingArticle(matched[0], voicePersonaRef.current, locale);
          const localizedFirst = getLocalizedNewsArticle(matched[0], locale);
          return {
            feedback: strings.cmdSummonedStory(localizedFirst.headline),
            shouldWave: true,
          };
        }

        case 'CONVERSE_ASK':
        default: {
          // 1. Human-Like Dynamic Social & DOM Navigation (PopClips, UniSociety Pillars, any visible button/tab)
          const dynamicNav = tryHumanSocialNavigation(rawTranscript, {
            activeScreen: hooks.activeScreen,
            activeRoute: hooks.activeRoute,
            onNavigateHome: hooks.onNavigateHome,
            onNavigateRoute: hooks.onNavigateRoute,
            onOpenPillar: hooks.onOpenPillar,
            onNavigateLegal: hooks.onNavigateLegal,
          });
          if (dynamicNav.handled) {
            const navMsg =
              (isEn ? dynamicNav.replyEn : dynamicNav.replyTh) ||
              dynamicNav.replyTh ||
              dynamicNav.replyEn ||
              '';
            if (navMsg) {
              speakCompanionReply(navMsg, locale, effectiveSpeechLocale);
            }
            return {
              feedback: navMsg,
              shouldWave: true,
              action: dynamicNav.action ?? 'run',
              navigated: dynamicNav.navigated ?? true,
              switchedLocale: switchedLocaleTag,
            };
          }

          if (
            /(วันนี้มีข่าวอะไร|มีข่าวอะไรบ้าง|กี่ข่าว|what's today|what is today|today's headlines|today's top news)/i.test(
              rawTranscript
            )
          ) {
            const topStories = canonicalAll
              .slice(0, 4)
              .map((a, idx) => `${idx + 1}. ${getLocalizedNewsArticle(a, locale).headline}`);
            const overview = isEn
              ? `Today PopSocial News has ${canonicalAll.length} verified stories for you! The top highlights are: ${topStories.join('; ')}. Just tell me which story you would like me to read in full, or ask me any question about them!`
              : `วันนี้บน PopSocial News มีข่าวคัดสรรที่ตรวจสอบแล้วทั้งหมด ${canonicalAll.length} เรื่องค่ะ เรื่องเด่นๆ ได้แก่ ${topStories.join(' ต่อด้วย ')} อยากให้น้องเล่าข่าวเรื่องไหนแบบเต็มๆ หรืออยากถามเจาะลึกเรื่องไหนบอกพิ้งค์ทิกกี้ได้เลยนะคะ!`;
            speakCompanionReply(overview, locale, effectiveSpeechLocale);
            return { feedback: overview, shouldWave: true, action: 'wave-laugh' };
          }

          const target = currentArticle ?? canonicalAll[0] ?? null;
          const localizedTarget = target ? getLocalizedNewsArticle(target, locale) : null;
          const allHeadlines = canonicalAll
            .slice(0, 6)
            .map((a) => getLocalizedNewsArticle(a, locale).headline);
          const availableMenus = getVisibleMenuLabels(32);

          // Instant Barge-In: cancel any previous stream + previous speech before starting new stream
          abortActiveStream();
          const controller = new AbortController();
          streamAbortControllerRef.current = controller;

          const requestToken = dialogueRequestTokenRef.current + 1;
          dialogueRequestTokenRef.current = requestToken;
          newsAnchorSpeechEngine.stop();
          setIsPlaying(false);
          setIsPaused(false);
          setSpeechEnergy(0);
          setIsThinking(true);
          setErrorMessage(null);

          const streamNewsLocale: NewsLocale = effectiveSpeechLocale.toLowerCase().startsWith('th')
            ? 'th'
            : 'en';
          let speechStreamOpened = false;
          let activeStreamToken: number | undefined;
          let streamedSentenceCount = 0;

          const ensureSpeechStreamStarted = () => {
            if (speechStreamOpened || voiceMutedRef.current) return;
            speechStreamOpened = true;
            silenceOtherAppAudio();
            newsAnchorSpeechEngine.unlockMobileAudio();
            setIsThinking(false);
            setIsPaused(false);
            setIsPlaying(true);
            setActiveViseme(2);
            activeStreamToken = newsAnchorSpeechEngine.beginLiveStream(
              voicePersonaRef.current,
              streamNewsLocale,
              {
                onChunkStart: (chunkIdx, total, spokenText) => {
                  if (requestToken !== dialogueRequestTokenRef.current) return;
                  setCurrentChunkIndex(chunkIdx);
                  setTotalChunks(total);
                  setCurrentSpokenText(spokenText);
                },
                onVisemeChange: (viseme) => {
                  if (requestToken !== dialogueRequestTokenRef.current) return;
                  setActiveViseme(viseme);
                },
                onSpeechEnergy: (energy) => {
                  if (requestToken !== dialogueRequestTokenRef.current) return;
                  setSpeechEnergy(energy);
                },
                onComplete: () => {
                  if (requestToken !== dialogueRequestTokenRef.current) return;
                  setIsPlaying(false);
                  setIsPaused(false);
                  setActiveViseme(0);
                  setSpeechEnergy(0);
                },
                onError: (msg) => {
                  if (requestToken !== dialogueRequestTokenRef.current) return;
                  setIsPlaying(false);
                  setIsPaused(false);
                  setActiveViseme(0);
                  setSpeechEnergy(0);
                  setErrorMessage(msg);
                },
              },
              speechRateRef.current
            );
          };

          void streamPinkTikkyLive({
            question: rawTranscript,
            responseLang: effectiveSpeechLocale,
            activeScreen: hooks.activeScreen,
            activeRoute: hooks.activeRoute,
            availableMenus,
            userBehaviorSummary: buildZeroPiiBehaviorSummary(),
            history: companionHistoryRef.current,
            articleHeadline: isOnNews ? localizedTarget?.headline : undefined,
            allHeadlines: isOnNews ? allHeadlines : undefined,
            signal: controller.signal,
            onPartialText: (partialText) => {
              if (requestToken !== dialogueRequestTokenRef.current) return;
              if (partialText) {
                setLastCompanionReply(partialText);
              }
            },
            onSentence: (sentence) => {
              if (requestToken !== dialogueRequestTokenRef.current) return;
              streamedSentenceCount += 1;
              ensureSpeechStreamStarted();
              if (!voiceMutedRef.current) {
                newsAnchorSpeechEngine.pushStreamSentence(
                  sentence,
                  effectiveSpeechLocale,
                  activeStreamToken
                );
              }
            },
          }).then((res) => {
            if (streamAbortControllerRef.current === controller) {
              streamAbortControllerRef.current = null;
            }
            if (requestToken !== dialogueRequestTokenRef.current || res.aborted) {
              return;
            }

            setIsThinking(false);

            if (res.ok && res.fullText) {
              if (speechStreamOpened) {
                newsAnchorSpeechEngine.endLiveStream(activeStreamToken);
              } else if (streamedSentenceCount === 0 && !voiceMutedRef.current) {
                speakCompanionReply(res.fullText, streamNewsLocale, effectiveSpeechLocale);
              }

              setLastCompanionReply(res.fullText);
              setCurrentSpokenText(res.fullText);

              const nowIso = new Date().toISOString();
              companionHistoryRef.current = [
                ...companionHistoryRef.current.slice(-6),
                {
                  id: `u-${Date.now()}`,
                  role: 'reader',
                  content: rawTranscript,
                  createdAt: nowIso,
                  citedSourceIds: [],
                },
                {
                  id: `a-${Date.now() + 1}`,
                  role: 'ai-analyst',
                  content: res.fullText,
                  createdAt: nowIso,
                  citedSourceIds: [],
                },
              ];

              const lowerReply = res.fullText.toLowerCase();
              const emotion: PinkTikkyEmotion = /(ดีใจ|ยินดี|เยี่ยม|สนุก|เย้|yay|awesome|wonderful|happy)/i.test(
                lowerReply
              )
                ? 'excited'
                : 'warm';
              hooks.onDialogueUpdate?.(res.fullText, emotion);
            } else {
              if (speechStreamOpened) {
                newsAnchorSpeechEngine.endLiveStream();
              }
              const errMsg =
                res.error ||
                (isEn
                  ? 'Sorry, I could not hear that clearly. Please try again!'
                  : 'ขอโทษนะคะ พิ้งค์ทิกกี้เชื่อมต่อไม่ทัน ลองพูดหรือพิมพ์ใหม่อีกครั้งได้เลยค่ะ');
              setErrorMessage(errMsg);
              setLastCompanionReply(errMsg);
              hooks.onDialogueUpdate?.(errMsg, 'warm');
              speakCompanionReply(errMsg, locale, effectiveSpeechLocale);
            }
          });

          return {
            feedback: '',
            shouldWave: true,
            switchedLocale: switchedLocaleTag,
          };
        }
      }
      };

      const executionResult = runIntent();
      if (didAutoSwitch && !executionResult.switchedLocale) {
        return { ...executionResult, switchedLocale: locale };
      }
      return executionResult;
    },
    [
      abortActiveStream,
      setAppLang,
      setVoiceMuted,
      silenceOtherAppAudio,
      speakCompanionReply,
      startSpeakingArticle,
    ]
  );

  const closeNewsPlayer = useCallback(() => {
    dialogueRequestTokenRef.current += 1;
    abortActiveStream();
    setIsThinking(false);
    newsAnchorSpeechEngine.stop();
    setQueue([]);
    setQueueIndex(0);
    setIsPlaying(false);
    setIsPaused(false);
    setActiveViseme(0);
    setSpeechEnergy(0);
    setCurrentChunkIndex(0);
    setTotalChunks(0);
    setCurrentSpokenText('');
    setErrorMessage(null);
  }, [abortActiveStream]);

  const setVoicePersona = useCallback(
    (nextPersona: NewsVoicePersonaId) => {
      setVoicePersonaId(nextPersona);
      voicePersonaRef.current = nextPersona;
      setUserPreferences((prev) =>
        saveNewsUserPreferences({
          ...prev,
          preferredVoicePersona: nextPersona,
        })
      );
      const current = queueRef.current[queueIndexRef.current];
      if (current && isPlayingRef.current) {
        startSpeakingArticle(toCanonicalArticle(current), nextPersona);
      }
    },
    [startSpeakingArticle]
  );

  const setFocusAngle = useCallback((angle: NewsFocusAngle) => {
    setUserPreferences((prev) =>
      saveNewsUserPreferences({
        ...prev,
        preferredFocusAngle: angle,
        prefersConcise: angle === 'concise-executive',
      })
    );
  }, []);

  const recordUserQuestionPreference = useCallback(
    (question: string, category: NewsArticle['category']): NewsUserPreferences => {
      const updated = learnPreferencesFromQuestion(userPreferences, question, category);
      setUserPreferences(updated);
      return updated;
    },
    [userPreferences]
  );

  const value = useMemo<NewsAudioContextValue>(
    () => ({
      activeArticle,
      queue,
      queueIndex,
      voicePersonaId,
      newsLocale,
      activeVoiceLocale,
      speechRate,
      isPlaying,
      isPaused,
      isThinking,
      voiceMuted,
      activeViseme,
      speechEnergy,
      currentChunkIndex,
      totalChunks,
      currentSpokenText,
      lastCompanionReply,
      errorMessage,
      signLanguageEnabled,
      userPreferences,
      hasNextInQueue,
      setVoiceMuted,
      setSignLanguageEnabled,
      playArticle,
      playDailyEdition,
      executeHandsFreeCommand,
      togglePlayPause,
      pauseNews,
      skipToNext,
      skipToPrevious,
      closeNewsPlayer,
      setVoicePersona,
      setFocusAngle,
      recordUserQuestionPreference,
      speakCompanionReply,
      speakBilingualWelcome,
    }),
    [
      activeArticle,
      queue,
      queueIndex,
      voicePersonaId,
      newsLocale,
      activeVoiceLocale,
      speechRate,
      isPlaying,
      isPaused,
      isThinking,
      voiceMuted,
      activeViseme,
      speechEnergy,
      currentChunkIndex,
      totalChunks,
      currentSpokenText,
      lastCompanionReply,
      errorMessage,
      signLanguageEnabled,
      userPreferences,
      hasNextInQueue,
      setVoiceMuted,
      playArticle,
      playDailyEdition,
      executeHandsFreeCommand,
      togglePlayPause,
      pauseNews,
      skipToNext,
      skipToPrevious,
      closeNewsPlayer,
      setVoicePersona,
      setFocusAngle,
      recordUserQuestionPreference,
      speakCompanionReply,
      speakBilingualWelcome,
    ]
  );

  return <NewsAudioContext.Provider value={value}>{children}</NewsAudioContext.Provider>;
};

export function useNewsAudio(): NewsAudioContextValue {
  const ctx = useContext(NewsAudioContext);
  if (!ctx) {
    throw new Error('useNewsAudio must be used within NewsAudioProvider');
  }
  return ctx;
}
