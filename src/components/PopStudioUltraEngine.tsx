import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Camera,
  Video,
  VideoOff,
  Radio,
  Scissors,
  Sparkles,
  UserPlus,
  Save,
  MapPin,
  Sun,
  Layers,
  CheckCircle2,
  RotateCcw,
  Sliders,
  Eye,
  Smile,
  User,
  Wand2,
  Play,
  Pause,
  Plus,
  Trash2,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  PRO_FACE_PRESETS,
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
  createChallengeTrackerState,
  createLivenessChallengeSequence,
  detectFaceMeshFromVideo,
  evaluateLivenessChallengeFrame,
  extractFaceWarpLandmarksFromMediaPipe,
  getFaceLandmarkerSingleton,
  inspectStreamForVirtualCamera,
  issueLivenessAttestation,
  resolveCreatorTrustTier,
  type ChallengeTrackerState,
  type CreatorTrustTier,
  type LivenessChallengeStep,
} from '../utils/faceMeshLivenessEngine';
import { isHumanVerified } from './FaceLivenessModal';
import { subscribePiSession } from '../utils/piIntegration';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';

export type MediaMode = 'photo' | 'video' | 'live';
type MainToolTab = 'looks' | 'face_skin' | 'reshape' | 'makeup' | 'body' | 'bg_google';
type MakeupSubTab = 'ลุคสำเร็จรูป' | 'ขนตา' | 'อายแชโดว์' | 'อายไลเนอร์' | 'คิ้ว' | 'ลิปสติก';

interface VisualPresetItem {
  id: string;
  label: string;
  shapeHint: string;
  previewColor: string;
  defaultVal: number;
}

interface TimelineClipSegment {
  id: string;
  title: string;
  startSec: number;
  endSec: number;
  filterPreset: string;
}

interface TaggedFaceSlot {
  slot: number;
  name: string;
  role: string;
  preset: string;
  locked: boolean;
}

interface MakeupSwatchItem {
  id: string;
  label: string;
  swatchStyle: string;
  intensityDefault: number;
}

interface PopStudioUltraEngineProps {
  initialMode?: MediaMode;
  onClose?: () => void;
}

const ULTRA_PRESET_STORAGE_KEY = 'unisociety_ultra_studio_preset_v1';

const LOOK_CARDS = [
  { id: 'none', name: 'ต้นฉบับ', badge: '0%', gradient: 'from-neutral-700 to-neutral-800' },
  { id: 'natural_glow', name: 'ฉ่ำวาวธรรมชาติ', badge: 'AI แนะนำ', gradient: 'from-rose-400 to-amber-200' },
  { id: 'thai_royal', name: 'สง่างามชุดไทย', badge: 'ยอดนิยม', gradient: 'from-emerald-600 to-amber-300' },
  { id: 'vogue_clean', name: 'คลีนหรูผู้บริหาร', badge: 'คมชัด', gradient: 'from-amber-500 to-stone-300' },
  { id: 'male_sharp', name: 'ผู้ชายหล่อคมแมตต์', badge: 'ไม่ปากแดง', gradient: 'from-sky-700 to-slate-400' },
];

const MAKEUP_SUBTABS: MakeupSubTab[] = [
  'ลุคสำเร็จรูป',
  'ขนตา',
  'อายแชโดว์',
  'อายไลเนอร์',
  'คิ้ว',
  'ลิปสติก',
];

const MAKEUP_SWATCHES: Record<Exclude<MakeupSubTab, 'ลุคสำเร็จรูป'>, MakeupSwatchItem[]> = {
  'ขนตา': [
    { id: 'lash_none', label: 'ธรรมชาติ', swatchStyle: 'from-stone-700 to-stone-900', intensityDefault: 0 },
    { id: 'lash_wispy', label: 'ขนตาจับช่อ', swatchStyle: 'from-neutral-800 to-rose-950', intensityDefault: 45 },
    { id: 'lash_doll', label: 'ตุ๊กตางอนยาว', swatchStyle: 'from-zinc-900 to-pink-900', intensityDefault: 60 },
    { id: 'lash_silk', label: 'เส้นไหมบางเบา', swatchStyle: 'from-stone-800 to-amber-950', intensityDefault: 35 },
  ],
  'อายแชโดว์': [
    { id: 'shadow_peach', label: 'สีส้มพีช', swatchStyle: 'from-orange-300 to-rose-300', intensityDefault: 40 },
    { id: 'shadow_cocoa', label: 'สีโกโก้สูตรละมุน', swatchStyle: 'from-amber-800 to-stone-500', intensityDefault: 45 },
    { id: 'shadow_sunset', label: 'พระอาทิตย์ตก', swatchStyle: 'from-amber-400 to-rose-500', intensityDefault: 50 },
    { id: 'shadow_nude', label: 'แต่งหน้านู้ด', swatchStyle: 'from-stone-300 to-amber-200', intensityDefault: 35 },
    { id: 'shadow_smoky', label: 'สโมกกี้ลึกลับ', swatchStyle: 'from-neutral-700 to-amber-900', intensityDefault: 55 },
  ],
  'อายไลเนอร์': [
    { id: 'liner_soft', label: 'อินไลเนอร์เนียน', swatchStyle: 'from-stone-800 to-neutral-900', intensityDefault: 35 },
    { id: 'liner_cat', label: 'หางตาเฉี่ยว', swatchStyle: 'from-black to-zinc-700', intensityDefault: 55 },
    { id: 'liner_brown', label: 'น้ำตาลซอฟต์', swatchStyle: 'from-amber-900 to-stone-700', intensityDefault: 40 },
  ],
  'คิ้ว': [
    { id: 'mbrow_arch', label: 'คิ้วโก่งสูง', swatchStyle: 'from-stone-700 to-neutral-500', intensityDefault: 45 },
    { id: 'mbrow_nat1', label: 'ธรรมชาติ 1', swatchStyle: 'from-stone-600 to-amber-800', intensityDefault: 35 },
    { id: 'mbrow_nat2', label: 'ธรรมชาติ 2', swatchStyle: 'from-neutral-700 to-stone-500', intensityDefault: 40 },
    { id: 'mbrow_soft', label: 'ละมุนละไม', swatchStyle: 'from-amber-900 to-stone-400', intensityDefault: 30 },
  ],
  'ลิปสติก': [
    { id: 'lip_natural', label: 'สีปากจริง 0%', swatchStyle: 'from-stone-400 to-stone-500', intensityDefault: 0 },
    { id: 'lip_nude', label: 'นู้ดธรรมชาติ', swatchStyle: 'from-rose-300 to-amber-300', intensityDefault: 30 },
    { id: 'lip_softpink', label: 'ชมพูอ่อน', swatchStyle: 'from-pink-300 to-rose-400', intensityDefault: 40 },
    { id: 'lip_thai_tea', label: 'ชาเย็นสตรอว์เบอร์รี', swatchStyle: 'from-orange-400 to-rose-500', intensityDefault: 52 },
    { id: 'lip_grapefruit', label: 'เกรปฟรุตฉ่ำ', swatchStyle: 'from-rose-400 to-red-400', intensityDefault: 58 },
    { id: 'lip_rouge', label: 'รูจหรูหรา', swatchStyle: 'from-rose-600 to-red-700', intensityDefault: 68 },
  ],
};

const RESHAPE_SUBTABS = ['ใบหน้า', 'ตา', 'จมูก', 'ปาก', 'คิ้ว'] as const;

