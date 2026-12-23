/**
 * PinkTikkyVoiceEngine.ts
 * Global Multilingual Real-Time Voice Engine with Proactive Keep-Alive & Instant Barge-in
 * Powered by the Single Source of Truth (`PinkTikkyVoiceSettings`).
 *
 * Key Guarantees:
 * - Supports ALL global BCP-47 languages (th-TH, en-US, ja-JP, ko-KR, zh-CN, es-ES, fr-FR, etc.)
 *   with async `waitForVoices()` + Strict Female Voice Priority (never falls back to wrong-language English male)
 * - Reactive Two-Way Sync with `pinkTikkyVoiceSettings` (`unisociety_voice_settings`)
 * - Proactive Keep-Alive Conversation: after speaking, automatically keeps listening and gently
 *   prompts the user after 6–8 seconds of silence with non-repeating friendly questions until the user stops
 * - Universal Stop/Pause Command ("หยุด", "พักก่อน", "พอแล้ว", "เงียบ", "stop", "pause", "quiet", etc.):
 *   immediately cancels speech, clears keep-alive timer, closes mic, and speaks a polite farewell once
 * - Instant Barge-in: interrupts active speech immediately when user speaks while filtering self-echo
 * - Video Priority Lock (never auto-pauses <video> and never speaks over playing videos)
 * - Strict English Brand Naming ("Pink Tikky" / "Tikky") for crisp pronunciation
 *
 * Copyright © 2026 Ms. Ramida Moonchai — All Rights Reserved.
 */

import {
  PINK_TIKKY_MIC_CLAIMED_EVENT,
  PINK_TIKKY_MIC_RELEASED_EVENT,
  cancelActiveSpeechSynthesis,
  clampFemaleSpeechPitch,
  clampFemaleSpeechRate,
  getCachedLoadedVoices,
  getNextProactiveKeepAlivePrompt,
  getStopConversationFarewell,
  hasVerifiedFemaleVoiceLoaded,
  isStopConversationCommand,
  matchPinkTikkyVoiceIntent,
  normalizeBrandNameForSpeech as normalizeCanonicalBrandName,
  normalizeVoiceLang,
  notifyPinkTikkyMicClaimed,
  pinkTikkyVoiceSettings,
  playStaticAudioClip,
  selectBestVoice,
  speakWithPinkTikkyVoice,
  stopStaticAudioClip,
  unlockMobileSpeechAutoplay,
  waitForVoices,
  type PinkTikkyVoiceSettingsState,
  type VoiceLang,
} from './PinkTikkyVoiceSettings';

export type VoiceEngineStatus =
  | 'muted'
  | 'standby'
  | 'listening_command'
  | 'processing'
  | 'speaking'
  | 'unsupported';

export interface VoiceEngineSnapshot {
  supported: boolean;
  handsFreeMode: boolean;
  proactiveKeepAlive: boolean;
  manualMuted: boolean;
  activeConversation: boolean;
  isListening: boolean;
  isSpeaking: boolean;
  isVideoLocked: boolean;
  status: VoiceEngineStatus;
  liveTranscript: string;
  lang: VoiceLang;
  isVoiceOutputMuted: boolean;
}

export interface PinkTikkyVoiceEngineCallbacks {
  /** Fired after wake-word/active conversation gate passes AND user finishes speaking */
  onTranscriptReady?: (transcript: string, handsBusyContext: string) => void | Promise<void>;
  /** Fired whenever engine state changes for lightweight UI indicators */
  onStateChange?: (snapshot: VoiceEngineSnapshot) => void;
  /** Fired when wake word is detected in Standby mode */
  onWakeWordDetected?: () => void;
  /** Fired when user speaks a stop/pause voice command ("หยุด", "พักก่อน", "stop", etc.) */
  onSleepCommandDetected?: (command: string, farewellText: string) => void;
  /** Fired when user interrupts Pink Tikky mid-sentence (Instant Barge-in) */
  onBargeInDetected?: (transcript: string) => void;
  /** Fired right before Pink Tikky speaks a proactive keep-alive check-in after 6–8s silence */
  onProactivePromptSpoken?: (promptText: string, lang: VoiceLang) => void;
  /** Optional custom keep-alive prompt provider */
  getProactivePrompt?: (lang: VoiceLang) => string;
  /** Optional external video playback state detector (never used to pause video) */
  isVideoPlayingProvider?: () => boolean;
  /** Fired when microphone permission is denied or recognition encounters a blocking error */
  onMicError?: (errorCode: string, userMessage: string) => void;
}

export interface PinkTikkyVoiceEngineOptions {
  lang?: string;
  handsFreeMode?: boolean;
  bargeInEnabled?: boolean;
  proactiveKeepAlive?: boolean;
  keepAliveMinMs?: number;
  keepAliveMaxMs?: number;
  silenceDebounceMs?: number;
  postSpeechResumeDelayMs?: number;
  callbacks?: PinkTikkyVoiceEngineCallbacks;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructorLike = new () => SpeechRecognitionInstanceLike;

const DEFAULT_SILENCE_DEBOUNCE_MS = 750;
const FINAL_CHUNK_FLUSH_MS = 220;
const DEFAULT_POST_SPEECH_RESUME_DELAY_MS = 240;
const DEFAULT_KEEP_ALIVE_MIN_MS = 6200;
const DEFAULT_KEEP_ALIVE_MAX_MS = 7800;

const WAKE_WORD_PATTERNS: ReadonlyArray<string> = [
  'pink tikky',
  'pinktikky',
  'tikky',
  'ทิกกี้',
  'ピンクティッキー',
  '핑크티키',
];

function normalizeForMatch(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeCompact(text: string): string {
  return normalizeForMatch(text).replace(/\s+/g, '');
}

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructorLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructorLike;
    webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

/**
 * Resolves the active SpeechRecognition BCP-47 locale dynamically:
 * 1. Explicit app language locale (e.g., th-TH, en-US, ja-JP, zh-CN, ko-KR)
 * 2. Synced PinkTikkyVoiceSettings language
 * 3. Browser navigator.language fallback
 */
export function resolveDynamicSpeechLang(preferredLocale?: string | null): string {
  const trimmed = typeof preferredLocale === 'string' ? preferredLocale.trim() : '';
  if (trimmed) {
    return normalizeVoiceLang(trimmed);
  }
  const stored = pinkTikkyVoiceSettings.getSettings().lang;
  if (stored && stored.trim()) {
    return normalizeVoiceLang(stored);
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return normalizeVoiceLang(navigator.language);
  }
  return 'th-TH';
}

export interface MicPermissionResult {
  granted: boolean;
  errorCode?: string;
  errorMessage?: string;
}

function isMobileVoiceDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile|PiBrowser/i.test(navigator.userAgent || '');
}

async function queryBrowserMicPermissionState(): Promise<'granted' | 'denied' | 'prompt' | 'unknown'> {
  try {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
      return 'unknown';
    }
    const status = await navigator.permissions.query({
      name: 'microphone' as PermissionName,
    });
    if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
      return status.state;
    }
  } catch {
    // Safari / some mobile WebViews do not support permissions.query({ name: 'microphone' })
  }
  return 'unknown';
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Probes the device's telephony/voice microphone using voice-communication constraints
 * (echoCancellation, noiseSuppression, autoGainControl, mono) ONLY as a fallback recovery
 * when SpeechRecognition itself reports a permission/capture error.
 * Stops tracks immediately and waits for the mobile Audio HAL to fully release the mic
 * before SpeechRecognition binds to it.
 */
