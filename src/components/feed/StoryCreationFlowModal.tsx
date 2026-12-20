import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AtSign,
  Bookmark,
  Check,
  CheckSquare,
  ChevronDown,
  Clock,
  Crop,
  ExternalLink,
  Flame,
  Globe,
  Infinity as InfinityIcon,
  Layers,
  Link2,
  Loader2,
  Maximize2,
  Move,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Users,
  Video,
  Volume2,
  VolumeX,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { UserIdentity } from '../../types/popsocial';
import { isSupportedVideoFile, prepareMediaFile } from '../../utils/feedMediaStorage';
import { loadProfileGalleryFromStorage } from '../../utils/profileGalleryStorage';
import {
  DEFAULT_AUDIO_MIX,
  applyVideoManualAudioMix,
  createUploadedAudioTrack,
  normalizeAudioMix,
  resolveEffectiveMusicDurationSec,
  searchStoryMusicCatalog,
  storyAudioEngine,
  type AudioMixSettings,
  type GlobalMusicLicenseFilter,
  type MusicCatalogTab,
  type StoryAudioState,
} from '../../utils/storyMusicEngine';
import { AudioMixControlPanel } from './AudioMixControlPanel';
import { TranslucentMusicSegmentOverlay } from './TranslucentMusicSegmentOverlay';
import { FeedPersonAvatar } from './FeedArtwork';
import { STORY_GRADIENT_CLASSES, VerticalSceneArtwork } from './StoriesClipsArtwork';
import {
  STORY_COMMUNITY_USERS,
  STORY_DURATION_PRESETS,
  STORY_EFFECT_OPTIONS,
  STORY_MUSIC_CATALOG,
  STORY_STICKER_CATALOG,
  formatSecondsMmSs,
  getStoryEffectFilterClass,
  getStoryEffectOverlayTintClass,
  getStoryOverlayPositionClass,
  getStoryPrivacyLabel,
  getStoryVideoCropFrameClass,
  getStoryVideoTransformClass,
  resolveStoryDurationSec,
  snapPercentToStep,
  type FeedStoryItem,
  type StoryCropAspect,
  type StoryDurationMode,
  type StoryEffectId,
  type StoryGradientId,
  type StoryLinkAttachment,
  type StoryMusicTrack,
  type StoryOverlayItem,
  type StoryOverlayZone,
  type StoryPrivacyLevel,
  type VerticalSceneId,
} from './storiesAndClipsData';

interface StoryCreationFlowModalProps {
  user: UserIdentity;
  userAvatarUrl?: string;
  onClose: () => void;
  onPublishStories: (stories: FeedStoryItem[]) => void;
}

type FlowScreen = 'entry' | 'editor';
type EditorToolPanel =
  | null
  | 'music'
  | 'sticker'
  | 'text'
  | 'effect'
  | 'crop'
  | 'duration'
  | 'mention'
  | 'link'
  | 'privacy'
  | 'interaction';
type GalleryAlbumFilter = 'all' | 'profile-photos' | 'recommended-scenes';

interface GalleryTileItem {
  id: string;
  label: string;
  album: GalleryAlbumFilter;
  mediaKind: 'image' | 'scene';
  mediaUrl?: string;
  sceneId?: VerticalSceneId;
}

interface CropRectNorm {
  x: number; // 0..1 relative to stage width
  y: number; // 0..1 relative to stage height
  w: number; // 0.15..1
  h: number; // 0.15..1
}

interface StoryDraftSlide {
  id: string;
  mediaKind: 'image' | 'video' | 'text' | 'scene';
  mediaUrl?: string;
  originalMediaUrl?: string;
  posterUrl?: string;
  isCropped?: boolean;
  persistedDataUrl?: string;
  sceneId?: VerticalSceneId;
  fileName?: string;
  gradientId: StoryGradientId;
  effectId: StoryEffectId;
  isBoomerang: boolean;
  musicTrack?: StoryMusicTrack;
  overlays: StoryOverlayItem[];
  linkAttachment?: StoryLinkAttachment;
  // Live zoom (0.40..2.60) & free 2D pan normalized by stage size
  mediaZoom: number;
  panNormX: number;
  panNormY: number;
  // Video crop aspect & trim range
  videoCropAspect: StoryCropAspect;
  videoDurationSec?: number;
  trimStartSec: number;
  trimEndSec?: number;
  durationMode: StoryDurationMode;
  audioMix: AudioMixSettings;
}

const GRADIENT_CHOICES: Array<{ id: StoryGradientId; label: string }> = [
  { id: 'emerald-gold', label: 'มรกต-ทอง' },
  { id: 'pearl-rose', label: 'ชมพูพาสเทล' },
  { id: 'sunset-amber', label: 'แสงเย็น' },
  { id: 'deep-forest', label: 'เขียวเข้ม' },
];

const TEXT_STYLE_CHOICES: Array<{
  id: NonNullable<StoryOverlayItem['styleVariant']>;
  label: string;
  previewClass: string;
}> = [
  {
    id: 'emerald',
    label: 'เขียวเข้ม',
    previewClass: 'bg-[#1B4332]/90 text-[#F6DE92] border border-[#D4AF37]/70',
  },
  { id: 'white', label: 'ขาวเด่น', previewClass: 'bg-white/95 text-[#1B4332] shadow-md' },
  { id: 'gold', label: 'ทองแชมเปญ', previewClass: 'bg-[#D4AF37]/95 text-white shadow-md' },
  {
    id: 'rose',
    label: 'ชมพูพาสเทล',
    previewClass: 'bg-[#FDF2F4]/95 text-[#1B4332] border border-[#E5B8C4]',
  },
  {
    id: 'transparent',
    label: 'โปร่งใส',
    previewClass: 'bg-transparent text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]',
  },
];

const CROP_ASPECT_OPTIONS: Array<{ id: StoryCropAspect; label: string; ratio: number | null }> = [
  { id: 'free', label: 'อิสระ', ratio: null },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
  { id: '4:5', label: '4:5', ratio: 4 / 5 },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
];

const QUICK_MUSIC_SEARCH_CHIPS: Array<{
  label: string;
  query: string;
  suggestedTab?: MusicCatalogTab;
}> = [
  { label: 'เพลงไทยฮิต', query: 'Thai Pop', suggestedTab: 'thai' },
  { label: 'ป๊อปไทย', query: 'ป๊อปไทย', suggestedTab: 'thai' },
  { label: 'อินดี้ไทย', query: 'อินดี้ไทย', suggestedTab: 'thai' },
  { label: 'อะคูสติกไทย', query: 'อะคูสติกไทย', suggestedTab: 'thai' },
  { label: 'ลูกทุ่ง', query: 'ลูกทุ่ง', suggestedTab: 'thai' },
  { label: 'ชิลล์ Lo-fi', query: 'chill', suggestedTab: 'royalty-free' },
  { label: 'ป๊อปสากล', query: 'pop', suggestedTab: 'international' },
  { label: 'เปียโน', query: 'piano', suggestedTab: 'royalty-free' },
  { label: 'แจ๊สคาเฟ่', query: 'jazz', suggestedTab: 'royalty-free' },
];

const RECOMMENDED_GALLERY_SCENES: GalleryTileItem[] = [
  {
    id: 'gal-scene-1',
    label: 'คาเฟ่อารีย์',
    album: 'recommended-scenes',
    mediaKind: 'scene',
    sceneId: 'ari-latte-pour',
  },
  {
    id: 'gal-scene-2',
    label: 'หมอกเชียงใหม่',
    album: 'recommended-scenes',
    mediaKind: 'scene',
    sceneId: 'chiangmai-mist-trail',
  },
  {
    id: 'gal-scene-3',
    label: 'เรือนกระจกทอง',
    album: 'recommended-scenes',
    mediaKind: 'scene',
    sceneId: 'botanical-gold-light',
  },
  {
    id: 'gal-scene-4',
    label: 'แสงเย็นริมน้ำ',
    album: 'recommended-scenes',
    mediaKind: 'scene',
    sceneId: 'sunset-river-walk',
  },
  {
    id: 'gal-scene-5',
    label: 'มัทฉะบาร์',
    album: 'recommended-scenes',
    mediaKind: 'scene',
    sceneId: 'matcha-craft-bar',
  },
  {
    id: 'gal-scene-6',
    label: 'ไฟเมืองกรุง',
    album: 'recommended-scenes',
    mediaKind: 'scene',
    sceneId: 'bangkok-neon-stroll',
  },
];

const DEFAULT_OVERLAY_COORDS: Array<{ xPct: number; yPct: number; zone: StoryOverlayZone }> = [
  { xPct: 50, yPct: 45, zone: 'middle-center' },
  { xPct: 50, yPct: 30, zone: 'top-center' },
  { xPct: 50, yPct: 60, zone: 'bottom-center' },
  { xPct: 35, yPct: 40, zone: 'middle-left' },
  { xPct: 65, yPct: 55, zone: 'middle-right' },
  { xPct: 40, yPct: 25, zone: 'top-left' },
  { xPct: 60, yPct: 65, zone: 'bottom-right' },
];

const clamp = (val: number, min: number, max: number) => Math.min(max, Math.max(min, val));

const formatSecShort = (sec: number): string => {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  return mins > 0 ? `${mins}:${rem.toFixed(0).padStart(2, '0')}` : `${rem.toFixed(1)} วิ`;
};

const getOverlayPillClass = (item: StoryOverlayItem): string => {
  if (item.kind === 'sticker') {
    return 'px-3.5 py-1.5 rounded-2xl bg-white/92 text-[#1B4332] border border-[#D4AF37]/70 text-sm sm:text-base font-extrabold shadow-lg';
  }
  if (item.kind === 'mention') {
    return 'px-3 py-1 rounded-full bg-gradient-to-r from-[#1B4332]/92 to-[#275D46]/92 text-[#F6DE92] border border-[#D4AF37] text-xs sm:text-sm font-extrabold shadow-lg';
  }
  const found = TEXT_STYLE_CHOICES.find((c) => c.id === item.styleVariant);
  return `px-3.5 py-2 rounded-2xl text-sm sm:text-base font-extrabold max-w-[260px] text-center break-words whitespace-pre-wrap ${
    found ? found.previewClass : TEXT_STYLE_CHOICES[0].previewClass
  }`;
};

// Compute live image placement rect inside stage using full-frame contain at 100% + top/head-protected anchor when zoomed in!
const computeImagePlacement = (
  iw: number,
  ih: number,
  stageW: number,
  stageH: number,
  zoom: number,
  panNormX: number,
  panNormY: number
) => {
  // Base scale uses contain (Math.min) so 100% of the subject — including top/head — is never cut off by default!
  const baseScale = Math.min(stageW / iw, stageH / ih);
  const drawW = iw * baseScale * zoom;
  const drawH = ih * baseScale * zoom;

  const minDx = Math.min(0, stageW - drawW);
  const maxDx = Math.max(0, stageW - drawW);
  const anchorDx = (stageW - drawW) / 2;
  const dx = clamp(anchorDx + panNormX * stageW, minDx, maxDx);

  const minDy = Math.min(0, stageH - drawH);
  const maxDy = Math.max(0, stageH - drawH);
  // When zoomed in taller than the stage, bias vertical anchor toward the top (15% from top instead of 50%) so heads stay inside frame!
  const anchorDy =
    drawH > stageH ? clamp(-((drawH - stageH) * 0.15), minDy, maxDy) : (stageH - drawH) / 2;
  const dy = clamp(anchorDy + panNormY * stageH, minDy, maxDy);

  const boundX = Math.abs(stageW - drawW) / 2;
  const boundY = Math.abs(stageH - drawH) / 2;
  return { dx, dy, drawW, drawH, boundX, boundY, minDx, maxDx, minDy, maxDy, anchorDx, anchorDy };
};

// Draw framed image onto 2D canvas (with sleek ambient emerald-gold backdrop whenever photo doesn't cover full 9:16 frame)
const drawFramedImageOnCanvas = (
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  stageW: number,
  stageH: number,
  zoom: number,
  panNormX: number,
  panNormY: number
) => {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih || stageW <= 0 || stageH <= 0) return;

  ctx.clearRect(0, 0, stageW, stageH);

  // Ambient emerald-velvet backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, stageW, stageH);
  bgGrad.addColorStop(0, '#0C241B');
  bgGrad.addColorStop(0.5, '#173A2C');
  bgGrad.addColorStop(1, '#0A1C15');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, stageW, stageH);

  const { dx, dy, drawW, drawH } = computeImagePlacement(
    iw,
    ih,
    stageW,
    stageH,
    zoom,
    panNormX,
    panNormY
  );

  // If image doesn't cover the full frame, draw a soft translucent ambient glow of the photo behind it (top-aligned)
  if (drawW < stageW - 1 || drawH < stageH - 1) {
    ctx.save();
    ctx.globalAlpha = 0.22;
    const bgCover = Math.max(stageW / iw, stageH / ih);
    const bgW = iw * bgCover;
    const bgH = ih * bgCover;
    ctx.drawImage(img, (stageW - bgW) / 2, Math.min(0, (stageH - bgH) * 0.18), bgW, bgH);
    ctx.restore();
  }

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Subtle rounded frame & shadow when image fits inside stage with breathing room
  if (drawW < stageW - 2 || drawH < stageH - 2) {
    const r = Math.min(18, drawW * 0.04, drawH * 0.04);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    ctx.beginPath();
    ctx.roundRect(dx, dy, drawW, drawH, r);
    ctx.fillStyle = '#0B1E16';
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.beginPath();
    ctx.roundRect(dx, dy, drawW, drawH, r);
    ctx.clip();
    ctx.drawImage(img, dx, dy, drawW, drawH);

    ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    ctx.drawImage(img, dx, dy, drawW, drawH);
  }
  ctx.restore();
};

// Bake exact 9:16 framed image (preserving full contain + top/head-safe framing, zoom, pan & crop) on Publish
const exportFramedSlideDataUrl = async (slide: StoryDraftSlide): Promise<string | undefined> => {
  const src = slide.mediaUrl || slide.persistedDataUrl;
  if (slide.mediaKind !== 'image' || !src) return slide.persistedDataUrl ?? slide.mediaUrl;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const exportW = 720;
        const exportH = 1280;
        const canvas = document.createElement('canvas');
        canvas.width = exportW;
        canvas.height = exportH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(slide.persistedDataUrl ?? slide.mediaUrl);
          return;
        }
        drawFramedImageOnCanvas(
          ctx,
          img,
          exportW,
          exportH,
          slide.mediaZoom,
          slide.panNormX,
          slide.panNormY
        );
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      } catch {
        resolve(slide.persistedDataUrl ?? slide.mediaUrl);
      }
    };
    img.onerror = () => resolve(slide.persistedDataUrl ?? slide.mediaUrl);
    img.src = src;
  });
};

// Build default crop rect centered on stage for any target aspect ratio
const createCropRectForAspect = (
  aspect: StoryCropAspect,
  stageW: number,
  stageH: number
): CropRectNorm => {
  const opt = CROP_ASPECT_OPTIONS.find((a) => a.id === aspect);
  if (!opt || !opt.ratio || stageW <= 0 || stageH <= 0) {
    return { x: 0.1, y: 0.14, w: 0.8, h: 0.72 };
  }
  const stageRatio = stageW / stageH;
  // Normalize target rect inside 86% of stage so corner handles are always comfortable to grab
  const maxW = 0.86;
  const maxH = 0.78;
  let w = maxW;
  let h = (w * stageRatio) / opt.ratio;
  if (h > maxH) {
    h = maxH;
    w = (h * opt.ratio) / stageRatio;
  }
  return {
    x: (1 - w) / 2,
    y: (1 - h) / 2,
    w: clamp(w, 0.2, 0.96),
    h: clamp(h, 0.2, 0.92),
  };
};

type CropDragMode = 'move' | 'tl' | 'tr' | 'bl' | 'br';

