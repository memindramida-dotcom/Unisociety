import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Sparkles,
  ShieldCheck,
  Video,
  VideoOff,
  UserCheck,
  Save,
  CheckCircle2,
  Camera,
  SlidersHorizontal,
  RotateCcw,
  X,
  ScanFace,
} from 'lucide-react';
import {
  PRO_FACE_PRESETS,
  SCULPT_MENU_CATEGORIES,
  type ProFaceSculptSettings,
} from '../config/ProFaceSculptConfig';
import {
  ProWebGLFaceWarpRenderer,
  computeSeatLandmarks,
  lerpFaceWarpLandmarks,
  renderLiveStageSourceFrame,
  type FaceSeatBox,
  type FaceWarpLandmarks,
  type FaceWarpRenderTarget,
} from '../utils/webglFaceWarpEngine';
import {
  detectFaceMeshFromVideo,
  extractFaceWarpLandmarksFromMediaPipe,
  getFaceLandmarkerSingleton,
} from '../utils/faceMeshLivenessEngine';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';

export type FaceBaseStyle = 'female' | 'male' | 'neutral';
export type SculptSettingKey = keyof ProFaceSculptSettings;

export interface SavedUserBeautyProfile {
  userId: string;
  displayName: string;
  baseStyle: FaceBaseStyle;
  settings: ProFaceSculptSettings;
  updatedAt: number;
}

const NEUTRAL_PRO_PRESET: ProFaceSculptSettings = {
  jawReduction: 12,
  cheekboneSlim: 8,
  chinLength: 0,
  foreheadHeight: 0,
  jawlineSharp: 18,
  eyeSize: 5,
  eyeDistance: 0,
  eyeTilt: 0,
  eyebrowArch: 0,
  noseBridge: 10,
  noseWing: 10,
  mouthSmile: 8,
  lipTint: 0,
  skinSmooth: 38,
  underEyeErase: 40,
  matteOilControl: 40,
};

export const DEFAULT_STYLE_PRESETS: Record<FaceBaseStyle, ProFaceSculptSettings> = {
  female: { ...PRO_FACE_PRESETS.female },
  male: { ...PRO_FACE_PRESETS.male },
  neutral: { ...NEUTRAL_PRO_PRESET },
};

const STORAGE_KEY = 'unisociety_personal_beauty_vault_v1';

const normalizeProfileSettings = (
  baseStyle: FaceBaseStyle,
  rawSettings?: Partial<ProFaceSculptSettings> & { underEyeBright?: number; faceSlim?: number }
): ProFaceSculptSettings => {
  const base = DEFAULT_STYLE_PRESETS[baseStyle] ?? DEFAULT_STYLE_PRESETS.neutral;
  if (!rawSettings || typeof rawSettings !== 'object') {
    return { ...base };
  }
  return {
    jawReduction:
      typeof rawSettings.jawReduction === 'number'
        ? rawSettings.jawReduction
        : typeof rawSettings.faceSlim === 'number'
          ? Math.max(0, Math.min(100, rawSettings.faceSlim))
          : base.jawReduction,
    cheekboneSlim:
      typeof rawSettings.cheekboneSlim === 'number'
        ? rawSettings.cheekboneSlim
        : base.cheekboneSlim,
    chinLength:
      typeof rawSettings.chinLength === 'number' ? rawSettings.chinLength : base.chinLength,
    foreheadHeight:
      typeof rawSettings.foreheadHeight === 'number'
        ? rawSettings.foreheadHeight
        : base.foreheadHeight,
    jawlineSharp:
      typeof rawSettings.jawlineSharp === 'number'
        ? rawSettings.jawlineSharp
        : base.jawlineSharp,
    eyeSize: typeof rawSettings.eyeSize === 'number' ? rawSettings.eyeSize : base.eyeSize,
    eyeDistance:
      typeof rawSettings.eyeDistance === 'number' ? rawSettings.eyeDistance : base.eyeDistance,
    eyeTilt: typeof rawSettings.eyeTilt === 'number' ? rawSettings.eyeTilt : base.eyeTilt,
    eyebrowArch:
      typeof rawSettings.eyebrowArch === 'number' ? rawSettings.eyebrowArch : base.eyebrowArch,
    noseBridge:
      typeof rawSettings.noseBridge === 'number' ? rawSettings.noseBridge : base.noseBridge,
    noseWing: typeof rawSettings.noseWing === 'number' ? rawSettings.noseWing : base.noseWing,
    mouthSmile:
      typeof rawSettings.mouthSmile === 'number' ? rawSettings.mouthSmile : base.mouthSmile,
    lipTint: typeof rawSettings.lipTint === 'number' ? rawSettings.lipTint : base.lipTint,
    skinSmooth:
      typeof rawSettings.skinSmooth === 'number' ? rawSettings.skinSmooth : base.skinSmooth,
    underEyeErase:
      typeof rawSettings.underEyeErase === 'number'
        ? rawSettings.underEyeErase
        : typeof rawSettings.underEyeBright === 'number'
          ? rawSettings.underEyeBright
          : base.underEyeErase,
    matteOilControl:
      typeof rawSettings.matteOilControl === 'number'
        ? rawSettings.matteOilControl
        : base.matteOilControl,
  };
};