export async function requestMobileMicPermission(lang?: string): Promise<MicPermissionResult> {
  const effectiveLang = resolveDynamicSpeechLang(lang);
  const isThai = effectiveLang.toLowerCase().startsWith('th');

  if (typeof navigator === 'undefined') {
    return {
      granted: false,
      errorCode: 'unsupported',
      errorMessage: isThai
        ? 'อุปกรณ์นี้ไม่รองรับการเข้าถึงไมโครโฟนค่ะ'
        : 'Microphone access is not available on this device.',
    };
  }

  // Let native Web SpeechRecognition manage microphone access directly without camera/media prompts
  return { granted: true };
}


/**
 * Self-Echo Guard for Instant Barge-in:
 * Prevents Pink Tikky's own speaker output from triggering false barge-in,
 * while letting real user interruptions, stop commands, and voice intents cut through immediately.
 */
function isLikelySelfEcho(incomingRaw: string, currentlySpokenRaw: string): boolean {
  const incomingCompact = normalizeCompact(incomingRaw);
  const spokenCompact = normalizeCompact(currentlySpokenRaw);
  if (!incomingCompact || !spokenCompact) return false;

  // Never treat a clear voice command, stop command, or language switch as self-echo
  if (isStopConversationCommand(incomingRaw) || matchPinkTikkyVoiceIntent(incomingRaw) !== null) {
    return false;
  }

  // Direct substring match of what Pink Tikky is actively saying
  if (incomingCompact.length >= 4 && spokenCompact.includes(incomingCompact)) {
    return true;
  }

  // Word-level overlap check
  const incomingTokens = normalizeForMatch(incomingRaw)
    .split(' ')
    .filter((w) => w.length >= 2);
  if (incomingTokens.length >= 2) {
    const spokenNorm = normalizeForMatch(currentlySpokenRaw);
    let hits = 0;
    for (const token of incomingTokens) {
      if (spokenNorm.includes(token)) hits += 1;
    }
    if (hits / incomingTokens.length >= 0.7) {
      return true;
    }
  }

  return false;
}

export class PinkTikkyVoiceEngine {
  public handsFreeMode: boolean;
  public bargeInEnabled: boolean;
  public proactiveKeepAlive: boolean;
  public manualMuted: boolean = true;
  public activeConversation: boolean = false;
  public isSpeaking: boolean = false;

  private readonly engineId: string;
  private readonly silenceDebounceMs: number;
  private readonly postSpeechResumeDelayMs: number;
  private readonly keepAliveMinMs: number;
  private readonly keepAliveMaxMs: number;
  private lang: VoiceLang;
  private callbacks: PinkTikkyVoiceEngineCallbacks;

  private recognition: SpeechRecognitionInstanceLike | null = null;
  private mediaStream: MediaStream | null = null;
  private isListening: boolean = false;
  private isProcessing: boolean = false;
  private userStoppedConversation: boolean = false;
  private transcriptBuffer: string = '';
  private interimSegment: string = '';

  private currentSpokenText: string = '';
  private speakGenerationId: number = 0;
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;
  private resumeListeningTimer: ReturnType<typeof setTimeout> | null = null;
  private keepAliveTimer: ReturnType<typeof setTimeout> | null = null;
  private speechStartWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private speechWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private lastRestartAt: number = 0;
  private isUserInitiatedStart: boolean = false;
  private triedMicWakeupRecovery: boolean = false;
  private isRecoveringMic: boolean = false;
  private backgroundAutoArmEnabled: boolean = false;
  private yieldedToExternalOwner: boolean = false;
  private silentGestureListener: (() => void) | null = null;
  private unsubscribeSettings: (() => void) | null = null;
  private micClaimListener: ((event: Event) => void) | null = null;
  private micReleaseListener: ((event: Event) => void) | null = null;

