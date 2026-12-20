import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  BellRing,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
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
import {
  ensurePermanentVerifiedAccount,
  getDeviceCategory,
  isStrictMobilePhone,
  saveVerificationMeta,
  verifyMobileDirectAttestation,
  type KycBadgeStatus,
} from '../utils/mobileVerifyClient';
import { useAccountSync } from '../context/AccountSyncContext';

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
  /** Called after Step 3 completes (saves permanent verified = true & enters PopSocial) */
  onVerifiedComplete: () => void;
  /** Optional close handler used when isMandatory === false */
  onCloseOptional?: () => void;
}

type VerificationStep = 1 | 2 | 3;
type CameraStatus = 'initializing' | 'loading-model' | 'active' | 'error';

const STEP1_MOBILE_WELCOME_SCRIPT =
  'สวัสดีค่ะ พื้นที่สีขาวเพื่อความปลอดภัยสูงสุด โปรดยืนยันตัวตนบนมือถือเพียงครั้งเดียวจบ เพื่อแสดงว่าคุณคือมนุษย์ 100 เปอร์เซ็นค่ะ';

const STEP2_TERMS_SCRIPT =
  'ยืนยันความเป็นมนุษย์สำเร็จค่ะ ขอแจ้งข้อกำหนดการใช้งานและความเป็นส่วนตัวสั้นๆ นะคะ แอป UniSociety ยึดหลัก Zero-PII ไม่เก็บข้อมูลส่วนบุคคลดิบ ภาพจากกล้องถูกตรวจสอบในเครื่องมือถือเท่านั้นและปิดกล้องเรียบร้อยแล้ว ข้อมูลทั้งหมดเป็นของท่าน 100 เปอร์เซ็นต์ค่ะ กรุณาติ๊กยอมรับด้านล่างเพื่อเข้าสู่พื้นที่ปลอดภัยนะคะ';

const STEP3_THANKYOU_SCRIPT =
  'ขอบพระคุณค่ะ บันทึกสถานะยืนยันตัวตนถาวรเรียบร้อยแล้ว ครั้งต่อไปเข้าใช้งานได้ทันทีไม่ต้องสแกนซ้ำนะคะ';

const DETECT_INTERVAL_MS = 100;

