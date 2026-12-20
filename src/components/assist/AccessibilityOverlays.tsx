import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Eye, Mic, RotateCcw, Search, Volume2, VolumeX, X } from 'lucide-react';
import { HUB_NAVIGATION_CARDS, QUICK_TOOLS } from '../../config/popsocialData';
import type { PopSocialRouteId } from '../../types/popsocial';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAppLanguage } from '../../context/AppLanguageContext';
import {
  GLOBAL_LANGUAGES,
  MAX_SPEECH_PITCH,
  MAX_SPEECH_RATE,
  MIN_SPEECH_PITCH,
  MIN_SPEECH_RATE,
  applyPinkTikkySettingIntent,
  cancelActiveSpeechSynthesis,
  getStopConversationFarewell,
  matchPinkTikkyVoiceIntent,
  notifyPinkTikkyMicClaimed,
  notifyPinkTikkyMicReleased,
  pinkTikkyVoiceSettings,
  speakWithPinkTikkyVoice,
  usePinkTikkyVoiceSettings,
} from '../../services/PinkTikkyVoiceSettings';
import {
  requestMobileMicPermission,
  resolveDynamicSpeechLang,
} from '../../services/PinkTikkyVoiceEngine';
import { getSharedPinkTikkyBrain } from '../../services/PinkTikkyBrain';
import { classifyHandsFreeVoiceCommand } from '../../utils/newsVoiceCommands';

interface AccessibilityOverlaysProps {
  onNavigate: (route: PopSocialRouteId) => void;
  searchOpen: boolean;
  onCloseSearch: () => void;
}

interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: ArrayLike<{ isFinal?: boolean; 0?: { transcript?: string } }>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event?: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

