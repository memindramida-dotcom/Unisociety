import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clapperboard,
  Eye,
  Heart,
  Link2,
  Loader2,
  MessageCircle,
  Music2,
  Pause,
  Play,
  Plus,
  Send,
  Share2,
  Smile,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { UserIdentity } from '../../types/popsocial';
import { FeedPersonAvatar } from './FeedArtwork';
import { VerticalSceneArtwork } from './StoriesClipsArtwork';
import {
  STORY_MUSIC_CATALOG,
  extractYouTubeVideoId,
  formatThaiCompactCount,
  isInternalLibraryMusicTrack,
  parseDurationLabelToSec,
  type FeedPopClipItem,
  type StoryMusicTrack,
} from './storiesAndClipsData';
import { getCachedYouTubeVideoId } from '../../utils/youtubeResolver';
import { formatThaiRelativeTime } from '../../utils/relativeTime';
import {
  applyMobileInlineVideoAttributes,
  isMobileTouchDevice,
  markMobileAudioUnlocked,
  shouldStartMutedForMobileAutoplay,
} from '../../utils/mobileVideoPlayback';
import {
  getGlobalFeedMuted,
  setFeedInlineAutoplaySuspended,
  setGlobalFeedMuted,
  subscribeGlobalFeedMuted,
} from '../../utils/feedInlineAutoplay';
import {
  claimAudioForFloatingYouTube,
  claimGlobalMediaFocus,
  registerFloatingYouTubeCloseHandler,
  releaseGlobalMediaFocus,
  setModalMusicOwnerActive,
} from '../../utils/singleAudioManager';
import {
  isCloudVideoHydrationFailed,
  subscribeCloudVideoHydrationFailed,
} from '../../utils/localVideoStore';
import { useFloatingYouTube } from '../../context/FloatingYouTubeContext';
import {
  getContentLanguageOption,
  videoAudioDubEngine,
  type ContentLanguageCode,
  type VideoDubSnapshot,
} from '../../utils/contentTranslation';
import {
  PostTextTranslationBlock,
  VideoAudioLanguageControl,
  VideoTranslatedSubtitleBar,
  useTranslationPreferences,
} from './ContentTranslationControls';

interface PopClipsViewerModalProps {
  clips: FeedPopClipItem[];
  initialIndex: number;
  exploreMode?: boolean;
  user: UserIdentity;
  currentUserId?: string;
  onClose: () => void;
  onOpenCreateClip: () => void;
  onToggleLike: (clipId: string) => void;
  onToggleFollow: (clipId: string) => void;
  onToggleSave: (clipId: string) => void;
  onShareClip: (clipId: string) => void;
  onAddComment: (clipId: string, text: string) => void;
}

const CLIPS_QUICK_EMOJIS = ['❤️', '😂', '😮', '😍', '👏', '🔥', '👍', '🙌'] as const;

const CLIPS_QUICK_GIF_REACTIONS = [
  { id: 'clip-gif-fire', badge: 'GIF', text: '🔥 สุดปังมาก!' },
  { id: 'clip-gif-clap', badge: 'GIF', text: '👏 เก่งมากเลย!' },
  { id: 'clip-gif-love', badge: 'GIF', text: '❤️ น่ารักสุดๆ!' },
  { id: 'clip-gif-vibe', badge: 'GIF', text: '✨ ดีต่อใจมาก!' },
] as const;

