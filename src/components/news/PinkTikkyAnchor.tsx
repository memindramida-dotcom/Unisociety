import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAppLanguage } from '../../context/AppLanguageContext';
import { useNewsAudio } from '../../context/NewsAudioContext';
import { usePinkTikkyNavigator } from '../../context/PinkTikkyNavigatorContext';
import { newsAnchorSpeechEngine } from '../../utils/newsAudioEngine';
import {
  classifyHandsFreeVoiceCommand,
  isPinkTikkyWakePhrase,
  type PinkTikkyWalkDirection,
} from '../../utils/newsVoiceCommands';
import {
  PinkTikky3D,
  type PinkTikkyAnimationMode,
  type PinkTikkyFacingDirection,
} from '../mascot/PinkTikky3D';
import {
  PinkTikkyVoiceEngine,
  resolveDynamicSpeechLang,
} from '../../services/PinkTikkyVoiceEngine';
import { getSharedPinkTikkyBrain } from '../../services/PinkTikkyBrain';
import {
  applyPinkTikkySettingIntent,
  getLangPrefix,
  getNavigationConfirmationText,
  matchPinkTikkyVoiceIntent,
  pinkTikkyVoiceSettings,
  unlockMobileSpeechAutoplay,
  type VoiceLang,
} from '../../services/PinkTikkyVoiceSettings';
import {
  isGoToLegalVoiceCommand,
  isLegalConsentAccepted,
  parseVoiceNavigationCommand,
} from '../../services/PinkTikkyCompanionLifecycle';
import {
  PINK_TIKKY_SCALE_MAX,
  PINK_TIKKY_SCALE_MIN,
  PINK_TIKKY_SCALE_STEP_BUTTON,
  PINK_TIKKY_SCALE_STEP_WHEEL,
  applyVoiceResizeIntent,
  clampPinkTikkyScale,
  getStoredPinkTikkyScale,
  matchVoiceResizeIntent,
  setStoredPinkTikkyScale,
  subscribePinkTikkyScale,
} from '../../utils/pinkTikkyScaleStore';
import {
  clampPinkTikkyPosition,
  evaluateSmartDodge,
} from '../../utils/pinkTikkySmartDodge';
import type { EcosystemPillarId, PopSocialRouteId } from '../../types/popsocial';

const TIKKY_POS_STORAGE_KEY = 'pink_tikky_free_pos_v4';
const BASE_STAGE_PX = 118;

function getRouteConfirmationText(route: PopSocialRouteId, lang: VoiceLang): string {
  const isTh = getLangPrefix(lang) === 'th';
  if (isTh) {
    switch (route) {
      case 'hub':
        return 'กำลังพาไปหน้า PopSocial Hub ให้ค่ะ';
      case 'feed':
        return 'กำลังพาไปหน้าฟีด PopSocial ให้ค่ะ';
      case 'news':
        return 'กำลังพาไปหน้าข่าวคุณภาพให้ค่ะ';
      case 'studio':
        return 'กำลังพาไปหน้า Pop Studio ให้ค่ะ';
      case 'chat':
        return 'กำลังพาไปหน้าแชทและห้องประชุมให้ค่ะ';
      case 'profile':
        return 'กำลังพาไปหน้าโปรไฟล์ของคุณให้ค่ะ';
    }
  }
  switch (route) {
    case 'hub':
      return 'Opening PopSocial Hub now.';
    case 'feed':
      return 'Opening the PopSocial Feed now.';
    case 'news':
      return 'Opening Quality News now.';
    case 'studio':
      return 'Opening Pop Studio now.';
    case 'chat':
      return 'Opening Chat and Meetings now.';
    case 'profile':
      return 'Opening your Profile page now.';
  }
}

export interface PinkTikkyAnchorProps {
  activeScreen?: unknown;
  activeRoute?: unknown;
  onNavigateHome?: () => void;
  onNavigateRoute?: (route: PopSocialRouteId) => void;
  onOpenPillar?: (pillar: EcosystemPillarId) => void;
  onNavigateLegal?: (tab?: 'privacy' | 'terms') => void;
  onCloseGlobalOverlays?: () => boolean;
}

