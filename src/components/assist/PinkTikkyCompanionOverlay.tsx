import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, ExternalLink, Navigation, Volume2, X } from 'lucide-react';
import type { AppScreenId, EcosystemPillarId, PopSocialRouteId } from '../../types/popsocial';
import type { LegalTabId } from '../../config/legalCharterData';
import { useAppLanguage } from '../../context/AppLanguageContext';
import { PinkTikkyVoiceEngine } from '../../services/PinkTikkyVoiceEngine';
import { getSharedPinkTikkyBrain } from '../../services/PinkTikkyBrain';
import { classifyHandsFreeVoiceCommand } from '../../utils/newsVoiceCommands';
import {
  applyVoiceResizeIntent,
  matchVoiceResizeIntent,
} from '../../utils/pinkTikkyScaleStore';
import {
  applyPinkTikkySettingIntent,
  getLangPrefix,
  getNavigationConfirmationText,
  matchPinkTikkyVoiceIntent,
  pinkTikkyVoiceSettings,
  unlockMobileSpeechAutoplay,
} from '../../services/PinkTikkyVoiceSettings';
import {
  LEGAL_GATE_TRIGGERED_EVENT,
  OPEN_GPS_COPILOT_EVENT,
  STAGE1_CONSENT_WELCOME_SPEECH,
  STAGE1_LEGAL_GATEKEEPING_SPEECH,
  STAGE2_POST_CONSENT_SPEECH,
  activateNightShiftOverride,
  buildTimezoneAwareGreeting,
  clearJustAcceptedFlag,
  evaluateSleepCurfew,
  hasShownDailyGreetingThisSession,
  hasShownSleepCurfewThisSession,
  isGoToLegalVoiceCommand,
  isJustAcceptedPending,
  isLegalConsentAccepted,
  isNightShiftOverrideActive,
  markDailyGreetingShownThisSession,
  markSleepCurfewShownThisSession,
  parseVoiceNavigationCommand,
  type VoiceGpsCommandResult,
} from '../../services/PinkTikkyCompanionLifecycle';

export interface PinkTikkyCompanionOverlayProps {
  activeScreen: AppScreenId;
  entryGateOpen?: boolean;
  onNavigateHome?: () => void;
  onOpenLegal: (tab?: LegalTabId) => void;
  onOpenPillar: (pillar: EcosystemPillarId) => void;
  onNavigateRoute: (route: PopSocialRouteId) => void;
}

/**
 * Zero-Popup Voice-First Companion Lifecycle Controller for Pink Tikky:
 * - Renders ZERO modals, cards, or popups blocking the Home screen.
 * - Stage 1 (Not Accepted): Speaks consent welcome via PinkTikkyVoiceEngine, listens for
 *   "พาไปอ่าน" / "ได้เลย" / "โอเค", and speaks polite warning when user taps a gated Home menu.
 * - Stage 2 (Just Accepted): Immediately speaks warm official welcome on returning to Home
 *   and clears unisociety_just_accepted.
 * - Stage 3 (Returning User): Speaks timezone-aware daily greeting via Intl.DateTimeFormat
 *   without repeating legal consent, respecting 22:00-06:00 Sleep Curfew.
 */
/**
 * Optional Zero-Cost Static HTML5 <audio> clip slots (drop `.mp3`/`.m4a`/`.ogg` into `public/audio/`
 * and set the matching path here — plays 100% natively on Pi Browser, Chrome, Android, and iOS).
 */
const STATIC_AUDIO_CLIPS: Partial<Record<'stage1' | 'stage2' | 'legalGate', string>> = {
  // stage1: '/audio/pink-tikky-stage1.mp3',
  // stage2: '/audio/pink-tikky-stage2.mp3',
  // legalGate: '/audio/pink-tikky-legal-gate.mp3',
};

