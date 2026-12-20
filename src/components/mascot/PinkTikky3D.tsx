import React, { useEffect, useRef, useState } from 'react';
import { OFFICIAL_PINK_TIKKY_IMAGE_PATH } from '../../config/pinkTikkyConfig';

export type PinkTikkyAnimationMode =
  | 'walk'
  | 'jump'
  | 'clap'
  | 'wave'
  | 'raise_hand'
  | 'run'
  | 'laugh'
  | 'pout'
  | 'cross_arms'
  | 'hands_on_hips'
  | 'blow_kiss'
  | 'mini_heart'
  | 'idle'
  | 'dance'
  | 'spin'
  | 'turn-back'
  | 'tpose'
  | 'knock_screen'
  | 'sit'
  | 'nod'
  | 'tilt_head';

export type PinkTikkyFacingDirection = 'front' | 'left' | 'right';

/**
 * Future-ready Character Rig Backend Abstraction:
 * Currently powered by `'layered-puppet-2d'` (6-layer CSS clip-path puppet from the
 * authentic Pink Tikky PNG with pixel-aligned eye blink & lip-sync overlays),
 * structured so a rigged `.glb` (Three.js SkinnedMesh) or `.riv` (Rive StateMachine)
 * asset can plug into the exact same `PinkTikkyJointState` kinematic driver later.
 */
export type PinkTikkyRigBackend = 'layered-puppet-2d' | 'glb-three' | 'rive';

export interface PinkTikkyJointState {
  headTiltDeg: number;
  headNodPx: number;
  leftArmDeg: number;
  rightArmDeg: number;
  torsoY: number;
  torsoRotateDeg: number;
  torsoScaleY: number;
  skirtSkewXDeg: number;
  leftLegDeg: number;
  rightLegDeg: number;
  leftLegLiftPx: number;
  rightLegLiftPx: number;
  leftLegScaleY: number;
  rightLegScaleY: number;
  blinkAmount: number;
  mouthClosure: number;
}

export interface PinkTikky3DProps {
  className?: string;
  width?: number | string;
  height?: number | string;
  initialAnimation?: PinkTikkyAnimationMode;
  animationMode?: PinkTikkyAnimationMode;
  facingDirection?: PinkTikkyFacingDirection;
  rigBackend?: PinkTikkyRigBackend;
  rigAssetUrl?: string;
  showRigOverlay?: boolean;
  autoRotate?: boolean;
  showPedestal?: boolean;
  showControls?: boolean;
  interactiveCamera?: boolean;
  backgroundColor?: string | null;
  isSpeaking?: boolean;
  scale?: number;
  /** Spring parabolic hop vertical lift (negative = upward in px) driven by Smart Auto-Dodge */
  dodgeArcOffsetY?: number;
  /** Spring squash-and-stretch horizontal factor driven by Smart Auto-Dodge */
  dodgeSquashX?: number;
  /** Spring squash-and-stretch vertical factor driven by Smart Auto-Dodge */
  dodgeSquashY?: number;
  onClick?: () => void;
}

const FRONT_SPRITE = '/assets/pink-tikky/front_0.png';

const SPIN_FRAMES: ReadonlyArray<string> = [
  '/assets/pink-tikky/front_0.png',
  '/assets/pink-tikky/front_right_45.png',
  '/assets/pink-tikky/right_90.png',
  '/assets/pink-tikky/left_270.png',
  '/assets/pink-tikky/front_left_315.png',
];

