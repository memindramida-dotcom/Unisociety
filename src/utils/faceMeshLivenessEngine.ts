/**
 * faceMeshLivenessEngine.ts
 * Zero-PII Client-Side 3D Face Mesh Liveness, Anti-Rerun & AR Beauty Landmark Engine.
 *
 * Uses @mediapipe/tasks-vision (FaceLandmarker: 478 3D landmarks + 52 Blendshapes +
 * 4x4 Facial Transformation Matrix) as a single shared on-device singleton across:
 * 1. Front Entry Gate (FaceLivenessModal)
 * 2. PopLive Pre-Live Head-Turn Liveness & In-Live Anti-Rerun Monitor
 * 3. AR Beauty 3D (webglFaceWarpEngine + AutoBeautyProfileEngine)
 *
 * Strictly Zero-PII:
 * - Zero image/video uploads, zero face embeddings saved to disk/Firestore/server.
 * - All pixel/dHash buffers live strictly in volatile RAM and are wiped on stop/dispose.
 */

import {
  FaceLandmarker,
  FilesetResolver,
  type FaceLandmarkerResult,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision';
import { getPiSession } from './piIntegration';

const LOCAL_WASM_ROOT = '/mediapipe-wasm';
const CDN_WASM_ROOT = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const FACE_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

export type LivenessChallengeType = 'turn_left' | 'turn_right' | 'blink' | 'nod';
export type LivenessMode = 'entry' | 'prelive' | 'ping';
export type CreatorTrustTier =
  | 'pi_kyc_verified'
  | 'liveness_verified_pending_kyc'
  | 'unverified';

export interface LivenessChallengeStep {
  id: string;
  type: LivenessChallengeType;
  labelTh: string;
  hintTh: string;
  timeoutMs: number;
}

export interface HeadPose3D {
  /** Degrees: negative = user turns own head left, positive = user turns own head right */
  yawDeg: number;
  /** Degrees: positive = nodding chin down, negative = tilting chin up */
  pitchDeg: number;
  /** Degrees: head roll/tilt */
  rollDeg: number;
}

export interface FaceMeshFrameAnalysis {
  timestampMs: number;
  faceCount: number;
  hasFace: boolean;
  pose: HeadPose3D;
  blinkLeft: number;
  blinkRight: number;
  blinkAvg: number;
  smileAvg: number;
  /** 3D nose-vs-cheek depth relief (higher = real 3D human face, near 0 = flat 2D photo) */
  parallax3DScore: number;
  /** True when face is reasonably centered & large enough inside frame */
  centeredInFrame: boolean;
  /** Normalized 478 landmarks for primary detected face (transient in-memory only) */
  landmarks: NormalizedLandmark[] | null;
  /** All detected faces (up to 2) for multi-seat AR Beauty */
  allFacesLandmarks: NormalizedLandmark[][];
}

export interface VirtualCameraCheckResult {
  allowed: boolean;
  isVirtual: boolean;
  deviceLabel: string;
  deviceId: string;
  reason?: string;
}

export interface LiveHostAttestation {
  attestationId: string;
  mode: LivenessMode;
  trustTier: CreatorTrustTier;
  piVerified: boolean;
  piUsername?: string;
  challengesPassed: LivenessChallengeType[];
  parallaxScore: number;
  cameraFingerprint: string;
  issuedAt: number;
  expiresAt: number;
  proofHash: string;
}

export interface MediaPipeFaceWarpAdapter {
  leftCheekbone: { x: number; y: number };
  rightCheekbone: { x: number; y: number };
  leftJaw: { x: number; y: number };
  rightJaw: { x: number; y: number };
  noseCenter: { x: number; y: number };
  chinTip: { x: number; y: number };
  faceRadius: number;
  box: { x: number; y: number; width: number; height: number };
}

// ============================================================================
// 1. SINGLETON MEDIAPIPE FACELANDMARKER (478 3D LANDMARKS + BLENDSHAPES)
// ============================================================================

let sharedLandmarker: FaceLandmarker | null = null;
let landmarkerInitPromise: Promise<FaceLandmarker> | null = null;
let lastDetectTimestampMs = 0;

async function createFaceLandmarkerInstance(): Promise<FaceLandmarker> {
  let visionFileset;
  try {
    visionFileset = await FilesetResolver.forVisionTasks(LOCAL_WASM_ROOT);
  } catch {
    visionFileset = await FilesetResolver.forVisionTasks(CDN_WASM_ROOT);
  }

  const baseConfig = {
    runningMode: 'VIDEO' as const,
    numFaces: 2,
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: true,
    minFaceDetectionConfidence: 0.52,
    minFacePresenceConfidence: 0.52,
    minTrackingConfidence: 0.5,
  };

  try {
    return await FaceLandmarker.createFromOptions(visionFileset, {
      ...baseConfig,
      baseOptions: {
        modelAssetPath: FACE_LANDMARKER_MODEL_URL,
        delegate: 'GPU',
      },
    });
  } catch {
    // Graceful CPU fallback for older/low-end mobile GPUs
    return await FaceLandmarker.createFromOptions(visionFileset, {
      ...baseConfig,
      baseOptions: {
        modelAssetPath: FACE_LANDMARKER_MODEL_URL,
        delegate: 'CPU',
      },
    });
  }
}

export async function getFaceLandmarkerSingleton(): Promise<FaceLandmarker> {
  if (sharedLandmarker) return sharedLandmarker;
  if (!landmarkerInitPromise) {
    landmarkerInitPromise = createFaceLandmarkerInstance()
      .then((instance) => {
        sharedLandmarker = instance;
        return instance;
      })
      .catch((err) => {
        landmarkerInitPromise = null;
        throw err;
      });
  }
  return landmarkerInitPromise;
}

export function isFaceLandmarkerReady(): boolean {
  return sharedLandmarker !== null;
}

function nextMonotonicTimestamp(): number {
  const now = Math.round(performance.now());
  if (now <= lastDetectTimestampMs) {
    lastDetectTimestampMs += 1;
  } else {
    lastDetectTimestampMs = now;
  }
  return lastDetectTimestampMs;
}

// ============================================================================
// 2. 3D POSE (YAW/PITCH/ROLL), BLENDSHAPES & 3D PARALLAX CALCULATION
// ============================================================================

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function readBlendshapeScore(
  result: FaceLandmarkerResult,
  faceIndex: number,
  categoryName: string
): number {
  const list = result.faceBlendshapes?.[faceIndex]?.categories;
  if (!list) return 0;
  for (let i = 0; i < list.length; i += 1) {
    if (list[i].categoryName === categoryName) {
      return list[i].score;
    }
  }
  return 0;
}

/**
 * Extracts 3D head orientation (Yaw, Pitch, Roll in degrees) from MediaPipe's
 * 4x4 facial transformation matrix, with geometric landmark cross-check.
 *
 * Sign convention (aligned with user's natural mirrored selfie preview):
 * - Turning user's OWN head LEFT -> negative yawDeg (e.g. -22 deg)
 * - Turning user's OWN head RIGHT -> positive yawDeg (e.g. +22 deg)
 * - Nodding chin DOWN -> positive pitchDeg
 */
function computeHeadPose3D(
  result: FaceLandmarkerResult,
  landmarks: NormalizedLandmark[]
): HeadPose3D {
  // Geometric nose-to-cheek ratio gives unmistakable user-facing yaw sign on raw front camera
  const nose = landmarks[1];
  const leftOuter = landmarks[234]; // raw image left side of face
  const rightOuter = landmarks[454]; // raw image right side of face
  const forehead = landmarks[10];
  const chin = landmarks[152];

  const faceWidth = Math.max(0.01, Math.abs(rightOuter.x - leftOuter.x));
  const midX = (leftOuter.x + rightOuter.x) * 0.5;
  // On raw (unmirrored) front camera: turning user's own LEFT moves nose toward rightOuter (+x)
  // Turning user's own RIGHT moves nose toward leftOuter (-x)
  const rawOffsetRatio = (nose.x - midX) / (faceWidth * 0.5);
  const geomYawDeg = clamp(-rawOffsetRatio * 52, -65, 65);

  const faceHeight = Math.max(0.01, Math.abs(chin.y - forehead.y));
  const midY = (forehead.y + chin.y) * 0.5;
  const geomPitchDeg = clamp(((nose.y - midY) / (faceHeight * 0.5)) * 48, -50, 50);

  const eyeLeft = landmarks[33];
  const eyeRight = landmarks[263];
  const geomRollDeg = (Math.atan2(eyeRight.y - eyeLeft.y, eyeRight.x - eyeLeft.x) * 180) / Math.PI;

  const mat = result.facialTransformationMatrixes?.[0]?.data;
  if (mat && mat.length >= 16) {
    // MediaPipe outputs column-major 4x4 matrix; extract Euler angles in degrees
    const r00 = mat[0];
    const r10 = mat[1];
    const r20 = mat[2];
    const r21 = mat[6];
    const r22 = mat[10];
    const sy = Math.sqrt(r00 * r00 + r10 * r10);

    let pitchMat = 0;
    let yawMat = 0;
    let rollMat = 0;
    if (sy > 1e-5) {
      pitchMat = (Math.atan2(r21, r22) * 180) / Math.PI;
      yawMat = (Math.atan2(-r20, sy) * 180) / Math.PI;
      rollMat = (Math.atan2(r10, r00) * 180) / Math.PI;
    }

    // Align matrix yaw magnitude with user-natural sign from geometric nose offset
    const alignedYaw =
      Math.abs(geomYawDeg) > 4
        ? Math.sign(geomYawDeg) * (Math.abs(yawMat) * 0.65 + Math.abs(geomYawDeg) * 0.35)
        : yawMat * 0.6 + geomYawDeg * 0.4;

    return {
      yawDeg: clamp(alignedYaw, -70, 70),
      pitchDeg: clamp(-pitchMat * 0.65 + geomPitchDeg * 0.35, -55, 55),
      rollDeg: clamp(rollMat * 0.6 + geomRollDeg * 0.4, -45, 45),
    };
  }

  return {
    yawDeg: geomYawDeg,
    pitchDeg: geomPitchDeg,
    rollDeg: clamp(geomRollDeg, -45, 45),
  };
}

/**
 * Computes 3D nose-vs-cheek depth relief (0..1) from MediaPipe 3D z-coordinates.
 * Real human faces have prominent forward nose z-depth relative to cheeks/ears.
 */
function computeParallax3DScore(landmarks: NormalizedLandmark[]): number {
  const nose = landmarks[1];
  const leftCheek = landmarks[234];
  const rightCheek = landmarks[454];
  const forehead = landmarks[10];
  const chin = landmarks[152];
  if (!nose || !leftCheek || !rightCheek || !forehead || !chin) return 0;

  const faceWidth = Math.max(0.01, Math.hypot(rightCheek.x - leftCheek.x, rightCheek.y - leftCheek.y));
  const avgSideZ = (leftCheek.z + rightCheek.z) * 0.5;
  // In MediaPipe FaceLandmarker, points closer to camera have MORE NEGATIVE z
  const noseProtrusion = (avgSideZ - nose.z) / faceWidth;
  // Also measure chin/forehead z curvature
  const verticalDepth = Math.abs(forehead.z - nose.z) / faceWidth;
  return clamp(noseProtrusion * 2.1 + verticalDepth * 0.6, 0, 1);
}

export function detectFaceMeshFromVideo(
  landmarker: FaceLandmarker,
  video: HTMLVideoElement
): FaceMeshFrameAnalysis {
  const timestampMs = nextMonotonicTimestamp();
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return {
      timestampMs,
      faceCount: 0,
      hasFace: false,
      pose: { yawDeg: 0, pitchDeg: 0, rollDeg: 0 },
      blinkLeft: 0,
      blinkRight: 0,
      blinkAvg: 0,
      smileAvg: 0,
      parallax3DScore: 0,
      centeredInFrame: false,
      landmarks: null,
      allFacesLandmarks: [],
    };
  }

  const result = landmarker.detectForVideo(video, timestampMs);
  const allFaces = result.faceLandmarks ?? [];
  const primary = allFaces[0] ?? null;

  if (!primary || primary.length < 400) {
    return {
      timestampMs,
      faceCount: allFaces.length,
      hasFace: false,
      pose: { yawDeg: 0, pitchDeg: 0, rollDeg: 0 },
      blinkLeft: 0,
      blinkRight: 0,
      blinkAvg: 0,
      smileAvg: 0,
      parallax3DScore: 0,
      centeredInFrame: false,
      landmarks: null,
      allFacesLandmarks: allFaces,
    };
  }

  const pose = computeHeadPose3D(result, primary);
  const blinkLeft = readBlendshapeScore(result, 0, 'eyeBlinkLeft');
  const blinkRight = readBlendshapeScore(result, 0, 'eyeBlinkRight');
  const blinkAvg = (blinkLeft + blinkRight) * 0.5;
  const smileLeft = readBlendshapeScore(result, 0, 'mouthSmileLeft');
  const smileRight = readBlendshapeScore(result, 0, 'mouthSmileRight');
  const smileAvg = (smileLeft + smileRight) * 0.5;
  const parallax3DScore = computeParallax3DScore(primary);

  const nose = primary[1];
  const leftOuter = primary[234];
  const rightOuter = primary[454];
  const faceWidth = Math.abs(rightOuter.x - leftOuter.x);
  const centeredInFrame =
    nose.x >= 0.22 &&
    nose.x <= 0.78 &&
    nose.y >= 0.18 &&
    nose.y <= 0.82 &&
    faceWidth >= 0.14 &&
    faceWidth <= 0.82;

  return {
    timestampMs,
    faceCount: allFaces.length,
    hasFace: true,
    pose,
    blinkLeft,
    blinkRight,
    blinkAvg,
    smileAvg,
    parallax3DScore,
    centeredInFrame,
    landmarks: primary,
    allFacesLandmarks: allFaces,
  };
}