const resolvePopClipMusicTrack = (clip: FeedPopClipItem): StoryMusicTrack | null => {
  const rawLabel = (clip.audioLabel || '').trim();
  if (!rawLabel) return null;
  if (/^(เสียงต้นฉบับ|original\s*(audio|sound)|เสียงจากคลิป)/i.test(rawLabel)) {
    return null;
  }
  const normalized = rawLabel.toLowerCase();
  const matched = STORY_MUSIC_CATALOG.find(
    (t) =>
      normalized.includes(t.title.toLowerCase()) ||
      (t.artist && normalized.includes(t.artist.toLowerCase()))
  );
  if (matched) return matched;

  const cleaned = rawLabel.replace(/^(เสียงเพลง|เพลง|music)\s*[:·•-]\s*/i, '').trim();
  if (!cleaned) return null;
  const embeddedUrlMatch = cleaned.match(
    /(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\/\S+/i
  );
  const directVideoId = embeddedUrlMatch ? extractYouTubeVideoId(embeddedUrlMatch[0]) : null;
  const labelWithoutUrl = embeddedUrlMatch
    ? cleaned.replace(embeddedUrlMatch[0], '').trim()
    : cleaned;
  const parts = labelWithoutUrl.split(/\s*(?:—|–|-|·|•|\bby\b)\s*/i).filter(Boolean);
  const title = parts[0] || labelWithoutUrl || 'YouTube Music';
  const artist = parts[1] || clip.authorName || 'PopSocial Music';
  const resolvedVideoId =
    directVideoId || getCachedYouTubeVideoId({ title, artist });
  return {
    id: `popclip-track-${clip.id}`,
    title,
    artist,
    mood: 'PopClips',
    durationLabel: clip.durationLabel || '1:00',
    audioUrl: '',
    youtubeVideoId: resolvedVideoId || undefined,
    youtubeUrl: resolvedVideoId
      ? `https://www.youtube.com/watch?v=${resolvedVideoId}`
      : undefined,
    licenseType: 'commercial-preview',
    licenseLabel: 'PopClips Audio',
    previewFreqHz: 261.63,
    melodyRatios: [1, 1.125, 1.25, 1.5],
  };
};

export const PopClipsViewerModal: React.FC<PopClipsViewerModalProps> = ({
  clips,
  initialIndex,
  exploreMode = false,
  user,
  currentUserId,
  onClose,
  onOpenCreateClip,
  onToggleLike,
  onToggleFollow,
  onToggleSave,
  onShareClip,
  onAddComment,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const clampedInitialIndex = Math.max(0, Math.min(initialIndex, Math.max(0, clips.length - 1)));
  const [activeIndex, setActiveIndex] = useState<number>(clampedInitialIndex);
  const [muted, setMuted] = useState<boolean>(() => getGlobalFeedMuted());
  const [audioAutoMuted, setAudioAutoMuted] = useState<boolean>(() =>
    !getGlobalFeedMuted() && shouldStartMutedForMobileAutoplay()
  );
  const [, setCloudFailTick] = useState(0);
  const [pausedMap, setPausedMap] = useState<Record<string, boolean>>({});
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});
  const [videoErrorMap, setVideoErrorMap] = useState<Record<string, string | null>>({});
  const [commentDrawerClipId, setCommentDrawerClipId] = useState<string | null>(null);
  const [commentInput, setCommentInput] = useState('');
  const [quickCommentInput, setQuickCommentInput] = useState('');
  const [quickEmojiOpen, setQuickEmojiOpen] = useState(false);
  const [quickGifOpen, setQuickGifOpen] = useState(false);
  const [quickShareOpen, setQuickShareOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const videoRefsRef = useRef<Record<string, HTMLVideoElement | null>>({});
  const sectionRefsRef = useRef<Record<string, HTMLElement | null>>({});
  const programmaticScrollLockRef = useRef<boolean>(false);
  const isUserTouchingScrollRef = useRef<boolean>(false);
  const touchReleaseTimerRef = useRef<number | null>(null);
  const lastContainerHeightRef = useRef<number>(0);
  const scrollLockTimerRef = useRef<number | null>(null);
  const scrollSettleTimerRef = useRef<number | null>(null);
  const activeIndexRef = useRef<number>(clampedInitialIndex);
  activeIndexRef.current = activeIndex;
  const isCommentsOpenRef = useRef<boolean>(false);
  const playInFlightMapRef = useRef<Record<string, boolean>>({});
  const pausedByFloatingYouTubeClipIdRef = useRef<string | null>(null);
  const isMobileDevice = isMobileTouchDevice();
  const { openTrack: openFloatingYouTube } = useFloatingYouTube();

  const { audioTargetLang } = useTranslationPreferences();
  const [audioMode, setAudioMode] = useState<'original' | 'translated'>('original');
  const [dubSnapshot, setDubSnapshot] = useState<VideoDubSnapshot>(() =>
    videoAudioDubEngine.getSnapshot()
  );

  const effectiveMuted = muted || audioAutoMuted;
  const activeClip = clips[activeIndex] ?? clips[0] ?? null;
  const isClipMusicOnly = (clip: FeedPopClipItem | null): boolean =>
    Boolean(
      clip &&
        (clip.sceneId === 'acoustic-night-live' ||
          /(กีตาร์|guitar|ทำนอง|เพลง|ดนตรี|acoustic|melody|music)/i.test(
            `${clip.title} ${clip.caption}`
          ))
    );
  const activeClipIsMusicOnly = isClipMusicOnly(activeClip);
  const dubOwnerId = activeClip ? `popclip-dub-${activeClip.id}` : 'popclip-dub-none';
  const isDubActivelySpeaking =
    !activeClipIsMusicOnly &&
    audioMode === 'translated' &&
    dubSnapshot.ownerId === dubOwnerId &&
    dubSnapshot.state === 'speaking';
  const effectiveVideoMuted = effectiveMuted || isDubActivelySpeaking;
  const activeCommentClip = commentDrawerClipId
    ? clips.find((c) => c.id === commentDrawerClipId) ?? null
    : null;
  const isCommentsOpen = Boolean(activeCommentClip);
  isCommentsOpenRef.current = isCommentsOpen;

  const checkIsOwnClip = useCallback(
    (clip: FeedPopClipItem): boolean =>
      Boolean(
        clip.isOwn ||
          (currentUserId && clip.authorId === currentUserId) ||
          clip.authorId === 'local-owner'
      ),
    [currentUserId]
  );

  // Subscribe to Single Source of Truth Global Audio Mute State
  useEffect(() => {
    setMuted(getGlobalFeedMuted());
    return subscribeGlobalFeedMuted((nextMuted) => {
      setMuted(nextMuted);
      if (!nextMuted) {
        setAudioAutoMuted(false);
      }
    });
  }, []);

  // Reverse Handover: when Floating YouTube closes, restore clip audio smoothly without shifting scroll/clip position
  useEffect(() => {
    return registerFloatingYouTubeCloseHandler(() => {
      const targetClipId = pausedByFloatingYouTubeClipIdRef.current;
      pausedByFloatingYouTubeClipIdRef.current = null;
      if (targetClipId) {
        setPausedMap((prev) => (prev[targetClipId] ? { ...prev, [targetClipId]: false } : prev));
      }
      const nextMuted = getGlobalFeedMuted();
      const activeId = targetClipId ?? clips[activeIndexRef.current]?.id;
      if (activeId) {
        const el = videoRefsRef.current[activeId];
        if (el) {
          el.defaultMuted = nextMuted;
          el.muted = nextMuted;
          if (el.paused && !playInFlightMapRef.current[activeId]) {
            playInFlightMapRef.current[activeId] = true;
            el.play()
              .then(() => {
                playInFlightMapRef.current[activeId] = false;
              })
              .catch(() => {
                playInFlightMapRef.current[activeId] = false;
              });
          }
        }
      }
    });
  }, [clips]);

  useEffect(() => {
    return subscribeCloudVideoHydrationFailed(() => {
      setCloudFailTick((n) => n + 1);
    });
  }, []);

  // Reliable HTML5 video starter that deduplicates play() calls so mobile Safari/Chrome never stalls
  const tryPlayClipVideo = useCallback(
    (clipId: string, el: HTMLVideoElement | null, isCurrentClip: boolean) => {
      if (!el) return;
      applyMobileInlineVideoAttributes(el);
      el.defaultMuted = effectiveVideoMuted;
      el.muted = effectiveVideoMuted;
      const shouldPlay = isCurrentClip && !pausedMap[clipId];
      if (!shouldPlay) {
        if (!el.paused) el.pause();
        return;
      }
      if (!el.paused && el.readyState >= 2) {
        return;
      }
      if (playInFlightMapRef.current[clipId]) {
        return;
      }
      playInFlightMapRef.current[clipId] = true;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            playInFlightMapRef.current[clipId] = false;
          })
          .catch((err: unknown) => {
            playInFlightMapRef.current[clipId] = false;
            const errName = (err as { name?: string } | null)?.name ?? '';
            if (errName === 'AbortError') return;
            if (!effectiveVideoMuted) {
              el.defaultMuted = true;
              el.muted = true;
              setAudioAutoMuted(true);
              el.play().catch(() => {});
            }
          });
      } else {
        playInFlightMapRef.current[clipId] = false;
      }
    },
    [effectiveVideoMuted, pausedMap]
  );

  // Subscribe to translated clip audio engine
  useEffect(() => {
    videoAudioDubEngine.stop();
    setDubSnapshot(videoAudioDubEngine.getSnapshot());
    const unsub = videoAudioDubEngine.subscribe(setDubSnapshot);
    return () => {
      unsub();
      videoAudioDubEngine.stop();
    };
  }, []);

  // Drive translated audio narration cleanly on active spoken PopClip (preserve original audio untouched on music clips)
  useEffect(() => {
    if (!activeClip || activeClipIsMusicOnly || audioMode !== 'translated') {
      videoAudioDubEngine.stop();
      return;
    }
    const isClipPaused = Boolean(pausedMap[activeClip.id]);
    if (isClipPaused || effectiveMuted) {
      videoAudioDubEngine.pause(dubOwnerId);
      return;
    }
    const combinedScript = [activeClip.title, activeClip.caption].filter(Boolean).join('\n');
    void videoAudioDubEngine.startTranslatedAudio({
      ownerId: dubOwnerId,
      scriptText: combinedScript,
      targetLang: audioTargetLang,
      loop: true,
    });
  }, [
    activeClip,
    activeClipIsMusicOnly,
    audioMode,
    audioTargetLang,
    dubOwnerId,
    effectiveMuted,
    pausedMap,
  ]);

  // Drive real HTML5 <video> play/pause & mute state cleanly across vertical swipe & filmstrip navigation
  // Includes mobile watchdog retry so Clip #1 never stalls waiting on async readiness
  useEffect(() => {
    clips.forEach((clip, idx) => {
      const el = videoRefsRef.current[clip.id];
      if (!el) return;
      const isCurrent = idx === activeIndex;
      if (!isCurrent) {
        if (!el.paused) el.pause();
        if (el.currentTime > 0.25) {
          try {
            el.currentTime = 0;
          } catch {
            // Ignore seek errors while media is unloaded
          }
        }
        return;
      }
      tryPlayClipVideo(clip.id, el, true);
    });

    const currentClip = clips[activeIndex];
    if (!currentClip || currentClip.mediaKind !== 'video' || pausedMap[currentClip.id]) return;

    const retryIfPaused = () => {
      const el = videoRefsRef.current[currentClip.id];
      if (el && el.paused && !pausedMap[currentClip.id] && el.readyState >= 2) {
        tryPlayClipVideo(currentClip.id, el, true);
      }
    };
    const t1 = window.setTimeout(retryIfPaused, 600);
    return () => {
      window.clearTimeout(t1);
    };
  }, [activeIndex, clips, pausedMap, tryPlayClipVideo]);

  // Smooth live playback clock for scene-based PopClips (so Clip #1 and every scene clip visibly plays)
  useEffect(() => {
    if (!activeClip || activeClip.mediaKind === 'video' || pausedMap[activeClip.id]) {
      return;
    }
    const durationSec = Math.max(8, parseDurationLabelToSec(activeClip.durationLabel) ?? 18);
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtSec = Math.min(0.25, (now - lastTs) / 1000);
      lastTs = now;
      setProgressMap((prev) => {
        const current = prev[activeClip.id] ?? 0;
        const next = current + dtSec / durationSec;
        return { ...prev, [activeClip.id]: next >= 1 ? 0 : next };
      });
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeClip, pausedMap]);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMsg(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  // Lock background page scroll + suspend Feed autoplay + pause any YouTube embeds while PopClips modal is open
  useEffect(() => {
    setModalMusicOwnerActive(true);
    claimGlobalMediaFocus('popclips-modal');
    setFeedInlineAutoplaySuspended(true, 'popclips-viewer');
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      releaseGlobalMediaFocus('popclips-modal');
      setModalMusicOwnerActive(false);
      setFeedInlineAutoplaySuspended(false, 'popclips-viewer');
      playInFlightMapRef.current = {};
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (scrollLockTimerRef.current !== null) window.clearTimeout(scrollLockTimerRef.current);
      if (scrollSettleTimerRef.current !== null) window.clearTimeout(scrollSettleTimerRef.current);
      if (touchReleaseTimerRef.current !== null) window.clearTimeout(touchReleaseTimerRef.current);
    };
  }, []);

  // Recover mobile playback immediately on first touch if iOS Safari suspended Clip #1 autoplay
  useEffect(() => {
    if (!activeClip || activeClip.mediaKind !== 'video' || pausedMap[activeClip.id]) return;
    const onFirstMobileTouch = () => {
      const el = videoRefsRef.current[activeClip.id];
      if (el && el.paused && !pausedMap[activeClip.id]) {
        tryPlayClipVideo(activeClip.id, el, true);
      }
    };
    window.addEventListener('touchstart', onFirstMobileTouch, { passive: true });
    return () => window.removeEventListener('touchstart', onFirstMobileTouch);
  }, [activeClip, pausedMap, tryPlayClipVideo]);

  const pinScrollToIndex = useCallback((targetIdx: number, lockDurationMs = 240) => {
    const container = scrollRef.current;
    if (!container || container.clientHeight <= 0) return;
    lastContainerHeightRef.current = container.clientHeight;
    programmaticScrollLockRef.current = true;
    container.scrollTop = targetIdx * container.clientHeight;
    if (scrollLockTimerRef.current !== null) {
      window.clearTimeout(scrollLockTimerRef.current);
    }
    scrollLockTimerRef.current = window.setTimeout(() => {
      programmaticScrollLockRef.current = false;
      scrollLockTimerRef.current = null;
    }, lockDurationMs);
  }, []);

  // Align scroll container cleanly to initialIndex on open (no scroll-smooth race or skip to Clip #2)
  useEffect(() => {
    const targetIdx = Math.max(0, Math.min(initialIndex, Math.max(0, clips.length - 1)));
    setActiveIndex(targetIdx);
    activeIndexRef.current = targetIdx;
    pinScrollToIndex(targetIdx, 260);
    const rafId = window.requestAnimationFrame(() => pinScrollToIndex(targetIdx, 260));
    const timerId = window.setTimeout(() => pinScrollToIndex(targetIdx, 200), 120);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [initialIndex, clips.length, pinScrollToIndex]);

  // Keep active clip pinned ONLY on significant layout changes (comments open/close, keyboard, rotation)
  // NEVER yank scrollTop while the user is actively touching/swiping on mobile (fixes iOS/Android snap-back!)
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    lastContainerHeightRef.current = container.clientHeight;

    const handleViewportResize = () => {
      const el = scrollRef.current;
      if (!el || el.clientHeight <= 0) return;
      const heightDelta = Math.abs(el.clientHeight - lastContainerHeightRef.current);
      if (heightDelta < 24) return;
      lastContainerHeightRef.current = el.clientHeight;
      if (isUserTouchingScrollRef.current && !isCommentsOpenRef.current) {
        return;
      }
      pinScrollToIndex(activeIndexRef.current, 240);
    };

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(handleViewportResize);
      ro.observe(container);
    }

    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    vv?.addEventListener('resize', handleViewportResize);
    window.addEventListener('resize', handleViewportResize);

    return () => {
      ro?.disconnect();
      vv?.removeEventListener('resize', handleViewportResize);
      window.removeEventListener('resize', handleViewportResize);
    };
  }, [pinScrollToIndex]);

  // Deterministic IntersectionObserver so mobile touch swiping forward & back always tracks the visible clip cleanly
  useEffect(() => {
    const container = scrollRef.current;
    if (!container || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (programmaticScrollLockRef.current || isCommentsOpenRef.current) return;
        let bestIdx = -1;
        let bestRatio = 0.6;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= bestRatio) {
            const rawIdx = (entry.target as HTMLElement).dataset.clipIndex;
            const parsed = rawIdx ? Number.parseInt(rawIdx, 10) : -1;
            if (Number.isFinite(parsed) && parsed >= 0 && parsed < clips.length) {
              bestRatio = entry.intersectionRatio;
              bestIdx = parsed;
            }
          }
        }
        if (bestIdx >= 0 && bestIdx !== activeIndexRef.current) {
          activeIndexRef.current = bestIdx;
          setActiveIndex(bestIdx);
        }
      },
      { root: container, threshold: [0.6, 0.8] }
    );

    clips.forEach((clip) => {
      const sec = sectionRefsRef.current[clip.id];
      if (sec) observer.observe(sec);
    });

    return () => observer.disconnect();
  }, [clips]);

  // Keep active clip precisely aligned inside container & keep playing when toggling docked comments split-screen
  useEffect(() => {
    const syncAndResume = () => {
      pinScrollToIndex(activeIndexRef.current, 260);
      const currentClip = clips[activeIndexRef.current];
      if (currentClip && currentClip.mediaKind === 'video' && !pausedMap[currentClip.id]) {
        const el = videoRefsRef.current[currentClip.id];
        if (el && el.paused) {
          tryPlayClipVideo(currentClip.id, el, true);
        }
      }
    };
    const rafId = window.requestAnimationFrame(syncAndResume);
    const timerId = window.setTimeout(syncAndResume, 220);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [isCommentsOpen, clips, pausedMap, pinScrollToIndex, tryPlayClipVideo]);

  // Close transient bottom trays cleanly when switching clips
  useEffect(() => {
    setQuickEmojiOpen(false);
    setQuickGifOpen(false);
    setQuickShareOpen(false);
  }, [activeIndex]);

  const scrollToClip = useCallback(
    (nextIndex: number, closeComments = false) => {
      const container = scrollRef.current;
      const clamped = Math.max(0, Math.min(nextIndex, clips.length - 1));
      const targetClip = clips[clamped];

      if (closeComments) {
        setCommentDrawerClipId(null);
      }

      setActiveIndex(clamped);
      activeIndexRef.current = clamped;
      if (targetClip) {
        setPausedMap((prev) => (prev[targetClip.id] ? { ...prev, [targetClip.id]: false } : prev));
        // Synchronously kick off playback inside user tap gesture on mobile if <video> is already mounted
        const targetEl = videoRefsRef.current[targetClip.id];
        if (targetEl) {
          tryPlayClipVideo(targetClip.id, targetEl, true);
        }
      }

      if (!container || container.clientHeight <= 0) return;
      programmaticScrollLockRef.current = true;
      container.scrollTo({
        top: clamped * container.clientHeight,
        behavior: closeComments ? 'auto' : 'smooth',
      });
      if (scrollLockTimerRef.current !== null) {
        window.clearTimeout(scrollLockTimerRef.current);
      }
      scrollLockTimerRef.current = window.setTimeout(() => {
        programmaticScrollLockRef.current = false;
        scrollLockTimerRef.current = null;
      }, 480);
    },
    [clips, tryPlayClipVideo]
  );

  // Track active clip index cleanly during manual touch/wheel vertical snap scroll (guards against mobile bounce drift)
  const handleScroll = () => {
    if (programmaticScrollLockRef.current || isCommentsOpenRef.current) return;
    const container = scrollRef.current;
    if (!container || container.clientHeight <= 0) return;
    const h = container.clientHeight;
    const exactRatio = container.scrollTop / h;
    const idx = Math.round(exactRatio);
    const clamped = Math.max(0, Math.min(idx, clips.length - 1));

    // Only switch immediately if user scrolled clearly past 55% into another clip
    if (clamped !== activeIndexRef.current && Math.abs(exactRatio - activeIndexRef.current) >= 0.55) {
      setActiveIndex(clamped);
      activeIndexRef.current = clamped;
    }

    // Settle check after momentum stops so snap-scroll always aligns activeIndex cleanly
    if (scrollSettleTimerRef.current !== null) {
      window.clearTimeout(scrollSettleTimerRef.current);
    }
    scrollSettleTimerRef.current = window.setTimeout(() => {
      scrollSettleTimerRef.current = null;
      if (programmaticScrollLockRef.current || isCommentsOpenRef.current) return;
      const el = scrollRef.current;
      if (!el || el.clientHeight <= 0) return;
      const settled = Math.max(
        0,
        Math.min(Math.round(el.scrollTop / el.clientHeight), clips.length - 1)
      );
      if (settled !== activeIndexRef.current) {
        setActiveIndex(settled);
        activeIndexRef.current = settled;
      }
    }, 95);
  };

  // Keyboard navigation (Up/Down/Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      const isTyping = targetTag === 'INPUT' || targetTag === 'TEXTAREA';

      if (commentDrawerClipId) {
        if (e.key === 'Escape') {
          e.stopPropagation();
          setCommentDrawerClipId(null);
        }
        return;
      }
      if (isTyping) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToClip(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToClip(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, commentDrawerClipId, onClose, scrollToClip]);

  const handleToggleMute = () => {
    const nextMuted = !effectiveMuted;
    setAudioAutoMuted(false);
    setMuted(nextMuted);
    setGlobalFeedMuted(nextMuted);
    if (nextMuted) {
      videoAudioDubEngine.pause(dubOwnerId);
    }
    if (activeClip) {
      const el = videoRefsRef.current[activeClip.id];
      if (el) {
        const targetElMuted = nextMuted || isDubActivelySpeaking;
        el.defaultMuted = targetElMuted;
        el.muted = targetElMuted;
        if (!nextMuted && el.paused && !pausedMap[activeClip.id]) {
          el.play().catch(() => {});
        }
      }
    }
    showToast(nextMuted ? 'ปิดเสียงแล้ว' : 'เปิดเสียงแล้ว');
  };

  const handleUnlockAudio = () => {
    markMobileAudioUnlocked();
    setAudioAutoMuted(false);
    setMuted(false);
    setGlobalFeedMuted(false);
    if (activeClip) {
      const el = videoRefsRef.current[activeClip.id];
      if (el) {
        el.defaultMuted = isDubActivelySpeaking;
        el.muted = isDubActivelySpeaking;
        if (el.paused && !pausedMap[activeClip.id]) {
          el.play().catch(() => {});
        }
      }
    }
  };

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCommentClip) return;
    const text = commentInput.trim();
    if (!text) return;
    onAddComment(activeCommentClip.id, text);
    setCommentInput('');
  };

  const handleSubmitQuickComment = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!activeClip) return;
    const text = quickCommentInput.trim();
    if (!text) return;
    onAddComment(activeClip.id, text);
    setQuickCommentInput('');
    setQuickEmojiOpen(false);
    setQuickGifOpen(false);
    showToast('ส่งความคิดเห็นเรียบร้อยแล้ว');
  };

  const handleQuickShareTarget = (targetLabel: string) => {
    if (!activeClip) return;
    onShareClip(activeClip.id);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(`https://unisociety.app/popsocial/clips/${activeClip.id}`)
        .catch(() => {});
    }
    setQuickShareOpen(false);
    showToast(`แชร์คลิปไปยัง${targetLabel}แล้ว`);
  };

  const nextClip =
    clips.length > 1 && activeIndex < clips.length - 1 ? clips[activeIndex + 1] : null;
  const nextClipIsOwn = nextClip ? checkIsOwnClip(nextClip) : false;
  const nextClipAuthorName = nextClip
    ? nextClipIsOwn
      ? user.displayName
      : nextClip.authorName
    : '';
  const nextClipAvatarUrl = nextClip
    ? nextClipIsOwn
      ? user.avatarUrl || nextClip.authorAvatarUrl
      : nextClip.authorAvatarUrl
    : undefined;

  return (
    <div
      className="fixed inset-0 z-[75] h-[100dvh] w-screen bg-[#07150F] text-white flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="รับชมวิดีโอสั้น PopClips แบบเต็มจอ"
    >
      {/* Floating Top Bar */}
      <div className="fixed top-0 inset-x-0 z-30 pt-safe px-3.5 sm:px-6 pt-3 pb-3 bg-gradient-to-b from-black/75 via-black/35 to-transparent pointer-events-none">
        <div className="max-w-[540px] mx-auto flex items-center justify-between gap-2 pointer-events-auto">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1B4332]/90 border border-[#D4AF37]/75 text-xs sm:text-sm font-extrabold text-[#F6DE92] shadow-md">
              <Clapperboard className="w-4 h-4 shrink-0" />
              <span>{exploreMode ? 'PopClips ทั้งหมด' : 'PopClips'}</span>
            </span>
            <span className="px-2.5 py-1 rounded-full bg-black/45 text-[11px] font-bold text-white/90 tabular-nums">
              {activeIndex + 1} / {clips.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <VideoAudioLanguageControl
              mode={audioMode}
              audioTargetLang={audioTargetLang}
              dubState={dubSnapshot.ownerId === dubOwnerId ? dubSnapshot.state : undefined}
              isMusicOnly={activeClipIsMusicOnly}
              variant="viewer"
              menuAlign="right"
              menuDirection="down"
              onSelectOriginal={() => {
                setAudioMode('original');
                videoAudioDubEngine.stop();
                showToast('สลับกลับเป็นเสียงต้นฉบับแล้ว');
              }}
              onSelectTranslatedLanguage={(lang: ContentLanguageCode) => {
                markMobileAudioUnlocked();
                setMuted(false);
                setAudioAutoMuted(false);
                setGlobalFeedMuted(false);
                setAudioMode('translated');
                const langMeta = getContentLanguageOption(lang);
                showToast(`เปลี่ยนเสียงคลิปเป็น ${langMeta.nativeName} (${langMeta.thaiName})`);
              }}
            />

            <button
              type="button"
              onClick={onOpenCreateClip}
              aria-label="สร้างคลิป PopClips ใหม่"
              className="min-h-[38px] px-3 rounded-full bg-[#D4AF37] hover:bg-[#C39B28] text-xs font-extrabold text-white inline-flex items-center gap-1 shadow-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
              <span className="hidden sm:inline">สร้างคลิป</span>
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={effectiveMuted ? 'เปิดเสียง PopClips' : 'ปิดเสียง PopClips'}
              aria-pressed={effectiveMuted}
              className={`w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer ${
                effectiveMuted
                  ? 'bg-black/60 border-[#D4AF37]/80 text-[#F6DE92]'
                  : 'bg-black/45 hover:bg-black/70 border-white/20 text-white'
              }`}
            >
              {effectiveMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                videoAudioDubEngine.stop();
                onClose();
              }}
              aria-label="ปิด PopClips กลับหน้าฟีด"
              className="w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 border border-white/25 flex items-center justify-center text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 1-Tap Audio Unlock Banner if browser autoplay policy muted Clip #1 */}
        {audioAutoMuted && !muted && (
          <div className="mt-2 flex justify-center pointer-events-auto">
            <button
              type="button"
              onClick={handleUnlockAudio}
              className="min-h-[36px] px-4 py-1 rounded-full bg-[#1B4332]/92 border border-[#D4AF37] text-[#F6DE92] text-xs font-bold inline-flex items-center gap-1.5 shadow-lg cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              <span>แตะเพื่อเปิดเสียงคลิป</span>
            </button>
          </div>
        )}
      </div>

      {/* Toast Feedback */}
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-[#1B4332]/95 border border-[#D4AF37] text-xs font-bold text-[#F6DE92] shadow-xl">
          {toastMsg}
        </div>
      )}

      {/* Desktop Vertical Scroll Controls (Hidden while docked comments are open) */}
      {!isCommentsOpen && (
        <div className="hidden md:flex fixed right-6 top-1/2 -translate-y-1/2 z-30 flex-col gap-2.5">
          <button
            type="button"
            onClick={() => scrollToClip(activeIndex - 1)}
            disabled={activeIndex === 0}
            aria-label="เลื่อนขึ้นคลิปก่อนหน้า"
            className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/28 border border-[#D4AF37]/60 text-white flex items-center justify-center cursor-pointer disabled:opacity-30"
          >
            <ChevronUp className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={() => scrollToClip(activeIndex + 1)}
            disabled={activeIndex >= clips.length - 1}
            aria-label="เลื่อนลงคลิปถัดไป"
            className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/28 border border-[#D4AF37]/60 text-white flex items-center justify-center cursor-pointer disabled:opacity-30"
          >
            <ChevronDown className="w-6 h-6" />
          </button>
        </div>
      )}

      {/* Continuous Vertical Snap-Scroll Reels Stage (Smoothly docks to upper split-screen while comments open — ZERO pause / ZERO remount) */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        onTouchStart={() => {
          if (touchReleaseTimerRef.current !== null) {
            window.clearTimeout(touchReleaseTimerRef.current);
            touchReleaseTimerRef.current = null;
          }
          isUserTouchingScrollRef.current = true;
        }}
        onTouchEnd={() => {
          if (touchReleaseTimerRef.current !== null) {
            window.clearTimeout(touchReleaseTimerRef.current);
          }
          touchReleaseTimerRef.current = window.setTimeout(() => {
            isUserTouchingScrollRef.current = false;
            touchReleaseTimerRef.current = null;
          }, 450);
        }}
        onTouchCancel={() => {
          isUserTouchingScrollRef.current = false;
        }}
        className={`w-full snap-y snap-mandatory touch-reels-y transition-[height] duration-200 ${
          isCommentsOpen
            ? 'h-[36dvh] min-h-[160px] sm:h-[44dvh] shrink-0 overflow-hidden'
            : 'flex-1 min-h-0 overflow-y-auto'
        }`}
      >
        {clips.map((clip, idx) => {
          const isCurrent = idx === activeIndex;
          const isWithinDecoderWindow = isMobileDevice
            ? isCurrent
            : Math.abs(idx - activeIndex) <= 1;
          const isPaused = Boolean(pausedMap[clip.id]);
          const isOwnClip = checkIsOwnClip(clip);
          const progressPct = Math.min(100, Math.max(0, (progressMap[clip.id] ?? 0) * 100));

          return (
            <section
              key={clip.id}
              ref={(el) => {
                sectionRefsRef.current[clip.id] = el;
              }}
              data-clip-index={idx}
              aria-label={`คลิป PopClips: ${clip.title} โดย ${isOwnClip ? user.displayName : clip.authorName}`}
              className="relative h-full w-full snap-start snap-always flex items-center justify-center sm:py-2"
            >
              {/* 9:16 Vertical Video Stage */}
              <div className="relative w-full h-full sm:max-w-[440px] sm:rounded-[28px] overflow-hidden bg-[#0E261C] sm:border-2 sm:border-[#D4AF37]/70 shadow-2xl">
                {/* Media Layer */}
                <button
                  type="button"
                  onClick={() => {
                    const el = videoRefsRef.current[clip.id];
                    if (clip.mediaKind === 'video' && el && !isPaused && el.paused) {
                      tryPlayClipVideo(clip.id, el, true);
                      return;
                    }
                    setPausedMap((prev) => {
                      const nextPaused = !prev[clip.id];
                      if (el) {
                        if (nextPaused) {
                          el.pause();
                        } else {
                          el.play().catch(() => {});
                        }
                      }
                      return { ...prev, [clip.id]: nextPaused };
                    });
                  }}
                  aria-label={isPaused ? 'เล่นคลิปต่อ' : 'หยุดคลิปชั่วคราว'}
                  className="absolute inset-0 w-full h-full cursor-pointer focus:outline-none touch-manipulation"
                >
                  {clip.mediaKind === 'video' && clip.mediaUrl && isWithinDecoderWindow ? (
                    <div className="relative w-full h-full">
                      <video
                        ref={(el) => {
                          videoRefsRef.current[clip.id] = el;
                          if (el) {
                            applyMobileInlineVideoAttributes(el);
                          }
                        }}
                        src={clip.mediaUrl}
                        poster={clip.posterUrl}
                        preload={isCurrent ? 'auto' : 'metadata'}
                        autoPlay={isCurrent && !isPaused}
                        loop
                        playsInline
                        muted={effectiveVideoMuted}
                        onLoadedMetadata={(e) => tryPlayClipVideo(clip.id, e.currentTarget, isCurrent)}
                        onLoadedData={(e) => {
                          setVideoErrorMap((prev) => (prev[clip.id] ? { ...prev, [clip.id]: null } : prev));
                          tryPlayClipVideo(clip.id, e.currentTarget, isCurrent);
                        }}
                        onCanPlay={(e) => tryPlayClipVideo(clip.id, e.currentTarget, isCurrent)}
                        onPlaying={() => {
                          setVideoErrorMap((prev) => (prev[clip.id] ? { ...prev, [clip.id]: null } : prev));
                        }}
                        onError={(e) => {
                          const code = e.currentTarget.error?.code;
                          const reason =
                            code === 1
                              ? 'การโหลดวิดีโอถูกยกเลิก (MEDIA_ERR_ABORTED)'
                              : code === 2
                                ? 'เครือข่ายขัดข้องระหว่างโหลดคลิปวิดีโอ (MEDIA_ERR_NETWORK)'
                                : code === 3
                                  ? 'เบราว์เซอร์มือถือถอดรหัสวิดีโอนี้ไม่ได้ (MEDIA_ERR_DECODE)'
                                  : code === 4
                                    ? 'ไม่รองรับรูปแบบไฟล์วิดีโอนี้หรือไฟล์ในเครื่องหมดอายุ (MEDIA_ERR_SRC_NOT_SUPPORTED)'
                                    : 'ไม่สามารถเล่นไฟล์วิดีโอนี้ในเบราว์เซอร์มือถือได้ (VIDEO_PLAYBACK_ERROR)';
                          setVideoErrorMap((prev) => ({ ...prev, [clip.id]: reason }));
                        }}
                        onTimeUpdate={(e) => {
                          const el = e.currentTarget;
                          if (Number.isFinite(el.duration) && el.duration > 0) {
                            setProgressMap((prev) => ({
                              ...prev,
                              [clip.id]: el.currentTime / el.duration,
                            }));
                          }
                        }}
                        className="w-full h-full object-cover block"
                      />
                      {videoErrorMap[clip.id] && (
                        <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-3 px-6 text-center z-10">
                          <p className="text-xs sm:text-sm font-bold text-[#F5DC8E] leading-relaxed">
                            {videoErrorMap[clip.id]}
                          </p>
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setVideoErrorMap((prev) => ({ ...prev, [clip.id]: null }));
                              const el = videoRefsRef.current[clip.id];
                              if (el) {
                                try {
                                  el.load();
                                } catch {
                                  // Ignore reload errors
                                }
                                tryPlayClipVideo(clip.id, el, true);
                              }
                            }}
                            onKeyDown={(ev) => {
                              if (ev.key === 'Enter' || ev.key === ' ') {
                                ev.preventDefault();
                                ev.stopPropagation();
                                setVideoErrorMap((prev) => ({ ...prev, [clip.id]: null }));
                                const el = videoRefsRef.current[clip.id];
                                if (el) {
                                  try {
                                    el.load();
                                  } catch {
                                    // Ignore reload errors
                                  }
                                  tryPlayClipVideo(clip.id, el, true);
                                }
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#D4AF37] text-[#143728] text-xs font-bold shadow-md cursor-pointer"
                          >
                            ลองเล่นอีกครั้ง
                          </span>
                        </div>
                      )}
                    </div>
                  ) : clip.mediaKind === 'video' && clip.posterUrl ? (
                    <div className="relative w-full h-full">
                      <img
                        src={clip.posterUrl}
                        alt={clip.title}
                        className="w-full h-full object-cover block"
                      />
                      {clip.cloudVideoId && !isCloudVideoHydrationFailed(clip.id) && (
                        <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                          <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1B4332]/92 border border-[#D4AF37]/80 text-[#F5DC8E] text-xs font-bold">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>กำลังโหลดคลิปวิดีโอ...</span>
                          </span>
                        </span>
                      )}
                    </div>
                  ) : clip.mediaKind === 'image' && clip.mediaUrl ? (
                    <img
                      src={clip.mediaUrl}
                      alt={clip.title}
                      className="w-full h-full object-cover block"
                    />
                  ) : (
                    <div
                      className={`w-full h-full transition-transform duration-1000 ${
                        isCurrent && !isPaused ? 'scale-[1.03]' : 'scale-100'
                      }`}
                    >
                      <VerticalSceneArtwork sceneId={clip.sceneId ?? 'matcha-craft-bar'} />
                    </div>
                  )}

                  {/* Center Play/Pause Visual Feedback */}
                  {isPaused && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                      <span className="w-16 h-16 rounded-full bg-black/55 border-2 border-[#F5DC8E] flex items-center justify-center">
                        <Play className="w-8 h-8 text-[#F5DC8E] fill-[#F5DC8E] ml-1" />
                      </span>
                    </span>
                  )}
                </button>

                {/* Live Playback Progress Line at Bottom Edge of Clip Stage */}
                <div className="absolute bottom-0 inset-x-0 z-30 h-1 bg-white/20 pointer-events-none">
                  <div
                    className="h-full bg-[#D4AF37] transition-[width] duration-100"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                {/* Bottom Gradient Scrim + Right Action Rail + Creator Info (Hidden while docked comments open so video is unobstructed) */}
                {!isCommentsOpen && (
                  <>
                    <div className="absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-black/88 via-black/45 to-transparent pointer-events-none" />

                    {/* Right Vertical Action Rail (Like / Comment / Share / Save / Play-Pause) */}
                    <div className="absolute right-3 bottom-16 sm:bottom-14 z-20 flex flex-col items-center gap-3.5">
                      <button
                        type="button"
                        onClick={() => onToggleLike(clip.id)}
                        aria-label={clip.likedByMe ? 'ยกเลิกถูกใจคลิป' : 'ถูกใจคลิป'}
                        className="flex flex-col items-center gap-1 cursor-pointer group"
                      >
                        <span
                          className={`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-xs transition-transform group-active:scale-90 ${
                            clip.likedByMe
                              ? 'bg-[#E55365] text-white'
                              : 'bg-black/40 hover:bg-black/60 text-white'
                          }`}
                        >
                          <Heart
                            className={`w-6 h-6 ${clip.likedByMe ? 'fill-white text-white' : ''}`}
                          />
                        </span>
                        <span className="text-[11px] font-bold text-white drop-shadow tabular-nums">
                          {formatThaiCompactCount(clip.likesCount)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCommentDrawerClipId(clip.id)}
                        aria-label="ดูและแสดงความคิดเห็น"
                        className="flex flex-col items-center gap-1 cursor-pointer group"
                      >
                        <span className="w-11 h-11 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur-xs transition-transform group-active:scale-90">
                          <MessageCircle className="w-6 h-6" />
                        </span>
                        <span className="text-[11px] font-bold text-white drop-shadow tabular-nums">
                          {clip.comments.length}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onShareClip(clip.id);
                          if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                            navigator.clipboard
                              .writeText(`https://unisociety.app/popsocial/clips/${clip.id}`)
                              .catch(() => {});
                          }
                          showToast('คัดลอกลิงก์ PopClips และแชร์เรียบร้อยแล้ว');
                        }}
                        aria-label="แชร์คลิป PopClips"
                        className="flex flex-col items-center gap-1 cursor-pointer group"
                      >
                        <span className="w-11 h-11 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur-xs transition-transform group-active:scale-90">
                          <Share2 className="w-5 h-5" />
                        </span>
                        <span className="text-[11px] font-bold text-white drop-shadow tabular-nums">
                          {formatThaiCompactCount(clip.sharesCount)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onToggleSave(clip.id);
                          showToast(
                            clip.savedByMe
                              ? 'ยกเลิกการบันทึกคลิปแล้ว'
                              : 'บันทึกคลิป PopClips แล้ว'
                          );
                        }}
                        aria-label={clip.savedByMe ? 'ยกเลิกบันทึกคลิป' : 'บันทึกคลิป'}
                        className="flex flex-col items-center gap-1 cursor-pointer group"
                      >
                        <span
                          className={`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-xs transition-transform group-active:scale-90 ${
                            clip.savedByMe
                              ? 'bg-[#D4AF37] text-white'
                              : 'bg-black/40 hover:bg-black/60 text-white'
                          }`}
                        >
                          <Bookmark
                            className={`w-5 h-5 ${clip.savedByMe ? 'fill-white text-white' : ''}`}
                          />
                        </span>
                        <span className="text-[10px] font-bold text-white/90 drop-shadow">
                          {clip.savedByMe ? 'บันทึกแล้ว' : 'บันทึก'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setPausedMap((prev) => ({ ...prev, [clip.id]: !prev[clip.id] }))
                        }
                        aria-label={isPaused ? 'เล่น' : 'หยุดชั่วคราว'}
                        className="w-10 h-10 rounded-full bg-black/40 hover:bg-black/60 text-[#F6DE92] flex items-center justify-center cursor-pointer"
                      >
                        {isPaused ? (
                          <Play className="w-4 h-4 fill-current" />
                        ) : (
                          <Pause className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    {/* Bottom-Left Creator & Clip Details */}
                    <div className="absolute left-4 right-18 bottom-4 z-20 space-y-2">
                      {/* Translated Audio Subtitle / Safe Fallback Overlay */}
                      {isCurrent && (
                        <VideoTranslatedSubtitleBar
                          mode={audioMode}
                          dubSnapshot={dubSnapshot}
                          ownerId={dubOwnerId}
                          audioTargetLang={audioTargetLang}
                          isMuted={effectiveMuted}
                          onRestoreOriginal={() => {
                            setAudioMode('original');
                            videoAudioDubEngine.stop();
                            showToast('สลับกลับเป็นเสียงต้นฉบับแล้ว');
                          }}
                          compact
                        />
                      )}

                      {/* Creator Row (Follow button shown ONLY on other users' clips) */}
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <div className="p-[2px] rounded-full bg-gradient-to-br from-[#F6DE92] to-[#D4AF37] shrink-0">
                          {(isOwnClip ? user.avatarUrl || clip.authorAvatarUrl : clip.authorAvatarUrl) ? (
                            <img
                              src={
                                isOwnClip
                                  ? user.avatarUrl || clip.authorAvatarUrl
                                  : clip.authorAvatarUrl
                              }
                              alt={isOwnClip ? user.displayName : clip.authorName}
                              className="w-9 h-9 rounded-full object-cover object-top block"
                            />
                          ) : (
                            <FeedPersonAvatar
                              variant={clip.authorAvatar}
                              name={isOwnClip ? user.displayName : clip.authorName}
                              sizeClass="w-9 h-9"
                            />
                          )}
                        </div>
                        <span className="text-sm font-extrabold text-white drop-shadow">
                          {isOwnClip ? user.displayName : clip.authorName}
                        </span>
                        {!isOwnClip && (
                          <button
                            type="button"
                            onClick={() => onToggleFollow(clip.id)}
                            aria-pressed={Boolean(clip.isFollowing)}
                            className={`px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                              clip.isFollowing
                                ? 'bg-white/20 text-[#F6DE92] border border-[#F6DE92]/60'
                                : 'bg-[#D4AF37] hover:bg-[#C39B28] text-white'
                            }`}
                          >
                            {clip.isFollowing ? 'กำลังติดตาม ✓' : 'ติดตาม'}
                          </button>
                        )}
                      </div>

                      {/* Title, Caption & Independent Multi-Language Text Translation */}
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-[#F6DE92] leading-snug drop-shadow">
                          {clip.title}
                        </p>
                        <p className="text-xs sm:text-[13px] text-white/95 leading-relaxed line-clamp-2 drop-shadow">
                          {clip.caption}
                        </p>
                        <PostTextTranslationBlock
                          sourceText={[clip.title, clip.caption].filter(Boolean).join('\n')}
                          contentKind={isClipMusicOnly(clip) ? 'music' : 'text'}
                          variant="overlay"
                        />
                        {clip.hashtags.length > 0 && (
                          <p className="text-xs font-bold text-[#F5DC8E]/95 truncate">
                            {clip.hashtags.join(' ')}
                          </p>
                        )}
                      </div>

                      {/* Audio & View Count Meta (Music tag opens In-App Floating YouTube Player with automatic Audio Handover) */}
                      {(() => {
                        const clipMusicTrack = resolvePopClipMusicTrack(clip);
                        const canOpenFloatingYouTube =
                          Boolean(clipMusicTrack) && isInternalLibraryMusicTrack(clipMusicTrack);
                        const handleLaunchClipYouTube = (e: React.MouseEvent<HTMLButtonElement>) => {
                          e.stopPropagation();
                          if (!clipMusicTrack) return;
                          pausedByFloatingYouTubeClipIdRef.current = clip.id;
                          videoAudioDubEngine.stop();
                          claimAudioForFloatingYouTube();
                          openFloatingYouTube(clipMusicTrack);
                        };
                        return (
                          <div className="flex items-center flex-wrap gap-2 pt-0.5 text-[11px] font-semibold text-white/90">
                            <div
                              onClick={(e) => e.stopPropagation()}
                              onTouchStart={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/45 border border-white/18 max-w-full"
                            >
                              <Music2 className="w-3 h-3 text-[#F6DE92] shrink-0" />
                              <span className="truncate max-w-[165px] sm:max-w-[210px]">
                                {clip.audioLabel}
                              </span>
                              {canOpenFloatingYouTube && clipMusicTrack && (
                                <button
                                  type="button"
                                  onClick={handleLaunchClipYouTube}
                                  aria-label={`ฟังเพลงเต็ม ${clipMusicTrack.title} ในกล่องยูทูปลอย`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#143326] text-[10.5px] font-extrabold shrink-0 cursor-pointer transition-colors whitespace-nowrap"
                                >
                                  <svg
                                    viewBox="0 0 24 24"
                                    aria-hidden="true"
                                    className="w-3 h-3 shrink-0"
                                    fill="none"
                                  >
                                    <rect x="2" y="5" width="20" height="14" rx="4" fill="#FF0000" />
                                    <path d="M10 9.2L15.4 12L10 14.8V9.2Z" fill="#FFFFFF" />
                                  </svg>
                                  <span>ฟังเพลง</span>
                                </button>
                              )}
                            </div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/40 border border-white/15 tabular-nums">
                              <Eye className="w-3 h-3 text-[#F6DE92]" />
                              <span>{formatThaiCompactCount(clip.viewsCount)} ครั้ง</span>
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-black/40 text-[10px] text-[#F6DE92] tabular-nums">
                              {clip.durationLabel}
                            </span>
                          </div>
                        );
                      })()}
                    </div>
                  </>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* CLEAN FACEBOOK-REELS BOTTOM BAR (Comment Input + Quiet Share Options + Subtle Next Prompt) */}
      {!isCommentsOpen && activeClip && (
        <footer
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          className="relative z-30 bg-[#05100B]/95 border-t border-white/10 px-3 pt-2 pb-2 pb-safe shrink-0"
        >
          <div className="max-w-[540px] mx-auto">
            {/* Quick Emoji Picker (shown only when Emoji button tapped) */}
            {quickEmojiOpen && (
              <div
                aria-label="แถบเลือกอีโมจิ"
                className="mb-2 flex items-center justify-between gap-1 px-1.5 py-1 rounded-2xl bg-white/10 border border-white/15 overflow-x-auto select-none"
              >
                {CLIPS_QUICK_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setQuickCommentInput((prev) => `${prev}${emoji}`)}
                    aria-label={`แทรกอีโมจิ ${emoji}`}
                    className="min-w-[38px] min-h-[38px] rounded-full hover:bg-white/15 active:scale-90 text-[20px] flex items-center justify-center cursor-pointer touch-manipulation"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            {/* Quick GIF Reactions (shown only when GIF button tapped) */}
            {quickGifOpen && (
              <div
                aria-label="แถบเลือกปฏิกิริยา GIF"
                className="mb-2 flex items-center gap-2 overflow-x-auto pb-0.5 select-none"
              >
                {CLIPS_QUICK_GIF_REACTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onAddComment(activeClip.id, item.text);
                      setQuickGifOpen(false);
                      showToast('ส่งปฏิกิริยาเรียบร้อยแล้ว');
                    }}
                    className="min-h-[36px] px-3 py-1 rounded-full bg-white/12 hover:bg-white/22 border border-white/18 text-xs font-bold text-white whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer touch-manipulation shrink-0"
                  >
                    <span className="px-1 py-0.5 rounded bg-[#D4AF37] text-[#143326] text-[9px] font-extrabold leading-none">
                      {item.badge}
                    </span>
                    <span>{item.text}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Flush Bottom Comment Input Bar ("แสดงความคิดเห็น..." with Emoji & GIF icons) */}
            <form onSubmit={handleSubmitQuickComment} className="flex items-center gap-2">
              <div className="rounded-full p-[1px] bg-[#D4AF37]/80 shrink-0">
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.displayName}
                    className="w-8 h-8 rounded-full object-cover object-top block"
                  />
                ) : (
                  <FeedPersonAvatar variant="ramida" name={user.displayName} sizeClass="w-8 h-8" />
                )}
              </div>

              <div className="flex-1 min-h-[42px] rounded-full bg-white/14 border border-white/20 focus-within:border-[#D4AF37] pl-3.5 pr-1.5 flex items-center gap-0.5">
                <input
                  type="text"
                  value={quickCommentInput}
                  onChange={(e) => setQuickCommentInput(e.target.value)}
                  placeholder="แสดงความคิดเห็น..."
                  className="flex-1 min-w-0 bg-transparent text-[13.5px] text-white placeholder:text-white/75 focus:outline-none select-text"
                />
                <button
                  type="button"
                  onClick={() => {
                    setQuickGifOpen(false);
                    setQuickShareOpen(false);
                    setQuickEmojiOpen((prev) => !prev);
                  }}
                  aria-label="เปิดแถบอีโมจิ"
                  aria-expanded={quickEmojiOpen}
                  className={`min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center cursor-pointer touch-manipulation shrink-0 ${
                    quickEmojiOpen ? 'bg-white/22 text-[#F5DC8E]' : 'hover:bg-white/15 text-white/90'
                  }`}
                >
                  <Smile className="w-[18px] h-[18px]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuickEmojiOpen(false);
                    setQuickShareOpen(false);
                    setQuickGifOpen((prev) => !prev);
                  }}
                  aria-label="เลือกปฏิกิริยา GIF"
                  aria-expanded={quickGifOpen}
                  className={`min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center cursor-pointer touch-manipulation shrink-0 ${
                    quickGifOpen ? 'bg-white/22 text-[#F5DC8E]' : 'hover:bg-white/15 text-white/90'
                  }`}
                >
                  <span className="px-1.5 py-0.5 rounded border border-current text-[9.5px] font-extrabold leading-none">
                    GIF
                  </span>
                </button>
              </div>

              {quickCommentInput.trim().length > 0 && (
                <button
                  type="submit"
                  aria-label="ส่งความคิดเห็น"
                  className="min-w-[40px] min-h-[40px] rounded-full bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#143326] flex items-center justify-center shadow-md cursor-pointer touch-manipulation shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </form>

            {/* Quiet Utility Row BELOW Comment Bar: Subtle "ถัดไป" Next Prompt + Quiet Share Controls */}
            <div className="mt-1.5 flex items-center justify-between gap-2 min-h-[26px]">
              {nextClip ? (
                <button
                  type="button"
                  onClick={() => scrollToClip(activeIndex + 1)}
                  aria-label={`ไปคลิปถัดไปของ ${nextClipAuthorName}`}
                  className="min-w-0 inline-flex items-center gap-1.5 py-0.5 pr-2 rounded-full text-[11px] text-white/75 hover:text-[#F5DC8E] transition-colors cursor-pointer touch-manipulation"
                >
                  {nextClipAvatarUrl ? (
                    <img
                      src={nextClipAvatarUrl}
                      alt={nextClipAuthorName}
                      className="w-4.5 h-4.5 rounded-full object-cover object-top border border-white/30 shrink-0"
                    />
                  ) : (
                    <FeedPersonAvatar
                      variant={nextClip.authorAvatar}
                      name={nextClipAuthorName}
                      sizeClass="w-4.5 h-4.5"
                    />
                  )}
                  <span className="truncate">
                    <span className="font-bold text-white/90">ถัดไป</span>{' '}
                    {nextClipAuthorName} •{' '}
                    {nextClip.createdAt
                      ? formatThaiRelativeTime(nextClip.createdAt, Date.now())
                      : nextClip.durationLabel}
                  </span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setQuickEmojiOpen(false);
                    setQuickGifOpen(false);
                    setQuickShareOpen((prev) => !prev);
                  }}
                  aria-label="เปิดตัวเลือกการแชร์"
                  aria-expanded={quickShareOpen}
                  className={`h-7 px-2 rounded-full text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer touch-manipulation ${
                    quickShareOpen
                      ? 'bg-[#D4AF37]/25 text-[#F6DE92]'
                      : 'bg-white/8 hover:bg-white/16 text-white/80 hover:text-white'
                  }`}
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>แชร์</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickShareTarget('คลิปบอร์ดลิงก์')}
                  aria-label="คัดลอกลิงก์คลิป"
                  title="คัดลอกลิงก์"
                  className="w-7 h-7 rounded-full bg-white/8 hover:bg-white/16 text-white/80 hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer touch-manipulation"
                >
                  <Link2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Quiet Share App Options Strip (Rendered ONLY beneath comments when user taps Share) */}
            {quickShareOpen && (
              <div
                aria-label="ตัวเลือกการแชร์คลิป"
                className="mt-1.5 pt-1.5 border-t border-white/10 flex items-center gap-1.5 overflow-x-auto pb-0.5"
              >
                <button
                  type="button"
                  onClick={() => handleQuickShareTarget('สตอรี่ PopSocial')}
                  className="min-h-[30px] px-2.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white inline-flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
                >
                  <Sparkles className="w-3 h-3 text-[#F6DE92]" />
                  <span>สตอรี่ PopSocial</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickShareTarget('ห้องแชท PopChat')}
                  className="min-h-[30px] px-2.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white inline-flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
                >
                  <MessageCircle className="w-3 h-3 text-[#F6DE92]" />
                  <span>ส่งใน PopChat</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickShareTarget('คลิปบอร์ดลิงก์')}
                  className="min-h-[30px] px-2.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white inline-flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
                >
                  <Link2 className="w-3 h-3 text-[#F6DE92]" />
                  <span>คัดลอกลิงก์</span>
                </button>
              </div>
            )}
          </div>
        </footer>
      )}

      {/* FACEBOOK-STYLE DOCKED COMMENT PANEL (Clip keeps playing continuously above — zero pause, zero blur!) */}
      {activeCommentClip && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative z-30 flex-1 min-h-0 w-full max-w-lg mx-auto rounded-t-[28px] bg-[#FFFDFD] text-[#1B4332] border-t-2 border-[#D4AF37] flex flex-col overflow-hidden shadow-2xl"
        >
          <div className="px-4 py-3 bg-[#FDF2F4] border-b border-[#EED5DC] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
              <h4 className="text-sm font-extrabold text-[#1B4332]">
                ความคิดเห็น ({activeCommentClip.comments.length})
              </h4>
              {clips.length > 1 && (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    disabled={activeIndex === 0}
                    onClick={() => scrollToClip(activeIndex - 1, true)}
                    className="min-h-[26px] px-2 py-0.5 rounded-full bg-white hover:bg-[#F5DCE2] border border-[#D4AF37]/60 text-[11px] font-bold text-[#1B4332] inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-40"
                  >
                    <ChevronLeft className="w-3 h-3 text-[#C49B33]" />
                    <span>ก่อนหน้า</span>
                  </button>
                  <button
                    type="button"
                    disabled={activeIndex >= clips.length - 1}
                    onClick={() => scrollToClip(activeIndex + 1, true)}
                    className="min-h-[26px] px-2 py-0.5 rounded-full bg-white hover:bg-[#F5DCE2] border border-[#D4AF37]/60 text-[11px] font-bold text-[#1B4332] inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-40"
                  >
                    <Play className="w-2.5 h-2.5 text-[#C49B33] fill-current" />
                    <span>คลิปถัดไป</span>
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCommentDrawerClipId(null)}
              aria-label="ปิดความคิดเห็น"
              className="w-8 h-8 rounded-full hover:bg-white flex items-center justify-center text-[#1B4332] cursor-pointer shrink-0"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3 space-y-3">
            {activeCommentClip.comments.length === 0 ? (
              <p className="py-6 text-center text-xs font-medium text-[#5A7568]">
                ยังไม่มีความคิดเห็น — มาเป็นคนแรกที่ทักทายเจ้าของคลิปนี้เลย!
              </p>
            ) : (
              activeCommentClip.comments.map((c) => (
                <div key={c.id} className="flex items-start gap-2.5">
                  <FeedPersonAvatar
                    variant={c.authorAvatar ?? 'ramida'}
                    name={c.author}
                    sizeClass="w-8 h-8"
                  />
                  <div className="flex-1 rounded-2xl bg-[#FDF2F4] px-3.5 py-2 border border-[#F1DCE1]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1B4332]">{c.author}</span>
                      <span className="text-[10.5px] text-[#5B7568]">
                        {c.createdAt ? formatThaiRelativeTime(c.createdAt, Date.now()) : c.timeAgo}
                      </span>
                    </div>
                    <p className="text-xs text-[#1B4332]/90 mt-0.5 leading-relaxed">{c.text}</p>
                  </div>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleSubmitComment}
            className="px-4 py-3 pb-safe bg-[#FFF7F8] border-t border-[#EED5DC] flex items-center gap-2 shrink-0"
          >
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.displayName}
                className="w-8 h-8 rounded-full object-cover object-top shrink-0 border border-[#D4AF37]/60"
              />
            ) : (
              <FeedPersonAvatar variant="ramida" name={user.displayName} sizeClass="w-8 h-8" />
            )}
            <input
              type="text"
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              placeholder="เขียนความคิดเห็นถึงคลิปนี้..."
              className="flex-1 min-h-[40px] px-3.5 rounded-full bg-white border border-[#E6CCD2] text-xs sm:text-sm text-[#1B4332] placeholder:text-[#6B7F75] focus:outline-none focus:border-[#D4AF37]"
            />
            <button
              type="submit"
              disabled={!commentInput.trim()}
              aria-label="ส่งความคิดเห็น"
              className="w-9 h-9 rounded-full bg-[#D4AF37] hover:bg-[#C39B28] text-white flex items-center justify-center cursor-pointer disabled:opacity-45 shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