// Pixel-verified anatomical clip-path polygons for 420x420 front_0.png (100% original design preserved)
const LAYER_CLIP = {
  // Legs cleanly detached from the leftover gray bottom disc (y=96.5%..99%)
  leftLeg: 'polygon(30% 78.5%, 49.6% 78.5%, 49.6% 96.1%, 30% 96.1%)',
  rightLeg: 'polygon(50.4% 78.5%, 70% 78.5%, 70% 96.1%, 50.4% 96.1%)',
  // Viewer's left raised waving paw pivoting at left shoulder joint (36.5% 55%)
  leftArm: 'polygon(14% 37%, 29.8% 38%, 35.5% 49.5%, 38.5% 54.5%, 38.5% 63.5%, 14% 63.5%)',
  // Viewer's right arm pivoting at right shoulder joint (62% 54.5%)
  rightArm: 'polygon(60.5% 50%, 80% 50%, 80% 73%, 68.5% 73%, 61% 62.5%)',
  // Blouse, badge, straps & ruffled pleated skirt covering shoulder/hip seams seamlessly
  torsoSkirt:
    'polygon(34.5% 48.5%, 63.5% 48.5%, 64% 61.5%, 72.5% 69.5%, 75.5% 78.5%, 68.5% 82.8%, 31% 82.8%, 23.5% 78.5%, 29% 68%, 35% 60.5%)',
  // Full tiger head, ears, stripes, bow & cheeks (curves cleanly around left raised paw)
  head: 'polygon(19% 0%, 85% 0%, 85% 48%, 68% 51.5%, 50% 52.5%, 34.5% 51%, 31.2% 45.5%, 28.5% 39.5%, 19% 36%)',
  // Side-view turnaround layers (upper body + detached feet, trimming gray ground pedestal)
  sideUpper: 'polygon(0% 0%, 100% 0%, 100% 82.5%, 0% 82.5%)',
  sideLeftFoot: 'polygon(26% 80%, 50.5% 80%, 50.5% 95.8%, 26% 95.8%)',
  sideRightFoot: 'polygon(49.5% 80%, 74% 80%, 74% 95.8%, 49.5% 95.8%)',
} as const;

const BASE_STAGE_PX = 118;