const RESHAPE_ITEMS: Record<(typeof RESHAPE_SUBTABS)[number], VisualPresetItem[]> = {
  'ใบหน้า': [
    { id: 'face_small', label: 'หน้าเล็ก', shapeHint: '◯→○', previewColor: 'border-pink-400', defaultVal: 25 },
    { id: 'face_slim', label: 'สลิม', shapeHint: '⬭', previewColor: 'border-amber-300', defaultVal: 30 },
    { id: 'face_width', label: 'ความกว้าง', shapeHint: '↔◯', previewColor: 'border-emerald-400', defaultVal: 12 },
    { id: 'face_v', label: 'หน้าวีเชฟ', shapeHint: '▽', previewColor: 'border-pink-400', defaultVal: 28 },
    { id: 'jaw_cut', label: 'ลดกราม', shapeHint: '╰╯', previewColor: 'border-emerald-400', defaultVal: 20 },
    { id: 'cheekbone', label: 'โหนกแก้ม', shapeHint: '()', previewColor: 'border-amber-300', defaultVal: 18 },
    { id: 'chin_len', label: 'ความยาวคาง', shapeHint: '⌄', previewColor: 'border-pink-400', defaultVal: 10 },
  ],
  'ตา': [
    { id: 'eye_size', label: 'ขนาดตา', shapeHint: '◉', previewColor: 'border-pink-400', defaultVal: 18 },
    { id: 'eye_dist', label: 'ระยะห่าง', shapeHint: '◉↔◉', previewColor: 'border-amber-300', defaultVal: 0 },
    { id: 'eye_pos', label: 'ตำแหน่งตา', shapeHint: '↕◉', previewColor: 'border-emerald-400', defaultVal: 5 },
    { id: 'eye_big', label: 'ตาโตกลม', shapeHint: '◯', previewColor: 'border-pink-400', defaultVal: 22 },
    { id: 'eye_tilt', label: 'มุมหางตา', shapeHint: '↗', previewColor: 'border-amber-300', defaultVal: 12 },
  ],
  'จมูก': [
    { id: 'nose_up', label: 'ปลายเชิด', shapeHint: '∠', previewColor: 'border-pink-400', defaultVal: 15 },
    { id: 'nose_roman', label: 'ทรงโรมัน', shapeHint: '⟋', previewColor: 'border-amber-300', defaultVal: 20 },
    { id: 'nose_width', label: 'ปีกจมูกเรียว', shapeHint: '⩘', previewColor: 'border-emerald-400', defaultVal: 25 },
    { id: 'nose_bridge', label: 'สะพานจมูก', shapeHint: '║', previewColor: 'border-pink-400', defaultVal: 22 },
    { id: 'nose_height', label: 'ความสูงดั้ง', shapeHint: '▲', previewColor: 'border-amber-300', defaultVal: 18 },
    { id: 'nose_nostril', label: 'รูจมูก', shapeHint: 'oo', previewColor: 'border-emerald-400', defaultVal: 14 },
  ],
  'ปาก': [
    { id: 'lip_expression', label: 'สีหน้า', shapeHint: '☺', previewColor: 'border-emerald-400', defaultVal: 12 },
    { id: 'lip_plump', label: 'ปากอวบอิ่ม', shapeHint: '💋', previewColor: 'border-pink-400', defaultVal: 20 },
    { id: 'lip_size', label: 'ขนาดปาก', shapeHint: '◡', previewColor: 'border-amber-300', defaultVal: 0 },
    { id: 'lip_pos', label: 'ตำแหน่งปาก', shapeHint: '↕◡', previewColor: 'border-emerald-400', defaultVal: 0 },
    { id: 'lip_smile', label: 'มุมปากยิ้ม', shapeHint: '◡̈', previewColor: 'border-pink-400', defaultVal: 18 },
  ],
  'คิ้ว': [
    { id: 'brow_tilt', label: 'เฉียงข้าง', shapeHint: '⟋', previewColor: 'border-pink-400', defaultVal: 10 },
    { id: 'brow_natural', label: 'ธรรมชาติ', shapeHint: '⌒', previewColor: 'border-emerald-400', defaultVal: 15 },
    { id: 'brow_slim', label: 'สลิมเรียว', shapeHint: '⌢', previewColor: 'border-pink-400', defaultVal: 20 },
    { id: 'brow_thin', label: 'คิ้วบางละมุน', shapeHint: '—', previewColor: 'border-amber-300', defaultVal: 10 },
    { id: 'brow_arch', label: 'คิ้วโก่งสวย', shapeHint: '⌃', previewColor: 'border-amber-300', defaultVal: 12 },
  ],
};

const SKIN_MANUAL_ITEMS = [
  { id: 'skin_smooth', label: 'ผิวเนียน', defaultVal: 55 },
  { id: 'wrinkle_erase', label: 'ลบริ้วรอย', defaultVal: 45 },
  { id: 'dark_spot', label: 'ลบจุดด่างดำ', defaultVal: 50 },
  { id: 'teeth_white', label: 'ฟันขาว', defaultVal: 40 },
  { id: 'even_tone', label: 'สีผิวสม่ำเสมอ', defaultVal: 35 },
  { id: 'face_bright', label: 'เพิ่มความสว่าง', defaultVal: 30 },
];

const BODY_ITEMS = [
  { id: 'body_auto', label: 'ปรับแล้ว (ออโต้)', defaultVal: 30 },
  { id: 'body_proportion', label: 'สมส่วน', defaultVal: 25 },
  { id: 'body_curves', label: 'ส่วนเว้าส่วนโค้ง', defaultVal: 28 },
  { id: 'body_head', label: 'ขนาดศีรษะ', defaultVal: -10 },
  { id: 'body_neck', label: 'ลำคอเรียว', defaultVal: 15 },
  { id: 'body_arm', label: 'แขนเรียว', defaultVal: 20 },
  { id: 'body_shoulder', label: 'ไหล่ตรงสวย', defaultVal: 15 },
  { id: 'body_waist', label: 'เอวคอด', defaultVal: 35 },
  { id: 'body_chest', label: 'หน้าอก', defaultVal: 15 },
  { id: 'body_hip', label: 'สะโพก', defaultVal: 20 },
  { id: 'body_leg_slim', label: 'ขาเรียว', defaultVal: 25 },
  { id: 'body_leg_long', label: 'ขายาว', defaultVal: 20 },
];

const GOOGLE_REAL_BACKGROUNDS = [
  {
    id: 'none',
    name: 'ฉากจริงจากกล้อง',
    location: 'Original Camera Feed',
    lighting: 'แสงธรรมชาติเดิม',
    tintRgba: 'rgba(0, 0, 0, 0)',
    glowRgba: 'rgba(246, 216, 126, 0.08)',
  },
  {
    id: 'wat_arun',
    name: 'วัดอรุณฯ ริมเจ้าพระยา',
    location: 'Bangkok, Thailand (Google Places)',
    lighting: 'แสงทองยามเย็น 3D Relight',
    tintRgba: 'rgba(245, 158, 11, 0.24)',
    glowRgba: 'rgba(251, 191, 36, 0.34)',
  },
  {
    id: 'doi_inthanon',
    name: 'ทะเลหมอกดอยอินทนนท์',
    location: 'Chiang Mai, Thailand (Google Earth)',
    lighting: 'แสงเช้าละมุน 5600K',
    tintRgba: 'rgba(186, 230, 253, 0.22)',
    glowRgba: 'rgba(125, 211, 252, 0.30)',
  },
  {
    id: 'phayao_lake',
    name: 'กว๊านพะเยา ยามอาทิตย์อัสดง',
    location: 'Phayao, Thailand (Google Maps)',
    lighting: 'แสงอุ่นริมน้ำ 4800K',
    tintRgba: 'rgba(251, 146, 60, 0.24)',
    glowRgba: 'rgba(244, 114, 182, 0.28)',
  },
  {
    id: 'swiss_alps',
    name: 'เทือกเขาแอลป์ สวิตเซอร์แลนด์',
    location: 'Zermatt, Switzerland (Google 3D)',
    lighting: 'แสงหิมะกระจ่างใส',
    tintRgba: 'rgba(147, 197, 253, 0.24)',
    glowRgba: 'rgba(224, 242, 254, 0.34)',
  },
  {
    id: 'luxury_penthouse',
    name: 'สตูดิโอเพนท์เฮาส์ทองคำ',
    location: 'UniSociety Virtual Studio',
    lighting: 'แสงสตูดิโอระดับโปร',
    tintRgba: 'rgba(212, 175, 55, 0.22)',
    glowRgba: 'rgba(246, 216, 126, 0.32)',
  },
];

