import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Globe,
  Infinity as InfinityIcon,
  Link2,
  MoreHorizontal,
  Music,
  Pause,
  Play,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FeedPersonAvatar } from './FeedArtwork';
import { STORY_GRADIENT_CLASSES, VerticalSceneArtwork } from './StoriesClipsArtwork';
import {
  STORY_MUSIC_CATALOG,
  formatSecondsMmSs,
  getStoryEffectFilterClass,
  getStoryEffectOverlayTintClass,
  getStoryOverlayPositionClass,
  getStoryPrivacyLabel,
  getStoryVideoCropFrameClass,
  getStoryVideoTransformClass,
  resolveStoryDurationSec,
  type FeedStoryItem,
  type StoryOverlayItem,
  type StoryPrivacyLevel,
} from './storiesAndClipsData';
import {
  applyVideoManualAudioMix,
  normalizeAudioMix,
  storyAudioEngine,
  type StoryAudioState,
} from '../../utils/storyMusicEngine';
import { formatThaiRelativeTime } from '../../utils/relativeTime';

const getViewerOverlayStyleClass = (item: StoryOverlayItem): string => {
  if (item.kind === 'sticker') {
    return 'px-3.5 py-1.5 rounded-2xl bg-white/92 text-[#1B4332] border border-[#D4AF37]/70 text-sm sm:text-base font-extrabold shadow-lg';
  }
  if (item.kind === 'mention') {
    return 'px-3 py-1 rounded-full bg-gradient-to-r from-[#1B4332]/92 to-[#275D46]/92 text-[#F6DE92] border border-[#D4AF37] text-xs sm:text-sm font-extrabold shadow-lg';
  }
  switch (item.styleVariant) {
    case 'white':
      return 'px-3.5 py-2 rounded-2xl bg-white/95 text-[#1B4332] text-sm sm:text-base font-extrabold shadow-md max-w-[260px] text-center whitespace-pre-wrap';
    case 'gold':
      return 'px-3.5 py-2 rounded-2xl bg-[#D4AF37]/95 text-white text-sm sm:text-base font-extrabold shadow-md max-w-[260px] text-center whitespace-pre-wrap';
    case 'rose':
      return 'px-3.5 py-2 rounded-2xl bg-[#FDF2F4]/95 text-[#1B4332] border border-[#E5B8C4] text-sm sm:text-base font-extrabold max-w-[260px] text-center whitespace-pre-wrap';
    case 'transparent':
      return 'px-3.5 py-2 rounded-2xl bg-transparent text-white text-base sm:text-lg font-extrabold drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] max-w-[260px] text-center whitespace-pre-wrap';
    default:
      return 'px-3.5 py-2 rounded-2xl bg-[#1B4332]/90 text-[#F6DE92] border border-[#D4AF37]/70 text-sm sm:text-base font-extrabold shadow-md max-w-[260px] text-center whitespace-pre-wrap';
  }
};

interface StoryViewerModalProps {
  stories: FeedStoryItem[];
  initialIndex: number;
  onClose: () => void;
  onMarkSeen: (storyId: string) => void;
  onDeleteStory?: (storyId: string) => void;
  onArchiveStory?: (storyId: string) => void;
  onUpdateStoryPrivacy?: (storyId: string, privacy: StoryPrivacyLevel) => void;
  isArchiveMode?: boolean;
}