export const AccessibilityOverlays: React.FC<AccessibilityOverlaysProps> = ({
  onNavigate,
  searchOpen,
  onCloseSearch,
}) => {
  const {
    disabilityMode,
    setDisabilityMode,
    voiceModalOpen,
    setVoiceModalOpen,
    textScale,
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
  } = useAccessibility();
  const { langMeta, t } = useAppLanguage();
  const voiceSettings = usePinkTikkyVoiceSettings();

  const [listening, setListening] = useState(false);
  const [heardText, setHeardText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Front-camera visual seeing-the-user & lip-reading assist state (strictly audio: false so phone mic is never locked)
  const [visionCameraActive, setVisionCameraActive] = useState(false);
  const [visionAnalyzing, setVisionAnalyzing] = useState(false);
  const [visionNote, setVisionNote] = useState('');
  const visionVideoRef = useRef<HTMLVideoElement | null>(null);
  const visionStreamRef = useRef<MediaStream | null>(null);

  const modalRecRef = useRef<SpeechRecognitionLike | null>(null);
  const modalRestartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const voiceModalOpenRef = useRef(voiceModalOpen);
  voiceModalOpenRef.current = voiceModalOpen;

  const stopModalRecognition = useCallback((releaseMic: boolean = false) => {
    if (modalRestartTimerRef.current) {
      clearTimeout(modalRestartTimerRef.current);
      modalRestartTimerRef.current = null;
    }
    if (modalRecRef.current) {
      const rec = modalRecRef.current;
      modalRecRef.current = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // ignore stop errors
      }
    }
    setListening(false);
    if (releaseMic) {
      notifyPinkTikkyMicReleased('accessibility_voice_modal');
    }
  }, []);

  const stopVisionCamera = useCallback(() => {
    if (visionStreamRef.current) {
      visionStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      visionStreamRef.current = null;
    }
    if (visionVideoRef.current) {
      visionVideoRef.current.srcObject = null;
    }
    setVisionCameraActive(false);
  }, []);

  const startVisionCamera = useCallback(async (): Promise<boolean> => {
    if (visionStreamRef.current && visionVideoRef.current) {
      setVisionCameraActive(true);
      return true;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setVisionNote('อุปกรณ์นี้ไม่รองรับการเปิดกล้องหน้า');
      return false;
    }
    try {
      // Strictly audio: false so the front camera NEVER collides with the phone's voice microphone
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
        audio: false,
      });
      visionStreamRef.current = stream;
      setVisionCameraActive(true);
      window.setTimeout(() => {
        if (visionVideoRef.current && visionStreamRef.current === stream) {
          visionVideoRef.current.srcObject = stream;
          void visionVideoRef.current.play().catch(() => {});
        }
      }, 60);
      return true;
    } catch {
      setVisionNote('กรุณาอนุญาตกล้องหน้าเพื่อให้ Pink Tikky มองเห็นและช่วยอ่านริมฝีปากค่ะ');
      return false;
    }
  }, []);

  // Close modals on Escape key (desktop & Smart TV friendly)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setVoiceModalOpen(false);
        setSettingsModalOpen(false);
        onCloseSearch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setVoiceModalOpen, setSettingsModalOpen, onCloseSearch]);

  const executeVoiceCommand = useCallback(
    async (transcript: string) => {
      const cleaned = transcript.trim();
      if (!cleaned) return;
      const normalized = cleaned.toLowerCase();
      setHeardText(cleaned);

      // 1. Global Flexible Voice Settings & Stop Intent Matching
      const voiceIntent = matchPinkTikkyVoiceIntent(cleaned);
      if (voiceIntent && voiceIntent.type === 'STOP_CONVERSATION') {
        cancelActiveSpeechSynthesis();
        const farewell = getStopConversationFarewell(voiceSettings.lang);
        announce(farewell, false);
        if (!voiceSettings.isMuted) {
          void speakWithPinkTikkyVoice(farewell, { langOverride: voiceSettings.lang });
        }
        setVoiceModalOpen(false);
        return;
      }
      if (voiceIntent && voiceIntent.type !== 'NAVIGATE') {
        const applied = applyPinkTikkySettingIntent(voiceIntent);
        if (applied) {
          announce(applied.confirmationText, false);
          if (applied.shouldSpeak) {
            void speakWithPinkTikkyVoice(applied.confirmationText, {
              langOverride: applied.nextSettings.lang,
            });
          }
          return;
        }
      }

      // 2. Accessibility & Disability Assist Direct Voice Controls
      if (/(โหมดผู้พิการ|ผู้พิการ|disability\s*mode|accessibility)/i.test(normalized)) {
        const enable = !/(ปิด|off|disable)/i.test(normalized);
        setDisabilityMode(enable);
        setVoiceModalOpen(false);
        return;
      }
      if (/(คำบรรยาย|ซับไตเติล|caption|subtitle)/i.test(normalized)) {
        toggleLiveCaptions();
        setVoiceModalOpen(false);
        return;
      }
      if (/(ภาษามือ|อ่านปาก|อ่านริมฝีปาก|ดูฉัน|เปิดกล้อง|sign\s*language|lip\s*read|see\s*me)/i.test(normalized)) {
        if (!signLanguageEnabled) {
          toggleSignLanguage();
        }
        setVoiceModalOpen(false);
        window.setTimeout(() => {
          window.dispatchEvent(new CustomEvent('pink-tikky-vision-trigger', { detail: { mode: 'lip_read' } }));
        }, 180);
        return;
      }
      if (/(ตัวหนังสือใหญ่|ขยายตัวอักษร|ตัวใหญ่|larger\s*text|big\s*text)/i.test(normalized)) {
        setTextScale('xlarge');
        announce(t.scaleXLargeCaption, true);
        setVoiceModalOpen(false);
        return;
      }

      // 3. Full PopSocial Route Navigation (uses unified classifier + multilingual keywords)
      const classified = classifyHandsFreeVoiceCommand(cleaned);
      if (classified.intent === 'NAV_ROUTE' && classified.targetRoute) {
        const route = classified.targetRoute;
        const menuLoc = t.menuItems[route];
        const spokenLabel = menuLoc ? `${menuLoc.label} — ${menuLoc.subtitle}` : route;
        announce(spokenLabel, true);
        onNavigate(route);
        setVoiceModalOpen(false);
        return;
      }

      if (
        normalized.includes('ฟีด') ||
        normalized.includes('feed') ||
        normalized.includes('คลิป') ||
        normalized.includes('フィード') ||
        normalized.includes('피드') ||
        normalized.includes('动态')
      ) {
        announce(`${t.hubCards.feed.title} — ${t.hubCards.feed.subtitle}`, true);
        onNavigate('feed');
        setVoiceModalOpen(false);
        return;
      }
      if (
        normalized.includes('ข่าว') ||
        normalized.includes('news')
      ) {
        announce(`${t.menuItems.news.label} — ${t.menuItems.news.subtitle}`, true);
        onNavigate('news');
        setVoiceModalOpen(false);
        return;
      }
      if (
        normalized.includes('สตูดิโอ') ||
        normalized.includes('studio') ||
        normalized.includes('แต่งคลิป') ||
        normalized.includes('スタジオ') ||
        normalized.includes('스튜디오') ||
        normalized.includes('工作室')
      ) {
        announce(`${t.hubCards.studio.title} — ${t.hubCards.studio.subtitle}`, true);
        onNavigate('studio');
        setVoiceModalOpen(false);
        return;
      }
      if (
        normalized.includes('แชท') ||
        normalized.includes('ประชุม') ||
        normalized.includes('chat') ||
        normalized.includes('meet') ||
        normalized.includes('チャット') ||
        normalized.includes('채팅') ||
        normalized.includes('聊天')
      ) {
        announce(`${t.hubCards.chat.title} — ${t.hubCards.chat.subtitle}`, true);
        onNavigate('chat');
        setVoiceModalOpen(false);
        return;
      }
      if (
        normalized.includes('โปรไฟล์') ||
        normalized.includes('profile') ||
        normalized.includes('สถิติ') ||
        normalized.includes('プロフィール') ||
        normalized.includes('프로필') ||
        normalized.includes('主页')
      ) {
        announce(`${t.hubCards.profile.title} — ${t.hubCards.profile.subtitle}`, true);
        onNavigate('profile');
        setVoiceModalOpen(false);
        return;
      }
      if (
        normalized.includes('หน้าหลัก') ||
        normalized.includes('hub') ||
        normalized.includes('home') ||
        normalized.includes('ホーム') ||
        normalized.includes('홈') ||
        normalized.includes('首页')
      ) {
        announce(`${t.menuItems.hub.label} — ${t.menuItems.hub.subtitle}`, true);
        onNavigate('hub');
        setVoiceModalOpen(false);
        return;
      }

      // 4. Open Q&A / Conversation inside Disability Voice Menu via shared PinkTikkyBrain
      announce(`"${cleaned}"`, false);
      try {
        const brain = getSharedPinkTikkyBrain();
        const result = await brain.ask(cleaned);
        if (result.reply) {
          announce(result.reply, true);
        }
      } catch {
        announce(`"${cleaned}"`, true);
      }
    },
    [
      announce,
      onNavigate,
      setDisabilityMode,
      setTextScale,
      setVoiceModalOpen,
      signLanguageEnabled,
      t,
      toggleLiveCaptions,
      toggleSignLanguage,
      voiceSettings.isMuted,
      voiceSettings.lang,
    ]
  );

  const handleStartListening = useCallback(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!Recognition) {
      setHeardText(t.voiceNotSupported);
      return;
    }

    // Claim exclusive phone microphone ownership so Pink Tikky's background listener yields cleanly without colliding!
    notifyPinkTikkyMicClaimed('accessibility_voice_modal');
    stopModalRecognition(false);

    const activeLang = resolveDynamicSpeechLang(langMeta.speechLocale || voiceSettings.lang);

    const startRecognizer = (allowRecoveryRetry: boolean) => {
      try {
        const rec = new Recognition();
        modalRecRef.current = rec;
        rec.lang = activeLang;
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 3;
        setListening(true);
        setHeardText(`${t.voiceListeningHint} (${langMeta.nativeName})`);

        let finalTranscript = '';
        let latestInterim = '';

        rec.onresult = (event) => {
          if (modalRecRef.current !== rec) return;
          let interim = '';
          let finalized = '';
          const startIdx = typeof event.resultIndex === 'number' ? event.resultIndex : 0;
          for (let i = startIdx; i < event.results.length; i += 1) {
            const item = event.results[i];
            const text = (item?.[0]?.transcript || '').trim();
            if (!text) continue;
            if (item?.isFinal) {
              finalized += (finalized ? ' ' : '') + text;
            } else {
              interim += (interim ? ' ' : '') + text;
            }
          }
          if (finalized) {
            finalTranscript = `${finalTranscript} ${finalized}`.trim();
          }
          latestInterim = interim;
          const preview = `${finalTranscript} ${latestInterim}`.trim();
          if (preview) {
            setHeardText(preview);
          }
          if (finalTranscript) {
            const toRun = finalTranscript;
            finalTranscript = '';
            latestInterim = '';
            void executeVoiceCommand(toRun);
          }
        };
        rec.onerror = (event) => {
          if (modalRecRef.current !== rec) return;
          const code = event?.error;
          if (code === 'no-speech' || code === 'aborted') {
            return;
          }
          if (
            allowRecoveryRetry &&
            (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture')
          ) {
            void requestMobileMicPermission(activeLang).then((perm) => {
              if (perm.granted && voiceModalOpenRef.current) {
                startRecognizer(false);
              } else {
                setListening(false);
                setHeardText(perm.errorMessage || t.voicePermissionHint);
              }
            });
            return;
          }
          setListening(false);
        };
        rec.onend = () => {
          if (modalRecRef.current !== rec) return;
          const pending = `${finalTranscript} ${latestInterim}`.trim();
          if (pending) {
            finalTranscript = '';
            latestInterim = '';
            void executeVoiceCommand(pending);
          }
          // Keep listening seamlessly while the Disability Voice Modal remains open
          if (voiceModalOpenRef.current) {
            modalRestartTimerRef.current = setTimeout(() => {
              modalRestartTimerRef.current = null;
              if (voiceModalOpenRef.current) {
                startRecognizer(false);
              }
            }, 320);
          } else {
            setListening(false);
          }
        };
        rec.start();
      } catch {
        setListening(false);
      }
    };

    // Short 120ms settle lets Pink Tikky's background recognizer finish aborting cleanly on mobile Audio HAL
    modalRestartTimerRef.current = setTimeout(() => {
      modalRestartTimerRef.current = null;
      if (voiceModalOpenRef.current) {
        startRecognizer(true);
      }
    }, 120);
  }, [executeVoiceCommand, langMeta.nativeName, langMeta.speechLocale, stopModalRecognition, t.voiceListeningHint, t.voiceNotSupported, t.voicePermissionHint, voiceSettings.lang]);

  // Automatically start listening when the Accessibility / Disability Voice Modal opens,
  // and cleanly release the phone mic back to Pink Tikky when it closes!
  useEffect(() => {
    if (voiceModalOpen) {
      handleStartListening();
      return () => {
        stopModalRecognition(true);
      };
    }
    stopModalRecognition(false);
    return undefined;
  }, [voiceModalOpen, handleStartListening, stopModalRecognition]);

  // Capture 3 rapid front-camera frames (~1.1s) for visual lip-reading / hand-sign / seeing-the-user assist
  const handleRunVisualLipRead = useCallback(
    async (mode: 'lip_read' | 'see_user' | 'sign_language' = 'lip_read') => {
      if (visionAnalyzing) return;
      const ready = await startVisionCamera();
      if (!ready) return;

      setVisionAnalyzing(true);
      setVisionNote(
        mode === 'lip_read'
          ? 'กำลังดูริมฝีปากและท่าทางของคุณ...'
          : 'Pink Tikky กำลังมองเห็นคุณผ่านกล้องหน้า...'
      );

      try {
        // Wait briefly for camera exposure to settle
        await new Promise((r) => setTimeout(r, 320));
        const video = visionVideoRef.current;
        if (!video || video.readyState < 2) {
          setVisionNote('กำลังเตรียมภาพจากกล้อง กรุณาลองแตะอีกครั้งค่ะ');
          return;
        }

        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 192;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const frames: Array<{ data: string; mimeType: string }> = [];
        for (let i = 0; i < 3; i += 1) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
          frames.push({ data: dataUrl, mimeType: 'image/jpeg' });
          if (i < 2) {
            await new Promise((r) => setTimeout(r, 380));
          }
        }

        const activeLang = resolveDynamicSpeechLang(langMeta.speechLocale || voiceSettings.lang);
        const resp = await fetch('/api/pink-tikky-vision', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            frames,
            audioHint: heardText || undefined,
            lang: activeLang,
            mode,
          }),
        });

        if (!resp.ok) {
          setVisionNote('ไม่สามารถวิเคราะห์ภาพได้ชั่วคราว กรุณาลองอีกครั้งค่ะ');
          return;
        }

        const data = (await resp.json()) as {
          understoodText?: string;
          reply?: string;
          visualSummary?: string;
        };

        const displayNote = data.understoodText
          ? `อ่านได้: "${data.understoodText}"`
          : data.visualSummary || 'Pink Tikky มองเห็นคุณแล้วค่ะ';
        setVisionNote(displayNote);

        if (data.reply) {
          announce(data.reply, true);
        }
        if (data.understoodText) {
          const classified = classifyHandsFreeVoiceCommand(data.understoodText);
          if (classified.intent === 'NAV_ROUTE' && classified.targetRoute) {
            onNavigate(classified.targetRoute);
          }
        }
      } catch {
        setVisionNote('ไม่สามารถเชื่อมต่อระบบมองเห็นชั่วคราวค่ะ');
      } finally {
        setVisionAnalyzing(false);
      }
    },
    [announce, heardText, langMeta.speechLocale, onNavigate, startVisionCamera, visionAnalyzing, voiceSettings.lang]
  );

  // Stop front camera cleanly when Sign Language / Visual Assist window closes
  useEffect(() => {
    if (!signLanguageEnabled) {
      stopVisionCamera();
      setVisionNote('');
    }
  }, [signLanguageEnabled, stopVisionCamera]);

  // Listen for hands-free voice vision trigger ("เปิดกล้องดูฉัน" / "อ่านปากฉัน")
  useEffect(() => {
    const handleVisionEvent = (event: Event) => {
      const custom = event as CustomEvent<{ mode?: 'lip_read' | 'see_user' | 'sign_language' }>;
      void handleRunVisualLipRead(custom.detail?.mode || 'lip_read');
    };
    window.addEventListener('pink-tikky-vision-trigger', handleVisionEvent);
    return () => {
      window.removeEventListener('pink-tikky-vision-trigger', handleVisionEvent);
    };
  }, [handleRunVisualLipRead]);

  // Cleanup camera on unmount
  useEffect(() => {
    return () => {
      stopVisionCamera();
      stopModalRecognition(false);
    };
  }, [stopModalRecognition, stopVisionCamera]);

  const filteredCards = HUB_NAVIGATION_CARDS.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const loc = t.hubCards[c.id];
    return (
      loc.title.toLowerCase().includes(q) ||
      loc.subtitle.toLowerCase().includes(q) ||
      loc.description.toLowerCase().includes(q) ||
      c.title.toLowerCase().includes(q)
    );
  });

  const filteredTools = QUICK_TOOLS.filter((tool) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const loc = t.quickTools[tool.id];
    return (
      loc.label.toLowerCase().includes(q) ||
      loc.description.toLowerCase().includes(q) ||
      tool.label.toLowerCase().includes(q)
    );
  });

  return (
    <>
      {/* 1. Live Captions Floating Dock */}
      {liveCaptionsEnabled && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[76px] lg:bottom-5 left-1/2 -translate-x-1/2 z-40 w-[min(92vw,680px)] rounded-2xl bg-[#093523]/95 text-[#FFFDF7] border border-[#D4AF37]/80 px-4 py-3 shadow-xl backdrop-blur-md flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#F2D787]">
              {t.liveCaptionsHeader} · {langMeta.nativeName}
            </p>
            <p className="text-sm font-medium leading-snug mt-0.5">{activeCaption}</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => speakText(activeCaption, { force: true })}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-white/12 hover:bg-white/20 text-[#F5DC93] flex items-center justify-center cursor-pointer"
              aria-label={t.readAloudLabel}
              title={t.readAloudLabel}
            >
              <Volume2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleLiveCaptions}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              aria-label={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 2. Sign Language & Front-Camera Visual Lip-Reading Assist Floating Window */}
      {signLanguageEnabled && (
        <aside
          aria-label={t.signLanguageHeader}
          className="fixed right-3 sm:right-5 bottom-[154px] lg:bottom-24 z-40 w-[250px] sm:w-[276px] glass-pearl rounded-2xl p-3.5 shadow-2xl border-[#D4AF37]"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#D4AF37]/30">
            <span className="text-xs font-bold text-[#0E4D34]">{t.signLanguageHeader}</span>
            <button
              type="button"
              onClick={toggleSignLanguage}
              className="w-7 h-7 rounded-lg hover:bg-white/80 flex items-center justify-center text-[#5C4311] cursor-pointer"
              aria-label={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="mt-2.5 rounded-xl bg-gradient-to-b from-[#0E4D34] to-[#083020] p-3 text-center text-white space-y-2">
            {visionCameraActive ? (
              <div className="relative overflow-hidden rounded-lg border border-[#D4AF37]/60 bg-black aspect-[4/3]">
                <video
                  ref={visionVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
                {visionAnalyzing && (
                  <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded-full bg-[#0E4D34]/90 border border-[#D4AF37] px-2.5 py-0.5 text-[10px] font-semibold text-[#F6D87E]">
                    กำลังอ่านปาก...
                  </span>
                )}
              </div>
            ) : (
              <div className="text-3xl mb-1" aria-hidden="true">
                🤟
              </div>
            )}
            <p className="text-xs font-semibold text-[#F3DA8B]">{t.signLanguageModelName}</p>
            <p className="text-[11px] text-[#E6F1EC] leading-relaxed">
              {visionNote || `${t.signLanguageTranslatingPrefix} “${activeCaption}”`}
            </p>
            <div className="flex items-center justify-center gap-1.5 pt-1">
              <button
                type="button"
                disabled={visionAnalyzing}
                onClick={() => void handleRunVisualLipRead('lip_read')}
                className="flex-1 min-h-[34px] px-2.5 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C458] disabled:opacity-60 text-[#0B2E20] text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{visionAnalyzing ? 'กำลังอ่าน...' : 'ดูฉัน / อ่านปาก'}</span>
              </button>
              <button
                type="button"
                onClick={() => (visionCameraActive ? stopVisionCamera() : void startVisionCamera())}
                className="min-w-[34px] min-h-[34px] rounded-xl bg-white/12 hover:bg-white/22 text-[#F3DA8B] flex items-center justify-center cursor-pointer"
                aria-label={visionCameraActive ? 'ปิดกล้องหน้า' : 'เปิดกล้องหน้า'}
                title={visionCameraActive ? 'ปิดกล้องหน้า' : 'เปิดกล้องหน้า'}
              >
                {visionCameraActive ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* 3. Voice Command Modal */}
      {voiceModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t.voiceModalTitle}
        >
          <div className="w-full max-w-lg glass-pearl rounded-3xl p-5 sm:p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#D4AF37]/30">
              <div>
                <h2 className="text-lg font-bold text-[#0E4D34]">
                  {t.voiceModalTitle} ({langMeta.nativeName})
                </h2>
                <p className="text-xs text-[#6E5422] mt-0.5">{t.voiceModalSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setVoiceModalOpen(false)}
                className="min-w-[40px] min-h-[40px] rounded-full hover:bg-white/80 flex items-center justify-center text-[#5C4311] cursor-pointer"
                aria-label={t.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-5 flex flex-col items-center text-center">
              <button
                type="button"
                onClick={handleStartListening}
                className={`w-20 h-20 rounded-full flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer ${
                  listening
                    ? 'bg-[#0E4D34] text-[#F5DC8E] ring-4 ring-[#D4AF37]/50'
                    : 'btn-gold-foil text-[#103827]'
                }`}
                aria-label={listening ? t.voiceListening : t.voiceTapToSpeak}
              >
                <Mic className="w-9 h-9" />
              </button>
              <p className="mt-3 text-sm font-semibold text-[#0E4D34]">
                {listening ? t.voiceListening : t.voiceTapToSpeak}
              </p>
              {heardText && (
                <p className="mt-1.5 text-xs text-[#6B5426] bg-white/75 px-3 py-1.5 rounded-xl border border-[#D4AF37]/35">
                  {heardText}
                </p>
              )}
            </div>

            <div className="border-t border-[#D4AF37]/25 pt-3.5">
              <p className="text-xs font-bold text-[#7A5E24] mb-2">{t.voicePopularHeading}</p>
              <div className="grid grid-cols-2 gap-2">
                {HUB_NAVIGATION_CARDS.map((card) => {
                  const loc = t.hubCards[card.id];
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => executeVoiceCommand(loc.voicePromptHint)}
                      className="min-h-[44px] px-3 py-2 rounded-xl btn-champagne-soft text-xs font-semibold text-[#153A2B] text-left hover:border-[#B98D26] cursor-pointer"
                    >
                      “{loc.voicePromptHint}”
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. Accessibility Settings Modal */}
      {settingsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t.settingsTitle}
        >
          <div className="w-full max-w-lg glass-pearl rounded-3xl p-5 sm:p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#D4AF37]/30">
              <div>
                <h2 className="text-lg font-bold text-[#0E4D34]">{t.settingsTitle}</h2>
                <p className="text-xs text-[#6E5422] mt-0.5">{t.settingsSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className="min-w-[40px] min-h-[40px] rounded-full hover:bg-white/80 flex items-center justify-center text-[#5C4311] cursor-pointer"
                aria-label={t.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* Disability Mode Row */}
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/75 border border-[#D4AF37]/35">
                <div>
                  <p className="text-sm font-bold text-[#0E4D34]">{t.disabilityModeLabel}</p>
                  <p className="text-xs text-[#4C5E55]">{t.disabilityModeDesc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={disabilityMode}
                  onClick={() => setDisabilityMode(!disabilityMode)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                    disabilityMode
                      ? 'bg-[#0E4D34] border-[#D4AF37]'
                      : 'bg-[#E7D8B6] border-[#C9A64C]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                      disabilityMode ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Font Scale Selector */}
              <div className="p-3.5 rounded-2xl bg-white/75 border border-[#D4AF37]/35">
                <p className="text-sm font-bold text-[#0E4D34] mb-2">{t.textSizeHeading}</p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'normal', label: t.textSizeNormal },
                      { id: 'large', label: t.textSizeLarge },
                      { id: 'xlarge', label: t.textSizeXLarge },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTextScale(opt.id)}
                      className={`min-h-[42px] px-2.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                        textScale === opt.id
                          ? 'btn-champagne-active'
                          : 'btn-champagne-soft text-[#1A3D2E]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Captions & Sign Language Toggles */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={toggleLiveCaptions}
                  className={`min-h-[48px] px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer ${
                    liveCaptionsEnabled
                      ? 'btn-champagne-active'
                      : 'btn-champagne-soft text-[#1A3D2E]'
                  }`}
                >
                  {t.liveCaptionsBtn}: {liveCaptionsEnabled ? t.statusOn : t.statusOff}
                </button>

                <button
                  type="button"
                  onClick={toggleSignLanguage}
                  className={`min-h-[48px] px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer ${
                    signLanguageEnabled
                      ? 'btn-champagne-active'
                      : 'btn-champagne-soft text-[#1A3D2E]'
                  }`}
                >
                  {t.signLanguageBtn}: {signLanguageEnabled ? t.statusOn : t.statusOff}
                </button>
              </div>

              {/* Pink Tikky Unified Voice Settings (Two-Way Synced with localStorage & Voice Commands) */}
              <div className="p-3.5 rounded-2xl bg-white/80 border border-[#D4AF37]/40 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#0E4D34]">
                    {voiceSettings.lang === 'en-US'
                      ? 'Pink Tikky Voice Settings'
                      : 'ตั้งค่าเสียง Pink Tikky'}
                  </p>
                  <button
                    type="button"
                    onClick={() => pinkTikkyVoiceSettings.resetDefaults()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#6E5422] hover:bg-[#F5E6C4]/60 cursor-pointer"
                    title={voiceSettings.lang === 'en-US' ? 'Reset voice defaults' : 'คืนค่าเสียงเริ่มต้น'}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{voiceSettings.lang === 'en-US' ? 'Reset' : 'คืนค่าเดิม'}</span>
                  </button>
                </div>

                {/* Global Language Selector + Mute Row */}
                <div className="grid grid-cols-3 gap-2">
                  <select
                    aria-label="Global Voice Language"
                    value={voiceSettings.lang}
                    onChange={(e) =>
                      pinkTikkyVoiceSettings.setLang(e.target.value, { cancelSpeech: true })
                    }
                    className="col-span-2 min-h-[38px] px-2.5 rounded-xl text-xs font-semibold bg-white border border-[#D4AF37]/50 text-[#0E4D34] focus:outline-none cursor-pointer"
                  >
                    {GLOBAL_LANGUAGES.map((langOpt) => (
                      <option key={langOpt.bcp47} value={langOpt.bcp47}>
                        {langOpt.nativeName} · {langOpt.thaiName} ({langOpt.bcp47})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => pinkTikkyVoiceSettings.setMuted(!voiceSettings.isMuted)}
                    className={`min-h-[38px] px-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                      voiceSettings.isMuted
                        ? 'bg-[#7F1D1D] text-white border border-[#991B1B]'
                        : 'btn-champagne-soft text-[#0E4D34]'
                    }`}
                  >
                    {voiceSettings.isMuted ? (
                      <>
                        <VolumeX className="w-3.5 h-3.5" />
                        <span>{voiceSettings.lang === 'en-US' ? 'Muted' : 'ปิดเสียง'}</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{voiceSettings.lang === 'en-US' ? 'Active' : 'เปิดเสียง'}</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Voice Gender Row */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => pinkTikkyVoiceSettings.setVoiceGender('female')}
                    className={`min-h-[36px] px-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                      voiceSettings.voiceGender === 'female'
                        ? 'btn-champagne-active'
                        : 'btn-champagne-soft text-[#1A3D2E]'
                    }`}
                  >
                    {voiceSettings.lang === 'en-US' ? 'Female Voice (Default)' : 'เสียงผู้หญิง (ค่าเริ่มต้น)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => pinkTikkyVoiceSettings.setVoiceGender('male')}
                    className={`min-h-[36px] px-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                      voiceSettings.voiceGender === 'male'
                        ? 'btn-champagne-active'
                        : 'btn-champagne-soft text-[#1A3D2E]'
                    }`}
                  >
                    {voiceSettings.lang === 'en-US' ? 'Male Voice' : 'เสียงผู้ชาย'}
                  </button>
                </div>

                {/* Speed & Pitch Sliders */}
                <div className="grid grid-cols-2 gap-3 pt-0.5">
                  <label className="block">
                    <span className="flex items-center justify-between text-[11px] font-semibold text-[#0E4D34] mb-1">
                      <span>{voiceSettings.lang === 'en-US' ? 'Speed' : 'ความเร็วเสียง'}</span>
                      <span>{voiceSettings.rate.toFixed(2)}x</span>
                    </span>
                    <input
                      type="range"
                      min={MIN_SPEECH_RATE}
                      max={MAX_SPEECH_RATE}
                      step={0.02}
                      value={voiceSettings.rate}
                      onChange={(e) => pinkTikkyVoiceSettings.setRate(Number(e.target.value))}
                      className="w-full accent-[#0E4D34] cursor-pointer"
                    />
                  </label>
                  <label className="block">
                    <span className="flex items-center justify-between text-[11px] font-semibold text-[#0E4D34] mb-1">
                      <span>{voiceSettings.lang === 'en-US' ? 'Pitch' : 'โทนเสียง'}</span>
                      <span>{voiceSettings.pitch.toFixed(2)}</span>
                    </span>
                    <input
                      type="range"
                      min={MIN_SPEECH_PITCH}
                      max={MAX_SPEECH_PITCH}
                      step={0.05}
                      value={voiceSettings.pitch}
                      onChange={(e) => pinkTikkyVoiceSettings.setPitch(Number(e.target.value))}
                      className="w-full accent-[#0E4D34] cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  void speakWithPinkTikkyVoice(
                    voiceSettings.lang === 'en-US'
                      ? 'Hello! This is Pink Tikky speaking with your saved voice settings.'
                      : 'สวัสดีค่ะ Pink Tikky ทดสอบเสียงพูดตามการตั้งค่าที่บันทึกไว้เรียบร้อยค่ะ',
                    { ignoreMute: true }
                  )
                }
                className="w-full min-h-[46px] rounded-xl btn-gold-foil text-sm font-bold cursor-pointer"
              >
                {t.testScreenReaderBtn} ({langMeta.nativeName})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Search Overlay Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 backdrop-blur-xs p-4 pt-14 sm:pt-20"
          role="dialog"
          aria-modal="true"
          aria-label={t.search}
        >
          <div className="w-full max-w-xl glass-pearl rounded-3xl p-4 sm:p-5 shadow-2xl">
            <div className="flex items-center gap-2.5 pb-3 border-b border-[#D4AF37]/30">
              <Search className="w-5 h-5 text-[#8C6D2E] shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                autoFocus
                className="flex-1 bg-transparent text-sm sm:text-base text-[#0E4D34] placeholder:text-[#847253] focus:outline-none"
              />
              <button
                type="button"
                onClick={onCloseSearch}
                className="min-w-[38px] min-h-[38px] rounded-full hover:bg-white/80 flex items-center justify-center text-[#5C4311] cursor-pointer"
                aria-label={t.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-3 max-h-[60vh] overflow-y-auto space-y-2">
              {filteredCards.map((card) => {
                const loc = t.hubCards[card.id];
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      onNavigate(card.id);
                      onCloseSearch();
                    }}
                    className="w-full p-3 rounded-2xl bg-white/75 hover:bg-white border border-[#D4AF37]/35 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#0E4D34]">{loc.title}</span>
                      <span className="text-xs font-medium text-[#7D6124]">{loc.subtitle}</span>
                    </div>
                    <p className="text-xs text-[#3A5247] mt-0.5">{loc.description}</p>
                  </button>
                );
              })}

              {filteredTools.map((tool) => {
                const loc = t.quickTools[tool.id];
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      if (tool.actionType === 'accessibility') {
                        setSettingsModalOpen(true);
                      } else if (tool.targetRoute) {
                        onNavigate(tool.targetRoute);
                      }
                      onCloseSearch();
                    }}
                    className="w-full p-3 rounded-2xl bg-[#FFFDF8]/75 hover:bg-white border border-[#D4AF37]/30 text-left transition-colors cursor-pointer"
                  >
                    <p className="text-sm font-semibold text-[#0E4D34]">{loc.label}</p>
                    <p className="text-xs text-[#4C5E55] mt-0.5">{loc.description}</p>
                  </button>
                );
              })}

              {filteredCards.length === 0 && filteredTools.length === 0 && (
                <p className="py-6 text-center text-sm text-[#7A6337]">
                  {t.searchNoResultsPrefix} “{searchQuery}”
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