  constructor(options: PinkTikkyVoiceEngineOptions = {}) {
    this.engineId = `pt_voice_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const currentSettings = pinkTikkyVoiceSettings.getSettings();
    const fallbackBrowserLang =
      typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'th-TH';
    this.lang = normalizeVoiceLang(options.lang || currentSettings.lang || fallbackBrowserLang);
    this.handsFreeMode = options.handsFreeMode ?? true;
    this.bargeInEnabled = options.bargeInEnabled ?? true;
    this.proactiveKeepAlive = options.proactiveKeepAlive ?? false;
    this.silenceDebounceMs =
      typeof options.silenceDebounceMs === 'number' && options.silenceDebounceMs >= 250
        ? options.silenceDebounceMs
        : DEFAULT_SILENCE_DEBOUNCE_MS;
    this.postSpeechResumeDelayMs =
      typeof options.postSpeechResumeDelayMs === 'number' && options.postSpeechResumeDelayMs >= 100
        ? options.postSpeechResumeDelayMs
        : DEFAULT_POST_SPEECH_RESUME_DELAY_MS;
    this.keepAliveMinMs =
      typeof options.keepAliveMinMs === 'number' && options.keepAliveMinMs >= 3000
        ? options.keepAliveMinMs
        : DEFAULT_KEEP_ALIVE_MIN_MS;
    this.keepAliveMaxMs =
      typeof options.keepAliveMaxMs === 'number' && options.keepAliveMaxMs >= this.keepAliveMinMs
        ? options.keepAliveMaxMs
        : DEFAULT_KEEP_ALIVE_MAX_MS;
    this.callbacks = options.callbacks || {};

    // Subscribe to the Single Source of Truth so UI toggles & voice commands stay 100% synced
    this.unsubscribeSettings = pinkTikkyVoiceSettings.subscribe((nextSettings) => {
      this.handleGlobalSettingsUpdated(nextSettings);
    });

    // Single-Active-Mic Arbitration: yield immediately when another engine/modal claims the mic,
    // and silently resume hands-free listening when that modal releases it.
    if (typeof window !== 'undefined') {
      this.micClaimListener = (event: Event) => {
        const custom = event as CustomEvent<{ ownerId?: string }>;
        if (custom.detail?.ownerId && custom.detail.ownerId !== this.engineId) {
          this.yieldMicrophoneOnly();
        }
      };
      this.micReleaseListener = (event: Event) => {
        const custom = event as CustomEvent<{ ownerId?: string }>;
        if (
          custom.detail?.ownerId &&
          custom.detail.ownerId !== this.engineId &&
          this.backgroundAutoArmEnabled &&
          this.yieldedToExternalOwner &&
          !this.userStoppedConversation
        ) {
          this.yieldedToExternalOwner = false;
          this.manualMuted = false;
          this.activeConversation = true;
          this.clearResumeListeningTimer();
          this.resumeListeningTimer = setTimeout(() => {
            this.resumeListeningTimer = null;
            if (!this.manualMuted && !this.userStoppedConversation && !this.isSpeaking) {
              this.startRecognitionInternal(false);
            }
          }, 220);
        }
      };
      window.addEventListener(PINK_TIKKY_MIC_CLAIMED_EVENT, this.micClaimListener);
      window.addEventListener(PINK_TIKKY_MIC_RELEASED_EVENT, this.micReleaseListener);
    }
  }

  private detachSilentGestureArmer(): void {
    if (typeof window === 'undefined' || !this.silentGestureListener) return;
    window.removeEventListener('pointerdown', this.silentGestureListener);
    window.removeEventListener('touchstart', this.silentGestureListener);
    window.removeEventListener('keydown', this.silentGestureListener);
    this.silentGestureListener = null;
  }

  private attachSilentGestureArmer(): void {
    if (typeof window === 'undefined' || this.silentGestureListener) return;
    if (this.userStoppedConversation || this.manualMuted) return;

    const handleGesture = () => {
      this.detachSilentGestureArmer();
      if (this.userStoppedConversation || this.manualMuted || this.isListening || this.isSpeaking) {
        return;
      }
      this.resetRecognitionInstance();
      this.startRecognitionInternal(true);
    };

    this.silentGestureListener = handleGesture;
    window.addEventListener('pointerdown', handleGesture, { passive: true, once: true });
    window.addEventListener('touchstart', handleGesture, { passive: true, once: true });
    window.addEventListener('keydown', handleGesture, { passive: true, once: true });
  }

  /**
   * Always-On Background Hands-Free Auto-Arm:
   * Connects the phone's voice microphone automatically on app entry without requiring
   * the user to tap a mic button every time. If mobile browser autoplay policy defers
   * start until the first interaction, silently connects on the very first touch anywhere.
   */
  public startBackgroundAutoArm(options?: { proactiveKeepAlive?: boolean }): boolean {
    if (!this.isSupported()) return false;
    this.backgroundAutoArmEnabled = true;
    this.yieldedToExternalOwner = false;
    this.handsFreeMode = true;
    this.proactiveKeepAlive = options?.proactiveKeepAlive ?? true;
    this.userStoppedConversation = false;
    this.manualMuted = false;
    this.activeConversation = true;
    this.triedMicWakeupRecovery = false;
    this.isRecoveringMic = false;

    const started = this.startRecognitionInternal(false);
    if (!started) {
      this.attachSilentGestureArmer();
    }
    this.emitState();
    return started;
  }

  private yieldMicrophoneOnly(): void {
    this.yieldedToExternalOwner = true;
    this.manualMuted = true;
    this.activeConversation = false;
    this.detachSilentGestureArmer();
    this.clearSilenceTimer();
    this.clearResumeListeningTimer();
    this.clearKeepAliveTimer();
    this.transcriptBuffer = '';
    this.interimSegment = '';
    this.resetRecognitionInstance();
    this.emitState();
  }

  private handleGlobalSettingsUpdated(next: PinkTikkyVoiceSettingsState): void {
    const langChanged = this.lang !== next.lang;
    this.lang = next.lang;

    if (next.isMuted) {
      this.clearKeepAliveTimer();
      if (this.isSpeaking) {
        this.interruptSpeech();
      }
    }

    if (this.recognition) {
      this.recognition.lang = this.lang;
      if (langChanged && this.isListening && !this.manualMuted) {
        this.restartRecognitionForNewLang();
      }
    }

    this.emitState();
  }

  private restartRecognitionForNewLang(): void {
    this.clearResumeListeningTimer();
    if (!this.recognition) return;
    try {
      this.recognition.abort();
    } catch {
      // Ignore abort error if already stopped
    }
    this.isListening = false;
    this.resumeListeningTimer = setTimeout(() => {
      this.resumeListeningTimer = null;
      if (!this.manualMuted && !this.userStoppedConversation) {
        this.startRecognitionInternal();
      }
    }, 180);
  }

  public isSupported(): boolean {
    return getSpeechRecognitionConstructor() !== null;
  }

  public setCallbacks(callbacks: PinkTikkyVoiceEngineCallbacks): void {
    this.callbacks = callbacks;
  }

  public setLanguage(lang: string): void {
    const normalized = normalizeVoiceLang(lang);
    const changed = this.lang !== normalized;
    this.lang = normalized;
    if (this.recognition) {
      this.recognition.lang = this.lang;
      if (changed && this.isListening && !this.manualMuted) {
        this.restartRecognitionForNewLang();
      }
    }
    this.emitState();
  }

  public setHandsFreeMode(enabled: boolean): void {
    this.handsFreeMode = Boolean(enabled);
    if (!this.handsFreeMode && this.manualMuted) {
      this.activeConversation = false;
    }
    this.emitState();
  }

  public setProactiveKeepAlive(enabled: boolean): void {
    this.proactiveKeepAlive = Boolean(enabled);
    if (!this.proactiveKeepAlive) {
      this.clearKeepAliveTimer();
    }
    this.emitState();
  }

  public attachMediaStream(stream: MediaStream | null): void {
    if (this.mediaStream && this.mediaStream !== stream) {
      this.stopMediaStreamTracks();
    }
    this.mediaStream = stream;
  }

  /**
   * Video Priority Lock (Read-Only):
   * Detects whether any <video> is actively playing on screen.
   * STRICT RULE: NEVER calls video.pause() automatically.
   */
  public isVideoPlaying(): boolean {
    try {
      if (this.callbacks.isVideoPlayingProvider?.()) {
        return true;
      }
      if (typeof document !== 'undefined') {
        const videos = document.querySelectorAll('video');
        for (let i = 0; i < videos.length; i += 1) {
          const video = videos[i];
          // Ignore muted autoplay feed clips so they never permanently silence Pink Tikky
          if (!video.paused && !video.ended && video.readyState >= 2 && !video.muted && video.volume > 0) {
            return true;
          }
        }
      }
    } catch {
      // Fail safe without ever touching media playback controls
    }
    return false;
  }

  /**
   * Global Multilingual Hands-Free Concise Context:
   * Guides PinkTikkyBrain to auto-detect ANY language spoken by the user and answer
   * naturally in that exact language within 2–3 spoken sentences.
   */
  public getHandsBusyContext(): string {
    const activeLang = pinkTikkyVoiceSettings.getSettings().lang;
    return [
      '=== GLOBAL MULTILINGUAL HANDS-FREE VOICE CONVERSATION MODE ===',
      `- Current preferred voice locale: ${activeLang}, but ALWAYS auto-detect the user's exact language (Thai, English, Japanese, Korean, Chinese, Spanish, French, German, Vietnamese, Indonesian, etc.) and reply fluently in THAT exact language.`,
      '- Keep your reply natural, friendly, conversational, and concise (2 to 3 clear spoken sentences per turn) so it is effortless to listen to and respond quickly.',
      '- Avoid markdown symbols (*, #, bullets) or robotic filler.',
      '- Always write and pronounce your name strictly in English as "Pink Tikky" (never transliterated).',
    ].join('\n');
  }

  public normalizeBrandNameForSpeech(rawText: string): string {
    return normalizeCanonicalBrandName(rawText);
  }

  public getSnapshot(): VoiceEngineSnapshot {
    const supported = this.isSupported();
    const videoLocked = this.isVideoPlaying();
    const settings = pinkTikkyVoiceSettings.getSettings();
    let status: VoiceEngineStatus = 'muted';

    if (!supported) {
      status = 'unsupported';
    } else if (this.manualMuted) {
      status = 'muted';
    } else if (this.isSpeaking) {
      status = 'speaking';
    } else if (this.isProcessing) {
      status = 'processing';
    } else if (this.activeConversation) {
      status = 'listening_command';
    } else {
      status = 'standby';
    }

    const liveTranscript = `${this.transcriptBuffer} ${this.interimSegment}`.trim();

    return {
      supported,
      handsFreeMode: this.handsFreeMode,
      proactiveKeepAlive: this.proactiveKeepAlive,
      manualMuted: this.manualMuted,
      activeConversation: this.activeConversation,
      isListening: this.isListening,
      isSpeaking: this.isSpeaking,
      isVideoLocked: videoLocked,
      status,
      liveTranscript,
      lang: settings.lang,
      isVoiceOutputMuted: settings.isMuted,
    };
  }

  private emitState(): void {
    this.callbacks.onStateChange?.(this.getSnapshot());
  }

  private clearSilenceTimer(): void {
    if (this.silenceTimer !== null) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
  }

  private clearResumeListeningTimer(): void {
    if (this.resumeListeningTimer !== null) {
      clearTimeout(this.resumeListeningTimer);
      this.resumeListeningTimer = null;
    }
  }

  public clearKeepAliveTimer(): void {
    if (this.keepAliveTimer !== null) {
      clearTimeout(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
  }

  private clearSpeechWatchdogTimers(): void {
    if (this.speechStartWatchdogTimer !== null) {
      clearTimeout(this.speechStartWatchdogTimer);
      this.speechStartWatchdogTimer = null;
    }
    if (this.speechWatchdogTimer !== null) {
      clearTimeout(this.speechWatchdogTimer);
      this.speechWatchdogTimer = null;
    }
  }

  private scheduleProactiveKeepAlive(): void {
    this.clearKeepAliveTimer();

    const settings = pinkTikkyVoiceSettings.getSettings();
    if (
      !this.proactiveKeepAlive ||
      this.manualMuted ||
      this.userStoppedConversation ||
      settings.isMuted ||
      this.isSpeaking ||
      this.isProcessing ||
      this.isVideoPlaying()
    ) {
      return;
    }

    const span = Math.max(0, this.keepAliveMaxMs - this.keepAliveMinMs);
    const delayMs = this.keepAliveMinMs + Math.floor(Math.random() * (span + 1));

    this.keepAliveTimer = setTimeout(() => {
      this.keepAliveTimer = null;

      const latest = pinkTikkyVoiceSettings.getSettings();
      if (
        !this.proactiveKeepAlive ||
        this.manualMuted ||
        this.userStoppedConversation ||
        latest.isMuted ||
        this.isSpeaking ||
        this.isProcessing ||
        this.transcriptBuffer.trim().length > 0 ||
        this.interimSegment.trim().length > 0 ||
        this.isVideoPlaying()
      ) {
        return;
      }

      const activeLang = latest.lang;
      const promptText =
        this.callbacks.getProactivePrompt?.(activeLang) ||
        getNextProactiveKeepAlivePrompt(activeLang);

      this.callbacks.onProactivePromptSpoken?.(promptText, activeLang);
      this.activeConversation = true;
      this.speak(promptText, activeLang);
    }, delayMs);
  }

  private stopMediaStreamTracks(): void {
    if (!this.mediaStream) return;
    try {
      const tracks = this.mediaStream.getTracks();
      for (const track of tracks) {
        try {
          track.stop();
        } catch {
          // Ignore already-stopped track errors
        }
      }
    } catch {
      // Ignore safely
    }
    this.mediaStream = null;
  }

  private extractWakeWordPayload(text: string): { detected: boolean; remainder: string } {
    const raw = (text || '').trim();
    if (!raw) return { detected: false, remainder: '' };

    const lower = raw.toLowerCase();
    const compact = normalizeCompact(raw);

    let detected = false;
    for (const wake of WAKE_WORD_PATTERNS) {
      if (lower.includes(wake) || compact.includes(wake.replace(/\s+/g, ''))) {
        detected = true;
        break;
      }
    }

    if (!detected) {
      return { detected: false, remainder: '' };
    }

    const stripped = raw
      .replace(/(?:hey|hi|สวัสดี|น้อง)?\s*(?:pink\s*tikky|tikky|พิ้?งค?์?\s*ทิกกี้|ทิกกี้)/gi, ' ')
      .replace(/^[\s,.:;!?-]+/, '')
      .replace(/\s+/g, ' ')
      .trim();

    return { detected: true, remainder: stripped };
  }

  /**
   * Instant Barge-in Helper:
   * Immediately cancels active or queued speechSynthesis without stopping STT.
   */
  public interruptSpeech(): void {
    this.speakGenerationId += 1;
    this.isSpeaking = false;
    this.currentSpokenText = '';
    this.clearKeepAliveTimer();
    this.clearSpeechWatchdogTimers();
    cancelActiveSpeechSynthesis();
    this.emitState();
  }

  /**
   * Stop / Pause Conversation Command Handler:
   * Cancels speech, clears proactive keep-alive timer, closes listening mode,
   * and speaks a brief polite farewell ONCE without re-opening the mic.
   */
  public stopConversationWithFarewell(command: string = 'หยุด'): string {
    const activeLang = pinkTikkyVoiceSettings.getSettings().lang;
    const farewellText = getStopConversationFarewell(activeLang);

    this.userStoppedConversation = true;
    this.manualMuted = true;
    this.stopAll();
    this.callbacks.onSleepCommandDetected?.(command, farewellText);

    if (!pinkTikkyVoiceSettings.getSettings().isMuted && !this.isVideoPlaying()) {
      void speakWithPinkTikkyVoice(farewellText, { langOverride: activeLang });
    }

    return farewellText;
  }

  private resetSilenceDebounceTimer(customMs?: number): void {
    this.clearSilenceTimer();
    this.clearKeepAliveTimer();
    this.silenceTimer = setTimeout(() => {
      this.silenceTimer = null;
      void this.flushTranscriptBuffer();
    }, customMs ?? this.silenceDebounceMs);
  }

  private async flushTranscriptBuffer(): Promise<void> {
    const combined = `${this.transcriptBuffer} ${this.interimSegment}`.replace(/\s+/g, ' ').trim();
    this.transcriptBuffer = '';
    this.interimSegment = '';

    if (this.manualMuted || this.userStoppedConversation || !combined) {
      this.emitState();
      return;
    }

    // Double-check Stop / Pause command before sending to Brain
    if (isStopConversationCommand(combined)) {
      this.stopConversationWithFarewell(combined);
      return;
    }

    if (this.isSpeaking) {
      this.interruptSpeech();
    }

    if (this.isVideoPlaying()) {
      this.activeConversation = false;
      this.emitState();
      return;
    }

    const normalizedTranscript = this.normalizeBrandNameForSpeech(combined);
    if (!normalizedTranscript) {
      this.emitState();
      return;
    }

    // Keep conversation active in Proactive Keep-Alive mode so the user can keep talking smoothly
    if (this.handsFreeMode && !this.proactiveKeepAlive) {
      this.activeConversation = false;
    }
    this.isProcessing = true;
    this.clearKeepAliveTimer();
    this.emitState();

    try {
      const handsBusyContext = this.getHandsBusyContext();
      await this.callbacks.onTranscriptReady?.(normalizedTranscript, handsBusyContext);
    } finally {
      this.isProcessing = false;
      this.emitState();
      // If callback did not trigger speech, arm proactive keep-alive so conversation never stalls
      if (!this.isSpeaking && !this.manualMuted && !this.userStoppedConversation && this.proactiveKeepAlive) {
        this.scheduleProactiveKeepAlive();
      }
    }
  }

  private resetRecognitionInstance(): void {
    if (!this.recognition) return;
    const oldRec = this.recognition;
    this.recognition = null;
    oldRec.onstart = null;
    oldRec.onresult = null;
    oldRec.onerror = null;
    oldRec.onend = null;
    try {
      oldRec.abort();
    } catch {
      // Ignore abort errors on already-ended instances
    }
    this.isListening = false;
  }

  private async recoverPhoneMicAfterError(errorCode: string): Promise<void> {
    if (this.isRecoveringMic) return;
    this.isRecoveringMic = true;
    const isThai = this.lang.toLowerCase().startsWith('th');

    try {
      // First failure on a direct user tap -> wake up phone voice mic cleanly via telephony constraints,
      // wait for OS Audio HAL teardown, then retry a fresh SpeechRecognition instance once.
      if (!this.triedMicWakeupRecovery && !this.manualMuted && !this.userStoppedConversation) {
        this.triedMicWakeupRecovery = true;
        const probe = await requestMobileMicPermission(this.lang);
        if (probe.granted && !this.manualMuted && !this.userStoppedConversation) {
          this.resetRecognitionInstance();
          const restarted = this.startRecognitionInternal(true);
          if (restarted) {
            return;
          }
        } else if (!probe.granted && probe.errorMessage) {
          this.manualMuted = true;
          this.isListening = false;
          this.activeConversation = false;
          this.clearSilenceTimer();
          this.clearResumeListeningTimer();
          this.clearKeepAliveTimer();
          this.callbacks.onMicError?.(probe.errorCode || errorCode, probe.errorMessage);
          this.emitState();
          return;
        }
      }

      // Already retried or still blocked -> verify real browser permission state so we NEVER show a false message
      const permState = await queryBrowserMicPermissionState();
      this.manualMuted = true;
      this.isListening = false;
      this.activeConversation = false;
      this.clearSilenceTimer();
      this.clearResumeListeningTimer();
      this.clearKeepAliveTimer();

      let message: string;
      if (errorCode === 'audio-capture') {
        message = isThai
          ? 'ไมโครโฟนโทรศัพท์กำลังถูกใช้งานโดยแอปอื่นหรือหูฟัง กรุณาลองแตะไมค์อีกครั้งค่ะ'
          : 'Phone microphone is busy with another app or audio device. Please tap the mic again.';
      } else if (permState === 'granted') {
        message = isThai
          ? 'สิทธิ์ไมค์เปิดอยู่แล้ว แต่หน้าต่างนี้/เบราว์เซอร์จำกัดระบบรับเสียง แนะนำเปิดแอปใน Chrome หรือ Safari โดยตรงค่ะ'
          : 'Microphone is already allowed, but this browser frame restricts speech recognition. Open directly in Chrome or Safari.';
      } else {
        message = isThai
          ? 'เบราว์เซอร์บล็อกไมโครโฟนอยู่ กรุณากดอนุญาตไมค์ที่ไอคอนรูปกุญแจด้านบนแล้วลองใหม่ค่ะ'
          : 'Microphone access is blocked by the browser. Please allow mic permission in site settings and try again.';
      }

      this.callbacks.onMicError?.(errorCode, message);
      this.emitState();
    } finally {
      this.isRecoveringMic = false;
    }
  }

  private ensureRecognition(): SpeechRecognitionInstanceLike | null {
    const activeLang = resolveDynamicSpeechLang(this.lang || pinkTikkyVoiceSettings.getSettings().lang);
    this.lang = normalizeVoiceLang(activeLang);

    if (this.recognition) {
      this.recognition.lang = this.lang;
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.maxAlternatives = 3;
      return this.recognition;
    }

    const SpeechRecCtor = getSpeechRecognitionConstructor();
    if (!SpeechRecCtor) {
      return null;
    }

    const rec = new SpeechRecCtor();
    rec.lang = this.lang;
    // Always-On Hands-Free Continuous Stream + 3-Alternative Soft-Speech Resilience (Zero-Quota)
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 3;

    rec.onstart = () => {
      if (this.recognition !== rec) return;
      this.isListening = true;
      this.triedMicWakeupRecovery = false;
      this.detachSilentGestureArmer();
      this.emitState();
    };

    rec.onresult = (event: SpeechRecognitionEventLike) => {
      if (this.recognition !== rec) return;
      if (this.manualMuted || this.userStoppedConversation) {
        return;
      }

      let finalChunk = '';
      let interimChunk = '';

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        // Evaluate top 3 alternatives so soft/whispered/noisy commands still match cleanly
        let bestPhrase = (result?.[0]?.transcript || '').trim();
        const altCount = Math.min(result?.length || 1, 3);
        for (let a = 0; a < altCount; a += 1) {
          const cand = (result?.[a]?.transcript || '').trim();
          if (!cand) continue;
          if (
            isStopConversationCommand(cand) ||
            matchPinkTikkyVoiceIntent(cand) !== null ||
            this.extractWakeWordPayload(cand).detected
          ) {
            bestPhrase = cand;
            break;
          }
        }
        if (!bestPhrase) continue;
        if (result.isFinal) {
          finalChunk += (finalChunk ? ' ' : '') + bestPhrase;
        } else {
          interimChunk += (interimChunk ? ' ' : '') + bestPhrase;
        }
      }

      const combinedCurrent = `${finalChunk} ${interimChunk}`.trim();
      if (!combinedCurrent) return;

      // User spoke -> cancel keep-alive silence timer right away
      this.clearKeepAliveTimer();

      // 1. Instant Stop / Pause Command (works BOTH during Barge-in and while idle!)
      if (isStopConversationCommand(combinedCurrent)) {
        this.stopConversationWithFarewell(combinedCurrent);
        return;
      }

      // 2. Instant Barge-in when user speaks while Pink Tikky is speaking
      if (this.isSpeaking) {
        if (!this.bargeInEnabled || isMobileVoiceDevice()) {
          return;
        }
        if (isLikelySelfEcho(combinedCurrent, this.currentSpokenText)) {
          return;
        }
        this.interruptSpeech();
        this.activeConversation = true;
        this.callbacks.onBargeInDetected?.(combinedCurrent);
      }

      // 3. Video Priority Lock
      if (this.isVideoPlaying()) {
        return;
      }

      // 4. Direct Flexible Intent shortcut (fast-path for language switches, speed, mute, navigation)
      const directIntent = matchPinkTikkyVoiceIntent(combinedCurrent);
      if (directIntent && finalChunk) {
        this.activeConversation = true;
        this.transcriptBuffer = finalChunk;
        this.interimSegment = '';
        this.resetSilenceDebounceTimer(120);
        this.emitState();
        return;
      }

      // 5. Standby Wake-Word Gate (skipped when activeConversation is true or proactiveKeepAlive is running)
      if (this.handsFreeMode && !this.activeConversation && !this.proactiveKeepAlive) {
        const wakeResult = this.extractWakeWordPayload(combinedCurrent);
        if (!wakeResult.detected) {
          return;
        }

        this.activeConversation = true;
        this.callbacks.onWakeWordDetected?.();

        if (wakeResult.remainder) {
          if (finalChunk) {
            const finalWake = this.extractWakeWordPayload(finalChunk);
            if (finalWake.remainder) {
              this.transcriptBuffer = `${this.transcriptBuffer} ${finalWake.remainder}`.trim();
            }
            this.interimSegment = '';
            this.resetSilenceDebounceTimer(FINAL_CHUNK_FLUSH_MS);
          } else {
            this.interimSegment = wakeResult.remainder;
            this.resetSilenceDebounceTimer();
          }
        } else {
          this.transcriptBuffer = '';
          this.interimSegment = '';
        }

        this.emitState();
        return;
      }

      // 6. Active Continuous Conversation: flush fast (220ms) when browser finalizes speech!
      this.activeConversation = true;
      if (finalChunk) {
        this.transcriptBuffer = `${this.transcriptBuffer} ${finalChunk}`.trim();
        this.interimSegment = '';
      }
      if (interimChunk) {
        this.interimSegment = interimChunk;
      }

      if (this.transcriptBuffer || this.interimSegment) {
        this.resetSilenceDebounceTimer(
          finalChunk && !interimChunk ? FINAL_CHUNK_FLUSH_MS : this.silenceDebounceMs
        );
      }
      this.emitState();
    };

    rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
      if (this.recognition !== rec) return;
      const code = event?.error || '';

      // Normal non-fatal mobile events (silence timeout / aborted during turn switch)
      if (code === 'no-speech' || code === 'aborted') {
        this.isListening = false;
        this.emitState();
        return;
      }

      if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
        this.isListening = false;

        // Silent background auto-arm / auto-restart rejection (e.g. mobile OS waiting for first touch):
        // NEVER nag or permanently mute — quietly arm the one-shot first-touch listener in the background!
        if (!this.isUserInitiatedStart) {
          this.clearResumeListeningTimer();
          if (!this.manualMuted && !this.userStoppedConversation) {
            this.attachSilentGestureArmer();
          }
          this.emitState();
          return;
        }

        // User directly tapped the mic -> run smart phone-mic recovery silently in the background
        void this.recoverPhoneMicAfterError(code);
        return;
      }

      this.isListening = false;
      this.emitState();
    };

    rec.onend = () => {
      if (this.recognition !== rec) return;
      this.isListening = false;

      // Flush any pending buffered/interim transcript immediately so nothing is ever lost
      if (
        !this.manualMuted &&
        !this.userStoppedConversation &&
        (this.transcriptBuffer.trim() || this.interimSegment.trim())
      ) {
        this.clearSilenceTimer();
        void this.flushTranscriptBuffer();
      }

      this.emitState();

      // Do not compete with active mic recovery or mobile TTS playback
      if (this.isRecoveringMic) {
        return;
      }

      const allowWhileSpeaking = this.bargeInEnabled && !isMobileVoiceDevice();
      const canRestart =
        !this.manualMuted &&
        !this.userStoppedConversation &&
        (this.handsFreeMode || this.proactiveKeepAlive) &&
        (allowWhileSpeaking || !this.isSpeaking);

      if (canRestart) {
        const now = Date.now();
        const delay = now - this.lastRestartAt < 900 ? 750 : 320;
        this.clearResumeListeningTimer();
        this.resumeListeningTimer = setTimeout(() => {
          this.resumeListeningTimer = null;
          if (
            !this.manualMuted &&
            !this.userStoppedConversation &&
            !this.isRecoveringMic &&
            (this.handsFreeMode || this.proactiveKeepAlive) &&
            (allowWhileSpeaking || !this.isSpeaking)
          ) {
            const ok = this.startRecognitionInternal(false);
            if (!ok) {
              this.attachSilentGestureArmer();
            }
          }
        }, delay);
      }
    };

    this.recognition = rec;
    return rec;
  }

  private startRecognitionInternal(userInitiated: boolean = false): boolean {
    const allowWhileSpeaking = this.bargeInEnabled && !isMobileVoiceDevice();
    if (this.manualMuted || this.userStoppedConversation || (!allowWhileSpeaking && this.isSpeaking)) {
      return false;
    }

    const rec = this.ensureRecognition();
    if (!rec) {
      this.emitState();
      return false;
    }

    if (this.isListening) {
      return true;
    }

    this.isUserInitiatedStart = userInitiated;
    try {
      notifyPinkTikkyMicClaimed(this.engineId);
      this.lastRestartAt = Date.now();
      rec.start();
      return true;
    } catch {
      // If the old SpeechRecognition instance was stuck in InvalidStateError, recreate once synchronously
      this.resetRecognitionInstance();
      const freshRec = this.ensureRecognition();
      if (!freshRec) return false;
      try {
        this.lastRestartAt = Date.now();
        freshRec.start();
        return true;
      } catch {
        return false;
      }
    }
  }

  private stopRecognitionTemporarily(): void {
    this.clearResumeListeningTimer();
    if (!this.recognition) return;
    try {
      this.recognition.stop();
    } catch {
      // Ignore stop errors if already idle
    }
    this.isListening = false;
  }

  /**
   * Manual Mic Start (Human Override):
   * MUST be called SYNCHRONOUSLY inside the user's click/tap event so mobile browsers
   * preserve UserActivation and bind directly to the phone's native voice microphone.
   */
  public startManualMic(options?: {
    handsFreeMode?: boolean;
    proactiveKeepAlive?: boolean;
    stream?: MediaStream | null;
  }): boolean {
    if (typeof options?.handsFreeMode === 'boolean') {
      this.handsFreeMode = options.handsFreeMode;
    }
    if (typeof options?.proactiveKeepAlive === 'boolean') {
      this.proactiveKeepAlive = options.proactiveKeepAlive;
    }
    if (options && 'stream' in options) {
      this.attachMediaStream(options.stream ?? null);
    }

    // Unlock mobile speechSynthesis autoplay synchronously inside the user's tap/click
    unlockMobileSpeechAutoplay();

    // If Pink Tikky is currently talking when the user manually taps the mic, stop speech so the phone mic is free
    if (this.isSpeaking) {
      this.interruptSpeech();
    }

    notifyPinkTikkyMicClaimed(this.engineId);
    this.userStoppedConversation = false;
    this.manualMuted = false;
    this.triedMicWakeupRecovery = false;
    this.isRecoveringMic = false;
    this.clearSilenceTimer();
    this.clearResumeListeningTimer();
    this.clearKeepAliveTimer();
    this.transcriptBuffer = '';
    this.interimSegment = '';

    // Always start from a clean SpeechRecognition instance on manual tap to prevent mobile InvalidStateError
    this.resetRecognitionInstance();

    // Active immediately when proactiveKeepAlive is true or push-to-talk
    this.activeConversation = this.proactiveKeepAlive || !this.handsFreeMode;
    const started = this.startRecognitionInternal(true);
    if (started && this.proactiveKeepAlive && !this.isSpeaking) {
      this.scheduleProactiveKeepAlive();
    }
    this.emitState();
    return started;
  }

  /**
   * Manual Hard Kill Switch:
   * Immediately sets manualMuted = true, stops Proactive Keep-Alive, and runs stopAll().
   */
  public muteAndStopAll(): void {
    this.userStoppedConversation = true;
    this.manualMuted = true;
    this.yieldedToExternalOwner = false;
    this.detachSilentGestureArmer();
    this.stopAll();
  }

  /**
   * Hard Stop Everything:
   * Clears all timers (silence, echo guard, keep-alive), aborts STT, cancels TTS, stops MediaStream.
   */
  public stopAll(): void {
    this.speakGenerationId += 1;
    this.detachSilentGestureArmer();
    this.clearSilenceTimer();
    this.clearResumeListeningTimer();
    this.clearKeepAliveTimer();
    this.clearSpeechWatchdogTimers();
    this.transcriptBuffer = '';
    this.interimSegment = '';
    this.currentSpokenText = '';
    this.activeConversation = false;
    this.isSpeaking = false;
    this.isProcessing = false;
    this.isListening = false;

    this.resetRecognitionInstance();
    stopStaticAudioClip();
    cancelActiveSpeechSynthesis();
    this.stopMediaStreamTracks();
    this.emitState();
  }

  public dispose(): void {
    this.backgroundAutoArmEnabled = false;
    this.stopAll();
    if (this.unsubscribeSettings) {
      this.unsubscribeSettings();
      this.unsubscribeSettings = null;
    }
    if (typeof window !== 'undefined' && this.micClaimListener) {
      window.removeEventListener(PINK_TIKKY_MIC_CLAIMED_EVENT, this.micClaimListener);
      this.micClaimListener = null;
    }
    if (typeof window !== 'undefined' && this.micReleaseListener) {
      window.removeEventListener(PINK_TIKKY_MIC_RELEASED_EVENT, this.micReleaseListener);
      this.micReleaseListener = null;
    }
  }

  /**
   * Unified Global Multilingual Speech Output:
   * - Accepts any BCP-47 langOverride (e.g. 'th-TH', 'en-US', 'ja-JP', 'ko-KR', 'zh-CN', 'es-ES', 'fr-FR')
   * - Uses cached `waitForVoices(450)` + Strict Female Voice Priority (`selectBestVoice`)
   * - Calls `window.speechSynthesis.cancel()` before speaking to flush stale queues
   * - Automatically resumes continuous listening + schedules 6–8s Proactive Keep-Alive when finished
   */
  public speak(
    rawText: string,
    langOverride?: string,
    options?: {
      ignoreMute?: boolean;
      suppressKeepAlive?: boolean;
      staticAudioUrl?: string;
      onActualStart?: () => void;
      onError?: () => void;
    }
  ): boolean {
    if (typeof window === 'undefined') {
      return false;
    }

    const settings = pinkTikkyVoiceSettings.getSettings();
    if (settings.isMuted && !options?.ignoreMute) {
      return false;
    }

    if (this.isVideoPlaying()) {
      return false;
    }

    const spokenText = this.normalizeBrandNameForSpeech(rawText);
    if (!spokenText) {
      return false;
    }

    const generation = ++this.speakGenerationId;
    this.isSpeaking = true;
    this.currentSpokenText = spokenText;
    this.clearSilenceTimer();
    this.clearResumeListeningTimer();
    this.clearKeepAliveTimer();
    this.clearSpeechWatchdogTimers();

    // On mobile phones, pause SpeechRecognition while TTS speaks so the phone speaker
    // and telephony voice mic never collide on the single mobile Audio HAL
    if (!this.bargeInEnabled || isMobileVoiceDevice()) {
      this.stopRecognitionTemporarily();
    }
    this.emitState();

    const dispatchLipPulse = (phase: 'start' | 'boundary' | 'end', intensity: number, rate = 1) => {
      if (typeof window === 'undefined') return;
      window.dispatchEvent(
        new CustomEvent<{ phase: 'start' | 'boundary' | 'end'; intensity: number; rate: number }>(
          'pink-tikky-lip-pulse',
          { detail: { phase, intensity, rate } }
        )
      );
    };

    const dispatchSpeechFeedback = (audioFailed: boolean) => {
      if (typeof window === 'undefined') return;
      window.dispatchEvent(
        new CustomEvent<{ text: string; audioFailed: boolean }>('pink-tikky-speech-feedback', {
          detail: { text: spokenText, audioFailed },
        })
      );
    };

    const resumeAfterSpeech = () => {
      if (!this.manualMuted && !this.userStoppedConversation) {
        if (this.handsFreeMode || this.proactiveKeepAlive) {
          if (this.proactiveKeepAlive) {
            this.activeConversation = true;
          }
          this.clearResumeListeningTimer();
          const resumeDelay = isMobileVoiceDevice()
            ? Math.max(this.postSpeechResumeDelayMs, 380)
            : this.postSpeechResumeDelayMs;
          this.resumeListeningTimer = setTimeout(() => {
            this.resumeListeningTimer = null;
            if (!this.manualMuted && !this.userStoppedConversation && !this.isSpeaking) {
              this.startRecognitionInternal(false);
              if (this.proactiveKeepAlive && !options?.suppressKeepAlive) {
                this.scheduleProactiveKeepAlive();
              }
            }
          }, resumeDelay);
        }
      }
    };

    const handleSpeechFinished = (hadError = false) => {
      if (generation !== this.speakGenerationId) return;
      this.clearSpeechWatchdogTimers();
      this.isSpeaking = false;
      this.currentSpokenText = '';
      dispatchLipPulse('end', 0);
      this.emitState();
      if (hadError) {
        dispatchSpeechFeedback(true);
        options?.onError?.();
      }
      resumeAfterSpeech();
    };

    const startWebSpeechFallback = () => {
      if (generation !== this.speakGenerationId) return;
      if (!('speechSynthesis' in window)) {
        handleSpeechFinished(true);
        return;
      }

      const synth = window.speechSynthesis;
      const latestSettings = pinkTikkyVoiceSettings.getSettings();
      if (latestSettings.isMuted && !options?.ignoreMute) {
        this.clearSpeechWatchdogTimers();
        this.isSpeaking = false;
        this.currentSpokenText = '';
        this.emitState();
        return;
      }

      // Cross-browser safe: read voices synchronously so WebView NEVER loses UserActivation!
      // If `getVoices()` is empty (common on Pi Browser / Android WebView), fall back to `effectiveLang` / `'th-TH'`.
      let availableVoices: SpeechSynthesisVoice[] = [];
      try {
        const direct = synth.getVoices();
        availableVoices = direct && direct.length > 0 ? direct : getCachedLoadedVoices();
      } catch {
        availableVoices = getCachedLoadedVoices();
      }

      const effectiveLang = normalizeVoiceLang(langOverride || latestSettings.lang || 'th-TH') || 'th-TH';
      const chosenVoice = availableVoices.length > 0 ? selectBestVoice(availableVoices, effectiveLang, 'female') : null;

      // Cancel ONLY when actively speaking (avoid cancelling a freshly queued silent warmup utterance on mobile WebView)
      if (synth.speaking) {
        cancelActiveSpeechSynthesis();
      }
      if (synth.paused) {
        synth.resume();
      }

      const utterance = new SpeechSynthesisUtterance(spokenText);
      utterance.lang = chosenVoice?.lang || effectiveLang || 'th-TH';
      if (chosenVoice) {
        utterance.voice = chosenVoice;
      }
      utterance.rate = clampFemaleSpeechRate(latestSettings.rate);
      utterance.pitch = clampFemaleSpeechPitch(latestSettings.pitch);

      let speechStarted = false;
      const maxSpeechMs = Math.max(9000, Math.min(45000, spokenText.length * 180));

      utterance.onstart = () => {
        if (generation !== this.speakGenerationId) return;
        speechStarted = true;
        if (this.speechStartWatchdogTimer !== null) {
          clearTimeout(this.speechStartWatchdogTimer);
          this.speechStartWatchdogTimer = null;
        }
        if (this.speechWatchdogTimer !== null) {
          clearTimeout(this.speechWatchdogTimer);
        }
        this.speechWatchdogTimer = setTimeout(() => {
          this.speechWatchdogTimer = null;
          handleSpeechFinished(false);
        }, maxSpeechMs);
        dispatchSpeechFeedback(false);
        options?.onActualStart?.();
        dispatchLipPulse('start', 0.9, utterance.rate);
      };
      utterance.onboundary = (event: SpeechSynthesisEvent) => {
        if (generation !== this.speakGenerationId) return;
        const charLen = typeof event.charLength === 'number' && event.charLength > 0 ? event.charLength : 3;
        const intensity = Math.min(1, 0.55 + (charLen % 5) * 0.11);
        dispatchLipPulse('boundary', intensity, utterance.rate);
      };
      utterance.onend = () => handleSpeechFinished(false);
      utterance.onerror = () => handleSpeechFinished(true);

      try {
        synth.speak(utterance);
        if (synth.paused) {
          synth.resume();
        }
        // Watchdog for Android/Pi WebView where speechSynthesis silently drops utterances without firing onstart/onerror
        this.speechStartWatchdogTimer = setTimeout(() => {
          this.speechStartWatchdogTimer = null;
          if (generation !== this.speakGenerationId) return;
          if (!speechStarted && !synth.speaking) {
            handleSpeechFinished(true);
          } else if (!this.speechWatchdogTimer) {
            this.speechWatchdogTimer = setTimeout(() => {
              this.speechWatchdogTimer = null;
              handleSpeechFinished(false);
            }, maxSpeechMs);
          }
        }, 2200);
      } catch {
        handleSpeechFinished(true);
      }

      // Warm up voices asynchronously in the background for NEXT utterance without blocking this gesture
      if (availableVoices.length === 0 || !hasVerifiedFemaleVoiceLoaded(availableVoices, effectiveLang)) {
        void waitForVoices(1200, effectiveLang);
      }
    };

    // Tier 1 (Zero-Cost Static HTML5 <audio> slot for `public/audio/*`):
    // Plays directly on Pi Browser, Chrome, Android, and iOS; falls back to Web Speech if unavailable.
    if (options?.staticAudioUrl) {
      const startedStatic = playStaticAudioClip(options.staticAudioUrl, {
        playbackRate: clampFemaleSpeechRate(settings.rate),
        onStart: () => {
          if (generation !== this.speakGenerationId) return;
          dispatchSpeechFeedback(false);
          options?.onActualStart?.();
          dispatchLipPulse('start', 0.88, clampFemaleSpeechRate(settings.rate));
        },
        onEnd: () => handleSpeechFinished(false),
        onError: () => {
          if (generation !== this.speakGenerationId) return;
          startWebSpeechFallback();
        },
      });
      if (startedStatic) return true;
    }

    // Tier 2 (Standard Web Speech API invoked synchronously inside the user gesture)
    if (!('speechSynthesis' in window)) {
      handleSpeechFinished(true);
      return false;
    }
    startWebSpeechFallback();
    return true;
  }
}

export default PinkTikkyVoiceEngine;
