import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crop,
  Film,
  Loader2,
  Move,
  Music2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Shuffle,
  Smile,
  Sparkles,
  Trash2,
  Type,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { FeedMediaItem, PhotoMotionConfig, PhotoMotionStyle } from '../../types/feed';
import {
  STORY_EFFECT_OPTIONS,
  STORY_STICKER_CATALOG,
  getStoryEffectFilterClass,
  getStoryEffectOverlayTintClass,
  getStoryOverlayPositionClass,
  getStoryVideoTransformClass,
  snapPercentToStep,
  type StoryCropAspect,
  type StoryEffectId,
  type StoryMusicTrack,
  type StoryOverlayItem,
} from './storiesAndClipsData';
import {
  DEFAULT_AUDIO_MIX,
  STANDARD_MUSIC_PREVIEW_DURATION_SEC,
  applyVideoManualAudioMix,
  createUploadedAudioTrack,
  normalizeAudioMix,
  parseDurationLabelSec,
  resolvePhotoMotionIntervalSec,
  storyAudioEngine,
  type AudioMixSettings,
  type StoryAudioState,
} from '../../utils/storyMusicEngine';
import { AudioMixControlPanel } from './AudioMixControlPanel';
import { FeedPostMusicPickerModal } from './FeedPostMusicPickerModal';
import { TranslucentMusicSegmentOverlay } from './TranslucentMusicSegmentOverlay';
import { enrichTrackWithYouTubeVideoId } from '../../utils/youtubeResolver';

export type FeedMediaEditorTab = 'frame' | 'sticker' | 'text' | 'music' | 'effect';

interface FeedPostMediaEditorModalProps {
  item?: FeedMediaItem;
  musicTrack?: StoryMusicTrack;
  audioMix?: AudioMixSettings;
  photoMotion?: PhotoMotionConfig;
  photoCount?: number;
  videoDurationSec?: number;
  initialTab?: FeedMediaEditorTab;
  onClose: () => void;
  onSave: (result: {
    updatedItem?: FeedMediaItem;
    musicTrack?: StoryMusicTrack;
    audioMix?: AudioMixSettings;
    photoMotion?: PhotoMotionConfig;
  }) => void;
}

const ASPECT_OPTIONS: Array<{ id: StoryCropAspect; label: string; short: string }> = [
  { id: 'free', label: 'เต็มเฟรม (อิสระ)', short: 'เต็มเฟรม' },
  { id: '9:16', label: '9:16 แนวตั้ง', short: '9:16' },
  { id: '4:5', label: '4:5 พอร์ตเทรต', short: '4:5' },
  { id: '1:1', label: '1:1 จัตุรัส', short: '1:1' },
  { id: '16:9', label: '16:9 แนวนอน', short: '16:9' },
];

const TEXT_STYLE_OPTIONS: Array<{
  id: NonNullable<StoryOverlayItem['styleVariant']>;
  label: string;
  chipClass: string;
}> = [
  {
    id: 'emerald',
    label: 'เขียวเข้ม',
    chipClass: 'bg-[#1B4332]/92 text-[#F8E7B5] border border-[#D4AF37]/80',
  },
  {
    id: 'white',
    label: 'ขาวเด่น',
    chipClass: 'bg-white/95 text-[#1B4332] border border-[#E6D1D6]',
  },
  {
    id: 'gold',
    label: 'ทองแชมเปญ',
    chipClass: 'bg-[#D4AF37]/95 text-[#143326] border border-[#FFF1C2]/80',
  },
  {
    id: 'rose',
    label: 'ชมพูพาสเทล',
    chipClass: 'bg-[#FDF2F4]/95 text-[#1B4332] border border-[#E6B8C3]',
  },
  {
    id: 'transparent',
    label: 'โปร่งใส',
    chipClass: 'bg-black/42 text-white border border-white/35 backdrop-blur-xs',
  },
];

export const getFeedTextOverlayBadgeClass = (
  variant?: StoryOverlayItem['styleVariant']
): string => {
  switch (variant) {
    case 'white':
      return 'bg-white/94 text-[#1B4332] border border-[#E6D1D6] shadow-md';
    case 'gold':
      return 'bg-[#D4AF37]/95 text-[#143326] border border-[#FFF0C2]/80 shadow-md';
    case 'rose':
      return 'bg-[#FDF2F4]/94 text-[#1B4332] border border-[#E4B7C2] shadow-md';
    case 'transparent':
      return 'bg-black/45 text-white border border-white/35 backdrop-blur-xs shadow-md';
    case 'emerald':
    default:
      return 'bg-[#1B4332]/92 text-[#F8E7B5] border border-[#D4AF37]/80 shadow-md';
  }
};

export const getFeedStageAspectClass = (aspect?: StoryCropAspect): string => {
  switch (aspect) {
    case '9:16':
      return 'aspect-[9/16] h-full max-h-[430px] max-w-full';
    case '4:5':
      return 'aspect-[4/5] h-full max-h-[430px] max-w-full';
    case '1:1':
      return 'aspect-square h-full max-h-[420px] max-w-full';
    case '16:9':
      return 'aspect-video w-full max-w-full max-h-[380px]';
    case 'free':
    default:
      return 'w-full h-full max-h-[430px] max-w-full';
  }
};