const DEFAULT_SLIDER_VALUES: Record<string, number> = {
  face_small: 25,
  face_slim: 30,
  face_width: 12,
  face_v: 28,
  jaw_cut: 20,
  cheekbone: 18,
  chin_len: 10,
  eye_size: 18,
  eye_dist: 0,
  eye_pos: 5,
  eye_big: 22,
  eye_tilt: 12,
  nose_up: 15,
  nose_roman: 20,
  nose_width: 25,
  nose_bridge: 22,
  nose_height: 18,
  nose_nostril: 14,
  lip_expression: 12,
  lip_plump: 20,
  lip_size: 0,
  lip_pos: 0,
  lip_smile: 18,
  brow_natural: 15,
  brow_slim: 20,
  brow_thin: 10,
  brow_arch: 12,
  brow_tilt: 10,
  skin_smooth: 55,
  wrinkle_erase: 45,
  dark_spot: 50,
  teeth_white: 40,
  even_tone: 35,
  face_bright: 30,
  body_auto: 30,
  body_proportion: 25,
  body_curves: 28,
  body_head: -10,
  body_neck: 15,
  body_arm: 20,
  body_shoulder: 15,
  body_waist: 35,
  body_chest: 15,
  body_hip: 20,
  body_leg_slim: 25,
  body_leg_long: 20,
  makeup_lip_tint: 30,
};

const DEFAULT_TAGGED_FACES: TaggedFaceSlot[] = [
  {
    slot: 1,
    name: 'รมิดา มูลชัย (มายด์)',
    role: 'Host · หญิง',
    preset: 'ฉ่ำวาวธรรมชาติ',
    locked: true,
  },
  {
    slot: 2,
    name: 'ยังไม่ได้แท็กโปรไฟล์',
    role: 'Guest · แตะเพื่อแท็ก',
    preset: 'รอเลือกโปรไฟล์',
    locked: false,
  },
];

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

const mapUltraSlidersToProFaceSettings = (
  sliders: Record<string, number>,
  selectedLook: string,
  isMaleSlot: boolean
): ProFaceSculptSettings => {
  if (isMaleSlot) {
    // Preserve authentic male sculpt from ProFaceSculptConfig (no red lipstick!)
    return {
      ...PRO_FACE_PRESETS.male,
      skinSmooth: clamp(Math.round((sliders.skin_smooth ?? 25) * 0.5), 10, 45),
      underEyeErase: clamp(sliders.wrinkle_erase ?? PRO_FACE_PRESETS.male.underEyeErase, 0, 100),
      lipTint: 0,
    };
  }

  if (selectedLook === 'none') {
    return {
      jawReduction: 0,
      cheekboneSlim: 0,
      chinLength: 0,
      foreheadHeight: 0,
      jawlineSharp: 0,
      eyeSize: 0,
      eyeDistance: 0,
      eyeTilt: 0,
      eyebrowArch: 0,
      noseBridge: 0,
      noseWing: 0,
      mouthSmile: 0,
      lipTint: 0,
      skinSmooth: 0,
      underEyeErase: 0,
      matteOilControl: 0,
    };
  }

  const jawCombined = clamp(
    Math.round(
      (sliders.jaw_cut ?? 20) * 0.6 +
        (sliders.face_slim ?? 30) * 0.3 +
        (sliders.face_v ?? 28) * 0.25
    ),
    0,
    100
  );

  const cheekboneCombined = clamp(
    Math.round((sliders.cheekbone ?? 18) * 0.75 + (sliders.face_small ?? 25) * 0.35),
    -30,
    100
  );

  const noseWingCombined = clamp(
    Math.round((sliders.nose_width ?? 25) * 0.8 + (sliders.nose_nostril ?? 14) * 0.3),
    0,
    100
  );

  const lipBase =
    selectedLook === 'male_sharp'
      ? 0
      : clamp(sliders.makeup_lip_tint ?? PRO_FACE_PRESETS.female.lipTint, 0, 100);

  return {
    jawReduction: jawCombined,
    cheekboneSlim: cheekboneCombined,
    chinLength: clamp(sliders.chin_len ?? 10, -50, 50),
    foreheadHeight: clamp(sliders.body_head ?? 0, -50, 50),
    jawlineSharp: clamp(Math.round((sliders.face_v ?? 28) * 0.45), 0, 100),
    eyeSize: clamp(Math.round(((sliders.eye_size ?? 18) + (sliders.eye_big ?? 22)) * 0.5), -30, 50),
    eyeDistance: clamp(sliders.eye_dist ?? 0, -30, 30),
    eyeTilt: clamp(sliders.eye_tilt ?? 12, -30, 30),
    eyebrowArch: clamp(sliders.brow_arch ?? 12, -50, 50),
    noseBridge: clamp(
      Math.round((sliders.nose_bridge ?? 22) * 0.7 + (sliders.nose_height ?? 18) * 0.4),
      0,
      100
    ),
    noseWing: noseWingCombined,
    mouthSmile: clamp(sliders.lip_smile ?? 18, -30, 50),
    lipTint: lipBase,
    skinSmooth: clamp(sliders.skin_smooth ?? 55, 0, 100),
    underEyeErase: clamp(
      Math.round((sliders.wrinkle_erase ?? 45) * 0.6 + (sliders.dark_spot ?? 50) * 0.4),
      0,
      100
    ),
    matteOilControl: selectedLook === 'male_sharp' ? 65 : clamp(sliders.even_tone ?? 35, 0, 100),
  };
};