export const StoryCreationFlowModal: React.FC<StoryCreationFlowModalProps> = ({
  user,
  userAvatarUrl,
  onClose,
  onPublishStories,
}) => {
  const [screen, setScreen] = useState<FlowScreen>('entry');
  const [albumFilter, setAlbumFilter] = useState<GalleryAlbumFilter>('all');
  const [albumDropdownOpen, setAlbumDropdownOpen] = useState(false);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedGalleryIds, setSelectedGalleryIds] = useState<string[]>([]);

  // Slides being edited in the Story Editor
  const [slides, setSlides] = useState<StoryDraftSlide[]>([]);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [pendingMusicForEntry, setPendingMusicForEntry] = useState<StoryMusicTrack | undefined>(
    undefined
  );
  const [publishing, setPublishing] = useState(false);

  // Privacy & Sharing Interaction Settings
  const [privacy, setPrivacy] = useState<StoryPrivacyLevel>('public');
  const [customAudienceNames, setCustomAudienceNames] = useState<string[]>([
    'น้องข้าวหอม',
    'พี่มาร์ค',
  ]);
  const [allowInteraction, setAllowInteraction] = useState(true);

  // Active Tool Panel
  const [activeTool, setActiveTool] = useState<EditorToolPanel>(null);
  const editorVideoRef = useRef<HTMLVideoElement | null>(null);

  // Interactive Crop Tool State
  const [cropAspect, setCropAspect] = useState<StoryCropAspect>('free');
  const [cropRect, setCropRect] = useState<CropRectNorm>({ x: 0.1, y: 0.14, w: 0.8, h: 0.72 });
  const cropCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cropDragRef = useRef<{
    mode: CropDragMode;
    startX: number;
    startY: number;
    startRect: CropRectNorm;
  } | null>(null);

  // Global + Thai Music Search & Verified Non-Copyright Filter State
  const [musicSearch, setMusicSearch] = useState('');
  const [musicCategoryTab, setMusicCategoryTab] = useState<MusicCatalogTab>('all');
  const [onlyCopyrightFree, setOnlyCopyrightFree] = useState(false);
  const [musicLicenseFilter, setMusicLicenseFilter] = useState<GlobalMusicLicenseFilter>('all');
  const [globalTracks, setGlobalTracks] = useState<StoryMusicTrack[]>([]);
  const [globalMusicLoading, setGlobalMusicLoading] = useState(false);
  const [globalMusicError, setGlobalMusicError] = useState<string | null>(null);
  const [globalTotalCount, setGlobalTotalCount] = useState<number>(0);
  const [musicSourceNote, setMusicSourceNote] = useState<string>(
    'คลังเพลงไทย + เพลงสากลทั่วโลก + Openverse CC ไม่ติดลิขสิทธิ์'
  );
  const [audioState, setAudioState] = useState<StoryAudioState>(() => storyAudioEngine.getState());
  const [uploadedStoryTracks, setUploadedStoryTracks] = useState<StoryMusicTrack[]>([]);
  const [isUploadingStoryMp3, setIsUploadingStoryMp3] = useState(false);
  const [storyMp3Error, setStoryMp3Error] = useState<string | null>(null);
  const storyMp3InputRef = useRef<HTMLInputElement | null>(null);
  const [savedTrackIds, setSavedTrackIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('popsocial_saved_music_ids_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  });
  const [showSavedTracksOnly, setShowSavedTracksOnly] = useState(false);
  const [discoveryQuickTab, setDiscoveryQuickTab] = useState<'for-you' | 'trending'>('for-you');

  const toggleSavedTrackId = useCallback((trackId: string) => {
    setSavedTrackIds((prev) => {
      const next = prev.includes(trackId)
        ? prev.filter((id) => id !== trackId)
        : [trackId, ...prev];
      try {
        window.localStorage.setItem('popsocial_saved_music_ids_v1', JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  // Text / Mention / Link Tool Form States
  const [textDraft, setTextDraft] = useState('');
  const [editingOverlayId, setEditingOverlayId] = useState<string | null>(null);
  const [textStyleVariant, setTextStyleVariant] =
    useState<NonNullable<StoryOverlayItem['styleVariant']>>('emerald');
  const [mentionSearch, setMentionSearch] = useState('');
  const [linkUrlDraft, setLinkUrlDraft] = useState('');
  const [linkLabelDraft, setLinkLabelDraft] = useState('');

  // Status Toast inside flow
  const [flowNotice, setFlowNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  // Stage, Image Canvas, Pan/Pinch & Overlay Dragging Refs
  const stageRef = useRef<HTMLDivElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const [imageReadyUrl, setImageReadyUrl] = useState<string | null>(null);

  const draggingOverlayRef = useRef<{
    type: 'overlay' | 'link';
    id?: string;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  const mediaPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const [isPanningMedia, setIsPanningMedia] = useState(false);

  // Always-mounted native file inputs
  const galleryFileInputRef = useRef<HTMLInputElement | null>(null);
  const boomerangFileInputRef = useRef<HTMLInputElement | null>(null);

  // Track created object URLs so we revoke unpublished ones cleanly on close/unmount
  const createdBlobUrlsRef = useRef<string[]>([]);
  const publishedBlobUrlsRef = useRef<Set<string>>(new Set());

  const showFlowNotice = useCallback((msg: string) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setFlowNotice(msg);
    noticeTimerRef.current = window.setTimeout(() => {
      setFlowNotice(null);
      noticeTimerRef.current = null;
    }, 2600);
  }, []);

  // Subscribe to global real audio playback engine & stop cleanly on unmount
  useEffect(() => {
    const unsub = storyAudioEngine.subscribe(setAudioState);
    const blobs = createdBlobUrlsRef.current;
    const published = publishedBlobUrlsRef.current;
    return () => {
      unsub();
      storyAudioEngine.stop();
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      blobs.forEach((url) => {
        if (!published.has(url)) {
          URL.revokeObjectURL(url);
        }
      });
    };
  }, []);

  const activeSlide = slides[activeSlideIdx] ?? null;
  const activeSlideAudioMix = normalizeAudioMix(activeSlide?.audioMix ?? DEFAULT_AUDIO_MIX);

  const updateActiveSlide = useCallback(
    (updater: (slide: StoryDraftSlide) => StoryDraftSlide) => {
      setSlides((prev) =>
        prev.map((slide, idx) => (idx === activeSlideIdx ? updater(slide) : slide))
      );
    },
    [activeSlideIdx]
  );

  // Automatically play the active slide's chosen music track while inside the Story Editor!
  useEffect(() => {
    if (screen !== 'editor') {
      if (activeTool !== 'music') {
        storyAudioEngine.stop();
      }
      return;
    }
    // Let the Music Picker control previews freely while it's open
    if (activeTool === 'music') return;

    const track = activeSlide?.musicTrack;
    if (!track) {
      storyAudioEngine.stop();
      return;
    }
    if (storyAudioEngine.getState().trackId !== track.id) {
      const maxPlayDurationSec = resolveEffectiveMusicDurationSec(activeSlideAudioMix, {
        hasVideo: activeSlide.mediaKind === 'video',
      });
      void storyAudioEngine.playTrack(track, {
        loop: true,
        volume: activeSlideAudioMix.musicVolumePct / 100,
        startAtSec: activeSlideAudioMix.musicStartSec,
        maxPlayDurationSec,
      });
    }
  }, [
    screen,
    activeTool,
    activeSlide?.id,
    activeSlide?.mediaKind,
    activeSlide?.musicTrack?.id,
    activeSlideAudioMix.musicVolumePct,
    activeSlideAudioMix.musicStartSec,
    activeSlideAudioMix.musicDurationMode,
    activeSlideAudioMix.musicClipDurationSec,
  ]);

  // Upload full-length audio (.mp3/.m4a/.wav) from device into Story (stored in IndexedDB, no 30s cutoff)
  const handleUploadStoryMp3 = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setStoryMp3Error(null);
      setIsUploadingStoryMp3(true);
      try {
        const uploadedTrack = await createUploadedAudioTrack(file);
        setUploadedStoryTracks((prev) => [
          uploadedTrack,
          ...prev.filter((t) => t.id !== uploadedTrack.id),
        ]);
        if (screen === 'editor') {
          updateActiveSlide((s) => ({
            ...s,
            musicTrack: uploadedTrack,
            durationMode: 'auto-music',
            audioMix: {
              ...normalizeAudioMix(s.audioMix),
              musicStartSec: 0,
              musicDurationMode: 'full',
            },
          }));
          void storyAudioEngine.playTrack(uploadedTrack, {
            loop: true,
            startMuted: false,
            volume: Math.max(0.15, activeSlideAudioMix.musicVolumePct / 100),
            startAtSec: 0,
          });
        } else {
          setPendingMusicForEntry(uploadedTrack);
          storyAudioEngine.stop();
        }
        setActiveTool(null);
        showFlowNotice(
          `อัปโหลดเพลงเต็ม “${uploadedTrack.title}” (${uploadedTrack.durationLabel}) แล้ว • ลากเลือกท่อนได้อิสระ`
        );
      } catch (err) {
        setStoryMp3Error(
          err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์เสียงนี้ได้ กรุณาลองไฟล์อื่น'
        );
      } finally {
        setIsUploadingStoryMp3(false);
      }
    },
    [screen, updateActiveSlide, activeSlideAudioMix.musicVolumePct, showFlowNotice]
  );

  // 1-Tap Auto Photo-Beat Motion & Effects across multi-slide stories (while keeping manual per-slide control)
  const handleAutoBeatSyncSlides = useCallback(() => {
    if (slides.length < 2) return;
    const sharedTrack = activeSlide?.musicTrack ?? slides.find((s) => s.musicTrack)?.musicTrack;
    const effectCycle: StoryEffectId[] = [
      'warm-glow',
      'golden-hour',
      'emerald-vivid',
      'pastel-blush',
      'dream-sparkle',
    ];
    setSlides((prev) =>
      prev.map((slide, idx) => ({
        ...slide,
        musicTrack: slide.musicTrack ?? sharedTrack,
        durationMode: sharedTrack ? 'auto-music' : '15',
        effectId:
          slide.effectId === 'original' ? effectCycle[idx % effectCycle.length] : slide.effectId,
      }))
    );
    showFlowNotice(
      sharedTrack
        ? `ซิงก์จังหวะเพลงและเอฟเฟ็กต์ออโต้ให้ครบ ${slides.length} สไลด์แล้ว (ยังปรับเองทีละสไลด์ได้)`
        : `จัดเวลาและเอฟเฟ็กต์ออโต้ให้ครบ ${slides.length} สไลด์แล้ว`
    );
  }, [slides, activeSlide?.musicTrack, showFlowNotice]);

  // Live sync background music volume whenever user adjusts the Story mixer slider
  useEffect(() => {
    if (screen !== 'editor' || !activeSlide?.musicTrack) return;
    if (storyAudioEngine.getState().trackId === activeSlide.musicTrack.id) {
      storyAudioEngine.setVolume(activeSlideAudioMix.musicVolumePct / 100);
    }
  }, [screen, activeSlide?.musicTrack, activeSlideAudioMix.musicVolumePct]);

  // Apply 100% manual original video volume & Mute Original setting (zero auto-ducking)
  useEffect(() => {
    if (screen !== 'editor' || activeSlide?.mediaKind !== 'video') return;
    const vid = editorVideoRef.current;
    if (!vid) return;
    applyVideoManualAudioMix(vid, activeSlideAudioMix, false);
  }, [
    screen,
    activeSlide?.id,
    activeSlide?.mediaKind,
    activeSlideAudioMix.originalVolumePct,
    activeSlideAudioMix.muteOriginal,
  ]);

  // Live Global + Thai Music Search (Openverse CC + Thailand/Global Catalog) when Music Picker is open
  useEffect(() => {
    if (activeTool !== 'music') return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setGlobalMusicLoading(true);
      setGlobalMusicError(null);
      searchStoryMusicCatalog(
        musicSearch,
        musicCategoryTab,
        {
          onlyCopyrightFree,
          licenseFilter: musicLicenseFilter,
        },
        controller.signal
      )
        .then((res) => {
          if (controller.signal.aborted) return;
          setGlobalTracks(res.tracks);
          setGlobalTotalCount(res.totalCount);
          setMusicSourceNote(res.sourceLabel);
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          setGlobalMusicError(
            err instanceof Error
              ? 'ไม่สามารถเชื่อมต่อคลังเพลงออนไลน์ได้ชั่วคราว — แสดงเพลงไม่ติดลิขสิทธิ์ที่คัดสรรไว้แล้วด้านล่าง'
              : 'แสดงเพลงไม่ติดลิขสิทธิ์ที่คัดสรรไว้'
          );
          setGlobalTracks([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setGlobalMusicLoading(false);
          }
        });
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeTool, musicSearch, musicCategoryTab, onlyCopyrightFree, musicLicenseFilter]);

  // Escape key closes active tool first, then modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (activeTool) {
          setActiveTool(null);
          setEditingOverlayId(null);
        } else {
          storyAudioEngine.stop();
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTool, onClose]);

  // Build real in-app gallery from user's uploaded profile/cover/album photos + curated PopSocial scenes
  const galleryTiles = useMemo<GalleryTileItem[]>(() => {
    const store = loadProfileGalleryFromStorage();
    const userPhotos: GalleryTileItem[] = [
      ...store.profilePhotos,
      ...store.coverPhotos,
      ...store.customAlbums.flatMap((a) => a.photos),
    ]
      .filter((p) => p && typeof p.url === 'string' && !p.url.startsWith('blob:'))
      .slice(0, 12)
      .map((p, idx) => ({
        id: `gal-user-${p.id}-${idx}`,
        label: p.fileName || p.caption || 'รูปภาพของฉัน',
        album: 'profile-photos' as const,
        mediaKind: 'image' as const,
        mediaUrl: p.url,
      }));

    return [...userPhotos, ...RECOMMENDED_GALLERY_SCENES];
  }, []);

  const visibleGalleryTiles = useMemo(() => {
    if (albumFilter === 'all') return galleryTiles;
    return galleryTiles.filter((t) => t.album === albumFilter);
  }, [albumFilter, galleryTiles]);

  // Load HTMLImageElement whenever the active slide's image URL changes
  useEffect(() => {
    if (
      screen !== 'editor' ||
      !activeSlide ||
      activeSlide.mediaKind !== 'image' ||
      !activeSlide.mediaUrl
    ) {
      loadedImageRef.current = null;
      setImageReadyUrl(null);
      return;
    }

    let cancelled = false;
    const url = activeSlide.mediaUrl;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      loadedImageRef.current = img;
      setImageReadyUrl(url);
    };
    img.onerror = () => {
      if (!cancelled) {
        loadedImageRef.current = null;
        setImageReadyUrl(null);
      }
    };
    img.src = url;

    return () => {
      cancelled = true;
    };
  }, [screen, activeSlide?.id, activeSlide?.mediaKind, activeSlide?.mediaUrl]);

  // Draw crisp DPR interactive image preview on canvas whenever zoom/pan/size/image updates
  const redrawPreviewCanvas = useCallback(() => {
    const canvas = previewCanvasRef.current;
    const img = loadedImageRef.current;
    if (!canvas || !img || !activeSlide || activeSlide.mediaKind !== 'image') return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    drawFramedImageOnCanvas(
      ctx,
      img,
      rect.width,
      rect.height,
      activeSlide.mediaZoom,
      activeSlide.panNormX,
      activeSlide.panNormY
    );
    ctx.restore();
  }, [activeSlide]);

  useEffect(() => {
    redrawPreviewCanvas();
  }, [redrawPreviewCanvas, imageReadyUrl]);

  // Draw interactive DPR Crop Overlay Canvas when activeTool === 'crop' on an image
  const redrawCropOverlay = useCallback(() => {
    const canvas = cropCanvasRef.current;
    if (!canvas || activeTool !== 'crop' || activeSlide?.mediaKind !== 'image') return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sw = rect.width;
    const sh = rect.height;
    const cx = cropRect.x * sw;
    const cy = cropRect.y * sh;
    const cw = cropRect.w * sw;
    const ch = cropRect.h * sh;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, sw, sh);

    // Darkened mask outside crop area
    ctx.fillStyle = 'rgba(6, 18, 13, 0.62)';
    ctx.fillRect(0, 0, sw, sh);
    ctx.clearRect(cx, cy, cw, ch);

    // Rule-of-thirds gridlines inside crop frame
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx + cw / 3, cy);
    ctx.lineTo(cx + cw / 3, cy + ch);
    ctx.moveTo(cx + (cw * 2) / 3, cy);
    ctx.lineTo(cx + (cw * 2) / 3, cy + ch);
    ctx.moveTo(cx, cy + ch / 3);
    ctx.lineTo(cx + cw, cy + ch / 3);
    ctx.moveTo(cx, cy + (ch * 2) / 3);
    ctx.lineTo(cx + cw, cy + (ch * 2) / 3);
    ctx.stroke();

    // Champagne-gold crop border
    ctx.strokeStyle = '#F6DE92';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx, cy, cw, ch);

    // Prominent touch-friendly corner brackets
    const arm = 18;
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    const corners: Array<[number, number, number, number]> = [
      [cx, cy, 1, 1],
      [cx + cw, cy, -1, 1],
      [cx, cy + ch, 1, -1],
      [cx + cw, cy + ch, -1, -1],
    ];
    corners.forEach(([x, y, sx, sy]) => {
      ctx.beginPath();
      ctx.moveTo(x + sx * arm, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + sy * arm);
      ctx.stroke();
    });

    ctx.restore();
  }, [activeTool, activeSlide?.mediaKind, cropRect]);

  useEffect(() => {
    redrawCropOverlay();
  }, [redrawCropOverlay]);

  useEffect(() => {
    if (screen !== 'editor') return;
    const onResize = () => {
      redrawPreviewCanvas();
      redrawCropOverlay();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [screen, redrawPreviewCanvas, redrawCropOverlay]);

  // Enforce trimmed start/end playback loop on live editor video preview
  const handleEditorVideoTimeUpdate = () => {
    const vid = editorVideoRef.current;
    if (!vid || !activeSlide) return;
    const start = activeSlide.trimStartSec ?? 0;
    const end = activeSlide.trimEndSec ?? activeSlide.videoDurationSec ?? vid.duration;
    if (Number.isFinite(end) && end > start + 0.5 && vid.currentTime >= end) {
      vid.currentTime = start;
      vid.play().catch(() => {});
    }
  };

  // Interactive Crop Box Pointer Handlers (4 corners + inside move!)
  const handleCropPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    const canvas = cropCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(rect.width, 1);
    const py = (e.clientY - rect.top) / Math.max(rect.height, 1);

    const hitPad = 0.085;
    const dist = (ax: number, ay: number) => Math.hypot(px - ax, py - ay);
    let mode: CropDragMode | null = null;

    if (dist(cropRect.x, cropRect.y) < hitPad) mode = 'tl';
    else if (dist(cropRect.x + cropRect.w, cropRect.y) < hitPad) mode = 'tr';
    else if (dist(cropRect.x, cropRect.y + cropRect.h) < hitPad) mode = 'bl';
    else if (dist(cropRect.x + cropRect.w, cropRect.y + cropRect.h) < hitPad) mode = 'br';
    else if (
      px >= cropRect.x &&
      px <= cropRect.x + cropRect.w &&
      py >= cropRect.y &&
      py <= cropRect.y + cropRect.h
    ) {
      mode = 'move';
    }

    if (!mode) return;
    canvas.setPointerCapture(e.pointerId);
    cropDragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startRect: { ...cropRect },
    };
  };

  const handleCropPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = cropDragRef.current;
    const canvas = cropCanvasRef.current;
    if (!drag || !canvas) return;

    const rect = canvas.getBoundingClientRect();
    const sw = Math.max(rect.width, 1);
    const sh = Math.max(rect.height, 1);
    const dx = (e.clientX - drag.startX) / sw;
    const dy = (e.clientY - drag.startY) / sh;
    const sr = drag.startRect;
    const minSize = 0.18;

    if (drag.mode === 'move') {
      setCropRect({
        x: clamp(sr.x + dx, 0, 1 - sr.w),
        y: clamp(sr.y + dy, 0, 1 - sr.h),
        w: sr.w,
        h: sr.h,
      });
      return;
    }

    const aspectOpt = CROP_ASPECT_OPTIONS.find((a) => a.id === cropAspect);
    const lockedRatio = aspectOpt?.ratio ?? null;
    const stageRatio = sw / sh;

    let nx = sr.x;
    let ny = sr.y;
    let nw = sr.w;
    let nh = sr.h;

    if (drag.mode === 'br') {
      nw = clamp(sr.w + dx, minSize, 1 - sr.x);
      nh = lockedRatio ? (nw * stageRatio) / lockedRatio : clamp(sr.h + dy, minSize, 1 - sr.y);
      if (sr.y + nh > 1) {
        nh = 1 - sr.y;
        if (lockedRatio) nw = (nh * lockedRatio) / stageRatio;
      }
    } else if (drag.mode === 'bl') {
      const right = sr.x + sr.w;
      nw = clamp(sr.w - dx, minSize, right);
      nx = right - nw;
      nh = lockedRatio ? (nw * stageRatio) / lockedRatio : clamp(sr.h + dy, minSize, 1 - sr.y);
      if (sr.y + nh > 1) {
        nh = 1 - sr.y;
        if (lockedRatio) {
          nw = (nh * lockedRatio) / stageRatio;
          nx = right - nw;
        }
      }
    } else if (drag.mode === 'tr') {
      const bottom = sr.y + sr.h;
      nw = clamp(sr.w + dx, minSize, 1 - sr.x);
      nh = lockedRatio ? (nw * stageRatio) / lockedRatio : clamp(sr.h - dy, minSize, bottom);
      ny = bottom - nh;
      if (ny < 0) {
        ny = 0;
        nh = bottom;
        if (lockedRatio) nw = (nh * lockedRatio) / stageRatio;
      }
    } else if (drag.mode === 'tl') {
      const right = sr.x + sr.w;
      const bottom = sr.y + sr.h;
      nw = clamp(sr.w - dx, minSize, right);
      nx = right - nw;
      nh = lockedRatio ? (nw * stageRatio) / lockedRatio : clamp(sr.h - dy, minSize, bottom);
      ny = bottom - nh;
      if (ny < 0) {
        ny = 0;
        nh = bottom;
        if (lockedRatio) {
          nw = (nh * lockedRatio) / stageRatio;
          nx = right - nw;
        }
      }
    }

    setCropRect({
      x: clamp(nx, 0, 1 - minSize),
      y: clamp(ny, 0, 1 - minSize),
      w: clamp(nw, minSize, 1),
      h: clamp(nh, minSize, 1),
    });
  };

  const handleCropPointerUp = () => {
    cropDragRef.current = null;
  };

  // Apply real pixel-level Crop onto the active image slide (keeping originalMediaUrl for Undo/Restore!)
  const handleApplyImageCrop = () => {
    const img = loadedImageRef.current;
    const stage = stageRef.current;
    if (!img || !stage || !activeSlide || activeSlide.mediaKind !== 'image') return;

    const stageRect = stage.getBoundingClientRect();
    const sw = Math.max(stageRect.width, 1);
    const sh = Math.max(stageRect.height, 1);

    // Render current live stage view onto high-res offscreen canvas, then slice exact cropRect
    const scaleFactor = Math.min(3, Math.max(2, 1080 / sw));
    const fullW = Math.round(sw * scaleFactor);
    const fullH = Math.round(sh * scaleFactor);

    const stageCanvas = document.createElement('canvas');
    stageCanvas.width = fullW;
    stageCanvas.height = fullH;
    const sctx = stageCanvas.getContext('2d');
    if (!sctx) return;

    drawFramedImageOnCanvas(
      sctx,
      img,
      fullW,
      fullH,
      activeSlide.mediaZoom,
      activeSlide.panNormX,
      activeSlide.panNormY
    );

    const sx = Math.round(cropRect.x * fullW);
    const sy = Math.round(cropRect.y * fullH);
    const cw = Math.max(64, Math.round(cropRect.w * fullW));
    const ch = Math.max(64, Math.round(cropRect.h * fullH));

    const outCanvas = document.createElement('canvas');
    outCanvas.width = cw;
    outCanvas.height = ch;
    const octx = outCanvas.getContext('2d');
    if (!octx) return;

    octx.drawImage(stageCanvas, sx, sy, cw, ch, 0, 0, cw, ch);
    const croppedDataUrl = outCanvas.toDataURL('image/jpeg', 0.9);

    updateActiveSlide((s) => ({
      ...s,
      originalMediaUrl: s.originalMediaUrl ?? s.mediaUrl,
      mediaUrl: croppedDataUrl,
      persistedDataUrl: croppedDataUrl,
      isCropped: true,
      // Keep full cropped area 100% visible inside stage (contain mode = zero edge cutting!)
      mediaZoom: 1,
      panNormX: 0,
      panNormY: 0,
    }));
    setActiveTool(null);
    showFlowNotice('ครอบตัดภาพเรียบร้อยแล้ว (สามารถย่อ-ขยายหรือลากจัดวางต่อได้)');
  };

  // Instant, zero-delay real file selection handler
  const handleLocalFilesPicked = (
    e: React.ChangeEvent<HTMLInputElement>,
    asBoomerang = false
  ) => {
    const pickedFiles = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (pickedFiles.length === 0) return;

    const now = Date.now();
    const nextSlides: StoryDraftSlide[] = pickedFiles.slice(0, 8).map((file, idx) => {
      const isVideo = isSupportedVideoFile(file);
      const instantObjectUrl = URL.createObjectURL(file);
      createdBlobUrlsRef.current.push(instantObjectUrl);

      const slideId = `draft-slide-${now}-${idx}`;

      // Prepare persistent Data URL for both images AND mobile-sized videos (<= 2.2 MB)
      // so Stories & Story Archive survive page reloads on mobile browsers cleanly
      prepareMediaFile(file, idx)
        .then((prepared) => {
          const persisted = !prepared.item.url.startsWith('blob:')
            ? prepared.item.url
            : undefined;
          const extractedPoster = prepared.item.posterUrl;
          if (persisted || extractedPoster) {
            setSlides((prev) =>
              prev.map((s) =>
                s.id === slideId
                  ? {
                      ...s,
                      persistedDataUrl: persisted ?? s.persistedDataUrl,
                      posterUrl: extractedPoster ?? s.posterUrl,
                    }
                  : s
              )
            );
          }
        })
        .catch(() => {
          // Instant objectUrl continues rendering seamlessly in-session
        });

      return {
        id: slideId,
        mediaKind: isVideo ? 'video' : 'image',
        mediaUrl: instantObjectUrl,
        originalMediaUrl: instantObjectUrl,
        fileName: file.name,
        gradientId: 'emerald-gold',
        effectId: 'original',
        isBoomerang: asBoomerang,
        musicTrack: pendingMusicForEntry,
        overlays: [],
        mediaZoom: 1,
        panNormX: 0,
        panNormY: 0,
        videoCropAspect: '9:16',
        trimStartSec: 0,
        durationMode: pendingMusicForEntry ? 'auto-music' : '45',
        audioMix: { ...DEFAULT_AUDIO_MIX },
      };
    });

    setSlides(nextSlides);
    setActiveSlideIdx(0);
    setActiveTool(null);
    setScreen('editor');
    showFlowNotice(
      nextSlides.length > 1
        ? `โหลดสื่อ ${nextSlides.length} รายการพร้อมแก้ไขแล้ว (ย่อ/ขยาย/ครอบตัดได้ทันที)`
        : asBoomerang
          ? 'เปิดโหมดบูมเมอแรงพร้อมพรีวิวแล้ว'
          : 'โหลดสื่อเรียบร้อย ย่อ-ขยาย ลากวาง หรือกด “ครอบตัด” ได้เลย'
    );
  };

  // Start Text Story mode directly from "ข้อความ (Aa)" quick button
  const handleStartTextStoryMode = () => {
    const newSlide: StoryDraftSlide = {
      id: `draft-text-${Date.now()}`,
      mediaKind: 'text',
      gradientId: 'emerald-gold',
      effectId: 'original',
      isBoomerang: false,
      musicTrack: pendingMusicForEntry,
      overlays: [],
      mediaZoom: 1,
      panNormX: 0,
      panNormY: 0,
      videoCropAspect: '9:16',
      trimStartSec: 0,
      durationMode: pendingMusicForEntry ? 'auto-music' : '45',
      audioMix: { ...DEFAULT_AUDIO_MIX },
    };
    setSlides([newSlide]);
    setActiveSlideIdx(0);
    setScreen('editor');
    setEditingOverlayId(null);
    setTextDraft('');
    setActiveTool('text');
  };

  // Click gallery tile
  const handleTapGalleryTile = (tile: GalleryTileItem) => {
    if (multiSelectMode) {
      setSelectedGalleryIds((prev) =>
        prev.includes(tile.id)
          ? prev.filter((id) => id !== tile.id)
          : [...prev, tile.id].slice(0, 8)
      );
      return;
    }

    const slide: StoryDraftSlide = {
      id: `draft-gal-${Date.now()}`,
      mediaKind: tile.mediaKind,
      mediaUrl: tile.mediaUrl,
      originalMediaUrl: tile.mediaUrl,
      persistedDataUrl: tile.mediaUrl,
      sceneId: tile.sceneId,
      fileName: tile.label,
      gradientId: 'emerald-gold',
      effectId: 'original',
      isBoomerang: false,
      musicTrack: pendingMusicForEntry,
      overlays: [],
      mediaZoom: 1,
      panNormX: 0,
      panNormY: 0,
      videoCropAspect: '9:16',
      trimStartSec: 0,
      durationMode: pendingMusicForEntry ? 'auto-music' : '45',
      audioMix: { ...DEFAULT_AUDIO_MIX },
    };
    setSlides([slide]);
    setActiveSlideIdx(0);
    setActiveTool(null);
    setScreen('editor');
  };

  const handleProceedMultiSelectedGallery = () => {
    const chosen = selectedGalleryIds
      .map((id) => galleryTiles.find((t) => t.id === id))
      .filter((t): t is GalleryTileItem => Boolean(t));
    if (chosen.length === 0) return;

    const now = Date.now();
    const mapped: StoryDraftSlide[] = chosen.map((tile, idx) => ({
      id: `draft-multi-${now}-${idx}`,
      mediaKind: tile.mediaKind,
      mediaUrl: tile.mediaUrl,
      originalMediaUrl: tile.mediaUrl,
      persistedDataUrl: tile.mediaUrl,
      sceneId: tile.sceneId,
      fileName: tile.label,
      gradientId: 'emerald-gold',
      effectId: 'original',
      isBoomerang: false,
      musicTrack: pendingMusicForEntry,
      overlays: [],
      mediaZoom: 1,
      panNormX: 0,
      panNormY: 0,
      videoCropAspect: '9:16',
      trimStartSec: 0,
      durationMode: pendingMusicForEntry ? 'auto-music' : '45',
      audioMix: { ...DEFAULT_AUDIO_MIX },
    }));
    setSlides(mapped);
    setActiveSlideIdx(0);
    setActiveTool(null);
    setScreen('editor');
  };

  // Overlay actions
  const handleSaveTextOverlay = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = textDraft.trim();
    if (!cleaned || !activeSlide) return;

    if (editingOverlayId) {
      updateActiveSlide((s) => ({
        ...s,
        overlays: s.overlays.map((ov) =>
          ov.id === editingOverlayId
            ? { ...ov, content: cleaned, styleVariant: textStyleVariant }
            : ov
        ),
      }));
      setEditingOverlayId(null);
      setTextDraft('');
      setActiveTool(null);
      showFlowNotice('อัปเดตข้อความบนสตอรี่เรียบร้อยแล้ว');
      return;
    }

    const slot =
      DEFAULT_OVERLAY_COORDS[activeSlide.overlays.length % DEFAULT_OVERLAY_COORDS.length];
    const item: StoryOverlayItem = {
      id: `ov-txt-${Date.now()}`,
      kind: 'text',
      content: cleaned,
      zone: slot.zone,
      xPct: slot.xPct,
      yPct: slot.yPct,
      styleVariant: textStyleVariant,
    };
    updateActiveSlide((s) => ({ ...s, overlays: [...s.overlays, item] }));
    setTextDraft('');
    setActiveTool(null);
    showFlowNotice('เพิ่มข้อความแล้ว ลากจัดตำแหน่งได้อย่างอิสระ');
  };

  const handleAddSticker = (stickerText: string) => {
    if (!activeSlide) return;
    const slot =
      DEFAULT_OVERLAY_COORDS[activeSlide.overlays.length % DEFAULT_OVERLAY_COORDS.length];
    const item: StoryOverlayItem = {
      id: `ov-stk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      kind: 'sticker',
      content: stickerText,
      zone: slot.zone,
      xPct: slot.xPct,
      yPct: slot.yPct,
    };
    updateActiveSlide((s) => ({ ...s, overlays: [...s.overlays, item] }));
    showFlowNotice(`วางสติกเกอร์ ${stickerText} แล้ว ลากย้ายตำแหน่งได้เลย`);
  };

  const handleAddMention = (mentionLabel: string) => {
    if (!activeSlide) return;
    const formatted = mentionLabel.startsWith('@') ? mentionLabel : `@${mentionLabel}`;
    const slot =
      DEFAULT_OVERLAY_COORDS[activeSlide.overlays.length % DEFAULT_OVERLAY_COORDS.length];
    const item: StoryOverlayItem = {
      id: `ov-mtn-${Date.now()}`,
      kind: 'mention',
      content: formatted,
      zone: slot.zone,
      xPct: slot.xPct,
      yPct: slot.yPct,
    };
    updateActiveSlide((s) => ({ ...s, overlays: [...s.overlays, item] }));
    setMentionSearch('');
    setActiveTool(null);
    showFlowNotice(`แท็กกล่าวถึง ${formatted} บนสตอรี่แล้ว`);
  };

  const handleSaveLinkAttachment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSlide) return;
    const rawUrl = linkUrlDraft.trim();
    if (!rawUrl) return;
    const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    const cleanLabel =
      linkLabelDraft.trim() || normalizedUrl.replace(/^https?:\/\//i, '').split('/')[0];

    updateActiveSlide((s) => ({
      ...s,
      linkAttachment: {
        url: normalizedUrl,
        label: cleanLabel,
        zone: s.linkAttachment?.zone ?? 'bottom-center',
        xPct: s.linkAttachment?.xPct ?? 50,
        yPct: s.linkAttachment?.yPct ?? 70,
      },
    }));
    setActiveTool(null);
    showFlowNotice('แนบลิงก์ลงบนสตอรี่แล้ว ลากจัดตำแหน่งได้เลย');
  };

  const handleRemoveOverlay = (overlayId: string) => {
    updateActiveSlide((s) => ({
      ...s,
      overlays: s.overlays.filter((ov) => ov.id !== overlayId),
    }));
  };

  // Interactive background media pan & 2-finger pinch-zoom (supports 40%..260%!)
  const handleMediaPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      !activeSlide ||
      activeTool === 'crop' ||
      (activeSlide.mediaKind !== 'image' && activeSlide.mediaKind !== 'video')
    ) {
      return;
    }
    if (draggingOverlayRef.current) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    mediaPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (mediaPointersRef.current.size === 2) {
      const pts = Array.from(mediaPointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRef.current = { dist: Math.max(dist, 10), zoom: activeSlide.mediaZoom };
    } else {
      setIsPanningMedia(true);
    }
  };

  const handleMediaPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeSlide || !mediaPointersRef.current.has(e.pointerId)) return;

    const prevPt = mediaPointersRef.current.get(e.pointerId)!;
    const dx = e.clientX - prevPt.x;
    const dy = e.clientY - prevPt.y;
    mediaPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // 2-finger pinch zoom (supports shrinking down to 40% AND zooming up to 260%!)
    if (mediaPointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(mediaPointersRef.current.values());
      const nextDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const nextZoom = clamp(
        pinchStartRef.current.zoom * (nextDist / pinchStartRef.current.dist),
        0.4,
        2.6
      );
      updateActiveSlide((s) => ({ ...s, mediaZoom: Number(nextZoom.toFixed(2)) }));
      return;
    }

    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const sw = Math.max(rect.width, 1);
    const sh = Math.max(rect.height, 1);

    if (activeSlide.mediaKind === 'image') {
      const img = loadedImageRef.current;
      if (!img) return;
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      if (!iw || !ih) return;

      const { minDx, maxDx, minDy, maxDy, anchorDx, anchorDy } = computeImagePlacement(
        iw,
        ih,
        sw,
        sh,
        activeSlide.mediaZoom,
        activeSlide.panNormX,
        activeSlide.panNormY
      );
      const minNormX = (minDx - anchorDx) / sw;
      const maxNormX = (maxDx - anchorDx) / sw;
      const minNormY = (minDy - anchorDy) / sh;
      const maxNormY = (maxDy - anchorDy) / sh;

      updateActiveSlide((s) => ({
        ...s,
        panNormX: maxNormX - minNormX > 0.002 ? clamp(s.panNormX + dx / sw, minNormX, maxNormX) : 0,
        panNormY: maxNormY - minNormY > 0.002 ? clamp(s.panNormY + dy / sh, minNormY, maxNormY) : 0,
      }));
    } else if (activeSlide.mediaKind === 'video') {
      updateActiveSlide((s) => ({
        ...s,
        panNormX: clamp(s.panNormX + dx / sw, -0.35, 0.35),
        panNormY: clamp(s.panNormY + dy / sh, -0.35, 0.35),
      }));
    }
  };

  const handleMediaPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    mediaPointersRef.current.delete(e.pointerId);
    if (mediaPointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (mediaPointersRef.current.size === 0) {
      setIsPanningMedia(false);
    }
  };

  // Free 2D overlay & link dragging across the 9:16 stage
  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingOverlayRef.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;

    if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 6) {
      drag.moved = true;
    }

    const rect = stage.getBoundingClientRect();
    const rxPct = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 100;
    const ryPct = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 100;
    const nextXPct = snapPercentToStep(rxPct, 10, 90);
    const nextYPct = snapPercentToStep(ryPct, 15, 85);

    if (drag.type === 'overlay' && drag.id) {
      updateActiveSlide((s) => ({
        ...s,
        overlays: s.overlays.map((ov) =>
          ov.id === drag.id ? { ...ov, xPct: nextXPct, yPct: nextYPct } : ov
        ),
      }));
    } else if (drag.type === 'link') {
      updateActiveSlide((s) =>
        s.linkAttachment
          ? { ...s, linkAttachment: { ...s.linkAttachment, xPct: nextXPct, yPct: nextYPct } }
          : s
      );
    }
  };

  const handleStagePointerUp = () => {
    const drag = draggingOverlayRef.current;
    draggingOverlayRef.current = null;

    if (drag && !drag.moved && drag.type === 'overlay' && drag.id && activeSlide) {
      const tapped = activeSlide.overlays.find((ov) => ov.id === drag.id);
      if (tapped && tapped.kind === 'text') {
        setEditingOverlayId(tapped.id);
        setTextDraft(tapped.content);
        setTextStyleVariant(tapped.styleVariant ?? 'emerald');
        setActiveTool('text');
      }
    }
  };

  // Fit entire photo or video cleanly inside frame (100% full subject, zero top/head cropping!)
  const handleFitMediaInsideFrame = () => {
    if (!activeSlide) return;
    updateActiveSlide((s) => ({
      ...s,
      mediaZoom: 1,
      panNormX: 0,
      panNormY: 0,
    }));
    showFlowNotice('ปรับสื่อให้พอดีกรอบแบบเห็นครบทุกส่วน (ไม่ตัดขอบบน/ส่วนหัว) แล้ว');
  };

  // Open Interactive Crop / Video Trim Tool
  const handleOpenCropTool = () => {
    if (!activeSlide || !stageRef.current) return;
    if (activeTool === 'crop') {
      setActiveTool(null);
      return;
    }
    const rect = stageRef.current.getBoundingClientRect();
    const initialAspect = activeSlide.mediaKind === 'video' ? activeSlide.videoCropAspect : 'free';
    setCropAspect(initialAspect);
    setCropRect(createCropRectForAspect(initialAspect, rect.width, rect.height));
    setActiveTool('crop');
  };

  // Publish all edited slides (with baked image zoom/pan/crop + video crop/trim + verified music)
  const handlePublishAll = async () => {
    if (slides.length === 0 || publishing) return;
    setPublishing(true);
    storyAudioEngine.stop();

    try {
      const now = Date.now();
      const published: FeedStoryItem[] = await Promise.all(
        slides.map(async (slide, idx) => {
          const finalUrl =
            slide.mediaKind === 'image'
              ? await exportFramedSlideDataUrl(slide)
              : (slide.persistedDataUrl ?? slide.mediaUrl);

          if (finalUrl && finalUrl.startsWith('blob:')) {
            publishedBlobUrlsRef.current.add(finalUrl);
          }

          const firstTextOverlay = slide.overlays.find((ov) => ov.kind === 'text')?.content;
          const trimmedSpan =
            slide.mediaKind === 'video' &&
            typeof slide.trimEndSec === 'number' &&
            slide.trimEndSec > slide.trimStartSec
              ? Math.max(2, Math.round(slide.trimEndSec - slide.trimStartSec))
              : undefined;

          return {
            id: `story-user-${now}-${idx}`,
            authorName: user.displayName,
            authorAvatar: 'ramida',
            authorAvatarUrl: userAvatarUrl,
            createdAt: now - idx,
            caption: firstTextOverlay,
            mediaKind: slide.mediaKind,
            mediaUrl:
              slide.mediaKind === 'image' || slide.mediaKind === 'video' ? finalUrl : undefined,
            posterUrl: slide.mediaKind === 'video' ? slide.posterUrl : undefined,
            sceneId: slide.mediaKind === 'scene' ? slide.sceneId : undefined,
            gradientId: slide.mediaKind === 'text' ? slide.gradientId : undefined,
            isOwn: true,
            durationMode: slide.durationMode,
            durationSec:
              slide.durationMode === 'auto-music' && !slide.musicTrack && trimmedSpan
                ? Math.max(15, trimmedSpan)
                : resolveStoryDurationSec({
                    durationMode: slide.durationMode,
                    musicTrack: slide.musicTrack,
                    mediaKind: slide.mediaKind,
                    trimStartSec: slide.trimStartSec,
                    trimEndSec: slide.trimEndSec,
                  }),
            musicTrack: slide.musicTrack,
            audioMix: normalizeAudioMix(slide.audioMix),
            effectId: slide.effectId,
            isBoomerang: slide.isBoomerang,
            overlays: slide.overlays,
            linkAttachment: slide.linkAttachment,
            privacy,
            customAudienceNames: privacy === 'custom' ? customAudienceNames : undefined,
            allowInteraction,
            mediaZoom: slide.mediaKind === 'video' ? slide.mediaZoom : undefined,
            panNormX: slide.mediaKind === 'video' ? slide.panNormX : undefined,
            panNormY: slide.mediaKind === 'video' ? slide.panNormY : undefined,
            videoCropAspect: slide.mediaKind === 'video' ? slide.videoCropAspect : undefined,
            trimStartSec: slide.mediaKind === 'video' ? slide.trimStartSec : undefined,
            trimEndSec: slide.mediaKind === 'video' ? slide.trimEndSec : undefined,
          };
        })
      );

      onPublishStories(published);
    } finally {
      setPublishing(false);
    }
  };

  // Combine live Global + Thai search results + verified curated CC fallback tracks (strictly respecting active tab & copyright filter!)
  const displayedMusicTracks = useMemo(() => {
    const q = musicSearch.trim().toLowerCase();
    const requireCC = musicCategoryTab === 'royalty-free' || onlyCopyrightFree;

    const curatedMatches = STORY_MUSIC_CATALOG.filter((t) => {
      const isCC = t.licenseType === 'royalty-free' || t.licenseType === 'creator-free';
      if (requireCC && !isCC) return false;
      if (requireCC) {
        const ccOk =
          musicLicenseFilter === 'all' ||
          (musicLicenseFilter === 'cc0' && t.licenseType === 'royalty-free') ||
          (musicLicenseFilter === 'cc-by' && t.licenseType === 'creator-free');
        if (!ccOk) return false;
      }
      if (musicCategoryTab === 'thai' && t.region !== 'thai') return false;
      if (musicCategoryTab === 'international' && t.region === 'thai') return false;
      if (musicCategoryTab === 'mood') {
        const hay = `${t.title} ${t.artist} ${t.mood}`.toLowerCase();
        const isMoodMatch =
          /ชิล|ผ่อนคลาย|บรรยากาศ|ละมุน|อบอุ่น|โรแมนติก|คาเฟ่|เปียโน|chill|ambient|calm|soft|warm|piano|cafe|lofi|acoustic|romantic/i.test(
            hay
          );
        if (!isMoodMatch) return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.mood.toLowerCase().includes(q) ||
        (t.licenseCode ?? '').toLowerCase().includes(q)
      );
    });

    const filteredLive = globalTracks.filter((t) => {
      const isCC = t.licenseType === 'royalty-free' || t.licenseType === 'creator-free';
      if (requireCC && !isCC) return false;
      return true;
    });

    const seenIds = new Set<string>();
    const seenUrls = new Set<string>();
    const merged: StoryMusicTrack[] = [];
    const pushUnique = (list: StoryMusicTrack[]) => {
      for (const track of list) {
        if (seenIds.has(track.id)) continue;
        if (track.audioUrl && seenUrls.has(track.audioUrl)) continue;
        seenIds.add(track.id);
        if (track.audioUrl) seenUrls.add(track.audioUrl);
        merged.push(track);
      }
    };

    const matchingUploads = uploadedStoryTracks.filter(
      (t) => !q || t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q)
    );
    pushUnique(matchingUploads);
    pushUnique(filteredLive);
    pushUnique(curatedMatches);

    const ordered =
      discoveryQuickTab === 'trending' && !q
        ? [...merged].sort((a, b) => {
            if (a.isUserUploaded && !b.isUserUploaded) return -1;
            if (!a.isUserUploaded && b.isUserUploaded) return 1;
            const aScore = (a.region === 'thai' ? 2 : 1) + (a.artworkUrl ? 1 : 0);
            const bScore = (b.region === 'thai' ? 2 : 1) + (b.artworkUrl ? 1 : 0);
            return bScore - aScore || b.title.localeCompare(a.title);
          })
        : merged;

    if (showSavedTracksOnly) {
      return ordered.filter((t) => savedTrackIds.includes(t.id));
    }
    return ordered;
  }, [
    uploadedStoryTracks,
    globalTracks,
    musicSearch,
    musicCategoryTab,
    onlyCopyrightFree,
    musicLicenseFilter,
    discoveryQuickTab,
    showSavedTracksOnly,
    savedTrackIds,
  ]);

  const filteredMentionUsers = useMemo(() => {
    const q = mentionSearch.trim().toLowerCase().replace(/^@/, '');
    if (!q) return STORY_COMMUNITY_USERS;
    return STORY_COMMUNITY_USERS.filter(
      (u) => u.name.toLowerCase().includes(q) || u.handle.toLowerCase().includes(q)
    );
  }, [mentionSearch]);

  const privacyIcon =
    privacy === 'friends' ? (
      <Users className="w-4 h-4 shrink-0" />
    ) : privacy === 'custom' ? (
      <SlidersHorizontal className="w-4 h-4 shrink-0" />
    ) : (
      <Globe className="w-4 h-4 shrink-0" />
    );

  const albumLabel =
    albumFilter === 'profile-photos'
      ? 'รูปภาพจากโปรไฟล์ & อัลบั้ม'
      : albumFilter === 'recommended-scenes'
        ? 'ฉากแนะนำ PopSocial'
        : 'แกลเลอรีทั้งหมด';

  const activeEffectTint = getStoryEffectOverlayTintClass(activeSlide?.effectId);
  const isMediaAdjustable =
    activeSlide?.mediaKind === 'image' || activeSlide?.mediaKind === 'video';
  const hasAdjustedMedia =
    Boolean(activeSlide) &&
    (Math.abs((activeSlide?.mediaZoom ?? 1) - 1) > 0.01 ||
      Math.abs(activeSlide?.panNormX ?? 0) > 0.005 ||
      Math.abs(activeSlide?.panNormY ?? 0) > 0.005 ||
      activeSlide?.videoCropAspect !== '9:16');

  const isEditorTrackPlaying =
    Boolean(activeSlide?.musicTrack) &&
    audioState.trackId === activeSlide?.musicTrack?.id &&
    audioState.isPlaying;
  const isEditorTrackLoading =
    Boolean(activeSlide?.musicTrack) &&
    audioState.trackId === activeSlide?.musicTrack?.id &&
    audioState.isLoading;

  return (
    <div
      className="fixed inset-0 z-[75] bg-[#091B14]/88 backdrop-blur-md flex items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={screen === 'entry' ? 'สร้างสตอรี่ PopSocial' : 'แก้ไขและพรีวิวสตอรี่'}
    >
      {/* Always-mounted Native File Inputs */}
      <input
        ref={galleryFileInputRef}
        type="file"
        multiple={multiSelectMode}
        accept="image/*,video/*"
        onChange={(e) => handleLocalFilesPicked(e, false)}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />
      <input
        ref={boomerangFileInputRef}
        type="file"
        accept="video/*,image/*"
        onChange={(e) => handleLocalFilesPicked(e, true)}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />
      <input
        ref={storyMp3InputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac"
        onChange={(e) => void handleUploadStoryMp3(e)}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* ===================================================================== */}
      {/* SCREEN 1: CREATE STORY ENTRY SCREEN                                   */}
      {/* ===================================================================== */}
      {screen === 'entry' && (
        <div className="relative w-full h-[100dvh] sm:h-[90dvh] sm:max-h-[840px] sm:max-w-[460px] sm:rounded-[28px] bg-[#FDF2F4] text-[#1B4332] sm:border-2 sm:border-[#D4AF37]/80 shadow-2xl flex flex-col overflow-hidden">
          <header className="shrink-0 pt-safe bg-[#FFF7F8] border-b border-[#EED5DC] px-4 h-15 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                storyAudioEngine.stop();
                onClose();
              }}
              aria-label="ปิดหน้าสร้างสตอรี่กลับหน้าฟีด"
              className="w-10 h-10 rounded-full hover:bg-[#FDF2F4] flex items-center justify-center text-[#1B4332] cursor-pointer"
            >
              <X className="w-6 h-6" />
            </button>

            <h2 className="text-base sm:text-lg font-extrabold text-[#1B4332] tracking-tight">
              สร้างสตอรี่
            </h2>

            <button
              type="button"
              onClick={() => setActiveTool('privacy')}
              aria-label="ตั้งค่าความเป็นส่วนตัวของสตอรี่"
              title="ตั้งค่าความเป็นส่วนตัวของสตอรี่"
              className="w-10 h-10 rounded-full hover:bg-[#FDF2F4] flex items-center justify-center text-[#1B4332] cursor-pointer"
            >
              <Settings className="w-5 h-5 text-[#1B4332]" />
            </button>
          </header>

          {pendingMusicForEntry && (
            <div className="shrink-0 px-4 py-2 bg-[#1B4332] text-[#F6DE92] text-xs font-bold flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 truncate">
                <Music className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  เพลงที่เลือกไว้: {pendingMusicForEntry.title} • {pendingMusicForEntry.artist}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setPendingMusicForEntry(undefined)}
                aria-label="เอาเพลงที่เลือกไว้ออก"
                className="p-1 hover:bg-white/10 rounded-full cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            {/* 3 Quick Creation Mode Buttons */}
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={handleStartTextStoryMode}
                className="min-h-[96px] rounded-2xl bg-gradient-to-br from-[#1B4332] to-[#2B664E] hover:brightness-105 border border-[#D4AF37]/65 p-3 flex flex-col items-center justify-center gap-2 text-white shadow-sm transition-transform active:scale-[0.98] cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-white/18 border border-[#F6DE92]/70 flex items-center justify-center text-base font-extrabold text-[#F6DE92]">
                  Aa
                </span>
                <span className="text-xs font-extrabold tracking-tight">ข้อความ</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTool('music')}
                className="min-h-[96px] rounded-2xl bg-gradient-to-br from-[#D4AF37] to-[#B08320] hover:brightness-105 border border-[#F6DE92]/70 p-3 flex flex-col items-center justify-center gap-2 text-white shadow-sm transition-transform active:scale-[0.98] cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-white/20 border border-white/60 flex items-center justify-center">
                  <Music className="w-5 h-5 text-white" />
                </span>
                <span className="text-xs font-extrabold tracking-tight">เพลง</span>
              </button>

              <button
                type="button"
                onClick={() => boomerangFileInputRef.current?.click()}
                className="min-h-[96px] rounded-2xl bg-gradient-to-br from-[#D46A84] to-[#1B4332] hover:brightness-105 border border-[#F2C3CE]/70 p-3 flex flex-col items-center justify-center gap-2 text-white shadow-sm transition-transform active:scale-[0.98] cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-white/20 border border-white/60 flex items-center justify-center">
                  <InfinityIcon className="w-5 h-5 text-[#F6DE92]" />
                </span>
                <span className="text-xs font-extrabold tracking-tight">บูมเมอแรง</span>
              </button>
            </div>

            {/* Gallery Picker Header */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAlbumDropdownOpen((prev) => !prev)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white hover:bg-[#FFF7F8] border border-[#E6CCD2] text-xs sm:text-sm font-extrabold text-[#1B4332] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{albumLabel}</span>
                  <ChevronDown className="w-4 h-4 text-[#B68E27]" />
                </button>

                {albumDropdownOpen && (
                  <div className="absolute left-0 mt-1.5 w-52 rounded-2xl bg-white border border-[#D4AF37]/60 shadow-xl p-1.5 z-30 space-y-1">
                    {(
                      [
                        { id: 'all', label: 'แกลเลอรีทั้งหมด' },
                        { id: 'profile-photos', label: 'รูปภาพจากโปรไฟล์ & อัลบั้ม' },
                        { id: 'recommended-scenes', label: 'ฉากแนะนำ PopSocial' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setAlbumFilter(opt.id);
                          setAlbumDropdownOpen(false);
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-left text-xs font-bold flex items-center justify-between cursor-pointer ${
                          albumFilter === opt.id
                            ? 'bg-[#1B4332] text-[#F6DE92]'
                            : 'text-[#1B4332] hover:bg-[#FDF2F4]'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {albumFilter === opt.id && <Check className="w-3.5 h-3.5" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setMultiSelectMode((prev) => {
                    if (prev) setSelectedGalleryIds([]);
                    return !prev;
                  });
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  multiSelectMode
                    ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37]'
                    : 'bg-white hover:bg-[#FFF7F8] text-[#1B4332] border-[#E6CCD2]'
                }`}
              >
                {multiSelectMode ? (
                  <CheckSquare className="w-4 h-4" />
                ) : (
                  <Layers className="w-4 h-4 text-[#B68E27]" />
                )}
                <span>เลือกหลายรายการ</span>
              </button>
            </div>

            {/* Direct Device Gallery Picker CTA */}
            <button
              type="button"
              onClick={() => galleryFileInputRef.current?.click()}
              className="w-full min-h-[54px] px-4 py-3 rounded-2xl bg-white hover:bg-[#FFF7F8] border-2 border-dashed border-[#D4AF37]/80 flex items-center justify-center gap-2.5 text-sm font-extrabold text-[#1B4332] shadow-xs cursor-pointer"
            >
              <Upload className="w-5 h-5 text-[#B68E27] shrink-0" />
              <span>
                {multiSelectMode
                  ? 'เลือกรูปภาพ / วิดีโอหลายไฟล์จากเครื่อง'
                  : 'เลือกรูปภาพ หรือ วิดีโอจากเครื่อง'}
              </span>
            </button>

            {/* Gallery Thumbnails Grid */}
            <div className="grid grid-cols-3 gap-2">
              {visibleGalleryTiles.map((tile) => {
                const selIdx = selectedGalleryIds.indexOf(tile.id);
                const isSelected = selIdx !== -1;

                return (
                  <button
                    key={tile.id}
                    type="button"
                    onClick={() => handleTapGalleryTile(tile)}
                    className={`relative aspect-[9/14] rounded-2xl overflow-hidden bg-[#123325] border-2 transition-all cursor-pointer group ${
                      isSelected
                        ? 'border-[#1877F2] ring-2 ring-[#1877F2]/40 scale-[0.98]'
                        : 'border-white hover:border-[#D4AF37]'
                    }`}
                  >
                    {tile.mediaKind === 'image' && tile.mediaUrl ? (
                      <img
                        src={tile.mediaUrl}
                        alt={tile.label}
                        className="w-full h-full object-cover block group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <VerticalSceneArtwork
                        sceneId={tile.sceneId ?? 'ari-latte-pour'}
                        className="w-full h-full group-hover:scale-105 transition-transform duration-300"
                      />
                    )}

                    <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/75 to-transparent pointer-events-none" />
                    <span className="absolute bottom-1.5 left-1.5 right-1.5 text-[10.5px] font-bold text-white truncate text-left">
                      {tile.label}
                    </span>

                    {multiSelectMode && (
                      <span
                        className={`absolute top-2 right-2 w-6 h-6 rounded-full border-2 flex items-center justify-center text-[11px] font-extrabold shadow ${
                          isSelected
                            ? 'bg-[#1877F2] border-white text-white'
                            : 'bg-black/35 border-white/90 text-transparent'
                        }`}
                      >
                        {isSelected ? selIdx + 1 : '•'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {multiSelectMode && selectedGalleryIds.length > 0 && (
            <div className="shrink-0 px-4 py-3 pb-safe bg-[#FFF7F8] border-t border-[#EED5DC] flex items-center justify-between gap-3">
              <span className="text-xs font-extrabold text-[#1B4332]">
                เลือกแล้ว {selectedGalleryIds.length} รายการ
              </span>
              <button
                type="button"
                onClick={handleProceedMultiSelectedGallery}
                className="min-h-[40px] px-5 rounded-xl bg-[#1877F2] hover:bg-[#1565D8] text-xs sm:text-sm font-extrabold text-white cursor-pointer shadow-sm"
              >
                ถัดไป ({selectedGalleryIds.length})
              </button>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SCREEN 2: INTERACTIVE STORY EDITOR & LIVE PREVIEW                     */}
      {/* ===================================================================== */}
      {screen === 'editor' && activeSlide && (
        <div className="relative w-full h-[100dvh] sm:h-[92dvh] sm:max-h-[860px] sm:max-w-[460px] sm:rounded-[28px] overflow-hidden bg-[#0E251C] text-white sm:border-2 sm:border-[#D4AF37]/80 shadow-2xl flex flex-col select-none">
          {/* Interactive Full-Screen 9:16 Media & Overlay Canvas */}
          <div
            ref={stageRef}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerCancel={handleStagePointerUp}
            className="relative flex-1 w-full overflow-hidden bg-gradient-to-br from-[#0B2119] via-[#143527] to-[#081711]"
          >
            {/* Interactive Pannable & Zoomable (40%..260%) Media Layer + Live Effect Filter */}
            <div
              onPointerDown={handleMediaPointerDown}
              onPointerMove={handleMediaPointerMove}
              onPointerUp={handleMediaPointerUp}
              onPointerCancel={handleMediaPointerUp}
              className={`absolute inset-0 flex items-center justify-center transition-[filter] duration-200 ${getStoryEffectFilterClass(
                activeSlide.effectId
              )} ${
                activeSlide.isBoomerang && activeSlide.mediaKind !== 'video' ? 'animate-pulse' : ''
              } ${
                isMediaAdjustable && activeTool !== 'crop'
                  ? isPanningMedia
                    ? 'touch-none cursor-grabbing'
                    : 'touch-none cursor-grab'
                  : ''
              }`}
            >
              {activeSlide.mediaKind === 'image' && activeSlide.mediaUrl ? (
                <>
                  {imageReadyUrl !== activeSlide.mediaUrl && (
                    <img
                      src={activeSlide.mediaUrl}
                      alt={activeSlide.fileName || 'พรีวิวรูปภาพสตอรี่'}
                      className="absolute inset-0 w-full h-full object-contain object-center block pointer-events-none"
                    />
                  )}
                  <canvas
                    ref={previewCanvasRef}
                    aria-label="พื้นที่พรีวิวรูปภาพสตอรี่ ลากจัดตำแหน่งและย่อขยายได้"
                    className="w-full h-full block"
                  />
                </>
              ) : activeSlide.mediaKind === 'video' && activeSlide.mediaUrl ? (
                <div
                  className={`w-full h-full flex items-center justify-center ${
                    activeTool === 'crop' ? 'pt-14 pb-44 px-3' : 'p-0'
                  }`}
                >
                  <div
                    className={`flex items-center justify-center ${getStoryVideoCropFrameClass(
                      activeSlide.videoCropAspect
                    )}`}
                  >
                    <video
                      ref={editorVideoRef}
                      key={activeSlide.id}
                      src={activeSlide.mediaUrl}
                      poster={activeSlide.posterUrl}
                      autoPlay
                      loop
                      playsInline
                      preload="metadata"
                      muted={
                        activeSlideAudioMix.muteOriginal ||
                        activeSlideAudioMix.originalVolumePct <= 0
                      }
                      onLoadedMetadata={(e) => {
                        applyVideoManualAudioMix(e.currentTarget, activeSlideAudioMix, false);
                        const dur = e.currentTarget.duration;
                        if (Number.isFinite(dur) && dur > 0) {
                          updateActiveSlide((s) => ({
                            ...s,
                            videoDurationSec: dur,
                            trimEndSec: s.trimEndSec ?? Math.min(dur, 15),
                          }));
                        }
                      }}
                      onTimeUpdate={handleEditorVideoTimeUpdate}
                      className={`w-full h-full object-contain object-center block transition-transform duration-150 ${getStoryVideoTransformClass(
                        activeSlide.mediaZoom,
                        activeSlide.panNormX,
                        activeSlide.panNormY
                      )}`}
                    />
                  </div>
                </div>
              ) : activeSlide.mediaKind === 'text' ? (
                <div
                  className={`w-full h-full flex items-center justify-center p-8 text-center ${
                    STORY_GRADIENT_CLASSES[activeSlide.gradientId]
                  }`}
                >
                  {activeSlide.overlays.length === 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingOverlayId(null);
                        setTextDraft('');
                        setActiveTool('text');
                      }}
                      className="px-5 py-3 rounded-2xl bg-black/20 hover:bg-black/30 border border-white/35 text-sm font-bold text-white/95 cursor-pointer"
                    >
                      แตะที่นี่หรือกดปุ่ม “ข้อความ” เพื่อพิมพ์สตอรี่
                    </button>
                  )}
                </div>
              ) : (
                <VerticalSceneArtwork sceneId={activeSlide.sceneId ?? 'ari-latte-pour'} />
              )}
            </div>

            {/* Live Effect Tinted Atmosphere Overlay */}
            {activeEffectTint && (
              <div
                className={`absolute inset-0 pointer-events-none transition-all duration-200 ${activeEffectTint}`}
                aria-hidden="true"
              />
            )}

            {/* Interactive DPR Image Crop Box Canvas (when activeTool === 'crop' on an image) */}
            {activeTool === 'crop' && activeSlide.mediaKind === 'image' && (
              <canvas
                ref={cropCanvasRef}
                onPointerDown={handleCropPointerDown}
                onPointerMove={handleCropPointerMove}
                onPointerUp={handleCropPointerUp}
                onPointerCancel={handleCropPointerUp}
                aria-label="กรอบครอบตัดภาพ ลากมุมทั้งสี่หรือลากกลางกรอบเพื่อเลือกพื้นที่ตัด"
                className="absolute inset-0 w-full h-full z-25 touch-none cursor-crosshair"
              />
            )}

            {/* Subtle Top & Bottom Scrims */}
            <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/70 via-black/25 to-transparent pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-black/82 via-black/32 to-transparent pointer-events-none" />

            {/* Top Editor Header: "ยกเลิก" | Live Audible Music Pill Bar | "เรียบร้อย" */}
            <div className="absolute top-0 inset-x-0 z-30 pt-safe px-3 pt-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  storyAudioEngine.stop();
                  setActiveTool(null);
                  setEditingOverlayId(null);
                  setScreen('entry');
                }}
                className="min-h-[36px] px-3 rounded-full bg-black/45 hover:bg-black/65 text-xs sm:text-sm font-bold text-white cursor-pointer shrink-0"
              >
                ยกเลิก
              </button>

              {/* Center Translucent Facebook-Style "เพิ่มเพลง / ค้นพบคำแนะนำ" Glass Pill */}
              <div className="flex-1 flex justify-center min-w-0">
                {activeSlide.musicTrack ? (
                  <div className="max-w-full inline-flex items-center gap-1 pl-1.5 pr-1.5 py-1 rounded-full bg-black/32 backdrop-blur-md border border-white/25 shadow-md">
                    {/* Live Audible Play / Pause Button */}
                    <button
                      type="button"
                      onClick={() => {
                        if (!activeSlide.musicTrack) return;
                        if (isEditorTrackPlaying) {
                          storyAudioEngine.pause();
                        } else if (audioState.trackId === activeSlide.musicTrack.id) {
                          void storyAudioEngine.resume();
                        } else {
                          const maxPlayDurationSec = resolveEffectiveMusicDurationSec(
                            activeSlideAudioMix,
                            { hasVideo: activeSlide.mediaKind === 'video' }
                          );
                          void storyAudioEngine.playTrack(activeSlide.musicTrack, {
                            loop: true,
                            volume: activeSlideAudioMix.musicVolumePct / 100,
                            startAtSec: activeSlideAudioMix.musicStartSec,
                            maxPlayDurationSec,
                          });
                        }
                      }}
                      aria-label={isEditorTrackPlaying ? 'หยุดเพลงชั่วคราว' : 'เล่นเพลงประกอบ'}
                      className={`w-6.5 h-6.5 rounded-full flex items-center justify-center cursor-pointer shrink-0 ${
                        isEditorTrackPlaying
                          ? 'bg-[#D4AF37] text-[#143326]'
                          : 'bg-white/18 hover:bg-white/30 text-[#F6DE92]'
                      }`}
                    >
                      {isEditorTrackLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : isEditorTrackPlaying ? (
                        <Pause className="w-3 h-3 fill-current" />
                      ) : (
                        <Play className="w-3 h-3 fill-current ml-0.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTool('music')}
                      className="inline-flex items-center gap-1 min-w-0 text-left cursor-pointer px-1"
                      title="กดเพื่อค้นหาหรือเปลี่ยนเพลง"
                    >
                      <span className="text-[11px] font-bold text-white truncate max-w-[100px] sm:max-w-[140px]">
                        {activeSlide.musicTrack.title}
                      </span>
                    </button>

                    {/* Music Mute Toggle */}
                    <button
                      type="button"
                      onClick={() => storyAudioEngine.setMuted(!audioState.isMuted)}
                      aria-label={audioState.isMuted ? 'เปิดเสียงเพลง' : 'ปิดเสียงเพลง'}
                      className="w-5.5 h-5.5 rounded-full bg-white/12 hover:bg-white/25 flex items-center justify-center text-[#F6DE92] cursor-pointer shrink-0"
                    >
                      {audioState.isMuted ? (
                        <VolumeX className="w-3 h-3" />
                      ) : (
                        <Volume2 className="w-3 h-3" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        storyAudioEngine.stop();
                        updateActiveSlide((s) => ({ ...s, musicTrack: undefined }));
                        showFlowNotice('นำเพลงออกจากสตอรี่แล้ว');
                      }}
                      aria-label="ลบเพลงออกจากสตอรี่"
                      className="w-5.5 h-5.5 rounded-full bg-white/15 hover:bg-white/30 flex items-center justify-center text-white/90 cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveTool('music')}
                    className="px-3.5 py-1.5 rounded-full bg-black/38 hover:bg-black/52 backdrop-blur-md border border-white/25 inline-flex items-center gap-2 text-left transition-colors cursor-pointer shadow-md"
                  >
                    <span className="w-6.5 h-6.5 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                      <Music className="w-3.5 h-3.5 text-[#F6DE92]" />
                    </span>
                    <span className="min-w-0 leading-tight">
                      <span className="block text-[11.5px] font-extrabold text-white">
                        เพิ่มเพลง
                      </span>
                      <span className="block text-[9.5px] font-medium text-white/75 truncate">
                        ค้นพบคำแนะนำ
                      </span>
                    </span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveTool(null);
                  setEditingOverlayId(null);
                  showFlowNotice('ยืนยันการปรับแต่งบนพรีวิวเรียบร้อยแล้ว');
                }}
                className="min-h-[36px] px-3.5 rounded-full bg-[#D4AF37] hover:bg-[#C39B28] text-xs sm:text-sm font-extrabold text-white shadow cursor-pointer shrink-0"
              >
                เรียบร้อย
              </button>
            </div>

            {/* Autoplay unlock helper pill (only shown if browser blocks auto-start before tap) */}
            {audioState.blockedByAutoplay && activeSlide.musicTrack && activeTool !== 'music' && (
              <button
                type="button"
                onClick={() => void storyAudioEngine.resume()}
                className="absolute top-16 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-[#D4AF37] hover:bg-[#C39B28] text-[11.5px] font-extrabold text-white shadow-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>แตะเพื่อเปิดเสียงเพลง</span>
              </button>
            )}

            {/* Subtle Status Chips below Top Header */}
            <div className="absolute top-16 inset-x-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
              <div className="flex items-center gap-1.5 flex-wrap pointer-events-auto">
                {activeTool !== 'crop' && (
                  <button
                    type="button"
                    onClick={() => setActiveTool('duration')}
                    aria-label="ตั้งระยะเวลาแสดงผลสตอรี่"
                    title="กำหนดระยะเวลาแสดงผลของสตอรี่"
                    className="px-2.5 py-1 rounded-full bg-black/58 hover:bg-black/78 border border-[#D4AF37]/75 text-[10.5px] font-extrabold text-[#F6DE92] inline-flex items-center gap-1 shadow cursor-pointer"
                  >
                    <Clock className="w-3 h-3 shrink-0" />
                    <span>
                      {activeSlide.durationMode === 'auto-music' && activeSlide.musicTrack
                        ? `ตามเพลง (${activeSlide.musicTrack.durationLabel})`
                        : formatSecondsMmSs(
                            resolveStoryDurationSec({
                              durationMode: activeSlide.durationMode,
                              musicTrack: activeSlide.musicTrack,
                              mediaKind: activeSlide.mediaKind,
                              trimStartSec: activeSlide.trimStartSec,
                              trimEndSec: activeSlide.trimEndSec,
                            })
                          )}
                    </span>
                  </button>
                )}
                {activeSlide.isBoomerang && (
                  <span className="px-2.5 py-1 rounded-full bg-[#1B4332]/90 border border-[#D4AF37] text-[11px] font-extrabold text-[#F6DE92] inline-flex items-center gap-1 shadow">
                    <InfinityIcon className="w-3.5 h-3.5" />
                    <span>บูมเมอแรง</span>
                  </span>
                )}
                {activeSlide.effectId !== 'original' && activeTool !== 'crop' && (
                  <button
                    type="button"
                    onClick={() => setActiveTool('effect')}
                    className="px-2.5 py-1 rounded-full bg-black/55 hover:bg-black/75 border border-[#D4AF37]/70 text-[10.5px] font-bold text-[#F6DE92] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>
                      {STORY_EFFECT_OPTIONS.find((e) => e.id === activeSlide.effectId)?.label}
                    </span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 pointer-events-auto">
                {activeSlide.mediaKind === 'text' && (
                  <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/35">
                    {GRADIENT_CHOICES.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => updateActiveSlide((s) => ({ ...s, gradientId: g.id }))}
                        aria-label={`พื้นหลัง${g.label}`}
                        className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                          STORY_GRADIENT_CLASSES[g.id]
                        } ${
                          activeSlide.gradientId === g.id
                            ? 'border-[#F6DE92] scale-110'
                            : 'border-white/70'
                        }`}
                      />
                    ))}
                  </div>
                )}

                {activeSlide.mediaKind === 'video' && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextMute = !activeSlideAudioMix.muteOriginal;
                      updateActiveSlide((s) => ({
                        ...s,
                        audioMix: {
                          ...normalizeAudioMix(s.audioMix),
                          muteOriginal: nextMute,
                        },
                      }));
                      showFlowNotice(
                        nextMute ? 'ปิดเสียงต้นฉบับของคลิปแล้ว' : 'เปิดเสียงต้นฉบับของคลิปแล้ว'
                      );
                    }}
                    aria-label={
                      activeSlideAudioMix.muteOriginal
                        ? 'เปิดเสียงวิดีโอต้นฉบับ'
                        : 'ปิดเสียงวิดีโอต้นฉบับ'
                    }
                    title={
                      activeSlideAudioMix.muteOriginal
                        ? 'เปิดเสียงวิดีโอต้นฉบับ'
                        : 'ปิดเสียงวิดีโอต้นฉบับ'
                    }
                    className="px-2.5 h-8 rounded-full bg-black/50 hover:bg-black/70 inline-flex items-center gap-1 text-[10.5px] font-bold text-white cursor-pointer"
                  >
                    {activeSlideAudioMix.muteOriginal ||
                    activeSlideAudioMix.originalVolumePct <= 0 ? (
                      <VolumeX className="w-3.5 h-3.5 text-rose-300" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-[#F6DE92]" />
                    )}
                    <span>
                      {activeSlideAudioMix.muteOriginal ? 'ปิดเสียงคลิป' : 'เสียงคลิป'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Draggable Overlays (hidden while cropping so crop handles are 100% unobstructed) */}
            {activeTool !== 'crop' &&
              activeSlide.overlays.map((ov) => (
                <div
                  key={ov.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    draggingOverlayRef.current = {
                      type: 'overlay',
                      id: ov.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      moved: false,
                    };
                  }}
                  className={`absolute z-20 cursor-grab active:cursor-grabbing touch-none group ${getStoryOverlayPositionClass(
                    ov.xPct,
                    ov.yPct,
                    ov.zone
                  )}`}
                  title={
                    ov.kind === 'text'
                      ? 'ลากเพื่อย้ายตำแหน่ง หรือแตะเพื่อแก้ไขข้อความ'
                      : 'ลากเพื่อย้ายตำแหน่ง'
                  }
                >
                  <div className="relative">
                    <div className={getOverlayPillClass(ov)}>{ov.content}</div>
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveOverlay(ov.id);
                      }}
                      aria-label="ลบองค์ประกอบนี้"
                      className="absolute -top-2.5 -right-2.5 w-5.5 h-5.5 rounded-full bg-[#1B4332] border border-[#D4AF37] text-white flex items-center justify-center shadow-md cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}

            {/* Draggable Link Attachment Pill */}
            {activeTool !== 'crop' && activeSlide.linkAttachment && (
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  draggingOverlayRef.current = {
                    type: 'link',
                    startX: e.clientX,
                    startY: e.clientY,
                    moved: false,
                  };
                }}
                className={`absolute z-20 cursor-grab active:cursor-grabbing touch-none ${getStoryOverlayPositionClass(
                  activeSlide.linkAttachment.xPct,
                  activeSlide.linkAttachment.yPct,
                  activeSlide.linkAttachment.zone
                )}`}
                title="ลากเพื่อจัดตำแหน่งลิงก์"
              >
                <div className="relative inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/95 text-[#1B4332] border-2 border-[#D4AF37] shadow-lg text-xs font-extrabold">
                  <Link2 className="w-3.5 h-3.5 text-[#1877F2] shrink-0" />
                  <span className="max-w-[175px] truncate">{activeSlide.linkAttachment.label}</span>
                  <ExternalLink className="w-3 h-3 text-[#4C6B5D] shrink-0" />
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      updateActiveSlide((s) => ({ ...s, linkAttachment: undefined }));
                      showFlowNotice('ลบลิงก์ออกจากสตอรี่แล้ว');
                    }}
                    aria-label="ลบลิงก์"
                    className="ml-1 w-4.5 h-4.5 rounded-full bg-[#FDF2F4] hover:bg-rose-100 text-rose-700 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            )}

            {/* Status Toast inside Editor */}
            {flowNotice && (
              <div className="absolute top-28 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-[#1B4332]/95 border border-[#D4AF37] text-[11.5px] font-bold text-[#F6DE92] shadow-lg whitespace-nowrap max-w-[92%] truncate pointer-events-none">
                {flowNotice}
              </div>
            )}

            {/* ===================================================================== */}
            {/* FLOATING TRANSLUCENT MUSIC OVERLAY + ZOOM / MULTI-SLIDE TOOLBAR       */}
            {/* ===================================================================== */}
            {(isMediaAdjustable || activeSlide.musicTrack) &&
              activeTool !== 'effect' &&
              activeTool !== 'crop' && (
                <div className="absolute bottom-3 inset-x-3 z-20 flex flex-col gap-2 pointer-events-none">
                  {/* Translucent Glassmorphism Music Overlay (Live Drag Waveform + Start/End Segment Control) */}
                  {activeSlide.musicTrack && (
                    <div className="pointer-events-auto mx-auto w-full max-w-[400px]">
                      <TranslucentMusicSegmentOverlay
                        musicTrack={activeSlide.musicTrack}
                        audioMix={activeSlideAudioMix}
                        audioState={audioState}
                        hasVideoTrack={activeSlide.mediaKind === 'video'}
                        onAudioMixChange={(nextMix) => {
                          updateActiveSlide((s) => ({ ...s, audioMix: nextMix }));
                        }}
                        onOpenMusicPicker={() => setActiveTool('music')}
                        onUploadMp3Click={() => storyMp3InputRef.current?.click()}
                        isUploadingMp3={isUploadingStoryMp3}
                        onRemoveMusic={() => {
                          storyAudioEngine.stop();
                          updateActiveSlide((s) => ({ ...s, musicTrack: undefined }));
                          showFlowNotice('นำเพลงออกจากสตอรี่แล้ว');
                        }}
                        compact
                      />
                    </div>
                  )}

                  {/* Multi-Slide Strip + 1-Tap Auto Beat Sync */}
                  {isMediaAdjustable && slides.length > 1 && (
                    <div className="flex items-center justify-center gap-1.5 flex-wrap pointer-events-auto">
                      {slides.map((sl, idx) => (
                        <button
                          key={sl.id}
                          type="button"
                          onClick={() => setActiveSlideIdx(idx)}
                          className={`relative w-10 h-13 rounded-lg overflow-hidden border-2 cursor-pointer transition-all ${
                            idx === activeSlideIdx
                              ? 'border-[#F6DE92] scale-105 shadow-md'
                              : 'border-white/40 opacity-75 hover:opacity-100'
                          }`}
                        >
                          {sl.mediaKind === 'image' && sl.mediaUrl ? (
                            <img src={sl.mediaUrl} alt="" className="w-full h-full object-cover" />
                          ) : sl.mediaKind === 'video' && sl.mediaUrl ? (
                            <div className="w-full h-full bg-[#1B4332] flex items-center justify-center">
                              <Video className="w-3.5 h-3.5 text-[#F6DE92]" />
                            </div>
                          ) : (
                            <VerticalSceneArtwork sceneId={sl.sceneId ?? 'ari-latte-pour'} />
                          )}
                          <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/60 text-[9px] font-bold text-white">
                            {idx + 1}
                          </span>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={handleAutoBeatSyncSlides}
                        className="px-2.5 py-1.5 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md border border-[#D4AF37]/75 text-[10.5px] font-extrabold text-[#F6DE92] inline-flex items-center gap-1 cursor-pointer shadow"
                        title="ซิงก์เพลงและเอฟเฟ็กต์ออโต้ให้ทุกสไลด์ในแตะเดียว"
                      >
                        <Wand2 className="w-3 h-3" />
                        <span>จังหวะออโต้</span>
                      </button>
                    </div>
                  )}

                  {isMediaAdjustable && (
                    <>

                {/* Quick Action Chips: Crop/Trim + Fit-to-Frame + Reset */}
                <div className="pointer-events-auto flex items-center justify-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={handleOpenCropTool}
                    className="px-3 py-1 rounded-full bg-[#1B4332]/90 hover:bg-[#143527] border border-[#D4AF37]/80 text-[11px] font-extrabold text-[#F6DE92] inline-flex items-center gap-1.5 shadow cursor-pointer"
                  >
                    {activeSlide.mediaKind === 'video' ? (
                      <Scissors className="w-3.5 h-3.5" />
                    ) : (
                      <Crop className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {activeSlide.mediaKind === 'video' ? 'ครอบตัด / ตัดช่วงวิดีโอ' : 'ครอบตัดภาพ'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleFitMediaInsideFrame}
                    className="px-2.5 py-1 rounded-full bg-black/55 hover:bg-black/75 border border-white/25 text-[11px] font-bold text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Maximize2 className="w-3 h-3 text-[#F6DE92]" />
                    <span>พอดีกรอบ (ไม่ตัดหัว)</span>
                  </button>

                  {activeSlide.isCropped && activeSlide.originalMediaUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        updateActiveSlide((s) => ({
                          ...s,
                          mediaUrl: s.originalMediaUrl,
                          isCropped: false,
                          mediaZoom: 1,
                          panNormX: 0,
                          panNormY: 0,
                        }));
                        showFlowNotice('คืนค่าภาพต้นฉบับก่อนครอบตัดแล้ว');
                      }}
                      className="px-2.5 py-1 rounded-full bg-black/55 hover:bg-black/75 border border-white/25 text-[11px] font-bold text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3 text-[#F6DE92]" />
                      <span>ภาพเดิม</span>
                    </button>
                  )}
                </div>

                {/* Zoom Slider (40%..260% — genuine Zoom Out & Zoom In!) */}
                <div className="pointer-events-auto mx-auto w-full max-w-[380px] px-3 py-1.5 rounded-full bg-black/58 backdrop-blur-md border border-white/18 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-white/90 shrink-0">
                    <Move className="w-3 h-3 text-[#F6DE92]" />
                    <span className="hidden xs:inline">ย่อ/ขยาย</span>
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      updateActiveSlide((s) => ({
                        ...s,
                        mediaZoom: Number(clamp(s.mediaZoom - 0.1, 0.4, 2.6).toFixed(2)),
                      }))
                    }
                    aria-label="ย่อขนาดสื่อ"
                    title="ย่อขนาด (ต่ำกว่า 100% ได้)"
                    className="w-6.5 h-6.5 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer shrink-0"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>

                  <input
                    type="range"
                    min={0.4}
                    max={2.6}
                    step={0.05}
                    value={activeSlide.mediaZoom}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      updateActiveSlide((s) => ({ ...s, mediaZoom: val }));
                    }}
                    aria-label="ระดับการย่อและขยายสื่อสตอรี่ (40% ถึง 260%)"
                    className="flex-1 h-1.5 accent-[#D4AF37] cursor-pointer"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      updateActiveSlide((s) => ({
                        ...s,
                        mediaZoom: Number(clamp(s.mediaZoom + 0.1, 0.4, 2.6).toFixed(2)),
                      }))
                    }
                    aria-label="ขยายขนาดสื่อ"
                    className="w-6.5 h-6.5 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer shrink-0"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>

                  <span className="text-[10.5px] font-extrabold text-[#F6DE92] tabular-nums w-9 text-right shrink-0">
                    {Math.round(activeSlide.mediaZoom * 100)}%
                  </span>

                  {hasAdjustedMedia && (
                    <button
                      type="button"
                      onClick={() => {
                        updateActiveSlide((s) => ({
                          ...s,
                          mediaZoom: 1,
                          panNormX: 0,
                          panNormY: 0,
                          videoCropAspect: '9:16',
                        }));
                        showFlowNotice('รีเซ็ตขนาดและตำแหน่งเป็น 100% แล้ว');
                      }}
                      aria-label="รีเซ็ตขนาดและตำแหน่ง"
                      title="รีเซ็ต 100%"
                      className="px-2 py-0.5 rounded-full bg-[#D4AF37]/90 hover:bg-[#C39B28] text-[10px] font-extrabold text-white inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>รีเซ็ต</span>
                    </button>
                  )}
                </div>
                    </>
                  )}
              </div>
            )}

            {/* ===================================================================== */}
            {/* DOCKED INTERACTIVE CROP & VIDEO TRIM BAR (Non-Blocking over Stage!)   */}
            {/* ===================================================================== */}
            {activeTool === 'crop' && isMediaAdjustable && (
              <div className="absolute bottom-0 inset-x-0 z-30 bg-[#0A1E16]/90 backdrop-blur-md border-t border-[#D4AF37]/60 px-3 pt-2.5 pb-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#F6DE92] inline-flex items-center gap-1.5">
                    {activeSlide.mediaKind === 'video' ? (
                      <Scissors className="w-3.5 h-3.5" />
                    ) : (
                      <Crop className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {activeSlide.mediaKind === 'video'
                        ? 'เลือกกรอบภาพและตัดช่วงเวลาวิดีโอ'
                        : 'ลากมุมกรอบสีทองเพื่อกำหนดพื้นที่ครอบตัด'}
                    </span>
                  </span>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveTool(null)}
                      className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[11px] font-bold text-white cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                    {activeSlide.mediaKind === 'image' ? (
                      <button
                        type="button"
                        onClick={handleApplyImageCrop}
                        className="px-3 py-1 rounded-full bg-[#D4AF37] hover:bg-[#C39B28] text-[11px] font-extrabold text-white cursor-pointer shadow"
                      >
                        ยืนยันครอบตัด
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTool(null);
                          showFlowNotice('บันทึกกรอบภาพและช่วงเวลาวิดีโอเรียบร้อยแล้ว');
                        }}
                        className="px-3 py-1 rounded-full bg-[#D4AF37] hover:bg-[#C39B28] text-[11px] font-extrabold text-white cursor-pointer shadow"
                      >
                        เสร็จสิ้น
                      </button>
                    )}
                  </div>
                </div>

                {/* Aspect Ratio Presets */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 touch-scroll-x">
                  {CROP_ASPECT_OPTIONS.filter(
                    (opt) => activeSlide.mediaKind === 'image' || opt.id !== 'free'
                  ).map((opt) => {
                    const selected =
                      activeSlide.mediaKind === 'video'
                        ? activeSlide.videoCropAspect === opt.id
                        : cropAspect === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setCropAspect(opt.id);
                          if (activeSlide.mediaKind === 'video') {
                            updateActiveSlide((s) => ({ ...s, videoCropAspect: opt.id }));
                          } else if (stageRef.current) {
                            const r = stageRef.current.getBoundingClientRect();
                            setCropRect(createCropRectForAspect(opt.id, r.width, r.height));
                          }
                        }}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border cursor-pointer shrink-0 transition-colors ${
                          selected
                            ? 'bg-[#D4AF37] text-white border-[#F6DE92]'
                            : 'bg-white/12 text-white/90 border-white/20 hover:bg-white/20'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {/* Video Start/End Trimmer Controls (for Videos!) */}
                {activeSlide.mediaKind === 'video' && (
                  <div className="p-2.5 rounded-2xl bg-black/35 border border-white/15 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-[#F6DE92]">
                        ช่วงเวลาที่เลือก: {formatSecShort(activeSlide.trimStartSec)} –{' '}
                        {formatSecShort(
                          activeSlide.trimEndSec ?? activeSlide.videoDurationSec ?? 10
                        )}
                      </span>
                      <span className="text-white/80 tabular-nums">
                        ยาว{' '}
                        {Math.max(
                          1,
                          (activeSlide.trimEndSec ?? activeSlide.videoDurationSec ?? 10) -
                            activeSlide.trimStartSec
                        ).toFixed(1)}{' '}
                        วิ
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="block text-[10px] font-bold text-white/75">
                          จุดเริ่ม ({formatSecShort(activeSlide.trimStartSec)})
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(
                            0.5,
                            (activeSlide.trimEndSec ?? activeSlide.videoDurationSec ?? 10) - 1.5
                          )}
                          step={0.5}
                          value={activeSlide.trimStartSec}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            updateActiveSlide((s) => ({ ...s, trimStartSec: val }));
                            if (editorVideoRef.current) {
                              editorVideoRef.current.currentTime = val;
                            }
                          }}
                          className="w-full h-1.5 accent-[#D4AF37] cursor-pointer"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="block text-[10px] font-bold text-white/75">
                          จุดจบ (
                          {formatSecShort(
                            activeSlide.trimEndSec ?? activeSlide.videoDurationSec ?? 10
                          )}
                          )
                        </span>
                        <input
                          type="range"
                          min={activeSlide.trimStartSec + 1.5}
                          max={Math.max(
                            activeSlide.trimStartSec + 1.5,
                            activeSlide.videoDurationSec ?? 15
                          )}
                          step={0.5}
                          value={activeSlide.trimEndSec ?? activeSlide.videoDurationSec ?? 10}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            updateActiveSlide((s) => ({ ...s, trimEndSec: val }));
                          }}
                          className="w-full h-1.5 accent-[#D4AF37] cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Multi-Slide Strip for non-adjustable slides */}
            {!isMediaAdjustable && slides.length > 1 && activeTool !== 'effect' && (
              <div className="absolute bottom-3 inset-x-3 z-20 flex items-center justify-center gap-1.5">
                {slides.map((sl, idx) => (
                  <button
                    key={sl.id}
                    type="button"
                    onClick={() => setActiveSlideIdx(idx)}
                    className={`relative w-10 h-13 rounded-lg overflow-hidden border-2 cursor-pointer transition-all ${
                      idx === activeSlideIdx
                        ? 'border-[#F6DE92] scale-105 shadow-md'
                        : 'border-white/40 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <VerticalSceneArtwork sceneId={sl.sceneId ?? 'ari-latte-pour'} />
                    <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/60 text-[9px] font-bold text-white">
                      {idx + 1}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* ===================================================================== */}
            {/* DOCKED LIVE EFFECTS CAROUSEL BAR                                      */}
            {/* ===================================================================== */}
            {activeTool === 'effect' && (
              <div className="absolute bottom-0 inset-x-0 z-30 bg-[#0A1E16]/86 backdrop-blur-md border-t border-[#D4AF37]/50 px-3 pt-2.5 pb-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-extrabold text-[#F6DE92] inline-flex items-center gap-1.5 truncate">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        เอฟเฟ็กต์:{' '}
                        {STORY_EFFECT_OPTIONS.find((e) => e.id === activeSlide.effectId)?.label}
                      </span>
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        const next = !activeSlide.isBoomerang;
                        updateActiveSlide((s) => ({ ...s, isBoomerang: next }));
                        showFlowNotice(
                          next ? 'เปิดเอฟเฟ็กต์บูมเมอแรงแล้ว' : 'ปิดเอฟเฟ็กต์บูมเมอแรงแล้ว'
                        );
                      }}
                      className={`px-2.5 py-1 rounded-full text-[10.5px] font-extrabold inline-flex items-center gap-1 border cursor-pointer shrink-0 transition-colors ${
                        activeSlide.isBoomerang
                          ? 'bg-[#D4AF37] text-white border-[#F6DE92]'
                          : 'bg-white/12 text-white/90 border-white/25 hover:bg-white/20'
                      }`}
                    >
                      <InfinityIcon className="w-3 h-3" />
                      <span>บูมเมอแรง</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTool(null)}
                    className="px-3 py-1 rounded-full bg-white/18 hover:bg-white/28 text-[11px] font-extrabold text-white cursor-pointer shrink-0"
                  >
                    เสร็จสิ้น
                  </button>
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-0.5 touch-scroll-x">
                  {STORY_EFFECT_OPTIONS.map((fx) => {
                    const selected = activeSlide.effectId === fx.id;
                    return (
                      <button
                        key={fx.id}
                        type="button"
                        onClick={() => {
                          updateActiveSlide((s) => ({ ...s, effectId: fx.id }));
                          showFlowNotice(`ใช้เอฟเฟ็กต์ “${fx.label}” แล้ว`);
                        }}
                        className="flex flex-col items-center gap-1 shrink-0 cursor-pointer group"
                      >
                        <span
                          className={`relative w-12 h-12 rounded-2xl overflow-hidden border-2 transition-all flex items-center justify-center ${
                            selected
                              ? 'border-[#F6DE92] scale-105 shadow-[0_0_0_2px_rgba(212,175,55,0.45)]'
                              : 'border-white/30 group-hover:border-white/70'
                          }`}
                        >
                          {activeSlide.mediaKind === 'image' && activeSlide.mediaUrl ? (
                            <img
                              src={activeSlide.mediaUrl}
                              alt=""
                              className={`w-full h-full object-cover ${fx.filterClass}`}
                            />
                          ) : (
                            <span className={`w-full h-full block ${fx.swatchClass}`} />
                          )}
                          {fx.overlayTintClass && (
                            <span
                              className={`absolute inset-0 pointer-events-none ${fx.overlayTintClass}`}
                            />
                          )}
                          {selected && (
                            <span className="absolute inset-0 bg-black/20 flex items-center justify-center">
                              <Check className="w-4 h-4 text-[#F6DE92] stroke-[3]" />
                            </span>
                          )}
                        </span>
                        <span
                          className={`text-[10.5px] font-bold whitespace-nowrap ${
                            selected ? 'text-[#F6DE92]' : 'text-white/85'
                          }`}
                        >
                          {fx.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* ===================================================================== */}
          {/* BOTTOM 6-TOOL EDITING BAR                                             */}
          {/* ===================================================================== */}
          <div className="shrink-0 bg-[#10291F] border-t border-white/12 px-2 pt-2.5 pb-2">
            <div className="grid grid-cols-6 gap-1">
              {(
                [
                  {
                    id: 'music' as const,
                    label: 'เพลง',
                    icon: Music,
                    active: Boolean(activeSlide.musicTrack) || activeTool === 'music',
                  },
                  {
                    id: 'sticker' as const,
                    label: 'สติกเกอร์',
                    icon: Smile,
                    active:
                      activeSlide.overlays.some((o) => o.kind === 'sticker') ||
                      activeTool === 'sticker',
                  },
                  {
                    id: 'text' as const,
                    label: 'ข้อความ',
                    icon: Type,
                    active:
                      activeSlide.overlays.some((o) => o.kind === 'text') ||
                      activeTool === 'text',
                  },
                  {
                    id: 'effect' as const,
                    label: 'เอฟเฟ็กต์',
                    icon: Sparkles,
                    active:
                      activeSlide.effectId !== 'original' ||
                      activeSlide.isBoomerang ||
                      activeTool === 'effect',
                  },
                  {
                    id: 'mention' as const,
                    label: 'กล่าวถึง',
                    icon: AtSign,
                    active:
                      activeSlide.overlays.some((o) => o.kind === 'mention') ||
                      activeTool === 'mention',
                  },
                  {
                    id: 'link' as const,
                    label: 'ลิงก์',
                    icon: Link2,
                    active: Boolean(activeSlide.linkAttachment) || activeTool === 'link',
                  },
                ] as const
              ).map((tool) => {
                const IconComp = tool.icon;
                const isOpen = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      if (tool.id === 'effect') {
                        setActiveTool((prev) => (prev === 'effect' ? null : 'effect'));
                        return;
                      }
                      if (tool.id === 'text') {
                        setEditingOverlayId(null);
                        setTextDraft('');
                      }
                      if (tool.id === 'link') {
                        setLinkUrlDraft(activeSlide.linkAttachment?.url ?? '');
                        setLinkLabelDraft(activeSlide.linkAttachment?.label ?? '');
                      }
                      setActiveTool(tool.id);
                    }}
                    className={`py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                      isOpen ? 'bg-[#D4AF37]/25 ring-1 ring-[#F6DE92]' : 'hover:bg-white/10'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        tool.active
                          ? 'bg-[#D4AF37] text-white shadow-sm'
                          : 'bg-white/12 text-white'
                      }`}
                    >
                      <IconComp className="w-4 h-4" />
                    </span>
                    <span className="text-[10.5px] font-bold text-white/95 leading-none truncate">
                      {tool.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ===================================================================== */}
          {/* BOTTOMMOST PRIVACY, INTERACTION & SHARE BAR                           */}
          {/* ===================================================================== */}
          <div className="shrink-0 bg-[#0B1E16] border-t border-white/10 px-3 py-2.5 pb-safe flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => setActiveTool('privacy')}
                aria-label="ตั้งค่าความเป็นส่วนตัวของสตอรี่"
                className="min-h-[38px] px-2.5 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span className="text-[#F6DE92]">{privacyIcon}</span>
                <span className="truncate">{getStoryPrivacyLabel(privacy)}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTool('interaction')}
                aria-label="ตั้งค่าการแชร์และการโต้ตอบสตอรี่"
                className={`min-h-[38px] px-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  allowInteraction
                    ? 'bg-white/12 hover:bg-white/20 text-white'
                    : 'bg-rose-950/70 border border-rose-400/40 text-rose-200'
                }`}
              >
                <Share2 className="w-3.5 h-3.5 text-[#F6DE92] shrink-0" />
                <span>{allowInteraction ? 'เปิด' : 'ปิด'}</span>
              </button>
            </div>

            <button
              type="button"
              disabled={publishing}
              onClick={handlePublishAll}
              className="min-h-[40px] px-6 rounded-xl bg-[#1877F2] hover:bg-[#1565D8] active:scale-[0.98] disabled:opacity-60 text-sm font-extrabold text-white shadow-lg cursor-pointer transition-all shrink-0"
            >
              {publishing
                ? 'กำลังแชร์...'
                : slides.length > 1
                  ? `แชร์ (${slides.length})`
                  : 'แชร์'}
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* INTERACTIVE TOOL BOTTOM SHEETS                                        */}
      {/* ===================================================================== */}
      {activeTool && activeTool !== 'effect' && activeTool !== 'crop' && (
        <div
          className="fixed inset-0 z-[85] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => {
            setActiveTool(null);
            setEditingOverlayId(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-[460px] max-h-[85dvh] rounded-t-[26px] sm:rounded-[26px] bg-[#FDF2F4] text-[#1B4332] border-t-2 sm:border-2 border-[#D4AF37]/80 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Tool Sheet Header */}
            <div className="shrink-0 px-4 py-3 bg-[#FFF7F8] border-b border-[#EED5DC] flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-extrabold text-[#1B4332]">
                {activeTool === 'music' && 'คลังเพลงไทยและเพลงสากลทั่วโลก'}
                {activeTool === 'sticker' && 'เพิ่มสติกเกอร์ลงสตอรี่'}
                {activeTool === 'text' &&
                  (editingOverlayId ? 'แก้ไขข้อความบนสตอรี่' : 'เพิ่มข้อความลงสตอรี่')}
                {activeTool === 'mention' && 'กล่าวถึงเพื่อนในชุมชน (@)'}
                {activeTool === 'link' && 'แนบลิงก์ลงบนสตอรี่'}
                {activeTool === 'duration' && 'ระยะเวลาแสดงผลของสตอรี่'}
                {activeTool === 'privacy' && 'ความเป็นส่วนตัวของสตอรี่'}
                {activeTool === 'interaction' && 'การแชร์และการโต้ตอบสตอรี่'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setActiveTool(null);
                  setEditingOverlayId(null);
                }}
                aria-label="ปิดแผงเครื่องมือ"
                className="w-8 h-8 rounded-full hover:bg-[#FDF2F4] flex items-center justify-center text-[#1B4332] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tool Sheet Body */}
            <div className="flex-1 overflow-y-auto p-4 pb-safe space-y-3.5">
              {/* 1. GLOBAL + THAI MUSIC PICKER WITH FULL-LENGTH MP3 UPLOAD & CLEAR COPYRIGHT FILTERING */}
              {activeTool === 'music' && (
                <>
                  {/* 1-Tap Full-Length MP3 / Audio Upload from Device (No 30s Preview Limit!) */}
                  <button
                    type="button"
                    disabled={isUploadingStoryMp3}
                    onClick={() => storyMp3InputRef.current?.click()}
                    className="w-full p-2.5 rounded-2xl bg-gradient-to-r from-[#FFF7E2] via-[#FFFDF8] to-[#FBF0F3] hover:from-[#FCEFC9] hover:to-[#F7E3E8] border-2 border-dashed border-[#D4AF37]/80 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer disabled:opacity-70"
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-[#1B4332] text-[#F6DE92] flex items-center justify-center shrink-0 shadow-xs">
                        {isUploadingStoryMp3 ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Upload className="w-4 h-4" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-extrabold text-[#1B4332] truncate">
                          {isUploadingStoryMp3
                            ? 'กำลังโหลดและวัดความยาวเพลงเต็ม...'
                            : 'อัปโหลดเพลงเต็มจากเครื่อง (.mp3 / .m4a / .wav)'}
                        </span>
                        <span className="block text-[10.5px] text-[#557063] truncate">
                          เล่นเต็มเพลงต่อเนื่อง ไม่ตัดจบ 30 วิ • ลากเลือกท่อน Start–End ได้อิสระ
                        </span>
                      </span>
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-[#D4AF37] text-[#143326] text-[11px] font-extrabold shrink-0 shadow-xs">
                      เลือกไฟล์
                    </span>
                  </button>

                  {storyMp3Error && (
                    <p
                      role="alert"
                      className="text-[11px] font-bold text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-xl px-3 py-1.5"
                    >
                      {storyMp3Error}
                    </p>
                  )}

                  {/* Transparent License & Catalog Source Banner */}
                  <div className="p-2.5 rounded-2xl bg-[#1B4332] text-[#F6DE92] border border-[#D4AF37]/70 flex items-start gap-2">
                    <ShieldCheck className="w-4.5 h-4.5 text-[#74E3A1] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-[11.5px] font-extrabold leading-snug">
                        {musicCategoryTab === 'royalty-free' || onlyCopyrightFree
                          ? 'โหมดปลอดภัย 100% — แสดงเฉพาะเพลงไม่ติดลิขสิทธิ์ (CC0 / CC BY / CC BY-SA)'
                          : 'ค้นหาได้ทั้งเพลงไทย เพลงสากล และเพลงไม่ติดลิขสิทธิ์ พร้อมป้ายระบุสถานะลิขสิทธิ์ชัดเจน'}
                      </p>
                      <p className="text-[10.5px] text-[#EFE6CE]/90 mt-0.5 truncate">
                        {musicSourceNote}
                        {globalTotalCount > 0 && ` • พบ ${globalTotalCount.toLocaleString('th-TH')} รายการ`}
                      </p>
                    </div>
                  </div>

                  {/* Global + Thai Search Box + Bookmark Saved Filter (Matching Screenshot 2) */}
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-4 h-4 text-[#6B8578] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={musicSearch}
                        onChange={(e) => setMusicSearch(e.target.value)}
                        placeholder="ค้นหาศิลปิน หรือชื่อเพลง (เช่น โบกี้ไลอ้อน, Three Man Down, ป๊อปไทย)..."
                        className="w-full min-h-[42px] pl-10 pr-9 rounded-full bg-white border border-[#E6CCD2] text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
                      />
                      {musicSearch && (
                        <button
                          type="button"
                          onClick={() => setMusicSearch('')}
                          aria-label="ล้างคำค้นหาเพลง"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-[#FDF2F4] flex items-center justify-center text-[#6B8578] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowSavedTracksOnly((prev) => !prev)}
                      aria-pressed={showSavedTracksOnly}
                      aria-label={showSavedTracksOnly ? 'แสดงเพลงทั้งหมด' : 'ดูเพลงที่บันทึกไว้'}
                      title={
                        showSavedTracksOnly
                          ? 'กำลังดูเพลงที่บันทึกไว้ (แตะเพื่อดูทั้งหมด)'
                          : `เพลงที่บันทึกไว้ (${savedTrackIds.length})`
                      }
                      className={`relative w-10.5 h-10.5 rounded-full border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        showSavedTracksOnly
                          ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37] shadow-xs'
                          : 'bg-white text-[#1B4332] border-[#E6CCD2] hover:bg-[#FFF7F8]'
                      }`}
                    >
                      <Bookmark
                        className={`w-4 h-4 ${showSavedTracksOnly ? 'fill-current' : ''}`}
                      />
                      {savedTrackIds.length > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#D4AF37] text-[#143326] text-[9px] font-extrabold flex items-center justify-center">
                          {savedTrackIds.length}
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Quick Discovery Tabs ("สำหรับคุณ" / "มาแรง") + All Existing Category Tabs */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 touch-scroll-x">
                    <button
                      type="button"
                      onClick={() => {
                        setDiscoveryQuickTab('for-you');
                        setShowSavedTracksOnly(false);
                      }}
                      className={`px-3 py-1.5 rounded-full text-[11.5px] font-extrabold whitespace-nowrap border inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${
                        discoveryQuickTab === 'for-you' && !showSavedTracksOnly
                          ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37] shadow-xs'
                          : 'bg-white text-[#1B4332] border-[#E6CCD2] hover:bg-[#FFF7F8]'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>สำหรับคุณ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDiscoveryQuickTab('trending');
                        setShowSavedTracksOnly(false);
                      }}
                      className={`px-3 py-1.5 rounded-full text-[11.5px] font-extrabold whitespace-nowrap border inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${
                        discoveryQuickTab === 'trending' && !showSavedTracksOnly
                          ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37] shadow-xs'
                          : 'bg-white text-[#1B4332] border-[#E6CCD2] hover:bg-[#FFF7F8]'
                      }`}
                    >
                      <Flame className="w-3 h-3" />
                      <span>มาแรง</span>
                    </button>
                    <span className="w-px h-4 bg-[#E6CCD2] shrink-0 mx-0.5" aria-hidden="true" />
                    <div
                      role="tablist"
                      aria-label="หมวดหมู่คลังเพลง"
                      className="flex items-center gap-1.5 shrink-0"
                    >
                      {(
                        [
                          { id: 'all', label: 'ทั้งหมด' },
                          { id: 'thai', label: 'เพลงไทย' },
                          { id: 'international', label: 'เพลงสากล' },
                          { id: 'mood', label: 'อารมณ์/บรรยากาศ' },
                          { id: 'royalty-free', label: 'ไม่ติดลิขสิทธิ์' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={musicCategoryTab === tab.id}
                          onClick={() => {
                            setMusicCategoryTab(tab.id);
                            setShowSavedTracksOnly(false);
                            if (tab.id === 'royalty-free') {
                              setOnlyCopyrightFree(false);
                            }
                          }}
                          className={`px-3 py-1.5 rounded-full text-[11.5px] font-extrabold whitespace-nowrap border cursor-pointer transition-colors shrink-0 ${
                            musicCategoryTab === tab.id
                              ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37] shadow-xs'
                              : 'bg-white text-[#1B4332] border-[#E6CCD2] hover:bg-[#FFF7F8]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sub-Filter Row: CC0/CC-BY filter OR quick Non-Copyright-Only toggle */}
                  {musicCategoryTab === 'royalty-free' ? (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 touch-scroll-x">
                      {(
                        [
                          { id: 'all', label: 'ทุกสัญญาไม่ติดลิขสิทธิ์ (CC)' },
                          { id: 'cc0', label: 'CC0 สาธารณสมบัติ 100%' },
                          { id: 'cc-by', label: 'CC BY ฟรีสำหรับครีเอเตอร์' },
                        ] as const
                      ).map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => setMusicLicenseFilter(sub.id)}
                          className={`px-2.5 py-1 rounded-full text-[10.5px] font-extrabold whitespace-nowrap border cursor-pointer shrink-0 ${
                            musicLicenseFilter === sub.id
                              ? 'bg-emerald-700 text-white border-emerald-800'
                              : 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                          }`}
                        >
                          {sub.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white/90 border border-[#EED5DC]">
                      <span className="text-[11px] font-bold text-[#3C5B4D] inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>กรองเฉพาะเพลงไม่ติดลิขสิทธิ์ (CC0 / CC BY)</span>
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={onlyCopyrightFree}
                        onClick={() => setOnlyCopyrightFree((prev) => !prev)}
                        className={`px-2.5 py-1 rounded-full text-[10.5px] font-extrabold border cursor-pointer transition-colors shrink-0 ${
                          onlyCopyrightFree
                            ? 'bg-emerald-700 text-white border-emerald-800'
                            : 'bg-[#FDF2F4] text-[#1B4332] border-[#E6CCD2] hover:bg-[#F5E1E6]'
                        }`}
                      >
                        {onlyCopyrightFree ? 'เปิดอยู่' : 'ปิด'}
                      </button>
                    </div>
                  )}

                  {/* Quick Thai + Global Genre Search Chips */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 touch-scroll-x">
                    {QUICK_MUSIC_SEARCH_CHIPS.map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => {
                          setMusicSearch(chip.query);
                          if (chip.suggestedTab === 'thai' && musicCategoryTab === 'international') {
                            setMusicCategoryTab('thai');
                          } else if (
                            chip.suggestedTab === 'international' &&
                            musicCategoryTab === 'thai'
                          ) {
                            setMusicCategoryTab('international');
                          }
                        }}
                        className="px-2.5 py-1 rounded-full bg-white hover:bg-[#FFF7F8] border border-[#EED5DC] text-[11px] font-bold text-[#4C6B5D] hover:text-[#1B4332] whitespace-nowrap cursor-pointer shrink-0"
                      >
                        #{chip.label}
                      </button>
                    ))}
                  </div>

                  {/* Selected Track Bar + 100% Manual Separated Audio Mix Panel */}
                  {screen === 'editor' &&
                    activeSlide &&
                    (activeSlide.musicTrack || activeSlide.mediaKind === 'video') && (
                      <AudioMixControlPanel
                        value={activeSlideAudioMix}
                        onChange={(nextMix) => {
                          updateActiveSlide((s) => ({ ...s, audioMix: nextMix }));
                        }}
                        hasVideoTrack={activeSlide.mediaKind === 'video'}
                        musicTrack={activeSlide.musicTrack}
                        compact
                        onStartOffsetChangeLive={(sec) => {
                          if (!activeSlide.musicTrack) return;
                          if (audioState.trackId === activeSlide.musicTrack.id) {
                            storyAudioEngine.setStartAtSec(sec, true);
                          } else {
                            void storyAudioEngine.playTrack(activeSlide.musicTrack, {
                              loop: true,
                              startMuted: false,
                              volume: Math.max(0.08, activeSlideAudioMix.musicVolumePct / 100),
                              startAtSec: sec,
                            });
                          }
                        }}
                      />
                    )}

                  {/* Remove Current Music CTA */}
                  {((screen === 'editor' && activeSlide?.musicTrack) ||
                    (screen === 'entry' && pendingMusicForEntry)) && (
                    <button
                      type="button"
                      onClick={() => {
                        storyAudioEngine.stop();
                        if (screen === 'editor') {
                          updateActiveSlide((s) => ({ ...s, musicTrack: undefined }));
                        } else {
                          setPendingMusicForEntry(undefined);
                        }
                        setActiveTool(null);
                        showFlowNotice('นำเพลงออกจากสตอรี่แล้ว');
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-extrabold text-rose-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>นำเพลงปัจจุบันออกจากสตอรี่</span>
                    </button>
                  )}

                  {/* Loading / Fallback Notice */}
                  {globalMusicLoading && (
                    <div className="py-3 flex items-center justify-center gap-2 text-xs font-bold text-[#1B4332]">
                      <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                      <span>กำลังค้นหาเพลงไทยและเพลงสากลทั่วโลก...</span>
                    </div>
                  )}

                  {globalMusicError && (
                    <p className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900">
                      {globalMusicError}
                    </p>
                  )}

                  {/* Playable Tracks List with Album Art, Region & Clear License Badges */}
                  <div className="space-y-2">
                    {displayedMusicTracks.map((track) => {
                      const isCurrent =
                        screen === 'editor'
                          ? activeSlide?.musicTrack?.id === track.id
                          : pendingMusicForEntry?.id === track.id;
                      const isTrackPlaying =
                        audioState.trackId === track.id && audioState.isPlaying;
                      const isTrackLoading =
                        audioState.trackId === track.id && audioState.isLoading;
                      const isNonCopyright =
                        track.licenseType === 'royalty-free' || track.licenseType === 'creator-free';

                      return (
                        <div
                          key={track.id}
                          className={`p-3 rounded-2xl border flex items-center justify-between gap-2.5 ${
                            isCurrent
                              ? 'bg-[#1B4332] text-white border-[#D4AF37]'
                              : 'bg-white text-[#1B4332] border-[#EED5DC]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (isTrackPlaying) {
                                  storyAudioEngine.pause();
                                } else if (audioState.trackId === track.id) {
                                  void storyAudioEngine.resume();
                                } else {
                                  void storyAudioEngine.playTrack(track, {
                                    loop: true,
                                    startMuted: false,
                                    volume: isCurrent
                                      ? Math.max(0.08, activeSlideAudioMix.musicVolumePct / 100)
                                      : Math.max(0.32, activeSlideAudioMix.musicVolumePct / 100),
                                    startAtSec: isCurrent ? activeSlideAudioMix.musicStartSec : 0,
                                  });
                                }
                              }}
                              aria-label={
                                isTrackPlaying ? `หยุดฟัง ${track.title}` : `ฟังตัวอย่าง ${track.title}`
                              }
                              className={`relative w-11 h-11 rounded-xl overflow-hidden flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 ${
                                isTrackPlaying
                                  ? 'ring-2 ring-[#D4AF37] bg-[#D4AF37] text-white'
                                  : isCurrent
                                    ? 'bg-white/15 text-[#F6DE92] hover:bg-white/25'
                                    : 'bg-[#FDF2F4] text-[#1B4332] hover:bg-[#F5E1E6]'
                              }`}
                            >
                              {track.artworkUrl && (
                                <img
                                  src={track.artworkUrl}
                                  alt=""
                                  draggable={false}
                                  className="absolute inset-0 w-full h-full object-cover opacity-85"
                                />
                              )}
                              <span
                                className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center ${
                                  track.artworkUrl
                                    ? 'bg-black/55 text-white'
                                    : ''
                                }`}
                              >
                                {isTrackLoading ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : isTrackPlaying ? (
                                  <Pause className="w-4 h-4 fill-current" />
                                ) : (
                                  <Play className="w-4 h-4 fill-current ml-0.5" />
                                )}
                              </span>
                            </button>

                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-extrabold truncate">
                                {track.title}
                              </p>
                              <p
                                className={`text-[11px] truncate ${
                                  isCurrent ? 'text-[#EFE6CE]' : 'text-[#5A7569]'
                                }`}
                              >
                                {track.artist} • {track.durationLabel}
                                {track.provider ? ` • ${track.provider}` : ''}
                              </p>
                              <div className="mt-1 flex items-center gap-1 flex-wrap">
                                {track.region && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold ${
                                      track.region === 'thai'
                                        ? isCurrent
                                          ? 'bg-rose-400/25 text-rose-100'
                                          : 'bg-[#FDF2F4] text-[#9D2B4C] border border-[#F0C9D4]'
                                        : isCurrent
                                          ? 'bg-white/15 text-white/90'
                                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                                    }`}
                                  >
                                    {track.region === 'thai' ? 'เพลงไทย' : 'สากล'}
                                  </span>
                                )}

                                {isNonCopyright ? (
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-extrabold ${
                                      track.licenseType === 'royalty-free'
                                        ? isCurrent
                                          ? 'bg-emerald-500/25 text-[#D8F3DC]'
                                          : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                        : isCurrent
                                          ? 'bg-[#D4AF37]/30 text-[#F6DE92]'
                                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                                    }`}
                                  >
                                    <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
                                    <span>
                                      {track.licenseCode || 'CC Verified'} • ไม่ติดลิขสิทธิ์
                                    </span>
                                  </span>
                                ) : (
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-extrabold ${
                                      isCurrent
                                        ? 'bg-sky-400/25 text-sky-100'
                                        : 'bg-sky-50 text-sky-800 border border-sky-200'
                                    }`}
                                  >
                                    <Music className="w-2.5 h-2.5 shrink-0" />
                                    <span>ลิขสิทธิ์ค่ายเพลง • พรีวิว 30 วิ</span>
                                  </span>
                                )}

                                {isTrackPlaying && (
                                  <span className="inline-flex items-center gap-0.5 text-[9.5px] font-extrabold text-[#D4AF37]">
                                    <Volume2 className="w-3 h-3" />
                                    <span>กำลังเล่น</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => toggleSavedTrackId(track.id)}
                              aria-label={
                                savedTrackIds.includes(track.id)
                                  ? `ยกเลิกบันทึกเพลง ${track.title}`
                                  : `บันทึกเพลง ${track.title}`
                              }
                              className={`w-8 h-8 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                                savedTrackIds.includes(track.id)
                                  ? 'bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]'
                                  : isCurrent
                                    ? 'bg-white/10 text-white/80 border-white/20 hover:bg-white/20'
                                    : 'bg-[#FDF2F4] text-[#5A7569] border-[#EED5DC] hover:text-[#1B4332]'
                              }`}
                            >
                              <Bookmark
                                className={`w-3.5 h-3.5 ${
                                  savedTrackIds.includes(track.id) ? 'fill-current' : ''
                                }`}
                              />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (screen === 'editor') {
                                  const isSameTrack = activeSlide?.musicTrack?.id === track.id;
                                  const nextStartSec = isSameTrack
                                    ? activeSlideAudioMix.musicStartSec
                                    : 0;
                                  updateActiveSlide((s) => ({
                                    ...s,
                                    musicTrack: track,
                                    durationMode: s.musicTrack ? s.durationMode : 'auto-music',
                                    audioMix: {
                                      ...normalizeAudioMix(s.audioMix),
                                      musicStartSec: nextStartSec,
                                    },
                                  }));
                                  void storyAudioEngine.playTrack(track, {
                                    loop: true,
                                    startMuted: false,
                                    volume: activeSlideAudioMix.musicVolumePct / 100,
                                    startAtSec: nextStartSec,
                                  });
                                } else {
                                  setPendingMusicForEntry(track);
                                  storyAudioEngine.stop();
                                }
                                setActiveTool(null);
                                showFlowNotice(
                                  `เลือกเพลง “${track.title}” (${
                                    track.isUserUploaded
                                      ? `เพลงเต็ม ${track.durationLabel}`
                                      : isNonCopyright
                                        ? `${track.licenseCode ?? 'CC'} ไม่ติดลิขสิทธิ์`
                                        : 'พรีวิว 30 วิ'
                                  }) แล้ว`
                                );
                              }}
                              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 cursor-pointer ${
                                isCurrent
                                  ? 'bg-[#D4AF37] text-white'
                                  : 'bg-[#1B4332] hover:bg-[#143527] text-[#F6DE92]'
                              }`}
                            >
                              {isCurrent ? 'ใช้อยู่' : 'เลือกเพลงนี้'}
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {!globalMusicLoading && displayedMusicTracks.length === 0 && (
                      <p className="py-6 text-center text-xs font-bold text-[#6B8578]">
                        ไม่พบเพลงที่ตรงกับคำค้นหา ลองสลับแท็บหมวดหมู่ (ทั้งหมด / เพลงไทย / เพลงสากล / อารมณ์/บรรยากาศ / ไม่ติดลิขสิทธิ์) หรือแตะแท็กแนวเพลงด้านบนค่ะ
                      </p>
                    )}
                  </div>
                </>
              )}

              {/* 2. STICKER TRAY */}
              {activeTool === 'sticker' && (
                <>
                  <p className="text-xs font-semibold text-[#5A7569]">
                    แตะสติกเกอร์เพื่อวางบนสตอรี่ แล้วลากจัดตำแหน่งได้อย่างอิสระบนพรีวิว
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {STORY_STICKER_CATALOG.map((stk) => (
                      <button
                        key={stk.id}
                        type="button"
                        onClick={() => {
                          handleAddSticker(stk.text);
                          setActiveTool(null);
                        }}
                        className="min-h-[58px] px-2 py-2.5 rounded-2xl bg-white hover:bg-[#FFF7F8] border border-[#EED5DC] hover:border-[#D4AF37] flex flex-col items-center justify-center gap-0.5 shadow-xs cursor-pointer transition-transform active:scale-95"
                      >
                        <span className="text-sm sm:text-base font-extrabold text-[#1B4332]">
                          {stk.text}
                        </span>
                        <span className="text-[10px] font-semibold text-[#6B8578]">
                          {stk.category}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {/* 3. TEXT OVERLAY TOOL */}
              {activeTool === 'text' && (
                <form onSubmit={handleSaveTextOverlay} className="space-y-3">
                  <textarea
                    rows={3}
                    value={textDraft}
                    onChange={(e) => setTextDraft(e.target.value)}
                    placeholder="พิมพ์ข้อความที่ต้องการวางบนสตอรี่..."
                    autoFocus
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-[#E6CCD2] text-sm font-bold text-[#1B4332] focus:outline-none focus:border-[#D4AF37] resize-none"
                  />

                  <div>
                    <p className="text-xs font-extrabold text-[#1B4332] mb-2">
                      สไตล์ข้อความและสีพื้นหลัง
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {TEXT_STYLE_CHOICES.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setTextStyleVariant(st.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border-2 cursor-pointer ${
                            textStyleVariant === st.id
                              ? 'border-[#1877F2] scale-105'
                              : 'border-transparent'
                          } ${
                            st.id === 'transparent'
                              ? 'bg-[#1B4332] text-white'
                              : st.previewClass
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={!textDraft.trim()}
                    className="w-full min-h-[44px] rounded-xl bg-[#1B4332] hover:bg-[#143527] text-sm font-extrabold text-[#F6DE92] disabled:opacity-45 cursor-pointer"
                  >
                    {editingOverlayId ? 'บันทึกการแก้ไขข้อความ' : 'วางข้อความลงบนสตอรี่'}
                  </button>
                </form>
              )}

              {/* 4. MENTION (@) TOOL */}
              {activeTool === 'mention' && (
                <>
                  <div className="relative">
                    <AtSign className="w-4 h-4 text-[#6B8578] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={mentionSearch}
                      onChange={(e) => setMentionSearch(e.target.value)}
                      placeholder="ค้นหาชื่อเพื่อนหรือพิมพ์ @ชื่อผู้ใช้..."
                      className="w-full min-h-[42px] pl-10 pr-4 rounded-xl bg-white border border-[#E6CCD2] text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>

                  {mentionSearch.trim() && (
                    <button
                      type="button"
                      onClick={() => handleAddMention(mentionSearch.trim())}
                      className="w-full py-2.5 px-3 rounded-xl bg-[#1B4332] text-[#F6DE92] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>
                        แท็ก “
                        {mentionSearch.trim().startsWith('@')
                          ? mentionSearch.trim()
                          : `@${mentionSearch.trim()}`}
                        ” ลงสตอรี่
                      </span>
                    </button>
                  )}

                  <div className="space-y-1.5">
                    {filteredMentionUsers.map((member) => (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => handleAddMention(member.handle)}
                        className="w-full p-2.5 rounded-2xl bg-white hover:bg-[#FFF7F8] border border-[#EED5DC] flex items-center justify-between gap-2.5 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FeedPersonAvatar
                            variant={member.avatar}
                            name={member.name}
                            sizeClass="w-9 h-9"
                          />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-extrabold text-[#1B4332] truncate">
                              {member.name}
                            </p>
                            <p className="text-[11px] font-semibold text-[#5A7569] truncate">
                              {member.handle}
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-[#FDF2F4] text-[11px] font-extrabold text-[#1B4332] border border-[#E6CCD2]">
                          แท็ก
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {/* 5. LINK ATTACHMENT TOOL */}
              {activeTool === 'link' && (
                <form onSubmit={handleSaveLinkAttachment} className="space-y-3">
                  <div>
                    <label className="block text-xs font-extrabold text-[#1B4332] mb-1.5">
                      URL ลิงก์ปลายทาง
                    </label>
                    <input
                      type="text"
                      value={linkUrlDraft}
                      onChange={(e) => setLinkUrlDraft(e.target.value)}
                      placeholder="เช่น https://popsocial.unisociety.app"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-white border border-[#E6CCD2] text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold text-[#1B4332] mb-1.5">
                      ข้อความบนป้ายลิงก์ (ไม่บังคับ)
                    </label>
                    <input
                      type="text"
                      value={linkLabelDraft}
                      onChange={(e) => setLinkLabelDraft(e.target.value)}
                      placeholder="เช่น ดูรายละเอียดเพิ่มเติม"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-white border border-[#E6CCD2] text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    {activeSlide?.linkAttachment && (
                      <button
                        type="button"
                        onClick={() => {
                          updateActiveSlide((s) => ({ ...s, linkAttachment: undefined }));
                          setLinkUrlDraft('');
                          setLinkLabelDraft('');
                          setActiveTool(null);
                          showFlowNotice('ลบลิงก์ออกจากสตอรี่แล้ว');
                        }}
                        className="min-h-[44px] px-4 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-extrabold text-rose-700 cursor-pointer"
                      >
                        ลบลิงก์
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={!linkUrlDraft.trim()}
                      className="flex-1 min-h-[44px] rounded-xl bg-[#1B4332] hover:bg-[#143527] text-sm font-extrabold text-[#F6DE92] disabled:opacity-45 cursor-pointer"
                    >
                      บันทึกลิงก์ลงสตอรี่
                    </button>
                  </div>
                </form>
              )}

              {/* 6. STORY PRIVACY SETTINGS */}
              {activeTool === 'privacy' && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-[#5A7569]">
                    เลือกว่าใครสามารถมองเห็นสตอรี่นี้บน PopSocial ได้บ้าง
                  </p>
                  {(
                    [
                      {
                        id: 'public' as const,
                        title: 'สาธารณะ',
                        desc: 'ทุกคนบน PopSocial สามารถเห็นสตอรี่ของคุณได้',
                        icon: Globe,
                      },
                      {
                        id: 'friends' as const,
                        title: 'เพื่อน',
                        desc: 'เฉพาะเพื่อนและผู้ติดตามที่คุณเชื่อมต่อไว้เท่านั้น',
                        icon: Users,
                      },
                      {
                        id: 'custom' as const,
                        title: 'กำหนดเอง',
                        desc: 'เลือกเฉพาะรายชื่อเพื่อนที่คุณต้องการให้เห็นสตอรี่นี้',
                        icon: SlidersHorizontal,
                      },
                    ] as const
                  ).map((opt) => {
                    const IconC = opt.icon;
                    const selected = privacy === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPrivacy(opt.id)}
                        className={`w-full p-3 rounded-2xl border-2 text-left flex items-center justify-between gap-3 cursor-pointer ${
                          selected
                            ? 'bg-[#1B4332] text-white border-[#D4AF37]'
                            : 'bg-white text-[#1B4332] border-[#EED5DC] hover:border-[#D4AF37]/60'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                              selected
                                ? 'bg-[#D4AF37] text-white'
                                : 'bg-[#FDF2F4] text-[#1B4332]'
                            }`}
                          >
                            <IconC className="w-5 h-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold">{opt.title}</p>
                            <p
                              className={`text-[11.5px] ${
                                selected ? 'text-[#EFE6CE]' : 'text-[#5A7569]'
                              }`}
                            >
                              {opt.desc}
                            </p>
                          </div>
                        </div>
                        {selected && <Check className="w-5 h-5 text-[#F6DE92] shrink-0" />}
                      </button>
                    );
                  })}

                  {privacy === 'custom' && (
                    <div className="p-3 rounded-2xl bg-white border border-[#EED5DC] space-y-2">
                      <p className="text-xs font-extrabold text-[#1B4332]">
                        เลือกเพื่อนที่สามารถดูสตอรี่นี้ ({customAudienceNames.length} คน)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {STORY_COMMUNITY_USERS.map((member) => {
                          const included = customAudienceNames.includes(member.name);
                          return (
                            <button
                              key={member.id}
                              type="button"
                              onClick={() =>
                                setCustomAudienceNames((prev) =>
                                  prev.includes(member.name)
                                    ? prev.filter((n) => n !== member.name)
                                    : [...prev, member.name]
                                )
                              }
                              className={`px-2.5 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                                included
                                  ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37]'
                                  : 'bg-[#FDF2F4] text-[#1B4332] border-[#E6CCD2]'
                              }`}
                            >
                              {included ? '✓ ' : '+ '}
                              {member.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTool(null);
                      showFlowNotice(
                        `ตั้งค่าความเป็นส่วนตัวเป็น “${getStoryPrivacyLabel(privacy)}” แล้ว`
                      );
                    }}
                    className="w-full min-h-[42px] rounded-xl bg-[#1B4332] hover:bg-[#143527] text-sm font-extrabold text-[#F6DE92] cursor-pointer"
                  >
                    บันทึกความเป็นส่วนตัว
                  </button>
                </div>
              )}

              {/* 7. STORY SHARING & INTERACTION TOGGLE */}
              {activeTool === 'interaction' && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-[#5A7569]">
                    ควบคุมว่าผู้ชมสามารถตอบกลับ ส่งความรู้สึก หรือแชร์สตอรี่นี้ต่อได้หรือไม่
                  </p>

                  <div className="p-3.5 rounded-2xl bg-white border border-[#EED5DC] flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-extrabold text-[#1B4332]">
                        อนุญาตการแชร์และการตอบกลับสตอรี่
                      </p>
                      <p className="text-xs text-[#5A7569] mt-0.5">
                        สถานะปัจจุบัน:{' '}
                        <span className="font-extrabold text-[#1B4332]">
                          {allowInteraction ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAllowInteraction((prev) => !prev)}
                      className={`min-h-[38px] px-4 rounded-full text-xs font-extrabold cursor-pointer transition-colors ${
                        allowInteraction
                          ? 'bg-[#1B4332] text-[#F6DE92]'
                          : 'bg-[#EED5DC] text-[#5A7569]'
                      }`}
                    >
                      {allowInteraction ? 'เปิด' : 'ปิด'}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTool(null);
                      showFlowNotice(
                        allowInteraction
                          ? 'เปิดอนุญาตการแชร์และโต้ตอบสตอรี่แล้ว'
                          : 'ปิดการแชร์และตอบกลับสำหรับสตอรี่นี้แล้ว'
                      );
                    }}
                    className="w-full min-h-[42px] rounded-xl bg-[#1B4332] hover:bg-[#143527] text-sm font-extrabold text-[#F6DE92] cursor-pointer"
                  >
                    ยืนยันการตั้งค่า
                  </button>
                </div>
              )}

              {/* 8. STORY DURATION SELECTOR */}
              {activeTool === 'duration' && activeSlide && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-[#5A7569]">
                    กำหนดความยาวในการแสดงผลของสตอรี่นี้ เพื่อให้ผู้ชมรับชมและฟังเพลงได้อย่างเต็มอิ่มก่อนเปลี่ยนไปสตอรี่ถัดไป
                  </p>

                  <div className="space-y-2">
                    {STORY_DURATION_PRESETS.map((opt) => {
                      const selected = activeSlide.durationMode === opt.id;
                      const autoSub =
                        opt.id === 'auto-music'
                          ? activeSlide.musicTrack
                            ? `เล่นต่อเนื่องตามความยาวเพลง “${activeSlide.musicTrack.title}” (${activeSlide.musicTrack.durationLabel})`
                            : 'หากยังไม่ได้เลือกเพลง จะเล่นนาน 45 วินาทีโดยอัตโนมัติ'
                          : `แสดงสตอรี่นาน ${opt.label} พร้อมซิงก์แถบเวลาด้านบน`;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            updateActiveSlide((s) => ({ ...s, durationMode: opt.id }));
                            setActiveTool(null);
                            showFlowNotice(
                              opt.id === 'auto-music'
                                ? 'ตั้งระยะเวลาสตอรี่เป็น “เล่นยาวตามเพลง” แล้ว'
                                : `ตั้งระยะเวลาสตอรี่เป็น ${opt.label} แล้ว`
                            );
                          }}
                          className={`w-full p-3 rounded-2xl border-2 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                            selected
                              ? 'bg-[#1B4332] text-white border-[#D4AF37]'
                              : 'bg-white text-[#1B4332] border-[#EED5DC] hover:border-[#D4AF37]/60'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold flex items-center gap-1.5">
                              <Clock className="w-4 h-4 shrink-0 text-[#D4AF37]" />
                              <span>{opt.label}</span>
                            </p>
                            <p
                              className={`text-[11px] mt-0.5 truncate ${
                                selected ? 'text-[#EFE6CE]' : 'text-[#5A7569]'
                              }`}
                            >
                              {autoSub}
                            </p>
                          </div>
                          {selected && <Check className="w-5 h-5 text-[#F6DE92] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