export const FaceLivenessModal: React.FC<FaceLivenessModalProps> = ({
  isMandatory,
  onVerifiedComplete,
  onCloseOptional,
}) => {
  const { currentUserId, effectiveUser } = useAccountSync();
  const deviceCategory = useMemo(() => getDeviceCategory(), []);
  const isMobilePhone = deviceCategory === 'mobile';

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
    'กำลังเตรียมกล้องหน้ามือถือและโมเดล 3 มิติเฉพาะในเครื่อง...'
  );
  const [termsAccepted, setTermsAccepted] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [speechBlockedHint, setSpeechBlockedHint] = useState<boolean>(false);

  const [verifiedBadge, setVerifiedBadge] = useState<{
    kycBadge: KycBadgeStatus;
    piUsername?: string;
  } | null>(null);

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
    if (targetStep === 1) return STEP1_MOBILE_WELCOME_SCRIPT;
    if (targetStep === 2) return STEP2_TERMS_SCRIPT;
    return STEP3_THANKYOU_SCRIPT;
  }, []);

  const handleReplaySpeech = useCallback(() => {
    hasAutoPlayedOnGestureRef.current = true;
    setSpeechBlockedHint(false);
    speakCurrentText(getScriptForStep(step));
  }, [getScriptForStep, speakCurrentText, step]);

  // ============================================================================
  // MOBILE-ONLY FLOW: ON-DEVICE 3D MEDIAPIPE FACE LIVENESS (ONE-TIME FOREVER)
  // ============================================================================
  const startLivenessLoop = useCallback(async () => {
    if (!isStrictMobilePhone()) {
      stopCamera();
      return;
    }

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
    setLivenessHint('กำลังโหลดโมเดลตรวจจับใบหน้า 3 มิติ 478 จุดเฉพาะในเครื่องมือถือ (Zero-PII)...');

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
            const remMs = Math.max(
              0,
              activeStepObj.timeoutMs - (nowMs - trackerRef.current.stepStartedAt)
            );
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
            setLivenessHint('ยืนยันใบหน้า 3 มิติบนมือถือสำเร็จ 100%! ปิดกล้องเรียบร้อยแล้ว');
            const passedTypes = [...trackerRef.current.completedTypes];
            const meta = cameraMetaRef.current;
            stopCamera();

            void (async () => {
              const attestation = await issueLivenessAttestation({
                mode: 'entry',
                challengesPassed: passedTypes,
                parallaxScore: outcome.avgParallaxScore,
                deviceId: meta.deviceId,
                deviceLabel: meta.deviceLabel,
              });

              if (!mountedRef.current) return;

              const directRes = await verifyMobileDirectAttestation(attestation);
              if (!mountedRef.current) return;

              saveVerificationMeta({
                verificationToken: directRes.verificationToken,
                kycBadge: directRes.kycBadge,
                piUsername: directRes.piUsername,
                trustTier: directRes.trustTier,
                verifiedAt: directRes.verifiedAt,
                verifiedVia: 'mobile_direct',
              });
              ensurePermanentVerifiedAccount({
                accountId: currentUserId,
                displayName: effectiveUser.displayName,
                roleTitle: effectiveUser.roleTitle,
                followerSummary: effectiveUser.followerSummary,
                avatarUrl: effectiveUser.avatarUrl,
                piUsername: directRes.piUsername,
                piVerified: directRes.kycBadge === 'verify',
              });
              setVerifiedBadge({
                kycBadge: directRes.kycBadge,
                piUsername: directRes.piUsername,
              });

              window.setTimeout(() => {
                if (!mountedRef.current) return;
                setStep(2);
              }, 420);
            })();
            return;
          }
        }
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    lastDetectMsRef.current = 0;
    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [
    currentUserId,
    effectiveUser.avatarUrl,
    effectiveUser.displayName,
    effectiveUser.followerSummary,
    effectiveUser.roleTitle,
    stopCamera,
  ]);

  const startCamera = useCallback(async () => {
    if (!isStrictMobilePhone()) {
      stopCamera();
      return;
    }

    stopCamera();
    setCameraStatus('initializing');
    setCameraErrorMsg('');
    setScanProgress(0);
    setAllChallengesPassed(false);
    setLivenessHint('กำลังเปิดกล้องหน้ามือถือเฉพาะในเครื่อง...');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraStatus('error');
      setCameraErrorMsg(
        'เบราว์เซอร์บนมือถือนี้ไม่รองรับการเปิดกล้องหน้า กรุณาเปิดผ่าน Safari, Chrome หรือ Pi Browser บนมือถือแล้วลองใหม่อีกครั้งค่ะ'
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

      const vcamCheck = await inspectStreamForVirtualCamera(stream);
      if (!vcamCheck.allowed) {
        stream.getTracks().forEach((t) => t.stop());
        setCameraStatus('error');
        setCameraErrorMsg(
          vcamCheck.reason ||
            'ตรวจพบกล้องเสมือน (Virtual Camera / OBS) กรุณาใช้กล้องจริงของมือถือเพื่อยืนยันตัวตนค่ะ'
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
          'ยังไม่ได้อนุญาตสิทธิ์เข้าถึงกล้องมือถือ กรุณากดอนุญาตสิทธิ์กล้องในแถบที่อยู่เบราว์เซอร์หรือการตั้งค่ามือถือ จากนั้นกดปุ่ม "ลองเปิดกล้องใหม่อีกครั้ง" ค่ะ'
        );
      } else if (errorName === 'NotFoundError' || errorName === 'DevicesNotFoundError') {
        setCameraErrorMsg(
          'ไม่พบกล้องหน้าบนมือถือเครื่องนี้ กรุณาตรวจสอบสิทธิ์กล้องแล้วกดลองใหม่อีกครั้งค่ะ'
        );
      } else {
        setCameraErrorMsg(
          'ไม่สามารถเปิดกล้องหน้ามือถือได้ในขณะนี้ (อาจมีแอปอื่นใช้งานกล้องอยู่) กรุณาปิดแอปอื่นแล้วกดปุ่ม "ลองเปิดกล้องใหม่อีกครั้ง" ค่ะ'
        );
      }
    }
  }, [startLivenessLoop, stopCamera]);

  useEffect(() => {
    mountedRef.current = true;
    if (isMobilePhone) {
      void startCamera();
    }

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
  }, [isMobilePhone, startCamera, stopCamera]);

  useEffect(() => {
    if (!isMobilePhone || step === 3) return;
    if (lastSpokenStepRef.current === step) return;
    lastSpokenStepRef.current = step;
    speakCurrentText(getScriptForStep(step));
  }, [getScriptForStep, isMobilePhone, speakCurrentText, step]);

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

  const handleModalInteractionUnlock = () => {
    if (isMobilePhone && speechBlockedHint && !hasAutoPlayedOnGestureRef.current && step !== 3) {
      hasAutoPlayedOnGestureRef.current = true;
      setSpeechBlockedHint(false);
      speakCurrentText(getScriptForStep(step));
    }
  };

  const handleConfirmSafeSpace = () => {
    if (!termsAccepted || step !== 2) return;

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

    finishTimerRef.current = window.setTimeout(() => {
      finalizeAndEnter();
    }, 6500);

    speakCurrentText(STEP3_THANKYOU_SCRIPT, () => {
      window.setTimeout(() => {
        finalizeAndEnter();
      }, 350);
    });
  };

  const renderKycBadgeChip = () => {
    if (!verifiedBadge) return null;
    if (verifiedBadge.kycBadge === 'verify') {
      return (
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1B4332] border border-[#D4AF37] text-[11.5px] font-extrabold text-[#F7E3A3]">
          <BadgeCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>
            Pi KYC: Verify{verifiedBadge.piUsername ? ` (@${verifiedBadge.piUsername})` : ''}
          </span>
        </div>
      );
    }
    return (
      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF7DF] border border-[#D4AF37] text-[11.5px] font-extrabold text-[#1B4332]">
        <Clock className="w-3.5 h-3.5 text-[#B88D1D]" />
        <span>Pi KYC: Pending (ยืนยันตัวตน 3 มิติถาวรแล้ว)</span>
      </div>
    );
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
              <Smartphone className="w-5 h-5 text-[#D4AF37]" />
            </span>
            <div className="min-w-0">
              <h2
                id="human-first-verified-title"
                className="text-sm sm:text-base font-extrabold text-[#F7E3A3] leading-tight truncate"
              >
                ยืนยันตัวตนครั้งแรก (ทำครั้งเดียวจบ)
              </h2>
              <p className="text-[11px] text-[#FDF2F4]/80 font-medium">
                ประมวลผล 3 มิติเฉพาะในเครื่องมือถือ · Zero-PII 100%
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isMobilePhone && (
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
            )}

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

        {/* Desktop / Tablet Notice (Never opens computer/tablet camera, zero QR codes) */}
        {!isMobilePhone ? (
          <div className="p-6 text-center space-y-4">
            <div className="mx-auto w-14 h-14 rounded-full bg-[#FDF2F4] border-2 border-[#D4AF37] flex items-center justify-center">
              <BellRing className="w-7 h-7 text-[#1B4332]" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-extrabold text-[#1B4332]">
                ไม่ต้องเปิดกล้องคอมพิวเตอร์หรือสแกนซ้ำ
              </h3>
              <p className="text-xs sm:text-sm text-[#1B4332]/85 leading-relaxed">
                การสแกนใบหน้าครั้งแรกทำบนโทรศัพท์มือถือเพียงครั้งเดียว หากคุณยืนยันตัวตนไว้แล้วบนมือถือ สามารถกลับไปกด{' '}
                <strong>“ขออนุมัติปุ่มเดียว (One-Tap Approve)”</strong> เพื่อเข้าสู่ระบบบนเครื่องนี้ได้ทันทีค่ะ
              </p>
            </div>
            {onCloseOptional && (
              <button
                type="button"
                onClick={onCloseOptional}
                className="w-full min-h-[44px] rounded-xl bg-[#1B4332] hover:bg-[#133325] text-[#F7E3A3] border border-[#D4AF37] text-sm font-extrabold cursor-pointer"
              >
                กลับไปหน้าเข้าสู่ระบบแบบกดอนุมัติปุ่มเดียว
              </button>
            )}
          </div>
        ) : (
          <>
            {/* 3-Step Indicator Strip */}
            <div className="px-4 sm:px-6 pt-3.5 pb-2 bg-white/70 border-b border-[#EED0D6]">
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  { id: 1 as const, label: '1. สแกนใบหน้ามือถือ' },
                  { id: 2 as const, label: '2. ข้อกำหนด & สิทธิ์' },
                  { id: 3 as const, label: '3. ผูกบัญชีถาวร' },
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
                  <span>แตะที่นี่เพื่อเปิดเสียงแนะนำจากน้อง Pink Tikky</span>
                </button>
              )}
            </div>

            {/* STEP 1: MOBILE-ONLY ON-DEVICE 3D FACE LIVENESS */}
            {step === 1 && (
              <div className="p-4 sm:p-6 space-y-4">
                <div className="rounded-2xl bg-white/90 border border-[#D4AF37]/65 p-3.5 text-xs sm:text-[13px] leading-relaxed text-[#1B4332] shadow-2xs">
                  <p className="font-semibold">
                    🛡️ ยืนยันความเป็นมนุษย์ 3 มิติบนมือถือเพียงครั้งเดียวจบ — ตรวจสอบเฉพาะในเครื่อง 100% ไม่ส่งภาพขึ้นเซิร์ฟเวอร์ เมื่อผ่านแล้วไม่ต้องสแกนใบหน้าซ้ำอีก
                  </p>
                </div>

                {/* Challenge Chips */}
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

                {/* Mobile Front Camera Viewport */}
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

                  {(cameraStatus === 'initializing' || cameraStatus === 'loading-model') && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-4 text-center bg-[#10291F]/75 text-[#FDF2F4]">
                      <Camera className="w-9 h-9 text-[#D4AF37] animate-pulse" />
                      <p className="text-xs font-bold">
                        {cameraStatus === 'loading-model'
                          ? 'กำลังเตรียมโมเดล Face Mesh 3 มิติ 478 จุดในเครื่องมือถือ...'
                          : 'กำลังเชื่อมต่อกล้องหน้ามือถือ...'}
                      </p>
                    </div>
                  )}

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

                {/* Live Progress Bar */}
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
                </div>
              </div>
            )}

            {/* STEP 2: TERMS & PRIVACY */}
            {step === 2 && (
              <div className="p-4 sm:p-6 space-y-4">
                <div className="rounded-2xl bg-[#E9F5EE] border border-[#D4AF37]/80 px-3.5 py-2.5 space-y-2">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-[#1B4332] shrink-0" />
                    <p className="text-xs sm:text-sm font-extrabold text-[#1B4332]">
                      สแกนยืนยันตัวตนครั้งแรกผ่านแล้ว และปิดกล้องเรียบร้อยค่ะ
                    </p>
                  </div>
                  {verifiedBadge && <div className="pl-7">{renderKycBadgeChip()}</div>}
                </div>

                <div className="rounded-2xl bg-white border border-[#EED0D6] p-4 space-y-3 shadow-2xs">
                  <h3 className="text-sm sm:text-base font-extrabold text-[#1B4332]">
                    ข้อกำหนดการใช้งานและความเป็นส่วนตัว (Zero-PII &amp; 100% Data Ownership)
                  </h3>
                  <ul className="space-y-2 text-xs sm:text-[13px] text-[#1B4332]/90 leading-relaxed">
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#D4AF37] mt-0.5 shrink-0 stroke-[2.8]" />
                      <span>
                        <strong>Zero-PII 100%:</strong> ระบบไม่จัดเก็บและไม่ส่งภาพใบหน้าหรือวิดีโอขึ้นเซิร์ฟเวอร์
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#D4AF37] mt-0.5 shrink-0 stroke-[2.8]" />
                      <span>
                        <strong>ทำครั้งเดียวจบ:</strong> ผูกสถานะ Verified ถาวรกับบัญชีของคุณ เข้าใช้งานครั้งต่อไปได้ทันทีไม่ต้องสแกนใบหน้าซ้ำ
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#D4AF37] mt-0.5 shrink-0 stroke-[2.8]" />
                      <span>
                        <strong>ข้อมูลเป็นของคุณ 100%:</strong> ควบคุม แก้ไข หรือส่งออกข้อมูลของคุณได้ทุกเมื่อตามมาตรฐาน PDPA / GDPR
                      </span>
                    </li>
                  </ul>
                </div>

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

            {/* STEP 3: THANK YOU & PERMANENT VERIFIED */}
            {step === 3 && (
              <div className="p-6 sm:p-8 text-center space-y-4">
                <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-br from-[#FFF7DF] via-[#F7E3A3] to-[#D4AF37] border-2 border-[#1B4332] flex items-center justify-center shadow-lg">
                  <BadgeCheck className="w-9 h-9 text-[#1B4332]" />
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF7DF] border border-[#D4AF37] text-xs font-extrabold text-[#1B4332]">
                      <Sparkles className="w-3.5 h-3.5 text-[#C49B33]" />
                      <span>✓ ยืนยันตัวตนถาวรแล้ว (Verified)</span>
                    </span>
                    {renderKycBadgeChip()}
                  </div>
                  <h3 className="text-lg sm:text-xl font-extrabold text-[#1B4332] pt-1">
                    ยินดีต้อนรับสู่ UniSociety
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
          </>
        )}
      </div>
    </div>
  );
};