// ============================================================================
// 3. RANDOMIZED ACTIVE LIVENESS CHALLENGE GENERATOR & STATE EVALUATOR
// ============================================================================

const CHALLENGE_META: Record<
  LivenessChallengeType,
  { labelTh: string; hintTh: string }
> = {
  turn_left: {
    labelTh: 'หันหน้าซ้าย',
    hintTh: 'ค่อยๆ หันหน้าไปทางซ้าย (> 18°) แล้วมองกลับมาค่ะ',
  },
  turn_right: {
    labelTh: 'หันหน้าขวา',
    hintTh: 'ค่อยๆ หันหน้าไปทางขวา (> 18°) แล้วมองกลับมาค่ะ',
  },
  blink: {
    labelTh: 'กะพริบตา',
    hintTh: 'มองกล้องแล้วกะพริบตา 1–2 ครั้งตามธรรมชาติค่ะ',
  },
  nod: {
    labelTh: 'พยักหน้า',
    hintTh: 'พยักหน้าลง-ขึ้นเบาๆ 1 ครั้งเพื่อยืนยันตัวจริงค่ะ',
  },
};

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createLivenessChallengeSequence(mode: LivenessMode): LivenessChallengeStep[] {
  const now = Date.now().toString(36);
  const makeStep = (type: LivenessChallengeType, idx: number, timeoutMs: number): LivenessChallengeStep => ({
    id: `chg_${now}_${idx}_${type}`,
    type,
    labelTh: CHALLENGE_META[type].labelTh,
    hintTh: CHALLENGE_META[type].hintTh,
    timeoutMs,
  });

  if (mode === 'prelive') {
    // Fast 3-5s randomized Left->Right or Right->Left 3D Head-Turn Liveness before going live
    const order: LivenessChallengeType[] =
      Math.random() < 0.5 ? ['turn_left', 'turn_right'] : ['turn_right', 'turn_left'];
    return order.map((t, i) => makeStep(t, i, 12_000));
  }

  if (mode === 'ping') {
    // Quick 1-step random In-Live Anti-Rerun Liveness Ping
    const pool: LivenessChallengeType[] = ['nod', 'blink', 'turn_left', 'turn_right'];
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    return [makeStep(chosen, 0, 15_000)];
  }

  // Front Entry Gate: 3 randomized challenges — always includes at least 1 head turn + 2 others
  const primaryTurn: LivenessChallengeType = Math.random() < 0.5 ? 'turn_left' : 'turn_right';
  const secondaryTurn: LivenessChallengeType = primaryTurn === 'turn_left' ? 'turn_right' : 'turn_left';
  const extras = shuffleArray<LivenessChallengeType>([secondaryTurn, 'blink', 'nod']).slice(0, 2);
  const sequence = shuffleArray<LivenessChallengeType>([primaryTurn, ...extras]);
  return sequence.map((t, i) => makeStep(t, i, 14_000));
}