const loadSavedUltraPreset = () => {
  try {
    const raw = localStorage.getItem(ULTRA_PRESET_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as {
      selectedLook?: string;
      sliderValues?: Record<string, number>;
      taggedFaces?: TaggedFaceSlot[];
      selectedGoogleBg?: string;
      relightIntensity?: number;
    };
  } catch {
    return null;
  }
};

export default function PopStudioUltraEngine({
  initialMode = 'live',
  onClose,
}: PopStudioUltraEngineProps = {}) {
  const initialSaved = useRef(loadSavedUltraPreset()).current;

  const [mediaMode, setMediaMode] = useState<MediaMode>(initialMode);
  const [isLiveBroadcasting, setIsLiveBroadcasting] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<MainToolTab>('reshape');
  const [reshapeSubTab, setReshapeSubTab] = useState<(typeof RESHAPE_SUBTABS)[number]>('ใบหน้า');
  const [makeupSubTab, setMakeupSubTab] = useState<MakeupSubTab>('ลุคสำเร็จรูป');
  const [skinMode, setSkinMode] = useState<'auto' | 'manual'>('manual');

  const [selectedLook, setSelectedLook] = useState<string>(
    initialSaved?.selectedLook ?? 'natural_glow'
  );
  const [selectedMakeupSwatches, setSelectedMakeupSwatches] = useState<Record<string, string>>({
    ขนตา: 'lash_wispy',
    อายแชโดว์: 'shadow_peach',
    อายไลเนอร์: 'liner_soft',
    คิ้ว: 'mbrow_nat1',
    ลิปสติก: 'lip_nude',
  });

  const [selectedItemKey, setSelectedItemKey] = useState<string>('face_slim');
  const [sliderValues, setSliderValues] = useState<Record<string, number>>(() => ({
    ...DEFAULT_SLIDER_VALUES,
    ...(initialSaved?.sliderValues ?? {}),
  }));

  // ระบบแท็กโปรไฟล์คนร่วมไลฟ์ & จดจำใบหน้า
  const [taggedFaces, setTaggedFaces] = useState<TaggedFaceSlot[]>(() =>
    Array.isArray(initialSaved?.taggedFaces) && initialSaved.taggedFaces.length === 2
      ? initialSaved.taggedFaces
      : DEFAULT_TAGGED_FACES
  );

  // ฉากหลังสถานที่จริงจาก Google
  const [selectedGoogleBg, setSelectedGoogleBg] = useState<string>(
    initialSaved?.selectedGoogleBg ?? 'none'
  );
  const [relightIntensity, setRelightIntensity] = useState<number>(
    typeof initialSaved?.relightIntensity === 'number' ? initialSaved.relightIntensity : 65
  );

  // ไทม์ไลน์แบ่งช่วงย่อยไม่จำกัด (สำหรับโหมดคลิปวิดีโอ)
  const [playheadSec, setPlayheadSec] = useState<number>(4.25);
  const [totalDurationSec] = useState<number>(15.0);
  const [isPlayingTimeline, setIsPlayingTimeline] = useState<boolean>(false);
  const [clips, setClips] = useState<TimelineClipSegment[]>([
    {
      id: 'c1',
      title: 'ช่วงที่ 1 (เปิดคลิป)',
      startSec: 0,
      endSec: 15.0,
      filterPreset: 'ฉ่ำวาวธรรมชาติ',
    },
  ]);
  const [selectedClipId, setSelectedClipId] = useState<string>('c1');
  const [savedNotice, setSavedNotice] = useState<boolean>(false);

  // Live 60fps WebGL Preview + Real Front Camera + 478-Point MediaPipe AR Beauty Tracking + Pre-Live 3D Liveness
  const [useWebcam, setUseWebcam] = useState<boolean>(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [mediaPipeLocked, setMediaPipeLocked] = useState<boolean>(false);
  const [creatorTrustTier, setCreatorTrustTier] = useState<CreatorTrustTier>(() =>
    resolveCreatorTrustTier(isHumanVerified())
  );
  const [preLiveChecking, setPreLiveChecking] = useState<boolean>(false);
  const [preLiveHint, setPreLiveHint] = useState<string>('');
  const [preLiveProgress, setPreLiveProgress] = useState<number>(0);

  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const webcamVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const smoothedLandmarksRef = useRef<(FaceWarpLandmarks | null)[]>([null, null]);
  const trackedBoxesRef = useRef<(FaceSeatBox | null)[]>([null, null]);
  const preLiveTrackerRef = useRef<ChallengeTrackerState | null>(null);
  const preLiveStepsRef = useRef<LivenessChallengeStep[]>([]);
  const preLiveActiveRef = useRef<boolean>(false);
  const deviceMetaRef = useRef<{ deviceId: string; deviceLabel: string }>({
    deviceId: '',
    deviceLabel: '',
  });

  useEffect(() => {
    const sync = () => setCreatorTrustTier(resolveCreatorTrustTier(isHumanVerified()));
    sync();
    return subscribePiSession(() => sync());
  }, []);

  const liveEngineRef = useRef({
    sliderValues,
    selectedLook,
    taggedFaces,
    selectedGoogleBg,
    relightIntensity,
    useWebcam,
  });

  useEffect(() => {
    liveEngineRef.current = {
      sliderValues,
      selectedLook,
      taggedFaces,
      selectedGoogleBg,
      relightIntensity,
      useWebcam,
    };
  }, [sliderValues, selectedLook, taggedFaces, selectedGoogleBg, relightIntensity, useWebcam]);

  const stopWebcamStream = useCallback(() => {
    preLiveActiveRef.current = false;
    setPreLiveChecking(false);
    setPreLiveProgress(0);
    setMediaPipeLocked(false);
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
    setIsLiveBroadcasting(false);
  }, []);

  const openRealWebcamStream = useCallback(async (): Promise<MediaStream | null> => {
    setWebcamError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setWebcamError('อุปกรณ์ไม่รองรับกล้องเว็บ — ใช้สตูดิโอจำลอง WebGL 60fps');
      return null;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 960 } },
        audio: false,
      });

      const camCheck = await inspectStreamForVirtualCamera(stream);
      if (!camCheck.allowed) {
        stream.getTracks().forEach((t) => t.stop());
        setWebcamError(camCheck.reason || 'ตรวจพบกล้องเสมือน/OBS — ไม่อนุญาตให้ใช้');
        return null;
      }

      deviceMetaRef.current = {
        deviceId: camCheck.deviceId,
        deviceLabel: camCheck.deviceLabel,
      };
      mediaStreamRef.current = stream;
      if (webcamVideoRef.current) {
        webcamVideoRef.current.srcObject = stream;
        await webcamVideoRef.current.play().catch(() => {});
      }
      setUseWebcam(true);
      void getFaceLandmarkerSingleton()
        .then((lm) => {
          landmarkerRef.current = lm;
        })
        .catch(() => {});
      return stream;
    } catch {
      setWebcamError('ไม่ได้รับสิทธิ์เปิดกล้อง — แสดงสตูดิโอ WebGL 60fps');
      stopWebcamStream();
      return null;
    }
  }, [stopWebcamStream]);

  const handleToggleWebcam = useCallback(async () => {
    if (useWebcam) {
      stopWebcamStream();
      setWebcamError(null);
      return;
    }
    await openRealWebcamStream();
  }, [useWebcam, stopWebcamStream, openRealWebcamStream]);

  // Enforce Virtual Camera check + Pre-Live 3D Head-Turn Liveness before real broadcast
  const handleToggleLiveBroadcast = useCallback(async () => {
    if (isLiveBroadcasting) {
      setIsLiveBroadcasting(false);
      preLiveActiveRef.current = false;
      setPreLiveChecking(false);
      return;
    }
    if (preLiveChecking) {
      preLiveActiveRef.current = false;
      setPreLiveChecking(false);
      return;
    }

    let stream = mediaStreamRef.current;
    if (!stream || !useWebcam) {
      stream = await openRealWebcamStream();
      if (!stream) return;
    } else {
      const check = await inspectStreamForVirtualCamera(stream);
      if (!check.allowed) {
        setWebcamError(check.reason || 'ตรวจพบกล้องเสมือน/OBS — ห้ามขึ้นไลฟ์ด้วยคลิปรีรัน');
        return;
      }
    }

    const steps = createLivenessChallengeSequence('prelive');
    preLiveStepsRef.current = steps;
    preLiveTrackerRef.current = createChallengeTrackerState();
    preLiveActiveRef.current = true;
    setPreLiveChecking(true);
    setPreLiveProgress(0);
    setPreLiveHint(`กำลังโหลด MediaPipe 3D (Zero-PII) — เตรียม${steps[0]?.labelTh ?? 'หันหน้า'}...`);

    try {
      landmarkerRef.current = await getFaceLandmarkerSingleton();
      if (preLiveTrackerRef.current) {
        preLiveTrackerRef.current.stepStartedAt = Date.now();
      }
      setPreLiveHint(`ท่าที่ 1/${steps.length}: ${steps[0]?.hintTh ?? ''}`);
    } catch {
      preLiveActiveRef.current = false;
      setPreLiveChecking(false);
      setWebcamError('ไม่สามารถโหลด MediaPipe 3D เพื่อยืนยันตัวตนก่อนขึ้นไลฟ์ได้');
    }
  }, [isLiveBroadcasting, preLiveChecking, useWebcam, openRealWebcamStream]);

  useEffect(() => {
    return () => {
      stopWebcamStream();
    };
  }, [stopWebcamStream]);

  // Live timeline playback scrubber in Video mode
  useEffect(() => {
    if (!isPlayingTimeline || mediaMode !== 'video') return;
    const timer = window.setInterval(() => {
      setPlayheadSec((prev) => {
        const next = prev + 0.05;
        return next >= totalDurationSec ? 0 : Number(next.toFixed(2));
      });
    }, 50);
    return () => window.clearInterval(timer);
  }, [isPlayingTimeline, mediaMode, totalDurationSec]);

  // 60fps Multi-Face WebGL Pipeline (ProWebGLFaceWarp.glsl + ProFaceSculptConfig)
  useEffect(() => {
    const canvas = glCanvasRef.current;
    const container = previewStageRef.current;
    if (!canvas || !container) return;

    const sourceCanvas = document.createElement('canvas');
    const sourceCtx = sourceCanvas.getContext('2d');
    if (!sourceCtx) return;

    let renderer: ProWebGLFaceWarpRenderer | null = null;
    let fallback2d: CanvasRenderingContext2D | null = null;

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(300, Math.round(rect.width * dpr));
      const h = Math.max(260, Math.round(rect.height * dpr));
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

    syncSize();
    try {
      renderer = new ProWebGLFaceWarpRenderer(canvas);
    } catch {
      fallback2d = canvas.getContext('2d');
    }

    const resizeObserver = new ResizeObserver(syncSize);
    resizeObserver.observe(container);

    const seatBoxes: FaceSeatBox[] = [
      { x: 5, y: 18, width: 43, height: 56 },
      { x: 52, y: 16, width: 43, height: 58 },
    ];

    let rafId = 0;
    let lastTrackAt = 0;
    let lockedReported = false;
    const startMs = performance.now();

    const tick = (now: number) => {
      const elapsedSec = (now - startMs) * 0.001;
      const state = liveEngineRef.current;
      const w = sourceCanvas.width;
      const h = sourceCanvas.height;
      const aspect = w / Math.max(1, h);

      // Sample real 478-point MediaPipe landmarks at ~20Hz when live webcam is on
      if (state.useWebcam && landmarkerRef.current && webcamVideoRef.current && now - lastTrackAt >= 50) {
        lastTrackAt = now;
        const vid = webcamVideoRef.current;
        if (vid.readyState >= 2 && vid.videoWidth > 0) {
          const analysis = detectFaceMeshFromVideo(landmarkerRef.current, vid);
          if (analysis.hasFace && analysis.allFacesLandmarks.length > 0) {
            if (!lockedReported) {
              lockedReported = true;
              setMediaPipeLocked(true);
            }
            for (let f = 0; f < 2; f += 1) {
              const facePts = analysis.allFacesLandmarks[f];
              if (facePts) {
                const adapted = extractFaceWarpLandmarksFromMediaPipe(facePts, aspect, true);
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
            if (lockedReported) {
              lockedReported = false;
              setMediaPipeLocked(false);
            }
            smoothedLandmarksRef.current = [null, null];
            trackedBoxesRef.current = [null, null];
          }

          // Evaluate Pre-Live 3D Head-Turn Liveness when user clicked Go-Live
          if (preLiveActiveRef.current && preLiveTrackerRef.current) {
            const outcome = evaluateLivenessChallengeFrame(
              analysis,
              preLiveStepsRef.current,
              preLiveTrackerRef.current,
              Date.now()
            );
            setPreLiveProgress(outcome.progressPct);
            setPreLiveHint(outcome.hintTh);
            if (outcome.status === 'all_passed') {
              preLiveActiveRef.current = false;
              const completed = [...preLiveTrackerRef.current.completedTypes];
              void issueLivenessAttestation({
                mode: 'prelive',
                challengesPassed: completed,
                parallaxScore: outcome.avgParallaxScore,
                deviceId: deviceMetaRef.current.deviceId,
                deviceLabel: deviceMetaRef.current.deviceLabel,
              }).then((att) => {
                setCreatorTrustTier(att.trustTier);
                setPreLiveChecking(false);
                setIsLiveBroadcasting(true);
              });
            } else if (outcome.status === 'timeout' || outcome.status === 'spoof_flat_2d') {
              preLiveActiveRef.current = false;
              setPreLiveChecking(false);
              setWebcamError(outcome.hintTh);
            }
          }
        }
      }

      const targets: FaceWarpRenderTarget[] = seatBoxes.map((box, idx) => {
        const isMaleGuest = idx === 1;
        const slot = state.taggedFaces[idx];
        const effectiveMale = isMaleGuest && Boolean(slot?.locked);
        const liveTracked = state.useWebcam ? smoothedLandmarksRef.current[idx] : null;
        const activeBox = (state.useWebcam && trackedBoxesRef.current[idx]) || box;
        return {
          userId: idx === 0 ? 'host_mind' : 'guest_slot',
          baseStyle: isMaleGuest ? 'male' : 'female',
          box: activeBox,
          landmarks: computeSeatLandmarks(activeBox, elapsedSec, idx, aspect, state.useWebcam, liveTracked),
          settings: mapUltraSlidersToProFaceSettings(
            state.sliderValues,
            state.selectedLook,
            effectiveMale
          ),
        };
      });

      renderLiveStageSourceFrame(
        sourceCtx,
        w,
        h,
        elapsedSec,
        targets,
        state.useWebcam ? webcamVideoRef.current : null
      );

      // Apply 3D Relighting & Google Virtual Background Atmosphere Tint
      const bgMeta = GOOGLE_REAL_BACKGROUNDS.find((b) => b.id === state.selectedGoogleBg);
      if (bgMeta && bgMeta.id !== 'none') {
        const relightRatio = clamp(state.relightIntensity / 100, 0, 1);
        sourceCtx.save();
        sourceCtx.globalAlpha = 0.35 + relightRatio * 0.45;
        const relightGrad = sourceCtx.createRadialGradient(
          w * 0.5,
          h * 0.25,
          w * 0.08,
          w * 0.5,
          h * 0.5,
          w * 0.85
        );
        relightGrad.addColorStop(0, bgMeta.glowRgba);
        relightGrad.addColorStop(1, bgMeta.tintRgba);
        sourceCtx.globalCompositeOperation = 'screen';
        sourceCtx.fillStyle = relightGrad;
        sourceCtx.fillRect(0, 0, w, h);
        sourceCtx.restore();
      }

      if (renderer) {
        renderer.renderFrame(sourceCanvas, targets);
      } else if (fallback2d) {
        fallback2d.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer?.dispose();
    };
  }, []);

  const currentVal = sliderValues[selectedItemKey] ?? 0;
  const activeGoogleBgMeta =
    GOOGLE_REAL_BACKGROUNDS.find((b) => b.id === selectedGoogleBg) ?? GOOGLE_REAL_BACKGROUNDS[0];

  const handleUpdateSlider = (val: number) => {
    setSliderValues((prev) => ({ ...prev, [selectedItemKey]: val }));
  };

  // เมื่อเลือกลุคสำเร็จรูป ให้ปรับทั้งเมคอัพและโครงหน้าอัตโนมัติทันที
  const handleSelectLookCard = (lookId: string) => {
    setSelectedLook(lookId);
    const lookObj = LOOK_CARDS.find((l) => l.id === lookId);
    if (lookId === 'none') {
      setSliderValues((prev) => ({
        ...prev,
        face_slim: 0,
        jaw_cut: 0,
        cheekbone: 0,
        skin_smooth: 0,
        makeup_lip_tint: 0,
      }));
    } else if (lookId === 'male_sharp') {
      setSliderValues((prev) => ({
        ...prev,
        jaw_cut: PRO_FACE_PRESETS.male.jawReduction,
        cheekbone: PRO_FACE_PRESETS.male.cheekboneSlim,
        skin_smooth: PRO_FACE_PRESETS.male.skinSmooth,
        makeup_lip_tint: 0,
      }));
    } else if (lookId === 'thai_royal') {
      setSliderValues((prev) => ({
        ...prev,
        face_slim: 32,
        jaw_cut: 28,
        cheekbone: 22,
        skin_smooth: 62,
        makeup_lip_tint: 42,
      }));
    } else if (lookId === 'vogue_clean') {
      setSliderValues((prev) => ({
        ...prev,
        face_slim: 24,
        jaw_cut: 20,
        cheekbone: 15,
        skin_smooth: 48,
        makeup_lip_tint: 25,
      }));
    } else {
      setSliderValues((prev) => ({
        ...prev,
        face_slim: 30,
        jaw_cut: PRO_FACE_PRESETS.female.jawReduction,
        cheekbone: PRO_FACE_PRESETS.female.cheekboneSlim,
        skin_smooth: PRO_FACE_PRESETS.female.skinSmooth,
        makeup_lip_tint: PRO_FACE_PRESETS.female.lipTint,
      }));
    }

    if (lookObj) {
      setTaggedFaces((prev) =>
        prev.map((f) => (f.slot === 1 ? { ...f, preset: lookObj.name } : f))
      );
      setClips((prev) =>
        prev.map((c) => (c.id === selectedClipId ? { ...c, filterPreset: lookObj.name } : c))
      );
    }
  };

  const handleSelectMakeupSwatch = (
    category: Exclude<MakeupSubTab, 'ลุคสำเร็จรูป'>,
    item: MakeupSwatchItem
  ) => {
    setSelectedMakeupSwatches((prev) => ({ ...prev, [category]: item.id }));
    if (category === 'ลิปสติก') {
      setSelectedItemKey('makeup_lip_tint');
      setSliderValues((prev) => ({ ...prev, makeup_lip_tint: item.intensityDefault }));
    } else if (category === 'คิ้ว') {
      setSelectedItemKey('brow_arch');
      setSliderValues((prev) => ({ ...prev, brow_arch: Math.round(item.intensityDefault * 0.4) }));
    } else {
      const key = `makeup_${category}`;
      setSelectedItemKey(key);
      setSliderValues((prev) => ({ ...prev, [key]: item.intensityDefault }));
    }
  };

  // ฟังก์ชันแบ่งช่วงคลิปย่อยตรงตำแหน่งหัวอ่าน (ไม่จำกัดจำนวนครั้ง)
  const handleSplitClipAtPlayhead = () => {
    setClips((prev) => {
      const next: TimelineClipSegment[] = [];
      let didSplit = false;
      for (const clip of prev) {
        if (!didSplit && playheadSec > clip.startSec + 0.1 && playheadSec < clip.endSec - 0.1) {
          didSplit = true;
          const mid = Number(playheadSec.toFixed(2));
          next.push({
            ...clip,
            id: `${clip.id}_a_${Date.now()}`,
            title: `ช่วงย่อย (${clip.startSec}s-${mid}s)`,
            endSec: mid,
          });
          next.push({
            ...clip,
            id: `${clip.id}_b_${Date.now() + 1}`,
            title: `ช่วงย่อย (${mid}s-${clip.endSec}s)`,
            startSec: mid,
          });
        } else {
          next.push(clip);
        }
      }
      return next;
    });
  };

  const handleDeleteSelectedClip = () => {
    setClips((prev) => {
      if (prev.length <= 1) return prev;
      const filtered = prev.filter((c) => c.id !== selectedClipId);
      if (filtered.length > 0) {
        setSelectedClipId(filtered[0].id);
      }
      return filtered;
    });
  };

  const handleTagGuestProfile = () => {
    setTaggedFaces((prev) =>
      prev.map((f) =>
        f.slot === 2
          ? {
              ...f,
              name: f.locked ? 'ยังไม่ได้แท็กโปรไฟล์' : 'คุณต้น (ทีมงาน UniSociety)',
              role: f.locked ? 'Guest · แตะเพื่อแท็ก' : 'Co-Host · ผู้ชาย (จำใบหน้าแล้ว)',
              preset: f.locked ? 'รอเลือกโปรไฟล์' : 'ผู้ชายหล่อคมแมตต์ (ไม่ปากแดง)',
              locked: !f.locked,
            }
          : f
      )
    );
  };

  // บันทึกโครงสร้างข้อมูลแบบ Versioned Universal Media Graph (100-Year Future-Proof Schema)
  const handleSavePresetPermanent = () => {
    const universalMediaGraph = {
      '@context': 'https://unisociety.app/schema/universal-media-graph/v1',
      schemaVersion: '2026.100Y',
      engine: 'ProWebGLFaceWarp-60fps-MultiPass',
      selectedLook,
      sliderValues,
      taggedFaces,
      selectedGoogleBg,
      relightIntensity,
      layers: [
        { layerId: 'face_sculpt_3d', type: 'webgl-liquify', nonDestructive: true },
        { layerId: 'makeup_skin_retouch', type: 'procedural-retouch', nonDestructive: true },
        { layerId: 'full_body_mesh', type: 'skeleton-mesh', nonDestructive: true },
        { layerId: 'google_3d_bg_relight', type: 'depth-virtual-bg', nonDestructive: true },
      ],
      updatedAt: Date.now(),
    };

    try {
      localStorage.setItem(ULTRA_PRESET_STORAGE_KEY, JSON.stringify(universalMediaGraph));
    } catch {
      // ignore storage quota
    }
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <div className="min-h-screen bg-[#0a1f17] text-white flex flex-col max-w-md mx-auto border-x border-[#f6d87e]/30 select-none">
      {/* แถบเลือกโหมดสื่อ 3 รูปแบบ: ภาพนิ่ง / คลิปวิดีโอ / ถ่ายทอดสด */}
      <div className="p-3 bg-[#134632] border-b border-[#f6d87e]/30 flex items-center justify-between gap-2">
        <div className="flex bg-[#091c14] p-1 rounded-xl border border-[#f6d87e]/25 flex-1">
          {[
            { id: 'photo', label: 'ภาพนิ่ง', icon: Camera },
            { id: 'video', label: 'คลิปวิดีโอ', icon: Video },
            { id: 'live', label: 'ไลฟ์สด', icon: Radio },
          ].map((m) => {
            const Icon = m.icon;
            const active = mediaMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMediaMode(m.id as MediaMode);
                  if (m.id !== 'live') setIsLiveBroadcasting(false);
                }}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer ${
                  active ? 'bg-[#f6d87e] text-[#134632]' : 'text-neutral-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] px-2 py-1 rounded-lg bg-emerald-950 text-emerald-300 border border-emerald-500/30 font-semibold flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" />
            <span>60fps · 100Y</span>
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง Pop Studio Ultra"
              className="w-7 h-7 rounded-full bg-black/50 hover:bg-black/75 text-[#f6d87e] border border-[#f6d87e]/40 flex items-center justify-center cursor-pointer transition"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* หน้าจอพรีวิวกล้อง WebGL 60fps & การตรวจจับโครงหน้า + ฉากหลัง Google */}
      <div
        ref={previewStageRef}
        className="relative flex-1 min-h-[290px] bg-gradient-to-b from-[#134632]/40 via-neutral-900 to-black p-3 flex flex-col justify-between overflow-hidden"
      >
        <video ref={webcamVideoRef} playsInline muted autoPlay className="hidden" />
        <canvas
          ref={glCanvasRef}
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />

        {/* แถบสถานะด้านบนพรีวิว */}
        <div className="space-y-1 z-10">
          <div className="flex items-center justify-between gap-1.5">
            {mediaMode === 'live' ? (
              <span
                className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold flex items-center gap-1.5 backdrop-blur ${
                  isLiveBroadcasting
                    ? 'bg-rose-600/95 text-white animate-pulse'
                    : 'bg-black/65 text-[#f6d87e] border border-[#f6d87e]/45'
                }`}
              >
                {isLiveBroadcasting
                  ? '🔴 กำลังเผยแพร่ไลฟ์สดสาธารณะ'
                  : '🔒 พรีวิวส่วนตัว (ยังไม่เผยแพร่)'}
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-black/65 backdrop-blur text-[#f6d87e] border border-[#f6d87e]/35">
                {mediaMode === 'photo'
                  ? '📸 ปรับแต่งภาพนิ่งความละเอียดสูง'
                  : `🎬 ตัดต่อคลิป (${clips.length} ช่วงย่อย)`}
              </span>
            )}

            <div className="flex items-center gap-1">
              {useWebcam && mediaPipeLocked && (
                <span className="px-2 py-1 rounded-full text-[9.5px] font-bold bg-emerald-950/85 backdrop-blur text-emerald-200 border border-emerald-400/50">
                  ✨ 478-pt 3D
                </span>
              )}
              {selectedGoogleBg !== 'none' && (
                <span className="px-2 py-1 rounded-full text-[9.5px] bg-sky-950/80 backdrop-blur text-sky-300 border border-sky-400/40 flex items-center gap-1">
                  <MapPin className="w-2.5 h-2.5" /> Google 3D
                </span>
              )}
              <button
                type="button"
                onClick={handleToggleWebcam}
                className={`px-2 py-1 rounded-full text-[9.5px] font-bold border backdrop-blur flex items-center gap-1 cursor-pointer transition ${
                  useWebcam
                    ? 'bg-emerald-500/90 text-neutral-950 border-emerald-300'
                    : 'bg-black/65 text-[#f6d87e] border-[#f6d87e]/40 hover:bg-black/80'
                }`}
              >
                {useWebcam ? <VideoOff className="w-3 h-3" /> : <Video className="w-3 h-3" />}
                <span>{useWebcam ? 'ปิดกล้อง' : 'กล้องจริง'}</span>
              </button>
            </div>
          </div>

          {preLiveChecking && (
            <div className="p-2 rounded-xl bg-black/85 backdrop-blur border border-[#f6d87e]/70 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-extrabold text-[#f6d87e]">
                <span>🛡️ สแกน 3 มิติก่อนขึ้นไลฟ์ (Anti-Rerun · Zero-PII)</span>
                <span>{preLiveProgress}%</span>
              </div>
              <p className="text-[10.5px] font-bold text-white">{preLiveHint}</p>
              <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#FF85CE] via-[#f6d87e] to-emerald-400 transition-all duration-150"
                  style={{ width: `${preLiveProgress}%` }}
                />
              </div>
            </div>
          )}

          {webcamError && (
            <p className="text-[10px] text-amber-200 bg-black/75 backdrop-blur px-2.5 py-1 rounded-lg border border-amber-400/40">
              {webcamError}
            </p>
          )}
        </div>

        {/* กรอบตรวจจับใบหน้า & ระบบแท็กโปรไฟล์จดจำใบหน้า */}
        <div className="grid grid-cols-2 gap-2.5 my-auto z-10">
          {taggedFaces.map((face) => (
            <div
              key={face.slot}
              onClick={face.slot === 2 ? handleTagGuestProfile : undefined}
              className={`rounded-2xl border-2 p-2.5 backdrop-blur-[2px] transition cursor-pointer ${
                face.slot === 1
                  ? 'border-[#FF85CE]/90 bg-black/30'
                  : face.locked
                    ? 'border-sky-400/90 bg-black/30'
                    : 'border-dashed border-[#f6d87e]/70 bg-black/45 hover:bg-black/60'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-black/75 text-[#f6d87e]">
                  {face.locked ? '✓ จำใบหน้าแล้ว' : '+ แท็กโปรไฟล์'}
                </span>
                {face.slot === 2 && <UserPlus className="w-3.5 h-3.5 text-[#f6d87e]" />}
              </div>
              <p className="text-xs font-bold text-white truncate drop-shadow">{face.name}</p>
              <p className="text-[10px] text-neutral-200 drop-shadow">{face.role}</p>
              <p className="text-[10px] text-emerald-300 mt-1 truncate drop-shadow">
                ฟิลเตอร์: {face.preset}
              </p>
            </div>
          ))}
        </div>

        {/* แถบสถานะฉากหลัง Google แบบย่อเมื่อเปิดใช้งาน */}
        {selectedGoogleBg !== 'none' && (
          <div className="z-10 mb-1.5 px-2.5 py-1 rounded-lg bg-black/65 backdrop-blur border border-sky-400/35 flex items-center justify-between text-[10px]">
            <span className="text-sky-200 truncate">
              📍 {activeGoogleBgMeta.name} · {activeGoogleBgMeta.lighting}
            </span>
            <span className="text-[#f6d87e] font-bold ml-2 shrink-0">
              Relight {relightIntensity}%
            </span>
          </div>
        )}

        {/* แถบไทม์ไลน์แบ่งช่วงคลิปย่อยไม่จำกัด (แสดงเมื่ออยู่โหมดคลิปวิดีโอ) */}
        {mediaMode === 'video' && (
          <div className="z-10 bg-black/80 backdrop-blur p-2.5 rounded-xl border border-[#f6d87e]/30 space-y-2">
            <div className="flex items-center justify-between gap-1.5 text-[11px]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsPlayingTimeline((p) => !p)}
                  aria-label={isPlayingTimeline ? 'หยุดเล่นไทม์ไลน์' : 'เล่นไทม์ไลน์'}
                  className="w-6 h-6 rounded-full bg-[#f6d87e] text-[#134632] flex items-center justify-center cursor-pointer"
                >
                  {isPlayingTimeline ? (
                    <Pause className="w-3 h-3" />
                  ) : (
                    <Play className="w-3 h-3 ml-0.5" />
                  )}
                </button>
                <span className="text-[#f6d87e] font-bold tabular-nums">
                  {playheadSec.toFixed(2)}s / {totalDurationSec.toFixed(1)}s
                </span>
              </div>
              <div className="flex items-center gap-1">
                {clips.length > 1 && (
                  <button
                    type="button"
                    onClick={handleDeleteSelectedClip}
                    title="ลบช่วงที่เลือก"
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white transition cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSplitClipAtPlayhead}
                  className="px-2.5 py-1 rounded-lg bg-[#FF85CE] text-neutral-950 font-bold flex items-center gap-1 hover:brightness-105 cursor-pointer"
                >
                  <Scissors className="w-3 h-3" />
                  <span>แบ่งช่วงตรงนี้ (Split)</span>
                </button>
              </div>
            </div>

            <input
              type="range"
              min={0.2}
              max={totalDurationSec - 0.2}
              step={0.05}
              value={playheadSec}
              onChange={(e) => setPlayheadSec(Number(e.target.value))}
              className="w-full h-1.5 bg-neutral-700 rounded-lg accent-[#f6d87e] cursor-pointer"
            />

            <div className="flex gap-1 overflow-x-auto pb-0.5">
              {clips.map((c, idx) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedClipId(c.id)}
                  className={`px-2 py-1 rounded text-[10px] whitespace-nowrap border cursor-pointer ${
                    selectedClipId === c.id
                      ? 'bg-[#f6d87e] text-[#134632] border-[#f6d87e] font-bold'
                      : 'bg-[#134632]/70 text-white border-white/15'
                  }`}
                >
                  #{idx + 1} ({c.startSec}s–{c.endSec}s) · {c.filterPreset}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ปุ่มยืนยันขึ้นไลฟ์จริง (เฉพาะโหมดไลฟ์สด — บังคับ Pre-Live 3D Liveness + Tiered Trust) */}
        {mediaMode === 'live' && (
          <div className="z-10 flex items-center justify-between gap-2 bg-black/75 backdrop-blur px-3 py-2 rounded-xl border border-[#f6d87e]/30">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-neutral-100 truncate">
                {isLiveBroadcasting
                  ? '🔴 กำลังถ่ายทอดสด (Anti-Rerun ON)'
                  : preLiveChecking
                    ? 'กำลังยืนยันตัวตน 3 มิติก่อนขึ้นไลฟ์...'
                    : 'ปรับหน้าและฉากให้พอใจก่อนกดเริ่มไลฟ์'}
              </p>
              <p className="text-[9.5px] text-[#f6d87e] truncate">
                {creatorTrustTier === 'pi_kyc_verified'
                  ? '💎 Pi KYC Verified · Zero-Custody P2P'
                  : '✨ ครีเอเตอร์ยืนยันตัวตนแล้ว (รอ Pi KYC) · รับของขวัญกิจกรรมได้'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleToggleLiveBroadcast()}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                isLiveBroadcasting
                  ? 'bg-neutral-700 text-white'
                  : preLiveChecking
                    ? 'bg-amber-600 text-white'
                    : 'bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-lg'
              }`}
            >
              {isLiveBroadcasting
                ? '⏹ จบไลฟ์สด'
                : preLiveChecking
                  ? 'ยกเลิกสแกน'
                  : '🔴 เริ่มไลฟ์สดจริง'}
            </button>
          </div>
        )}
      </div>

      {/* แผงควบคุมด้านล่างสไตล์ CapCut Ultra (สไลเดอร์ + ไอคอนตัวอย่างทรง + บันทึกค่าล่วงหน้า) */}
      <div className="bg-[#0e3224] border-t border-[#f6d87e]/30 p-3 space-y-3">
        {/* แถบสไลเดอร์ปรับระดับความละเอียด */}
        <div className="flex items-center gap-3 px-1">
          <span className="text-xs font-bold text-[#f6d87e] w-9 text-right tabular-nums">
            {currentVal}
          </span>
          <input
            type="range"
            min={-50}
            max={100}
            value={currentVal}
            onChange={(e) => handleUpdateSlider(Number(e.target.value))}
            className="flex-1 h-1.5 bg-[#091c14] rounded-lg accent-[#f6d87e] cursor-pointer"
          />
          <button
            type="button"
            onClick={() => handleUpdateSlider(0)}
            className="text-[11px] text-neutral-300 hover:text-white flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> รีเซ็ต
          </button>
        </div>

        {/* หมวดย่อยเฉพาะแท็บปรับรูปร่างใบหน้า (ใบหน้า / ตา / จมูก / ปาก / คิ้ว) */}
        {activeTab === 'reshape' && (
          <div className="space-y-2">
            <div className="flex gap-3 border-b border-white/10 pb-1.5 px-1">
              {RESHAPE_SUBTABS.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => {
                    setReshapeSubTab(sub);
                    setSelectedItemKey(RESHAPE_ITEMS[sub][0].id);
                  }}
                  className={`text-xs font-bold transition cursor-pointer ${
                    reshapeSubTab === sub
                      ? 'text-[#f6d87e] underline underline-offset-4'
                      : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1">
              {RESHAPE_ITEMS[reshapeSubTab].map((item) => {
                const isSel = selectedItemKey === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedItemKey(item.id)}
                    className="flex flex-col items-center gap-1 min-w-[62px] cursor-pointer"
                  >
                    <div
                      className={`w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold border-2 transition ${
                        isSel
                          ? 'bg-[#f6d87e]/20 border-[#f6d87e] text-[#f6d87e] scale-105'
                          : `bg-[#091c14] ${item.previewColor} text-neutral-200`
                      }`}
                    >
                      {item.shapeHint}
                    </div>
                    <span
                      className={`text-[10px] ${
                        isSel ? 'text-[#f6d87e] font-bold' : 'text-neutral-300'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* แท็บลุค & เมคอัพพร้อมการ์ดตัวอย่างผลลัพธ์ + 6 หมวดเมคอัพย่อย */}
        {(activeTab === 'looks' || activeTab === 'makeup') && (
          <div className="space-y-2">
            <div className="flex gap-2.5 overflow-x-auto border-b border-white/10 pb-1.5 px-1">
              {MAKEUP_SUBTABS.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setMakeupSubTab(sub)}
                  className={`text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                    makeupSubTab === sub
                      ? 'text-[#f6d87e] underline underline-offset-4'
                      : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>

            {makeupSubTab === 'ลุคสำเร็จรูป' ? (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {LOOK_CARDS.map((look) => {
                  const isSel = selectedLook === look.id;
                  return (
                    <button
                      key={look.id}
                      type="button"
                      onClick={() => handleSelectLookCard(look.id)}
                      className={`min-w-[82px] rounded-xl p-1.5 border text-left transition cursor-pointer ${
                        isSel
                          ? 'border-[#f6d87e] bg-[#f6d87e]/15'
                          : 'border-white/10 bg-[#091c14]'
                      }`}
                    >
                      <div
                        className={`h-10 rounded-lg bg-gradient-to-br ${look.gradient} mb-1 flex items-end p-1`}
                      >
                        <span className="text-[8px] bg-black/70 text-white px-1 rounded">
                          {look.badge}
                        </span>
                      </div>
                      <div className="text-[10px] font-bold truncate">{look.name}</div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {MAKEUP_SWATCHES[makeupSubTab].map((swatch) => {
                  const isSel = selectedMakeupSwatches[makeupSubTab] === swatch.id;
                  return (
                    <button
                      key={swatch.id}
                      type="button"
                      onClick={() => handleSelectMakeupSwatch(makeupSubTab, swatch)}
                      className={`min-w-[78px] rounded-xl p-1.5 border text-left transition cursor-pointer ${
                        isSel
                          ? 'border-[#f6d87e] bg-[#f6d87e]/15'
                          : 'border-white/10 bg-[#091c14]'
                      }`}
                    >
                      <div
                        className={`h-9 rounded-lg bg-gradient-to-br ${swatch.swatchStyle} mb-1 flex items-center justify-center`}
                      >
                        {makeupSubTab === 'ลิปสติก' ? (
                          <Smile className="w-3.5 h-3.5 text-white/80" />
                        ) : (
                          <Eye className="w-3.5 h-3.5 text-white/80" />
                        )}
                      </div>
                      <div className="text-[10px] font-bold truncate">{swatch.label}</div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* แท็บปรับผิวพรรณ (อัตโนมัติ & ด้วยตนเอง: ลบริ้วรอย / ฟันขาว / ผิวเนียน) */}
        {activeTab === 'face_skin' && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 px-1">
              <button
                type="button"
                onClick={() => {
                  setSkinMode('auto');
                  setSliderValues((prev) => ({
                    ...prev,
                    skin_smooth: 58,
                    wrinkle_erase: 52,
                    dark_spot: 50,
                    teeth_white: 42,
                    even_tone: 40,
                    face_bright: 32,
                  }));
                }}
                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer transition ${
                  skinMode === 'auto'
                    ? 'bg-[#f6d87e] text-[#134632]'
                    : 'bg-[#091c14] text-neutral-300 border border-white/10'
                }`}
              >
                ✨ อัตโนมัติ (AI)
              </button>
              <button
                type="button"
                onClick={() => setSkinMode('manual')}
                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer transition ${
                  skinMode === 'manual'
                    ? 'bg-[#f6d87e] text-[#134632]'
                    : 'bg-[#091c14] text-neutral-300 border border-white/10'
                }`}
              >
                🎛️ ปรับด้วยตนเอง
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {SKIN_MANUAL_ITEMS.map((item) => {
                const isSel = selectedItemKey === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSkinMode('manual');
                      setSelectedItemKey(item.id);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs whitespace-nowrap border transition cursor-pointer ${
                      isSel
                        ? 'bg-[#f6d87e] text-[#134632] border-[#f6d87e] font-bold'
                        : 'bg-[#091c14] text-neutral-200 border-white/15'
                    }`}
                  >
                    {item.label} ({sliderValues[item.id] ?? item.defaultVal})
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* แท็บร่างกายเต็มตัว (เอวคอด / หน้าอก / สะโพก / ขาเรียว / ศีรษะ / คอ / แขน) */}
        {activeTab === 'body' && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {BODY_ITEMS.map((item) => {
              const isSel = selectedItemKey === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedItemKey(item.id)}
                  className={`px-3 py-2 rounded-xl text-xs whitespace-nowrap border transition cursor-pointer ${
                    isSel
                      ? 'bg-[#FF85CE] text-neutral-950 border-[#FF85CE] font-bold'
                      : 'bg-[#091c14] text-neutral-200 border-white/15'
                  }`}
                >
                  {item.label} ({sliderValues[item.id] ?? item.defaultVal})
                </button>
              );
            })}
          </div>
        )}

        {/* แท็บฉากหลังสถานที่จริงจาก Google Maps / Places + 3D Relighting */}
        {activeTab === 'bg_google' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-sky-300">
              <span className="flex items-center gap-1">
                <Sun className="w-3.5 h-3.5" /> ปรับแสงตัวคนให้กลมกลืนฉาก Google: {relightIntensity}%
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={relightIntensity}
                onChange={(e) => setRelightIntensity(Number(e.target.value))}
                className="w-24 h-1 accent-sky-400 cursor-pointer"
              />
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {GOOGLE_REAL_BACKGROUNDS.map((bg) => {
                const isSel = selectedGoogleBg === bg.id;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => setSelectedGoogleBg(bg.id)}
                    className={`min-w-[135px] p-2 rounded-xl border text-left transition cursor-pointer ${
                      isSel ? 'bg-sky-500/20 border-sky-400' : 'bg-[#091c14] border-white/10'
                    }`}
                  >
                    <div className="text-[11px] font-bold text-white truncate">{bg.name}</div>
                    <div className="text-[9px] text-sky-300 truncate">{bg.location}</div>
                    <div className="text-[9px] text-neutral-400 truncate">{bg.lighting}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* แถบเมนูหลักด้านล่าง (ลุค / ใบหน้า / ปรับรูปร่าง / ร่างกาย / ฉาก Google) */}
        <div className="grid grid-cols-5 gap-1 pt-1 border-t border-white/10">
          {[
            { id: 'looks', label: 'ลุค/เมคอัพ', icon: Sparkles },
            { id: 'face_skin', label: 'ใบหน้า/ผิว', icon: Wand2 },
            { id: 'reshape', label: 'ปรับรูปร่าง', icon: Sliders },
            { id: 'body', label: 'ร่างกาย', icon: User },
            { id: 'bg_google', label: 'ฉาก Google', icon: MapPin },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as MainToolTab)}
                className={`py-1.5 rounded-lg flex flex-col items-center gap-0.5 text-[10px] transition cursor-pointer ${
                  active
                    ? 'text-[#f6d87e] font-bold bg-[#134632]'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* ปุ่มบันทึกเป็นค่าที่กำหนดไว้ล่วงหน้า (เหมือน CapCut ด้านล่างสุด) */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSavePresetPermanent}
            className="flex-1 py-2.5 rounded-xl font-bold text-xs bg-gradient-to-r from-[#f6d87e] to-[#d4af37] text-[#134632] flex items-center justify-center gap-1.5 shadow-md hover:brightness-105 transition cursor-pointer"
          >
            {savedNotice ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>บันทึกเป็นค่าที่กำหนดไว้ล่วงหน้าเรียบร้อย!</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>บันทึกเป็นค่าที่กำหนดไว้ล่วงหน้า (ใช้ได้ทุกโหมด)</span>
              </>
            )}
          </button>
          <span
            title="Universal Media Graph v2026.100Y (Non-Destructive Layer Stack)"
            className="px-2 py-2.5 rounded-xl bg-[#091c14] border border-[#f6d87e]/25 text-[#f6d87e] flex items-center gap-1 text-[10px] font-bold shrink-0"
          >
            <Layers className="w-3.5 h-3.5" />
            <Plus className="w-2.5 h-2.5" />
          </span>
        </div>
      </div>
    </div>
  );
}
