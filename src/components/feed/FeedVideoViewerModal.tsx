import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AtSign,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clapperboard,
  Globe,
  Link2,
  Loader2,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Pause,
  Play,
  Search,
  Send,
  Share2,
  Smile,
  Sparkles,
  ThumbsUp,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  CanonicalReactionKind,
  FeedMediaItem,
  FeedPost,
} from '../../types/feed';
import type { UserIdentity } from '../../types/popsocial';
import { FeedPersonAvatar, FeedPostSceneArtwork } from './FeedArtwork';
import { FeedCommentSection, countAllComments } from './FeedCommentSection';
import { getReactionMeta } from './AnimatedReactionBar';
import { getFeedTextOverlayBadgeClass } from './FeedPostMediaEditorModal';
import {
  STORY_MUSIC_CATALOG,
  formatSecondsMmSs,
  getStoryEffectFilterClass,
  getStoryEffectOverlayTintClass,
  getStoryOverlayPositionClass,
  getStoryVideoTransformClass,
  isInternalLibraryMusicTrack,
  type StoryOverlayItem,
} from './storiesAndClipsData';
import {
  DEFAULT_AUDIO_MIX,
  applyVideoManualAudioMix,
  normalizeAudioMix,
  resolveEffectiveMusicDurationSec,
  storyAudioEngine,
  type StoryAudioState,
} from '../../utils/storyMusicEngine';
import { formatThaiRelativeTime } from '../../utils/relativeTime';
import {
  applyMobileInlineVideoAttributes,
  markMobileAudioUnlocked,
  shouldStartMutedForMobileAutoplay,
} from '../../utils/mobileVideoPlayback';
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
import {
  claimAudioForFloatingYouTube,
  registerFloatingYouTubeCloseHandler,
  setModalMusicOwnerActive,
} from '../../utils/singleAudioManager';
import {
  getGlobalFeedMuted,
  setFeedInlineAutoplaySuspended,
  setGlobalFeedMuted,
  subscribeGlobalFeedMuted,
} from '../../utils/feedInlineAutoplay';
import {
  isCloudVideoHydrationFailed,
  subscribeCloudVideoHydrationFailed,
} from '../../utils/localVideoStore';
import { useFloatingYouTube } from '../../context/FloatingYouTubeContext';

const VIEWER_QUICK_EMOJIS = ['❤️', '😂', '😮', '😍', '👏', '🔥', '👍', '🙌'] as const;

const VIEWER_QUICK_GIF_REACTIONS = [
  { id: 'gif-cheer', badge: 'GIF', text: '🎉 ยินดีด้วยเลย!' },
  { id: 'gif-fire', badge: 'GIF', text: '🔥 สุดปังมาก!' },
  { id: 'gif-clap', badge: 'GIF', text: '👏 เก่งมากเลย!' },
  { id: 'gif-love', badge: 'GIF', text: '❤️ น่ารักสุดๆ!' },
  { id: 'gif-vibe', badge: 'GIF', text: '✨ ดีต่อใจมาก!' },
] as const;

const formatCompactCount = (count: number): string => {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (count >= 10_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(count);
};

const parseDurationLabelToSec = (label?: string): number => {
  if (!label) return 24;
  const parts = label.split(':').map((p) => Number.parseInt(p, 10));
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return Math.max(5, parts[0] * 60 + parts[1]);
  }
  return 24;
};

const renderViewerOverlays = (overlays?: StoryOverlayItem[]) => {
  if (!overlays || overlays.length === 0) return null;
  return overlays.map((ov) => (
    <div
      key={ov.id}
      className={`absolute z-10 max-w-[86%] pointer-events-none ${getStoryOverlayPositionClass(
        ov.xPct,
        ov.yPct,
        ov.zone
      )}`}
    >
      <div
        className={`rounded-2xl font-bold text-center break-words leading-snug px-3.5 py-1.5 text-xs sm:text-sm ${getFeedTextOverlayBadgeClass(
          ov.styleVariant
        )}`}
      >
        {ov.content}
      </div>
    </div>
  ));
};

export interface FeedVideoViewerModalProps {
  post: FeedPost;
  initialMediaIndex?: number;
  reelPosts?: FeedPost[];
  onSelectReelPost?: (postId: string) => void;
  resolveAuthorDisplay?: (targetPost: FeedPost) => { name: string; avatarUrl?: string };
  user: UserIdentity;
  currentUserId?: string;
  isOwner: boolean;
  displayAuthorName: string;
  displayAuthorAvatarUrl?: string;
  nowMs: number;
  isOverlayOpen?: boolean;
  onClose: () => void;
  onToggleLike: (postId: string, chosenReaction?: CanonicalReactionKind) => void;
  onToggleFollow?: (postId: string) => void;
  onToggleSave: (postId: string) => void;
  onSharePost: (post: FeedPost) => void;
  onOpenPostOptions: (postId: string) => void;
  onAddComment: (
    postId: string,
    payload: {
      text: string;
      imageUrl?: string;
      parentCommentId?: string;
    }
  ) => void;
  onReactComment: (
    postId: string,
    commentId: string,
    parentCommentId: string | undefined,
    chosenReaction?: CanonicalReactionKind
  ) => void;
  onPinComment: (postId: string, commentId: string, parentCommentId?: string) => void;
  onDeleteComment: (postId: string, commentId: string, parentCommentId?: string) => void;
  onEditComment: (
    postId: string,
    commentId: string,
    parentCommentId: string | undefined,
    nextText: string
  ) => void;
  onCopyComment: (text: string) => void;
}