export interface ChallengeTrackerState {
  stepIndex: number;
  stepStartedAt: number;
  neutralFrames: number;
  baselinePitchDeg: number | null;
  blinkClosedSeen: boolean;
  nodDownSeen: boolean;
  holdFrames: number;
  minYawSeen: number;
  maxYawSeen: number;
  parallaxSamples: number[];
  completedTypes: LivenessChallengeType[];
}

export function createChallengeTrackerState(): ChallengeTrackerState {
  return {
    stepIndex: 0,
    stepStartedAt: Date.now(),
    neutralFrames: 0,
    baselinePitchDeg: null,
    blinkClosedSeen: false,
    nodDownSeen: false,
    holdFrames: 0,
    minYawSeen: 0,
    maxYawSeen: 0,
    parallaxSamples: [],
    completedTypes: [],
  };
}

export interface ChallengeEvalOutcome {
  status: 'in_progress' | 'step_completed' | 'all_passed' | 'timeout' | 'spoof_flat_2d';
  progressPct: number;
  hintTh: string;
  currentStepIndex: number;
  avgParallaxScore: number;
}

export function evaluateLivenessChallengeFrame(
  analysis: FaceMeshFrameAnalysis,
  steps: LivenessChallengeStep[],
  tracker: ChallengeTrackerState,
  nowMs = Date.now()
): ChallengeEvalOutcome {
  const totalSteps = Math.max(1, steps.length);
  const currentStep = steps[tracker.stepIndex];
  if (!currentStep) {
    const avgP =
      tracker.parallaxSamples.length > 0
        ? tracker.parallaxSamples.reduce((a, b) => a + b, 0) / tracker.parallaxSamples.length
        : 0.3;
    return {
      status: 'all_passed',
      progressPct: 100,
      hintTh: 'ยืนยันใบหน้า 3 มิติสำเร็จแล้ว!',
      currentStepIndex: totalSteps,
      avgParallaxScore: avgP,
    };
  }

  // Check step timeout
  if (nowMs - tracker.stepStartedAt > currentStep.timeoutMs) {
    return {
      status: 'timeout',
      progressPct: Math.round((tracker.stepIndex / totalSteps) * 100),
      hintTh: `หมดเวลาสำหรับท่า "${currentStep.labelTh}" กรุณาลองใหม่อีกครั้งค่ะ`,
      currentStepIndex: tracker.stepIndex,
      avgParallaxScore: 0,
    };
  }

  if (!analysis.hasFace) {
    return {
      status: 'in_progress',
      progressPct: Math.round((tracker.stepIndex / totalSteps) * 100),
      hintTh: 'ไม่พบใบหน้ามนุษย์ในกรอบ กรุณาขยับใบหน้าเข้ากลางกรอบวงรีค่ะ',
      currentStepIndex: tracker.stepIndex,
      avgParallaxScore: 0,
    };
  }

  if (analysis.faceCount > 1) {
    return {
      status: 'in_progress',
      progressPct: Math.round((tracker.stepIndex / totalSteps) * 100),
      hintTh: 'ตรวจพบมากกว่า 1 ใบหน้า กรุณาให้เหลือเฉพาะใบหน้าของคุณเพียงคนเดียวค่ะ',
      currentStepIndex: tracker.stepIndex,
      avgParallaxScore: 0,
    };
  }

  if (!analysis.centeredInFrame) {
    return {
      status: 'in_progress',
      progressPct: Math.round((tracker.stepIndex / totalSteps) * 100),
      hintTh: 'ขยับใบหน้าให้อยู่กลางกรอบและระยะพอดีกับกล้องค่ะ',
      currentStepIndex: tracker.stepIndex,
      avgParallaxScore: analysis.parallax3DScore,
    };
  }

  // Record 3D parallax & yaw span across real movement
  tracker.parallaxSamples.push(analysis.parallax3DScore);
  if (tracker.parallaxSamples.length > 45) tracker.parallaxSamples.shift();
  tracker.minYawSeen = Math.min(tracker.minYawSeen, analysis.pose.yawDeg);
  tracker.maxYawSeen = Math.max(tracker.maxYawSeen, analysis.pose.yawDeg);

  if (tracker.baselinePitchDeg === null) {
    tracker.baselinePitchDeg = analysis.pose.pitchDeg;
  } else {
    tracker.baselinePitchDeg = tracker.baselinePitchDeg * 0.92 + analysis.pose.pitchDeg * 0.08;
  }

  let stepPassed = false;
  let subProgress = 0.15;

  if (currentStep.type === 'turn_left') {
    const yawLeft = -analysis.pose.yawDeg; // positive when turning left
    subProgress = clamp(yawLeft / 18, 0.1, 0.95);
    if (yawLeft >= 18) {
      tracker.holdFrames += 1;
      if (tracker.holdFrames >= 2) stepPassed = true;
    } else {
      tracker.holdFrames = Math.max(0, tracker.holdFrames - 1);
    }
  } else if (currentStep.type === 'turn_right') {
    const yawRight = analysis.pose.yawDeg; // positive when turning right
    subProgress = clamp(yawRight / 18, 0.1, 0.95);
    if (yawRight >= 18) {
      tracker.holdFrames += 1;
      if (tracker.holdFrames >= 2) stepPassed = true;
    } else {
      tracker.holdFrames = Math.max(0, tracker.holdFrames - 1);
    }
  } else if (currentStep.type === 'blink') {
    if (analysis.blinkAvg >= 0.42 || (analysis.blinkLeft >= 0.45 && analysis.blinkRight >= 0.45)) {
      tracker.blinkClosedSeen = true;
      subProgress = 0.65;
    } else if (tracker.blinkClosedSeen && analysis.blinkAvg < 0.28) {
      stepPassed = true;
      subProgress = 1;
    } else {
      subProgress = 0.2;
    }
  } else if (currentStep.type === 'nod') {
    const pitchDelta = analysis.pose.pitchDeg - (tracker.baselinePitchDeg ?? 0);
    if (pitchDelta >= 7.5 || analysis.pose.pitchDeg >= 12) {
      tracker.nodDownSeen = true;
      subProgress = 0.65;
    } else if (tracker.nodDownSeen && pitchDelta <= 3.5) {
      stepPassed = true;
      subProgress = 1;
    } else {
      subProgress = clamp(Math.max(0, pitchDelta) / 8, 0.15, 0.6);
    }
  }

  const avgParallax =
    tracker.parallaxSamples.reduce((a, b) => a + b, 0) / Math.max(1, tracker.parallaxSamples.length);

  if (stepPassed) {
    tracker.completedTypes.push(currentStep.type);
    tracker.stepIndex += 1;
    tracker.stepStartedAt = nowMs;
    tracker.holdFrames = 0;
    tracker.blinkClosedSeen = false;
    tracker.nodDownSeen = false;

    if (tracker.stepIndex >= totalSteps) {
      // Anti-flat-photo 3D parallax check (real faces consistently score > 0.09 on MediaPipe 3D mesh)
      if (avgParallax < 0.065) {
        return {
          status: 'spoof_flat_2d',
          progressPct: 0,
          hintTh: 'ตรวจพบความลึกใบหน้า 3 มิติต่ำผิดปกติ (อาจเป็นภาพถ่ายแบน) กรุณาสแกนด้วยใบหน้าจริงค่ะ',
          currentStepIndex: 0,
          avgParallaxScore: avgParallax,
        };
      }
      return {
        status: 'all_passed',
        progressPct: 100,
        hintTh: 'ยืนยันใบหน้า 3 มิติสำเร็จ 100%!',
        currentStepIndex: totalSteps,
        avgParallaxScore: avgParallax,
      };
    }

    const nextStep = steps[tracker.stepIndex];
    return {
      status: 'step_completed',
      progressPct: Math.round((tracker.stepIndex / totalSteps) * 100),
      hintTh: `ผ่านแล้ว! ต่อไป: ${nextStep.hintTh}`,
      currentStepIndex: tracker.stepIndex,
      avgParallaxScore: avgParallax,
    };
  }

  const basePct = (tracker.stepIndex / totalSteps) * 100;
  const stepSpan = 100 / totalSteps;
  const progressPct = Math.min(99, Math.round(basePct + subProgress * stepSpan));

  return {
    status: 'in_progress',
    progressPct,
    hintTh: `ท่าที่ ${tracker.stepIndex + 1}/${totalSteps}: ${currentStep.hintTh}`,
    currentStepIndex: tracker.stepIndex,
    avgParallaxScore: avgParallax,
  };
}

