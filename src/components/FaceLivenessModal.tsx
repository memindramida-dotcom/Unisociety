import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Camera,
  Check,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  cancelActiveSpeechSynthesis,
  speakWithPinkTikkyVoice,
} from '../services/PinkTikkyVoiceSettings';
import {
  clearJustAcceptedFlag,
  markLegalConsentAccepted,
} from '../services/PinkTikkyCompanionLifecycle';
import {
  createChallengeTrackerState,
  createLivenessChallengeSequence,
  detectFaceMeshFromVideo,
  evaluateLivenessChallengeFrame,
  getFaceLandmarkerSingleton,
  inspectStreamForVirtualCamera,
  issueLivenessAttestation,
  type ChallengeTrackerState,
  type LivenessChallengeStep,
} from '../utils/faceMeshLivenessEngine';

export const HUMAN_VERIFIED_STORAGE_KEY = 'unisociety_human_verified';
export const HUMAN_VERIFIED_EVENT = 'unisociety-human-verified-changed';

export function isHumanVerified(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(HUMAN_VERIFIED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setHumanVerified(verified: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HUMAN_VERIFIED_STORAGE_KEY, verified ? 'true' : 'false');
    window.dispatchEvent(
      new CustomEvent<{ verified: boolean }>(HUMAN_VERIFIED_EVENT, {
        detail: { verified },
      })
    );
  } catch {
    // Ignore storage restrictions safely
  }
}

export interface FaceLivenessModalProps {
  /** When true, blocks closing/skipping completely until all 3 steps are completed */
  isMandatory: boolean;
  /** Called after Step 3 completes (saves verification & enters PopSocial) */
  onVerifiedComplete: () => void;
  /** Optional close handler used ONLY when isMandatory === false (re-scan from My Profile) */
  onCloseOptional?: () => void;
}

type VerificationStep = 1 | 2 | 3;
type CameraStatus = 'initializing' | 'loading-model' | 'active' | 'error';

const STEP1_WELCOME_SCRIPT =
  'สวัสดีค่ะ พื้นที่สีขาวเพื่อความปลอดภัยสูงสุด ขออภัยในความไม่สะดวก โปรดยืนยันตัวตนเพื่อแสดงว่าคุณคือมนุษย์ 100 เปอร์เซ็นค่ะ';

const STEP2_TERMS_SCRIPT =
  'ยืนยันความเป็นมนุษย์สำเร็จค่ะ ขอแจ้งข้อกำหนดการใช้งานและความเป็นส่วนตัวสั้นๆ นะคะ แอป UniSociety ยึดหลัก Zero-PII ไม่เก็บข้อมูลส่วนบุคคลดิบ ภาพจากกล้องถูกตรวจสอบในเครื่องเท่านั้นและปิดกล้องเรียบร้อยแล้ว ข้อมูลทั้งหมดเป็นของท่าน 100 เปอร์เซ็นต์ค่ะ กรุณาติ๊กยอมรับด้านล่างเพื่อเข้าสู่พื้นที่ปลอดภัยนะคะ';

const STEP3_THANKYOU_SCRIPT =
  'ขอบพระคุณค่ะ ขอให้สนุกในพื้นที่ปลอดภัยและความเป็นส่วนตัวนี้อย่างมีความสุข สบายใจนะคะ';

const DETECT_INTERVAL_MS = 100;

