import React, { useEffect, useRef, useState } from 'react';
import type { SignGesturePhase } from '../../utils/newsLocalization';

export type PinkTikkyAnimMode =
  | 'idle'
  | 'walk'
  | 'run'
  | 'wave-laugh'
  | 'dance'
  | 'jump'
  | 'spin'
  | 'turn-back'
  | 'talking'
  | 'pointing'
  | 'sign-language'
  | 'listening';

export interface PinkTikkyRiggedCharacterProps {
  /** Current state-driven animation mode */
  mode: PinkTikkyAnimMode;
  /** Real-time lip-sync mouth viseme (0=closed smile, 1=soft open, 2=wide aa, 3=round oh, 4=ee smile, 5=laugh open) */
  viseme: number;
  /** Real-time speech cadence energy (0..1) synced to word boundaries */
  speechEnergy?: number;
  /** Real-time game-style scroll walk velocity (0..1) when walking alongside scrolling screen */
  scrollWalkSpeed?: number;
  /** Sign language gesture choreography phase when mode === 'sign-language' */
  signPhase?: SignGesturePhase;
  /** Direction character faces when walking/running across screen */
  facing?: 'front' | 'left' | 'right';
  /** Compact head-only, bust mode, or full-body frameless floating character */
  variant?: 'full' | 'bust' | 'head';
  className?: string;
}

interface RigPose {
  bodyX?: number;
  bodyY: number;
  bodyRot: number;
  scaleX: number;
  scaleY: number;
  headX?: number;
  headRot: number;
  headY: number;
  rArmRot: number;
  rArmY: number;
  lArmRot: number;
  lArmY: number;
  rLegX?: number;
  rLegRot: number;
  rLegY: number;
  lLegX?: number;
  lLegRot: number;
  lLegY: number;
  yaw3d?: number;
  pitch3d?: number;
  shadowScale: number;
  eyeHappy: boolean;
  eyeBlink: boolean;
  useOpenLeftPaw: boolean;
}

const RIG_ASSETS = {
  head: '/assets/pink-tikky-rig/head.png',
  torso: '/assets/pink-tikky-rig/torso.png',
  armRight: '/assets/pink-tikky-rig/arm-right.png',
  armLeft: '/assets/pink-tikky-rig/arm-left.png',
  armLeftOpen: '/assets/pink-tikky-rig/arm-left-open.png',
  legRight: '/assets/pink-tikky-rig/leg-right.png',
  legLeft: '/assets/pink-tikky-rig/leg-left.png',
  fallbackFull: '/assets/pink-tikky-official-cutout.png',
} as const;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * 100% Original-Fidelity Multi-Part Rigged Character — "เสือน้อยพิ้งค์ ทิกกี้ (Pink Tikky)"
 *
 * Architecture:
 * - Uses pixel-exact transparent sprite parts extracted directly from the official licensed
 *   Pink Tikky artwork (`/assets/pink-tikky-rig/*.png`, native 340x522 proportions locked 1:1).
 * - Zero face distortion or stretching: facial proportions, eyes, gold-heart bow, forehead stripes,
 *   jumper dress, "Pink Tikky" badge, white paw print, pink tiger paws & bow shoes match the original 100%.
 * - Independent articulated joints animated at 60fps via requestAnimationFrame:
 *   - Root body bounce + cartoon squash-and-stretch
 *   - Head tilt/nod pivoted at neck (174, 276)
 *   - Right Arm & open tiger paw pivoted at shoulder (108, 296) — free from pockets
 *   - Left Arm (standard or mirrored open tiger paw for Sign Language / dual gestures) pivoted at (238, 296)
 *   - Right & Left Legs with pink bow shoes pivoted at hips (116, 434) & (230, 434) behind skirt hem
 *   - Seamless pixel-matched Real-Time Lip-Sync mouth (6 visemes) + natural eye blink & joyful laugh arcs
 */