// ============================================================================
// 4. VIRTUAL CAMERA / OBS GUARD
// ============================================================================

const VIRTUAL_CAMERA_PATTERNS =
  /\b(obs|virtual|manycam|snap\s*camera|splitcam|camtwist|v4l2loopback|epoccam|iriun|xsplit|youcam|mmhmm|e2esoft|vcam|ndi\s*webcam|fake\s*video|screen\s*capture|droidcam\s*virtual|altercam|sparkocam|chromacam|prism\s*live)\b/i;

export async function inspectStreamForVirtualCamera(
  stream: MediaStream | null
): Promise<VirtualCameraCheckResult> {
  if (!stream) {
    return {
      allowed: false,
      isVirtual: false,
      deviceLabel: '',
      deviceId: '',
      reason: 'ไม่พบสัญญาณกล้องวิดีโอ',
    };
  }

  const videoTrack = stream.getVideoTracks()[0];
  if (!videoTrack || videoTrack.readyState !== 'live') {
    return {
      allowed: false,
      isVirtual: false,
      deviceLabel: '',
      deviceId: '',
      reason: 'แทร็กกล้องไม่พร้อมใช้งานหรือถูกตัดการเชื่อมต่อ',
    };
  }

  const settings = typeof videoTrack.getSettings === 'function' ? videoTrack.getSettings() : {};
  const deviceId = settings.deviceId || '';
  let label = (videoTrack.label || '').trim();

  if (!label && typeof navigator !== 'undefined' && navigator.mediaDevices?.enumerateDevices) {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const matched = devices.find((d) => d.kind === 'videoinput' && d.deviceId === deviceId);
      if (matched?.label) label = matched.label.trim();
    } catch {
      // Ignore enumerateDevices restrictions
    }
  }

  if (label && VIRTUAL_CAMERA_PATTERNS.test(label)) {
    return {
      allowed: false,
      isVirtual: true,
      deviceLabel: label,
      deviceId,
      reason: `ตรวจพบกล้องเสมือน (${label}) — ไม่อนุญาตให้ใช้ OBS หรือซอฟต์แวร์กล้องจำลองเพื่อป้องกันคลิปวีดีโอรีรัน กรุณาเลือกกล้องจริงของอุปกรณ์ค่ะ`,
    };
  }

  return {
    allowed: true,
    isVirtual: false,
    deviceLabel: label || 'Hardware Camera',
    deviceId,
  };
}