export const PinkTikkyCompanionOverlay: React.FC<PinkTikkyCompanionOverlayProps> = ({
  activeScreen,
  entryGateOpen = false,
  onNavigateHome,
  onOpenLegal,
  onOpenPillar,
  onNavigateRoute,
}) => {
  const { appLang, langMeta } = useAppLanguage();
  const [activeGpsRoute, setActiveGpsRoute] = useState<VoiceGpsCommandResult | null>(null);
  const [tapToListenPrompt, setTapToListenPrompt] = useState<{
    text: string;
    listenForConsentReply: boolean;
    staticAudioUrl?: string;
  } | null>(null);
  const silenceCheckTimerRef = useRef<number | null>(null);

  const voiceEngineRef = useRef<PinkTikkyVoiceEngine | null>(null);
  if (!voiceEngineRef.current) {
    voiceEngineRef.current = new PinkTikkyVoiceEngine({
      lang: pinkTikkyVoiceSettings.getSettings().lang,
      handsFreeMode: false,
      bargeInEnabled: true,
      proactiveKeepAlive: false,
    });
  }

  // Keep latest navigation callbacks in a ref so parent re-renders NEVER tear down or cancel active speech
  const handlersRef = useRef({
    onNavigateHome,
    onOpenLegal,
    onOpenPillar,
    onNavigateRoute,
  });
  handlersRef.current = {
    onNavigateHome,
    onOpenLegal,
    onOpenPillar,
    onNavigateRoute,
  };

  const hasSpokenStage1WelcomeRef = useRef<boolean>(false);
  const pendingSpeechRef = useRef<{ text: string; listenForConsentReply: boolean } | null>(null);
  const activeScreenRef = useRef<AppScreenId>(activeScreen);
  activeScreenRef.current = activeScreen;
  const entryGateOpenRef = useRef<boolean>(entryGateOpen);
  entryGateOpenRef.current = entryGateOpen;

  // Keep voice language synchronized with app language (any supported global locale)
  useEffect(() => {
    voiceEngineRef.current?.setLanguage(langMeta.speechLocale);
  }, [langMeta.speechLocale]);

  // Cleanly dispose singleton subscription ONLY when overlay unmounts
  useEffect(() => {
    return () => {
      if (silenceCheckTimerRef.current !== null) {
        window.clearTimeout(silenceCheckTimerRef.current);
        silenceCheckTimerRef.current = null;
      }
      voiceEngineRef.current?.dispose();
    };
  }, []);

  const speakWithGestureFallback = useCallback(
    (text: string, listenForConsentReply: boolean = false, staticAudioUrl?: string) => {
      const voice = voiceEngineRef.current;
      if (!voice) return;

      if (silenceCheckTimerRef.current !== null) {
        window.clearTimeout(silenceCheckTimerRef.current);
        silenceCheckTimerRef.current = null;
      }

      const consentAccepted = isLegalConsentAccepted();
      // Stage 1: listen directly for consent reply ("พาไปอ่าน", "ได้เลย", "โอเค")
      // Stage 2 & 3 (consented): keep listening continuously with proactive 6-8s keep-alive until user says "หยุด"
      const shouldListen = listenForConsentReply || consentAccepted;
      voice.setHandsFreeMode(shouldListen);
      voice.setProactiveKeepAlive(consentAccepted && !listenForConsentReply);
      voice.manualMuted = !shouldListen;
      voice.activeConversation = shouldListen;

      // Keep queued until browser speechSynthesis / HTML5 <audio> ACTUALLY starts
      let actuallyStarted = false;
      pendingSpeechRef.current = { text, listenForConsentReply };

      const spoke = voice.speak(text, pinkTikkyVoiceSettings.getSettings().lang || 'th-TH', {
        staticAudioUrl,
        onActualStart: () => {
          actuallyStarted = true;
          if (silenceCheckTimerRef.current !== null) {
            window.clearTimeout(silenceCheckTimerRef.current);
            silenceCheckTimerRef.current = null;
          }
          if (pendingSpeechRef.current?.text === text) {
            pendingSpeechRef.current = null;
          }
          setTapToListenPrompt(null);
        },
        onError: () => {
          if (!actuallyStarted) {
            pendingSpeechRef.current = { text, listenForConsentReply };
            setTapToListenPrompt({ text, listenForConsentReply, staticAudioUrl });
          }
        },
      });
      if (!spoke) {
        pendingSpeechRef.current = { text, listenForConsentReply };
        setTapToListenPrompt({ text, listenForConsentReply, staticAudioUrl });
        return;
      }

      // 700ms silence guard: if WebView (Pi Browser / iOS) suppressed autoplay or speechSynthesis stayed silent,
      // show a compact "แตะเพื่อฟัง" bar so users can unlock and hear Pink Tikky on tap.
      silenceCheckTimerRef.current = window.setTimeout(() => {
        silenceCheckTimerRef.current = null;
        if (actuallyStarted) {
          if (pendingSpeechRef.current?.text === text) {
            pendingSpeechRef.current = null;
          }
          setTapToListenPrompt(null);
          return;
        }
        const synthActive =
          typeof window !== 'undefined' &&
          'speechSynthesis' in window &&
          window.speechSynthesis.speaking;
        if (synthActive) {
          if (pendingSpeechRef.current?.text === text) {
            pendingSpeechRef.current = null;
          }
          setTapToListenPrompt(null);
        } else {
          pendingSpeechRef.current = { text, listenForConsentReply };
          setTapToListenPrompt({ text, listenForConsentReply, staticAudioUrl });
        }
      }, 700);
    },
    []
  );

  // Shared command/Q&A processor used by both voice transcript and Pi Browser Quick Assist bar
  const processTranscriptCommand = useCallback(
    async (transcript: string, handsBusyContext: string, showVisualReply = false) => {
      const voice = voiceEngineRef.current;
      if (!voice) return;
      const {
        onNavigateHome: navHome,
        onOpenLegal: openLegal,
        onOpenPillar: openPillar,
        onNavigateRoute: navRoute,
      } = handlersRef.current;

      const replyAndSpeak = (replyText: string, langCode?: string) => {
        voice.speak(replyText, langCode, { ignoreMute: showVisualReply, suppressKeepAlive: showVisualReply });
      };

      // Stage 1 voice reply: "พาไปอ่าน", "ได้เลย", "โอเค" -> navigate straight to Legal Charter
      if (!isLegalConsentAccepted() && isGoToLegalVoiceCommand(transcript)) {
        voice.muteAndStopAll();
        openLegal('privacy');
        return;
      }

      // Global Flexible Voice Intents (Stop/Pause, Any Language Switch, Speed, Mute)
      const intent = matchPinkTikkyVoiceIntent(transcript);
      if (intent) {
        if (intent.type === 'STOP_CONVERSATION') {
          voice.stopConversationWithFarewell(transcript);
          return;
        }

        if (intent.type !== 'NAVIGATE') {
          const applied = applyPinkTikkySettingIntent(intent);
          if (applied && applied.shouldSpeak) {
            replyAndSpeak(applied.confirmationText, applied.nextSettings.lang);
          }
          return;
        }
      }

      const currentLang = pinkTikkyVoiceSettings.getSettings().lang;
      const isTh = getLangPrefix(currentLang) === 'th';

      // Unified Voice Resize (Single Source of Truth 0.6x–2.8x + localStorage)
      const resizeIntent = matchVoiceResizeIntent(transcript);
      if (resizeIntent) {
        const { speechConfirmation } = applyVoiceResizeIntent(resizeIntent, isTh);
        replyAndSpeak(speechConfirmation, currentLang);
        return;
      }

      // Full App Navigation via classifyHandsFreeVoiceCommand (all PopSocial routes + pillars + legal + home)
      const classified = classifyHandsFreeVoiceCommand(transcript);
      if (classified.intent === 'NAV_ROUTE' && classified.targetRoute) {
        const labelMap: Record<PopSocialRouteId, string> = {
          hub: isTh ? 'กำลังพาไปหน้า PopSocial Hub ค่ะ' : 'Opening PopSocial Hub.',
          feed: isTh ? 'กำลังพาไปหน้าฟีด PopSocial ค่ะ' : 'Opening PopSocial Feed.',
          news: isTh ? 'กำลังพาไปหน้าข่าวคุณภาพค่ะ' : 'Opening Quality News.',
          studio: isTh ? 'กำลังพาไปหน้า Pop Studio ค่ะ' : 'Opening Pop Studio.',
          chat: isTh ? 'กำลังพาไปหน้าแชทและห้องประชุมค่ะ' : 'Opening Chat and Meetings.',
          profile: isTh ? 'กำลังพาไปหน้าโปรไฟล์ของคุณค่ะ' : 'Opening your Profile.',
        };
        if (isLegalConsentAccepted() || showVisualReply) {
          replyAndSpeak(labelMap[classified.targetRoute], currentLang);
        }
        navRoute(classified.targetRoute);
        return;
      }
      if (classified.intent === 'NAV_PILLAR' && classified.targetPillar) {
        if (isLegalConsentAccepted() || showVisualReply) {
          replyAndSpeak(getNavigationConfirmationText(classified.targetPillar, currentLang), currentLang);
        }
        openPillar(classified.targetPillar);
        return;
      }
      if (classified.intent === 'NAV_LEGAL') {
        replyAndSpeak(getNavigationConfirmationText('legal', currentLang), currentLang);
        openLegal(classified.targetLegalTab || 'privacy');
        return;
      }
      if (classified.intent === 'NAV_HOME' || classified.intent === 'NAV_BACK') {
        replyAndSpeak(getNavigationConfirmationText('home', currentLang), currentLang);
        navHome?.();
        return;
      }

      if (intent?.type === 'NAVIGATE') {
        const confirmSpeech = getNavigationConfirmationText(intent.target, currentLang);
        if (intent.target === 'legal') {
          replyAndSpeak(confirmSpeech, currentLang);
          openLegal('privacy');
          return;
        }
        if (intent.target === 'home') {
          replyAndSpeak(confirmSpeech, currentLang);
          navHome?.();
          return;
        }
        if (isLegalConsentAccepted() || showVisualReply) {
          replyAndSpeak(confirmSpeech, currentLang);
        }
        openPillar(intent.target);
        return;
      }

      // Voice GPS Co-Pilot command handler
      const navResult = parseVoiceNavigationCommand(transcript);
      if (navResult) {
        if (evaluateSleepCurfew().isCurfewWindow) {
          activateNightShiftOverride();
        }
        setActiveGpsRoute(navResult);
        replyAndSpeak(navResult.spokenConfirmation);
        return;
      }

      // Open Q&A / Global Multilingual Conversation via shared PinkTikkyBrain
      if (isLegalConsentAccepted() || showVisualReply) {
        const brain = getSharedPinkTikkyBrain();
        const result = await brain.ask(transcript, {
          extraSystemContext: handsBusyContext,
          allowExternalAi: true,
          allowExternalSearch: true,
          outOfScopeContext: 'overlay',
        });
        const currentPrefix = getLangPrefix(pinkTikkyVoiceSettings.getSettings().lang);
        const replyPrefix = getLangPrefix(result.detectedLang);
        if (replyPrefix !== currentPrefix) {
          pinkTikkyVoiceSettings.setLang(result.detectedLang, { cancelSpeech: false });
        }
        replyAndSpeak(result.reply, result.detectedLang);
      }
    },
    []
  );

  // Configure PinkTikkyVoiceEngine callbacks ONCE on mount (never cancels speech on parent re-renders!)
  useEffect(() => {
    const voice = voiceEngineRef.current;
    if (!voice) return;

    voice.setCallbacks({
      onWakeWordDetected: () => {
        if (evaluateSleepCurfew().isCurfewWindow) {
          activateNightShiftOverride();
        }
      },
      onTranscriptReady: async (transcript, handsBusyContext) => {
        await processTranscriptCommand(transcript, handsBusyContext, false);
      },
    });
  }, [processTranscriptCommand]);

  // Unlock browser speech synthesis SYNCHRONOUSLY on click/touchend/keydown (avoid touchstart/pointerdown burning pending speech while scrolling)
  useEffect(() => {
    const handleFirstGesture = () => {
      unlockMobileSpeechAutoplay();
      const pending = pendingSpeechRef.current;
      if (!pending || activeScreenRef.current !== 'home') return;
      // Do not consume pending greeting while the user is still typing inside EntryChoiceModal
      if (entryGateOpenRef.current) return;
      pendingSpeechRef.current = null;
      speakWithGestureFallback(pending.text, pending.listenForConsentReply);
    };

    window.addEventListener('click', handleFirstGesture, { passive: true, capture: true });
    window.addEventListener('touchend', handleFirstGesture, { passive: true, capture: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true, capture: true });
    return () => {
      window.removeEventListener('click', handleFirstGesture, true);
      window.removeEventListener('touchend', handleFirstGesture, true);
      window.removeEventListener('keydown', handleFirstGesture, true);
    };
  }, [speakWithGestureFallback]);

  // 3-Stage Continuous Voice Onboarding & Greeting Sequence on Home
  useEffect(() => {
    if (activeScreen !== 'home') {
      pendingSpeechRef.current = null;
      return;
    }

    // While EntryChoiceModal is open, wait cleanly so Pink Tikky never burns her greeting behind the login overlay
    if (entryGateOpen) {
      return;
    }

    const accepted = isLegalConsentAccepted();

    // STAGE 2: User JUST completed checkbox acceptance in Legal Charter and returned to Home
    if (accepted && isJustAcceptedPending()) {
      clearJustAcceptedFlag();
      markDailyGreetingShownThisSession();
      hasSpokenStage1WelcomeRef.current = true;
      pendingSpeechRef.current = null;
      // Short 180ms settle delay so Home mounts cleanly before Pink Tikky speaks seamlessly
      const timer = window.setTimeout(() => {
        speakWithGestureFallback(STAGE2_POST_CONSENT_SPEECH, false, STATIC_AUDIO_CLIPS.stage2);
      }, 180);
      return () => window.clearTimeout(timer);
    }

    // STAGE 1: User has NOT accepted legal consent yet
    if (!accepted) {
      if (!hasSpokenStage1WelcomeRef.current) {
        hasSpokenStage1WelcomeRef.current = true;
        const timer = window.setTimeout(() => {
          speakWithGestureFallback(STAGE1_CONSENT_WELCOME_SPEECH, true, STATIC_AUDIO_CLIPS.stage1);
        }, 220);
        return () => window.clearTimeout(timer);
      }
      return;
    }

    // STAGE 3: Returning user (already accepted previously) -> Timezone-aware voice greeting
    if (!hasShownDailyGreetingThisSession()) {
      markDailyGreetingShownThisSession();
      const curfew = evaluateSleepCurfew(new Date(), isNightShiftOverrideActive());

      if (curfew.mode === 'sleep_mode') {
        if (!hasShownSleepCurfewThisSession()) {
          markSleepCurfewShownThisSession();
          const timer = window.setTimeout(() => {
            speakWithGestureFallback(curfew.curfewMessage, false);
          }, 260);
          return () => window.clearTimeout(timer);
        }
        return;
      }

      const greeting = buildTimezoneAwareGreeting(appLang);
      const timer = window.setTimeout(() => {
        speakWithGestureFallback(greeting.greetingText, false);
      }, 260);
      return () => window.clearTimeout(timer);
    }
  }, [activeScreen, appLang, entryGateOpen, speakWithGestureFallback]);

  // Listen for Legal Gatekeeping Warning (when unconsented user taps one of the 4 Home pillars)
  // and external GPS Co-Pilot Deep Link requests
  useEffect(() => {
    const handleLegalGateWarning = () => {
      pendingSpeechRef.current = null;
      const voice = voiceEngineRef.current;
      if (!voice) return;
      // Speak immediately using the user's tap gesture and listen directly for "พาไปอ่าน" / "ได้เลย" / "โอเค"
      voice.setHandsFreeMode(true);
      voice.manualMuted = false;
      voice.activeConversation = true;
      voice.speak(
        STAGE1_LEGAL_GATEKEEPING_SPEECH,
        pinkTikkyVoiceSettings.getSettings().lang || 'th-TH',
        { staticAudioUrl: STATIC_AUDIO_CLIPS.legalGate }
      );
    };

    const handleExternalGpsEvent = (event: Event) => {
      const custom = event as CustomEvent<VoiceGpsCommandResult>;
      if (custom.detail && custom.detail.matched) {
        if (evaluateSleepCurfew().isCurfewWindow) {
          activateNightShiftOverride();
        }
        setActiveGpsRoute(custom.detail);
      }
    };

    window.addEventListener(LEGAL_GATE_TRIGGERED_EVENT, handleLegalGateWarning);
    window.addEventListener(OPEN_GPS_COPILOT_EVENT, handleExternalGpsEvent);
    return () => {
      window.removeEventListener(LEGAL_GATE_TRIGGERED_EVENT, handleLegalGateWarning);
      window.removeEventListener(OPEN_GPS_COPILOT_EVENT, handleExternalGpsEvent);
    };
  }, [appLang]);

  // Render ZERO popups on normal playback — show compact Tap-to-Listen bar ONLY when audio stays silent after 700ms
  if (!activeGpsRoute && !tapToListenPrompt) {
    return null;
  }

  return (
    <>
      {tapToListenPrompt && !entryGateOpen && (
        <div
          role="region"
          aria-label="แตะเพื่อฟังเสียงน้องพิงค์ ทิกกี้"
          className="fixed bottom-[94px] lg:bottom-6 right-3.5 sm:right-6 z-[9989] w-[min(340px,calc(100vw-28px))] rounded-2xl bg-[#FFFDF8] border-2 border-[#D4AF37] shadow-xl px-3.5 py-2.5 flex items-center justify-between gap-2.5"
        >
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-extrabold text-[#0E4D34] truncate">
              น้องพิงค์ ทิกกี้ พร้อมเล่าให้ฟังค่ะ
            </p>
            <p className="text-[10.5px] text-[#4C6B5D] line-clamp-1">
              {tapToListenPrompt.text}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              unlockMobileSpeechAutoplay();
              const prompt = tapToListenPrompt;
              setTapToListenPrompt(null);
              pendingSpeechRef.current = null;
              speakWithGestureFallback(
                prompt.text,
                prompt.listenForConsentReply,
                prompt.staticAudioUrl
              );
            }}
            className="min-h-[34px] px-3 rounded-xl bg-[#0E4D34] hover:bg-[#146445] text-[#F6D87E] border border-[#D4AF37] text-[11.5px] font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 shrink-0" />
            <span>แตะเพื่อฟัง</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTapToListenPrompt(null);
              pendingSpeechRef.current = null;
            }}
            aria-label="ปิดแถบเสียง"
            className="w-6 h-6 rounded-full hover:bg-[#FDF2F4] flex items-center justify-center text-[#4C6B5D] shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {activeGpsRoute && (
        <div
          role="dialog"
          aria-label="Pink Tikky Voice GPS Co-Pilot"
          className="fixed bottom-[94px] lg:bottom-6 left-3.5 sm:left-6 z-[9990] w-[min(360px,calc(100vw-28px))] rounded-2xl bg-[#FFFDF8] border-2 border-[#0E4D34] shadow-2xl overflow-hidden"
        >
          <div className="bg-[#0E4D34] px-3.5 py-2.5 text-white border-b-2 border-[#D4AF37] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Compass className="w-4 h-4 text-[#F6D87E] shrink-0" />
              <span className="text-xs font-extrabold text-[#F6D87E] truncate">
                Pink Tikky · GPS Co-Pilot
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveGpsRoute(null)}
              aria-label="ปิดการ์ดนำทาง GPS"
              className="w-6 h-6 rounded-full hover:bg-white/15 flex items-center justify-center text-white/85 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#047857]">
                  เส้นทางพร้อมนำทาง
                </p>
                <p className="text-sm font-extrabold text-[#0E4D34] break-words">
                  📍 {activeGpsRoute.destination}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  unlockMobileSpeechAutoplay();
                  voiceEngineRef.current?.speak(activeGpsRoute.spokenConfirmation);
                }}
                title="ฟังเสียงยืนยันเส้นทาง"
                className="w-7 h-7 rounded-full bg-white border border-[#10B981]/50 text-[#0E4D34] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <a
              href={activeGpsRoute.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 px-3 rounded-xl bg-[#0E4D34] hover:bg-[#146445] text-[#F6D87E] border border-[#D4AF37] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>เปิดนำทางใน Google Maps</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      )}
    </>
  );
};

export default PinkTikkyCompanionOverlay;