export const FeedVideoViewerModal: React.FC<FeedVideoViewerModalProps> = ({
  post,
  initialMediaIndex = 0,
  reelPosts = [],
  onSelectReelPost,
  resolveAuthorDisplay,
  user,
  currentUserId,
  isOwner,
  displayAuthorName,
  displayAuthorAvatarUrl,
  nowMs,
  isOverlayOpen = false,
  onClose,
  onToggleLike,
  onToggleFollow,
  onToggleSave,
  onSharePost,
  onOpenPostOptions,
  onAddComment,
  onReactComment,
  onPinComment,
  onDeleteComment,
  onEditComment,
  onCopyComment,
}) => {
  // Build normalized list of media items (supports multi-media posts, single uploadedMediaUrl, or scene video posts)
  const videoItems = useMemo<FeedMediaItem[]>(() => {
    if (post.media && post.media.length > 0) {
      return post.media;
    }
    if (post.uploadedMediaUrl) {
      return [
        {
          id: `${post.id}-single`,
          kind: post.mediaType === 'video' ? 'video' : 'image',
          url: post.uploadedMediaUrl,
          fileName: post.uploadedMediaFileName,
        },
      ];
    }
    return [];
  }, [post.id, post.media, post.mediaType, post.uploadedMediaFileName, post.uploadedMediaUrl]);

  const [mediaIndex, setMediaIndex] = useState<number>(() =>
    Math.max(0, Math.min(initialMediaIndex, Math.max(0, videoItems.length - 1)))
  );

  // Story-cloned unified playback & audio state
  const normalizedAudioMix = useMemo(
    () => normalizeAudioMix(post.audioMix ?? DEFAULT_AUDIO_MIX),
    [post.audioMix]
  );
  const { audioTargetLang } = useTranslationPreferences();
  const [audioMode, setAudioMode] = useState<'original' | 'translated'>('original');
  const [dubSnapshot, setDubSnapshot] = useState<VideoDubSnapshot>(() =>
    videoAudioDubEngine.getSnapshot()
  );
  const dubOwnerId = `video-viewer-${post.id}`;

  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => getGlobalFeedMuted());
  const [videoAudioBlocked, setVideoAudioBlocked] = useState<boolean>(() =>
    !getGlobalFeedMuted() && shouldStartMutedForMobileAutoplay()
  );
  const [, setCloudFailTick] = useState(0);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState<number>(() =>
    parseDurationLabelToSec(post.videoDuration)
  );
  const [audioState, setAudioState] = useState<StoryAudioState>(() => storyAudioEngine.getState());
  const [centerCue, setCenterCue] = useState<'play' | 'pause' | null>(null);

  // Facebook-style full-screen overlay UI state
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [commentDrawerOpen, setCommentDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [commentDraft, setCommentDraft] = useState('');
  const [emojiTrayOpen, setEmojiTrayOpen] = useState(false);
  const [gifTrayOpen, setGifTrayOpen] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const [touchDragY, setTouchDragY] = useState<number>(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const commentInputRef = useRef<HTMLInputElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; ts: number; lockedAxis: 'x' | 'y' | null } | null>(null);
  const suppressStageClickRef = useRef<boolean>(false);
  const suppressClickTimerRef = useRef<number | null>(null);
  const lastWheelNavRef = useRef<number>(0);
  const cueTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastVideoSrcRef = useRef<string>('');
  const playInFlightRef = useRef<boolean>(false);
  const pausedByFloatingYouTubeRef = useRef<boolean>(false);

  const isPostOwner = Boolean(
    isOwner ||
      (currentUserId && post.authorId && post.authorId === currentUserId) ||
      post.authorId === 'local-owner'
  );

  const activeItem = videoItems[mediaIndex] ?? null;
  const activeVideoUrl = activeItem?.url ?? '';
  const isRealVideo = Boolean(
    activeItem && activeItem.kind === 'video' && activeItem.url && !activeItem.url.startsWith('data:image/')
  );
  const isSceneVideo = !activeItem && Boolean(post.mediaScene);
  const isMusicFocusedPost = Boolean(post.musicTrack);
  // Keep video & audio playing continuously while reading/typing comments (Facebook-style!)
  const isViewerPaused = paused || searchOpen;
  const isDubActivelySpeaking =
    !isMusicFocusedPost &&
    audioMode === 'translated' &&
    dubSnapshot.ownerId === dubOwnerId &&
    dubSnapshot.state === 'speaking';
  const isHookBlockedByAutoplay = Boolean(
    post.musicTrack &&
      audioState.trackId === post.musicTrack.id &&
      audioState.blockedByAutoplay &&
      !muted
  );
  const isEffectiveMutedUi = muted || videoAudioBlocked || isHookBlockedByAutoplay;

  const effectiveReelPosts = useMemo<FeedPost[]>(() => {
    if (reelPosts.length === 0) return [post];
    return reelPosts.some((p) => p.id === post.id) ? reelPosts : [post, ...reelPosts];
  }, [post, reelPosts]);

  const currentReelIndex = useMemo(
    () => Math.max(0, effectiveReelPosts.findIndex((p) => p.id === post.id)),
    [effectiveReelPosts, post.id]
  );

  const canBrowseReel = Boolean(onSelectReelPost && effectiveReelPosts.length > 1);

  // Background queue peek for subtle minimal "ถัดไป [ผู้โพสต์] • [เวลา]" prompt
  const nextReelPost = useMemo<FeedPost | null>(() => {
    if (!canBrowseReel) return null;
    const nextIdx = (currentReelIndex + 1) % effectiveReelPosts.length;
    const candidate = effectiveReelPosts[nextIdx];
    return candidate && candidate.id !== post.id ? candidate : null;
  }, [canBrowseReel, currentReelIndex, effectiveReelPosts, post.id]);

  const nextReelAuthor = useMemo(() => {
    if (!nextReelPost) return null;
    return resolveAuthorDisplay
      ? resolveAuthorDisplay(nextReelPost)
      : { name: nextReelPost.authorName, avatarUrl: nextReelPost.authorAvatarUrl };
  }, [nextReelPost, resolveAuthorDisplay]);

  // Cleanly reset per-clip state when switching to another clip in the continuous reel
  useEffect(() => {
    setMediaIndex(Math.max(0, Math.min(initialMediaIndex, Math.max(0, videoItems.length - 1))));
    setCurrentTimeSec(0);
    setDurationSec(parseDurationLabelToSec(post.videoDuration));
    setPaused(false);
    setIsBuffering(false);
    setCaptionExpanded(false);
    setSearchOpen(false);
    setSearchQuery('');
    setEmojiTrayOpen(false);
    setGifTrayOpen(false);
  }, [initialMediaIndex, post.id, post.videoDuration, videoItems.length]);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setFeedbackToast(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setFeedbackToast(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  const flashCenterCue = useCallback((cue: 'play' | 'pause') => {
    if (cueTimerRef.current !== null) {
      window.clearTimeout(cueTimerRef.current);
    }
    setCenterCue(cue);
    cueTimerRef.current = window.setTimeout(() => {
      setCenterCue(null);
      cueTimerRef.current = null;
    }, 650);
  }, []);

  const handleSelectReelById = useCallback(
    (targetPostId: string, closeComments = true) => {
      if (targetPostId === post.id) {
        if (closeComments) setCommentDrawerOpen(false);
        setPaused(false);
        const vid = videoRef.current;
        if (vid && vid.paused) {
          vid.play().catch(() => {});
        }
        return;
      }
      if (!onSelectReelPost) return;
      if (closeComments) {
        setCommentDrawerOpen(false);
      }
      onSelectReelPost(targetPostId);
    },
    [onSelectReelPost, post.id]
  );

  const handleNavigateReel = useCallback(
    (direction: 1 | -1) => {
      if (!onSelectReelPost || effectiveReelPosts.length <= 1) return;
      const nextIndex =
        (currentReelIndex + direction + effectiveReelPosts.length) % effectiveReelPosts.length;
      const nextPost = effectiveReelPosts[nextIndex];
      if (!nextPost || nextPost.id === post.id) return;
      const authorMeta = resolveAuthorDisplay
        ? resolveAuthorDisplay(nextPost)
        : { name: nextPost.authorName };
      setCommentDrawerOpen(false);
      onSelectReelPost(nextPost.id);
      showToast(
        direction > 0
          ? `คลิปถัดไป · ${authorMeta.name}`
          : `คลิปก่อนหน้า · ${authorMeta.name}`
      );
    },
    [
      currentReelIndex,
      effectiveReelPosts,
      onSelectReelPost,
      post.id,
      resolveAuthorDisplay,
      showToast,
    ]
  );

  const handleCloseClean = useCallback(() => {
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    videoAudioDubEngine.stop();
    storyAudioEngine.stop();
    storyAudioEngine.setMuted(false);
    onClose();
  }, [onClose]);

  const effectiveMusicDurationSec = resolveEffectiveMusicDurationSec(normalizedAudioMix, {
    hasVideo: true,
    videoDurationSec: durationSec,
    isUserUploaded: Boolean(post.musicTrack?.isUserUploaded),
  });

  // Deterministic helper that starts OR unmutes/restarts this video post's hook music reliably
  // (never silently no-ops after storyAudioEngine.stop() or autoplay block)
  const startOrSyncViewerMusic = useCallback(
    (targetMuted: boolean) => {
      const rawTrack = post.musicTrack;
      if (!rawTrack) return;
      const hydratedTrack = rawTrack.audioUrl
        ? rawTrack
        : (STORY_MUSIC_CATALOG.find((t) => t.id === rawTrack.id) ?? rawTrack);
      const currentState = storyAudioEngine.getState();

      if (targetMuted) {
        if (currentState.trackId === hydratedTrack.id) {
          storyAudioEngine.setMuted(true);
        }
        return;
      }

      const isAlreadyAudiblyPlaying =
        currentState.trackId === hydratedTrack.id &&
        (currentState.isPlaying || currentState.isLoading) &&
        !currentState.blockedByAutoplay;

      if (isAlreadyAudiblyPlaying) {
        if (currentState.isMuted) {
          storyAudioEngine.setMuted(false);
        }
        storyAudioEngine.setVolume(normalizedAudioMix.musicVolumePct / 100);
        storyAudioEngine.setMaxPlayDurationSec(effectiveMusicDurationSec);
        return;
      }

      void storyAudioEngine.playTrack(hydratedTrack, {
        loop: true,
        startMuted: false,
        volume: normalizedAudioMix.musicVolumePct / 100,
        startAtSec: normalizedAudioMix.musicStartSec,
        maxPlayDurationSec: effectiveMusicDurationSec,
      });
    },
    [
      effectiveMusicDurationSec,
      normalizedAudioMix.musicStartSec,
      normalizedAudioMix.musicVolumePct,
      post.musicTrack,
    ]
  );

  const startOrSyncViewerMusicRef = useRef(startOrSyncViewerMusic);
  startOrSyncViewerMusicRef.current = startOrSyncViewerMusic;
  const isViewerPausedRef = useRef(isViewerPaused);
  isViewerPausedRef.current = isViewerPaused;
  const isDubActivelySpeakingRef = useRef(isDubActivelySpeaking);
  isDubActivelySpeakingRef.current = isDubActivelySpeaking;
  const normalizedAudioMixRef = useRef(normalizedAudioMix);
  normalizedAudioMixRef.current = normalizedAudioMix;

  // Subscribe to Single Source of Truth Global Audio Mute state across Feed, Full-screen & Floating Player
  useEffect(() => {
    setMuted(getGlobalFeedMuted());
    return subscribeGlobalFeedMuted((nextMuted) => {
      setMuted(nextMuted);
      if (!nextMuted) {
        setVideoAudioBlocked(false);
      }
    });
  }, []);

  // Reverse Handover: when Floating YouTube closes (X), synchronously restore hook audio & video audio
  // inside the user's tap gesture without jumping to another post or triggering a stuck loading spinner
  useEffect(() => {
    return registerFloatingYouTubeCloseHandler(() => {
      const wasHandedToYouTube = pausedByFloatingYouTubeRef.current;
      pausedByFloatingYouTubeRef.current = false;
      if (wasHandedToYouTube) {
        setPaused(false);
      }
      const nextGlobalMuted = getGlobalFeedMuted();
      if (!nextGlobalMuted && !isViewerPausedRef.current) {
        const vid = videoRef.current;
        if (vid) {
          const targetVidMuted = isDubActivelySpeakingRef.current;
          vid.defaultMuted = targetVidMuted;
          applyVideoManualAudioMix(vid, normalizedAudioMixRef.current, targetVidMuted);
          if (vid.paused && !playInFlightRef.current) {
            playInFlightRef.current = true;
            vid.play()
              .then(() => {
                playInFlightRef.current = false;
                setIsBuffering(false);
              })
              .catch(() => {
                playInFlightRef.current = false;
                setIsBuffering(false);
              });
          }
        }
        startOrSyncViewerMusicRef.current(isDubActivelySpeakingRef.current);
      }
    });
  }, []);

  // Re-render if cloud video chunk hydration fails so 'กำลังโหลดวิดีโอ...' never spins infinitely
  useEffect(() => {
    return subscribeCloudVideoHydrationFailed(() => {
      setCloudFailTick((n) => n + 1);
    });
  }, []);

  // Synchronous user-gesture Mute/Unmute synced 100% with Global Audio State + Hook Audio Engine
  const handleToggleMute = useCallback(() => {
    const nextMuted = !isEffectiveMutedUi;
    setVideoAudioBlocked(false);
    setMuted(nextMuted);
    setGlobalFeedMuted(nextMuted);

    if (nextMuted) {
      videoAudioDubEngine.pause(dubOwnerId);
    }

    const vid = videoRef.current;
    if (vid) {
      const targetVidMuted = nextMuted || isDubActivelySpeaking;
      vid.defaultMuted = targetVidMuted;
      applyVideoManualAudioMix(vid, normalizedAudioMix, targetVidMuted);
      if (!nextMuted && vid.paused && !isViewerPaused && !playInFlightRef.current) {
        playInFlightRef.current = true;
        vid.play()
          .then(() => {
            playInFlightRef.current = false;
            setIsBuffering(false);
          })
          .catch(() => {
            playInFlightRef.current = false;
            setIsBuffering(false);
          });
      }
    }

    if (post.musicTrack) {
      const targetMusicMuted = nextMuted || isDubActivelySpeaking;
      if (targetMusicMuted) {
        storyAudioEngine.setMuted(true);
      } else if (!isViewerPaused) {
        startOrSyncViewerMusic(false);
      }
    }

    showToast(nextMuted ? 'ปิดเสียงแล้ว' : 'เปิดเสียงแล้ว');
  }, [
    dubOwnerId,
    isDubActivelySpeaking,
    isEffectiveMutedUi,
    isViewerPaused,
    normalizedAudioMix,
    post.musicTrack,
    showToast,
    startOrSyncViewerMusic,
  ]);

  const handleUnlockAudio = useCallback(() => {
    markMobileAudioUnlocked();
    setVideoAudioBlocked(false);
    setMuted(false);
    setGlobalFeedMuted(false);

    const vid = videoRef.current;
    if (vid) {
      const targetVidMuted = isDubActivelySpeaking;
      vid.defaultMuted = targetVidMuted;
      applyVideoManualAudioMix(vid, normalizedAudioMix, targetVidMuted);
      if (vid.paused && !isViewerPaused && !playInFlightRef.current) {
        playInFlightRef.current = true;
        vid.play()
          .then(() => {
            playInFlightRef.current = false;
            setIsBuffering(false);
          })
          .catch(() => {
            playInFlightRef.current = false;
            setIsBuffering(false);
          });
      }
    }

    if (post.musicTrack && !isViewerPaused) {
      startOrSyncViewerMusic(isDubActivelySpeaking);
    }
  }, [isDubActivelySpeaking, isViewerPaused, normalizedAudioMix, post.musicTrack, startOrSyncViewerMusic]);

  // Subscribe to translated video audio engine
  useEffect(() => {
    setDubSnapshot(videoAudioDubEngine.getSnapshot());
    const unsub = videoAudioDubEngine.subscribe(setDubSnapshot);
    return () => {
      unsub();
      videoAudioDubEngine.stop(dubOwnerId);
    };
  }, [dubOwnerId]);

  // Drive translated audio narration for spoken videos ONLY (never synthesize voice over attached music tracks)
  useEffect(() => {
    if (isMusicFocusedPost || audioMode !== 'translated') {
      videoAudioDubEngine.stop(dubOwnerId);
      return;
    }
    if (isViewerPaused || muted || videoAudioBlocked) {
      videoAudioDubEngine.pause(dubOwnerId);
      return;
    }
    void videoAudioDubEngine.startTranslatedAudio({
      ownerId: dubOwnerId,
      scriptText: post.content || '',
      targetLang: audioTargetLang,
      loop: true,
    });
  }, [
    isMusicFocusedPost,
    audioMode,
    isViewerPaused,
    muted,
    videoAudioBlocked,
    audioTargetLang,
    post.content,
    dubOwnerId,
  ]);

  // Subscribe to Story audio engine (exact StoryViewerModal standard)
  useEffect(() => {
    videoAudioDubEngine.stop();
    const unsub = storyAudioEngine.subscribe(setAudioState);
    return () => {
      unsub();
      videoAudioDubEngine.stop();
      storyAudioEngine.stop();
      storyAudioEngine.setMuted(false);
      if (cueTimerRef.current !== null) window.clearTimeout(cueTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (suppressClickTimerRef.current !== null) window.clearTimeout(suppressClickTimerRef.current);
    };
  }, []);

  // Claim modal music ownership + suspend Feed inline autoplay while full-screen viewer is open
  // so background Feed cards deactivating NEVER kill this viewer's hook music
  useEffect(() => {
    setModalMusicOwnerActive(true);
    setFeedInlineAutoplaySuspended(true, 'feed-video-viewer');
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      setModalMusicOwnerActive(false);
      setFeedInlineAutoplaySuspended(false, 'feed-video-viewer');
    };
  }, []);

  // Safety guard: never allow center buffering spinner to stay stuck indefinitely
  useEffect(() => {
    if (!isBuffering) return;
    if (isViewerPaused) {
      setIsBuffering(false);
      return;
    }
    const guardTimer = window.setTimeout(() => {
      const vid = videoRef.current;
      if (!vid || vid.readyState >= 2 || !vid.paused) {
        setIsBuffering(false);
      } else {
        setIsBuffering(false);
      }
    }, 3200);
    return () => window.clearTimeout(guardTimer);
  }, [isBuffering, isViewerPaused, post.id, activeVideoUrl]);

  const lastVideoTimeRef = useRef<number>(0);

  const { openTrack: openFloatingYouTube } = useFloatingYouTube();

  // Play synchronized post hook music track via Story audio engine (auto-synced to video length & mute state)
  useEffect(() => {
    lastVideoTimeRef.current = 0;
    const rawTrack = post.musicTrack;
    if (!rawTrack) {
      storyAudioEngine.stop();
      return;
    }
    if (isViewerPaused) {
      storyAudioEngine.pause();
      return;
    }
    startOrSyncViewerMusic(muted || isDubActivelySpeaking);
  }, [
    post.id,
    post.musicTrack?.id,
    muted,
    isViewerPaused,
    isDubActivelySpeaking,
    startOrSyncViewerMusic,
  ]);

  // Stop viewer music cleanly only when switching away from a post with music or unmounting
  useEffect(() => {
    return () => {
      storyAudioEngine.stop();
    };
  }, [post.id]);

  // Live-update music playback duration window as soon as <video> metadata reports exact clip duration
  useEffect(() => {
    if (!post.musicTrack) return;
    if (storyAudioEngine.getState().trackId === post.musicTrack.id) {
      storyAudioEngine.setMaxPlayDurationSec(effectiveMusicDurationSec);
    }
  }, [post.musicTrack?.id, effectiveMusicDurationSec]);

  // Reliable HTML5 video starter that deduplicates play() calls so mobile Safari/Chrome never stalls
  const tryStartVideoPlayback = useCallback(
    (el: HTMLVideoElement | null, forceRestart = false) => {
      if (!el) return;
      applyMobileInlineVideoAttributes(el);
      const effectiveMuted =
        muted ||
        videoAudioBlocked ||
        isDubActivelySpeaking ||
        normalizedAudioMix.muteOriginal ||
        normalizedAudioMix.originalVolumePct <= 0;
      el.defaultMuted = effectiveMuted;
      applyVideoManualAudioMix(el, normalizedAudioMix, effectiveMuted);
      if (isViewerPaused) {
        if (!el.paused) el.pause();
        return;
      }
      if (!forceRestart && !el.paused && el.readyState >= 2) {
        setIsBuffering(false);
        return;
      }
      if (playInFlightRef.current && !forceRestart) {
        return;
      }
      playInFlightRef.current = true;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            playInFlightRef.current = false;
            setIsBuffering(false);
          })
          .catch((err: unknown) => {
            playInFlightRef.current = false;
            const errName = (err as { name?: string } | null)?.name ?? '';
            if (errName === 'AbortError') return;
            // If mobile browser blocks unmuted autoplay, switch to muted and retry WITHOUT aborting buffered data
            if (!effectiveMuted) {
              el.defaultMuted = true;
              el.muted = true;
              setVideoAudioBlocked(true);
              el.play()
                .then(() => setIsBuffering(false))
                .catch(() => {
                  setIsBuffering(false);
                });
            } else {
              setIsBuffering(false);
            }
          });
      } else {
        playInFlightRef.current = false;
      }
    },
    [isDubActivelySpeaking, isViewerPaused, muted, normalizedAudioMix, videoAudioBlocked]
  );

  // Sync persistent HTML5 video element across clip switches, async URL hydration, and comment open/close
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !isRealVideo || !activeVideoUrl) return;
    const srcChanged = lastVideoSrcRef.current !== activeVideoUrl;
    if (srcChanged) {
      lastVideoSrcRef.current = activeVideoUrl;
      playInFlightRef.current = false;
      applyMobileInlineVideoAttributes(vid);
      if (vid.getAttribute('src') !== activeVideoUrl) {
        vid.src = activeVideoUrl;
      }
      try {
        vid.currentTime = 0;
      } catch {
        // Ignore seek errors before metadata is loaded
      }
      // Flush previous clip pipeline ONCE when src actually changes
      vid.load();
    }
    tryStartVideoPlayback(vid, srcChanged);

    // Gentle single retry (NEVER calls vid.load() which aborts in-flight mobile buffering!)
    if (isViewerPaused) return;
    const t1 = window.setTimeout(() => {
      const el = videoRef.current;
      if (el && el.paused && !isViewerPaused && el.readyState >= 2) {
        tryStartVideoPlayback(el, false);
      }
    }, 650);
    return () => {
      window.clearTimeout(t1);
    };
  }, [tryStartVideoPlayback, isRealVideo, isViewerPaused, mediaIndex, post.id, activeVideoUrl, commentDrawerOpen]);

  // Recover playback immediately if mobile Safari suspended autoplay until the user's first touch anywhere in the viewer
  useEffect(() => {
    if (!isRealVideo || isViewerPaused) return;
    const onFirstMobileTouch = () => {
      const vid = videoRef.current;
      if (vid && vid.paused && !isViewerPaused) {
        tryStartVideoPlayback(vid, true);
      }
    };
    window.addEventListener('touchstart', onFirstMobileTouch, { passive: true });
    return () => window.removeEventListener('touchstart', onFirstMobileTouch);
  }, [isRealVideo, isViewerPaused, tryStartVideoPlayback]);

  // Native non-passive touchmove guard on the video stage so iOS Safari / Android Chrome NEVER hijack
  // vertical clip swipes for pull-to-refresh or page rubber-band bounce (which fires touchcancel)
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl || commentDrawerOpen || isOverlayOpen) return;

    const onNativeTouchMove = (e: TouchEvent) => {
      const start = touchStartRef.current;
      if (!start || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dy) >= Math.abs(dx) && Math.abs(dy) > 6) {
        if (e.cancelable) {
          e.preventDefault();
        }
      }
    };

    stageEl.addEventListener('touchmove', onNativeTouchMove, { passive: false });
    return () => stageEl.removeEventListener('touchmove', onNativeTouchMove);
  }, [commentDrawerOpen, isOverlayOpen]);

  // Smooth playback clock for scene-based video posts (when no raw HTMLVideoElement is present)
  useEffect(() => {
    if (!isSceneVideo || isViewerPaused) return;
    const total = Math.max(5, durationSec);
    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dtSec = (now - lastTs) / 1000;
      lastTs = now;
      setCurrentTimeSec((prev) => {
        const next = prev + dtSec;
        return next >= total ? 0 : next;
      });
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isSceneVideo, isViewerPaused, durationSec]);

  // Keyboard shortcuts (Escape / Space / Left / Right) matching StoryViewerModal
  useEffect(() => {
    if (isOverlayOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      const isTyping = targetTag === 'INPUT' || targetTag === 'TEXTAREA';

      if (e.key === 'Escape') {
        e.stopPropagation();
        if (commentDrawerOpen) {
          setCommentDrawerOpen(false);
        } else if (searchOpen) {
          setSearchOpen(false);
          setSearchQuery('');
        } else if (emojiTrayOpen || gifTrayOpen) {
          setEmojiTrayOpen(false);
          setGifTrayOpen(false);
        } else {
          handleCloseClean();
        }
        return;
      }

      if (isTyping) return;

      if (e.key === ' ') {
        e.preventDefault();
        setPaused((prev) => {
          const next = !prev;
          flashCenterCue(next ? 'pause' : 'play');
          return next;
        });
      } else if (e.key === 'ArrowDown' && canBrowseReel && !commentDrawerOpen) {
        e.preventDefault();
        handleNavigateReel(1);
      } else if (e.key === 'ArrowUp' && canBrowseReel && !commentDrawerOpen) {
        e.preventDefault();
        handleNavigateReel(-1);
      } else if (e.key === 'ArrowRight' && videoItems.length > 1) {
        e.preventDefault();
        setMediaIndex((prev) => (prev + 1) % videoItems.length);
        setCurrentTimeSec(0);
      } else if (e.key === 'ArrowLeft' && videoItems.length > 1) {
        e.preventDefault();
        setMediaIndex((prev) => (prev - 1 + videoItems.length) % videoItems.length);
        setCurrentTimeSec(0);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    canBrowseReel,
    commentDrawerOpen,
    emojiTrayOpen,
    flashCenterCue,
    gifTrayOpen,
    handleCloseClean,
    handleNavigateReel,
    isOverlayOpen,
    searchOpen,
    videoItems.length,
  ]);

  const markSwipeHandled = () => {
    suppressStageClickRef.current = true;
    if (suppressClickTimerRef.current !== null) {
      window.clearTimeout(suppressClickTimerRef.current);
    }
    suppressClickTimerRef.current = window.setTimeout(() => {
      suppressStageClickRef.current = false;
      suppressClickTimerRef.current = null;
    }, 280);
  };

  const handleStageTap = () => {
    if (suppressStageClickRef.current) return;
    if (emojiTrayOpen || gifTrayOpen) {
      setEmojiTrayOpen(false);
      setGifTrayOpen(false);
      return;
    }
    const vid = videoRef.current;
    if (isRealVideo && vid && !paused && vid.paused) {
      // On mobile where autoplay paused unexpectedly, tapping stage resumes playback immediately
      tryStartVideoPlayback(vid);
      flashCenterCue('play');
      return;
    }
    setPaused((prev) => {
      const next = !prev;
      if (vid) {
        if (next) {
          vid.pause();
        } else {
          vid.play().catch(() => {});
        }
      }
      flashCenterCue(next ? 'pause' : 'play');
      return next;
    });
  };

  const isTouchFromInteractiveControl = (target: EventTarget | null): boolean => {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest('button, input, textarea, select, a, [data-no-stage-swipe="true"]'));
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isOverlayOpen || commentDrawerOpen) return;
    if (e.touches.length !== 1) {
      touchStartRef.current = null;
      setTouchDragY(0);
      return;
    }
    if (isTouchFromInteractiveControl(e.target)) {
      touchStartRef.current = null;
      return;
    }
    const t = e.touches[0];
    if (t) {
      touchStartRef.current = { x: t.clientX, y: t.clientY, ts: Date.now(), lockedAxis: null };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    if (!start || isOverlayOpen || commentDrawerOpen) return;
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;

    if (!start.lockedAxis && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
      start.lockedAxis = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x';
    }

    if (start.lockedAxis === 'y' && canBrowseReel) {
      // Smooth damped vertical drag visual feedback on mobile touch
      const clamped = Math.max(-72, Math.min(72, dy * 0.32));
      setTouchDragY(clamped);
    }
  };

  const handleTouchCancel = () => {
    touchStartRef.current = null;
    setTouchDragY(0);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    setTouchDragY(0);
    if (isOverlayOpen || commentDrawerOpen) {
      touchStartRef.current = null;
      return;
    }
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const t = e.changedTouches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const elapsedMs = Math.max(1, Date.now() - start.ts);
    const velocityY = Math.abs(dy) / elapsedMs;
    const isQuickVerticalFlick = Math.abs(dy) >= 34 && velocityY >= 0.35;

    if (Math.abs(dy) >= Math.abs(dx)) {
      // Swipe up -> smoothly advance to next clip/post in the continuous reel
      if ((dy < -46 || (dy < -34 && isQuickVerticalFlick)) && canBrowseReel) {
        markSwipeHandled();
        handleNavigateReel(1);
        return;
      }
      // Swipe down -> previous clip if available (or wrap smoothly if multiple clips, close on deliberate long pull at clip #1)
      if (dy > 46 || (dy > 34 && isQuickVerticalFlick)) {
        if (canBrowseReel && currentReelIndex > 0) {
          markSwipeHandled();
          handleNavigateReel(-1);
          return;
        }
        if (dy > 115) {
          markSwipeHandled();
          handleCloseClean();
          return;
        }
        if (canBrowseReel) {
          markSwipeHandled();
          handleNavigateReel(-1);
          return;
        }
      }
    } else if (videoItems.length > 1 && Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy)) {
      markSwipeHandled();
      if (dx < 0) {
        setMediaIndex((prev) => (prev + 1) % videoItems.length);
      } else {
        setMediaIndex((prev) => (prev - 1 + videoItems.length) % videoItems.length);
      }
      setCurrentTimeSec(0);
    }
  };

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!canBrowseReel || commentDrawerOpen || searchOpen || isOverlayOpen) return;
    if (Math.abs(e.deltaY) < 40) return;
    const now = Date.now();
    if (now - lastWheelNavRef.current < 650) return;
    lastWheelNavRef.current = now;
    handleNavigateReel(e.deltaY > 0 ? 1 : -1);
  };

  const handleSeekChange = (nextSec: number) => {
    setCurrentTimeSec(nextSec);
    if (videoRef.current && Number.isFinite(nextSec)) {
      videoRef.current.currentTime = nextSec;
    }
  };

  const handleSubmitQuickComment = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = commentDraft.trim();
    if (!cleaned) return;
    onAddComment(post.id, { text: cleaned });
    setCommentDraft('');
    setEmojiTrayOpen(false);
    setGifTrayOpen(false);
    commentInputRef.current?.blur();
    showToast('ส่งความคิดเห็นแล้ว');
  };

  const handleInsertMention = () => {
    const mentionPrefix = `@${displayAuthorName} `;
    setCommentDraft((prev) => (prev.includes(mentionPrefix) ? prev : `${prev}${mentionPrefix}`));
    setEmojiTrayOpen(false);
    setGifTrayOpen(false);
    commentInputRef.current?.focus();
  };

  const handleInsertEmoji = (emoji: string) => {
    setCommentDraft((prev) => `${prev}${emoji}`);
    commentInputRef.current?.focus();
  };

  const handleSendGifReaction = (text: string) => {
    onAddComment(post.id, { text });
    setGifTrayOpen(false);
    showToast(`ส่ง ${text} แล้ว`);
  };

  const totalCommentsCount = countAllComments(post.comments);
  const activeReactionMeta = post.likedByMe ? getReactionMeta(post.myReaction ?? 'like') : undefined;

  // Search results inside viewer (matches post caption, hashtags, or comments)
  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ id: string; label: string; snippet: string }> = [];
    if (post.content.toLowerCase().includes(q)) {
      results.push({ id: 'caption', label: 'แคปชันโพสต์', snippet: post.content });
    }
    post.comments.forEach((c) => {
      if (c.text.toLowerCase().includes(q) || c.author.toLowerCase().includes(q)) {
        results.push({ id: c.id, label: c.author, snippet: c.text });
      }
      c.replies?.forEach((r) => {
        if (r.text.toLowerCase().includes(q) || r.author.toLowerCase().includes(q)) {
          results.push({ id: r.id, label: `${r.author} (ตอบกลับ)`, snippet: r.text });
        }
      });
    });
    return results;
  }, [post.comments, post.content, searchQuery]);

  const filterCls = activeItem ? getStoryEffectFilterClass(activeItem.effectId) : '';
  const tintCls = activeItem ? getStoryEffectOverlayTintClass(activeItem.effectId) : '';
  const hasCustomTransform = Boolean(
    activeItem &&
      ((typeof activeItem.mediaZoom === 'number' && Math.abs(activeItem.mediaZoom - 1) > 0.01) ||
        (typeof activeItem.panNormX === 'number' && Math.abs(activeItem.panNormX) > 0.01) ||
        (typeof activeItem.panNormY === 'number' && Math.abs(activeItem.panNormY) > 0.01))
  );
  const transformCls =
    activeItem && hasCustomTransform
      ? getStoryVideoTransformClass(
          activeItem.mediaZoom ?? 1,
          activeItem.panNormX ?? 0,
          activeItem.panNormY ?? 0
        )
      : '';

  const safeDuration = Math.max(1, durationSec);

  return (
    <div
      className="fixed inset-0 z-[75] h-[100dvh] w-screen bg-black text-white flex flex-col overflow-hidden select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`วิดีโอเต็มจอของ ${displayAuthorName}`}
    >
      {/* MAIN MEDIA STAGE (Smoothly docks to upper split-screen while comments are open — ZERO pause / ZERO remount) */}
      <div
        ref={stageRef}
        className={`relative w-full flex items-center justify-center bg-black overflow-hidden transition-[height] duration-200 ${
          commentDrawerOpen
            ? 'h-[34dvh] min-h-[150px] sm:h-[38dvh] shrink-0'
            : 'flex-1 min-h-0 touch-none overscroll-none'
        }`}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        onWheel={handleStageWheel}
      >
        {/* Interactive Video / Media Canvas */}
        <div
          role="button"
          tabIndex={0}
          onClick={handleStageTap}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleStageTap();
            }
          }}
          aria-label={paused ? 'กดเพื่อเล่นวิดีโอต่อ' : 'กดเพื่อหยุดวิดีโอชั่วคราว'}
          style={
            touchDragY !== 0
              ? { transform: `translate3d(0, ${touchDragY}px, 0)` }
              : undefined
          }
          className={`relative w-full h-full flex items-center justify-center cursor-pointer ${
            touchDragY === 0 ? 'transition-transform duration-150 ease-out' : ''
          }`}
        >
          {isRealVideo && activeItem ? (
            <video
              ref={(el) => {
                videoRef.current = el;
                if (el) {
                  applyMobileInlineVideoAttributes(el);
                } else {
                  lastVideoSrcRef.current = '';
                }
              }}
              src={activeItem.url}
              poster={activeItem.posterUrl}
              preload="auto"
              playsInline
              autoPlay
              loop
              muted={
                muted ||
                videoAudioBlocked ||
                isDubActivelySpeaking ||
                normalizedAudioMix.muteOriginal ||
                normalizedAudioMix.originalVolumePct <= 0
              }
              onLoadStart={(e) => {
                if (e.currentTarget.readyState < 2 && !isViewerPaused) {
                  setIsBuffering(true);
                }
              }}
              onWaiting={(e) => {
                if (!e.currentTarget.paused && !isViewerPaused) {
                  setIsBuffering(true);
                }
              }}
              onStalled={() => setIsBuffering(false)}
              onSuspend={() => setIsBuffering(false)}
              onPause={() => setIsBuffering(false)}
              onLoadedData={(e) => {
                setIsBuffering(false);
                tryStartVideoPlayback(e.currentTarget);
              }}
              onCanPlay={(e) => {
                setIsBuffering(false);
                tryStartVideoPlayback(e.currentTarget);
              }}
              onCanPlayThrough={() => setIsBuffering(false)}
              onPlaying={() => setIsBuffering(false)}
              onError={() => setIsBuffering(false)}
              onLoadedMetadata={(e) => {
                const el = e.currentTarget;
                if (Number.isFinite(el.duration) && el.duration > 0) {
                  setDurationSec(el.duration);
                }
                tryStartVideoPlayback(el);
              }}
              onTimeUpdate={(e) => {
                setIsBuffering(false);
                const nextTime = e.currentTarget.currentTime;
                const prevTime = lastVideoTimeRef.current;
                lastVideoTimeRef.current = nextTime;
                setCurrentTimeSec(nextTime);
                // Keep background music locked to clip start whenever a short video loops back to 0:00
                if (
                  post.musicTrack &&
                  prevTime > 1.5 &&
                  nextTime < 0.45 &&
                  storyAudioEngine.getState().trackId === post.musicTrack.id
                ) {
                  storyAudioEngine.setStartAtSec(normalizedAudioMix.musicStartSec, true);
                }
              }}
              onEnded={() => {
                if (post.musicTrack) {
                  storyAudioEngine.pause();
                }
              }}
              className={`w-full h-full object-contain object-center bg-black ${filterCls} ${transformCls}`}
            />
          ) : activeItem && activeItem.kind === 'video' ? (
            /* Cloud loading or poster-only large video preview */
            <div className="relative w-full h-full flex items-center justify-center bg-[#0A1611]">
              {activeItem.posterUrl ? (
                <img
                  src={activeItem.posterUrl}
                  alt={`ตัวอย่างวิดีโอของ ${displayAuthorName}`}
                  className={`w-full h-full object-contain object-center ${filterCls} ${transformCls}`}
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-[#F5DC8E]">
                  <Clapperboard className="w-10 h-10 opacity-85" />
                  <span className="text-sm font-bold">วิดีโอ PopSocial</span>
                </div>
              )}
              {activeItem.cloudVideoId && !activeItem.url && !isCloudVideoHydrationFailed(activeItem.id) && (
                <span className="absolute inline-flex items-center gap-2 px-4 py-2 rounded-full bg-black/75 border border-[#D4AF37]/80 text-[#F5DC8E] text-xs font-bold">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>กำลังโหลดวิดีโอ...</span>
                </span>
              )}
            </div>
          ) : activeItem ? (
            <img
              key={activeItem.id}
              src={activeItem.url}
              alt={`สื่อจาก ${displayAuthorName}`}
              className={`w-full h-full object-contain object-center ${filterCls} ${transformCls}`}
            />
          ) : post.mediaScene ? (
            <div className="w-full h-full max-w-4xl flex items-center justify-center p-2 sm:p-6">
              <div className="relative w-full aspect-[16/10] sm:aspect-video rounded-2xl overflow-hidden shadow-2xl border border-white/15">
                <FeedPostSceneArtwork scene={post.mediaScene} isPlaying={!isViewerPaused} />
              </div>
            </div>
          ) : null}

          {tintCls && <div className={`absolute inset-0 pointer-events-none ${tintCls}`} />}
          {activeItem && renderViewerOverlays(activeItem.overlays)}

          {/* Subtle Buffering Spinner when loading large/cloud stream */}
          {isRealVideo && isBuffering && !paused && !commentDrawerOpen && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
              <span className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-xs border border-white/25 text-[#F5DC8E] flex items-center justify-center shadow-xl">
                <Loader2 className="w-6 h-6 animate-spin" />
              </span>
            </div>
          )}

          {/* Subtle Center Play/Pause Visual Cue */}
          {(paused || centerCue) && !commentDrawerOpen && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
              <span className="w-16 h-16 rounded-full bg-black/55 backdrop-blur-sm border border-white/30 text-white flex items-center justify-center shadow-2xl">
                {paused ? (
                  <Play className="w-8 h-8 ml-1 fill-white" />
                ) : centerCue === 'pause' ? (
                  <Pause className="w-8 h-8 fill-white" />
                ) : (
                  <Play className="w-8 h-8 ml-1 fill-white" />
                )}
              </span>
            </div>
          )}
        </div>

        {/* Multi-media prev/next arrows if post contains > 1 item */}
        {videoItems.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMediaIndex((prev) => (prev - 1 + videoItems.length) % videoItems.length);
                setCurrentTimeSec(0);
              }}
              aria-label="รายการก่อนหน้า"
              className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 min-w-[44px] min-h-[44px] rounded-full bg-black/45 hover:bg-black/70 border border-white/25 text-white items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMediaIndex((prev) => (prev + 1) % videoItems.length);
                setCurrentTimeSec(0);
              }}
              aria-label="รายการถัดไป"
              className="hidden sm:flex absolute right-20 top-1/2 -translate-y-1/2 z-20 min-w-[44px] min-h-[44px] rounded-full bg-black/45 hover:bg-black/70 border border-white/25 text-white items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </>
        )}

        {/* TOP BAR: Facebook-style Back (<) on Top-Left, Search + Sound + More (...) on Top-Right */}
        <header className="absolute top-0 inset-x-0 z-20 bg-gradient-to-b from-black/78 via-black/38 to-transparent px-2.5 sm:px-4 pt-3 pb-8 pointer-events-none">
          <div className="flex items-center justify-between gap-2 pointer-events-auto">
            {/* Top-Left Back Button (<) */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onTouchStart={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  handleCloseClean();
                }}
                aria-label="ย้อนกลับไปหน้าฟีด"
                className="min-w-[44px] min-h-[44px] rounded-full bg-black/35 hover:bg-black/60 active:scale-95 text-white flex items-center justify-center transition-all cursor-pointer touch-manipulation"
              >
                <ChevronLeft className="w-7 h-7 stroke-[2.2]" />
              </button>

              {videoItems.length > 1 && (
                <span className="px-2.5 py-1 rounded-full bg-black/45 text-white/95 text-[11px] font-semibold tabular-nums">
                  {mediaIndex + 1} / {videoItems.length}
                </span>
              )}

              {post.isAiGenerated && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1B4332]/88 border border-[#D4AF37]/80 text-[#F5DC8E] text-[11px] font-bold">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>AI</span>
                </span>
              )}
            </div>

            {/* Top-Right Controls: Independent Video Audio Language + Search + Mute/Unmute + More Options (...) */}
            <div className="flex items-center gap-1.5">
              <VideoAudioLanguageControl
                mode={audioMode}
                audioTargetLang={audioTargetLang}
                dubState={dubSnapshot.ownerId === dubOwnerId ? dubSnapshot.state : undefined}
                isMusicOnly={isMusicFocusedPost}
                variant="viewer"
                menuAlign="right"
                menuDirection="down"
                onSelectOriginal={() => {
                  setAudioMode('original');
                  videoAudioDubEngine.stop(dubOwnerId);
                  showToast('สลับกลับเป็นเสียงต้นฉบับแล้ว');
                }}
                onSelectTranslatedLanguage={(lang: ContentLanguageCode) => {
                  markMobileAudioUnlocked();
                  setMuted(false);
                  setGlobalFeedMuted(false);
                  setVideoAudioBlocked(false);
                  setAudioMode('translated');
                  const langMeta = getContentLanguageOption(lang);
                  showToast(`เปลี่ยนเสียงวิดีโอเป็น ${langMeta.nativeName} (${langMeta.thaiName})`);
                }}
              />

              <button
                type="button"
                onClick={() => {
                  setSearchOpen((prev) => !prev);
                  setSearchQuery('');
                }}
                aria-label="ค้นหาในวิดีโอและความคิดเห็น"
                aria-expanded={searchOpen}
                className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-all cursor-pointer touch-manipulation ${
                  searchOpen
                    ? 'bg-[#D4AF37] text-[#143326]'
                    : 'bg-black/35 hover:bg-black/60 text-white'
                }`}
              >
                <Search className="w-5 h-5 stroke-[2]" />
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isEffectiveMutedUi ? 'เปิดเสียงวิดีโอ' : 'ปิดเสียงวิดีโอ'}
                aria-pressed={isEffectiveMutedUi}
                className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-all cursor-pointer touch-manipulation ${
                  isEffectiveMutedUi
                    ? 'bg-black/55 border border-[#D4AF37]/80 text-[#F5DC8E]'
                    : 'bg-black/35 hover:bg-black/60 text-white'
                }`}
              >
                {isEffectiveMutedUi ? (
                  <VolumeX className="w-5 h-5 stroke-[2]" />
                ) : (
                  <Volume2 className="w-5 h-5 stroke-[2]" />
                )}
              </button>

              <button
                type="button"
                onTouchStart={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenPostOptions(post.id);
                }}
                aria-label="ตัวเลือกเพิ่มเติมของโพสต์"
                className="min-w-[44px] min-h-[44px] rounded-full bg-black/35 hover:bg-black/60 text-white flex items-center justify-center transition-all cursor-pointer touch-manipulation"
              >
                <MoreHorizontal className="w-6 h-6 stroke-[2]" />
              </button>
            </div>
          </div>

          {/* Expandable In-Viewer Search Panel */}
          {searchOpen && (
            <div className="mt-2.5 pointer-events-auto max-w-md ml-auto bg-black/85 backdrop-blur-md border border-white/20 rounded-2xl p-2.5 shadow-2xl space-y-2">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-white/70 shrink-0 ml-1" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ค้นหาคำในแคปชันหรือความคิดเห็น..."
                  autoFocus
                  className="flex-1 min-w-0 bg-transparent text-[14px] text-white placeholder:text-white/60 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    setSearchQuery('');
                  }}
                  aria-label="ปิดช่องค้นหา"
                  className="min-w-[36px] min-h-[36px] rounded-full hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {searchQuery.trim().length > 0 && (
                <div className="max-h-40 overflow-y-auto space-y-1.5 border-t border-white/15 pt-2">
                  {searchMatches.length === 0 ? (
                    <p className="text-xs text-white/70 px-1 py-1">
                      ไม่พบข้อความที่ตรงกับ “{searchQuery.trim()}”
                    </p>
                  ) : (
                    searchMatches.map((match) => (
                      <button
                        key={match.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          setCommentDrawerOpen(true);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/18 transition-colors cursor-pointer"
                      >
                        <p className="text-[11px] font-bold text-[#F5DC8E]">{match.label}</p>
                        <p className="text-xs text-white/90 line-clamp-2">{match.snippet}</p>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {/* Story-Standard 1-Tap Audio Unlock Banner if browser blocked autoplay */}
          {((post.musicTrack && audioState.blockedByAutoplay && !muted) || videoAudioBlocked) && (
            <div className="mt-2 flex justify-center pointer-events-auto">
              <button
                type="button"
                onClick={handleUnlockAudio}
                className="min-h-[40px] px-4 py-1.5 rounded-full bg-[#1B4332]/92 border border-[#D4AF37] text-[#F5DC8E] text-xs font-bold inline-flex items-center gap-1.5 shadow-lg cursor-pointer touch-manipulation"
              >
                <Volume2 className="w-4 h-4" />
                <span>{videoAudioBlocked ? 'แตะเพื่อเปิดเสียงวิดีโอ' : 'แตะเพื่อเปิดเสียงเพลงประกอบ'}</span>
              </button>
            </div>
          )}
        </header>

        {/* DESKTOP VERTICAL REEL NAV BUTTONS (Up / Down between clips) */}
        {canBrowseReel && !commentDrawerOpen && (
          <div className="hidden sm:flex flex-col items-center gap-2 absolute left-4 top-1/2 -translate-y-1/2 z-20">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleNavigateReel(-1);
              }}
              aria-label="ดูคลิปก่อนหน้า"
              title="คลิปก่อนหน้า"
              className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 border border-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronUp className="w-5 h-5" />
            </button>
            <span className="px-2 py-0.5 rounded-full bg-black/55 text-[10.5px] font-bold text-[#F5DC8E] tabular-nums">
              {currentReelIndex + 1}/{effectiveReelPosts.length}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleNavigateReel(1);
              }}
              aria-label="ดูคลิปถัดไป"
              title="คลิปถัดไป"
              className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 border border-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* RIGHT VERTICAL ACTION RAIL: Like, Comment, Share, Save */}
        {!commentDrawerOpen && (
        <aside
          aria-label="แถบคำสั่งวิดีโอ"
          className="absolute right-2 sm:right-4 bottom-10 z-20 flex flex-col items-center gap-3.5"
        >
          {/* 1. Like */}
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleLike(post.id);
              }}
              onMouseDown={(e) => e.preventDefault()}
              aria-label={post.likedByMe ? 'เลิกถูกใจวิดีโอนี้' : 'ถูกใจวิดีโอนี้'}
              aria-pressed={post.likedByMe}
              className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-transform active:scale-90 cursor-pointer touch-manipulation ${
                post.likedByMe
                  ? 'bg-[#D4AF37]/25 text-[#F5DC8E]'
                  : 'bg-black/30 hover:bg-black/50 text-white'
              }`}
            >
              {activeReactionMeta && activeReactionMeta.kind !== 'like' ? (
                <span className="text-[24px] leading-none">{activeReactionMeta.emoji}</span>
              ) : (
                <ThumbsUp
                  className={`w-6 h-6 stroke-[2] ${
                    post.likedByMe ? 'fill-[#F5DC8E] text-[#F5DC8E]' : 'text-white'
                  }`}
                />
              )}
            </button>
            <span className="mt-0.5 font-sans font-semibold text-[12px] leading-tight text-center text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              {formatCompactCount(post.likesCount)}
            </span>
          </div>

          {/* 2. Comment */}
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setCommentDrawerOpen(true);
              }}
              onMouseDown={(e) => e.preventDefault()}
              aria-label={`เปิดความคิดเห็น (${totalCommentsCount})`}
              className="min-w-[44px] min-h-[44px] rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center transition-transform active:scale-90 cursor-pointer touch-manipulation"
            >
              <MessageCircle className="w-6 h-6 stroke-[2]" />
            </button>
            <span className="mt-0.5 font-sans font-semibold text-[12px] leading-tight text-center text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              {formatCompactCount(totalCommentsCount)}
            </span>
          </div>

          {/* 3. Share */}
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSharePost(post);
              }}
              onMouseDown={(e) => e.preventDefault()}
              aria-label={`แชร์วิดีโอ (${post.sharesCount})`}
              className="min-w-[44px] min-h-[44px] rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center transition-transform active:scale-90 cursor-pointer touch-manipulation"
            >
              <Share2 className="w-6 h-6 stroke-[2]" />
            </button>
            <span className="mt-0.5 font-sans font-semibold text-[12px] leading-tight text-center text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              {formatCompactCount(post.sharesCount)}
            </span>
          </div>

          {/* 4. Save */}
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave(post.id);
              }}
              onMouseDown={(e) => e.preventDefault()}
              aria-label={post.isSaved ? 'เลิกบันทึกวิดีโอนี้' : 'บันทึกวิดีโอนี้'}
              aria-pressed={Boolean(post.isSaved)}
              className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-transform active:scale-90 cursor-pointer touch-manipulation ${
                post.isSaved
                  ? 'bg-[#D4AF37]/25 text-[#F5DC8E]'
                  : 'bg-black/30 hover:bg-black/50 text-white'
              }`}
            >
              <Bookmark
                className={`w-6 h-6 stroke-[2] ${
                  post.isSaved ? 'fill-[#F5DC8E] text-[#F5DC8E]' : 'text-white'
                }`}
              />
            </button>
            <span className="mt-0.5 font-sans font-semibold text-[12px] leading-tight text-center text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              {post.isSaved ? '1' : '0'}
            </span>
          </div>
        </aside>
        )}

        {/* BOTTOM-LEFT AUTHOR + CAPTION + SCRUBBABLE PROGRESS BAR OVERLAY WITH CONTRAST SCRIM */}
        {!commentDrawerOpen && (
        <div className="absolute bottom-0 inset-x-0 z-10 bg-gradient-to-t from-black/90 via-black/50 to-transparent pt-16 pb-2.5 px-3.5 sm:px-5 pointer-events-none">
          <div className="pr-[66px] sm:pr-[80px] space-y-2 pointer-events-auto">
            {/* Author Row + Inline Follow Button right next to creator name + Live Privacy Status */}
            <div className="flex items-start gap-2.5">
              <div className="rounded-full p-[1.5px] bg-[#D4AF37]/80 shrink-0 mt-0.5">
                {displayAuthorAvatarUrl ? (
                  <img
                    src={displayAuthorAvatarUrl}
                    alt={displayAuthorName}
                    className="w-9 h-9 rounded-full object-cover object-top block"
                  />
                ) : (
                  <FeedPersonAvatar
                    variant={post.authorAvatar}
                    name={displayAuthorName}
                    sizeClass="w-9 h-9"
                  />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-[14.5px] sm:text-[15px] font-bold text-white leading-tight truncate drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                    {displayAuthorName}
                  </p>
                  {!isPostOwner && onToggleFollow && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFollow(post.id);
                      }}
                      aria-pressed={Boolean(post.isFollowing)}
                      className={`min-h-[28px] px-3 py-0.5 rounded-full text-[11.5px] font-bold transition-colors cursor-pointer touch-manipulation shrink-0 ${
                        post.isFollowing
                          ? 'bg-white/20 hover:bg-white/30 text-white border border-white/45'
                          : 'bg-[#D4AF37] hover:bg-[#C39B28] text-[#143326]'
                      }`}
                    >
                      {post.isFollowing ? 'กำลังติดตาม ✓' : 'ติดตาม'}
                    </button>
                  )}
                </div>

                <p className="mt-0.5 text-[11.5px] text-white/85 tabular-nums flex flex-wrap items-center gap-1 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                  <span>
                    {formatThaiRelativeTime(post.createdAt, nowMs, post.timeAgo)}
                    {post.location ? ` • ${post.location}` : ''}
                  </span>
                  <span
                    title={`ความเป็นส่วนตัว: ${
                      (post.privacy ?? 'public') === 'only-me'
                        ? 'เฉพาะฉัน'
                        : (post.privacy ?? 'public') === 'followers'
                          ? 'ผู้ติดตาม'
                          : 'สาธารณะ'
                    }`}
                    className="inline-flex items-center gap-0.5 text-[11px] text-[#F5DC8E]"
                  >
                    •{' '}
                    {(post.privacy ?? 'public') === 'only-me' ? (
                      <>
                        <Lock className="w-3 h-3 shrink-0" /> เฉพาะฉัน
                      </>
                    ) : (post.privacy ?? 'public') === 'followers' ? (
                      <>
                        <Users className="w-3 h-3 shrink-0" /> ผู้ติดตาม
                      </>
                    ) : (
                      <>
                        <Globe className="w-3 h-3 shrink-0" /> สาธารณะ
                      </>
                    )}
                  </span>
                </p>
              </div>
            </div>

            {/* Translated Video Audio Subtitle / Safe Fallback Overlay */}
            <VideoTranslatedSubtitleBar
              mode={audioMode}
              dubSnapshot={dubSnapshot}
              ownerId={dubOwnerId}
              audioTargetLang={audioTargetLang}
              isMuted={muted || videoAudioBlocked}
              onRestoreOriginal={() => {
                setAudioMode('original');
                videoAudioDubEngine.stop(dubOwnerId);
                showToast('สลับกลับเป็นเสียงต้นฉบับแล้ว');
              }}
            />

            {/* Expandable Caption + Independent Multi-Language Text Translation */}
            {(post.content || post.hashtags.length > 0) && (
              <div className="space-y-1 max-w-xl">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    setCaptionExpanded((prev) => !prev);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setCaptionExpanded((prev) => !prev);
                    }
                  }}
                  className="cursor-pointer space-y-1"
                >
                  {post.content && (
                    <p
                      className={`text-[13.5px] sm:text-[15px] text-white/95 leading-snug drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] whitespace-pre-line ${
                        captionExpanded ? '' : 'line-clamp-2'
                      }`}
                    >
                      {post.content}
                    </p>
                  )}
                  {post.hashtags.length > 0 && (
                    <p className="text-[12.5px] font-semibold text-[#F5DC8E] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] truncate">
                      {post.hashtags.join(' ')}
                    </p>
                  )}
                </div>
                {(post.content || post.musicTrack) && (
                  <PostTextTranslationBlock
                    sourceText={
                      post.content ||
                      (post.musicTrack
                        ? `${post.musicTrack.title} — ${post.musicTrack.artist}`
                        : '')
                    }
                    contentKind={isMusicFocusedPost ? 'music' : 'text'}
                    variant="overlay"
                  />
                )}
              </div>
            )}

            {/* Attached Music Track Indicator (Internal Library tracks show unified Listen -> Floating YouTube button; external audio plays untouched) */}
            {post.musicTrack && (
              <div
                onClick={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                className="pointer-events-auto inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/20 text-[11.5px] font-semibold text-white/95 max-w-full"
              >
                <Music2 className="w-3.5 h-3.5 text-[#F5DC8E] shrink-0" />
                <span className="truncate">
                  {post.musicTrack.title} · {post.musicTrack.artist}
                </span>
                {isInternalLibraryMusicTrack(post.musicTrack) && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const track = post.musicTrack;
                      if (!track) return;
                      // Audio Handover: stop hook audio & mute video silently so user can keep watching while Floating YouTube plays
                      pausedByFloatingYouTubeRef.current = true;
                      storyAudioEngine.stop();
                      claimAudioForFloatingYouTube();
                      openFloatingYouTube(track);
                    }}
                    aria-label={`ฟังเพลงเต็ม ${post.musicTrack.title} ในกล่องยูทูปลอย`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#143326] text-[10.5px] font-extrabold shrink-0 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="w-3 h-3 shrink-0" fill="none">
                      <rect x="2" y="5" width="20" height="14" rx="4" fill="#FF0000" />
                      <path d="M10 9.2L15.4 12L10 14.8V9.2Z" fill="#FFFFFF" />
                    </svg>
                    <span>ฟังเพลง</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Seekable Playback Timeline Bar */}
          {(isRealVideo || isSceneVideo) && (
            <div
              className="mt-2.5 flex items-center gap-2.5 pointer-events-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="text-[11px] font-semibold text-white/90 tabular-nums w-9 text-left shrink-0">
                {formatSecondsMmSs(currentTimeSec)}
              </span>
              <input
                type="range"
                min={0}
                max={safeDuration}
                step={0.1}
                value={Math.min(currentTimeSec, safeDuration)}
                onChange={(e) => handleSeekChange(Number(e.target.value))}
                aria-label="แถบเวลาเล่นวิดีโอ"
                className="flex-1 h-1.5 accent-[#D4AF37] cursor-pointer"
              />
              <span className="text-[11px] font-semibold text-white/80 tabular-nums w-9 text-right shrink-0">
                {formatSecondsMmSs(safeDuration)}
              </span>
            </div>
          )}
        </div>
        )}

        {/* Transient In-Viewer Feedback Toast */}
        {feedbackToast && (
          <div
            role="status"
            className="absolute top-16 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full bg-[#1B4332]/95 border border-[#D4AF37] text-[#F5DC8E] text-xs font-bold shadow-xl pointer-events-none"
          >
            {feedbackToast}
          </div>
        )}
      </div>

      {/* BOTTOM-MOST BAR: Clean Facebook-Reels Comment Bar + Quiet Share Row & Subtle Next Prompt */}
      {!commentDrawerOpen && (
      <footer
        onTouchStart={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        className="relative z-30 bg-black/94 border-t border-white/10 px-3 pt-2 pb-2 pb-safe shrink-0"
      >
        {/* Quick Emoji Strip (cleanly stacked above composer, zero overlap) */}
        {emojiTrayOpen && (
          <div
            aria-label="แถบเลือกอีโมจิ"
            className="mb-2 flex items-center justify-between gap-1 px-1.5 py-1 rounded-2xl bg-white/10 border border-white/15 overflow-x-auto select-none"
          >
            {VIEWER_QUICK_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  handleInsertEmoji(emoji);
                }}
                aria-label={`แทรกอีโมจิ ${emoji}`}
                className="min-w-[42px] min-h-[42px] rounded-full hover:bg-white/15 active:scale-90 text-[22px] flex items-center justify-center transition-transform cursor-pointer select-none touch-manipulation shrink-0"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        {/* Quick GIF / Animated Reaction Strip */}
        {gifTrayOpen && (
          <div
            aria-label="แถบเลือกปฏิกิริยา GIF"
            className="mb-2 flex items-center gap-2 overflow-x-auto pb-0.5 select-none"
          >
            {VIEWER_QUICK_GIF_REACTIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  handleSendGifReaction(item.text);
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-full bg-white/14 hover:bg-white/24 border border-white/20 text-xs font-bold text-white whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer touch-manipulation shrink-0"
              >
                <span className="px-1 py-0.5 rounded bg-[#D4AF37] text-[#143326] text-[9px] font-extrabold leading-none">
                  {item.badge}
                </span>
                <span>{item.text}</span>
              </button>
            ))}
          </div>
        )}

        {/* Facebook-Style Comment Input Bar with Real Synced User Profile Avatar */}
        <form onSubmit={handleSubmitQuickComment} className="max-w-3xl mx-auto flex items-center gap-2">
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

          <div className="flex-1 min-h-[44px] rounded-full bg-white/14 border border-white/22 focus-within:border-[#D4AF37] pl-4 pr-1.5 flex items-center gap-0.5">
            <input
              ref={commentInputRef}
              type="text"
              value={commentDraft}
              onChange={(e) => setCommentDraft(e.target.value)}
              placeholder="แสดงความคิดเห็น..."
              className="flex-1 min-w-0 bg-transparent text-[14px] text-white placeholder:text-white/75 focus:outline-none select-text"
            />

            {/* Mention (@) */}
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={(e) => {
                e.stopPropagation();
                handleInsertMention();
              }}
              aria-label="แท็กชื่อผู้โพสต์"
              title="แท็กชื่อผู้โพสต์"
              className="min-w-[40px] min-h-[40px] rounded-full hover:bg-white/15 text-white/90 flex items-center justify-center cursor-pointer select-none touch-manipulation shrink-0"
            >
              <AtSign className="w-[18px] h-[18px]" />
            </button>

            {/* Emoji Picker Toggle */}
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={(e) => {
                e.stopPropagation();
                setGifTrayOpen(false);
                setEmojiTrayOpen((prev) => !prev);
              }}
              aria-label="เปิดแถบอีโมจิ"
              aria-expanded={emojiTrayOpen}
              className={`min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center cursor-pointer select-none touch-manipulation shrink-0 ${
                emojiTrayOpen ? 'bg-white/22 text-[#F5DC8E]' : 'hover:bg-white/15 text-white/90'
              }`}
            >
              <Smile className="w-[19px] h-[19px]" />
            </button>

            {/* GIF Reaction Toggle */}
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={(e) => {
                e.stopPropagation();
                setEmojiTrayOpen(false);
                setGifTrayOpen((prev) => !prev);
              }}
              aria-label="เลือกปฏิกิริยา GIF"
              aria-expanded={gifTrayOpen}
              className={`min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center cursor-pointer select-none touch-manipulation shrink-0 ${
                gifTrayOpen ? 'bg-white/22 text-[#F5DC8E]' : 'hover:bg-white/15 text-white/90'
              }`}
            >
              <span className="px-1.5 py-0.5 rounded border border-current text-[10px] font-extrabold leading-none">
                GIF
              </span>
            </button>
          </div>

          {commentDraft.trim().length > 0 && (
            <button
              type="submit"
              aria-label="ส่งความคิดเห็น"
              className="min-w-[44px] min-h-[44px] rounded-full bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#143326] flex items-center justify-center shadow-md cursor-pointer touch-manipulation shrink-0"
            >
              <Send className="w-4.5 h-4.5" />
            </button>
          )}
        </form>

        {/* Quiet Utility Row BELOW Comment Bar: Subtle "ถัดไป" Next Prompt (Left) + Quiet Share Actions (Right) */}
        <div className="max-w-3xl mx-auto mt-1.5 flex items-center justify-between gap-2 min-h-[26px]">
          {nextReelPost && nextReelAuthor ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleNavigateReel(1);
              }}
              aria-label={`ไปคลิปถัดไปของ ${nextReelAuthor.name}`}
              className="min-w-0 inline-flex items-center gap-1.5 py-0.5 pr-2 rounded-full text-[11px] text-white/75 hover:text-[#F5DC8E] transition-colors cursor-pointer touch-manipulation"
            >
              {nextReelAuthor.avatarUrl ? (
                <img
                  src={nextReelAuthor.avatarUrl}
                  alt={nextReelAuthor.name}
                  className="w-4.5 h-4.5 rounded-full object-cover object-top border border-white/30 shrink-0"
                />
              ) : (
                <FeedPersonAvatar
                  variant={nextReelPost.authorAvatar}
                  name={nextReelAuthor.name}
                  sizeClass="w-4.5 h-4.5"
                />
              )}
              <span className="truncate">
                <span className="font-bold text-white/90">ถัดไป</span>{' '}
                {nextReelAuthor.name} •{' '}
                {formatThaiRelativeTime(nextReelPost.createdAt, nowMs, nextReelPost.timeAgo)}
              </span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSharePost(post);
              }}
              aria-label="แชร์วิดีโอและเลือกแอป"
              title="แชร์และส่งต่อ"
              className="h-7 px-2 rounded-full bg-white/8 hover:bg-white/16 text-white/80 hover:text-white text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer touch-manipulation"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>แชร์</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const link = `https://unisociety.app/popsocial/post/${post.id}`;
                if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                  navigator.clipboard.writeText(link).catch(() => {});
                }
                showToast('คัดลอกลิงก์วิดีโอแล้ว');
              }}
              aria-label="คัดลอกลิงก์วิดีโอ"
              title="คัดลอกลิงก์"
              className="w-7 h-7 rounded-full bg-white/8 hover:bg-white/16 text-white/80 hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer touch-manipulation"
            >
              <Link2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </footer>
      )}

      {/* FACEBOOK-STYLE DOCKED COMMENT PANEL (Video keeps playing clearly above — zero pause, zero blur!) */}
      {commentDrawerOpen && (
        <div
          className="relative z-30 flex-1 min-h-0 w-full max-w-2xl mx-auto bg-[#FFFDFD] text-[#1B4332] rounded-t-3xl border-t-2 border-[#D4AF37]/70 shadow-2xl flex flex-col overflow-hidden select-text"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="pt-2.5 pb-2 px-4 border-b border-[#F2DCE1] shrink-0">
            <div className="w-10 h-1 rounded-full bg-[#DFC5CC] mx-auto mb-2" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                <h3 className="text-sm sm:text-base font-extrabold text-[#1B4332] tabular-nums">
                  ความคิดเห็น ({totalCommentsCount})
                </h3>
                {canBrowseReel && (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleNavigateReel(-1)}
                      className="min-h-[28px] px-2 py-0.5 rounded-full bg-[#FDF2F4] hover:bg-[#F5DCE2] border border-[#D4AF37]/60 text-[11px] font-bold text-[#1B4332] inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                    >
                      <ChevronLeft className="w-3 h-3 text-[#C49B33]" />
                      <span>ก่อนหน้า</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNavigateReel(1)}
                      className="min-h-[28px] px-2.5 py-0.5 rounded-full bg-[#FDF2F4] hover:bg-[#F5DCE2] border border-[#D4AF37]/60 text-[11px] font-bold text-[#1B4332] inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                    >
                      <Play className="w-3 h-3 text-[#C49B33] fill-current" />
                      <span>คลิปถัดไป</span>
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setCommentDrawerOpen(false)}
                aria-label="ปิดหน้าต่างความคิดเห็น"
                className="min-w-[40px] min-h-[40px] rounded-full hover:bg-[#FDF2F4] text-[#1B4332] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pb-4">
            <FeedCommentSection
              post={post}
              user={user}
              currentUserId={currentUserId}
              nowMs={nowMs}
              onAddComment={onAddComment}
              onReactComment={onReactComment}
              onPinComment={onPinComment}
              onDeleteComment={onDeleteComment}
              onEditComment={onEditComment}
              onCopyComment={onCopyComment}
            />
          </div>
        </div>
      )}
    </div>
  );
};