const createDefaultProfiles = (): Record<string, SavedUserBeautyProfile> => ({
  user_mind: {
    userId: 'user_mind',
    displayName: 'รมิดา มูลชัย (มายด์)',
    baseStyle: 'female',
    settings: { ...PRO_FACE_PRESETS.female },
    updatedAt: Date.now(),
  },
  user_guest_male: {
    userId: 'user_guest_male',
    displayName: 'เพื่อนร่วมไลฟ์ (ผู้ชาย)',
    baseStyle: 'male',
    settings: { ...PRO_FACE_PRESETS.male },
    updatedAt: Date.now(),
  },
});

const loadInitialProfiles = (): Record<string, SavedUserBeautyProfile> => {
  const defaults = createDefaultProfiles();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, Partial<SavedUserBeautyProfile>>;
    if (!parsed || typeof parsed !== 'object') return defaults;

    const hydrated: Record<string, SavedUserBeautyProfile> = {};
    const keys = new Set([...Object.keys(defaults), ...Object.keys(parsed)]);
    keys.forEach((uid) => {
      const incoming = parsed[uid];
      const fallback = defaults[uid];
      const baseStyle: FaceBaseStyle =
        incoming?.baseStyle === 'female' ||
        incoming?.baseStyle === 'male' ||
        incoming?.baseStyle === 'neutral'
          ? incoming.baseStyle
          : fallback?.baseStyle ?? 'neutral';

      hydrated[uid] = {
        userId: incoming?.userId ?? fallback?.userId ?? uid,
        displayName: incoming?.displayName ?? fallback?.displayName ?? uid,
        baseStyle,
        settings: normalizeProfileSettings(
          baseStyle,
          incoming?.settings as Partial<ProFaceSculptSettings> & {
            underEyeBright?: number;
            faceSlim?: number;
          }
        ),
        updatedAt: typeof incoming?.updatedAt === 'number' ? incoming.updatedAt : Date.now(),
      };
    });
    return hydrated;
  } catch {
    return defaults;
  }
};