export const PinkTikkyRiggedCharacter: React.FC<PinkTikkyRiggedCharacterProps> = ({
  mode,
  viseme,
  speechEnergy = 0,
  scrollWalkSpeed = 0,
  signPhase = 'storytelling',
  facing = 'front',
  variant = 'full',
  className = '',
}) => {
  const [rigFailed, setRigFailed] = useState(false);

  const modeRef = useRef(mode);
  const visemeRef = useRef(viseme);
  const speechEnergyRef = useRef(speechEnergy);
  const scrollWalkSpeedRef = useRef(scrollWalkSpeed);
  const signPhaseRef = useRef(signPhase);
  const facingRef = useRef(facing);
  const variantRef = useRef(variant);
  modeRef.current = mode;
  visemeRef.current = viseme;
  speechEnergyRef.current = Math.max(0, Math.min(1, speechEnergy));
  scrollWalkSpeedRef.current = Math.max(0, Math.min(1, scrollWalkSpeed));
  signPhaseRef.current = signPhase;
  facingRef.current = facing;
  variantRef.current = variant;

  // GPU 3D perspective stage ref (eliminates jarring flat 2D horizontal mirror flip!)
  const stage3dRef = useRef<HTMLDivElement | null>(null);

  // Direct SVG joint DOM refs for silky 60fps skeletal animation without React re-renders
  const bodyRef = useRef<SVGGElement | null>(null);
  const headRef = useRef<SVGGElement | null>(null);
  const torsoRef = useRef<SVGGElement | null>(null);
  const rArmRef = useRef<SVGGElement | null>(null);
  const lArmRef = useRef<SVGGElement | null>(null);
  const lArmStandardRef = useRef<SVGImageElement | null>(null);
  const lArmOpenRef = useRef<SVGImageElement | null>(null);
  const rLegRef = useRef<SVGGElement | null>(null);
  const lLegRef = useRef<SVGGElement | null>(null);
  const shadowRef = useRef<SVGEllipseElement | null>(null);

  // Seamless facial expression overlay refs (exact eye & mouth coordinates on 340x522 head)
  const eyesBlinkOverlayRef = useRef<SVGGElement | null>(null);
  const eyesHappyOverlayRef = useRef<SVGGElement | null>(null);
  const mouthOverrideGroupRef = useRef<SVGGElement | null>(null);
  const mouthSmileRef = useRef<SVGPathElement | null>(null);
  const mouthOpenGroupRef = useRef<SVGGElement | null>(null);
  const mouthCavityRef = useRef<SVGPathElement | null>(null);
  const mouthTongueRef = useRef<SVGEllipseElement | null>(null);

  useEffect(() => {
    if (rigFailed) return;
    let rafId = 0;
    const startMs = performance.now();
    let prevMs = startMs;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const current: Required<RigPose> = {
      bodyX: 0,
      bodyY: 0,
      bodyRot: 0,
      scaleX: 1,
      scaleY: 1,
      headX: 0,
      headRot: 0,
      headY: 0,
      rArmRot: 0,
      rArmY: 0,
      lArmRot: 0,
      lArmY: 0,
      rLegX: 0,
      rLegRot: 0,
      rLegY: 0,
      lLegX: 0,
      lLegRot: 0,
      lLegY: 0,
      yaw3d: 0,
      pitch3d: 0,
      shadowScale: 1,
      eyeHappy: false,
      eyeBlink: false,
      useOpenLeftPaw: false,
    };

    const computeTargetPose = (tSec: number): RigPose => {
      const m = modeRef.current;
      const sp = signPhaseRef.current;
      const face = facingRef.current;
      const blinkCycle = tSec % 3.7;
      const isNaturalBlink = blinkCycle > 3.54 && blinkCycle < 3.68;

      // Natural 3D directional yaw & parallax (never mirrors text or badge flat in 2D!)
      const baseYaw = face === 'left' ? -17 : face === 'right' ? 17 : 0;
      const baseHeadParallax = face === 'left' ? -5.5 : face === 'right' ? 5.5 : 0;

      if (prefersReducedMotion) {
        return {
          bodyY: 0,
          bodyRot: 0,
          scaleX: 1,
          scaleY: 1,
          headRot: m === 'listening' ? 4 : 0,
          headY: 0,
          rArmRot: m === 'wave-laugh' ? -10 : 0,
          rArmY: 0,
          lArmRot: m === 'sign-language' ? -14 : 0,
          lArmY: 0,
          rLegRot: 0,
          rLegY: 0,
          lLegRot: 0,
          lLegY: 0,
          shadowScale: 1,
          eyeHappy: m === 'wave-laugh',
          eyeBlink: false,
          useOpenLeftPaw: m === 'sign-language',
        };
      }

      if (m === 'walk' || m === 'run') {
        const isRun = m === 'run';
        const scrollBoost = scrollWalkSpeedRef.current;
        // Natural bipedal game-like walking cadence scaling fluidly with scroll velocity
        const freq = isRun ? 10.6 + scrollBoost * 2.2 : 6.4 + scrollBoost * 3.4;
        const phase = tSec * freq;
        const stride = Math.sin(phase);
        const stepArc = Math.abs(Math.sin(phase)); // peaks smoothly at mid-stride of each step
        const rLift = Math.pow(Math.max(0, Math.sin(phase + 0.32)), 1.35);
        const lLift = Math.pow(Math.max(0, -Math.sin(phase + 0.32)), 1.35);

        const intensity = 1 + scrollBoost * 0.25;
        const legSwing = (isRun ? 26 : 19) * intensity;
        const strideX = (isRun ? 16 : 11.5) * intensity;
        const footLift = (isRun ? 16 : 10.5) * intensity;
        const armSwing = (isRun ? 30 : 21) * intensity;
        const forwardLean = isRun ? 4.2 : 2.2 + scrollBoost * 1.4;

        const dirSign = face === 'left' ? -1 : 1;

        return {
          bodyX: stride * (isRun ? 4.2 : 3.0),
          bodyY: -(stepArc * (isRun ? 15 : 8.5 + scrollBoost * 4)),
          bodyRot: forwardLean * dirSign + stride * (isRun ? 4.2 : 2.6),
          scaleX: 1 - stepArc * (isRun ? 0.024 : 0.013),
          scaleY: 1 + stepArc * (isRun ? 0.026 : 0.015),
          // Counter-stabilize head gently like a real person walking + 3D turn depth
          headX: baseHeadParallax + stride * 2.2,
          headRot: -(forwardLean * 0.45 * dirSign) - stride * (isRun ? 3.8 : 2.3),
          headY: -(stepArc * (isRun ? 3.4 : 2.2)),
          // Opposite arm-leg pendulum swing (left leg forward -> right arm forward)
          rArmRot: -22 - stride * armSwing,
          rArmY: -stepArc * 2.8,
          lArmRot: 8 - stride * armSwing,
          lArmY: -stepArc * 2.2,
          // Alternating horizontal stride + smooth foot lift arc behind skirt hem
          rLegX: stride * strideX,
          rLegRot: stride * legSwing,
          rLegY: -rLift * footLift,
          lLegX: -stride * strideX,
          lLegRot: -stride * legSwing,
          lLegY: -lLift * footLift,
          yaw3d: baseYaw + stride * (isRun ? 6.5 : 4.5),
          pitch3d: (isRun ? 4.5 : 2.5) - stepArc * 2.2,
          shadowScale: 1 - stepArc * (isRun ? 0.16 : 0.1),
          eyeHappy: isRun,
          eyeBlink: !isRun && isNaturalBlink,
          useOpenLeftPaw: false,
        };
      }

      if (m === 'dance') {
        const beat = Math.sin(tSec * 7.8);
        const doubleBeat = Math.abs(Math.sin(tSec * 7.8));
        const groove = Math.sin(tSec * 3.9);
        return {
          bodyX: groove * 10,
          bodyY: -doubleBeat * 16,
          bodyRot: groove * 7.2,
          scaleX: 1 - doubleBeat * 0.032,
          scaleY: 1 + doubleBeat * 0.038,
          headX: groove * 4.5,
          headRot: -groove * 8.5 + beat * 3.5,
          headY: -doubleBeat * 4.5,
          rArmRot: -26 + beat * 32,
          rArmY: -10 - Math.max(0, beat) * 6,
          lArmRot: 26 + beat * 32,
          lArmY: -10 - Math.max(0, -beat) * 6,
          rLegX: groove * 5,
          rLegRot: beat * 16,
          rLegY: -Math.max(0, beat) * 11,
          lLegX: -groove * 5,
          lLegRot: -beat * 16,
          lLegY: -Math.max(0, -beat) * 11,
          yaw3d: groove * 16,
          pitch3d: -doubleBeat * 5,
          shadowScale: 1 - doubleBeat * 0.18,
          eyeHappy: true,
          eyeBlink: false,
          useOpenLeftPaw: true,
        };
      }

      if (m === 'jump') {
        const cycle = (tSec * 1.95) % 1;
        const inAir = Math.sin(Math.PI * Math.min(1, cycle * 1.15));
        const squash = cycle > 0.84 ? (cycle - 0.84) / 0.16 : 0;
        const height = Math.max(0, inAir) * 44;
        return {
          bodyY: -height + squash * 7,
          bodyRot: Math.sin(tSec * 5) * 3.2,
          scaleX: 1 - Math.max(0, inAir) * 0.045 + squash * 0.07,
          scaleY: 1 + Math.max(0, inAir) * 0.055 - squash * 0.075,
          headRot: Math.sin(tSec * 6) * 6,
          headY: -Math.max(0, inAir) * 5,
          rArmRot: -34 - Math.max(0, inAir) * 24,
          rArmY: -10 - Math.max(0, inAir) * 8,
          lArmRot: 34 + Math.max(0, inAir) * 24,
          lArmY: -10 - Math.max(0, inAir) * 8,
          rLegRot: Math.max(0, inAir) * 20,
          rLegY: -Math.max(0, inAir) * 12,
          lLegRot: -Math.max(0, inAir) * 20,
          lLegY: -Math.max(0, inAir) * 12,
          yaw3d: Math.sin(tSec * 4.5) * 10,
          pitch3d: -Math.max(0, inAir) * 8,
          shadowScale: 1 - Math.max(0, inAir) * 0.34,
          eyeHappy: true,
          eyeBlink: false,
          useOpenLeftPaw: true,
        };
      }

      if (m === 'spin') {
        const hop = Math.abs(Math.sin(tSec * 5.2));
        return {
          bodyY: -hop * 16,
          bodyRot: Math.sin(tSec * 6.5) * 4.5,
          scaleX: 1 - hop * 0.025,
          scaleY: 1 + hop * 0.03,
          headRot: Math.sin(tSec * 6.5) * 6,
          headY: -hop * 3,
          rArmRot: -28 + Math.sin(tSec * 8) * 10,
          rArmY: -8,
          lArmRot: 28 - Math.sin(tSec * 8) * 10,
          lArmY: -8,
          rLegRot: Math.sin(tSec * 8) * 12,
          rLegY: -hop * 8,
          lLegRot: -Math.sin(tSec * 8) * 12,
          lLegY: -hop * 5,
          yaw3d: 0,
          pitch3d: -3,
          shadowScale: 1 - hop * 0.16,
          eyeHappy: true,
          eyeBlink: false,
          useOpenLeftPaw: true,
        };
      }

      if (m === 'turn-back') {
        const sway = Math.sin(tSec * 3.8);
        const hop = Math.abs(Math.sin(tSec * 3.8));
        return {
          bodyY: -hop * 8,
          bodyRot: sway * 3.2,
          scaleX: 1 - hop * 0.015,
          scaleY: 1 + hop * 0.02,
          headRot: sway * 4.5,
          headY: -hop * 2,
          rArmRot: -20 + sway * 14,
          rArmY: -6,
          lArmRot: 18 - sway * 10,
          lArmY: -4,
          rLegRot: sway * 5,
          rLegY: -hop * 3,
          lLegRot: -sway * 5,
          lLegY: 0,
          yaw3d: 180 + sway * 12,
          pitch3d: -2,
          shadowScale: 1 - hop * 0.1,
          eyeHappy: true,
          eyeBlink: false,
          useOpenLeftPaw: true,
        };
      }

      if (m === 'wave-laugh') {
        const wave = Math.sin(tSec * 10.5);
        const hop = Math.abs(Math.sin(tSec * 5.25));
        return {
          bodyY: -hop * 14,
          bodyRot: Math.sin(tSec * 5.25) * 4.2,
          scaleX: 1 - hop * 0.028,
          scaleY: 1 + hop * 0.034,
          headRot: Math.sin(tSec * 5.25) * 7.5,
          headY: -hop * 3.5,
          // Official right waving paw raised & waving energetically!
          rArmRot: -12 + wave * 24,
          rArmY: -6 + Math.sin(tSec * 10.5) * 3,
          // Left arm opens happily out to the side
          lArmRot: -22 - wave * 12,
          lArmY: -4,
          rLegRot: Math.sin(tSec * 5.25) * 7,
          rLegY: -hop * 3,
          lLegRot: -Math.sin(tSec * 5.25) * 7,
          lLegY: -hop * 3,
          shadowScale: 1 - hop * 0.14,
          eyeHappy: true,
          eyeBlink: false,
          useOpenLeftPaw: true,
        };
      }

      if (m === 'sign-language') {
        const c1 = Math.sin(tSec * 4.8);
        const c2 = Math.cos(tSec * 3.4);
        const c3 = Math.sin(tSec * 6.8);

        let rArmRot = -6 + c1 * 22;
        let lArmRot = 6 - c2 * 22;
        let rArmY = -6 + c2 * 6;
        let lArmY = -6 - c1 * 6;
        let headRot = c2 * 5.2;

        switch (sp) {
          case 'greeting':
            rArmRot = -14 + c3 * 22;
            lArmRot = 10 + c1 * 12;
            rArmY = -10;
            lArmY = -4;
            headRot = 5 + c2 * 4;
            break;
          case 'law-document':
            lArmRot = 18 + c2 * 6;
            lArmY = -12;
            rArmRot = -8 + c1 * 24;
            rArmY = -8 + c3 * 6;
            headRot = -4 + c1 * 4;
            break;
          case 'economy':
            rArmRot = -10 + c1 * 24;
            lArmRot = 10 + c1 * 24;
            rArmY = -8 + c1 * 8;
            lArmY = -8 - c1 * 8;
            headRot = c1 * 5.5;
            break;
          case 'technology':
            rArmRot = -16 + c3 * 18;
            lArmRot = 16 - c3 * 18;
            rArmY = -10 + c2 * 8;
            lArmY = -10 - c2 * 8;
            headRot = c2 * 4.5;
            break;
          case 'society':
            rArmRot = -22 + c1 * 20;
            lArmRot = 22 - c1 * 20;
            rArmY = -6 + c2 * 6;
            lArmY = -6 + c2 * 6;
            headRot = c1 * 5;
            break;
          case 'farewell':
            rArmRot = -18 + Math.abs(c1) * 26;
            lArmRot = 18 - Math.abs(c1) * 26;
            rArmY = -8;
            lArmY = -8;
            headRot = c2 * 4;
            break;
          default:
            rArmRot = -8 + c2 * 24;
            lArmRot = 8 - c1 * 24;
            rArmY = -6 + c1 * 7;
            lArmY = -6 - c2 * 7;
            headRot = c2 * 5;
            break;
        }

        return {
          bodyY: Math.sin(tSec * 2.5) * 4,
          bodyRot: c2 * 2.4,
          scaleX: 1,
          scaleY: 1,
          headRot,
          headY: Math.sin(tSec * 2.5) * 2,
          rArmRot,
          rArmY,
          lArmRot,
          lArmY,
          rLegRot: c2 * 2.5,
          rLegY: 0,
          lLegRot: -c2 * 2.5,
          lLegY: 0,
          shadowScale: 1,
          eyeHappy: sp === 'greeting' || sp === 'farewell',
          eyeBlink: isNaturalBlink,
          useOpenLeftPaw: true,
        };
      }

      if (m === 'listening') {
        const pulse = Math.sin(tSec * 4.2);
        return {
          bodyY: -Math.abs(pulse) * 5,
          bodyRot: 2.2,
          scaleX: 1,
          scaleY: 1 + Math.abs(pulse) * 0.015,
          headRot: 6.5 + Math.sin(tSec * 2.5) * 2.2,
          headY: -2,
          rArmRot: -12 + pulse * 6,
          rArmY: -3,
          lArmRot: -6 - pulse * 4,
          lArmY: 0,
          rLegRot: 0,
          rLegY: 0,
          lLegRot: 0,
          lLegY: 0,
          shadowScale: 0.98,
          eyeHappy: false,
          eyeBlink: isNaturalBlink,
          useOpenLeftPaw: false,
        };
      }

      if (m === 'pointing') {
        const present = Math.sin(tSec * 4.2);
        const hop = Math.abs(Math.sin(tSec * 2.1));
        return {
          bodyY: -4 - hop * 6,
          bodyRot: -3.2 + present * 1.6,
          scaleX: 1 - hop * 0.015,
          scaleY: 1 + hop * 0.018,
          headRot: -5.5 + present * 3.0,
          headY: -2.5,
          // Right pink tiger paw extends gracefully toward the highlighted target on screen!
          rArmRot: -34 + present * 11,
          rArmY: -10 + present * 3,
          // Left paw opens gently in a welcoming presenter pose
          lArmRot: -14 - present * 8,
          lArmY: -4,
          rLegRot: 3,
          rLegY: -hop * 2,
          lLegRot: -3,
          lLegY: 0,
          shadowScale: 1 - hop * 0.08,
          eyeHappy: false,
          eyeBlink: isNaturalBlink,
          useOpenLeftPaw: true,
        };
      }

      if (m === 'talking') {
        const energy = speechEnergyRef.current;
        const boost = 0.72 + energy * 0.62;
        const beat = Math.sin(tSec * 5.4);
        const emphasis = Math.sin(tSec * 2.7);
        const v = visemeRef.current;
        return {
          bodyY: -Math.abs(beat) * (5.2 * boost),
          bodyRot: emphasis * (2.3 * boost),
          scaleX: 1 - Math.abs(beat) * (0.011 * boost),
          scaleY: 1 + Math.abs(beat) * (0.015 * boost),
          headRot: Math.sin(tSec * 3.6) * (4.8 * boost) + (energy > 0.55 ? Math.sin(tSec * 7.2) * 1.8 : 0),
          headY: -Math.abs(beat) * (2.2 * boost) - energy * 1.8,
          rArmRot: -8 + beat * (15 * boost),
          rArmY: -4 - Math.abs(beat) * (3.8 * boost),
          lArmRot: -10 - emphasis * (11 * boost),
          lArmY: -2 - energy * 2.2,
          rLegRot: emphasis * 2,
          rLegY: 0,
          lLegRot: -emphasis * 2,
          lLegY: 0,
          shadowScale: 0.96 - energy * 0.03,
          eyeHappy: v === 5 || energy > 0.88,
          eyeBlink: v !== 5 && energy <= 0.88 && isNaturalBlink,
          useOpenLeftPaw: energy > 0.65,
        };
      }

      // Cheerful living idle breathing & subtle welcoming sway
      const breath = Math.sin(tSec * 2.3);
      return {
        bodyY: breath * 3.2,
        bodyRot: Math.sin(tSec * 1.15) * 1.4,
        scaleX: 1 - breath * 0.01,
        scaleY: 1 + breath * 0.012,
        headRot: Math.sin(tSec * 1.35) * 3.2,
        headY: breath * 1.6,
        rArmRot: -4 + Math.sin(tSec * 2.1) * 6.5,
        rArmY: breath * 1.4,
        lArmRot: -5 - Math.sin(tSec * 1.8) * 4.5,
        lArmY: breath * 1.2,
        rLegRot: 0,
        rLegY: 0,
        lLegRot: 0,
        lLegY: 0,
        shadowScale: 1 - breath * 0.04,
        eyeHappy: false,
        eyeBlink: isNaturalBlink,
        useOpenLeftPaw: false,
      };
    };

    const tick = (nowMs: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - prevMs) / 1000));
      prevMs = nowMs;
      const tSec = (nowMs - startMs) / 1000;
      const target = computeTargetPose(tSec);
      // Frame-rate independent exponential smoothing (silky at 60Hz/120Hz, zero stutter)
      const smooth = 1 - Math.exp(-11.5 * dt);
      const face = facingRef.current;
      const fallbackYaw = face === 'left' ? -15 : face === 'right' ? 15 : Math.sin(tSec * 1.15) * 5.5;
      const fallbackHeadX = face === 'left' ? -4.5 : face === 'right' ? 4.5 : 0;

      current.bodyX = lerp(current.bodyX, target.bodyX ?? 0, smooth);
      current.bodyY = lerp(current.bodyY, target.bodyY, smooth);
      current.bodyRot = lerp(current.bodyRot, target.bodyRot, smooth);
      current.scaleX = lerp(current.scaleX, target.scaleX, smooth);
      current.scaleY = lerp(current.scaleY, target.scaleY, smooth);
      current.headX = lerp(current.headX, target.headX ?? fallbackHeadX, smooth);
      current.headRot = lerp(current.headRot, target.headRot, smooth);
      current.headY = lerp(current.headY, target.headY, smooth);
      current.rArmRot = lerp(current.rArmRot, target.rArmRot, smooth);
      current.rArmY = lerp(current.rArmY, target.rArmY, smooth);
      current.lArmRot = lerp(current.lArmRot, target.lArmRot, smooth);
      current.lArmY = lerp(current.lArmY, target.lArmY, smooth);
      current.rLegX = lerp(current.rLegX, target.rLegX ?? 0, smooth);
      current.rLegRot = lerp(current.rLegRot, target.rLegRot, smooth);
      current.rLegY = lerp(current.rLegY, target.rLegY, smooth);
      current.lLegX = lerp(current.lLegX, target.lLegX ?? 0, smooth);
      current.lLegRot = lerp(current.lLegRot, target.lLegRot, smooth);
      current.lLegY = lerp(current.lLegY, target.lLegY, smooth);
      if (modeRef.current === 'spin') {
        // Continuous smooth 360-degree spin on the original Pink Tikky model
        current.yaw3d = (current.yaw3d + dt * 360) % 360;
      } else {
        // Normalize angle cleanly to [-180, 180] so exiting a 360° spin settles gracefully to front
        let normalizedYaw = ((current.yaw3d % 360) + 540) % 360 - 180;
        const targetYaw = target.yaw3d ?? fallbackYaw;
        let diff = ((targetYaw - normalizedYaw + 540) % 360) - 180;
        current.yaw3d = normalizedYaw + diff * (smooth * 0.72);
      }
      current.pitch3d = lerp(current.pitch3d, target.pitch3d ?? Math.sin(tSec * 1.9) * 2.6, smooth * 0.72);
      current.shadowScale = lerp(current.shadowScale, target.shadowScale, smooth);

      if (stage3dRef.current) {
        stage3dRef.current.style.transform = `perspective(820px) rotateY(${current.yaw3d.toFixed(2)}deg) rotateX(${current.pitch3d.toFixed(2)}deg)`;
      }

      // Root cartoon squash-and-stretch + bounce + subtle walking weight-shift
      if (variantRef.current === 'head') {
        const gentleY = current.bodyY * 0.42;
        const gentleRot = current.bodyRot * 0.55;
        bodyRef.current?.setAttribute(
          'transform',
          `translate(174 150) translate(${(current.bodyX * 0.45).toFixed(2)} ${gentleY.toFixed(2)}) rotate(${gentleRot.toFixed(2)}) scale(${current.scaleX.toFixed(4)} ${current.scaleY.toFixed(4)}) translate(-174 -150)`
        );
        headRef.current?.setAttribute(
          'transform',
          `translate(${(current.headX * 0.55).toFixed(2)} ${(current.headY * 0.55).toFixed(2)}) rotate(${(current.headRot * 0.72).toFixed(2)} 174 176)`
        );
      } else {
        bodyRef.current?.setAttribute(
          'transform',
          `translate(174 514) translate(${current.bodyX.toFixed(2)} ${current.bodyY.toFixed(2)}) rotate(${current.bodyRot.toFixed(2)}) scale(${current.scaleX.toFixed(4)} ${current.scaleY.toFixed(4)}) translate(-174 -514)`
        );

        // Head tilt, nod & 2.5D parallax shift pivoted cleanly at neck (174, 276)
        headRef.current?.setAttribute(
          'transform',
          `translate(${current.headX.toFixed(2)} ${current.headY.toFixed(2)}) rotate(${current.headRot.toFixed(2)} 174 276)`
        );
      }

      // Subtle torso/skirt sway follow-through with counter-depth parallax
      torsoRef.current?.setAttribute(
        'transform',
        `translate(${(current.headX * 0.25).toFixed(2)} 0) rotate(${(current.bodyRot * 0.45).toFixed(2)} 174 330)`
      );

      // Viewer's Left = Pink Tikky's Right Arm (waving open tiger paw) pivoted at shoulder (108, 296)
      rArmRef.current?.setAttribute(
        'transform',
        `translate(0 ${current.rArmY.toFixed(2)}) rotate(${current.rArmRot.toFixed(2)} 108 296)`
      );

      // Viewer's Right = Pink Tikky's Left Arm pivoted at shoulder (238, 296)
      lArmRef.current?.setAttribute(
        'transform',
        `translate(0 ${current.lArmY.toFixed(2)}) rotate(${current.lArmRot.toFixed(2)} 238 296)`
      );

      // Swap left arm sprite cleanly to open tiger paw during Sign Language / dual-hand wave
      if (lArmStandardRef.current && lArmOpenRef.current) {
        lArmStandardRef.current.style.opacity = target.useOpenLeftPaw ? '0' : '1';
        lArmOpenRef.current.style.opacity = target.useOpenLeftPaw ? '1' : '0';
      }

      // Legs & signature pink bow shoes pivoted at hips behind skirt hem with true horizontal stride
      rLegRef.current?.setAttribute(
        'transform',
        `translate(${current.rLegX.toFixed(2)} ${current.rLegY.toFixed(2)}) rotate(${current.rLegRot.toFixed(2)} 116 434)`
      );
      lLegRef.current?.setAttribute(
        'transform',
        `translate(${current.lLegX.toFixed(2)} ${current.lLegY.toFixed(2)}) rotate(${current.lLegRot.toFixed(2)} 230 434)`
      );

      // Natural ground contact shadow
      shadowRef.current?.setAttribute(
        'transform',
        `translate(174 520) scale(${current.shadowScale.toFixed(3)} 1) translate(-174 -520)`
      );

      // Seamless Eye Blink & Happy Laughing Arc Eyes overlay
      const showHappy = target.eyeHappy;
      const showBlink = !showHappy && target.eyeBlink;
      if (eyesHappyOverlayRef.current) {
        eyesHappyOverlayRef.current.style.opacity = showHappy ? '1' : '0';
      }
      if (eyesBlinkOverlayRef.current) {
        eyesBlinkOverlayRef.current.style.opacity = showBlink ? '1' : '0';
      }

      // Real-Time Lip-Sync Mouth Overlay:
      // Note: The original official artwork already has Pink Tikky's adorable open happy mouth!
      // - In 'wave-laugh' or peak viseme 5, let the exact original smiling mouth shine 100% naturally!
      // - When idle/listening or cycling through talking visemes 0..4, smoothly mask & animate the mouth
      //   so her mouth genuinely opens and closes syllable-by-syllable with live speech!
      const m = modeRef.current;
      const isTalkingMode = m === 'talking' || m === 'sign-language' || m === 'pointing';
      const activeV =
        m === 'wave-laugh' || m === 'dance' || m === 'jump' || m === 'spin' || m === 'turn-back'
          ? 5
          : isTalkingMode
            ? visemeRef.current
            : -1;

      if (mouthOverrideGroupRef.current) {
        if (activeV === -1 || activeV === 5) {
          // Idle/laugh: show 100% original iconic joyful Pink Tikky smile!
          mouthOverrideGroupRef.current.style.opacity = '0';
        } else {
          mouthOverrideGroupRef.current.style.opacity = '1';

          if (activeV === 0) {
            if (mouthSmileRef.current) mouthSmileRef.current.style.opacity = '1';
            if (mouthOpenGroupRef.current) mouthOpenGroupRef.current.style.opacity = '0';
          } else {
            if (mouthSmileRef.current) mouthSmileRef.current.style.opacity = '0';
            if (mouthOpenGroupRef.current) mouthOpenGroupRef.current.style.opacity = '1';

            let cavityD = 'M 155 239 Q 174 236 193 239 Q 191 257 174 260 Q 157 257 155 239 Z';
            let tCy = '254';
            let tRx = '11';
            let tRy = '5.5';

            switch (activeV) {
              case 1: // Soft nearly closed syllable
                cavityD = 'M 159 239 Q 174 238 189 239 Q 187 248 174 250 Q 161 248 159 239 Z';
                tCy = '246.5';
                tRx = '8';
                tRy = '3.2';
                break;
              case 2: // Wide open "aa"
                cavityD = 'M 150 237 Q 174 234 198 237 Q 195 262 174 265 Q 153 262 150 237 Z';
                tCy = '257.5';
                tRx = '13.5';
                tRy = '7.0';
                break;
              case 3: // Rounded "oh" / "oo"
                cavityD = 'M 162 238 Q 174 235 186 238 Q 188 258 174 262 Q 160 258 162 238 Z';
                tCy = '255.5';
                tRx = '8.2';
                tRy = '5.2';
                break;
              case 4: // Bright horizontal "ee"
                cavityD = 'M 149 239 Q 174 236 199 239 Q 194 252 174 253 Q 154 252 149 239 Z';
                tCy = '249';
                tRx = '13';
                tRy = '3.8';
                break;
            }

            mouthCavityRef.current?.setAttribute('d', cavityD);
            mouthTongueRef.current?.setAttribute('cy', tCy);
            mouthTongueRef.current?.setAttribute('rx', tRx);
            mouthTongueRef.current?.setAttribute('ry', tRy);
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [rigFailed]);

  if (rigFailed) {
    return (
      <img
        src={variant === 'head' ? RIG_ASSETS.head : RIG_ASSETS.fallbackFull}
        alt="Pink Tikky animated character"
        referrerPolicy="no-referrer"
        className={`select-none object-contain pointer-events-none bg-transparent ${className}`}
      />
    );
  }

  // Native locked 340x522 frame (tight transparent head crop for 'head' variant)
  const viewBox =
    variant === 'head'
      ? '12 -6 320 296'
      : variant === 'bust'
        ? '14 0 316 320'
        : '-24 -18 392 556';

  return (
    <div
      ref={stage3dRef}
      className={`w-full h-full will-change-transform select-none bg-transparent ${className}`}
      style={{
        transformOrigin: variant === 'head' ? '50% 50%' : '50% 60%',
        backfaceVisibility: 'visible',
        WebkitBackfaceVisibility: 'visible',
        transformStyle: 'preserve-3d',
      }}
    >
      <svg
        viewBox={viewBox}
        className="w-full h-full select-none overflow-visible"
        role="img"
        aria-label="Pink Tikky animated character"
      >
      <defs>
        {/* Pixel-matched plush skin gradients for seamless eye blinks & real-time lip-sync */}
        <radialGradient id="ptRealSkinEye" cx="50%" cy="46%" r="58%">
          <stop offset="0%" stopColor="#FFF5F9" />
          <stop offset="62%" stopColor="#FFE2EE" />
          <stop offset="100%" stopColor="#FBC7DC" />
        </radialGradient>
        <radialGradient id="ptRealSkinMouth" cx="50%" cy="38%" r="62%">
          <stop offset="0%" stopColor="#FFF0F6" />
          <stop offset="68%" stopColor="#FCD0E2" />
          <stop offset="100%" stopColor="#F5A8C8" />
        </radialGradient>
        <linearGradient id="ptRealTongue" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FF7AA8" />
          <stop offset="100%" stopColor="#D9326A" />
        </linearGradient>
        <filter id="ptSoftPatchBlur" x="-15%" y="-15%" width="130%" height="130%">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
      </defs>

      {/* Soft floating floor shadow */}
      {variant === 'full' && (
        <ellipse
          ref={shadowRef}
          cx="174"
          cy="520"
          rx="102"
          ry="16"
          fill="#5C1135"
          opacity="0.22"
        />
      )}

      {/* ROOT MULTI-PART RIG GROUP */}
      <g ref={bodyRef}>
        {/* LAYER 1: LEGS & SIGNATURE PINK BOW SHOES (Behind Skirt Hem) */}
        {variant === 'full' && (
          <g>
            <g ref={rLegRef}>
              <image
                href={RIG_ASSETS.legRight}
                x="0"
                y="0"
                width="340"
                height="522"
                preserveAspectRatio="xMidYMid meet"
                onError={() => setRigFailed(true)}
              />
            </g>
            <g ref={lLegRef}>
              <image
                href={RIG_ASSETS.legLeft}
                x="0"
                y="0"
                width="340"
                height="522"
                preserveAspectRatio="xMidYMid meet"
                onError={() => setRigFailed(true)}
              />
            </g>
          </g>
        )}

        {/* LAYER 2: LEFT ARM (Viewer's Right — Outstretched Sleeve / Swappable Open Tiger Paw) */}
        {variant !== 'head' && (
          <g ref={lArmRef}>
            <image
              ref={lArmStandardRef}
              href={RIG_ASSETS.armLeft}
              x="0"
              y="0"
              width="340"
              height="522"
              preserveAspectRatio="xMidYMid meet"
              onError={() => setRigFailed(true)}
            />
            <image
              ref={lArmOpenRef}
              href={RIG_ASSETS.armLeftOpen}
              x="0"
              y="0"
              width="340"
              height="522"
              preserveAspectRatio="xMidYMid meet"
              style={{ opacity: 0 }}
              onError={() => setRigFailed(true)}
            />
          </g>
        )}

        {/* LAYER 3: OFFICIAL TORSO, NECK BOW, "Pink Tikky" BADGE & PLEATED SKIRT */}
        {variant !== 'head' && (
          <g ref={torsoRef}>
            <image
              href={RIG_ASSETS.torso}
              x="0"
              y="0"
              width="340"
              height="522"
              preserveAspectRatio="xMidYMid meet"
              onError={() => setRigFailed(true)}
            />
          </g>
        )}

        {/* LAYER 4: OFFICIAL HEAD (100% Locked Original Proportions) + LIVE LIP-SYNC & BLINK */}
        <g ref={headRef}>
          <image
            href={RIG_ASSETS.head}
            x="0"
            y="0"
            width="340"
            height="522"
            preserveAspectRatio="xMidYMid meet"
            onError={() => setRigFailed(true)}
          />

          {/* Natural Blink Eyelid Overlay (Pixel-matched to Eyes at 116,194 & 234,194) */}
          <g ref={eyesBlinkOverlayRef} style={{ opacity: 0, pointerEvents: 'none' }}>
            <ellipse
              cx="116"
              cy="193"
              rx="34"
              ry="34"
              fill="url(#ptRealSkinEye)"
              filter="url(#ptSoftPatchBlur)"
            />
            <ellipse
              cx="234"
              cy="193"
              rx="34"
              ry="34"
              fill="url(#ptRealSkinEye)"
              filter="url(#ptSoftPatchBlur)"
            />
            <path
              d="M 88 197 Q 116 210 144 196"
              fill="none"
              stroke="#240D18"
              strokeWidth="6.2"
              strokeLinecap="round"
            />
            <path
              d="M 206 196 Q 234 210 262 197"
              fill="none"
              stroke="#240D18"
              strokeWidth="6.2"
              strokeLinecap="round"
            />
          </g>

          {/* Joyful Laughing Arc Eyes Overlay (^ ^) */}
          <g ref={eyesHappyOverlayRef} style={{ opacity: 0, pointerEvents: 'none' }}>
            <ellipse
              cx="116"
              cy="193"
              rx="35"
              ry="35"
              fill="url(#ptRealSkinEye)"
              filter="url(#ptSoftPatchBlur)"
            />
            <ellipse
              cx="234"
              cy="193"
              rx="35"
              ry="35"
              fill="url(#ptRealSkinEye)"
              filter="url(#ptSoftPatchBlur)"
            />
            <path
              d="M 89 201 Q 116 172 143 201"
              fill="none"
              stroke="#240D18"
              strokeWidth="6.8"
              strokeLinecap="round"
            />
            <path
              d="M 207 201 Q 234 172 261 201"
              fill="none"
              stroke="#240D18"
              strokeWidth="6.8"
              strokeLinecap="round"
            />
          </g>

          {/* Real-Time Lip-Sync Mouth Overlay (Aligned seamlessly at 174, 248) */}
          <g ref={mouthOverrideGroupRef} style={{ opacity: 0, pointerEvents: 'none' }}>
            {/* Soft plush skin patch cleanly covering static open mouth during syllable closure */}
            <ellipse
              cx="174"
              cy="249"
              rx="28"
              ry="20"
              fill="url(#ptRealSkinMouth)"
              filter="url(#ptSoftPatchBlur)"
            />
            {/* Closed sweet smile (:3) between syllables */}
            <path
              ref={mouthSmileRef}
              d="M 150 237 Q 162 246 174 238 Q 186 246 198 237"
              fill="none"
              stroke="#5A102C"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            {/* Dynamic Open Syllable Cavity + Tongue */}
            <g ref={mouthOpenGroupRef} style={{ opacity: 0 }}>
              <path
                ref={mouthCavityRef}
                d="M 155 239 Q 174 236 193 239 Q 191 257 174 260 Q 157 257 155 239 Z"
                fill="#4D0C23"
                stroke="#3A081A"
                strokeWidth="2.2"
              />
              <ellipse
                ref={mouthTongueRef}
                cx="174"
                cy="254"
                rx="11"
                ry="5.5"
                fill="url(#ptRealTongue)"
              />
            </g>
          </g>
        </g>

        {/* LAYER 5: RIGHT ARM & WAVING PINK TIGER PAW (Viewer's Left — Front Layer for Clear Waving & Signing!) */}
        {variant !== 'head' && (
          <g ref={rArmRef}>
            <image
              href={RIG_ASSETS.armRight}
              x="0"
              y="0"
              width="340"
              height="522"
              preserveAspectRatio="xMidYMid meet"
              onError={() => setRigFailed(true)}
            />
          </g>
        )}
      </g>
      </svg>
    </div>
  );
};