export const FeedPostMediaEditorModal: React.FC<FeedPostMediaEditorModalProps> = ({
  item,
  musicTrack,
  audioMix,
  photoMotion,
  photoCount = 1,
  videoDurationSec,
  initialTab = item ? 'frame' : 'music',
  onClose,
  onSave,
}) => {
  const hasMedia = Boolean(item);
  const [activeTab, setActiveTab] = useState<FeedMediaEditorTab>(
    hasMedia ? initialTab : 'music'
  );

  // Per-media Story-style state
  const [cropAspect, setCropAspect] = useState<StoryCropAspect>(item?.cropAspect ?? 'free');
  const [mediaZoom, setMediaZoom] = useState<number>(item?.mediaZoom ?? 1);
  const [panNormX, setPanNormX] = useState<number>(item?.panNormX ?? 0);
  const [panNormY, setPanNormY] = useState<number>(item?.panNormY ?? 0);
  const [effectId, setEffectId] = useState<StoryEffectId>(item?.effectId ?? 'original');
  const [overlays, setOverlays] = useState<StoryOverlayItem[]>(item?.overlays ?? []);

  // Text overlay form state
  const [textDraft, setTextDraft] = useState('');
  const [textStyle, setTextStyle] =
    useState<NonNullable<StoryOverlayItem['styleVariant']>>('emerald');
  const [editingOverlayId, setEditingOverlayId] = useState<string | null>(null);

  // Selected music + separated audio mix + Auto Photo-Beat Motion + full-size Music Selector overlay state
  const [selectedMusic, setSelectedMusic] = useState<StoryMusicTrack | undefined>(musicTrack);
  const [draftAudioMix, setDraftAudioMix] = useState<AudioMixSettings>(() =>
    normalizeAudioMix(audioMix ?? DEFAULT_AUDIO_MIX)
  );
  const [draftPhotoMotion, setDraftPhotoMotion] = useState<PhotoMotionConfig>(() =>
    photoMotion
      ? { ...photoMotion }
      : { enabled: false, style: 'auto-beat', shuffleOrder: false }
  );
  const [isUploadingMp3, setIsUploadingMp3] = useState(false);
  const [mp3Error, setMp3Error] = useState<string | null>(null);
  const mp3InputRef = useRef<HTMLInputElement | null>(null);
  const [fullMusicModalOpen, setFullMusicModalOpen] = useState(
    !hasMedia || initialTab === 'music'
  );
  const [audioState, setAudioState] = useState<StoryAudioState>(() => storyAudioEngine.getState());
  const [measuredVideoDurationSec, setMeasuredVideoDurationSec] = useState<number | undefined>(
    videoDurationSec
  );
  const effectiveVideoDurationSec = measuredVideoDurationSec ?? videoDurationSec;

  // Drag refs (2D text overlay drag + media pan drag)
  const stageFrameRef = useRef<HTMLDivElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const draggingOverlayIdRef = useRef<string | null>(null);
  const isPanningRef = useRef(false);
  const panStartRef = useRef<{
    clientX: number;
    clientY: number;
    basePanX: number;
    basePanY: number;
  } | null>(null);

  // Subscribe to unified audio engine and stop cleanly when modal unmounts
  useEffect(() => {
    const unsubscribe = storyAudioEngine.subscribe(setAudioState);
    return () => {
      unsubscribe();
      storyAudioEngine.stop();
    };
  }, []);

  // Escape key to close cleanly (respects open full-size music modal first)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (fullMusicModalOpen) return;
        storyAudioEngine.stop();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, fullMusicModalOpen]);

  // Apply 100% manual video original volume & Mute Original setting (zero auto-ducking)
  useEffect(() => {
    const vid = previewVideoRef.current;
    if (!vid || item?.kind !== 'video') return;
    applyVideoManualAudioMix(vid, draftAudioMix, false);
  }, [
    item?.kind,
    draftAudioMix.originalVolumePct,
    draftAudioMix.muteOriginal,
  ]);

  // Live sync background music volume while previewing inside the editor
  useEffect(() => {
    if (!selectedMusic) return;
    if (audioState.trackId === selectedMusic.id) {
      storyAudioEngine.setVolume(draftAudioMix.musicVolumePct / 100);
    }
  }, [selectedMusic, audioState.trackId, draftAudioMix.musicVolumePct]);

  const handleTogglePreviewTrack = (track: StoryMusicTrack) => {
    if (audioState.trackId === track.id && audioState.isPlaying) {
      storyAudioEngine.pause();
    } else if (audioState.trackId === track.id && !audioState.isPlaying && !audioState.isLoading) {
      storyAudioEngine.setVolume(draftAudioMix.musicVolumePct / 100);
      void storyAudioEngine.resume();
    } else {
      void storyAudioEngine.playTrack(track, {
        loop: true,
        volume: draftAudioMix.musicVolumePct / 100,
        startAtSec: draftAudioMix.musicStartSec,
      });
    }
  };

  const handleAddOrUpdateText = () => {
    const clean = textDraft.trim();
    if (!clean) return;

    if (editingOverlayId) {
      setOverlays((prev) =>
        prev.map((ov) =>
          ov.id === editingOverlayId
            ? { ...ov, content: clean, styleVariant: textStyle }
            : ov
        )
      );
      setEditingOverlayId(null);
      setTextDraft('');
      return;
    }

    const nextIndex = overlays.length;
    const yDefault = snapPercentToStep(25 + (nextIndex % 4) * 15, 15, 85);
    const newOverlay: StoryOverlayItem = {
      id: `feed-txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'text',
      content: clean,
      zone: 'middle-center',
      xPct: 50,
      yPct: yDefault,
      styleVariant: textStyle,
    };
    setOverlays((prev) => [...prev, newOverlay]);
    setTextDraft('');
  };

  const handleEditOverlay = (ov: StoryOverlayItem) => {
    setEditingOverlayId(ov.id);
    setTextDraft(ov.content);
    setTextStyle(ov.styleVariant ?? 'emerald');
    setActiveTab('text');
  };

  const handleDeleteOverlay = (id: string) => {
    setOverlays((prev) => prev.filter((ov) => ov.id !== id));
    if (editingOverlayId === id) {
      setEditingOverlayId(null);
      setTextDraft('');
    }
  };

  const handleAddStickerOverlay = (stickerText: string) => {
    const nextIndex = overlays.length;
    const yDefault = snapPercentToStep(28 + (nextIndex % 4) * 14, 15, 85);
    const newOverlay: StoryOverlayItem = {
      id: `feed-stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'sticker',
      content: stickerText,
      zone: 'middle-center',
      xPct: 50,
      yPct: yDefault,
      styleVariant: 'white',
    };
    setOverlays((prev) => [...prev, newOverlay]);
  };

  const handleUploadFullMp3 = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMp3Error(null);
    setIsUploadingMp3(true);
    try {
      const uploaded = await createUploadedAudioTrack(file);
      const nextMix: AudioMixSettings = {
        ...draftAudioMix,
        musicStartSec: 0,
        musicDurationMode: item?.kind === 'video' ? 'auto-video' : 'full',
        musicClipDurationSec: undefined,
      };
      setSelectedMusic(uploaded);
      setDraftAudioMix(nextMix);
      void storyAudioEngine.playTrack(uploaded, {
        loop: true,
        volume: Math.max(0.1, nextMix.musicVolumePct / 100),
        startAtSec: 0,
      });
    } catch (err) {
      setMp3Error(
        err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์เสียงนี้ได้ กรุณาลองไฟล์อื่น'
      );
    } finally {
      setIsUploadingMp3(false);
    }
  };

  const handleResetFraming = () => {
    setMediaZoom(1);
    setPanNormX(0);
    setPanNormY(0);
  };

  // Pointer drag handlers for 2D text overlays AND media pan
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!hasMedia) return;
    if (draggingOverlayIdRef.current) return;
    isPanningRef.current = true;
    panStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      basePanX: panNormX,
      basePanY: panNormY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleOverlayPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    overlayId: string
  ) => {
    e.stopPropagation();
    draggingOverlayIdRef.current = overlayId;
    if (stageFrameRef.current) {
      stageFrameRef.current.setPointerCapture(e.pointerId);
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const frameEl = stageFrameRef.current;
    if (!frameEl) return;
    const rect = frameEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    if (draggingOverlayIdRef.current) {
      const targetId = draggingOverlayIdRef.current;
      const rawX = ((e.clientX - rect.left) / rect.width) * 100;
      const rawY = ((e.clientY - rect.top) / rect.height) * 100;
      const nextX = snapPercentToStep(rawX, 10, 90);
      const nextY = snapPercentToStep(rawY, 15, 85);
      setOverlays((prev) =>
        prev.map((ov) =>
          ov.id === targetId ? { ...ov, xPct: nextX, yPct: nextY } : ov
        )
      );
      return;
    }

    if (isPanningRef.current && panStartRef.current) {
      const dx = (e.clientX - panStartRef.current.clientX) / rect.width;
      const dy = (e.clientY - panStartRef.current.clientY) / rect.height;
      const clampedX = Math.max(-0.35, Math.min(0.35, panStartRef.current.basePanX + dx));
      const clampedY = Math.max(-0.35, Math.min(0.35, panStartRef.current.basePanY + dy));
      setPanNormX(Number(clampedX.toFixed(2)));
      setPanNormY(Number(clampedY.toFixed(2)));
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingOverlayIdRef.current = null;
    isPanningRef.current = false;
    panStartRef.current = null;
    if (stageFrameRef.current && stageFrameRef.current.hasPointerCapture(e.pointerId)) {
      stageFrameRef.current.releasePointerCapture(e.pointerId);
    }
  };

  const handleSaveChanges = () => {
    storyAudioEngine.stop();
    const cleanMix = normalizeAudioMix(draftAudioMix);
    if (item) {
      const updatedItem: FeedMediaItem = {
        ...item,
        cropAspect,
        mediaZoom,
        panNormX,
        panNormY,
        effectId,
        overlays: overlays.length > 0 ? overlays : undefined,
      };
      onSave({
        updatedItem,
        musicTrack: selectedMusic,
        audioMix: cleanMix,
        photoMotion: item.kind === 'image' ? draftPhotoMotion : undefined,
      });
    } else {
      onSave({ musicTrack: selectedMusic, audioMix: cleanMix });
    }
  };

  const filterClass = useMemo(() => getStoryEffectFilterClass(effectId), [effectId]);
  const overlayTintClass = useMemo(() => getStoryEffectOverlayTintClass(effectId), [effectId]);
  const transformClass = useMemo(
    () => getStoryVideoTransformClass(mediaZoom, panNormX, panNormY),
    [mediaZoom, panNormX, panNormY]
  );

  const selectedTrackIsPlaying = Boolean(
    selectedMusic && audioState.trackId === selectedMusic.id && audioState.isPlaying
  );

  return (
    <div
      className="fixed inset-0 z-[60] bg-[#0B1E16]/82 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={hasMedia ? 'แต่งภาพ คลิป ข้อความ และเพลงประกอบโพสต์' : 'เลือกเพลงประกอบโพสต์'}
    >
      <div className="w-full max-w-4xl max-h-[94dvh] rounded-3xl bg-[#FFFDFD] border border-[#E5C9D0] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-[#1B4332] to-[#23533E] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/60 text-[#F5DC8E] flex items-center justify-center shrink-0">
              {hasMedia ? <Sparkles className="w-4 h-4" /> : <Music2 className="w-4 h-4" />}
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold truncate">
                {hasMedia
                  ? 'สตูดิโอแต่งสื่อโพสต์ (กรอบ • ข้อความ • เพลง • เอฟเฟ็กต์)'
                  : 'เลือกเพลงประกอบโพสต์ (เพลงไทย • สากล • ไม่ติดลิขสิทธิ์)'}
              </h3>
              <p className="text-[11px] text-[#E3EFE8] truncate">
                {hasMedia
                  ? 'ปรับกรอบและซูมแบบไม่ตัดหัว ลากวางข้อความได้อิสระ พร้อมเพลงประกอบจริง'
                  : 'ค้นหาเพลงไทย เพลงสากล หรือกรองเฉพาะเพลงไม่ติดลิขสิทธิ์ CC0 / CC BY'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              storyAudioEngine.stop();
              onClose();
            }}
            aria-label="ปิดสตูดิโอแต่งสื่อ"
            className="w-9 h-9 rounded-full bg-white/12 hover:bg-white/24 text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main Body */}
        <div
          className={`flex-1 min-h-0 overflow-y-auto ${
            hasMedia ? 'grid grid-cols-1 lg:grid-cols-12' : 'flex flex-col'
          }`}
        >
          {/* Hidden Full-Length MP3 Audio Input */}
          <input
            ref={mp3InputRef}
            type="file"
            accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac"
            onChange={(e) => void handleUploadFullMp3(e)}
            className="sr-only"
            aria-hidden="true"
            tabIndex={-1}
          />

          {/* Left / Top Live Media Stage (when editing a photo or video) */}
          {hasMedia && item && (
            <div className="lg:col-span-6 bg-[#0B1712] p-3.5 sm:p-5 flex flex-col items-center justify-between gap-3 border-b lg:border-b-0 lg:border-r border-[#E8D5DA]">
              {/* Top Facebook-Style "เพิ่มเพลง / ค้นพบคำแนะนำ" Translucent Pill Bar */}
              <div className="w-full flex items-center justify-between gap-2 min-h-[40px]">
                <button
                  type="button"
                  onClick={() => {
                    storyAudioEngine.stop();
                    setFullMusicModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/12 hover:bg-white/20 backdrop-blur-md border border-white/22 text-left text-white shadow-sm cursor-pointer transition-colors max-w-[74%]"
                >
                  <span className="w-7 h-7 rounded-full bg-white/14 text-[#F6DE92] flex items-center justify-center shrink-0">
                    <Music2 className="w-3.5 h-3.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[11.5px] font-extrabold leading-tight truncate">
                      {selectedMusic ? selectedMusic.title : 'เพิ่มเพลง'}
                    </span>
                    <span className="block text-[10px] text-white/75 leading-tight truncate">
                      {selectedMusic ? 'แตะเพื่อเปลี่ยนเพลงหรือเลือกจากคลัง' : 'ค้นพบคำแนะนำ'}
                    </span>
                  </span>
                </button>

                <span className="px-2.5 py-1 rounded-full bg-black/45 border border-white/15 text-[11px] font-bold text-[#F5DC8E] shrink-0">
                  {ASPECT_OPTIONS.find((a) => a.id === cropAspect)?.short ?? 'เต็มเฟรม'} •{' '}
                  {Math.round(mediaZoom * 100)}%
                </span>
              </div>

              {/* Aspect-Framed Full-Head-Safe Interactive Preview */}
              <div className="w-full flex-1 min-h-[270px] sm:min-h-[340px] flex items-center justify-center overflow-hidden">
                <div
                  ref={stageFrameRef}
                  onPointerDown={handleStagePointerDown}
                  onPointerMove={handleStagePointerMove}
                  onPointerUp={handleStagePointerUp}
                  onPointerCancel={handleStagePointerUp}
                  className={`relative flex items-center justify-center overflow-hidden rounded-2xl border border-[#D4AF37]/45 bg-[#0A1812] shadow-2xl select-none touch-none cursor-grab active:cursor-grabbing ${getFeedStageAspectClass(
                    cropAspect
                  )}`}
                >
                  {item.kind === 'video' && !item.url.startsWith('data:image/') ? (
                    <video
                      ref={previewVideoRef}
                      src={item.url}
                      poster={item.posterUrl}
                      controls
                      playsInline
                      preload="metadata"
                      muted={
                        draftAudioMix.muteOriginal || draftAudioMix.originalVolumePct <= 0
                      }
                      onLoadedMetadata={(e) => {
                        const el = e.currentTarget;
                        applyVideoManualAudioMix(el, draftAudioMix, false);
                        if (Number.isFinite(el.duration) && el.duration > 0) {
                          const realDur = Math.max(1, Math.floor(el.duration));
                          setMeasuredVideoDurationSec(realDur);
                          setDraftAudioMix((prev) =>
                            typeof prev.musicClipDurationSec === 'number' &&
                            prev.musicClipDurationSec > realDur
                              ? { ...prev, musicClipDurationSec: realDur }
                              : prev
                          );
                        }
                      }}
                      onPlay={() => {
                        if (selectedMusic) {
                          const maxDur =
                            effectiveVideoDurationSec && !selectedMusic.isUserUploaded
                              ? Math.min(STANDARD_MUSIC_PREVIEW_DURATION_SEC, effectiveVideoDurationSec)
                              : effectiveVideoDurationSec ?? STANDARD_MUSIC_PREVIEW_DURATION_SEC;
                          void storyAudioEngine.playTrack(selectedMusic, {
                            loop: false,
                            startMuted: false,
                            volume: Math.max(0.08, draftAudioMix.musicVolumePct / 100),
                            startAtSec: draftAudioMix.musicStartSec,
                            maxPlayDurationSec: maxDur,
                          });
                        }
                      }}
                      onPause={() => {
                        if (selectedMusic && storyAudioEngine.getState().trackId === selectedMusic.id) {
                          storyAudioEngine.pause();
                        }
                      }}
                      onEnded={() => {
                        if (selectedMusic) {
                          storyAudioEngine.pause();
                        }
                      }}
                      className={`w-full h-full max-w-full max-h-full object-contain object-center transition-transform duration-150 ${filterClass} ${transformClass}`}
                    />
                  ) : (
                    <img
                      src={item.posterUrl || item.url}
                      alt={item.fileName || 'ตัวอย่างสื่อสำหรับโพสต์'}
                      draggable={false}
                      className={`w-full h-full max-w-full max-h-full object-contain object-center transition-transform duration-150 ${filterClass} ${transformClass}`}
                    />
                  )}

                  {/* Effect Color Tint Layer */}
                  {overlayTintClass && (
                    <div
                      className={`absolute inset-0 pointer-events-none ${overlayTintClass}`}
                    />
                  )}

                  {/* Interactive 2D Draggable Text Overlays */}
                  {overlays.map((ov) => (
                    <div
                      key={ov.id}
                      onPointerDown={(e) => handleOverlayPointerDown(e, ov.id)}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleEditOverlay(ov);
                      }}
                      className={`absolute z-20 max-w-[84%] cursor-move select-none group ${getStoryOverlayPositionClass(
                        ov.xPct,
                        ov.yPct,
                        ov.zone
                      )}`}
                    >
                      <div
                        className={`relative px-3.5 py-1.5 rounded-2xl text-xs sm:text-sm font-bold text-center break-words leading-snug ${getFeedTextOverlayBadgeClass(
                          ov.styleVariant
                        )} ${
                          editingOverlayId === ov.id
                            ? 'ring-2 ring-[#D4AF37] ring-offset-1 ring-offset-black/40'
                            : ''
                        }`}
                      >
                        <span>{ov.content}</span>
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteOverlay(ov.id);
                          }}
                          aria-label={`ลบข้อความ ${ov.content}`}
                          className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[#B91C1C] text-white flex items-center justify-center shadow cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {/* Floating Translucent Glassmorphism Music Waveform & Start/End Trimmer Overlay */}
                  {selectedMusic && (
                    <div className="pointer-events-none absolute inset-x-2 bottom-2 z-30">
                      <TranslucentMusicSegmentOverlay
                        musicTrack={selectedMusic}
                        audioMix={draftAudioMix}
                        audioState={audioState}
                        hasVideoTrack={item.kind === 'video'}
                        videoDurationSec={effectiveVideoDurationSec}
                        onAudioMixChange={setDraftAudioMix}
                        onOpenMusicPicker={() => {
                          storyAudioEngine.stop();
                          setFullMusicModalOpen(true);
                        }}
                        onUploadMp3Click={() => mp3InputRef.current?.click()}
                        isUploadingMp3={isUploadingMp3}
                        onRemoveMusic={() => {
                          storyAudioEngine.stop();
                          setSelectedMusic(undefined);
                        }}
                        compact
                      />
                    </div>
                  )}
                </div>
              </div>

              {mp3Error && (
                <p
                  role="alert"
                  className="w-full text-[11px] font-bold text-rose-100 bg-rose-950/75 border border-rose-400/50 rounded-xl px-3 py-1.5"
                >
                  {mp3Error}
                </p>
              )}

              {/* Bottom Framing Protection Hint */}
              <div className="w-full flex items-center justify-between gap-2 text-[11px] text-[#DCE9E1]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#F0D27D] shrink-0" />
                  <span>โหมดรักษาสัดส่วนเต็มเฟรม (ป้องกันการตัดหัวอัตโนมัติ)</span>
                </span>
                {(mediaZoom !== 1 || panNormX !== 0 || panNormY !== 0) && (
                  <button
                    type="button"
                    onClick={handleResetFraming}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/12 hover:bg-white/20 text-[#F5DC8E] font-bold cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>รีเซ็ตกรอบ</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Right / Bottom Controls Panel */}
          <div
            className={`${
              hasMedia ? 'lg:col-span-6' : 'w-full'
            } flex flex-col min-h-0 bg-[#FFFDFD]`}
          >
            {/* Tool Tabs (when editing media) */}
            {hasMedia && (
              <div className="px-3.5 sm:px-4 pt-3 pb-2.5 border-b border-[#F0DCE1] bg-[#FDF2F4]/60 flex items-center gap-1.5 overflow-x-auto shrink-0 touch-scroll-x">
                {(
                  [
                    { id: 'frame', label: 'ครอบตัด', icon: Crop },
                    { id: 'sticker', label: 'สติกเกอร์', icon: Smile },
                    {
                      id: 'music',
                      label: selectedMusic ? 'เพลง ✓' : 'เพลง',
                      icon: Music2,
                    },
                    { id: 'effect', label: 'เอฟเฟ็กต์', icon: Sparkles },
                    {
                      id: 'text',
                      label: `ข้อความ${overlays.length ? ` (${overlays.length})` : ''}`,
                      icon: Type,
                    },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        if (tab.id === 'music') {
                          setActiveTab('music');
                        } else {
                          setActiveTab(tab.id);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                        active
                          ? 'bg-[#1B4332] text-[#F5DC8E] shadow-sm'
                          : 'bg-white text-[#1B4332] border border-[#EAD4DA] hover:bg-[#FDF2F4]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Tab Content */}
            <div className="p-4 sm:p-5 flex-1 overflow-y-auto space-y-4">
              {/* TAB 1: FRAME & ZOOM */}
              {hasMedia && activeTab === 'frame' && (
                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-extrabold text-[#1B4332] mb-2">
                      สัดส่วนกรอบสื่อ (Aspect Ratio)
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {ASPECT_OPTIONS.map((opt) => {
                        const isSelected = cropAspect === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setCropAspect(opt.id)}
                            className={`px-3 py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer text-left ${
                              isSelected
                                ? 'bg-[#1B4332] text-[#F5DC8E] border-[#1B4332] shadow-sm'
                                : 'bg-[#FFFDFD] text-[#1B4332] border-[#E8D2D8] hover:border-[#D4AF37]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Zoom Out / Zoom In Controls */}
                  <div className="p-3.5 rounded-2xl bg-[#FDF2F4]/75 border border-[#EED7DD] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#1B4332]">
                        ซูมเข้า / ซูมออก ({Math.round(mediaZoom * 100)}%)
                      </span>
                      <button
                        type="button"
                        onClick={handleResetFraming}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#D4AF37]/70 text-[#1B4332] hover:bg-[#FAF0F2] text-[11px] font-bold cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>พอดีกรอบ (ไม่ตัดหัว)</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setMediaZoom((z) => Number(Math.max(0.4, z - 0.1).toFixed(2)))
                        }
                        aria-label="ซูมออก"
                        className="w-8 h-8 rounded-full bg-white border border-[#E5CDD3] text-[#1B4332] flex items-center justify-center hover:bg-[#FAF0F2] cursor-pointer shrink-0"
                      >
                        <ZoomOut className="w-4 h-4" />
                      </button>
                      <input
                        type="range"
                        min={40}
                        max={250}
                        step={5}
                        value={Math.round(mediaZoom * 100)}
                        onChange={(e) => setMediaZoom(Number(e.target.value) / 100)}
                        aria-label="ปรับระดับการซูมภาพหรือคลิป"
                        className="flex-1 accent-[#1B4332] cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setMediaZoom((z) => Number(Math.min(2.5, z + 0.1).toFixed(2)))
                        }
                        aria-label="ซูมเข้า"
                        className="w-8 h-8 rounded-full bg-white border border-[#E5CDD3] text-[#1B4332] flex items-center justify-center hover:bg-[#FAF0F2] cursor-pointer shrink-0"
                      >
                        <ZoomIn className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-[11px] text-[#567064] leading-relaxed">
                      สามารถซูมออกได้ถึง 40% เพื่อให้เห็นภาพครบทั้งเฟรม หรือซูมเข้าพร้อมลากจัดตำแหน่งบนภาพด้านซ้ายโดยยึดขอบบนเป็นหลักเพื่อไม่ให้ตัดส่วนศีรษะ
                    </p>
                  </div>
                </div>
              )}

              {/* TAB 1.5: STICKERS TRAY */}
              {hasMedia && activeTab === 'sticker' && (
                <div className="space-y-3">
                  <p className="text-xs font-extrabold text-[#1B4332]">
                    แตะสติกเกอร์เพื่อวางบนภาพ/วิดีโอ แล้วลากวางตำแหน่งได้อิสระ
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {STORY_STICKER_CATALOG.map((stk) => (
                      <button
                        key={stk.id}
                        type="button"
                        onClick={() => handleAddStickerOverlay(stk.text)}
                        className="min-h-[56px] px-2 py-2 rounded-2xl bg-white hover:bg-[#FDF2F4] border border-[#EED5DC] hover:border-[#D4AF37] flex flex-col items-center justify-center gap-0.5 shadow-xs cursor-pointer transition-transform active:scale-95"
                      >
                        <span className="text-sm font-extrabold text-[#1B4332]">{stk.text}</span>
                        <span className="text-[10px] font-semibold text-[#6B8578]">
                          {stk.category}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 2: TEXT OVERLAYS */}
              {hasMedia && activeTab === 'text' && (
                <div className="space-y-4">
                  <div className="space-y-2.5">
                    <label
                      htmlFor="feed-media-overlay-input"
                      className="block text-xs font-extrabold text-[#1B4332]"
                    >
                      {editingOverlayId
                        ? 'แก้ไขข้อความที่เลือกบนสื่อ'
                        : 'พิมพ์ข้อความสำหรับวางบนรูปหรือวิดีโอ'}
                    </label>
                    <input
                      id="feed-media-overlay-input"
                      type="text"
                      value={textDraft}
                      onChange={(e) => setTextDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddOrUpdateText();
                        }
                      }}
                      maxLength={80}
                      placeholder="เช่น เช็กอินคาเฟ่อารีย์ ✨ หรือ แสงเย็นสวยมาก..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E6CFD5] text-sm text-[#1B4332] placeholder:text-[#8DA297] focus:outline-none focus:border-[#1B4332]"
                    />

                    {/* Style Variant Selector */}
                    <div>
                      <p className="text-[11px] font-bold text-[#527063] mb-1.5">
                        สไตล์ป้ายข้อความ
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {TEXT_STYLE_OPTIONS.map((st) => {
                          const active = textStyle === st.id;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => {
                                setTextStyle(st.id);
                                if (editingOverlayId) {
                                  setOverlays((prev) =>
                                    prev.map((ov) =>
                                      ov.id === editingOverlayId
                                        ? { ...ov, styleVariant: st.id }
                                        : ov
                                    )
                                  );
                                }
                              }}
                              className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                                st.chipClass
                              } ${active ? 'ring-2 ring-[#D4AF37] scale-[1.03]' : 'opacity-85 hover:opacity-100'}`}
                            >
                              {st.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleAddOrUpdateText}
                        disabled={!textDraft.trim()}
                        className="flex-1 py-2.5 px-4 rounded-xl bg-[#1B4332] hover:bg-[#143326] disabled:opacity-45 text-[#F5DC8E] text-xs font-extrabold cursor-pointer transition-colors"
                      >
                        {editingOverlayId ? 'บันทึกการแก้ไขข้อความ' : '+ เพิ่มข้อความลงบนสื่อ'}
                      </button>
                      {editingOverlayId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOverlayId(null);
                            setTextDraft('');
                          }}
                          className="px-3.5 py-2.5 rounded-xl bg-[#FDF2F4] border border-[#E8D2D8] text-xs font-bold text-[#1B4332] cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Active Placed Overlays List */}
                  <div className="space-y-2">
                    <p className="text-xs font-extrabold text-[#1B4332]">
                      ข้อความที่วางบนสื่อแล้ว ({overlays.length})
                    </p>
                    {overlays.length === 0 ? (
                      <div className="p-3.5 rounded-2xl bg-[#FDF2F4]/60 border border-dashed border-[#E6CFD5] text-xs text-[#647D71] text-center">
                        ยังไม่มีข้อความบนสื่อนี้ — พิมพ์ด้านบนแล้วกดเพิ่ม จากนั้นลากวางตำแหน่งบนภาพได้ทันที
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                        {overlays.map((ov) => (
                          <div
                            key={ov.id}
                            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                              editingOverlayId === ov.id
                                ? 'bg-[#FDF2F4] border-[#D4AF37]'
                                : 'bg-white border-[#EED9DE]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleEditOverlay(ov)}
                              className="flex-1 text-left font-bold text-[#1B4332] truncate cursor-pointer"
                            >
                              {ov.content}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteOverlay(ov.id)}
                              aria-label="ลบข้อความนี้"
                              className="p-1.5 rounded-lg text-[#991B1B] hover:bg-red-50 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: FULL-SIZE MUSIC PICKER LAUNCHER & ACTIVE SONG SUMMARY */}
              {activeTab === 'music' && (
                <div className="space-y-3.5">
                  {selectedMusic ? (
                    <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#1B4332] to-[#23533E] text-white space-y-3 shadow-sm">
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleTogglePreviewTrack(selectedMusic)}
                            aria-label={selectedTrackIsPlaying ? 'หยุดเพลง' : 'เล่นเพลง'}
                            className="w-10 h-10 rounded-full bg-[#D4AF37] text-[#143326] flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            {selectedTrackIsPlaying ? (
                              <Pause className="w-4 h-4 fill-current" />
                            ) : (
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-extrabold text-[#F8E7B5] truncate">
                              {selectedMusic.title}
                            </p>
                            <p className="text-[11px] text-white/80 truncate">
                              {selectedMusic.artist} • {selectedMusic.durationLabel}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            storyAudioEngine.stop();
                            setSelectedMusic(undefined);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-white/12 hover:bg-white/22 text-[11px] font-bold text-white cursor-pointer shrink-0"
                        >
                          เอาเพลงออก
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-[#FDF2F4]/75 border border-dashed border-[#E6CFD5] text-center text-xs text-[#567064]">
                      ยังไม่ได้เลือกเพลงประกอบสำหรับโพสต์นี้
                    </div>
                  )}

                  {(selectedMusic || item?.kind === 'video') && (
                    <AudioMixControlPanel
                      value={draftAudioMix}
                      onChange={setDraftAudioMix}
                      hasVideoTrack={item?.kind === 'video'}
                      musicTrack={selectedMusic}
                      videoDurationSec={effectiveVideoDurationSec}
                      compact
                      onStartOffsetChangeLive={(sec) => {
                        if (!selectedMusic) return;
                        if (audioState.trackId === selectedMusic.id) {
                          storyAudioEngine.setStartAtSec(sec, true);
                        } else {
                          void storyAudioEngine.playTrack(selectedMusic, {
                            loop: true,
                            volume: Math.max(0.08, draftAudioMix.musicVolumePct / 100),
                            startAtSec: sec,
                          });
                        }
                      }}
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      storyAudioEngine.stop();
                      setFullMusicModalOpen(true);
                    }}
                    className="w-full py-2.5 px-3.5 rounded-2xl bg-[#1B4332] hover:bg-[#143326] text-[#F5DC8E] border border-[#D4AF37]/70 text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
                  >
                    <Music2 className="w-4 h-4 shrink-0" />
                    <span>{selectedMusic ? 'เปลี่ยนเพลงจากคลัง' : 'เปิดคลังเพลงเต็มจอ'}</span>
                  </button>
                </div>
              )}

              {/* TAB 4: VISUAL EFFECTS + AUTO PHOTO-BEAT MOTION & MANUAL SPEED OVERRIDE */}
              {hasMedia && activeTab === 'effect' && (
                <div className="space-y-4">
                  <div className="space-y-2.5">
                    <p className="text-xs font-extrabold text-[#1B4332]">
                      โทนสีและเอฟเฟ็กต์ภาพ/วิดีโอสไตล์สตอรี่
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {STORY_EFFECT_OPTIONS.map((fx) => {
                        const active = effectId === fx.id;
                        return (
                          <button
                            key={fx.id}
                            type="button"
                            onClick={() => setEffectId(fx.id)}
                            className={`p-2.5 rounded-2xl border flex flex-col items-center gap-2 transition-all cursor-pointer ${
                              active
                                ? 'bg-[#FDF2F4] border-[#1B4332] ring-2 ring-[#D4AF37]/60'
                                : 'bg-white border-[#EED9DE] hover:border-[#D4AF37]'
                            }`}
                          >
                            <span
                              className={`w-10 h-10 rounded-full border border-white/80 shadow-inner ${fx.swatchClass}`}
                            />
                            <span className="text-[11px] font-bold text-[#1B4332] text-center">
                              {fx.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Auto Photo-Beat Motion + Optional Manual Pace Override (for Photo Posts) */}
                  {item?.kind === 'image' && (() => {
                    const musicDurSec =
                      draftAudioMix.musicDurationMode === 'manual' &&
                      draftAudioMix.musicClipDurationSec
                        ? draftAudioMix.musicClipDurationSec
                        : selectedMusic?.durationSec ??
                          parseDurationLabelSec(selectedMusic?.durationLabel) ??
                          null;
                    const resolvedSec = resolvePhotoMotionIntervalSec(
                      Math.max(1, photoCount),
                      draftPhotoMotion.style,
                      musicDurSec,
                      draftPhotoMotion.secondsPerSlide
                    );
                    const presets: Array<{ id: PhotoMotionStyle; label: string }> = [
                      { id: 'auto-beat', label: 'ออโต้ตามเพลง' },
                      { id: 'cinematic-chill', label: 'ชิลล์ละมุน' },
                      { id: 'upbeat-pop', label: 'จังหวะสนุก' },
                      { id: 'shuffle-dynamic', label: 'สุ่มจังหวะ' },
                    ];

                    return (
                      <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#FFF9EC] via-[#FFFDFD] to-[#FDF2F4] border border-[#D4AF37]/65 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-8 h-8 rounded-xl bg-[#1B4332] text-[#F6DE92] flex items-center justify-center shrink-0">
                              <Film className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-[#1B4332] truncate">
                                จัดจังหวะ & เอฟเฟ็กต์สไลด์อัตโนมัติ (Auto / Manual)
                              </p>
                              <p className="text-[10.5px] text-[#557063] truncate">
                                {draftPhotoMotion.enabled
                                  ? `${photoCount} ภาพ • ${resolvedSec.toFixed(1)} วิ/ภาพ • รวม ~${Math.round(
                                      resolvedSec * Math.max(1, photoCount)
                                    )} วิ`
                                  : 'คำนวณจังหวะ + ใส่ซูม/แพนให้เข้ากับความยาวเพลงอัตโนมัติ'}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={draftPhotoMotion.enabled}
                            onClick={() =>
                              setDraftPhotoMotion((prev) => ({ ...prev, enabled: !prev.enabled }))
                            }
                            className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold border cursor-pointer shrink-0 ${
                              draftPhotoMotion.enabled
                                ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37]'
                                : 'bg-white text-[#1B4332] border-[#E5CDD3]'
                            }`}
                          >
                            {draftPhotoMotion.enabled ? 'เปิดอยู่' : 'เปิดใช้'}
                          </button>
                        </div>

                        {draftPhotoMotion.enabled && (
                          <div className="space-y-2.5 pt-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {presets.map((preset) => (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() =>
                                    setDraftPhotoMotion((prev) => ({
                                      ...prev,
                                      style: preset.id,
                                      secondsPerSlide: undefined,
                                      shuffleOrder:
                                        preset.id === 'shuffle-dynamic' ? true : prev.shuffleOrder,
                                    }))
                                  }
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                                    draftPhotoMotion.style === preset.id &&
                                    !draftPhotoMotion.secondsPerSlide
                                      ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37]'
                                      : 'bg-white text-[#1B4332] border-[#E5CDD3]'
                                  }`}
                                >
                                  {preset.label}
                                </button>
                              ))}
                              {photoCount > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftPhotoMotion((prev) => ({
                                      ...prev,
                                      shuffleOrder: !prev.shuffleOrder,
                                    }))
                                  }
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 cursor-pointer ${
                                    draftPhotoMotion.shuffleOrder
                                      ? 'bg-[#D4AF37] text-[#143326] border-[#B89228]'
                                      : 'bg-white text-[#526E61] border-[#E5CDD3]'
                                  }`}
                                >
                                  <Shuffle className="w-3 h-3" />
                                  <span>สุ่มลำดับ</span>
                                </button>
                              )}
                            </div>

                            {/* Optional Manual Seconds-Per-Slide Override */}
                            <div className="p-2.5 rounded-xl bg-white/90 border border-[#EED8DE] space-y-1">
                              <div className="flex items-center justify-between text-[11px] font-bold text-[#1B4332]">
                                <span>ปรับจังหวะเอง (Manual): {resolvedSec.toFixed(1)} วินาที/ภาพ</span>
                                {draftPhotoMotion.secondsPerSlide !== undefined && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDraftPhotoMotion((prev) => ({
                                        ...prev,
                                        secondsPerSlide: undefined,
                                      }))
                                    }
                                    className="text-[10px] font-extrabold text-[#B89228] hover:underline cursor-pointer"
                                  >
                                    กลับเป็นออโต้
                                  </button>
                                )}
                              </div>
                              <input
                                type="range"
                                min={1.5}
                                max={10}
                                step={0.5}
                                value={resolvedSec}
                                onChange={(e) =>
                                  setDraftPhotoMotion((prev) => ({
                                    ...prev,
                                    secondsPerSlide: Number(e.target.value),
                                  }))
                                }
                                aria-label="กำหนดความเร็วการเปลี่ยนภาพแบบกำหนดเอง"
                                className="w-full accent-[#1B4332] cursor-pointer"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            {/* Facebook-Style Circular Quick Bottom Dock (Matches Reference Screenshot 1!) */}
            {hasMedia ? (
              <div className="px-3 sm:px-4 py-2.5 border-t border-[#1D3E30]/15 bg-[#0F241B] text-white shrink-0">
                <div className="grid grid-cols-6 gap-1 items-center">
                  {(
                    [
                      { id: 'frame' as const, label: 'ครอบตัด', icon: Crop, active: activeTab === 'frame' },
                      {
                        id: 'sticker' as const,
                        label: 'สติกเกอร์',
                        icon: Smile,
                        active: activeTab === 'sticker' || overlays.some((o) => o.kind === 'sticker'),
                      },
                      {
                        id: 'music' as const,
                        label: 'เพลง',
                        icon: Music2,
                        active: activeTab === 'music' || Boolean(selectedMusic),
                      },
                      {
                        id: 'effect' as const,
                        label: 'เอฟเฟ็กต์',
                        icon: Sparkles,
                        active:
                          activeTab === 'effect' ||
                          effectId !== 'original' ||
                          draftPhotoMotion.enabled,
                      },
                      {
                        id: 'text' as const,
                        label: 'ข้อความ',
                        icon: Type,
                        active: activeTab === 'text' || overlays.some((o) => o.kind === 'text'),
                      },
                    ] as const
                  ).map((tool) => {
                    const ToolIcon = tool.icon;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => {
                          if (tool.id === 'music' && !selectedMusic) {
                            storyAudioEngine.stop();
                            setFullMusicModalOpen(true);
                            setActiveTab('music');
                          } else {
                            setActiveTab(tool.id);
                          }
                        }}
                        className="flex flex-col items-center justify-center gap-1 py-0.5 cursor-pointer group"
                      >
                        <span
                          className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                            tool.active
                              ? 'bg-[#D4AF37] text-[#143326] shadow-md scale-105'
                              : 'bg-white/14 text-white group-hover:bg-white/24'
                          }`}
                        >
                          <ToolIcon className="w-4.5 h-4.5" />
                        </span>
                        <span className="text-[10.5px] font-bold text-white/95 leading-none truncate">
                          {tool.label}
                        </span>
                      </button>
                    );
                  })}

                  {/* Circular Primary Done ("เรียบร้อย") Button */}
                  <button
                    type="button"
                    onClick={handleSaveChanges}
                    className="flex flex-col items-center justify-center gap-1 py-0.5 cursor-pointer group"
                  >
                    <span className="w-10 h-10 rounded-full bg-white hover:bg-[#F6DE92] text-[#143326] flex items-center justify-center shadow-md transition-transform group-active:scale-95">
                      <Check className="w-5 h-5 stroke-[2.6]" />
                    </span>
                    <span className="text-[10.5px] font-extrabold text-[#F6DE92] leading-none truncate">
                      เรียบร้อย
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="px-4 sm:px-5 py-3.5 border-t border-[#F0DCE1] bg-[#FFFDFD] flex items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    storyAudioEngine.stop();
                    onClose();
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#FDF2F4] hover:bg-[#F7E3E9] text-[#1B4332] text-xs sm:text-sm font-bold cursor-pointer"
                >
                  ยกเลิก
                </button>

                <button
                  type="button"
                  onClick={handleSaveChanges}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-[#F5DC8E] border border-[#D4AF37]/60 text-xs sm:text-sm font-extrabold shadow-sm cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>ใช้เพลงนี้ในโพสต์</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full-Size Story-Style Music Selector Modal when launched from inside Media Editor */}
      {fullMusicModalOpen && (
        <FeedPostMusicPickerModal
          selectedTrack={selectedMusic}
          audioMix={draftAudioMix}
          onAudioMixChange={setDraftAudioMix}
          hasVideoTrack={item?.kind === 'video'}
          videoDurationSec={effectiveVideoDurationSec}
          onSelectTrack={(track) => {
            const isSame = selectedMusic?.id === track.id;
            const nextMix: AudioMixSettings = isSame
              ? draftAudioMix
              : {
                  ...draftAudioMix,
                  musicStartSec: 0,
                  musicDurationMode:
                    item?.kind === 'video'
                      ? 'auto-video'
                      : track.isUserUploaded
                        ? 'full'
                        : 'manual',
                  musicClipDurationSec:
                    item?.kind === 'video' || track.isUserUploaded
                      ? undefined
                      : STANDARD_MUSIC_PREVIEW_DURATION_SEC,
                };
            setSelectedMusic(track);
            if (!track.youtubeVideoId) {
              void enrichTrackWithYouTubeVideoId(track).then((enriched) => {
                if (enriched.youtubeVideoId) {
                  setSelectedMusic((prev) =>
                    prev && prev.id === track.id
                      ? {
                          ...prev,
                          youtubeVideoId: enriched.youtubeVideoId,
                          youtubeUrl: enriched.youtubeUrl,
                        }
                      : prev
                  );
                }
              });
            }
            setDraftAudioMix(nextMix);
            setFullMusicModalOpen(false);
            if (!hasMedia) {
              onSave({ musicTrack: track, audioMix: nextMix });
            }
          }}
          onRemoveTrack={() => {
            setSelectedMusic(undefined);
            setFullMusicModalOpen(false);
            if (!hasMedia) {
              onSave({ musicTrack: undefined, audioMix: draftAudioMix });
            }
          }}
          onClose={() => {
            setFullMusicModalOpen(false);
            if (!hasMedia) {
              onClose();
            }
          }}
        />
      )}
    </div>
  );
};