export default function AutoBeautyProfileEngine() {
  const [mode, setMode] = useState<'setup' | 'live_cam'>('setup');
  const [savedProfiles, setSavedProfiles] =
    useState<Record<string, SavedUserBeautyProfile>>(loadInitialProfiles);

  // Mode 1 (Setup) state — 4 categories x 16 detailed parameters
  const [editingUserId, setEditingUserId] = useState<string>('user_mind');
  const [setupCategoryIdx, setSetupCategoryIdx] = useState<number>(0);
  const [activeSliderKey, setActiveSliderKey] = useState<SculptSettingKey>('jawReduction');
  const [saveToast, setSaveToast] = useState<boolean>(false);

  // Mode 2 (Live Cam / Pop Studio) state — Auto-Match + Per-Face Manual Override + WebGL 60fps
  const [selectedLiveSeatId, setSelectedLiveSeatId] = useState<string | null>(null);
  const [liveCategoryIdx, setLiveCategoryIdx] = useState<number>(0);
  const [liveSliderKey, setLiveSliderKey] = useState<SculptSettingKey>('jawReduction');
  const [liveOverrides, setLiveOverrides] = useState<
    Record<string, Partial<ProFaceSculptSettings>>
  >({});
  const [liveSaveToast, setLiveSaveToast] = useState<boolean>(false);

  // Live 60fps WebGL & Camera refs/state (+ 478-Point MediaPipe AR Beauty Tracking)
  const [useWebcam, setUseWebcam] = useState<boolean>(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [mediaPipeTrackingActive, setMediaPipeTrackingActive] = useState<boolean>(false);
  const [showLandmarks, setShowLandmarks] = useState<boolean>(false);
  const [renderEngineLabel, setRenderEngineLabel] = useState<string>('WebGL 2-Pass');
  const [liveFps, setLiveFps] = useState<number>(60);

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const webcamVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const smoothedLandmarksRef = useRef<(FaceWarpLandmarks | null)[]>([null, null]);
  const trackedBoxesRef = useRef<(FaceSeatBox | null)[]>([null, null]);
  const liveStateRef = useRef({
    savedProfiles,
    liveOverrides,
    useWebcam,
  });

  useEffect(() => {
    liveStateRef.current = {
      savedProfiles,
      liveOverrides,
      useWebcam,
    };
  }, [savedProfiles, liveOverrides, useWebcam]);

  const stopWebcamStream = useCallback(() => {
    setMediaPipeTrackingActive(false);
    smoothedLandmarksRef.current = [null, null];
    trackedBoxesRef.current = [null, null];
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (webcamVideoRef.current) {
      webcamVideoRef.current.srcObject = null;
    }
    setUseWebcam(false);
  }, []);

  const handleToggleWebcam = useCallback(async () => {
    if (useWebcam) {
      stopWebcamStream();
      setWebcamError(null);
      return;
    }

    setWebcamError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setWebcamError('เบราว์เซอร์ไม่รองรับกล้องจริง — กำลังรันสตูดิโอ WebGL 60fps');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 720 },
          height: { ideal: 1280 },
        },
        audio: false,
      });
      mediaStreamRef.current = stream;
      if (webcamVideoRef.current) {
        webcamVideoRef.current.srcObject = stream;
        await webcamVideoRef.current.play().catch(() => {});
      }
      setUseWebcam(true);
      // Warm up shared MediaPipe 478-point FaceLandmarker singleton for real AR Beauty 3D tracking
      void getFaceLandmarkerSingleton()
        .then((lm) => {
          landmarkerRef.current = lm;
        })
        .catch(() => {});
    } catch {
      setWebcamError('ไม่ได้รับสิทธิ์เปิดกล้อง — ใช้โหมดสตูดิโอจำลอง WebGL 60fps');
      stopWebcamStream();
    }
  }, [useWebcam, stopWebcamStream]);

  const currentEditingProfile = savedProfiles[editingUserId] ?? savedProfiles.user_mind;
  const activeSetupCategory =
    SCULPT_MENU_CATEGORIES[setupCategoryIdx] ?? SCULPT_MENU_CATEGORIES[0];
  const activeSetupItem =
    activeSetupCategory.items.find((item) => item.key === activeSliderKey) ??
    activeSetupCategory.items[0];

  const activeLiveCategory =
    SCULPT_MENU_CATEGORIES[liveCategoryIdx] ?? SCULPT_MENU_CATEGORIES[0];
  const activeLiveItem =
    activeLiveCategory.items.find((item) => item.key === liveSliderKey) ??
    activeLiveCategory.items[0];

  const getEffectiveLiveSettings = (userId: string): ProFaceSculptSettings => {
    const base = savedProfiles[userId]?.settings ?? PRO_FACE_PRESETS.female;
    const override = liveOverrides[userId];
    return override ? { ...base, ...override } : base;
  };

  const handleSelectSetupCategory = (idx: number) => {
    setSetupCategoryIdx(idx);
    const firstItem = SCULPT_MENU_CATEGORIES[idx]?.items[0];
    if (firstItem) {
      setActiveSliderKey(firstItem.key);
    }
  };

  const handleSelectLiveCategory = (idx: number) => {
    setLiveCategoryIdx(idx);
    const firstItem = SCULPT_MENU_CATEGORIES[idx]?.items[0];
    if (firstItem) {
      setLiveSliderKey(firstItem.key);
    }
  };

  const handleSavePersonalPreset = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedProfiles));
    } catch {
      // ignore quota error
    }
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 2500);
  };

  const handleApplyBaseStyle = (style: FaceBaseStyle) => {
    setSavedProfiles((prev) => ({
      ...prev,
      [editingUserId]: {
        ...prev[editingUserId],
        baseStyle: style,
        settings: { ...DEFAULT_STYLE_PRESETS[style] },
        updatedAt: Date.now(),
      },
    }));
  };

  const handleChangeSetting = (key: SculptSettingKey, value: number) => {
    setSavedProfiles((prev) => ({
      ...prev,
      [editingUserId]: {
        ...prev[editingUserId],
        settings: {
          ...prev[editingUserId].settings,
          [key]: value,
        },
        updatedAt: Date.now(),
      },
    }));
  };

  // Real-time Manual Override handler for an individual detected face in Live Cam
  const handleChangeLiveOverride = (userId: string, key: SculptSettingKey, value: number) => {
    setLiveOverrides((prev) => ({
      ...prev,
      [userId]: {
        ...(prev[userId] ?? {}),
        [key]: value,
      },
    }));
  };

  const handleResetLiveOverride = (userId: string) => {
    setLiveOverrides((prev) => {
      const next = { ...prev };
      delete next[userId];
      return next;
    });
  };

  const handleCommitLiveOverrideToProfile = (userId: string) => {
    const merged = getEffectiveLiveSettings(userId);
    setSavedProfiles((prev) => {
      const next = {
        ...prev,
        [userId]: {
          ...prev[userId],
          settings: merged,
          updatedAt: Date.now(),
        },
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota error
      }
      return next;
    });
    handleResetLiveOverride(userId);
    setLiveSaveToast(true);
    setTimeout(() => setLiveSaveToast(false), 2200);
  };

  useEffect(() => {
    try {
      if (!localStorage.getItem(STORAGE_KEY)) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(savedProfiles));
      }
    } catch {
      // ignore
    }
  }, [savedProfiles]);

  const liveDetectedSeats: { userId: string; box: FaceSeatBox }[] = [
    { userId: 'user_mind', box: { x: 6, y: 15, width: 42, height: 42 } },
    { userId: 'user_guest_male', box: { x: 52, y: 12, width: 42, height: 44 } },
  ];

  // Stop webcam cleanly if switching back to Mode 1 or unmounting
  useEffect(() => {
    if (mode !== 'live_cam') {
      stopWebcamStream();
      setWebcamError(null);
    }
    return () => {
      stopWebcamStream();
    };
  }, [mode, stopWebcamStream]);

  // 60fps Multi-Face Ping-Pong WebGL Face Warp Engine Loop (active in Mode 2)
  useEffect(() => {
    if (mode !== 'live_cam') return;

    const canvas = glCanvasRef.current;
    const container = stageContainerRef.current;
    if (!canvas || !container) return;

    const sourceCanvas = document.createElement('canvas');
    const sourceCtx = sourceCanvas.getContext('2d');
    if (!sourceCtx) return;

    let renderer: ProWebGLFaceWarpRenderer | null = null;
    let fallback2dCtx: CanvasRenderingContext2D | null = null;

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(320, Math.round(rect.width * dpr));
      const h = Math.max(480, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (sourceCanvas.width !== w || sourceCanvas.height !== h) {
        sourceCanvas.width = w;
        sourceCanvas.height = h;
      }
      renderer?.ensureFboSize(w, h);
    };

    syncCanvasSize();

    try {
      renderer = new ProWebGLFaceWarpRenderer(canvas);
      setRenderEngineLabel('WebGL 2-Pass');
    } catch {
      fallback2dCtx = canvas.getContext('2d');
      setRenderEngineLabel('Canvas 2D');
    }

    const resizeObserver = new ResizeObserver(() => {
      syncCanvasSize();
    });
    resizeObserver.observe(container);

    const seats: { userId: string; box: FaceSeatBox }[] = [
      { userId: 'user_mind', box: { x: 6, y: 15, width: 42, height: 42 } },
      { userId: 'user_guest_male', box: { x: 52, y: 12, width: 42, height: 44 } },
    ];

    let rafId = 0;
    let frameCount = 0;
    let lastFpsSample = performance.now();
    let lastMediaPipeSample = 0;
    let trackingFlagReported = false;
    const startTime = performance.now();

    const renderTick = (now: number) => {
      const elapsedSec = (now - startTime) * 0.001;
      const { savedProfiles: profiles, liveOverrides: overrides, useWebcam: camActive } =
        liveStateRef.current;

      const w = sourceCanvas.width;
      const h = sourceCanvas.height;
      const aspectRatio = w / Math.max(1, h);

      // Run shared 478-point MediaPipe FaceLandmarker every ~50ms (20Hz) and smooth to 60fps WebGL
      if (camActive && landmarkerRef.current && webcamVideoRef.current && now - lastMediaPipeSample >= 50) {
        lastMediaPipeSample = now;
        const vid = webcamVideoRef.current;
        if (vid.readyState >= 2 && vid.videoWidth > 0) {
          const analysis = detectFaceMeshFromVideo(landmarkerRef.current, vid);
          if (analysis.hasFace && analysis.allFacesLandmarks.length > 0) {
            if (!trackingFlagReported) {
              trackingFlagReported = true;
              setMediaPipeTrackingActive(true);
            }
            for (let f = 0; f < 2; f += 1) {
              const pts = analysis.allFacesLandmarks[f];
              if (pts) {
                const adapted = extractFaceWarpLandmarksFromMediaPipe(pts, aspectRatio, true);
                if (adapted) {
                  smoothedLandmarksRef.current[f] = lerpFaceWarpLandmarks(
                    smoothedLandmarksRef.current[f],
                    adapted,
                    0.45
                  );
                  trackedBoxesRef.current[f] = adapted.box;
                }
              } else {
                smoothedLandmarksRef.current[f] = null;
                trackedBoxesRef.current[f] = null;
              }
            }
          } else {
            if (trackingFlagReported) {
              trackingFlagReported = false;
              setMediaPipeTrackingActive(false);
            }
            smoothedLandmarksRef.current = [null, null];
            trackedBoxesRef.current = [null, null];
          }
        }
      }

      const activeTargets: FaceWarpRenderTarget[] = seats.map((seat, idx) => {
        const profile = profiles[seat.userId];
        const baseSettings = profile?.settings ?? PRO_FACE_PRESETS.female;
        const mergedSettings = overrides[seat.userId]
          ? { ...baseSettings, ...overrides[seat.userId] }
          : baseSettings;

        const realTracked = camActive ? smoothedLandmarksRef.current[idx] : null;
        const activeBox = (camActive && trackedBoxesRef.current[idx]) || seat.box;

        return {
          userId: seat.userId,
          baseStyle: profile?.baseStyle ?? (idx === 0 ? 'female' : 'male'),
          box: activeBox,
          landmarks: computeSeatLandmarks(activeBox, elapsedSec, idx, aspectRatio, camActive, realTracked),
          settings: mergedSettings,
        };
      });

      // 1. Render live source frame (webcam or studio dual-portrait + localized skin/eye/lip retouch)
      renderLiveStageSourceFrame(
        sourceCtx,
        w,
        h,
        elapsedSec,
        activeTargets,
        camActive ? webcamVideoRef.current : null
      );

      // 2. Execute Multi-Face Ping-Pong GPU WebGL Warp via ProWebGLFaceWarp.glsl
      if (renderer) {
        renderer.renderFrame(sourceCanvas, activeTargets);
      } else if (fallback2dCtx) {
        fallback2dCtx.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);
      }

      // Smoothly sample FPS every 500ms without triggering excessive React re-renders
      frameCount += 1;
      if (now - lastFpsSample >= 500) {
        const measured = Math.round((frameCount * 1000) / (now - lastFpsSample));
        setLiveFps(Math.min(60, Math.max(1, measured)));
        frameCount = 0;
        lastFpsSample = now;
      }

      rafId = window.requestAnimationFrame(renderTick);
    };

    rafId = window.requestAnimationFrame(renderTick);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer?.dispose();
    };
  }, [mode]);

  const selectedLiveProfile = selectedLiveSeatId ? savedProfiles[selectedLiveSeatId] : null;
  const selectedLiveSettings = selectedLiveSeatId
    ? getEffectiveLiveSettings(selectedLiveSeatId)
    : null;
  const selectedLiveHasOverride = Boolean(
    selectedLiveSeatId &&
      liveOverrides[selectedLiveSeatId] &&
      Object.keys(liveOverrides[selectedLiveSeatId]).length > 0
  );

  return (
    <div className="min-h-screen bg-[#0c2d20] text-white flex flex-col max-w-md mx-auto border-x border-[#f6d87e]/30 select-none">
      {/* Header & Mode Switcher */}
      <div className="p-3.5 bg-[#134632] border-b border-[#f6d87e]/30 space-y-2.5">
        <div className="flex items-center justify-between pr-9 sm:pr-0">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-[#f6d87e] shrink-0" />
            <span className="text-xs font-bold text-[#f6d87e] truncate">
              ระบบปรับโครงหน้า 3 มิติ 16 จุด (Auto-Match)
            </span>
          </div>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-500/30 flex items-center gap-1 shrink-0">
            <ShieldCheck className="w-3 h-3" /> Zero-PII
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 bg-[#091f16] p-1 rounded-xl border border-[#f6d87e]/20">
          <button
            type="button"
            onClick={() => setMode('setup')}
            className={`py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              mode === 'setup'
                ? 'bg-[#f6d87e] text-[#134632]'
                : 'text-neutral-300 hover:text-white'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>1. ตั้งค่าโปรไฟล์ล่วงหน้า</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('live_cam')}
            className={`py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              mode === 'live_cam'
                ? 'bg-[#FF85CE] text-neutral-950'
                : 'text-neutral-300 hover:text-white'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>2. ทดสอบเปิดกล้องไลฟ์สด</span>
          </button>
        </div>
      </div>

      {/* MODE 1: PERSONAL PRE-SETUP (4 CATEGORIES · 16 3D SCULPT PARAMETERS) */}
      {mode === 'setup' && (
        <div className="flex-1 flex flex-col justify-between p-4 space-y-3.5">
          <div className="space-y-3">
            <p className="text-[11px] text-[#f6f3e8]/85 bg-[#134632]/70 p-2.5 rounded-xl border border-[#f6d87e]/20 leading-relaxed">
              💡 <b>ตั้งค่าโครงหน้า 16 จุดครั้งเดียวจำตลอดไป:</b> แยกค่าผู้หญิงและผู้ชายอิสระ
              เมื่อเข้ากล้องไลฟ์สดหรือ Pop Studio ระบบจะดึงค่าทั้ง 16 จุดมาสวมให้แต่ละคนอัตโนมัติ
            </p>

            {/* Profile Selector */}
            <div className="flex gap-2">
              {Object.values(savedProfiles).map((profile) => {
                const isEditing = profile.userId === editingUserId;
                return (
                  <button
                    key={profile.userId}
                    type="button"
                    onClick={() => setEditingUserId(profile.userId)}
                    className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-bold border text-left transition cursor-pointer ${
                      isEditing
                        ? 'bg-[#134632] border-[#f6d87e] text-[#f6d87e]'
                        : 'bg-[#091f16] border-white/10 text-neutral-400'
                    }`}
                  >
                    <div className="truncate">{profile.displayName}</div>
                    <div className="text-[10px] font-normal opacity-80">
                      {profile.baseStyle === 'female'
                        ? '✨ โหมดผู้หญิง (16 จุด)'
                        : profile.baseStyle === 'male'
                          ? '🧔 โหมดผู้ชาย (16 จุด)'
                          : '🌿 คลีนใส (16 จุด)'}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Base Style Presets */}
            <div className="grid grid-cols-3 gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => handleApplyBaseStyle('female')}
                className={`py-2 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                  currentEditingProfile.baseStyle === 'female'
                    ? 'bg-[#FFC1D6]/20 border-[#FF85CE] text-[#FFC1D6]'
                    : 'bg-[#134632]/50 border-white/10 text-neutral-300'
                }`}
              >
                ✨ สวยฉ่ำธรรมชาติ
              </button>
              <button
                type="button"
                onClick={() => handleApplyBaseStyle('male')}
                className={`py-2 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                  currentEditingProfile.baseStyle === 'male'
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                    : 'bg-[#134632]/50 border-white/10 text-neutral-300'
                }`}
              >
                🧔 ผู้ชายหล่อคม
              </button>
              <button
                type="button"
                onClick={() => handleApplyBaseStyle('neutral')}
                className={`py-2 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                  currentEditingProfile.baseStyle === 'neutral'
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-[#134632]/50 border-white/10 text-neutral-300'
                }`}
              >
                🌿 คลีนไม่แต่งเติม
              </button>
            </div>

            {/* Live Active Category Summary Grid */}
            <div className="bg-[#091f16] rounded-2xl p-3 border border-[#f6d87e]/20 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[#f6d87e]">
                  โซน: {activeSetupCategory.category}
                </span>
                <span className="text-emerald-300/80">
                  {activeSetupCategory.items.length} พารามิเตอร์ · รวม 16 จุด
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                {activeSetupCategory.items.map((item) => {
                  const val = currentEditingProfile.settings[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setActiveSliderKey(item.key)}
                      className={`flex items-center justify-between px-2 py-1 rounded-lg text-left transition cursor-pointer ${
                        activeSetupItem.key === item.key
                          ? 'bg-[#134632] text-white border border-[#f6d87e]/50'
                          : 'text-neutral-300 hover:bg-white/5'
                      }`}
                    >
                      <span className="truncate text-[11px]">{item.label}</span>
                      <b className="text-[#f6d87e] text-[11px] tabular-nums ml-1.5">
                        {item.key === 'lipTint' && val === 0 ? 'จริง 0%' : val}
                      </b>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 4-Category CapCut-Style Pro Sculpt Control Dock */}
          <div className="space-y-3 bg-[#0e3526] p-3.5 rounded-2xl border border-[#f6d87e]/25">
            {/* 4 Zone Category Tabs */}
            <div className="grid grid-cols-4 gap-1 bg-[#091f16] p-1 rounded-xl border border-[#f6d87e]/15">
              {SCULPT_MENU_CATEGORIES.map((cat, idx) => (
                <button
                  key={cat.category}
                  type="button"
                  onClick={() => handleSelectSetupCategory(idx)}
                  className={`py-1.5 px-1 rounded-lg text-[11px] font-bold transition cursor-pointer truncate ${
                    setupCategoryIdx === idx
                      ? 'bg-[#f6d87e] text-[#134632]'
                      : 'text-neutral-300 hover:text-white'
                  }`}
                >
                  {cat.category}
                </button>
              ))}
            </div>

            {/* Active Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#f6f3e8]">
                  {activeSetupItem.label}
                  {activeSetupItem.key === 'lipTint' &&
                  currentEditingProfile.settings.lipTint === 0
                    ? ' (สีปากจริง 100%)'
                    : ''}
                </span>
                <span className="font-bold text-[#f6d87e] tabular-nums">
                  {currentEditingProfile.settings[activeSetupItem.key]}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-[10px] text-neutral-400 w-7 tabular-nums">
                  {activeSetupItem.min}
                </span>
                <input
                  type="range"
                  min={activeSetupItem.min}
                  max={activeSetupItem.max}
                  value={currentEditingProfile.settings[activeSetupItem.key]}
                  onChange={(e) =>
                    handleChangeSetting(activeSetupItem.key, Number(e.target.value))
                  }
                  className="flex-1 h-1.5 bg-[#091f16] rounded-lg cursor-pointer accent-[#f6d87e]"
                />
                <span className="text-[10px] text-neutral-400 w-7 text-right tabular-nums">
                  {activeSetupItem.max}
                </span>
              </div>
            </div>

            {/* Parameter Chips Inside Active Category */}
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {activeSetupCategory.items.map((ctrl) => (
                <button
                  key={ctrl.key}
                  type="button"
                  onClick={() => setActiveSliderKey(ctrl.key)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] whitespace-nowrap transition cursor-pointer ${
                    activeSetupItem.key === ctrl.key
                      ? 'bg-[#f6d87e] text-[#134632] font-bold'
                      : 'bg-[#134632] text-neutral-300 hover:text-white'
                  }`}
                >
                  {ctrl.label}
                </button>
              ))}
            </div>

            {/* Save Preset Button */}
            <button
              type="button"
              onClick={handleSavePersonalPreset}
              className="w-full py-2.5 rounded-xl font-bold text-xs bg-gradient-to-r from-[#f6d87e] to-[#d4af37] text-[#134632] flex items-center justify-center gap-1.5 shadow-md hover:brightness-105 transition cursor-pointer"
            >
              {saveToast ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>บันทึกค่าโครงหน้า 16 จุดเรียบร้อย! พร้อมใช้งานอัตโนมัติ</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>บันทึกค่าทั้ง 16 จุดผูกกับโปรไฟล์ของฉัน</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* MODE 2: LIVE CAMERA / POP STUDIO (60FPS MULTI-FACE WEBGL ENGINE + MANUAL OVERRIDE) */}
      {mode === 'live_cam' && (
        <div
          ref={stageContainerRef}
          className="relative flex-1 min-h-[540px] bg-black flex flex-col justify-between p-4 overflow-hidden"
        >
          {/* Hidden Webcam Source Video */}
          <video
            ref={webcamVideoRef}
            playsInline
            muted
            autoPlay
            className="hidden"
          />

          {/* 60fps Multi-Face Ping-Pong WebGL Face Warp Canvas */}
          <canvas
            ref={glCanvasRef}
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          />

          {/* Top Live Controls Bar */}
          <div className="space-y-1.5 z-10">
            <div className="flex items-center justify-between gap-1.5">
              <span className="px-2.5 py-1 rounded-full bg-rose-600/90 backdrop-blur text-white text-[10px] font-bold flex items-center gap-1.5 shadow">
                <Camera className="w-3 h-3" />
                <span>
                  LIVE {liveFps}fps · {renderEngineLabel}
                  {useWebcam && mediaPipeTrackingActive ? ' · ✨ 478-pt 3D' : ''}
                </span>
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowLandmarks((prev) => !prev)}
                  title="แสดงจุดพิกัด MediaPipe 6 จุดหลัก"
                  className={`px-2 py-1 rounded-full text-[10px] font-bold border backdrop-blur flex items-center gap-1 transition cursor-pointer ${
                    showLandmarks
                      ? 'bg-[#f6d87e] text-[#134632] border-[#f6d87e]'
                      : 'bg-black/60 text-neutral-200 border-white/20 hover:border-[#f6d87e]/60'
                  }`}
                >
                  <ScanFace className="w-3 h-3" />
                  <span>จุด Mesh</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleWebcam}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold border backdrop-blur flex items-center gap-1 transition cursor-pointer ${
                    useWebcam
                      ? 'bg-emerald-500/90 text-neutral-950 border-emerald-300'
                      : 'bg-black/65 text-[#f6d87e] border-[#f6d87e]/40 hover:bg-black/80'
                  }`}
                >
                  {useWebcam ? (
                    <>
                      <VideoOff className="w-3 h-3" />
                      <span>ปิดกล้องจริง</span>
                    </>
                  ) : (
                    <>
                      <Video className="w-3 h-3" />
                      <span>เปิดกล้องจริง</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {webcamError && (
              <div className="text-[10px] text-amber-200 bg-black/75 backdrop-blur px-2.5 py-1 rounded-lg border border-amber-400/40">
                {webcamError}
              </div>
            )}
          </div>

          {/* Interactive Per-Face Bounding Boxes (Tap any face to open Manual Override) */}
          {liveDetectedSeats.map((seat) => {
            const profile = savedProfiles[seat.userId];
            if (!profile) return null;
            const liveValues = getEffectiveLiveSettings(seat.userId);
            const isMale = profile.baseStyle === 'male';
            const isSelected = selectedLiveSeatId === seat.userId;
            const hasOverride = Boolean(
              liveOverrides[seat.userId] && Object.keys(liveOverrides[seat.userId]).length > 0
            );

            return (
              <button
                key={seat.userId}
                type="button"
                onClick={() => setSelectedLiveSeatId(seat.userId)}
                style={{
                  left: `${seat.box.x}%`,
                  top: `${seat.box.y}%`,
                  width: `${seat.box.width}%`,
                  height: `${seat.box.height}%`,
                }}
                className={`absolute rounded-2xl border-2 p-2 flex flex-col justify-between text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[#f6d87e] ring-2 ring-[#f6d87e]/60 bg-[#f6d87e]/10 z-20'
                    : isMale
                      ? 'border-sky-400/85 bg-transparent shadow-lg shadow-sky-500/15 hover:bg-sky-500/10'
                      : 'border-[#FF85CE]/85 bg-transparent shadow-lg shadow-pink-500/15 hover:bg-[#FFC1D6]/10'
                }`}
              >
                {/* Optional 6-Point MediaPipe Landmark Overlay (#116, #345, #172, #397, #1, #152) */}
                {showLandmarks && (
                  <svg
                    viewBox="0 0 100 100"
                    className="absolute inset-0 w-full h-full pointer-events-none opacity-90"
                  >
                    <circle cx="26" cy="48" r="2.2" fill="#f6d87e" />
                    <circle cx="74" cy="48" r="2.2" fill="#f6d87e" />
                    <circle cx="31" cy="66" r="2.2" fill="#38bdf8" />
                    <circle cx="69" cy="66" r="2.2" fill="#38bdf8" />
                    <circle cx="50" cy="53" r="2.4" fill="#FF85CE" />
                    <circle cx="50" cy="77" r="2.2" fill="#34d399" />
                    <polyline
                      points="26,48 31,66 50,77 69,66 74,48"
                      fill="none"
                      stroke="rgba(246,216,126,0.55)"
                      strokeWidth="0.9"
                      strokeDasharray="2 2"
                    />
                  </svg>
                )}

                <div className="space-y-1 relative z-10">
                  <span
                    className={`inline-block max-w-full truncate text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      isMale ? 'bg-sky-500 text-white' : 'bg-[#FF85CE] text-neutral-950'
                    }`}
                  >
                    ✓ {profile.displayName}
                  </span>
                  <div className="flex items-center gap-1 text-[9px] font-semibold drop-shadow">
                    <span className={hasOverride ? 'text-[#f6d87e]' : 'text-emerald-300'}>
                      {hasOverride
                        ? '✦ ปรับเฉพาะหน้าอยู่ (Manual)'
                        : 'WebGL 3D Auto-Match'}
                    </span>
                  </div>
                </div>

                <div className="relative z-10 bg-black/55 backdrop-blur-sm rounded-xl p-1.5 text-[9.5px] space-y-0.5 border border-white/15">
                  <p>
                    ลดกราม/โหนกแก้ม:{' '}
                    <b className="text-white tabular-nums">
                      {liveValues.jawReduction}/{liveValues.cheekboneSlim}
                    </b>
                  </p>
                  <p>
                    ปีกจมูก/คาง:{' '}
                    <b className="text-white tabular-nums">
                      {liveValues.noseWing}/{liveValues.chinLength}
                    </b>
                  </p>
                  <p>
                    สีปาก:{' '}
                    <b className="text-white tabular-nums">
                      {liveValues.lipTint === 0 ? 'สีปากจริง 100%' : `${liveValues.lipTint}%`}
                    </b>
                  </p>
                  <p className="pt-0.5 text-[9px] font-bold text-[#f6d87e] flex items-center gap-1">
                    <SlidersHorizontal className="w-2.5 h-2.5" />
                    <span>แตะกรอบนี้เพื่อปรับ 16 จุด</span>
                  </p>
                </div>
              </button>
            );
          })}

          {/* Bottom Area: Either Manual Override 16-Point Drawer OR Auto-Match Status Bar */}
          {selectedLiveSeatId && selectedLiveProfile && selectedLiveSettings ? (
            <div className="z-30 bg-[#0c2d20]/96 backdrop-blur-md p-3 rounded-2xl border border-[#f6d87e]/60 shadow-2xl space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#f6d87e] truncate flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                    <span>ปรับเฉพาะหน้า: {selectedLiveProfile.displayName}</span>
                  </p>
                  <p className="text-[10px] text-emerald-300/90">
                    มีผลเฉพาะใบหน้านี้เท่านั้น ไม่กระทบคนอื่นในเฟรม
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {selectedLiveHasOverride && (
                    <button
                      type="button"
                      onClick={() => handleResetLiveOverride(selectedLiveSeatId)}
                      title="คืนค่าโปรไฟล์ที่บันทึกไว้"
                      className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-[#f6d87e] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>รีเซ็ต</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedLiveSeatId(null)}
                    aria-label="ปิดแถบปรับเฉพาะหน้า"
                    className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 4 Zone Category Tabs */}
              <div className="grid grid-cols-4 gap-1 bg-[#091f16] p-1 rounded-xl border border-[#f6d87e]/20">
                {SCULPT_MENU_CATEGORIES.map((cat, idx) => (
                  <button
                    key={cat.category}
                    type="button"
                    onClick={() => handleSelectLiveCategory(idx)}
                    className={`py-1 px-1 rounded-lg text-[10.5px] font-bold transition cursor-pointer truncate ${
                      liveCategoryIdx === idx
                        ? 'bg-[#f6d87e] text-[#134632]'
                        : 'text-neutral-300 hover:text-white'
                    }`}
                  >
                    {cat.category}
                  </button>
                ))}
              </div>

              {/* Live Real-Time Slider */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-white">
                    {activeLiveItem.label}
                    {activeLiveItem.key === 'lipTint' && selectedLiveSettings.lipTint === 0
                      ? ' (สีปากจริง 100%)'
                      : ''}
                  </span>
                  <span className="font-bold text-[#f6d87e] tabular-nums">
                    {selectedLiveSettings[activeLiveItem.key]}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-neutral-400 w-6 tabular-nums">
                    {activeLiveItem.min}
                  </span>
                  <input
                    type="range"
                    min={activeLiveItem.min}
                    max={activeLiveItem.max}
                    value={selectedLiveSettings[activeLiveItem.key]}
                    onChange={(e) =>
                      handleChangeLiveOverride(
                        selectedLiveSeatId,
                        activeLiveItem.key,
                        Number(e.target.value)
                      )
                    }
                    className="flex-1 h-1.5 bg-[#091f16] rounded-lg cursor-pointer accent-[#f6d87e]"
                  />
                  <span className="text-[10px] text-neutral-400 w-6 text-right tabular-nums">
                    {activeLiveItem.max}
                  </span>
                </div>
              </div>

              {/* Parameter Chips */}
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {activeLiveCategory.items.map((ctrl) => (
                  <button
                    key={ctrl.key}
                    type="button"
                    onClick={() => setLiveSliderKey(ctrl.key)}
                    className={`px-2 py-1 rounded-lg text-[10.5px] whitespace-nowrap transition cursor-pointer ${
                      activeLiveItem.key === ctrl.key
                        ? 'bg-[#f6d87e] text-[#134632] font-bold'
                        : 'bg-[#134632] text-neutral-300'
                    }`}
                  >
                    {ctrl.label}
                  </button>
                ))}
              </div>

              {/* Optional Save Override to Permanent Profile */}
              {(selectedLiveHasOverride || liveSaveToast) && (
                <button
                  type="button"
                  onClick={() => handleCommitLiveOverrideToProfile(selectedLiveSeatId)}
                  className="w-full py-2 rounded-xl text-[11px] font-bold bg-gradient-to-r from-[#f6d87e] to-[#d4af37] text-[#134632] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {liveSaveToast ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>อัปเดตค่านี้เข้าโปรไฟล์ถาวรแล้ว</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>บันทึกค่าที่ปรับนี้ทับโปรไฟล์ของ {selectedLiveProfile.displayName}</span>
                    </>
                  )}
                </button>
              )}
            </div>
          ) : (
            <div className="z-10 bg-black/75 backdrop-blur p-3 rounded-2xl border border-[#f6d87e]/30 text-center space-y-1">
              <p className="text-xs font-bold text-[#f6d87e]">
                สวมค่าโครงหน้า 3 มิติ 16 จุดให้อัตโนมัติครบทุกคนแล้ว!
              </p>
              <p className="text-[11px] text-neutral-300">
                แตะที่กรอบใบหน้าของใครก็ได้บนจอ เพื่อเปิดแถบปรับเพิ่มเติมแบบเรียลไทม์ (Manual Override)
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