export const FaceLivenessModal: React.FC<FaceLivenessModalProps> = ({
  isMandatory,
  onVerifiedComplete,
  onCloseOptional,
}) => {
  const [step, setStep] = useState<VerificationStep>(1);
  const [challenges, setChallenges] = useState<LivenessChallengeStep[]>(() =>
    createLivenessChallengeSequence('entry')
  );
  const [activeChallengeIdx, setActiveChallengeIdx] = useState<number>(0);
  const [allChallengesPassed, setAllChallengesPassed] = useState<boolean>(false);
  const [scanProgress, setScanProgress] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(14);
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('initializing');
  const [cameraErrorMsg, setCameraErrorMsg] = useState<string>('');
  const [livenessHint, setLivenessHint] = useState<string>(
    'กำลังเตรียมกล้องหน้าและโมเดล 3 มิติเฉพาะในเครื่อง...'
  );
  const [termsAccepted, setTermsAccepted] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [speechBlockedHint, setSpeechBlockedHint] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const lastDetectMsRef = useRef<number>(0);
  const trackerRef = useRef<ChallengeTrackerState>(createChallengeTrackerState());
  const challengesRef = useRef<LivenessChallengeStep[]>(challenges);
  const cameraMetaRef = useRef<{ deviceId: string; deviceLabel: string }>({
    deviceId: '',
    deviceLabel: '',
  });
  const finishTimerRef = useRef<number | null>(null);
  const mountedRef = useRef<boolean>(true);
  const lastSpokenStepRef = useRef<VerificationStep | null>(null);
  const hasAutoPlayedOnGestureRef = useRef<boolean>(false);

  challengesRef.current = challenges;

  const stopCamera = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {
            // Ignore track stop errors
          }
        });
      } catch {
        // Ignore stream cleanup errors
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      } catch {
        // Ignore video detach errors
      }
    }
  }, []);

  const speakCurrentText = useCallback((text: string, onDone?: () => void) => {
    let completed = false;
    const triggerDoneOnce = () => {
      if (completed) return;
      completed = true;
      if (mountedRef.current) {
        setIsSpeaking(false);
      }
      onDone?.();
    };

    void speakWithPinkTikkyVoice(text, {
      langOverride: 'th-TH',
      ignoreMute: true,
      onStart: () => {
        if (!mountedRef.current) return;
        setIsSpeaking(true);
        setSpeechBlockedHint(false);
      },
      onEnd: () => {
        triggerDoneOnce();
      },
      onError: () => {
        if (mountedRef.current) {
          setSpeechBlockedHint(true);
        }
        triggerDoneOnce();
      },
    }).then((ok) => {
      if (!ok && mountedRef.current) {
        setSpeechBlockedHint(true);
        triggerDoneOnce();
        return;
      }
      // Detect browser autoplay block if speechSynthesis did not start speaking within 550ms
      window.setTimeout(() => {
        if (!mountedRef.current) return;
        if (
          typeof window !== 'undefined' &&
          'speechSynthesis' in window &&
          !window.speechSynthesis.speaking &&
          !window.speechSynthesis.pending &&
          !completed
        ) {
          setSpeechBlockedHint(true);
        }
      }, 550);
    });
  }, []);

  const getScriptForStep = useCallback((targetStep: VerificationStep): string => {
    if (targetStep === 1) return STEP1_WELCOME_SCRIPT;
    if (targetStep === 2) return STEP2_TERMS_SCRIPT;
    return STEP3_THANKYOU_SCRIPT;
  }, []);

  const handleReplaySpeech = useCallback(() => {
    hasAutoPlayedOnGestureRef.current = true;
    setSpeechBlockedHint(false);
    speakCurrentText(getScriptForStep(step));
  }, [getScriptForStep, speakCurrentText, step]);

  const startLivenessLoop = useCallback(async () => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    const freshSequence = createLivenessChallengeSequence('entry');
    challengesRef.current = freshSequence;
    setChallenges(freshSequence);
    setActiveChallengeIdx(0);
    setAllChallengesPassed(false);
    setScanProgress(6);
    setSecondsLeft(Math.ceil((freshSequence[0]?.timeoutMs ?? 14_000) / 1000));
    trackerRef.current = createChallengeTrackerState();

    setCameraStatus('loading-model');
    setLivenessHint('กำลังโหลดโมเดลตรวจจับใบหน้า 3 มิติ 478 จุดเฉพาะในเครื่อง (Zero-PII)...');

    let landmarker;
    try {
      landmarker = await getFaceLandmarkerSingleton();
    } catch {
      if (!mountedRef.current) return;
      stopCamera();
      setCameraStatus('error');
      setCameraErrorMsg(
        'ไม่สามารถโหลดโมเดลตรวจจับใบหน้า 3 มิติได้ในขณะนี้ กรุณาตรวจสอบการเชื่อมต่อแล้วกดลองใหม่อีกครั้งค่ะ'
      );
      return;
    }

    if (!mountedRef.current || !streamRef.current) return;
    setCameraStatus('active');
    trackerRef.current.stepStartedAt = Date.now();
    setLivenessHint(`ท่าที่ 1/${freshSequence.length}: ${freshSequence[0]?.hintTh ?? ''}`);

    const tick = (nowPerf: number) => {
      if (!mountedRef.current || !streamRef.current) return;

      if (nowPerf - lastDetectMsRef.current >= DETECT_INTERVAL_MS) {
        lastDetectMsRef.current = nowPerf;
        const video = videoRef.current;
        if (video && video.readyState >= 2 && video.videoWidth > 0) {
          const nowMs = Date.now();
          const currentSteps = challengesRef.current;
          const activeStepObj = currentSteps[trackerRef.current.stepIndex];
          if (activeStepObj) {
            const remMs = Math.max(0, activeStepObj.timeoutMs - (nowMs - trackerRef.current.stepStartedAt));
            setSecondsLeft(Math.ceil(remMs / 1000));
          }

          const analysis = detectFaceMeshFromVideo(landmarker, video);
          const outcome = evaluateLivenessChallengeFrame(
            analysis,
            currentSteps,
            trackerRef.current,
            nowMs
          );

          setScanProgress(outcome.progressPct);
          setActiveChallengeIdx(outcome.currentStepIndex);
          setLivenessHint(outcome.hintTh);

          if (outcome.status === 'timeout' || outcome.status === 'spoof_flat_2d') {
            stopCamera();
            setCameraStatus('error');
            setCameraErrorMsg(outcome.hintTh);
            return;
          }

          if (outcome.status === 'all_passed') {
            setAllChallengesPassed(true);
            setScanProgress(100);
            setLivenessHint('ยืนยันใบหน้า 3 มิติสำเร็จ 100%! ปิดกล้องเรียบร้อยแล้ว');
            const passedTypes = [...trackerRef.current.completedTypes];
            const meta = cameraMetaRef.current;
            // Stop all camera tracks IMMEDIATELY upon passing (Zero-PII)
            stopCamera();
            void issueLivenessAttestation({
              mode: 'entry',
              challengesPassed: passedTypes,
              parallaxScore: outcome.avgParallaxScore,
              deviceId: meta.deviceId,
              deviceLabel: meta.deviceLabel,
            }).finally(() => {
              window.setTimeout(() => {
                if (!mountedRef.current) return;
                setStep(2);
              }, 420);
            });
            return;
          }
        }
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    lastDetectMsRef.current = 0;
    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [stopCamera]);

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraStatus('initializing');
    setCameraErrorMsg('');
    setScanProgress(0);
    setAllChallengesPassed(false);
    setLivenessHint('กำลังเปิดกล้องหน้าเฉพาะในเครื่อง...');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraStatus('error');
      setCameraErrorMsg(
        'อุปกรณ์หรือเบราว์เซอร์นี้ไม่รองรับการเปิดกล้องหน้า กรุณาเปิดผ่านเบราว์เซอร์ที่มีกล้อง (เช่น Chrome, Safari หรือ Pi Browser) แล้วลองใหม่อีกครั้งค่ะ'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } },
        audio: false,
      });

      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      // Strict Virtual Camera / OBS Guard
      const vcamCheck = await inspectStreamForVirtualCamera(stream);
      if (!vcamCheck.allowed) {
        stream.getTracks().forEach((t) => t.stop());
        setCameraStatus('error');
        setCameraErrorMsg(
          vcamCheck.reason ||
            'ตรวจพบกล้องเสมือน (Virtual Camera / OBS) กรุณาใช้กล้องจริงของอุปกรณ์เพื่อยืนยันตัวตนค่ะ'
        );
        return;
      }

      cameraMetaRef.current = {
        deviceId: vcamCheck.deviceId,
        deviceLabel: vcamCheck.deviceLabel,
      };
      streamRef.current = stream;

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => {
          // iOS/WebView autoplay fallback handled by playsInline + muted
        });
      }

      void startLivenessLoop();
    } catch (err) {
      const errorName = err instanceof Error ? err.name : '';
      setCameraStatus('error');
      if (errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError') {
        setCameraErrorMsg(
          'ยังไม่ได้อนุญาตสิทธิ์เข้าถึงกล้อง กรุณากดอนุญาตสิทธิ์กล้องในแถบที่อยู่เบราว์เซอร์หรือการตั้งค่ามือถือ จากนั้นกดปุ่ม "ลองเปิดกล้องใหม่อีกครั้ง" ค่ะ'
        );
      } else if (errorName === 'NotFoundError' || errorName === 'DevicesNotFoundError') {
        setCameraErrorMsg(
          'ไม่พบกล้องหน้าบนอุปกรณ์นี้ กรุณาตรวจสอบว่าเชื่อมต่อกล้องเรียบร้อยแล้ว หรือสลับไปใช้งานบนมือถือที่มีกล้องหน้า แล้วกดลองใหม่อีกครั้งค่ะ'
        );
      } else {
        setCameraErrorMsg(
          'ไม่สามารถเปิดกล้องหน้าได้ในขณะนี้ (อาจมีแอปอื่นใช้งานกล้องอยู่) กรุณาปิดแอปอื่นแล้วกดปุ่ม "ลองเปิดกล้องใหม่อีกครั้ง" ค่ะ'
        );
      }
    }
  }, [startLivenessLoop, stopCamera]);

  // Mount & cleanup lifecycle
  useEffect(() => {
    mountedRef.current = true;
    void startCamera();

    // Prevent background scrolling while gate is active
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      mountedRef.current = false;
      stopCamera();
      cancelActiveSpeechSynthesis();
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
      document.body.style.overflow = prevOverflow;
    };
  }, [startCamera, stopCamera]);

  // Trigger Pink Tikky voice script cleanly on Step 1 & Step 2 transitions
  useEffect(() => {
    if (step === 3) return; // Step 3 speech is triggered directly inside click handler (guaranteed user gesture!)
    if (lastSpokenStepRef.current === step) return;
    lastSpokenStepRef.current = step;
    speakCurrentText(getScriptForStep(step));
  }, [getScriptForStep, speakCurrentText, step]);

  // Block Escape key in mandatory mode
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (isMandatory) {
          event.preventDefault();
          event.stopPropagation();
        } else if (onCloseOptional) {
          stopCamera();
          cancelActiveSpeechSynthesis();
          onCloseOptional();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isMandatory, onCloseOptional, stopCamera]);

  // Unlock browser speech autoplay on first user tap inside modal if initially blocked
  const handleModalInteractionUnlock = () => {
    if (speechBlockedHint && !hasAutoPlayedOnGestureRef.current && step !== 3) {
      hasAutoPlayedOnGestureRef.current = true;
      setSpeechBlockedHint(false);
      speakCurrentText(getScriptForStep(step));
    }
  };

  const handleConfirmSafeSpace = () => {
    if (!termsAccepted || step !== 2) return;

    // Persist verification flag + legal acceptance cleanly
    setHumanVerified(true);
    markLegalConsentAccepted();
    clearJustAcceptedFlag();
    stopCamera();

    setStep(3);
    lastSpokenStepRef.current = 3;

    let finished = false;
    const finalizeAndEnter = () => {
      if (finished || !mountedRef.current) return;
      finished = true;
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
      onVerifiedComplete();
    };

    // Safety ceiling so the modal never gets stuck even if speech synthesis is silent
    finishTimerRef.current = window.setTimeout(() => {
      finalizeAndEnter();
    }, 6500);

    speakCurrentText(STEP3_THANKYOU_SCRIPT, () => {
      window.setTimeout(() => {
        finalizeAndEnter();
      }, 350);
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="human-first-verified-title"
      onClick={handleModalInteractionUnlock}
      className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-5 bg-[#1B4332]/85 backdrop-blur-md overflow-y-auto"
    >
      <div
        onClick={(e) => {
          e.stopPropagation();
          handleModalInteractionUnlock();
        }}
        className="relative w-full max-w-lg rounded-[26px] bg-[#FDF2F4] border-2 border-[#D4AF37] shadow-[0_24px_60px_-15px_rgba(12,35,25,0.55)] overflow-hidden text-[#1B4332] my-auto"
      >
        {/* Top Luxury Header Bar */}
        <div className="bg-[#1B4332] text-[#FDF2F4] px-4 sm:px-6 py-4 border-b border-[#D4AF37]/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />
            </span>
            <div className="min-w-0">
              <h2
                id="human-first-verified-title"
                className="text-sm sm:text-base font-extrabold text-[#F7E3A3] leading-tight truncate"
              >
                ยืนยันความเป็นมนุษย์ (Human-First Verified)
              </h2>
              <p className="text-[11px] text-[#FDF2F4]/80 font-medium">
                พื้นที่สีขาวปลอดภัย · Zero-PII · ตรวจสอบเฉพาะในเครื่อง
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleReplaySpeech}
              aria-label="ฟังเสียง Pink Tikky ซ้ำ"
              title="ฟังเสียง Pink Tikky ซ้ำ"
              className="min-h-[34px] px-2.5 rounded-full bg-[#D4AF37]/20 hover:bg-[#D4AF37]/35 border border-[#D4AF37]/80 text-[#F7E3A3] text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Volume2 className={`w-3.5 h-3.5 ${isSpeaking ? 'animate-pulse' : ''}`} />
              <span>ฟังซ้ำ</span>
            </button>

            {!isMandatory && onCloseOptional && (
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  cancelActiveSpeechSynthesis();
                  onCloseOptional();
                }}
                aria-label="ปิดหน้าต่าง"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[#FDF2F4] flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* 3-Step Indicator Strip */}
        <div className="px-4 sm:px-6 pt-3.5 pb-2 bg-white/70 border-b border-[#EED0D6]">
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              { id: 1 as const, label: '1. สแกนใบหน้า' },
              { id: 2 as const, label: '2. ข้อกำหนด & สิทธิ์' },
              { id: 3 as const, label: '3. เข้าสู่พื้นที่ปลอดภัย' },
            ].map((item) => {
              const done = step > item.id;
              const active = step === item.id;
              return (
                <div
                  key={item.id}
                  className={`py-1.5 px-2 rounded-xl text-[11px] font-bold border transition-colors ${
                    done
                      ? 'bg-[#1B4332] text-[#F7E3A3] border-[#D4AF37]'
                      : active
                        ? 'bg-[#FDF2F4] text-[#1B4332] border-[#D4AF37]'
                        : 'bg-white/60 text-[#1B4332]/50 border-[#EED0D6]'
                  }`}
                >
                  {done ? `✓ ${item.label}` : item.label}
                </div>
              );
            })}
          </div>

          {speechBlockedHint && step !== 3 && (
            <button
              type="button"
              onClick={handleReplaySpeech}
              className="mt-2.5 w-full py-1.5 px-3 rounded-xl bg-[#FFF7DF] hover:bg-[#FBF0CC] border border-[#D4AF37] text-[11.5px] font-bold text-[#1B4332] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#B88D1D]" />
              <span>แตะที่นี่เพื่อเปิดเสียงต้อนรับจากน้อง Pink Tikky</span>
            </button>
          )}
        </div>

        {/* STEP 1: 3D MEDIAPIPE FACE MESH ACTIVE LIVENESS SCAN */}
        {step === 1 && (
          <div className="p-4 sm:p-6 space-y-4">
            {/* Reassurance Banner */}
            <div className="rounded-2xl bg-white/90 border border-[#D4AF37]/65 p-3.5 text-xs sm:text-[13px] leading-relaxed text-[#1B4332] shadow-2xs">
              <p className="font-semibold">
                🛡️ ยืนยันความเป็นมนุษย์ 3 มิติ (MediaPipe 478 จุด) — ระบบสุ่มท่าทางเพื่อกันภาพถ่ายและคลิปอัดไว้ ตรวจสอบเฉพาะในเครื่อง 100% ไม่บันทึกและไม่ส่งภาพขึ้นเซิร์ฟเวอร์
              </p>
            </div>

            {/* Randomized Active Challenge Checklist */}
            <div className="flex items-center justify-center gap-1.5 flex-wrap text-xs font-extrabold">
              {challenges.map((chg, idx) => {
                const done = allChallengesPassed || activeChallengeIdx > idx;
                const isCurrent = !allChallengesPassed && activeChallengeIdx === idx;
                return (
                  <React.Fragment key={chg.id}>
                    {idx > 0 && <span className="text-[#D4AF37] font-black">→</span>}
                    <span
                      className={`px-2.5 py-1 rounded-full border transition-colors ${
                        done
                          ? 'bg-[#E9F5EE] text-[#1B4332] border-[#D4AF37]/80'
                          : isCurrent
                            ? 'bg-[#1B4332] text-[#F7E3A3] border-[#D4AF37]'
                            : 'bg-white text-[#1B4332]/65 border-[#EED0D6]'
                      }`}
                    >
                      {done ? '✓ ' : `${idx + 1}. `}
                      {chg.labelTh}
                    </span>
                  </React.Fragment>
                );
              })}
            </div>

            {/* Camera Viewport */}
            <div className="relative mx-auto w-full max-w-[320px] aspect-[4/3] rounded-[22px] overflow-hidden bg-[#10291F] border-2 border-[#D4AF37] shadow-inner flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover scale-x-[-1] transition-opacity duration-300 ${
                  cameraStatus === 'active' || cameraStatus === 'loading-model'
                    ? 'opacity-100'
                    : 'opacity-0'
                }`}
              />

              {/* Face Oval Guide Overlay */}
              {cameraStatus === 'active' && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center"
                >
                  <div
                    className={`w-36 h-44 sm:w-40 sm:h-48 rounded-[999px] border-[3px] transition-colors duration-300 ${
                      allChallengesPassed
                        ? 'border-emerald-300 shadow-[0_0_0_9999px_rgba(16,41,31,0.45)]'
                        : 'border-[#D4AF37] border-dashed shadow-[0_0_0_9999px_rgba(16,41,31,0.45)]'
                    }`}
                  />
                  {!allChallengesPassed && (
                    <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-[#1B4332]/85 border border-[#D4AF37]/75 text-[10.5px] font-extrabold text-[#F7E3A3] tabular-nums">
                      ⏱ {secondsLeft} วิ
                    </span>
                  )}
                </div>
              )}

              {/* Initializing / Loading MediaPipe 3D Model State */}
              {(cameraStatus === 'initializing' || cameraStatus === 'loading-model') && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-4 text-center bg-[#10291F]/70 text-[#FDF2F4]">
                  <Camera className="w-9 h-9 text-[#D4AF37] animate-pulse" />
                  <p className="text-xs font-bold">
                    {cameraStatus === 'loading-model'
                      ? 'กำลังเตรียมโมเดล Face Mesh 3 มิติ 478 จุดในเครื่อง...'
                      : 'กำลังเชื่อมต่อกล้องหน้า...'}
                  </p>
                </div>
              )}

              {/* Camera Denied / Virtual Cam / Timeout State */}
              {cameraStatus === 'error' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center bg-[#1B4332]/95 text-[#FDF2F4]">
                  <Camera className="w-8 h-8 text-[#D4AF37]" />
                  <p className="text-xs leading-relaxed text-[#FDF2F4]/95 font-medium">
                    {cameraErrorMsg}
                  </p>
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#C39B28] text-[#1B4332] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>ลองสแกนใหม่อีกครั้ง</span>
                  </button>
                </div>
              )}
            </div>

            {/* Live Progress Bar & Guidance */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-[#1B4332]">
                <span className="truncate pr-2">{livenessHint}</span>
                <span className="tabular-nums text-[#9C761C] shrink-0">{scanProgress}%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-white border border-[#EED0D6] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#1B4332] via-[#2D6A4F] to-[#D4AF37] transition-all duration-200"
                  style={{ width: `${scanProgress}%` }}
                />
              </div>
              {cameraStatus === 'error' && (
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="w-full min-h-[44px] rounded-xl bg-[#1B4332] hover:bg-[#133325] text-[#F7E3A3] border border-[#D4AF37] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>ลองเปิดกล้องใหม่อีกครั้ง</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* STEP 2: TERMS & PRIVACY (ZERO-PII & 100% DATA OWNERSHIP) */}
        {step === 2 && (
          <div className="p-4 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5 rounded-2xl bg-[#E9F5EE] border border-[#D4AF37]/80 px-3.5 py-2.5">
              <CheckCircle2 className="w-5 h-5 text-[#1B4332] shrink-0" />
              <p className="text-xs sm:text-sm font-extrabold text-[#1B4332]">
                สแกนยืนยันความเป็นมนุษย์ผ่านแล้ว และปิดกล้องเรียบร้อยค่ะ
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-[#EED0D6] p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-extrabold text-[#1B4332]">
                  ข้อกำหนดการใช้งานและความเป็นส่วนตัว (Zero-PII &amp; 100% Data Ownership)
                </h3>
              </div>

              <ul className="space-y-2 text-xs sm:text-[13px] text-[#1B4332]/90 leading-relaxed">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#D4AF37] mt-0.5 shrink-0 stroke-[2.8]" />
                  <span>
                    <strong>Zero-PII 100%:</strong> ระบบไม่จัดเก็บข้อมูลส่วนบุคคลดิบ ภาพจากกล้องถูกประมวลผลเฉพาะในเครื่องเพื่อยืนยันความเป็นมนุษย์และถูกลบทิ้งทันที
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#D4AF37] mt-0.5 shrink-0 stroke-[2.8]" />
                  <span>
                    <strong>ข้อมูลเป็นของคุณ 100%:</strong> คุณมีสิทธิ์เต็มที่ในการควบคุม ล้างแคช หรือส่งออกข้อมูลของคุณเป็นไฟล์ .json ได้ทุกเมื่อ
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#D4AF37] mt-0.5 shrink-0 stroke-[2.8]" />
                  <span>
                    <strong>พื้นที่สีขาวปลอดภัย:</strong> ปราศจากบอทและบัญชีปลอม ปฏิบัติตามหลักคุ้มครองข้อมูลส่วนบุคคล (PDPA / GDPR)
                  </span>
                </li>
              </ul>
            </div>

            {/* Mandatory Explicit Checkbox */}
            <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/90 border-2 border-[#D4AF37]/75 hover:border-[#D4AF37] cursor-pointer select-none transition-colors">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                className="mt-0.5 w-5 h-5 rounded accent-[#1B4332] shrink-0 cursor-pointer"
              />
              <span className="text-xs sm:text-sm font-bold text-[#1B4332] leading-snug">
                ข้าพเจ้ายอมรับข้อกำหนดการใช้งานและความเป็นส่วนตัว โดยเข้าใจว่าข้อมูลเป็นของข้าพเจ้า 100%
              </span>
            </label>

            <button
              type="button"
              disabled={!termsAccepted}
              onClick={handleConfirmSafeSpace}
              className={`w-full min-h-[48px] px-5 rounded-2xl text-sm sm:text-base font-extrabold inline-flex items-center justify-center gap-2 border transition-all ${
                termsAccepted
                  ? 'bg-[#1B4332] hover:bg-[#133325] text-[#F7E3A3] border-[#D4AF37] shadow-md cursor-pointer'
                  : 'bg-[#1B4332]/25 text-[#1B4332]/55 border-[#EED0D6] cursor-not-allowed'
              }`}
            >
              <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />
              <span>เข้าสู่พื้นที่ปลอดภัย</span>
            </button>
          </div>
        )}

        {/* STEP 3: THANK YOU & ENTERING SAFE SPACE */}
        {step === 3 && (
          <div className="p-6 sm:p-8 text-center space-y-4">
            <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-br from-[#FFF7DF] via-[#F7E3A3] to-[#D4AF37] border-2 border-[#1B4332] flex items-center justify-center shadow-lg">
              <BadgeCheck className="w-9 h-9 text-[#1B4332]" />
            </div>

            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF7DF] border border-[#D4AF37] text-xs font-extrabold text-[#1B4332]">
                <Sparkles className="w-3.5 h-3.5 text-[#C49B33]" />
                <span>✓ มนุษย์ตัวจริง (Human-First Verified)</span>
              </span>
              <h3 className="text-lg sm:text-xl font-extrabold text-[#1B4332] pt-1">
                ยินดีต้อนรับสู่พื้นที่ปลอดภัย UniSociety
              </h3>
              <p className="text-xs sm:text-sm text-[#1B4332]/85 leading-relaxed max-w-md mx-auto">
                “{STEP3_THANKYOU_SCRIPT}”
              </p>
            </div>

            <button
              type="button"
              onClick={onVerifiedComplete}
              className="min-h-[42px] px-6 rounded-xl bg-[#1B4332] hover:bg-[#133325] text-[#F7E3A3] border border-[#D4AF37] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <span>เข้าสู่หน้า PopSocial ทันที</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