export const PinkTikkyAnchor: React.FC<PinkTikkyAnchorProps> = ({
  activeScreen,
  activeRoute,
  onNavigateHome,
  onNavigateRoute,
  onOpenPillar,
  onNavigateLegal,
  onCloseGlobalOverlays,
}) => {
  const { langMeta } = useAppLanguage();
  const { isPlaying: contextSpeaking } = useNewsAudio();
  const { signLanguageEnabled, toggleSignLanguage } = useAccessibility();
  usePinkTikkyNavigator();

  const [pose, setPose] = useState<PinkTikkyAnimationMode>('idle');
  const [facingDirection, setFacingDirection] = useState<PinkTikkyFacingDirection>('front');
  const [micActive, setMicActive] = useState(false);
  const [engineSpeaking, setEngineSpeaking] = useState(false);
  const [freeRoam, setFreeRoam] = useState(false);
  const [scale, setScale] = useState<number>(() => getStoredPinkTikkyScale());
  const [dodgeMotion, setDodgeMotion] = useState<{
    arcOffsetY: number;
    squashX: number;
    squashY: number;
  }>({ arcOffsetY: 0, squashX: 1, squashY: 1 });

  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    const initialScale = getStoredPinkTikkyScale();
    const initialSize = Math.round(BASE_STAGE_PX * initialScale);
    const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    try {
      const saved = localStorage.getItem(TIKKY_POS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
          return clampPinkTikkyPosition(parsed.x, parsed.y, initialSize, initialSize, vw, vh);
        }
      }
    } catch {
      // ignore
    }
    return clampPinkTikkyPosition(vw - initialSize - 14, vh - initialSize - 110, initialSize, initialSize, vw, vh);
  });

  const anchorRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef(pos);
  posRef.current = pos;

  const scaleRef = useRef(scale);
  scaleRef.current = scale;

  const draggingRef = useRef(false);
  const movedRef = useRef(false);
  const pinchingRef = useRef(false);
  const pinchStartDistRef = useRef(0);
  const pinchStartScaleRef = useRef(scale);
  const lastManualInteractAtRef = useRef(0);
  const lastDodgeAtRef = useRef(0);
  const isDodgingRef = useRef(false);

  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const walkAnimFrameRef = useRef<number | null>(null);
  const dodgeAnimFrameRef = useRef<number | null>(null);
  const poseResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const signLanguageEnabledRef = useRef(signLanguageEnabled);
  signLanguageEnabledRef.current = signLanguageEnabled;
  const anchorVoiceRef = useRef<PinkTikkyVoiceEngine | null>(null);
  if (!anchorVoiceRef.current) {
    anchorVoiceRef.current = new PinkTikkyVoiceEngine({
      lang: resolveDynamicSpeechLang(langMeta.speechLocale),
      handsFreeMode: true,
      bargeInEnabled: true,
      proactiveKeepAlive: true,
    });
  }

  // Dynamically sync Speech-to-Text language with active App Language State (fallback: navigator.language)
  useEffect(() => {
    anchorVoiceRef.current?.setLanguage(resolveDynamicSpeechLang(langMeta.speechLocale));
  }, [langMeta.speechLocale]);

  // Auto-connect phone microphone silently in the background immediately on entry
  // (No popups or buttons required — user can say "หยุด" or tap Pink Tikky anytime to pause)
  useEffect(() => {
    const voice = anchorVoiceRef.current;
    if (!voice) return;
    voice.setLanguage(resolveDynamicSpeechLang(langMeta.speechLocale));
    voice.startBackgroundAutoArm({ proactiveKeepAlive: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getVisualSize = useCallback((targetScale: number = scaleRef.current) => {
    return Math.round(BASE_STAGE_PX * targetScale);
  }, []);

  const clampAndStorePosition = useCallback(
    (x: number, y: number, targetScale: number = scaleRef.current, persist = false) => {
      if (typeof window === 'undefined') return { x, y };
      const size = getVisualSize(targetScale);
      const clamped = clampPinkTikkyPosition(x, y, size, size, window.innerWidth, window.innerHeight);
      setPos(clamped);
      posRef.current = clamped;
      if (persist) {
        try {
          localStorage.setItem(TIKKY_POS_STORAGE_KEY, JSON.stringify(clamped));
        } catch {
          // ignore
        }
      }
      return clamped;
    },
    [getVisualSize]
  );

  // Sync scale from Single Source of Truth store (Pinch, Wheel, +/- buttons, and Voice commands everywhere)
  useEffect(() => {
    const unsubscribe = subscribePinkTikkyScale((nextScale) => {
      scaleRef.current = nextScale;
      setScale(nextScale);
      // Re-clamp position so Pink Tikky never overflows viewport even at 2.8x
      if (typeof window !== 'undefined') {
        const size = Math.round(BASE_STAGE_PX * nextScale);
        const clamped = clampPinkTikkyPosition(
          posRef.current.x,
          posRef.current.y,
          size,
          size,
          window.innerWidth,
          window.innerHeight
        );
        if (clamped.x !== posRef.current.x || clamped.y !== posRef.current.y) {
          setPos(clamped);
          posRef.current = clamped;
        }
      }
    });
    return unsubscribe;
  }, []);

  // Re-clamp on viewport resize
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      clampAndStorePosition(posRef.current.x, posRef.current.y, scaleRef.current, false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [clampAndStorePosition]);

  const triggerTemporaryPose = useCallback((nextPose: PinkTikkyAnimationMode, durationMs = 2400) => {
    if (poseResetTimerRef.current) {
      clearTimeout(poseResetTimerRef.current);
      poseResetTimerRef.current = null;
    }
    setPose(nextPose);
    poseResetTimerRef.current = setTimeout(() => {
      setPose('idle');
      setFacingDirection('front');
      poseResetTimerRef.current = null;
    }, durationMs);
  }, []);

  const stopWalkingAnimation = useCallback(() => {
    if (walkAnimFrameRef.current !== null) {
      cancelAnimationFrame(walkAnimFrameRef.current);
      walkAnimFrameRef.current = null;
    }
  }, []);

  const stopDodgeAnimation = useCallback(() => {
    if (dodgeAnimFrameRef.current !== null) {
      cancelAnimationFrame(dodgeAnimFrameRef.current);
      dodgeAnimFrameRef.current = null;
    }
    isDodgingRef.current = false;
    setDodgeMotion({ arcOffsetY: 0, squashX: 1, squashY: 1 });
  }, []);

  /**
   * Spring Parabolic Hop Animation for Smart Auto-Dodge:
   * 1) Anticipation crouch (0%–18%)
   * 2) Parabolic jump arc with stretch & leg-tuck (18%–82%)
   * 3) Soft elastic landing squash settling smoothly to idle (82%–100%)
   */
  const hopToPosition = useCallback(
    (targetX: number, targetY: number) => {
      if (typeof window === 'undefined') return;
      stopWalkingAnimation();
      stopDodgeAnimation();
      if (poseResetTimerRef.current) {
        clearTimeout(poseResetTimerRef.current);
        poseResetTimerRef.current = null;
      }

      const size = getVisualSize();
      const clamped = clampPinkTikkyPosition(
        targetX,
        targetY,
        size,
        size,
        window.innerWidth,
        window.innerHeight
      );
      const startX = posRef.current.x;
      const startY = posRef.current.y;
      const dx = clamped.x - startX;
      const dy = clamped.y - startY;
      const distance = Math.hypot(dx, dy);
      if (distance < 18) return;

      isDodgingRef.current = true;
      lastDodgeAtRef.current = performance.now();
      if (Math.abs(dx) > 14) {
        setFacingDirection(dx < 0 ? 'left' : 'right');
      } else {
        setFacingDirection('front');
      }
      setPose('jump');

      const hopHeightPx = Math.min(76, Math.max(40, distance * 0.28));
      const durationMs = Math.min(760, Math.max(520, 460 + distance * 0.65));
      const startTime = performance.now();

      const animateHop = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs);

        if (t < 0.18) {
          // Phase 1: Anticipation knee-bend crouch
          const crouch = Math.sin((t / 0.18) * (Math.PI / 2));
          setDodgeMotion({
            arcOffsetY: crouch * 3,
            squashX: 1 + crouch * 0.09,
            squashY: 1 - crouch * 0.1,
          });
        } else if (t < 0.82) {
          // Phase 2: Parabolic spring jump arc across screen
          const airT = (t - 0.18) / 0.64;
          const eased = 1 - Math.pow(1 - airT, 2.2);
          const nextPos = {
            x: Math.round(startX + dx * eased),
            y: Math.round(startY + dy * eased),
          };
          setPos(nextPos);
          posRef.current = nextPos;

          const arcSin = Math.sin(airT * Math.PI);
          setDodgeMotion({
            arcOffsetY: -arcSin * hopHeightPx,
            squashX: 1 - arcSin * 0.06,
            squashY: 1 + arcSin * 0.08,
          });
        } else {
          // Phase 3: Soft elastic landing settle
          const landT = (t - 0.82) / 0.18;
          const bounce = Math.sin(landT * Math.PI);
          setPos(clamped);
          posRef.current = clamped;
          setDodgeMotion({
            arcOffsetY: bounce * 2.5,
            squashX: 1 + bounce * 0.075,
            squashY: 1 - bounce * 0.085,
          });
        }

        if (t < 1) {
          dodgeAnimFrameRef.current = requestAnimationFrame(animateHop);
        } else {
          dodgeAnimFrameRef.current = null;
          isDodgingRef.current = false;
          setDodgeMotion({ arcOffsetY: 0, squashX: 1, squashY: 1 });
          setPose('idle');
          setFacingDirection('front');
          try {
            localStorage.setItem(TIKKY_POS_STORAGE_KEY, JSON.stringify(clamped));
          } catch {
            // ignore
          }
        }
      };

      dodgeAnimFrameRef.current = requestAnimationFrame(animateHop);
    },
    [getVisualSize, stopDodgeAnimation, stopWalkingAnimation]
  );

  // Smart Auto-Dodge evaluator (respects active drag/pinch/walk & generous cooldown)
  const runSmartDodgeCheck = useCallback(
    (priorityPoint?: { x: number; y: number } | null) => {
      if (typeof window === 'undefined') return;
      if (draggingRef.current || pinchingRef.current || isDodgingRef.current || walkAnimFrameRef.current !== null) {
        return;
      }
      const now = performance.now();
      if (!priorityPoint && now - lastManualInteractAtRef.current < 2400) return;
      if (now - lastDodgeAtRef.current < 1500) return;

      const size = getVisualSize();
      const decision = evaluateSmartDodge(posRef.current.x, posRef.current.y, size, size, {
        priorityPoint,
      });

      if (decision.shouldDodge) {
        hopToPosition(decision.targetX, decision.targetY);
      }
    },
    [getVisualSize, hopToPosition]
  );

  // Trigger Smart Auto-Dodge cleanly on screen/route change, scale change, focusin, and settled scroll
  useEffect(() => {
    const timer = window.setTimeout(() => runSmartDodgeCheck(), 360);
    return () => window.clearTimeout(timer);
  }, [activeScreen, activeRoute, scale, runSmartDodgeCheck]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let scrollTimer: ReturnType<typeof setTimeout> | null = null;

    const handleScroll = () => {
      if (scrollTimer) clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        runSmartDodgeCheck();
      }, 420);
    };

    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target || target.closest('[data-pink-tikky-root="true"]')) return;
      const rect = target.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        runSmartDodgeCheck({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
      }
    };

    const periodicTimer = window.setInterval(() => {
      runSmartDodgeCheck();
    }, 2200);

    window.addEventListener('scroll', handleScroll, { passive: true, capture: true });
    document.addEventListener('focusin', handleFocusIn, true);
    return () => {
      if (scrollTimer) clearTimeout(scrollTimer);
      window.clearInterval(periodicTimer);
      window.removeEventListener('scroll', handleScroll, true);
      document.removeEventListener('focusin', handleFocusIn, true);
    };
  }, [runSmartDodgeCheck]);

  // 2-Finger Pinch-to-Zoom (Touch) + Desktop Mouse Wheel Zoom directly on Pink Tikky
  useEffect(() => {
    const el = anchorRef.current;
    if (!el) return;

    const getTouchDistance = (touches: TouchList): number => {
      const dx = touches[0].clientX - touches[1].clientX;
      const dy = touches[0].clientY - touches[1].clientY;
      return Math.hypot(dx, dy);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        pinchingRef.current = true;
        draggingRef.current = false;
        movedRef.current = true;
        setFreeRoam(false);
        stopWalkingAnimation();
        stopDodgeAnimation();
        pinchStartDistRef.current = Math.max(12, getTouchDistance(e.touches));
        pinchStartScaleRef.current = scaleRef.current;
        lastManualInteractAtRef.current = performance.now();
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (pinchingRef.current && e.touches.length === 2) {
        e.preventDefault();
        const currentDist = getTouchDistance(e.touches);
        const ratio = currentDist / Math.max(12, pinchStartDistRef.current);
        const nextScale = clampPinkTikkyScale(pinchStartScaleRef.current * ratio);
        setStoredPinkTikkyScale(nextScale, { persist: false, source: 'pinch' });
        lastManualInteractAtRef.current = performance.now();
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (pinchingRef.current && e.touches.length < 2) {
        pinchingRef.current = false;
        lastManualInteractAtRef.current = performance.now();
        // Persist final pinch scale to localStorage (Single Source of Truth)
        setStoredPinkTikkyScale(scaleRef.current, { persist: true, source: 'pinch' });
        window.setTimeout(() => runSmartDodgeCheck(), 650);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY < 0 ? PINK_TIKKY_SCALE_STEP_WHEEL : -PINK_TIKKY_SCALE_STEP_WHEEL;
      const nextScale = clampPinkTikkyScale(scaleRef.current + delta);
      lastManualInteractAtRef.current = performance.now();
      setStoredPinkTikkyScale(nextScale, { persist: true, source: 'wheel' });
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('wheel', onWheel);
    };
  }, [runSmartDodgeCheck, stopDodgeAnimation, stopWalkingAnimation]);

  // เดินย้ายตำแหน่งบนหน้าจออย่างนุ่มนวลพร้อมหันซ้าย/ขวาตามทิศเดิน
  const walkToPosition = useCallback(
    (targetX: number, targetY: number, mode: 'walk' | 'run' = 'walk') => {
      if (typeof window === 'undefined') return;
      stopWalkingAnimation();
      stopDodgeAnimation();
      if (poseResetTimerRef.current) {
        clearTimeout(poseResetTimerRef.current);
        poseResetTimerRef.current = null;
      }

      const size = getVisualSize();
      const clamped = clampPinkTikkyPosition(
        targetX,
        targetY,
        size,
        size,
        window.innerWidth,
        window.innerHeight
      );
      const startX = posRef.current.x;
      const startY = posRef.current.y;
      const dx = clamped.x - startX;
      const dy = clamped.y - startY;
      const distance = Math.hypot(dx, dy);

      if (distance < 8) {
        triggerTemporaryPose(mode, 1800);
        return;
      }

      if (Math.abs(dx) > 10) {
        setFacingDirection(dx < 0 ? 'left' : 'right');
      } else {
        setFacingDirection('front');
      }
      setPose(mode);

      const speedPxPerSec = mode === 'run' ? 280 : 155;
      const durationMs = Math.min(2400, Math.max(700, (distance / speedPxPerSec) * 1000));
      const startTime = performance.now();

      const step = (now: number) => {
        const progress = Math.min(1, (now - startTime) / durationMs);
        const eased = -(Math.cos(Math.PI * progress) - 1) / 2;
        const nextPos = {
          x: Math.round(startX + dx * eased),
          y: Math.round(startY + dy * eased),
        };
        setPos(nextPos);
        posRef.current = nextPos;

        if (progress < 1) {
          walkAnimFrameRef.current = requestAnimationFrame(step);
        } else {
          walkAnimFrameRef.current = null;
          setPose('idle');
          setFacingDirection('front');
          try {
            localStorage.setItem(TIKKY_POS_STORAGE_KEY, JSON.stringify(nextPos));
          } catch {
            // ignore storage errors
          }
        }
      };

      walkAnimFrameRef.current = requestAnimationFrame(step);
    },
    [getVisualSize, stopDodgeAnimation, stopWalkingAnimation, triggerTemporaryPose]
  );

  const walkByDirection = useCallback(
    (direction: PinkTikkyWalkDirection, mode: 'walk' | 'run' = 'walk') => {
      if (typeof window === 'undefined') return;
      const cur = posRef.current;
      const size = getVisualSize();
      const stepX = Math.min(240, Math.max(120, Math.round(window.innerWidth * 0.24)));
      const stepY = Math.min(190, Math.max(110, Math.round(window.innerHeight * 0.2)));

      if (direction === 'left') {
        walkToPosition(cur.x - stepX, cur.y, mode);
      } else if (direction === 'right') {
        walkToPosition(cur.x + stepX, cur.y, mode);
      } else if (direction === 'up') {
        walkToPosition(cur.x, cur.y - stepY, mode);
      } else if (direction === 'down') {
        walkToPosition(cur.x, cur.y + stepY, mode);
      } else {
        const isRightSide = cur.x > window.innerWidth / 2;
        hopToPosition(isRightSide ? 18 : window.innerWidth - size - 18, cur.y);
      }
    },
    [getVisualSize, hopToPosition, walkToPosition]
  );

  // โหมดเดินอิสระ (Free Roam) เมื่อผู้ใช้สั่ง "เดินอิสระ"
  useEffect(() => {
    if (!freeRoam || typeof window === 'undefined') return;
    const stroll = () => {
      if (draggingRef.current || pinchingRef.current) return;
      const size = getVisualSize();
      const randX = 16 + Math.random() * Math.max(80, window.innerWidth - size - 32);
      const randY = 84 + Math.random() * Math.max(80, window.innerHeight - size - 140);
      walkToPosition(randX, randY, 'walk');
    };
    stroll();
    const timer = setInterval(stroll, 4800);
    return () => {
      clearInterval(timer);
      stopWalkingAnimation();
    };
  }, [freeRoam, getVisualSize, walkToPosition, stopWalkingAnimation]);

  // ซิงก์สถานะเสียงพูดเข้ากับตัวน้อง
  useEffect(() => {
    const timer = setInterval(() => {
      const sysSpeaking =
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        window.speechSynthesis.speaking;
      const anchorSpeaking = Boolean((newsAnchorSpeechEngine as any)?.isSpeaking?.());
      setEngineSpeaking(Boolean(sysSpeaking || anchorSpeaking || anchorVoiceRef.current?.isSpeaking));
    }, 140);
    return () => clearInterval(timer);
  }, []);

  const isSpeakingNow = Boolean(contextSpeaking || engineSpeaking);

  // ระบบสนทนาเสียงทุกภาษา + นำทางครบทุกหน้า + ย่อขยาย 0.6x–2.8x + เดิน/ขยับแขนขา + Barge-in
  useEffect(() => {
    const voice = anchorVoiceRef.current;
    if (!voice) return;

    voice.setCallbacks({
      onStateChange: (snapshot) => {
        setMicActive(!snapshot.manualMuted && snapshot.isListening);
      },
      onSleepCommandDetected: () => {
        setMicActive(false);
        setFreeRoam(false);
        stopWalkingAnimation();
        stopDodgeAnimation();
        triggerTemporaryPose('wave', 1800);
      },
      onBargeInDetected: () => {
        triggerTemporaryPose('wave', 1400);
      },
      onTranscriptReady: async (transcript, handsBusyContext) => {
        const lower = transcript.toLowerCase();
        const activeLang = pinkTikkyVoiceSettings.getSettings().lang;
        const isTh = getLangPrefix(activeLang) === 'th';

        // 0. Multimodal Front-Camera Seeing-the-User & Lip-Reading Voice Trigger
        if (
          /(เปิดกล้องดูฉัน|ดูฉันหน่อย|มองดูฉัน|อ่านปาก|อ่านริมฝีปาก|เปิดภาษามือ|see\s*me|look\s*at\s*me|read\s*my\s*lips|lip\s*read)/i.test(
            lower
          )
        ) {
          triggerTemporaryPose('wave', 2200);
          if (!signLanguageEnabledRef.current) {
            toggleSignLanguage();
          }
          if (typeof window !== 'undefined') {
            window.setTimeout(() => {
              window.dispatchEvent(
                new CustomEvent('pink-tikky-vision-trigger', {
                  detail: { mode: /อ่านปาก|lip/i.test(lower) ? 'lip_read' : 'see_user' },
                })
              );
            }, 180);
          }
          voice.speak(
            isTh
              ? 'เปิดกล้องช่วยมองและอ่านปากให้แล้วค่ะ มองกล้องหรือขยับปากได้เลยนะคะ'
              : 'Front camera vision and lip-reading assist is now open. Look at the camera anytime.',
            activeLang
          );
          return;
        }

        // 1. Stage 1 consent quick-reply
        if (!isLegalConsentAccepted() && isGoToLegalVoiceCommand(transcript)) {
          voice.muteAndStopAll();
          setMicActive(false);
          onNavigateLegal?.('privacy');
          return;
        }

        // 2. Unified Voice Resize (Single Source of Truth 0.6x–2.8x + localStorage)
        const resizeIntent = matchVoiceResizeIntent(transcript);
        if (resizeIntent) {
          const { speechConfirmation } = applyVoiceResizeIntent(resizeIntent, isTh);
          triggerTemporaryPose('wave', 1800);
          voice.speak(speechConfirmation, activeLang);
          return;
        }

        // 3. ขยับแขน / ขยับขา / เดินเล่นเฉพาะจุด
        if (/(ขยับแขน|แกว่งแขน|ยกแขน|โบกมือ|move\s*arms?|wave\s*arms?)/i.test(lower)) {
          triggerTemporaryPose('wave', 2600);
          voice.speak(
            isTh ? 'Pink Tikky โบกมือและขยับแขนทักทายแล้วค่ะ' : 'Pink Tikky is waving and moving arms!',
            activeLang
          );
          return;
        }
        if (/(ขยับขา|ยกขา|ก้าวขา|ย่ำเท้า|move\s*legs?|kick\s*legs?)/i.test(lower)) {
          triggerTemporaryPose('dance', 2600);
          voice.speak(
            isTh ? 'Pink Tikky ขยับขาและก้าวเท้าโชว์แล้วค่ะ' : 'Pink Tikky is moving legs and stepping!',
            activeLang
          );
          return;
        }

        // 4. Global Flexible Voice Settings & Stop Intents
        const voiceIntent = matchPinkTikkyVoiceIntent(transcript);
        if (voiceIntent) {
          if (voiceIntent.type === 'STOP_CONVERSATION') {
            setFreeRoam(false);
            stopWalkingAnimation();
            stopDodgeAnimation();
            voice.stopConversationWithFarewell(transcript);
            return;
          }
          if (voiceIntent.type !== 'NAVIGATE') {
            triggerTemporaryPose('wave', 2000);
            const applied = applyPinkTikkySettingIntent(voiceIntent);
            if (applied && applied.shouldSpeak) {
              voice.speak(applied.confirmationText, applied.nextSettings.lang);
            }
            return;
          }
        }

        // 5. Full Original UniSociety & PopSocial Voice Navigator (0 ms instant navigation!)
        const classified = classifyHandsFreeVoiceCommand(transcript);

        if (classified.intent === 'NAV_ROUTE' && classified.targetRoute) {
          triggerTemporaryPose('wave', 2000);
          if (isLegalConsentAccepted()) {
            voice.speak(getRouteConfirmationText(classified.targetRoute, activeLang), activeLang);
          }
          onNavigateRoute?.(classified.targetRoute);
          return;
        }
        if (classified.intent === 'NAV_PILLAR' && classified.targetPillar) {
          triggerTemporaryPose('wave', 2000);
          if (isLegalConsentAccepted()) {
            voice.speak(getNavigationConfirmationText(classified.targetPillar, activeLang), activeLang);
          }
          onOpenPillar?.(classified.targetPillar);
          return;
        }
        if (classified.intent === 'NAV_LEGAL') {
          triggerTemporaryPose('wave', 2000);
          voice.speak(getNavigationConfirmationText('legal', activeLang), activeLang);
          onNavigateLegal?.(classified.targetLegalTab || 'privacy');
          return;
        }
        if (classified.intent === 'NAV_HOME' || classified.intent === 'NAV_BACK') {
          triggerTemporaryPose('wave', 2000);
          voice.speak(getNavigationConfirmationText('home', activeLang), activeLang);
          onNavigateHome?.();
          return;
        }
        if (voiceIntent?.type === 'NAVIGATE') {
          triggerTemporaryPose('wave', 2000);
          const confirmSpeech = getNavigationConfirmationText(voiceIntent.target, activeLang);
          if (voiceIntent.target === 'legal') {
            voice.speak(confirmSpeech, activeLang);
            onNavigateLegal?.('privacy');
            return;
          }
          if (voiceIntent.target === 'home') {
            voice.speak(confirmSpeech, activeLang);
            onNavigateHome?.();
            return;
          }
          if (isLegalConsentAccepted()) {
            voice.speak(confirmSpeech, activeLang);
          }
          onOpenPillar?.(voiceIntent.target);
          return;
        }
        if (classified.intent === 'CLOSE_MODAL') {
          onCloseGlobalOverlays?.();
          voice.speak(isTh ? 'ปิดหน้าต่างให้เรียบร้อยแล้วค่ะ' : 'Closed the window for you.', activeLang);
          return;
        }
        if (classified.intent === 'SCROLL_NEXT') {
          window.scrollBy({ top: 420, behavior: 'smooth' });
          return;
        }
        if (classified.intent === 'SCROLL_PREV') {
          window.scrollBy({ top: -420, behavior: 'smooth' });
          return;
        }

        // 6. Fallback Resize handler from classifier
        if (classified.intent === 'RESIZE_TIKKY') {
          const fallbackKind =
            classified.resizeAction === 'bigger'
              ? 'bigger'
              : classified.resizeAction === 'smaller'
                ? 'smaller'
                : 'normal';
          const { speechConfirmation } = applyVoiceResizeIntent({ kind: fallbackKind }, isTh);
          triggerTemporaryPose('wave', 1800);
          voice.speak(speechConfirmation, activeLang);
          return;
        }

        // 7. Walking & Free-Roam Controls
        if (classified.intent === 'TOGGLE_FREE_ROAM') {
          const enable = Boolean(classified.freeRoamEnabled);
          setFreeRoam(enable);
          if (!enable) {
            stopWalkingAnimation();
            setPose('idle');
            setFacingDirection('front');
          }
          voice.speak(
            enable
              ? isTh
                ? 'ได้ค่ะ Pink Tikky จะเดินเล่นบนหน้าจอให้ดูนะคะ'
                : 'Sure! Pink Tikky will stroll around the screen.'
              : isTh
                ? 'รับทราบค่ะ Pink Tikky หยุดเดินอยู่กับที่แล้วค่ะ'
                : 'Got it, Pink Tikky stopped walking.',
            activeLang
          );
          return;
        }
        if (classified.intent === 'WALK_DIRECTION' && classified.walkDirection) {
          setFreeRoam(false);
          walkByDirection(classified.walkDirection, 'walk');
          voice.speak(
            isTh ? 'กำลังย้ายไปให้เลยค่ะ' : 'Moving over there right now!',
            activeLang
          );
          return;
        }
        if (classified.intent === 'RESET_POSITION') {
          setFreeRoam(false);
          const size = getVisualSize();
          walkToPosition(
            Math.max(12, window.innerWidth - size - 14),
            Math.max(80, window.innerHeight - size - 110),
            'walk'
          );
          voice.speak(isTh ? 'Pink Tikky เดินกลับมุมเดิมแล้วค่ะ' : 'Walking back to the corner!', activeLang);
          return;
        }

        // 8. Playful Poses (Walk, Run, Dance, Jump, Spin, Clap, Laugh, Heart, Kiss)
        if (classified.intent === 'GREET_OR_PLAYFUL' && classified.playfulAction) {
          const act = classified.playfulAction;
          if (act === 'walk' || act === 'run') {
            const cur = posRef.current;
            const goLeft = cur.x > window.innerWidth / 2;
            walkByDirection(goLeft ? 'left' : 'right', act);
            voice.speak(
              act === 'run'
                ? isTh
                  ? 'Pink Tikky วิ่งโชว์เลยค่ะ!'
                  : 'Pink Tikky is running!'
                : isTh
                  ? 'Pink Tikky เดินเล่นให้ดูแล้วค่ะ'
                  : 'Pink Tikky is taking a walk!',
              activeLang
            );
            return;
          }
          const animMode: PinkTikkyAnimationMode =
            act === 'wave-laugh' ? 'laugh' : (act as PinkTikkyAnimationMode);
          triggerTemporaryPose(animMode, 2600);
          if (isPinkTikkyWakePhrase(transcript) || /^(สวัสดี|หวัดดี|hello|hi|hey)/i.test(lower)) {
            voice.speak(
              isTh
                ? 'สวัสดีค่ะ Pink Tikky พร้อมดูแลแล้วค่ะ อยากให้พาไปหน้าไหนบอกได้เลยนะคะ'
                : 'Hello! Pink Tikky is ready to help. Where would you like to go?',
              activeLang
            );
          }
          return;
        }

        // 9. Voice GPS Co-Pilot Command
        const gpsCmd = parseVoiceNavigationCommand(transcript);
        if (gpsCmd) {
          triggerTemporaryPose('wave', 2200);
          voice.speak(gpsCmd.spokenConfirmation);
          return;
        }

        // 10. Open Q&A / Global Multilingual AI Conversation (Fast Flash-Lite!)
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

        voice.speak(result.reply, result.detectedLang);
      },
    });
  }, [
    getVisualSize,
    onCloseGlobalOverlays,
    onNavigateHome,
    onNavigateLegal,
    onNavigateRoute,
    onOpenPillar,
    stopDodgeAnimation,
    stopWalkingAnimation,
    toggleSignLanguage,
    triggerTemporaryPose,
    walkByDirection,
    walkToPosition,
  ]);

  // Tap Pink Tikky anytime to start hands-free AI voice conversation (PinkTikkyBrain) or pause when already active
  const handleToggleAnchorMic = useCallback(() => {
    const voice = anchorVoiceRef.current;
    if (!voice) return;

    // Unlock mobile browser speechSynthesis autoplay right inside this direct user tap
    unlockMobileSpeechAutoplay();
    newsAnchorSpeechEngine.unlockMobileAudio();

    const snapshot = voice.getSnapshot();
    const isActivelyRunning = Boolean(micActive || snapshot.isListening || voice.isSpeaking);

    if (isActivelyRunning) {
      voice.muteAndStopAll();
      setMicActive(false);
      return;
    }

    const activeSpeechLocale = resolveDynamicSpeechLang(langMeta.speechLocale);
    const isTh = activeSpeechLocale.toLowerCase().startsWith('th');
    const tapGreeting = isTh
      ? 'สวัสดีค่ะ พิงค์ ทิกกี้พร้อมช่วยแล้วค่ะ แตะเลือกเมนูหรือพิมพ์คุยกับพิงค์ได้เลยนะคะ'
      : 'Hi! Pink Tikky is ready to help. Tap a shortcut or type to chat with me!';

    const triggerVoiceWaveFallback = () => {
      triggerTemporaryPose('wave', 2200);
      voice.speak(tapGreeting, activeSpeechLocale, {
        ignoreMute: true,
        suppressKeepAlive: true,
      });
    };

    if (!voice.isSupported()) {
      triggerVoiceWaveFallback();
      return;
    }

    voice.setLanguage(activeSpeechLocale);
    const started = voice.startManualMic({ handsFreeMode: true, proactiveKeepAlive: true });
    if (started) {
      setMicActive(true);
      triggerTemporaryPose('wave', 1800);
    } else {
      triggerVoiceWaveFallback();
    }
  }, [langMeta.speechLocale, micActive, triggerTemporaryPose]);

  useEffect(() => {
    return () => {
      stopWalkingAnimation();
      stopDodgeAnimation();
      if (poseResetTimerRef.current) {
        clearTimeout(poseResetTimerRef.current);
      }
      anchorVoiceRef.current?.dispose();
    };
  }, [stopDodgeAnimation, stopWalkingAnimation]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Skip single-finger drag if user is interacting with +/- zoom controls or pinching with 2 fingers
    if ((e.target as HTMLElement).closest('[data-pink-tikky-zoom-btn="true"]')) return;
    if (pinchingRef.current) return;

    draggingRef.current = true;
    movedRef.current = false;
    setFreeRoam(false);
    stopWalkingAnimation();
    stopDodgeAnimation();
    lastManualInteractAtRef.current = performance.now();
    dragOffsetRef.current = {
      x: e.clientX - posRef.current.x,
      y: e.clientY - posRef.current.y,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture issues on multi-touch
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || pinchingRef.current) return;
    const size = getVisualSize();
    const clamped = clampPinkTikkyPosition(
      e.clientX - dragOffsetRef.current.x,
      e.clientY - dragOffsetRef.current.y,
      size,
      size,
      window.innerWidth,
      window.innerHeight
    );
    if (Math.abs(clamped.x - posRef.current.x) > 4 || Math.abs(clamped.y - posRef.current.y) > 4) {
      movedRef.current = true;
    }
    setPos(clamped);
    posRef.current = clamped;
    lastManualInteractAtRef.current = performance.now();
  };

  const handlePointerUp = () => {
    if (pinchingRef.current) {
      draggingRef.current = false;
      return;
    }
    if (!draggingRef.current) return;
    draggingRef.current = false;
    lastManualInteractAtRef.current = performance.now();
    try {
      localStorage.setItem(TIKKY_POS_STORAGE_KEY, JSON.stringify(posRef.current));
    } catch {
      // ignore
    }

    // แตะที่ตัวน้อง (โดยไม่ได้ลากหรือจีบนิ้ว) = เปิด/ปิดไมค์รับเสียงทันทีแบบ Synchronous
    if (!movedRef.current) {
      handleToggleAnchorMic();
    }
  };

  const handleZoomStep = (delta: number, e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    lastManualInteractAtRef.current = performance.now();
    setStoredPinkTikkyScale(scaleRef.current + delta, { persist: true, source: 'button' });
  };

  return (
    <div
      ref={anchorRef}
      data-pink-tikky-root="true"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      style={{
        position: 'fixed',
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        zIndex: 9999,
        touchAction: 'none',
      }}
      className="group select-none cursor-grab active:cursor-grabbing"
      aria-label="Pink Tikky"
    >
      {/* ตัวน้องลอยอิสระ 100% ไม่มีฐานวงกลมและไม่มีแผงปุ่ม 3 ปุ่มใต้ขา */}
      <div className="relative flex items-center justify-center">
        <PinkTikky3D
          initialAnimation={pose}
          facingDirection={facingDirection}
          isSpeaking={isSpeakingNow}
          scale={scale}
          dodgeArcOffsetY={dodgeMotion.arcOffsetY}
          dodgeSquashX={dodgeMotion.squashX}
          dodgeSquashY={dodgeMotion.squashY}
          showControls={false}
          showPedestal={false}
          interactiveCamera={false}
          backgroundColor={null}
        />

        {/* ปุ่ม +/- ขนาดกะทัดรัดสำหรับคอมพิวเตอร์ (ซ่อนแนบเนียน แสดงเฉพาะตอนโฮเวอร์หรือโฟกัส) */}
        <div className="absolute -top-2 -right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
          <button
            type="button"
            data-pink-tikky-zoom-btn="true"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => handleZoomStep(-PINK_TIKKY_SCALE_STEP_BUTTON, e)}
            disabled={scale <= PINK_TIKKY_SCALE_MIN + 0.01}
            aria-label="ย่อขนาด Pink Tikky"
            title="ย่อขนาด (หรือใช้ล้อเมาส์ / จีบนิ้ว)"
            className="w-6 h-6 rounded-full bg-white/90 hover:bg-pink-50 text-[#B83268] border border-pink-200 shadow-sm flex items-center justify-center cursor-pointer disabled:opacity-40"
          >
            <Minus className="w-3 h-3" />
          </button>
          <button
            type="button"
            data-pink-tikky-zoom-btn="true"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => handleZoomStep(PINK_TIKKY_SCALE_STEP_BUTTON, e)}
            disabled={scale >= PINK_TIKKY_SCALE_MAX - 0.01}
            aria-label="ขยายขนาด Pink Tikky"
            title="ขยายขนาด (หรือใช้ล้อเมาส์ / จีบนิ้ว)"
            className="w-6 h-6 rounded-full bg-white/90 hover:bg-pink-50 text-[#B83268] border border-pink-200 shadow-sm flex items-center justify-center cursor-pointer disabled:opacity-40"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>

        {micActive && (
          <span
            className="pointer-events-none absolute -top-1 -left-1 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-white animate-ping"
            title="Pink Tikky กำลังรับฟังคำสั่งเสียง"
          />
        )}
      </div>
    </div>
  );
};

export default PinkTikkyAnchor;