// ============================================================================
// 5. PERCEPTUAL 64-BIT dHASH LOOP / RERUN / STATIC-FREEZE DETECTOR (RAM ONLY)
// ============================================================================

interface DHashSample {
  hash: bigint;
  timestampMs: number;
}

export interface LoopMonitorVerdict {
  status: 'ok' | 'static_freeze' | 'video_loop';
  detail?: string;
}

function hammingDistance64(a: bigint, b: bigint): number {
  let diff = a ^ b;
  let count = 0;
  while (diff !== 0n) {
    diff &= diff - 1n;
    count += 1;
  }
  return count;
}

/**
 * Computes a 64-bit Perceptual Difference Hash (9x8 grayscale grid) in volatile RAM
 * and retains a 90-second rolling window to detect rerun loops & static photo/freeze spoofs.
 */
export class FrameLoopDetector {
  private readonly maxWindowMs = 90_000;
  private readonly samples: DHashSample[] = [];
  private readonly canvas: HTMLCanvasElement | null;
  private readonly ctx: CanvasRenderingContext2D | null;
  private consecutiveStaticCount = 0;

  constructor() {
    if (typeof document !== 'undefined') {
      this.canvas = document.createElement('canvas');
      this.canvas.width = 9;
      this.canvas.height = 8;
      this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    } else {
      this.canvas = null;
      this.ctx = null;
    }
  }