export const PinkTikky3D: React.FC<PinkTikky3DProps> = ({
  className = '',
  initialAnimation = 'idle',
  animationMode,
  facingDirection = 'front',
  isSpeaking = false,
  scale = 1.2,
  dodgeArcOffsetY = 0,
  dodgeSquashX = 1,
  dodgeSquashY = 1,
  onClick,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const activePose = animationMode ?? initialAnimation;

  const [isTalking, setIsTalking] = useState(false);
  const [blinkAmount, setBlinkAmount] = useState(0);
  const [motionTime, setMotionTime] = useState(0);

  // Real-time syllable cadence pulse received from PinkTikkyVoiceEngine (`onboundary` / `onstart` / `onend`)
  const speechPulseRef = useRef<{ lastPulseAt: number; intensity: number; rate: number }>({
    lastPulseAt: 0,
    intensity: 0.75,
    rate: 1.05,
  });

  // 1. Listen for real-time lip-sync boundary pulses from PinkTikkyVoiceEngine
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onLipPulse = (event: Event) => {
      const custom = event as CustomEvent<{
        phase?: 'start' | 'boundary' | 'end';
        intensity?: number;
        rate?: number;
      }>;
      const detail = custom.detail;
      if (!detail) return;
      if (detail.phase === 'end') {
        speechPulseRef.current.intensity = 0;
        setIsTalking(false);
        return;
      }
      speechPulseRef.current = {
        lastPulseAt: performance.now(),
        intensity: typeof detail.intensity === 'number' ? detail.intensity : 0.85,
        rate: typeof detail.rate === 'number' ? detail.rate : 1.05,
      };
      setIsTalking(true);
    };

    window.addEventListener('pink-tikky-lip-pulse', onLipPulse);
    return () => window.removeEventListener('pink-tikky-lip-pulse', onLipPulse);
  }, []);

  // 2. Keep speaking state synced with prop + Web Speech API
  useEffect(() => {
    const syncSpeaking = () => {
      const sysSpeaking =
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        window.speechSynthesis.speaking;
      setIsTalking(Boolean(isSpeaking || sysSpeaking || activePose === 'laugh'));
    };
    syncSpeaking();
    const timer = window.setInterval(syncSpeaking, 120);
    return () => window.clearInterval(timer);
  }, [isSpeaking, activePose]);

  // 3. Organic human-like blinking loop (single & occasional natural double-blink every 2.8–4.8s)
  useEffect(() => {
    let blinkTimeout: ReturnType<typeof setTimeout> | null = null;
    let stepTimers: Array<ReturnType<typeof setTimeout>> = [];
    let cancelled = false;

    const clearSteps = () => {
      stepTimers.forEach((t) => clearTimeout(t));
      stepTimers = [];
    };

    const scheduleBlink = () => {
      if (cancelled) return;
      const nextDelay = 2700 + Math.random() * 2100;
      blinkTimeout = setTimeout(() => {
        if (cancelled) return;
        const doSingleBlink = (offsetMs: number) => {
          stepTimers.push(setTimeout(() => setBlinkAmount(0.55), offsetMs));
          stepTimers.push(setTimeout(() => setBlinkAmount(1), offsetMs + 38));
          stepTimers.push(setTimeout(() => setBlinkAmount(0.45), offsetMs + 128));
          stepTimers.push(setTimeout(() => setBlinkAmount(0), offsetMs + 170));
        };
        doSingleBlink(0);
        // 24% chance of a cute quick double-blink like a real person
        if (Math.random() < 0.24) {
          doSingleBlink(235);
        }
        scheduleBlink();
      }, nextDelay);
    };

    scheduleBlink();
    return () => {
      cancelled = true;
      if (blinkTimeout) clearTimeout(blinkTimeout);
      clearSteps();
    };
  }, []);

  // 4. Smooth 60fps kinematic animation clock
  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setMotionTime((now - start) / 1000);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const handleImageError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (!img.src.includes('front_0.png')) {
      img.src = FRONT_SPRITE;
    } else if (!img.src.includes('727624_2aa3c822.jpg')) {
      img.src = OFFICIAL_PINK_TIKKY_IMAGE_PATH;
    }
  };

  // Pose flags
  const isWalking = activePose === 'walk' || activePose === 'run';
  const isRunning = activePose === 'run';
  const isWaving = activePose === 'wave' || activePose === 'raise_hand' || activePose === 'clap';
  const isDancing = activePose === 'dance';
  const isSpinning = activePose === 'spin';
  const isJumping = activePose === 'jump' || dodgeArcOffsetY < -3;

  // Determine whether to render the 6-layer front puppet or a side turnaround sprite
  const useSideSprite =
    isSpinning ||
    activePose === 'turn-back' ||
    (isWalking && (facingDirection === 'left' || facingDirection === 'right'));

  let sideSpriteSrc = FRONT_SPRITE;
  if (isSpinning) {
    const idx = Math.floor(motionTime * 5.2) % SPIN_FRAMES.length;
    sideSpriteSrc = SPIN_FRAMES[idx];
  } else if (activePose === 'turn-back') {
    sideSpriteSrc = '/assets/pink-tikky/right_90.png';
  } else if (facingDirection === 'left') {
    sideSpriteSrc = '/assets/pink-tikky/left_270.png';
  } else if (facingDirection === 'right') {
    sideSpriteSrc = '/assets/pink-tikky/right_90.png';
  }

  // Compute Lip-Sync mouth closure (0 = fully open original smile, 0.85 = gently closed syllable)
  // Strictly confined inside the original mouth contour (ZERO tongue sticking out!)
  let mouthClosure = 0;
  if (isTalking) {
    const pulse = speechPulseRef.current;
    const msSinceBoundary = performance.now() - pulse.lastPulseAt;
    const cadenceSpeed = 10.5 * Math.max(0.75, Math.min(1.5, pulse.rate || 1.05));
    // Multi-harmonic speech waveform so Thai & global speech move through open / mid / closed syllables naturally
    const waveA = Math.sin(motionTime * cadenceSpeed);
    const waveB = Math.sin(motionTime * (cadenceSpeed * 1.73) + 0.9) * 0.55;
    const waveC = Math.cos(motionTime * (cadenceSpeed * 0.61)) * 0.3;
    const openness = Math.max(0, Math.min(1, 0.52 + (waveA + waveB + waveC) * 0.34));
    // Boost openness immediately when browser fires real SpeechSynthesis `onboundary`
    const boundaryBoost = msSinceBoundary >= 0 && msSinceBoundary < 140 ? pulse.intensity * 0.45 : 0;
    const effectiveOpen = Math.min(1, openness + boundaryBoost);
    // Quantize softly into 3 lifelike viseme levels (open -> mid -> closed)
    if (effectiveOpen > 0.66) {
      mouthClosure = 0.04; // Open: shows 100% authentic painted smile
    } else if (effectiveOpen > 0.36) {
      mouthClosure = 0.46; // Mid: half-closed syllable
    } else {
      mouthClosure = 0.84; // Closed: neat skin-toned closed smile line inside mouth rim
    }
  }

  // Compute full anatomical joint kinematics (all body parts move independently!)
  const breath = Math.sin(motionTime * 2.3);
  const idleSway = Math.sin(motionTime * 1.45);
  const talkBeat = isTalking ? Math.sin(motionTime * 9.5) : 0;
  const strideFreq = isRunning ? 12 : 8.2;
  const stride = Math.sin(motionTime * strideFreq);
  const strideLiftL = Math.max(0, stride);
  const strideLiftR = Math.max(0, -stride);

  const joints: PinkTikkyJointState = {
    // Head: gentle breathing tilt + expressive talking nods
    headTiltDeg:
      idleSway * 2.2 +
      (isTalking ? Math.sin(motionTime * 4.2) * 2.8 : 0) +
      (facingDirection === 'left' ? -4.5 : facingDirection === 'right' ? 4.5 : 0),
    headNodPx: breath * -1.4 + (isTalking ? -Math.abs(talkBeat) * 1.6 : 0),
    // Left arm (raised paw): natural idle float + cheerful waving when greeting/talking
    leftArmDeg:
      breath * 3.4 +
      (isTalking ? Math.sin(motionTime * 6.4) * 7.5 - 3 : 0),
    // Right arm: subtle idle breathing + gesturing when speaking/guiding menus
    rightArmDeg:
      -breath * 2.8 +
      (isTalking ? Math.sin(motionTime * 5.2 + 1.2) * 8.5 - 4 : 0),
    // Torso & skirt
    torsoY: breath * -1.1,
    torsoRotateDeg: idleSway * 1.1,
    torsoScaleY: 1 + breath * 0.015,
    skirtSkewXDeg: idleSway * 1.0,
    // Legs: subtle natural micro weight shift when standing
    leftLegDeg: idleSway * 1.2,
    rightLegDeg: -idleSway * 1.2,
    leftLegLiftPx: 0,
    rightLegLiftPx: 0,
    leftLegScaleY: 1,
    rightLegScaleY: 1,
    blinkAmount,
    mouthClosure,
  };

  let bodyHopY = 0;

  if (isWalking) {
    // True alternating leg stride + opposing arm swing + bouncy torso
    joints.leftLegDeg = stride * (isRunning ? 16 : 11.5);
    joints.rightLegDeg = -stride * (isRunning ? 16 : 11.5);
    joints.leftLegLiftPx = -strideLiftL * (isRunning ? 6.5 : 4.5);
    joints.rightLegLiftPx = -strideLiftR * (isRunning ? 6.5 : 4.5);
    joints.leftLegScaleY = 1 - strideLiftL * 0.08;
    joints.rightLegScaleY = 1 - strideLiftR * 0.08;
    joints.leftArmDeg = -stride * (isRunning ? 15 : 10);
    joints.rightArmDeg = stride * (isRunning ? 18 : 12);
    joints.torsoY = -Math.abs(stride) * (isRunning ? 5.5 : 3.5);
    joints.torsoRotateDeg = stride * (isRunning ? 4.2 : 2.8);
    joints.skirtSkewXDeg = stride * 3.4;
    joints.headTiltDeg = -stride * 2.6;
    joints.headNodPx = -Math.abs(stride) * 3.2;
  } else if (isJumping) {
    // Expressive spring hop: legs tuck & kick playfully, arms lift for balance!
    const hopCycle = dodgeArcOffsetY < -3 ? Math.min(1, Math.abs(dodgeArcOffsetY) / 52) : Math.abs(Math.sin(motionTime * 6.8));
    bodyHopY = dodgeArcOffsetY < -3 ? 0 : -hopCycle * 15;
    joints.leftArmDeg = -13 - hopCycle * 9;
    joints.rightArmDeg = -14 - hopCycle * 12;
    joints.leftLegDeg = 10 * hopCycle;
    joints.rightLegDeg = -10 * hopCycle;
    joints.leftLegLiftPx = -hopCycle * 5.5;
    joints.rightLegLiftPx = -hopCycle * 5.5;
    joints.leftLegScaleY = 1 - hopCycle * 0.1;
    joints.rightLegScaleY = 1 - hopCycle * 0.1;
    joints.headNodPx = -hopCycle * 2.4;
    joints.skirtSkewXDeg = Math.sin(motionTime * 8) * 2.5;
  } else if (isWaving) {
    // Authentic shoulder-pivoted waving paw + friendly head tilt + light knee bounce
    const waveOsc = Math.sin(motionTime * 11.5);
    joints.leftArmDeg = -8 + waveOsc * 17;
    joints.rightArmDeg = activePose === 'clap' ? -14 - waveOsc * 14 : -5 + Math.sin(motionTime * 5.5) * 4;
    joints.headTiltDeg = 4.2 + waveOsc * 2.5;
    joints.headNodPx = -Math.abs(waveOsc) * 1.8;
    joints.torsoRotateDeg = waveOsc * 2.0;
    joints.leftLegScaleY = 1 - Math.abs(waveOsc) * 0.035;
    joints.rightLegScaleY = 1 - Math.abs(waveOsc) * 0.035;
  } else if (isDancing) {
    // Rhythmic dance groove: alternating legs, swinging arms, joyful skirt & head bob
    const danceSin = Math.sin(motionTime * 7.6);
    const danceBounce = Math.abs(danceSin);
    bodyHopY = -danceBounce * 6.5;
    joints.leftArmDeg = -10 + danceSin * 16;
    joints.rightArmDeg = -10 - danceSin * 16;
    joints.leftLegDeg = danceSin * 13;
    joints.rightLegDeg = -danceSin * 13;
    joints.leftLegLiftPx = -Math.max(0, danceSin) * 5;
    joints.rightLegLiftPx = -Math.max(0, -danceSin) * 5;
    joints.torsoRotateDeg = danceSin * 5.2;
    joints.skirtSkewXDeg = danceSin * 4.5;
    joints.headTiltDeg = -danceSin * 5.5;
  } else if (activePose === 'pout') {
    joints.headTiltDeg = 7;
    joints.leftArmDeg = 6;
    joints.rightArmDeg = -6;
  } else if (activePose === 'tilt_head' || activePose === 'knock_screen') {
    joints.headTiltDeg = -7.5;
    joints.leftArmDeg = -10 + Math.sin(motionTime * 9) * 8;
  } else if (activePose === 'nod') {
    joints.headNodPx = Math.sin(motionTime * 9) * 3.5;
  } else if (activePose === 'cross_arms') {
    joints.leftArmDeg = 12;
    joints.rightArmDeg = -14;
  } else if (activePose === 'hands_on_hips') {
    joints.leftArmDeg = 10;
    joints.rightArmDeg = -8;
    joints.torsoRotateDeg = Math.sin(motionTime * 3) * 2.5;
  }

  // Native crisp sizing directly from scale (0.6x–2.8x) so high-res 420x420 PNG stays razor sharp
  const stageSizePx = Math.round(BASE_STAGE_PX * scale);
  const totalLiftPx = bodyHopY + dodgeArcOffsetY;
  // Ground shadow shrinks and softens as she jumps higher into the air
  const airRatio = Math.min(1, Math.max(0, Math.abs(totalLiftPx) / 64));
  const shadowScaleX = Math.max(0.45, 1 - airRatio * 0.42);
  const shadowOpacity = Math.max(0.08, 0.24 - airRatio * 0.14);

  return (
    <div
      ref={wrapperRef}
      onClick={onClick}
      style={{
        width: `${stageSizePx}px`,
        height: `${stageSizePx}px`,
      }}
      className={`relative select-none cursor-pointer flex items-center justify-center ${className}`}
      title="Pink Tikky"
    >
      {/* เงาพื้นแบบลอยอิสระ (ยืดหดตามความสูงตอนกระโดด — ไม่ใช่แท่นฐานแข็ง) */}
      <span
        aria-hidden="true"
        style={{
          bottom: '1.5%',
          width: '48%',
          height: '7%',
          opacity: shadowOpacity,
          transform: `scaleX(${shadowScaleX})`,
        }}
        className="pointer-events-none absolute rounded-full bg-[#B84B78]/45 blur-[4px] transition-transform duration-75"
      />

      {/* ตัวละครหลักพร้อมฟิสิกส์สปริงย่อ-ยืดตัวตอนกระโดดหลบข้อความ */}
      <div
        style={{
          width: '100%',
          height: '100%',
          transform: `translate3d(0, ${totalLiftPx.toFixed(1)}px, 0) scaleX(${dodgeSquashX.toFixed(
            3
          )}) scaleY(${dodgeSquashY.toFixed(3)})`,
          transformOrigin: 'bottom center',
        }}
        className="relative w-full h-full drop-shadow-[0_10px_18px_rgba(255,105,180,0.34)] pointer-events-none"
      >
        {!useSideSprite ? (
          <>
            {/* LAYER 1A: ขาซ้ายแยกอิสระ (จุดหมุนข้อสะโพก/เข่าใต้ชายกระโปรง — ไม่มีฐานเทาติดเท้า) */}
            <div
              style={{
                clipPath: LAYER_CLIP.leftLeg,
                transformOrigin: '41% 79%',
                transform: `translate3d(0, ${joints.leftLegLiftPx.toFixed(1)}px, 0) rotate(${joints.leftLegDeg.toFixed(
                  2
                )}deg) scaleY(${joints.leftLegScaleY.toFixed(3)})`,
              }}
              className="absolute inset-0 z-10 will-change-transform"
            >
              <img
                src={FRONT_SPRITE}
                onError={handleImageError}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="w-full h-full object-fill"
              />
            </div>

            {/* LAYER 1B: ขาขวาแยกอิสระ (ก้าวสลับซ้าย-ขวา / ย่อเข่า / กระโดดได้จริง) */}
            <div
              style={{
                clipPath: LAYER_CLIP.rightLeg,
                transformOrigin: '59% 79%',
                transform: `translate3d(0, ${joints.rightLegLiftPx.toFixed(1)}px, 0) rotate(${joints.rightLegDeg.toFixed(
                  2
                )}deg) scaleY(${joints.rightLegScaleY.toFixed(3)})`,
              }}
              className="absolute inset-0 z-10 will-change-transform"
            >
              <img
                src={FRONT_SPRITE}
                onError={handleImageError}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="w-full h-full object-fill"
              />
            </div>

            {/* LAYER 2A: แขนซ้าย + อุ้งมือโบก (จุดหมุนที่หัวไหล่ 36.5% 55%) */}
            <div
              style={{
                clipPath: LAYER_CLIP.leftArm,
                transformOrigin: '36.5% 55%',
                transform: `translate3d(0, ${joints.torsoY.toFixed(1)}px, 0) rotate(${joints.leftArmDeg.toFixed(
                  2
                )}deg)`,
              }}
              className="absolute inset-0 z-[15] will-change-transform"
            >
              <img
                src={FRONT_SPRITE}
                onError={handleImageError}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="w-full h-full object-fill"
              />
            </div>

            {/* LAYER 2B: แขนขวา (จุดหมุนที่หัวไหล่ 62% 54.5%) */}
            <div
              style={{
                clipPath: LAYER_CLIP.rightArm,
                transformOrigin: '62% 54.5%',
                transform: `translate3d(0, ${joints.torsoY.toFixed(1)}px, 0) rotate(${joints.rightArmDeg.toFixed(
                  2
                )}deg)`,
              }}
              className="absolute inset-0 z-[15] will-change-transform"
            >
              <img
                src={FRONT_SPRITE}
                onError={handleImageError}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="w-full h-full object-fill"
              />
            </div>

            {/* LAYER 3: ลำตัว + ชุดกระโปรงพลีท (หายใจ + กระโปรงพริ้วปิดรอยต่อข้อต่อเนียนสนิท) */}
            <div
              style={{
                clipPath: LAYER_CLIP.torsoSkirt,
                transformOrigin: '50% 56%',
                transform: `translate3d(0, ${joints.torsoY.toFixed(1)}px, 0) rotate(${joints.torsoRotateDeg.toFixed(
                  2
                )}deg) scaleY(${joints.torsoScaleY.toFixed(3)}) skewX(${joints.skirtSkewXDeg.toFixed(2)}deg)`,
              }}
              className="absolute inset-0 z-20 will-change-transform"
            >
              <img
                src={FRONT_SPRITE}
                onError={handleImageError}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="w-full h-full object-fill"
              />
            </div>

            {/* LAYER 4: ศีรษะต้นฉบับ 100% + ระบบกระพริบตาและลิปซิงก์ในกรอบปากเดิม (ห้ามแลบลิ้น) */}
            <div
              style={{
                transformOrigin: '50% 48%',
                transform: `translate3d(0, ${(joints.torsoY + joints.headNodPx).toFixed(
                  1
                )}px, 0) rotate(${joints.headTiltDeg.toFixed(2)}deg)`,
              }}
              className="absolute inset-0 z-30 will-change-transform"
            >
              {/* ภาพศีรษะแท้ของ Pink Tikky 100% */}
              <img
                src={FRONT_SPRITE}
                onError={handleImageError}
                alt="Pink Tikky"
                draggable={false}
                style={{ clipPath: LAYER_CLIP.head }}
                className="w-full h-full object-fill"
              />

              {/* เปลือกตากระพริบเหมือนคนจริง (ใช้สีผิวต้นฉบับ #F4CFC5 + เส้นขนตาโค้งบาง) */}
              {joints.blinkAmount > 0.02 && (
                <>
                  <span
                    aria-hidden="true"
                    style={{
                      left: '33.4%',
                      top: '31.4%',
                      width: '11.2%',
                      height: '9.8%',
                      transform: `scaleY(${joints.blinkAmount.toFixed(3)})`,
                      transformOrigin: 'top center',
                      background: 'linear-gradient(180deg, #F5CFC6 0%, #F2C7BC 78%, #E6B5A8 100%)',
                      borderBottom: '1.5px solid #3C1E28',
                      borderRadius: '46% 46% 54% 54% / 36% 36% 64% 64%',
                    }}
                    className="absolute pointer-events-none"
                  />
                  <span
                    aria-hidden="true"
                    style={{
                      left: '56.8%',
                      top: '31.4%',
                      width: '11.2%',
                      height: '9.8%',
                      transform: `scaleY(${joints.blinkAmount.toFixed(3)})`,
                      transformOrigin: 'top center',
                      background: 'linear-gradient(180deg, #F5CFC6 0%, #F2C7BC 78%, #E6B5A8 100%)',
                      borderBottom: '1.5px solid #3C1E28',
                      borderRadius: '46% 46% 54% 54% / 36% 36% 64% 64%',
                    }}
                    className="absolute pointer-events-none"
                  />
                </>
              )}

              {/* ลิปซิงก์ตามจังหวะพูดจริง (เทคนิคเดียวกับเปลือกตา — ขยับเปิด-ปิดภายในขอบปากเดิม 100% ไม่มีลิ้นแลบ) */}
              {isTalking && joints.mouthClosure > 0.08 && (
                <span
                  aria-hidden="true"
                  style={{
                    left: '46.8%',
                    top: '43.4%',
                    width: '7.4%',
                    height: '4.2%',
                    overflow: 'hidden',
                    borderRadius: '30% 30% 55% 55%',
                  }}
                  className="absolute pointer-events-none"
                >
                  <span
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      bottom: 0,
                      height: '100%',
                      transform: `scaleY(${joints.mouthClosure.toFixed(3)})`,
                      transformOrigin: 'bottom center',
                      background: 'linear-gradient(180deg, #F6D1C4 0%, #F3C8BA 100%)',
                      borderTop:
                        joints.mouthClosure > 0.55
                          ? '1.25px solid rgba(107, 42, 60, 0.78)'
                          : '1px solid rgba(138, 60, 82, 0.5)',
                      borderRadius: '42% 42% 0 0',
                      transition: 'transform 55ms ease-out',
                    }}
                  />
                </span>
              )}
            </div>
          </>
        ) : (
          /* โหมดหันข้าง/หมุนตัว: ใช้ภาพหันข้างแท้ + แยกเลเยอร์ขาให้ก้าวเท้าจริงโดยตัดฐานเทาออก */
          <>
            <div
              style={{
                clipPath: LAYER_CLIP.sideLeftFoot,
                transformOrigin: '42% 81%',
                transform: `translate3d(0, ${joints.leftLegLiftPx.toFixed(1)}px, 0) rotate(${joints.leftLegDeg.toFixed(
                  2
                )}deg)`,
              }}
              className="absolute inset-0 z-10 will-change-transform"
            >
              <img
                src={sideSpriteSrc}
                onError={handleImageError}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="w-full h-full object-fill"
              />
            </div>
            <div
              style={{
                clipPath: LAYER_CLIP.sideRightFoot,
                transformOrigin: '58% 81%',
                transform: `translate3d(0, ${joints.rightLegLiftPx.toFixed(1)}px, 0) rotate(${joints.rightLegDeg.toFixed(
                  2
                )}deg)`,
              }}
              className="absolute inset-0 z-10 will-change-transform"
            >
              <img
                src={sideSpriteSrc}
                onError={handleImageError}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="w-full h-full object-fill"
              />
            </div>
            <div
              style={{
                clipPath: LAYER_CLIP.sideUpper,
                transformOrigin: '50% 62%',
                transform: `translate3d(0, ${joints.torsoY.toFixed(1)}px, 0) rotate(${joints.torsoRotateDeg.toFixed(
                  2
                )}deg) skewX(${joints.skirtSkewXDeg.toFixed(2)}deg)`,
              }}
              className="absolute inset-0 z-20 will-change-transform"
            >
              <img
                src={sideSpriteSrc}
                onError={handleImageError}
                alt="Pink Tikky"
                draggable={false}
                className="w-full h-full object-fill"
              />
            </div>
          </>
        )}
      </div>

      {/* เอฟเฟกต์หัวใจเมื่อส่งจูบหรือทำมินิฮาร์ท */}
      {(activePose === 'blow_kiss' || activePose === 'mini_heart') && (
        <span className="absolute -top-2 right-0 text-lg animate-bounce pointer-events-none">
          💖
        </span>
      )}
    </div>
  );
};

export default PinkTikky3D;