const QUICK_REACTIONS = ['❤️', '😍', '😂', '👏', '🔥'] as const;

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  stories,
  initialIndex,
  onClose,
  onMarkSeen,
  onDeleteStory,
  onArchiveStory,
  onUpdateStoryPrivacy,
  isArchiveMode = false,
}) => {
  const [currentIndex, setCurrentIndex] = useState(() =>
    Math.max(0, Math.min(initialIndex, Math.max(0, stories.length - 1)))
  );
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyFocused, setReplyFocused] = useState(false);
  const [manageMenuOpen, setManageMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const [audioState, setAudioState] = useState<StoryAudioState>(() => storyAudioEngine.getState());

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Clamp index cleanly if a story is deleted/archived while viewing
  const safeIndex = Math.max(0, Math.min(currentIndex, Math.max(0, stories.length - 1)));
  const currentStory = stories[safeIndex];
  const currentAudioMix = normalizeAudioMix(currentStory?.audioMix);

  const handleCloseClean = useCallback(() => {
    storyAudioEngine.stop();
    onClose();
  }, [onClose]);

  const isAutoMusicMode =
    Boolean(currentStory?.musicTrack) &&
    (currentStory?.durationMode === 'auto-music' || !currentStory?.durationMode);

  const isRealAudioSynced =
    isAutoMusicMode &&
    Boolean(currentStory?.musicTrack) &&
    audioState.trackId === currentStory?.musicTrack?.id &&
    !audioState.usingFallbackSynth &&
    audioState.durationSec > 1;

  const effectiveDurationSec = isRealAudioSynced
    ? audioState.durationSec
    : currentStory
      ? resolveStoryDurationSec(currentStory)
      : 45;
  const durationMs = Math.max(10_000, effectiveDurationSec * 1000);
  const isViewerPaused = paused || replyFocused || manageMenuOpen;

  const showFeedback = useCallback((msg: string) => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setFeedbackToast(msg);
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedbackToast(null);
      feedbackTimerRef.current = null;
    }, 2000);
  }, []);

  useEffect(() => {
    const unsub = storyAudioEngine.subscribe(setAudioState);
    return () => {
      unsub();
      storyAudioEngine.stop();
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  // Close gracefully if all stories in current list were deleted/archived
  useEffect(() => {
    if (stories.length === 0) {
      storyAudioEngine.stop();
      onClose();
    } else if (currentIndex > stories.length - 1) {
      setCurrentIndex(stories.length - 1);
      setProgress(0);
    }
  }, [stories.length, currentIndex, onClose]);

  // Mark story as seen whenever index changes
  useEffect(() => {
    if (currentStory) {
      onMarkSeen(currentStory.id);
    }
  }, [currentStory, onMarkSeen]);

  // Play real audible Story music track whenever viewing a story with music!
  useEffect(() => {
    const rawTrack = currentStory?.musicTrack;
    if (!rawTrack) {
      storyAudioEngine.stop();
      return;
    }
    const hydratedTrack = rawTrack.audioUrl
      ? rawTrack
      : (STORY_MUSIC_CATALOG.find((t) => t.id === rawTrack.id) ?? rawTrack);

    // In auto-music mode, let the full song play cleanly without looping so it finishes at 100%;
    // in fixed-duration mode, loop the song so audio never stops before the story timer ends!
    const shouldLoop = !isAutoMusicMode;
    void storyAudioEngine.playTrack(hydratedTrack, {
      loop: shouldLoop,
      startMuted: muted,
      volume: currentAudioMix.musicVolumePct / 100,
      startAtSec: currentAudioMix.musicStartSec,
    });
  }, [
    currentStory?.id,
    currentStory?.musicTrack?.id,
    isAutoMusicMode,
    currentAudioMix.musicVolumePct,
    currentAudioMix.musicStartSec,
  ]);

  // Sync Story music mute & pause/resume with viewer controls
  useEffect(() => {
    if (!currentStory?.musicTrack) return;
    storyAudioEngine.setMuted(muted);
  }, [muted, currentStory?.musicTrack]);

  useEffect(() => {
    if (!currentStory?.musicTrack) return;
    if (isViewerPaused) {
      storyAudioEngine.pause();
    } else if (storyAudioEngine.getState().trackId === currentStory.musicTrack.id) {
      void storyAudioEngine.resume();
    }
  }, [isViewerPaused, currentStory?.musicTrack]);

  const goNext = useCallback(() => {
    setManageMenuOpen(false);
    setConfirmDeleteOpen(false);
    if (safeIndex < stories.length - 1) {
      setCurrentIndex(safeIndex + 1);
      setProgress(0);
    } else {
      storyAudioEngine.stop();
      onClose();
    }
  }, [safeIndex, stories.length, onClose]);

  const goPrev = useCallback(() => {
    setManageMenuOpen(false);
    setConfirmDeleteOpen(false);
    if (safeIndex > 0) {
      setCurrentIndex(safeIndex - 1);
      setProgress(0);
    } else {
      setProgress(0);
    }
  }, [safeIndex]);

  // Sync progress bar directly with real audio playback when playing in auto-music mode!
  useEffect(() => {
    if (!isRealAudioSynced || isViewerPaused) return;
    const pct = Math.min(100, (audioState.currentTimeSec / Math.max(audioState.durationSec, 1)) * 100);
    setProgress(pct);
    if (!audioState.isPlaying && !audioState.isLoading && !audioState.blockedByAutoplay && pct >= 98.5) {
      setProgress(100);
    }
  }, [
    isRealAudioSynced,
    isViewerPaused,
    audioState.currentTimeSec,
    audioState.durationSec,
    audioState.isPlaying,
    audioState.isLoading,
    audioState.blockedByAutoplay,
  ]);

  // Smooth RAF auto-advance timer (used for fixed durations, silent stories, or synth fallback)
  useEffect(() => {
    if (!currentStory || isViewerPaused || isRealAudioSynced) return;

    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = now - lastTs;
      lastTs = now;
      setProgress((prev) => {
        const next = prev + (dt / durationMs) * 100;
        if (next >= 100) {
          return 100;
        }
        return next;
      });
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [currentStory, isViewerPaused, isRealAudioSynced, durationMs]);

  // Advance automatically once progress reaches 100
  useEffect(() => {
    if (progress >= 100) {
      goNext();
    }
  }, [progress, goNext]);

  // Sync video playback with pause/mute state + 100% manual original volume & Mute Original setting
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    applyVideoManualAudioMix(vid, currentAudioMix, muted);
    if (isViewerPaused) {
      vid.pause();
    } else {
      vid.play().catch(() => {});
    }
  }, [
    isViewerPaused,
    muted,
    safeIndex,
    currentStory?.id,
    currentAudioMix.originalVolumePct,
    currentAudioMix.muteOriginal,
  ]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (replyFocused && e.key !== 'Escape') return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        handleCloseClean();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        setPaused((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCloseClean, goNext, goPrev, replyFocused]);

  if (!currentStory) return null;

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const t = e.changedTouches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) goNext();
      else goPrev();
    } else if (dy > 95 && Math.abs(dy) > Math.abs(dx)) {
      handleCloseClean();
    }
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = replyText.trim();
    if (!cleaned) return;
    setReplyText('');
    setReplyFocused(false);
    showFeedback(`ส่งข้อความถึง ${currentStory.authorName} แล้ว`);
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-[#081711]/95 backdrop-blur-md flex items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`สตอรี่ของ ${currentStory.authorName}`}
      onClick={handleCloseClean}
    >
      {/* Desktop Left Navigation Arrow */}
      {safeIndex > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goPrev();
          }}
          aria-label="สตอรี่ก่อนหน้า"
          className="hidden sm:flex fixed left-4 lg:left-8 top-1/2 -translate-y-1/2 z-20 w-12 h-12 rounded-full bg-white/15 hover:bg-white/28 border border-[#D4AF37]/60 text-white items-center justify-center transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
      )}

      {/* Desktop Right Navigation Arrow */}
      {safeIndex < stories.length - 1 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goNext();
          }}
          aria-label="สตอรี่ถัดไป"
          className="hidden sm:flex fixed right-4 lg:right-8 top-1/2 -translate-y-1/2 z-20 w-12 h-12 rounded-full bg-white/15 hover:bg-white/28 border border-[#D4AF37]/60 text-white items-center justify-center transition-colors cursor-pointer"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      )}

      {/* Full-Screen / 9:16 Story Frame */}
      <div
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative w-full h-[100dvh] sm:h-[90dvh] sm:max-h-[820px] sm:max-w-[440px] sm:rounded-[28px] overflow-hidden bg-[#10291F] sm:border-2 sm:border-[#D4AF37]/75 shadow-2xl flex flex-col select-none"
      >
        {/* Background Media Layer (with applied visual effect, zoom/pan/crop & trimmed video playback) */}
        <div className="absolute inset-0 bg-gradient-to-br from-[#0B2119] via-[#143527] to-[#081711]">
          <div
            className={`w-full h-full flex items-center justify-center ${getStoryEffectFilterClass(
              currentStory.effectId
            )} ${
              currentStory.isBoomerang && currentStory.mediaKind !== 'video' ? 'animate-pulse' : ''
            }`}
          >
            {currentStory.mediaKind === 'image' && currentStory.mediaUrl ? (
              <img
                src={currentStory.mediaUrl}
                alt={currentStory.caption || `สตอรี่ของ ${currentStory.authorName}`}
                className="w-full h-full object-contain object-center block"
              />
            ) : currentStory.mediaKind === 'video' && currentStory.mediaUrl ? (
              <div className="w-full h-full flex items-center justify-center">
                <div
                  className={`flex items-center justify-center ${getStoryVideoCropFrameClass(
                    currentStory.videoCropAspect
                  )}`}
                >
                  <video
                    ref={videoRef}
                    src={currentStory.mediaUrl}
                    poster={currentStory.posterUrl}
                    autoPlay
                    playsInline
                    preload="metadata"
                    loop
                    muted={
                      muted ||
                      currentAudioMix.muteOriginal ||
                      currentAudioMix.originalVolumePct <= 0
                    }
                    onLoadedMetadata={(e) => {
                      applyVideoManualAudioMix(e.currentTarget, currentAudioMix, muted);
                      const start = currentStory.trimStartSec ?? 0;
                      if (start > 0 && Number.isFinite(start)) {
                        e.currentTarget.currentTime = start;
                      }
                    }}
                    onTimeUpdate={(e) => {
                      const start = currentStory.trimStartSec ?? 0;
                      const end = currentStory.trimEndSec;
                      if (
                        typeof end === 'number' &&
                        end > start + 0.5 &&
                        e.currentTarget.currentTime >= end
                      ) {
                        e.currentTarget.currentTime = start;
                        e.currentTarget.play().catch(() => {});
                      }
                    }}
                    className={`w-full h-full object-contain object-center block ${getStoryVideoTransformClass(
                      currentStory.mediaZoom ?? 1,
                      currentStory.panNormX ?? 0,
                      currentStory.panNormY ?? 0
                    )}`}
                  />
                </div>
              </div>
            ) : currentStory.mediaKind === 'video' && currentStory.posterUrl ? (
              <div className="w-full h-full flex items-center justify-center">
                <div
                  className={`flex items-center justify-center ${getStoryVideoCropFrameClass(
                    currentStory.videoCropAspect
                  )}`}
                >
                  <img
                    src={currentStory.posterUrl}
                    alt={currentStory.caption || `ตัวอย่างวิดีโอสตอรี่ของ ${currentStory.authorName}`}
                    className={`w-full h-full object-contain object-center block ${getStoryVideoTransformClass(
                      currentStory.mediaZoom ?? 1,
                      currentStory.panNormX ?? 0,
                      currentStory.panNormY ?? 0
                    )}`}
                  />
                </div>
              </div>
            ) : currentStory.mediaKind === 'text' ? (
              <div
                className={`w-full h-full flex items-center justify-center p-8 text-center ${
                  STORY_GRADIENT_CLASSES[currentStory.gradientId ?? 'emerald-gold']
                }`}
              >
                {(!currentStory.overlays || currentStory.overlays.length === 0) &&
                  currentStory.caption && (
                    <p className="text-2xl sm:text-3xl font-extrabold text-white leading-relaxed drop-shadow-md whitespace-pre-wrap">
                      {currentStory.caption}
                    </p>
                  )}
              </div>
            ) : (
              <VerticalSceneArtwork sceneId={currentStory.sceneId ?? 'ari-latte-pour'} />
            )}
          </div>

          {/* Effect Atmosphere Tint Layer (matches Story Editor 1:1) */}
          {getStoryEffectOverlayTintClass(currentStory.effectId) && (
            <div
              className={`absolute inset-0 pointer-events-none ${getStoryEffectOverlayTintClass(
                currentStory.effectId
              )}`}
              aria-hidden="true"
            />
          )}

          {/* Top & Bottom Contrast Scrims */}
          <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-black/75 via-black/30 to-transparent pointer-events-none" />
          <div className="absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-black/82 via-black/35 to-transparent pointer-events-none" />
        </div>

        {/* Rendered Story Overlays (Text, Stickers, @Mentions) */}
        {currentStory.overlays?.map((ov) => (
          <div
            key={ov.id}
            className={`absolute z-20 pointer-events-none ${getStoryOverlayPositionClass(
              ov.xPct,
              ov.yPct,
              ov.zone
            )}`}
          >
            <div className={getViewerOverlayStyleClass(ov)}>{ov.content}</div>
          </div>
        ))}

        {/* Rendered Link Attachment Pill */}
        {currentStory.linkAttachment && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                navigator.clipboard.writeText(currentStory.linkAttachment!.url).catch(() => {});
              }
              showFeedback(`คัดลอกลิงก์แล้ว: ${currentStory.linkAttachment!.url}`);
            }}
            className={`absolute z-30 px-3.5 py-1.5 rounded-full bg-white/95 hover:bg-white text-[#1B4332] border-2 border-[#D4AF37] shadow-lg inline-flex items-center gap-1.5 text-xs font-extrabold cursor-pointer ${getStoryOverlayPositionClass(
              currentStory.linkAttachment.xPct,
              currentStory.linkAttachment.yPct,
              currentStory.linkAttachment.zone
            )}`}
          >
            <Link2 className="w-3.5 h-3.5 text-[#1877F2] shrink-0" />
            <span className="max-w-[180px] truncate">{currentStory.linkAttachment.label}</span>
            <ExternalLink className="w-3 h-3 text-[#4C6B5D] shrink-0" />
          </button>
        )}

        {/* Interactive Left/Right Tap Zones (Facebook Story Tap Navigation) */}
        <div className="absolute inset-x-0 top-20 bottom-28 z-10 grid grid-cols-3">
          <button
            type="button"
            onClick={goPrev}
            aria-label="ย้อนกลับสตอรี่ก่อนหน้า"
            className="h-full w-full cursor-pointer focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setPaused((prev) => !prev)}
            aria-label={paused ? 'เล่นสตอรี่ต่อ' : 'หยุดสตอรี่ชั่วคราว'}
            className="h-full w-full cursor-pointer focus:outline-none"
          />
          <button
            type="button"
            onClick={goNext}
            aria-label="ข้ามไปสตอรี่ถัดไป"
            className="h-full w-full cursor-pointer focus:outline-none"
          />
        </div>

        {/* Top Progress Bars & Author Header */}
        <div className="relative z-20 pt-safe px-3.5 pt-3 space-y-3">
          {/* Segmented Progress Bars */}
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {stories.map((story, idx) => {
              const barPct =
                idx < safeIndex ? 100 : idx === safeIndex ? Math.min(100, progress) : 0;
              return (
                <svg
                  key={story.id}
                  viewBox="0 0 100 4"
                  preserveAspectRatio="none"
                  className="flex-1 h-1 rounded-full overflow-hidden"
                >
                  <rect width="100" height="4" fill="rgba(255,255,255,0.3)" />
                  <rect width={barPct} height="4" fill="#F5DC8E" />
                </svg>
              );
            })}
          </div>

          {/* Author Info + Playback Controls */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-[2px] rounded-full bg-gradient-to-br from-[#F6DE92] to-[#D4AF37] shrink-0">
                {currentStory.authorAvatarUrl ? (
                  <img
                    src={currentStory.authorAvatarUrl}
                    alt={currentStory.authorName}
                    className="w-9 h-9 rounded-full object-cover block"
                  />
                ) : (
                  <FeedPersonAvatar
                    variant={currentStory.authorAvatar}
                    name={currentStory.authorName}
                    sizeClass="w-9 h-9"
                  />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white leading-tight truncate drop-shadow-xs">
                  {currentStory.authorName}
                </p>
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#EFE6CE] leading-tight mt-0.5 flex-wrap">
                  <span>{formatThaiRelativeTime(currentStory.createdAt, Date.now())}</span>
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-black/35 text-[9.5px] font-bold text-white/90 tabular-nums">
                    <Clock className="w-2.5 h-2.5 text-[#F6DE92]" />
                    <span>
                      {formatSecondsMmSs((progress / 100) * effectiveDurationSec)} /{' '}
                      {formatSecondsMmSs(effectiveDurationSec)}
                    </span>
                  </span>
                  {currentStory.privacy && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-black/35 text-[10px] font-bold text-[#F6DE92]">
                      {currentStory.privacy === 'friends' ? (
                        <Users className="w-2.5 h-2.5" />
                      ) : currentStory.privacy === 'custom' ? (
                        <SlidersHorizontal className="w-2.5 h-2.5" />
                      ) : (
                        <Globe className="w-2.5 h-2.5" />
                      )}
                      <span>{getStoryPrivacyLabel(currentStory.privacy)}</span>
                    </span>
                  )}
                  {currentStory.isBoomerang && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#1B4332]/85 border border-[#D4AF37]/70 text-[10px] font-bold text-[#F6DE92]">
                      <InfinityIcon className="w-2.5 h-2.5" />
                      <span>บูมเมอแรง</span>
                    </span>
                  )}
                </div>
                {currentStory.musicTrack && (
                  <div className="mt-1 flex items-center gap-1.5 flex-wrap max-w-[235px]">
                    <p className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#F6DE92] truncate">
                      <Music className="w-3 h-3 shrink-0" />
                      <span className="truncate">
                        {currentStory.musicTrack.title} • {currentStory.musicTrack.artist}
                      </span>
                    </p>
                    {currentStory.musicTrack.licenseCode && (
                      <span
                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold ${
                          currentStory.musicTrack.licenseType === 'commercial-preview'
                            ? 'bg-sky-950/75 border border-sky-400/40 text-sky-200'
                            : 'bg-emerald-950/75 border border-emerald-400/40 text-[#B7F2CC]'
                        }`}
                      >
                        {currentStory.musicTrack.licenseType !== 'commercial-preview' && (
                          <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
                        )}
                        <span>{currentStory.musicTrack.licenseCode}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setPaused((prev) => !prev)}
                aria-label={paused ? 'เล่นสตอรี่' : 'หยุดสตอรี่ชั่วคราว'}
                className="w-9 h-9 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center cursor-pointer"
              >
                {paused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
              </button>

              {(currentStory.mediaKind === 'video' || Boolean(currentStory.musicTrack)) && (
                <button
                  type="button"
                  onClick={() => {
                    const nextMuted = !muted;
                    setMuted(nextMuted);
                    if (!nextMuted && audioState.blockedByAutoplay) {
                      void storyAudioEngine.resume();
                    }
                  }}
                  aria-label={muted ? 'เปิดเสียงสตอรี่' : 'ปิดเสียงสตอรี่'}
                  className="w-9 h-9 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center cursor-pointer"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
              )}

              {/* Own Story Management Menu Button (...) */}
              {currentStory.isOwn && (onDeleteStory || onArchiveStory || onUpdateStoryPrivacy) && (
                <button
                  type="button"
                  onClick={() => {
                    setManageMenuOpen((prev) => !prev);
                    setConfirmDeleteOpen(false);
                  }}
                  aria-label="จัดการสตอรี่ของฉัน"
                  title="จัดการและลบสตอรี่"
                  className="w-9 h-9 rounded-full bg-black/35 hover:bg-black/60 text-[#F6DE92] flex items-center justify-center cursor-pointer"
                >
                  <MoreHorizontal className="w-5 h-5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  storyAudioEngine.stop();
                  onClose();
                }}
                aria-label="ปิดสตอรี่กลับหน้าฟีด"
                className="w-9 h-9 rounded-full bg-black/35 hover:bg-black/60 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Own Story Management Popover Sheet */}
          {manageMenuOpen && currentStory.isOwn && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="mt-2 rounded-2xl bg-[#FDF2F4] text-[#1B4332] border-2 border-[#D4AF37]/80 shadow-2xl p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#EED5DC]">
                <span className="text-xs font-extrabold text-[#1B4332]">จัดการสตอรี่ของคุณ</span>
                <button
                  type="button"
                  onClick={() => {
                    setManageMenuOpen(false);
                    setConfirmDeleteOpen(false);
                  }}
                  aria-label="ปิดเมนูจัดการ"
                  className="w-6.5 h-6.5 rounded-full hover:bg-[#F3DDE2] flex items-center justify-center text-[#1B4332] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {onUpdateStoryPrivacy && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-[#5A7569]">เปลี่ยนความเป็นส่วนตัว</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'public' as const, label: 'สาธารณะ' },
                        { id: 'friends' as const, label: 'เพื่อน' },
                        { id: 'custom' as const, label: 'กำหนดเอง' },
                      ] as const
                    ).map((opt) => {
                      const active = (currentStory.privacy ?? 'public') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onUpdateStoryPrivacy(currentStory.id, opt.id);
                            setManageMenuOpen(false);
                            showFeedback(`เปลี่ยนความเป็นส่วนตัวเป็น “${opt.label}” แล้ว`);
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[11px] font-extrabold border inline-flex items-center justify-center gap-1 cursor-pointer ${
                            active
                              ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37]'
                              : 'bg-white text-[#1B4332] border-[#E6CCD2] hover:bg-[#FFF7F8]'
                          }`}
                        >
                          {active && <Check className="w-3 h-3 shrink-0" />}
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-1.5 pt-1">
                {!isArchiveMode && onArchiveStory && (
                  <button
                    type="button"
                    onClick={() => {
                      onArchiveStory(currentStory.id);
                      setManageMenuOpen(false);
                      showFeedback('เก็บสตอรี่เข้าคลังสตอรี่แล้ว');
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-white hover:bg-[#FFF7F8] border border-[#E6CCD2] text-xs font-extrabold text-[#1B4332] flex items-center gap-2 cursor-pointer"
                  >
                    <Archive className="w-4 h-4 text-[#B68E27] shrink-0" />
                    <span>เก็บเข้าคลังสตอรี่ตอนนี้</span>
                  </button>
                )}

                {onDeleteStory && !confirmDeleteOpen && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="w-full py-2 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-extrabold text-rose-700 flex items-center gap-2 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span>{isArchiveMode ? 'ลบออกจากคลังสตอรี่ถาวร' : 'ลบสตอรี่นี้'}</span>
                  </button>
                )}

                {onDeleteStory && confirmDeleteOpen && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-300 space-y-2">
                    <p className="text-[11.5px] font-extrabold text-rose-800">
                      ยืนยันการลบสตอรี่นี้ใช่หรือไม่?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteOpen(false)}
                        className="flex-1 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-bold text-[#1B4332] cursor-pointer"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          storyAudioEngine.stop();
                          onDeleteStory(currentStory.id);
                          setManageMenuOpen(false);
                          setConfirmDeleteOpen(false);
                        }}
                        className="flex-1 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-extrabold text-white cursor-pointer"
                      >
                        ยืนยันลบ
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 1-Tap Audio Unlock Pill if browser blocked autoplay before user gesture */}
        {audioState.blockedByAutoplay && currentStory.musicTrack && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMuted(false);
              void storyAudioEngine.resume();
            }}
            className="relative z-30 mt-3 mx-auto px-4 py-1.5 rounded-full bg-[#D4AF37] hover:bg-[#C39B28] text-xs font-extrabold text-white shadow-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>แตะเพื่อเปิดเสียงเพลง</span>
          </button>
        )}

        {/* Feedback Toast Pill */}
        {feedbackToast && (
          <div className="relative z-30 mt-3 mx-auto px-4 py-1.5 rounded-full bg-[#1B4332]/95 border border-[#D4AF37] text-xs font-bold text-[#F6DE92] shadow-lg">
            {feedbackToast}
          </div>
        )}

        {/* Bottom Caption + Quick Reactions + Reply Bar */}
        <div
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          className="relative z-20 mt-auto px-4 pb-safe pb-4 space-y-3"
        >
          {currentStory.caption &&
            currentStory.mediaKind !== 'text' &&
            (!currentStory.overlays || currentStory.overlays.length === 0) && (
              <p className="text-sm font-medium text-white leading-relaxed drop-shadow-md">
                {currentStory.caption}
              </p>
            )}

          {currentStory.allowInteraction === false ? (
            <p className="py-2.5 px-4 rounded-full bg-black/45 border border-white/20 text-center text-xs font-semibold text-white/80">
              ปิดการตอบกลับและการแชร์สำหรับสตอรี่นี้
            </p>
          ) : (
            <>
              {/* Quick Emoji Reaction Bar */}
              <div className="flex items-center justify-between gap-1.5">
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      showFeedback(`ส่งความรู้สึก ${emoji} ให้ ${currentStory.authorName} แล้ว`);
                    }}
                    aria-label={`ส่งความรู้สึก ${emoji}`}
                    className="flex-1 min-h-[42px] rounded-full bg-white/15 hover:bg-white/28 active:scale-95 text-lg flex items-center justify-center transition-transform cursor-pointer select-none touch-manipulation"
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              {/* Quick Reply Form */}
              <form onSubmit={handleSendReply} className="flex items-center gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onFocus={() => setReplyFocused(true)}
                  onBlur={() => setReplyFocused(false)}
                  placeholder={`ตอบกลับสตอรี่ของ ${currentStory.authorName}...`}
                  className="flex-1 min-h-[42px] px-4 rounded-full bg-white/15 hover:bg-white/20 focus:bg-white/25 border border-white/35 text-xs sm:text-sm text-white placeholder:text-white/75 focus:outline-none focus:border-[#F5DC8E]"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim()}
                  aria-label="ส่งข้อความตอบกลับสตอรี่"
                  className="w-10 h-10 rounded-full bg-[#D4AF37] hover:bg-[#C39B28] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-45"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