  public sampleVideo(video: HTMLVideoElement, nowMs = Date.now()): LoopMonitorVerdict {
    if (!this.canvas || !this.ctx || video.readyState < 2 || video.videoWidth === 0) {
      return { status: 'ok' };
    }

    this.ctx.drawImage(video, 0, 0, 9, 8);
    let data: Uint8ClampedArray;
    try {
      data = this.ctx.getImageData(0, 0, 9, 8).data;
    } catch {
      return { status: 'ok' };
    }

    let hash = 0n;
    let bitIndex = 0n;
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const iLeft = (y * 9 + x) * 4;
        const iRight = (y * 9 + (x + 1)) * 4;
        const lumaLeft = (data[iLeft] * 77 + data[iLeft + 1] * 150 + data[iLeft + 2] * 29) >> 8;
        const lumaRight = (data[iRight] * 77 + data[iRight + 1] * 150 + data[iRight + 2] * 29) >> 8;
        if (lumaLeft > lumaRight) {
          hash |= 1n << bitIndex;
        }
        bitIndex += 1n;
      }
    }

    // Evict samples older than 90 seconds
    while (this.samples.length > 0 && nowMs - this.samples[0].timestampMs > this.maxWindowMs) {
      this.samples.shift();
    }

    // 1. Static / Frozen Frame check (e.g. still image held motionless or frozen stream)
    if (this.samples.length > 0) {
      const prev = this.samples[this.samples.length - 1];
      const dist = hammingDistance64(hash, prev.hash);
      if (dist <= 1) {
        this.consecutiveStaticCount += 1;
      } else {
        this.consecutiveStaticCount = 0;
      }
    }

    this.samples.push({ hash, timestampMs: nowMs });

    if (this.consecutiveStaticCount >= 8) {
      return {
        status: 'static_freeze',
        detail: 'ตรวจพบภาพค้างนิ่งผิดปกติต่อเนื่อง (อาจเป็นภาพนิ่งหรือสตรีมหยุดทำงาน)',
      };
    }

    // 2. Repeating Video Loop / Rerun check (compare last 4 samples against any 4-sample block >= 10s earlier)
    const seqLen = 4;
    if (this.samples.length >= seqLen + 5) {
      const tailStart = this.samples.length - seqLen;
      const tailOldestTs = this.samples[tailStart].timestampMs;
      // Ensure the tail itself is actually changing (not just static) so we don't double-flag static
      let tailVariance = 0;
      for (let k = 0; k < seqLen - 1; k += 1) {
        tailVariance += hammingDistance64(
          this.samples[tailStart + k].hash,
          this.samples[tailStart + k + 1].hash
        );
      }

      if (tailVariance >= 8) {
        for (let i = 0; i <= tailStart - seqLen - 1; i += 1) {
          const blockNewestTs = this.samples[i + seqLen - 1].timestampMs;
          if (tailOldestTs - blockNewestTs < 10_000) continue;

          let totalDist = 0;
          for (let k = 0; k < seqLen; k += 1) {
            totalDist += hammingDistance64(this.samples[i + k].hash, this.samples[tailStart + k].hash);
          }
          const avgDist = totalDist / seqLen;
          if (avgDist <= 3.5) {
            return {
              status: 'video_loop',
              detail: 'ตรวจพบรูปแบบภาพวนซ้ำเหมือนคลิปวีดีโอรีรัน — ระบบขอตรวจสอบความเคลื่อนไหวสดทันที',
            };
          }
        }
      }
    }

    return { status: 'ok' };
  }

  public reset(): void {
    this.samples.length = 0;
    this.consecutiveStaticCount = 0;
  }

  public dispose(): void {
    this.reset();
    if (this.ctx && this.canvas) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }
}

// ============================================================================
// 6. ZERO-PII CRYPTOGRAPHIC SESSION ATTESTATION & TIERED TRUST RESOLVER
// ============================================================================

const ENTRY_ATTESTATION_SESSION_KEY = 'unisociety_liveness_attestation_v2';
let latestLiveAttestation: LiveHostAttestation | null = null;

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Safe fallback hash if subtle crypto unavailable in non-secure context
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16).padStart(8, '0')}`;
}

export function isVerifiedRealPiSession(): boolean {
  const pi = getPiSession();
  return Boolean(pi && pi.username && pi.verified && !pi.isFallback);
}

export function resolveCreatorTrustTier(hasLocalHumanVerifiedFlag = false): CreatorTrustTier {
  if (isVerifiedRealPiSession()) {
    return 'pi_kyc_verified';
  }
  if (
    hasLocalHumanVerifiedFlag ||
    (latestLiveAttestation && latestLiveAttestation.expiresAt > Date.now())
  ) {
    return 'liveness_verified_pending_kyc';
  }
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const raw = window.sessionStorage.getItem(ENTRY_ATTESTATION_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LiveHostAttestation>;
        if (typeof parsed.expiresAt === 'number' && parsed.expiresAt > Date.now() && parsed.proofHash) {
          return 'liveness_verified_pending_kyc';
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return 'unverified';
}

export async function issueLivenessAttestation(params: {
  mode: LivenessMode;
  challengesPassed: LivenessChallengeType[];
  parallaxScore: number;
  deviceId: string;
  deviceLabel: string;
}): Promise<LiveHostAttestation> {
  const issuedAt = Date.now();
  // Pre-live attestation valid for 15 minutes (renewed via In-Live Ping); entry valid for 12 hours in session
  const ttlMs = params.mode === 'entry' ? 12 * 60 * 60 * 1000 : 15 * 60 * 1000;
  const expiresAt = issuedAt + ttlMs;
  const pi = getPiSession();
  const piVerified = Boolean(pi && pi.username && pi.verified && !pi.isFallback);
  const trustTier: CreatorTrustTier = piVerified
    ? 'pi_kyc_verified'
    : 'liveness_verified_pending_kyc';

  const nonce = Math.random().toString(36).slice(2, 10);
  const attestationId = `att_${issuedAt.toString(36)}_${nonce}`;
  const cameraFingerprint = (
    await sha256Hex(`${params.deviceId}|${params.deviceLabel}|${nonce}`)
  ).slice(0, 24);

  const canonical = [
    attestationId,
    params.mode,
    trustTier,
    piVerified ? pi?.username || '' : '',
    params.challengesPassed.join(','),
    params.parallaxScore.toFixed(3),
    cameraFingerprint,
    String(issuedAt),
    String(expiresAt),
  ].join('|');

  const proofHash = await sha256Hex(canonical);

  const attestation: LiveHostAttestation = {
    attestationId,
    mode: params.mode,
    trustTier,
    piVerified,
    piUsername: piVerified ? (pi?.username ?? undefined) : undefined,
    challengesPassed: [...params.challengesPassed],
    parallaxScore: Number(params.parallaxScore.toFixed(3)),
    cameraFingerprint,
    issuedAt,
    expiresAt,
    proofHash,
  };

  latestLiveAttestation = attestation;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(ENTRY_ATTESTATION_SESSION_KEY, JSON.stringify(attestation));
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
  return attestation;
}

export function getLatestLiveAttestation(): LiveHostAttestation | null {
  if (latestLiveAttestation && latestLiveAttestation.expiresAt > Date.now()) {
    return latestLiveAttestation;
  }
  return null;
}

// ============================================================================
// 7. AR BEAUTY 3D ADAPTER (478-POINT MEDIAPIPE -> WEBGL FACE WARP LANDMARKS)
// ============================================================================

/**
 * Converts real MediaPipe 478 normalized face landmarks into the exact 6-point
 * FaceWarpLandmarks + bounding box required by ProWebGLFaceWarpRenderer so AR Beauty 3D
 * stays locked onto the face during left/right head turns & nods.
 */
export function extractFaceWarpLandmarksFromMediaPipe(
  landmarks: NormalizedLandmark[],
  aspectRatio: number,
  mirrored = true
): MediaPipeFaceWarpAdapter | null {
  if (!landmarks || landmarks.length < 400) return null;

  const mapPt = (idx: number) => {
    const p = landmarks[idx];
    return {
      x: clamp(mirrored ? 1 - p.x : p.x, 0.02, 0.98),
      y: clamp(p.y, 0.02, 0.98),
    };
  };

  // MediaPipe Face Mesh canonical indices:
  // #116 = user's left cheekbone, #345 = user's right cheekbone
  // #172 = user's left jaw, #397 = user's right jaw
  // #1 = nose tip/center, #152 = chin tip, #10 = forehead top
  const rawLeftCheek = mapPt(116);
  const rawRightCheek = mapPt(345);
  const rawLeftJaw = mapPt(172);
  const rawRightJaw = mapPt(397);

  // Keep screen-left / screen-right ordering consistent regardless of mirroring
  const leftCheekbone = rawLeftCheek.x <= rawRightCheek.x ? rawLeftCheek : rawRightCheek;
  const rightCheekbone = rawLeftCheek.x <= rawRightCheek.x ? rawRightCheek : rawLeftCheek;
  const leftJaw = rawLeftJaw.x <= rawRightJaw.x ? rawLeftJaw : rawRightJaw;
  const rightJaw = rawLeftJaw.x <= rawRightJaw.x ? rawRightJaw : rawLeftJaw;
  const noseCenter = mapPt(1);
  const chinTip = mapPt(152);
  const forehead = mapPt(10);
  const outerLeft = mapPt(234);
  const outerRight = mapPt(454);

  const minX = Math.min(outerLeft.x, outerRight.x, leftJaw.x, rightJaw.x);
  const maxX = Math.max(outerLeft.x, outerRight.x, leftJaw.x, rightJaw.x);
  const minY = Math.min(forehead.y, leftCheekbone.y, rightCheekbone.y);
  const maxY = Math.max(chinTip.y, leftJaw.y, rightJaw.y);

  const bw = Math.max(0.08, maxX - minX);
  const bh = Math.max(0.1, maxY - minY);
  const safeRadiusX = bw * 0.62 * aspectRatio;
  const safeRadiusY = bh * 0.58;
  const faceRadius = clamp(Math.max(safeRadiusX, safeRadiusY), 0.08, 0.42);

  return {
    leftCheekbone,
    rightCheekbone,
    leftJaw,
    rightJaw,
    noseCenter,
    chinTip,
    faceRadius,
    box: {
      x: clamp(minX * 100, 0, 90),
      y: clamp(minY * 100, 0, 90),
      width: clamp(bw * 100, 10, 100),
      height: clamp(bh * 100, 12, 100),
    },
  };
}
