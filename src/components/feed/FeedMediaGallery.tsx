import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Loader2,
  Maximize2,
  Music2,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { FeedMediaItem, PhotoMotionConfig } from '../../types/feed';
import {
  STORY_MUSIC_CATALOG,
  formatSecondsMmSs,
  getStoryEffectFilterClass,
  getStoryEffectOverlayTintClass,
  getStoryOverlayPositionClass,
  getStoryVideoTransformClass,
  isInternalLibraryMusicTrack,
  resolveMusicYouTubeUrl,
  type StoryCropAspect,
  type StoryMusicTrack,
  type StoryOverlayItem,
} from './storiesAndClipsData';
import { getFeedTextOverlayBadgeClass } from './FeedPostMediaEditorModal';
import {
  DEFAULT_AUDIO_MIX,
  STANDARD_MUSIC_PREVIEW_DURATION_SEC,
  applyVideoManualAudioMix,
  normalizeAudioMix,
  parseDurationLabelSec,
  resolveEffectiveMusicDurationSec,
  resolvePhotoMotionIntervalSec,
  storyAudioEngine,
  type AudioMixSettings,
  type StoryAudioState,
} from '../../utils/storyMusicEngine';
import {
  getActiveFeedInlineId,
  getFeedClipMuted,
  getGlobalFeedMuted,
  registerFeedInlineVideo,
  requestFeedInlineVideoActive,
  setFeedClipMuted,
  setFeedInlineAutoplaySuspended,
  setGlobalFeedMuted,
  subscribeFeedClipMuted,
  subscribeGlobalFeedMuted,
} from '../../utils/feedInlineAutoplay';
import { applyMobileInlineVideoAttributes } from '../../utils/mobileVideoPlayback';
import {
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
  claimGlobalMediaFocus,
  isModalMusicOwnerActive,
  registerAppAudioPauseHandler,
  registerFloatingYouTubeCloseHandler,
} from '../../utils/singleAudioManager';
import {
  isCloudVideoHydrationFailed,
  subscribeCloudVideoHydrationFailed,
} from '../../utils/localVideoStore';
import { useFloatingYouTube } from '../../context/FloatingYouTubeContext';

// Lightweight coordinator so two feed posts with the same song ID don't both highlight "playing"
let activeFeedMusicPostKey: string | null = null;
const feedMusicKeyListeners = new Set<() => void>();
const mountedMusicBarCounts = new Map<string, number>();

// Tracks posts explicitly paused by user while in view (cleared when scrolled away)
const userPausedMusicPosts = new Set<string>();
// Tracks posts silenced temporarily by Floating YouTube (cleared on Floating YouTube close for Reverse Handover)
const floatingYouTubePausedPosts = new Set<string>();
// Tracks photo posts currently enlarged in the Lightbox so Feed focus suspension doesn't cut their music
const openLightboxPostKeys = new Set<string>();

const setActiveFeedMusicPostKey = (key: string | null) => {
  activeFeedMusicPostKey = key;
  feedMusicKeyListeners.forEach((fn) => fn());
};

const stopAnyActiveFeedMusic = (): void => {
  if (activeFeedMusicPostKey !== null) {
    if (!isModalMusicOwnerActive()) {
      storyAudioEngine.stop();
    }
    setActiveFeedMusicPostKey(null);
  }
};

// Keep Feed music bar state cleanly paused whenever Floating YouTube claims audio
// (Record in floatingYouTubePausedPosts — NEVER in userPausedMusicPosts — so Reverse Handover resumes cleanly!)
registerAppAudioPauseHandler(() => {
  if (activeFeedMusicPostKey !== null) {
    floatingYouTubePausedPosts.add(activeFeedMusicPostKey);
  }
  stopAnyActiveFeedMusic();
});

// Clear Floating YouTube temporary pause markers when Floating YouTube closes
registerFloatingYouTubeCloseHandler(() => {
  floatingYouTubePausedPosts.clear();
});

const startOrResumeFeedPostMusic = (
  postKey: string,
  musicTrack: StoryMusicTrack,
  normalizedMix: AudioMixSettings,
  forceMuted?: boolean
): void => {
  const targetMuted = forceMuted ?? getGlobalFeedMuted();
  // When global Feed state is Muted, stay silent and do not start background music
  if (targetMuted) {
    if (activeFeedMusicPostKey === postKey) {
      storyAudioEngine.setMuted(true);
      storyAudioEngine.stop();
      setActiveFeedMusicPostKey(null);
    }
    return;
  }

  const currentState = storyAudioEngine.getState();
  const isAlreadyActiveTrack =
    activeFeedMusicPostKey === postKey && currentState.trackId === musicTrack.id;
  const targetVol = normalizedMix.musicVolumePct / 100;
  const maxPlayDurationSec = resolveEffectiveMusicDurationSec(normalizedMix, {
    hasVideo: false,
    isUserUploaded: Boolean(musicTrack.isUserUploaded),
  });

  if (isAlreadyActiveTrack && (currentState.isPlaying || currentState.isLoading)) {
    // Already playing/loading this exact post's song — sync volume/mute/duration without restarting or stuttering
    claimGlobalMediaFocus(`feed-music:${postKey}`);
    if (currentState.isMuted) {
      storyAudioEngine.setMuted(false);
    }
    storyAudioEngine.setVolume(targetVol);
    storyAudioEngine.setMaxPlayDurationSec(maxPlayDurationSec);
    return;
  }

  claimGlobalMediaFocus(`feed-music:${postKey}`);
  setActiveFeedMusicPostKey(postKey);
  void storyAudioEngine.playTrack(musicTrack, {
    loop: true,
    startMuted: false,
    volume: targetVol,
    startAtSec: normalizedMix.musicStartSec,
    maxPlayDurationSec,
  });
};

/**
 * Immediately clears lingering audio if the specified feed post (or composer draft)
 * is currently playing music (e.g. when deleting/archiving a post or closing a modal).
 */
export const stopFeedPostAudioIfActive = (postKey: string, trackId?: string): void => {
  const currentState = storyAudioEngine.getState();
  const matchesKey = activeFeedMusicPostKey === postKey;
  const matchesUnclaimedTrack =
    Boolean(trackId) && currentState.trackId === trackId && activeFeedMusicPostKey === null;

  if (matchesKey || matchesUnclaimedTrack) {
    if (!isModalMusicOwnerActive()) {
      storyAudioEngine.stop();
    }
    setActiveFeedMusicPostKey(null);
  }
};

const useFeedMusicPlayback = (
  postKey: string,
  musicTrack?: StoryMusicTrack,
  audioMix?: AudioMixSettings,
  onManualPlayClaim?: () => void,
  useGlobalFeedMute = true
) => {
  const normalizedMix = normalizeAudioMix(audioMix ?? DEFAULT_AUDIO_MIX);
  const maxPlayDurationSec = resolveEffectiveMusicDurationSec(normalizedMix, {
    hasVideo: false,
    isUserUploaded: Boolean(musicTrack?.isUserUploaded),
  });
  const [audioState, setAudioState] = useState<StoryAudioState>(() => storyAudioEngine.getState());
  const [activeKey, setActiveKey] = useState<string | null>(() => activeFeedMusicPostKey);
  const [localMuted, setLocalMuted] = useState<boolean>(false);
  const [globalMuted, setGlobalMuted] = useState<boolean>(() => getGlobalFeedMuted());

  const effectiveMuted = useGlobalFeedMute ? globalMuted : localMuted;

  useEffect(() => {
    const nextCount = (mountedMusicBarCounts.get(postKey) ?? 0) + 1;
    mountedMusicBarCounts.set(postKey, nextCount);

    const unsubAudio = storyAudioEngine.subscribe(setAudioState);
    const onKeyChange = () => setActiveKey(activeFeedMusicPostKey);
    feedMusicKeyListeners.add(onKeyChange);

    let unsubGlobalMute: (() => void) | undefined;
    if (useGlobalFeedMute) {
      setGlobalMuted(getGlobalFeedMuted());
      unsubGlobalMute = subscribeGlobalFeedMuted((nextMuted) => {
        setGlobalMuted(nextMuted);
        if (nextMuted && activeFeedMusicPostKey === postKey) {
          storyAudioEngine.setMuted(true);
          storyAudioEngine.stop();
          setActiveFeedMusicPostKey(null);
        }
      });
    }

    return () => {
      unsubAudio();
      feedMusicKeyListeners.delete(onKeyChange);
      unsubGlobalMute?.();

      const remaining = (mountedMusicBarCounts.get(postKey) ?? 1) - 1;
      if (remaining <= 0) {
        mountedMusicBarCounts.delete(postKey);
        stopFeedPostAudioIfActive(postKey, musicTrack?.id);
      } else {
        mountedMusicBarCounts.set(postKey, remaining);
      }
    };
  }, [postKey, musicTrack?.id, useGlobalFeedMute]);

  const isThisPostTrack = Boolean(
    musicTrack &&
      audioState.trackId === musicTrack.id &&
      (activeKey === postKey || activeKey === null)
  );
  const isPlaying = isThisPostTrack && audioState.isPlaying && !effectiveMuted;
  const isLoading = isThisPostTrack && audioState.isLoading;
  const blockedByAutoplay = isThisPostTrack && audioState.blockedByAutoplay;

  // Live sync music volume & segment duration when adjusting the composer mixer while previewing
  useEffect(() => {
    if (!isThisPostTrack) return;
    storyAudioEngine.setVolume(normalizedMix.musicVolumePct / 100);
    storyAudioEngine.setMaxPlayDurationSec(maxPlayDurationSec);
  }, [isThisPostTrack, normalizedMix.musicVolumePct, maxPlayDurationSec]);

  const setMutePreference = (nextMuted: boolean) => {
    if (useGlobalFeedMute) {
      setGlobalFeedMuted(nextMuted);
    } else {
      setLocalMuted(nextMuted);
    }
  };

  const getMutePreference = (): boolean =>
    useGlobalFeedMute ? getGlobalFeedMuted() : localMuted;

  const togglePlay = () => {
    if (!musicTrack) return;
    if (isPlaying) {
      userPausedMusicPosts.add(postKey);
      storyAudioEngine.pause();
      return;
    }
    userPausedMusicPosts.delete(postKey);
    // Explicitly pressing Play on a muted Feed post unmutes the Feed globally so user hears it immediately
    if (getMutePreference() || blockedByAutoplay) {
      setMutePreference(false);
    }
    onManualPlayClaim?.();
    setActiveFeedMusicPostKey(postKey);
    if (isThisPostTrack && !audioState.isPlaying && !audioState.isLoading && !blockedByAutoplay) {
      storyAudioEngine.setMuted(false);
      storyAudioEngine.setVolume(normalizedMix.musicVolumePct / 100);
      storyAudioEngine.setMaxPlayDurationSec(maxPlayDurationSec);
      void storyAudioEngine.resume();
    } else {
      void storyAudioEngine.playTrack(musicTrack, {
        loop: true,
        startMuted: false,
        volume: normalizedMix.musicVolumePct / 100,
        startAtSec: normalizedMix.musicStartSec,
        maxPlayDurationSec,
      });
    }
  };

  const toggleMute = () => {
    // If browser blocked unmuted autoplay, 1 tap on speaker unlocks global sound & plays immediately
    if (blockedByAutoplay && musicTrack) {
      setMutePreference(false);
      userPausedMusicPosts.delete(postKey);
      onManualPlayClaim?.();
      setActiveFeedMusicPostKey(postKey);
      void storyAudioEngine.playTrack(musicTrack, {
        loop: true,
        startMuted: false,
        volume: normalizedMix.musicVolumePct / 100,
        startAtSec: normalizedMix.musicStartSec,
        maxPlayDurationSec,
      });
      return;
    }

    const nextMuted = !getMutePreference();
    setMutePreference(nextMuted);

    if (nextMuted) {
      // Global Mute: immediately silence & stop any active Feed audio
      storyAudioEngine.setMuted(true);
      if (isThisPostTrack) {
        storyAudioEngine.stop();
        setActiveFeedMusicPostKey(null);
      }
      return;
    }

    // Global Unmute: claim single-active post focus & immediately play this post's music audibly
    if (musicTrack) {
      userPausedMusicPosts.delete(postKey);
      onManualPlayClaim?.();
      startOrResumeFeedPostMusic(postKey, musicTrack, normalizedMix, false);
    }
  };

  const fallbackDurationSec =
    musicTrack?.durationSec ??
    parseDurationLabelSec(musicTrack?.durationLabel) ??
    STANDARD_MUSIC_PREVIEW_DURATION_SEC;
  const effectiveDurationSec =
    isThisPostTrack && audioState.durationSec > 0.5 ? audioState.durationSec : fallbackDurationSec;
  const effectiveCurrentTimeSec = isThisPostTrack
    ? Math.max(0, Math.min(effectiveDurationSec, audioState.currentTimeSec))
    : Math.max(0, Math.min(effectiveDurationSec, normalizedMix.musicStartSec));

  const seekTo = (targetSec: number) => {
    if (!musicTrack) return;
    const clampedSec = Math.max(0, Math.min(effectiveDurationSec, targetSec));
    if (isThisPostTrack) {
      storyAudioEngine.seekToSec(clampedSec);
      return;
    }
    userPausedMusicPosts.delete(postKey);
    if (getMutePreference()) {
      setMutePreference(false);
    }
    onManualPlayClaim?.();
    setActiveFeedMusicPostKey(postKey);
    void storyAudioEngine.playTrack(musicTrack, {
      loop: true,
      startMuted: false,
      volume: normalizedMix.musicVolumePct / 100,
      startAtSec: clampedSec,
      maxPlayDurationSec,
    });
  };

  return {
    isPlaying,
    isLoading,
    isMuted: effectiveMuted,
    blockedByAutoplay,
    currentTimeSec: effectiveCurrentTimeSec,
    durationSec: effectiveDurationSec,
    togglePlay,
    toggleMute,
    seekTo,
  };
};

interface FeedAudioBoundVideoProps {
  mediaId?: string;
  src: string;
  poster?: string;
  isCloudLoading?: boolean;
  audioMix: AudioMixSettings;
  hasMusicTrack: boolean;
  musicTrack?: StoryMusicTrack;
  controls?: boolean;
  autoPlay?: boolean;
  preload?: 'none' | 'metadata' | 'auto';
  ariaLabel?: string;
  className: string;
  pauseWhenOffscreen?: boolean;
  inlineFeedId?: string;
  compactControls?: boolean;
  audioScriptText?: string;
  onOpenFullScreen?: () => void;
}

const FeedAudioBoundVideo: React.FC<FeedAudioBoundVideoProps> = ({
  mediaId,
  src,
  poster,
  isCloudLoading = false,
  audioMix,
  hasMusicTrack,
  musicTrack,
  controls = true,
  autoPlay = false,
  preload = 'metadata',
  ariaLabel,
  className,
  pauseWhenOffscreen = true,
  inlineFeedId,
  compactControls = false,
  audioScriptText,
  onOpenFullScreen,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playInFlightRef = useRef<boolean>(false);
  const lastInlineVideoTimeRef = useRef<number>(0);
  const normalizedMix = normalizeAudioMix(audioMix);
  const mixForcesMute = normalizedMix.muteOriginal || normalizedMix.originalVolumePct <= 0;
  const hasAnyAudioChannel = !mixForcesMute || Boolean(musicTrack);
  const { audioTargetLang } = useTranslationPreferences();
  const [audioMode, setAudioMode] = useState<'original' | 'translated'>('original');
  const [dubSnapshot, setDubSnapshot] = useState<VideoDubSnapshot>(() =>
    videoAudioDubEngine.getSnapshot()
  );
  const [userMuted, setUserMuted] = useState<boolean>(() => mixForcesMute);
  const [clipMuted, setClipMuted] = useState<boolean>(() =>
    inlineFeedId ? getFeedClipMuted(inlineFeedId) : true
  );
  const [autoplayFallbackMuted, setAutoplayFallbackMuted] = useState<boolean>(false);
  const [isInlineActive, setIsInlineActive] = useState<boolean>(false);
  const [isInlinePlaying, setIsInlinePlaying] = useState<boolean>(false);
  const [inlineProgressPct, setInlineProgressPct] = useState<number>(0);
  const [inlineVideoDurationSec, setInlineVideoDurationSec] = useState<number | undefined>(
    undefined
  );
  const [musicAudioState, setMusicAudioState] = useState<StoryAudioState>(() =>
    storyAudioEngine.getState()
  );
  const [, setCloudFailTick] = useState(0);

  const dubOwnerId = inlineFeedId ? `inline-dub-${inlineFeedId}` : 'inline-dub-standalone';
  const isPosterOnlyPreview = !src || src.startsWith('data:image/');
  const isFeedInlineMode = Boolean(inlineFeedId && onOpenFullScreen && !isPosterOnlyPreview);
  const isDubActivelySpeaking =
    audioMode === 'translated' &&
    dubSnapshot.ownerId === dubOwnerId &&
    dubSnapshot.state === 'speaking';
  const isThisVideoHookTrack = Boolean(
    musicTrack &&
      inlineFeedId &&
      musicAudioState.trackId === musicTrack.id &&
      (activeFeedMusicPostKey === inlineFeedId || activeFeedMusicPostKey === null)
  );
  const isHookBlockedByAutoplay = Boolean(
    musicTrack && isInlineActive && isThisVideoHookTrack && musicAudioState.blockedByAutoplay
  );
  const effectiveInlineMuted =
    mixForcesMute || clipMuted || autoplayFallbackMuted || isDubActivelySpeaking;
  const effectiveUiMuted =
    !hasAnyAudioChannel || clipMuted || autoplayFallbackMuted || isHookBlockedByAutoplay;
  const showCloudLoadingSpinner = Boolean(isCloudLoading && !isCloudVideoHydrationFailed(mediaId));

  useEffect(() => {
    if (!musicTrack) return;
    setMusicAudioState(storyAudioEngine.getState());
    return storyAudioEngine.subscribe(setMusicAudioState);
  }, [musicTrack?.id]);

  useEffect(() => {
    return subscribeCloudVideoHydrationFailed(() => {
      setCloudFailTick((n) => n + 1);
    });
  }, []);

  useEffect(() => {
    setDubSnapshot(videoAudioDubEngine.getSnapshot());
    const unsub = videoAudioDubEngine.subscribe(setDubSnapshot);
    return () => {
      unsub();
      videoAudioDubEngine.stop(dubOwnerId);
    };
  }, [dubOwnerId]);

  useEffect(() => {
    if (!isFeedInlineMode) return;
    if (hasMusicTrack || audioMode !== 'translated') {
      videoAudioDubEngine.stop(dubOwnerId);
      return;
    }
    if (!isInlineActive || clipMuted) {
      videoAudioDubEngine.pause(dubOwnerId);
      return;
    }
    void videoAudioDubEngine.startTranslatedAudio({
      ownerId: dubOwnerId,
      scriptText: audioScriptText ?? '',
      targetLang: audioTargetLang,
      loop: true,
    });
  }, [
    isFeedInlineMode,
    hasMusicTrack,
    audioMode,
    isInlineActive,
    clipMuted,
    audioTargetLang,
    audioScriptText,
    dubOwnerId,
  ]);

  useEffect(() => {
    setUserMuted(mixForcesMute);
  }, [mixForcesMute]);

  // Subscribe to per-clip mute state (muting another clip NEVER mutes this clip)
  useEffect(() => {
    if (!isFeedInlineMode || !inlineFeedId) return;
    setClipMuted(getFeedClipMuted(inlineFeedId));
    setAutoplayFallbackMuted(false);
    return subscribeFeedClipMuted(inlineFeedId, (nextMuted) => {
      setClipMuted(nextMuted);
      if (!nextMuted) {
        setAutoplayFallbackMuted(false);
      }
    });
  }, [isFeedInlineMode, inlineFeedId]);

  // Register this Feed video card with the single-active scroll-settle autoplay coordinator
  useEffect(() => {
    if (!isFeedInlineMode || !inlineFeedId) {
      setIsInlineActive(false);
      return;
    }
    const containerEl = containerRef.current;
    if (!containerEl) return;
    return registerFeedInlineVideo(inlineFeedId, containerEl, (active) => {
      setIsInlineActive(active);
      if (!active) {
        setIsInlinePlaying(false);
        setAutoplayFallbackMuted(false);
      }
    });
  }, [isFeedInlineMode, inlineFeedId]);

  const effectiveInlineMutedRef = useRef<boolean>(effectiveInlineMuted);
  effectiveInlineMutedRef.current = effectiveInlineMuted;
  const normalizedMixRef = useRef<AudioMixSettings>(normalizedMix);
  normalizedMixRef.current = normalizedMix;
  const isInlineActiveRef = useRef<boolean>(isInlineActive);
  isInlineActiveRef.current = isInlineActive;
  const musicTrackRef = useRef<StoryMusicTrack | undefined>(musicTrack);
  musicTrackRef.current = musicTrack;
  const inlineVideoDurationRef = useRef<number | undefined>(inlineVideoDurationSec);
  inlineVideoDurationRef.current = inlineVideoDurationSec;

  // Drive live playback when this Feed video card is the single active centered video in viewport
  useEffect(() => {
    if (!isFeedInlineMode || !isInlineActive) return;
    const el = videoRef.current;
    if (!el) return;

    // Guarantee any previously active photo-music post stops immediately when a Video post takes focus
    if (!musicTrack) {
      stopAnyActiveFeedMusic();
    }

    const initialMuted = effectiveInlineMutedRef.current;
    applyMobileInlineVideoAttributes(el);
    el.defaultMuted = initialMuted;
    applyVideoManualAudioMix(el, normalizedMixRef.current, initialMuted);
    lastInlineVideoTimeRef.current = 0;

    const startPlayback = () => {
      const vid = videoRef.current;
      if (!vid || playInFlightRef.current) return;
      if (!vid.paused && vid.readyState >= 2) {
        setIsInlinePlaying(true);
        return;
      }
      playInFlightRef.current = true;
      const playPromise = vid.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            playInFlightRef.current = false;
            setIsInlinePlaying(true);
          })
          .catch((err: unknown) => {
            playInFlightRef.current = false;
            const errName = (err as { name?: string } | null)?.name ?? '';
            if (errName === 'AbortError') return;
            // If mobile browser blocks unmuted autoplay on this newly mounted video,
            // fall back to muted ONLY on this element so video frames keep playing smoothly
            if (!vid.muted) {
              vid.defaultMuted = true;
              vid.muted = true;
              setAutoplayFallbackMuted(true);
              vid.play()
                .then(() => setIsInlinePlaying(true))
                .catch(() => {});
            }
          });
      } else {
        playInFlightRef.current = false;
      }
    };

    startPlayback();
    // Single gentle retry only if metadata is already buffered (NEVER calls vid.load() which aborts mobile buffering!)
    const retryTimer = window.setTimeout(() => {
      const vid = videoRef.current;
      if (vid && vid.paused && vid.readyState >= 2) {
        startPlayback();
      }
    }, 600);

    return () => {
      window.clearTimeout(retryTimer);
      playInFlightRef.current = false;
      el.pause();
      // Immediately release mobile hardware video decoder buffer when scrolling away
      try {
        el.removeAttribute('src');
        el.load();
      } catch {
        // Ignore cleanup errors
      }
      if (inlineFeedId && activeFeedMusicPostKey === inlineFeedId) {
        if (!isModalMusicOwnerActive()) {
          storyAudioEngine.stop();
        }
        setActiveFeedMusicPostKey(null);
      }
    };
  }, [isFeedInlineMode, isInlineActive, src, inlineFeedId, musicTrack?.id]);

  // Synchronize attached background music track (Hook audio) for Feed Video / PopClips posts
  useEffect(() => {
    if (!isFeedInlineMode || !inlineFeedId || !musicTrack) return;
    if (isModalMusicOwnerActive()) return;
    if (!isInlineActive || clipMuted || autoplayFallbackMuted || isDubActivelySpeaking) {
      if (activeFeedMusicPostKey === inlineFeedId) {
        if (!isModalMusicOwnerActive()) {
          storyAudioEngine.setMuted(true);
          storyAudioEngine.stop();
        }
        setActiveFeedMusicPostKey(null);
      }
      return;
    }

    const hydratedTrack = musicTrack.audioUrl
      ? musicTrack
      : (STORY_MUSIC_CATALOG.find((t) => t.id === musicTrack.id) ?? musicTrack);
    const maxPlayDurationSec = resolveEffectiveMusicDurationSec(normalizedMix, {
      hasVideo: true,
      videoDurationSec: inlineVideoDurationSec,
      isUserUploaded: Boolean(hydratedTrack.isUserUploaded),
    });
    const currentState = storyAudioEngine.getState();
    const isAlreadyPlayingThis =
      activeFeedMusicPostKey === inlineFeedId &&
      currentState.trackId === hydratedTrack.id &&
      !currentState.blockedByAutoplay;

    if (isAlreadyPlayingThis && (currentState.isPlaying || currentState.isLoading)) {
      if (currentState.isMuted) storyAudioEngine.setMuted(false);
      storyAudioEngine.setVolume(normalizedMix.musicVolumePct / 100);
      storyAudioEngine.setMaxPlayDurationSec(maxPlayDurationSec);
      return;
    }

    setActiveFeedMusicPostKey(inlineFeedId);
    void storyAudioEngine.playTrack(hydratedTrack, {
      loop: true,
      startMuted: false,
      volume: normalizedMix.musicVolumePct / 100,
      startAtSec: normalizedMix.musicStartSec,
      maxPlayDurationSec,
    });
  }, [
    isFeedInlineMode,
    inlineFeedId,
    musicTrack,
    isInlineActive,
    clipMuted,
    autoplayFallbackMuted,
    isDubActivelySpeaking,
    inlineVideoDurationSec,
    normalizedMix.musicVolumePct,
    normalizedMix.musicStartSec,
    normalizedMix.musicDurationMode,
    normalizedMix.musicClipDurationSec,
  ]);

  // Reverse Handover: when Floating YouTube closes (X), synchronously restore hook music & video audio
  // inside the user's tap gesture so mobile & desktop immediately resume on the same active post
  useEffect(() => {
    if (!isFeedInlineMode || !inlineFeedId) return;
    return registerFloatingYouTubeCloseHandler(() => {
      if (!isInlineActiveRef.current || isModalMusicOwnerActive()) return;
      if (getGlobalFeedMuted()) return;
      setAutoplayFallbackMuted(false);
      const track = musicTrackRef.current;
      const mix = normalizedMixRef.current;
      if (track) {
        const hydratedTrack = track.audioUrl
          ? track
          : (STORY_MUSIC_CATALOG.find((t) => t.id === track.id) ?? track);
        const maxPlayDurationSec = resolveEffectiveMusicDurationSec(mix, {
          hasVideo: true,
          videoDurationSec: inlineVideoDurationRef.current,
          isUserUploaded: Boolean(hydratedTrack.isUserUploaded),
        });
        setActiveFeedMusicPostKey(inlineFeedId);
        void storyAudioEngine.playTrack(hydratedTrack, {
          loop: true,
          startMuted: false,
          volume: mix.musicVolumePct / 100,
          startAtSec: mix.musicStartSec,
          maxPlayDurationSec,
        });
      }
      const el = videoRef.current;
      if (el) {
        const targetMuted = mix.muteOriginal || mix.originalVolumePct <= 0;
        el.defaultMuted = targetMuted;
        applyVideoManualAudioMix(el, mix, targetMuted);
        if (el.paused && !playInFlightRef.current) {
          playInFlightRef.current = true;
          el.play()
            .then(() => {
              playInFlightRef.current = false;
              setIsInlinePlaying(true);
            })
            .catch(() => {
              playInFlightRef.current = false;
            });
        }
      }
    });
  }, [isFeedInlineMode, inlineFeedId]);

  // Live audio/mute sync while inline video stays playing (never pauses or re-triggers autoplay startup)
  useEffect(() => {
    if (!isFeedInlineMode || !isInlineActive) return;
    const el = videoRef.current;
    if (!el) return;
    el.defaultMuted = effectiveInlineMuted;
    applyVideoManualAudioMix(el, normalizedMix, effectiveInlineMuted);
    if (el.paused && el.readyState >= 2 && !playInFlightRef.current) {
      playInFlightRef.current = true;
      el.play()
        .then(() => {
          playInFlightRef.current = false;
          setIsInlinePlaying(true);
        })
        .catch(() => {
          playInFlightRef.current = false;
        });
    }
  }, [
    isFeedInlineMode,
    isInlineActive,
    effectiveInlineMuted,
    normalizedMix.originalVolumePct,
    normalizedMix.muteOriginal,
  ]);

  // Sync audio mix for non-inline mode (e.g., Lightbox / standalone video controls)
  useEffect(() => {
    if (isFeedInlineMode) return;
    const el = videoRef.current;
    if (!el) return;
    applyVideoManualAudioMix(el, normalizedMix, false);
    if (!mixForcesMute) {
      el.muted = userMuted;
    }
  }, [
    isFeedInlineMode,
    normalizedMix.originalVolumePct,
    normalizedMix.muteOriginal,
    mixForcesMute,
    userMuted,
  ]);

  // Pause non-inline video cleanly when scrolled off-screen
  useEffect(() => {
    if (
      isFeedInlineMode ||
      isPosterOnlyPreview ||
      !pauseWhenOffscreen ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return;
    }
    const el = videoRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry && !entry.isIntersecting && !el.paused) {
          el.pause();
        }
      },
      { threshold: 0.08 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isFeedInlineMode, isPosterOnlyPreview, pauseWhenOffscreen]);

  const handleToggleInlineMute = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!hasAnyAudioChannel || !inlineFeedId) return;
    const nextMuted = !(clipMuted || autoplayFallbackMuted || isHookBlockedByAutoplay);
    setAutoplayFallbackMuted(false);
    // Updates the single Global Feed Mute State for ALL posts (videos, PopClips, photo-music posts, & full-screen)
    setFeedClipMuted(inlineFeedId, nextMuted);
    if (nextMuted) {
      stopAnyActiveFeedMusic();
      videoAudioDubEngine.pause(dubOwnerId);
    } else {
      if (!musicTrack) {
        stopAnyActiveFeedMusic();
      }
      if (!isInlineActive) {
        requestFeedInlineVideoActive(inlineFeedId);
      }
      // Synchronously start attached music inside user tap gesture on mobile so iOS Safari unlocks WebAudio/HTMLAudio immediately
      if (musicTrack) {
        const hydratedTrack = musicTrack.audioUrl
          ? musicTrack
          : (STORY_MUSIC_CATALOG.find((t) => t.id === musicTrack.id) ?? musicTrack);
        const maxPlayDurationSec = resolveEffectiveMusicDurationSec(normalizedMix, {
          hasVideo: true,
          videoDurationSec: inlineVideoDurationSec,
          isUserUploaded: Boolean(hydratedTrack.isUserUploaded),
        });
        setActiveFeedMusicPostKey(inlineFeedId);
        void storyAudioEngine.playTrack(hydratedTrack, {
          loop: true,
          startMuted: false,
          volume: normalizedMix.musicVolumePct / 100,
          startAtSec: normalizedMix.musicStartSec,
          maxPlayDurationSec,
        });
      }
    }
    const vid = videoRef.current;
    if (vid) {
      const targetVideoMuted = mixForcesMute || nextMuted || isDubActivelySpeaking;
      vid.defaultMuted = targetVideoMuted;
      applyVideoManualAudioMix(vid, normalizedMix, targetVideoMuted);
      if (vid.paused && !playInFlightRef.current) {
        playInFlightRef.current = true;
        vid.play()
          .then(() => {
            playInFlightRef.current = false;
            setIsInlinePlaying(true);
          })
          .catch(() => {
            playInFlightRef.current = false;
          });
      }
    }
  };

  if (isPosterOnlyPreview) {
    return (
      <div
        role={onOpenFullScreen ? 'button' : undefined}
        tabIndex={onOpenFullScreen ? 0 : undefined}
        onClick={onOpenFullScreen ? () => onOpenFullScreen() : undefined}
        onKeyDown={
          onOpenFullScreen
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenFullScreen();
                }
              }
            : undefined
        }
        aria-label={onOpenFullScreen ? 'เปิดดูวิดีโอเต็มจอ' : undefined}
        className={`relative w-full h-full flex items-center justify-center bg-[#0F241B] min-h-[200px] ${
          onOpenFullScreen ? 'cursor-pointer group' : ''
        }`}
      >
        {poster ? (
          <img
            src={poster}
            alt={ariaLabel || 'ตัวอย่างวิดีโอ'}
            className={className}
          />
        ) : (
          <div className="py-12 px-4 flex flex-col items-center justify-center gap-2 text-[#F5DC8E]">
            <Clapperboard className="w-8 h-8 opacity-80" />
            <span className="text-xs font-bold">วิดีโอ PopSocial</span>
          </div>
        )}
        {showCloudLoadingSpinner ? (
          <div className="absolute inset-0 bg-black/35 flex items-center justify-center pointer-events-none">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1B4332]/92 border border-[#D4AF37]/80 text-[#F5DC8E] text-xs font-bold shadow-md">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>กำลังโหลดวิดีโอ...</span>
            </span>
          </div>
        ) : (
          <>
            {onOpenFullScreen && (
              <span className="pointer-events-none absolute w-14 h-14 rounded-full bg-black/55 border-2 border-white/80 text-white flex items-center justify-center shadow-xl transition-transform group-hover:scale-105">
                <Play className="w-7 h-7 ml-0.5 fill-white" />
              </span>
            )}
            <span className="absolute bottom-3 left-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/65 text-white/95 text-[10.5px] font-semibold pointer-events-none">
              <Clapperboard className="w-3 h-3 text-[#F5DC8E] shrink-0" />
              <span>วิดีโอขนาดใหญ่กว่า 8 MB (เล่นเต็มไฟล์ในอุปกรณ์ที่อัปโหลด)</span>
            </span>
          </>
        )}
      </div>
    );
  }

  // Feed inline autoplay mode: ONLY the single active centered video mounts <video> and plays automatically,
  // while inactive cards remain lightweight poster images (protecting mobile hardware decoders!).
  // Includes bottom-right sound toggle that switches audio live without pausing playback or opening fullscreen.
  if (isFeedInlineMode && onOpenFullScreen) {
    return (
      <div
        ref={containerRef}
        role="button"
        tabIndex={0}
        onClick={() => {
          if (videoRef.current && !videoRef.current.paused) {
            videoRef.current.pause();
          }
          onOpenFullScreen();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (videoRef.current && !videoRef.current.paused) {
              videoRef.current.pause();
            }
            onOpenFullScreen();
          }
        }}
        aria-label="เปิดดูวิดีโอเต็มจอ"
        className="relative w-full h-full flex items-center justify-center cursor-pointer group touch-manipulation bg-[#0F241B]"
      >
        {isInlineActive ? (
          <video
            ref={videoRef}
            src={src}
            poster={poster}
            controls={false}
            autoPlay
            loop
            playsInline
            muted={effectiveInlineMuted}
            preload="auto"
            aria-label={ariaLabel}
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              applyMobileInlineVideoAttributes(el);
              applyVideoManualAudioMix(el, normalizedMix, effectiveInlineMuted);
              if (Number.isFinite(el.duration) && el.duration > 0) {
                setInlineVideoDurationSec(el.duration);
              }
              if (el.paused && !playInFlightRef.current) {
                playInFlightRef.current = true;
                el.play()
                  .then(() => {
                    playInFlightRef.current = false;
                    setIsInlinePlaying(true);
                  })
                  .catch(() => {
                    playInFlightRef.current = false;
                  });
              }
            }}
            onCanPlay={(e) => {
              const el = e.currentTarget;
              if (el.paused && !playInFlightRef.current) {
                playInFlightRef.current = true;
                el.play()
                  .then(() => {
                    playInFlightRef.current = false;
                    setIsInlinePlaying(true);
                  })
                  .catch(() => {
                    playInFlightRef.current = false;
                  });
              }
            }}
            onPlaying={() => {
              playInFlightRef.current = false;
              setIsInlinePlaying(true);
            }}
            onPause={() => setIsInlinePlaying(false)}
            onEnded={() => {
              if (musicTrack && inlineFeedId && activeFeedMusicPostKey === inlineFeedId) {
                storyAudioEngine.pause();
              }
            }}
            onTimeUpdate={(e) => {
              const el = e.currentTarget;
              if (Number.isFinite(el.duration) && el.duration > 0) {
                setInlineProgressPct(Math.min(100, Math.max(0, (el.currentTime / el.duration) * 100)));
              }
              const prevTime = lastInlineVideoTimeRef.current;
              const nextTime = el.currentTime;
              lastInlineVideoTimeRef.current = nextTime;
              // Keep background music tightly locked to video loop start when short clip restarts
              if (
                musicTrack &&
                inlineFeedId &&
                activeFeedMusicPostKey === inlineFeedId &&
                prevTime > 1.5 &&
                nextTime < 0.45 &&
                storyAudioEngine.getState().trackId === musicTrack.id
              ) {
                storyAudioEngine.setStartAtSec(normalizedMix.musicStartSec, true);
              }
            }}
            className={className}
          />
        ) : poster ? (
          <img
            src={poster}
            alt={ariaLabel || 'ตัวอย่างวิดีโอ'}
            loading="lazy"
            className={className}
          />
        ) : (
          <div className={`min-h-[220px] flex flex-col items-center justify-center gap-2 text-[#F5DC8E] ${className}`}>
            <Clapperboard className="w-8 h-8 opacity-85" />
            <span className="text-xs font-bold">วิดีโอ PopSocial</span>
          </div>
        )}

        {/* Center Play hint (fades out cleanly while playing inline so user watches unobstructed on Feed) */}
        <div
          className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity duration-200 ${
            isInlineActive && isInlinePlaying
              ? 'opacity-0 group-hover:opacity-100 bg-black/0 group-hover:bg-black/15'
              : 'opacity-100 bg-black/12 group-hover:bg-black/22'
          }`}
        >
          <span className="w-13 h-13 rounded-full bg-black/55 backdrop-blur-xs border-2 border-white/85 text-white flex items-center justify-center shadow-2xl transition-transform group-hover:scale-105">
            <Play className="w-6 h-6 ml-0.5 fill-white" />
          </span>
        </div>

        {/* Translated Subtitle / Safe Fallback Overlay Strip */}
        {!hasMusicTrack && audioMode === 'translated' && isInlineActive && (
          <div className="absolute bottom-14 inset-x-3 z-20 pointer-events-none">
            <VideoTranslatedSubtitleBar
              mode={audioMode}
              dubSnapshot={dubSnapshot}
              ownerId={dubOwnerId}
              audioTargetLang={audioTargetLang}
              isMuted={clipMuted}
              onRestoreOriginal={() => {
                setAudioMode('original');
                videoAudioDubEngine.stop(dubOwnerId);
              }}
              compact
            />
          </div>
        )}

        {/* Bottom-Right Independent Video Audio Language + Mute / Unmute Controls */}
        <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5">
          {!compactControls && (
            <VideoAudioLanguageControl
              mode={audioMode}
              audioTargetLang={audioTargetLang}
              dubState={dubSnapshot.ownerId === dubOwnerId ? dubSnapshot.state : undefined}
              variant="inline"
              menuAlign="right"
              menuDirection="up"
              isMusicOnly={hasMusicTrack}
              onSelectOriginal={() => {
                setAudioMode('original');
                videoAudioDubEngine.stop(dubOwnerId);
              }}
              onSelectTranslatedLanguage={(_lang: ContentLanguageCode) => {
                if (hasMusicTrack) return;
                setAudioMode('translated');
                if (inlineFeedId) {
                  setAutoplayFallbackMuted(false);
                  setFeedClipMuted(inlineFeedId, false);
                  stopAnyActiveFeedMusic();
                  if (!isInlineActive) {
                    requestFeedInlineVideoActive(inlineFeedId);
                  }
                }
              }}
            />
          )}

          <button
            type="button"
            onClick={handleToggleInlineMute}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            disabled={!hasAnyAudioChannel}
            aria-label={
              !hasAnyAudioChannel
                ? 'วิดีโอนี้ปิดเสียงต้นฉบับ'
                : effectiveUiMuted
                  ? 'เปิดเสียงวิดีโอ'
                  : 'ปิดเสียงวิดีโอ'
            }
            aria-pressed={!effectiveUiMuted}
            title={
              !hasAnyAudioChannel
                ? 'ปิดเสียงต้นฉบับ'
                : effectiveUiMuted
                  ? 'เปิดเสียงวิดีโอ'
                  : 'ปิดเสียงวิดีโอ'
            }
            className={`${
              compactControls ? 'min-w-[36px] min-h-[36px] px-2.5 py-1.5' : 'min-h-[38px] px-3 py-1.5'
            } rounded-full bg-[#1B4332]/90 hover:bg-[#1B4332] text-white border border-[#D4AF37]/80 text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-md cursor-pointer touch-manipulation disabled:opacity-75`}
          >
            {effectiveUiMuted ? (
              <>
                <VolumeX className="w-4 h-4 text-[#F3D88B] shrink-0" />
                {!compactControls && <span>ปิดเสียง</span>}
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4 text-[#F3D88B] shrink-0" />
                {!compactControls && <span>เปิดเสียง</span>}
              </>
            )}
          </button>
        </div>

        {/* Live Playback Progress Line along Bottom Edge while playing inline on Feed */}
        <div className="pointer-events-none absolute bottom-0 inset-x-0 z-10 h-1 bg-white/25">
          <div
            className="h-full bg-[#D4AF37] transition-[width] duration-150"
            style={{ width: `${isInlineActive ? inlineProgressPct : 0}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      role={onOpenFullScreen ? 'button' : undefined}
      tabIndex={onOpenFullScreen ? 0 : undefined}
      onClick={
        onOpenFullScreen
          ? () => {
              if (videoRef.current && !videoRef.current.paused) {
                videoRef.current.pause();
              }
              onOpenFullScreen();
            }
          : undefined
      }
      onKeyDown={
        onOpenFullScreen
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (videoRef.current && !videoRef.current.paused) {
                  videoRef.current.pause();
                }
                onOpenFullScreen();
              }
            }
          : undefined
      }
      aria-label={onOpenFullScreen ? 'เปิดดูวิดีโอเต็มจอ' : undefined}
      className={`relative w-full h-full flex items-center justify-center ${
        onOpenFullScreen ? 'cursor-pointer group touch-manipulation' : ''
      }`}
    >
      <video
        ref={(el) => {
          videoRef.current = el;
          if (el) {
            applyMobileInlineVideoAttributes(el);
          }
        }}
        src={src}
        poster={poster}
        controls={onOpenFullScreen ? false : controls}
        autoPlay={autoPlay}
        playsInline
        muted={mixForcesMute || userMuted}
        onLoadedMetadata={(e) => {
          applyVideoManualAudioMix(e.currentTarget, normalizedMix, false);
          if (!mixForcesMute) {
            e.currentTarget.muted = userMuted;
          }
        }}
        onVolumeChange={(e) => {
          if (!mixForcesMute) {
            setUserMuted(e.currentTarget.muted);
          }
        }}
        onEnded={() => {
          if (hasMusicTrack) {
            storyAudioEngine.pause();
          }
        }}
        preload={onOpenFullScreen ? 'none' : preload}
        aria-label={ariaLabel}
        className={className}
      />
      {onOpenFullScreen && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/10 group-hover:bg-black/22 transition-colors">
          <span className="w-14 h-14 rounded-full bg-black/55 backdrop-blur-xs border-2 border-white/85 text-white flex items-center justify-center shadow-2xl transition-transform group-hover:scale-105">
            <Play className="w-7 h-7 ml-0.5 fill-white" />
          </span>
        </div>
      )}
      {controls && !mixForcesMute && !onOpenFullScreen && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            const nextMuted = !userMuted;
            setUserMuted(nextMuted);
            if (videoRef.current) {
              videoRef.current.muted = nextMuted;
            }
          }}
          aria-label={userMuted ? 'เปิดเสียงวิดีโอ' : 'ปิดเสียงวิดีโอ'}
          title={userMuted ? 'เปิดเสียงวิดีโอ' : 'ปิดเสียงวิดีโอ'}
          className="absolute bottom-12 right-3 z-10 w-8 h-8 rounded-full bg-[#1B4332]/85 hover:bg-[#1B4332] text-[#F5DC8E] border border-[#D4AF37]/75 flex items-center justify-center shadow-sm cursor-pointer"
        >
          {userMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      )}
    </div>
  );
};

const YouTubeMiniIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className={`${className} shrink-0`}
    fill="none"
  >
    <rect x="2" y="5" width="20" height="14" rx="4" fill="#FF0000" />
    <path d="M10 9.2L15.4 12L10 14.8V9.2Z" fill="#FFFFFF" />
  </svg>
);

interface FeedPostMusicBarProps {
  postKey: string;
  musicTrack: StoryMusicTrack;
  audioMix?: AudioMixSettings;
  variant?: 'card' | 'embedded' | 'overlay' | 'marquee' | 'lightbox';
  disableAutoStopOnScroll?: boolean;
  isLightboxInstance?: boolean;
  focusContainerRef?: React.RefObject<HTMLElement | null>;
}

export const FeedPostMusicBar: React.FC<FeedPostMusicBarProps> = ({
  postKey,
  musicTrack,
  audioMix,
  variant = 'card',
  disableAutoStopOnScroll = false,
  isLightboxInstance = false,
  focusContainerRef,
}) => {
  const barContainerRef = useRef<HTMLDivElement | null>(null);
  const normalizedMix = normalizeAudioMix(audioMix ?? DEFAULT_AUDIO_MIX);
  const musicInlineId = `feed-music-${postKey}`;
  const isFeedAutoplayManaged =
    !disableAutoStopOnScroll && !isLightboxInstance && variant !== 'lightbox';

  const musicTrackRef = useRef<StoryMusicTrack>(musicTrack);
  musicTrackRef.current = musicTrack;
  const normalizedMixRef = useRef<AudioMixSettings>(normalizedMix);
  normalizedMixRef.current = normalizedMix;

  const [isInlineActive, setIsInlineActive] = useState<boolean>(false);

  const useGlobalFeedMute = !disableAutoStopOnScroll;

  const {
    isPlaying,
    isLoading,
    isMuted,
    blockedByAutoplay,
    currentTimeSec,
    durationSec,
    togglePlay,
    toggleMute,
    seekTo,
  } = useFeedMusicPlayback(
    postKey,
    musicTrack,
    audioMix,
    () => {
      if (isFeedAutoplayManaged) {
        requestFeedInlineVideoActive(musicInlineId);
      }
    },
    useGlobalFeedMute
  );

  // Register this Feed music post with the unified single-active scroll-focus coordinator
  // so inline videos and photo-with-music posts NEVER overlap and stop immediately on scroll-out/modal open
  useEffect(() => {
    if (!isFeedAutoplayManaged) {
      setIsInlineActive(false);
      return;
    }
    const targetEl = focusContainerRef?.current ?? barContainerRef.current;
    if (!targetEl) return;

    return registerFeedInlineVideo(musicInlineId, targetEl, (active) => {
      setIsInlineActive(active);
    });
  }, [isFeedAutoplayManaged, musicInlineId, focusContainerRef]);

  const isInlineActiveRef = useRef<boolean>(isInlineActive);
  isInlineActiveRef.current = isInlineActive;

  // Auto-play ONLY when scrolled into single-post focus AND Global Feed state is Unmuted;
  // stop immediately when scrolled past, suspended, or globally muted
  useEffect(() => {
    if (!isFeedAutoplayManaged) return;

    if (isMuted) {
      stopFeedPostAudioIfActive(postKey, musicTrackRef.current.id);
      return;
    }

    if (isInlineActive) {
      if (!userPausedMusicPosts.has(postKey) && !floatingYouTubePausedPosts.has(postKey)) {
        startOrResumeFeedPostMusic(postKey, musicTrackRef.current, normalizedMixRef.current, false);
      }
      return;
    }

    // Keep music uninterrupted if this exact photo post was enlarged into its Lightbox
    if (openLightboxPostKeys.has(postKey)) {
      return;
    }

    userPausedMusicPosts.delete(postKey);
    stopFeedPostAudioIfActive(postKey, musicTrackRef.current.id);
  }, [isFeedAutoplayManaged, isInlineActive, isMuted, postKey, musicTrack.id]);

  // Reverse Handover: when Floating YouTube closes (X), synchronously resume hook audio on this
  // active photo-music post (Feed or Lightbox) inside the user's tap gesture
  useEffect(() => {
    return registerFloatingYouTubeCloseHandler(() => {
      if (isModalMusicOwnerActive()) return;
      if (getGlobalFeedMuted()) return;
      if (userPausedMusicPosts.has(postKey)) return;
      const shouldResume =
        (isFeedAutoplayManaged && isInlineActiveRef.current) ||
        (isLightboxInstance && openLightboxPostKeys.has(postKey));
      if (!shouldResume) return;
      startOrResumeFeedPostMusic(postKey, musicTrackRef.current, normalizedMixRef.current, false);
    });
  }, [isFeedAutoplayManaged, isLightboxInstance, postKey]);

  const isCC =
    musicTrack.isCopyrightFree === true ||
    musicTrack.licenseType === 'royalty-free' ||
    musicTrack.licenseType === 'creator-free';
  const isInternalLibrary = isInternalLibraryMusicTrack(musicTrack);
  const { openTrack: openFloatingYouTube } = useFloatingYouTube();
  const { isDirect: hasDirectYouTube } = resolveMusicYouTubeUrl(musicTrack);

  const handleOpenYouTubeInApp = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    floatingYouTubePausedPosts.add(postKey);
    stopAnyActiveFeedMusic();
    claimAudioForFloatingYouTube();
    openFloatingYouTube(musicTrack);
  };

  const handleTogglePlayClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    togglePlay();
  };

  const handleToggleMuteClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    toggleMute();
  };

  if (variant === 'lightbox') {
    return (
      <div
        data-lightbox-control="true"
        className="inline-flex items-center gap-2 max-w-[68vw] sm:max-w-xs px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/25 text-white shadow-sm"
      >
        <button
          type="button"
          onClick={handleTogglePlayClick}
          aria-label={isPlaying ? 'หยุดเพลงประกอบชั่วคราว' : 'เล่นเพลงประกอบโพสต์'}
          className="w-7 h-7 rounded-full bg-[#D4AF37] text-[#143326] flex items-center justify-center shrink-0 cursor-pointer"
        >
          {isLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          )}
        </button>
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold text-[#F8E7B5] truncate">{musicTrack.title}</p>
          <p className="text-[10px] text-white/75 truncate">{musicTrack.artist}</p>
        </div>
        {isInternalLibrary && (
          <button
            type="button"
            onClick={handleOpenYouTubeInApp}
            onTouchStart={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label={`ฟังเพลงเต็ม ${musicTrack.title} ในกล่องยูทูปลอย`}
            title={hasDirectYouTube ? 'ฟังเพลงเต็มบน YouTube ในแอป' : 'เปิดเพลงเต็มบน YouTube ในแอป'}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#D4AF37]/90 hover:bg-[#E2BF4E] text-[#143326] text-[10px] font-extrabold shrink-0 cursor-pointer transition-colors"
          >
            <YouTubeMiniIcon className="w-3 h-3" />
            <span>ฟังเพลง</span>
          </button>
        )}
        <button
          type="button"
          onClick={handleToggleMuteClick}
          aria-label={isMuted ? 'เปิดเสียงเพลง' : 'ปิดเสียงเพลง'}
          className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-[#F8E7B5] flex items-center justify-center shrink-0 cursor-pointer"
        >
          {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
      </div>
    );
  }

  // Ultra-minimalist bottom edge bar for Feed photo cards:
  // Bottom-left: tiny music note icon + continuously scrolling song title (11.5px white with soft shadow)
  // Bottom-right: crisp, easy-to-tap Mute / Unmute circular toggle synced 100% with the inner photo viewer.
  if (variant === 'marquee') {
    const marqueeLabel = musicTrack.artist
      ? `${musicTrack.title} · ${musicTrack.artist}`
      : musicTrack.title;
    const isEffectivelySilent = isMuted || blockedByAutoplay;

    const handleMarqueeTap = (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (isEffectivelySilent) {
        toggleMute();
        return;
      }
      togglePlay();
    };

    return (
      <div
        ref={barContainerRef}
        data-lightbox-control="true"
        className="w-full flex items-center justify-between gap-2 pointer-events-none"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto inline-flex items-center gap-1.5 min-w-0 max-w-[82%] sm:max-w-[74%]"
        >
          <button
            type="button"
            onClick={handleMarqueeTap}
            aria-label={
              isEffectivelySilent
                ? `เปิดเสียงเพลง ${musicTrack.title}`
                : isPlaying
                  ? `พักเพลง ${musicTrack.title}`
                  : `เล่นเพลง ${musicTrack.title}`
            }
            title={marqueeLabel}
            className="inline-flex items-center gap-1.5 min-w-0 max-w-full px-2 py-0.5 rounded-full bg-black/28 hover:bg-black/44 backdrop-blur-[2px] text-white/95 cursor-pointer transition-colors"
          >
            <Music2
              className={`w-3 h-3 shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.92)] ${
                isPlaying && !isEffectivelySilent ? 'text-white' : 'text-white/75'
              }`}
            />
            <span className="feed-music-marquee-mask overflow-hidden whitespace-nowrap max-w-[135px] sm:max-w-[205px] leading-tight">
              <span className="feed-music-marquee-track text-[11.5px] font-medium tracking-[0.01em] text-white/95 [text-shadow:0_1px_3px_rgba(0,0,0,0.92),0_0_8px_rgba(0,0,0,0.45)]">
                <span className="pr-8">{marqueeLabel}</span>
                <span className="pr-8" aria-hidden="true">
                  {marqueeLabel}
                </span>
              </span>
            </span>
          </button>

          {isInternalLibrary && (
            <button
              type="button"
              onClick={handleOpenYouTubeInApp}
              onTouchStart={(e) => e.stopPropagation()}
              onTouchEnd={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label={`ฟังเพลงเต็ม ${musicTrack.title} ในกล่องยูทูปลอย`}
              title="ฟังเพลงเต็มในกล่องยูทูปลอย (ปิดเสียงพรีวิวอัตโนมัติ)"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#143326]/82 hover:bg-[#1B4332] backdrop-blur-md border border-[#D4AF37]/75 text-[10.5px] font-extrabold text-[#F8E7B5] shrink-0 shadow-xs cursor-pointer touch-manipulation transition-colors whitespace-nowrap"
            >
              <YouTubeMiniIcon className="w-3 h-3" />
              <span>ฟังเพลง</span>
            </button>
          )}
        </div>

        {/* Dedicated Feed Mute / Unmute Button (instant 1-tap silence/unmute right on Feed, synced with inner viewer) */}
        <button
          type="button"
          onClick={handleToggleMuteClick}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label={isEffectivelySilent ? 'เปิดเสียงเพลง' : 'ปิดเสียงเพลง'}
          aria-pressed={!isEffectivelySilent}
          title={isEffectivelySilent ? 'เปิดเสียงเพลง' : 'ปิดเสียงเพลง'}
          className="pointer-events-auto w-8 h-8 rounded-full bg-black/48 hover:bg-black/68 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shrink-0 shadow-sm cursor-pointer touch-manipulation transition-colors"
        >
          {isEffectivelySilent ? (
            <VolumeX className="w-4 h-4 text-white/90" />
          ) : (
            <Volume2 className="w-4 h-4 text-[#F5DC8E]" />
          )}
        </button>
      </div>
    );
  }

  // Translucent frosted-glass floating overlay bar inside full-screen photo lightbox
  // Features clear frosted glass so the photo behind stays visible + smooth interactive scrubber to jump to any part of the song
  if (variant === 'overlay') {
    const segmentWindowSec =
      normalizedMix.musicDurationMode === 'manual' && normalizedMix.musicClipDurationSec
        ? normalizedMix.musicClipDurationSec
        : isInternalLibrary
          ? STANDARD_MUSIC_PREVIEW_DURATION_SEC
          : null;
    const segmentSummary = segmentWindowSec
      ? `${formatSecondsMmSs(normalizedMix.musicStartSec)}–${formatSecondsMmSs(
          normalizedMix.musicStartSec + segmentWindowSec
        )}`
      : normalizedMix.musicStartSec > 0
        ? `เริ่ม ${formatSecondsMmSs(normalizedMix.musicStartSec)}`
        : musicTrack.isUserUploaded
          ? `MP3 เต็มเพลง (${musicTrack.durationLabel})`
          : 'พรีวิว 60 วิ';

    const safeDur = Math.max(1, durationSec);
    const scrubPct = Math.max(0, Math.min(100, (currentTimeSec / safeDur) * 100));

    return (
      <div
        ref={barContainerRef}
        data-lightbox-control="true"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto w-full px-2.5 py-2 rounded-2xl bg-black/22 backdrop-blur-md border border-white/25 text-white shadow-sm space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleTogglePlayClick}
              aria-label={isPlaying ? `หยุดพรีวิวเพลง ${musicTrack.title}` : `เล่นพรีวิวเพลง ${musicTrack.title}`}
              className="relative w-8 h-8 rounded-full overflow-hidden bg-[#D4AF37]/88 text-[#143326] flex items-center justify-center shrink-0 cursor-pointer shadow-xs"
            >
              {musicTrack.artworkUrl ? (
                <>
                  <img
                    src={musicTrack.artworkUrl}
                    alt={musicTrack.title}
                    className="w-full h-full object-cover opacity-85"
                  />
                  <span className="absolute inset-0 bg-black/30 flex items-center justify-center text-[#F8E7B5]">
                    {isLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    )}
                  </span>
                </>
              ) : isLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
              )}
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <Music2 className="w-3.5 h-3.5 text-[#F5DC8E] shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]" />
                <p className="text-xs font-extrabold text-white truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                  {musicTrack.title}
                </p>
              </div>
              <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                <span className="text-[11px] text-white/92 truncate max-w-[155px] sm:max-w-[230px] drop-shadow-[0_1px_2px_rgba(0,0,0,0.82)]">
                  {musicTrack.artist} • {segmentSummary}
                </span>
                {musicTrack.isUserUploaded ? (
                  <span className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-black/22 border border-[#F5DC8E]/50 text-[#F8E7B5] text-[9px] font-bold shrink-0 backdrop-blur-xs">
                    <span>MP3 เต็มเพลง</span>
                  </span>
                ) : isCC ? (
                  <span className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-black/22 border border-emerald-300/40 text-emerald-100 text-[9px] font-bold shrink-0 backdrop-blur-xs">
                    <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
                    <span>พรีวิว 60 วิ</span>
                  </span>
                ) : (
                  <span className="hidden sm:inline-block px-1.5 py-0.5 rounded-full bg-black/22 border border-amber-300/40 text-amber-100 text-[9px] font-bold shrink-0 backdrop-blur-xs">
                    พรีวิว 60 วิ
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isInternalLibrary ? (
              <button
                type="button"
                onClick={handleOpenYouTubeInApp}
                onTouchStart={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                aria-label={`ฟังเพลงเต็ม ${musicTrack.title} ในกล่องยูทูปลอย`}
                title={hasDirectYouTube ? 'ฟังเพลงเต็มบน YouTube ในแอป' : 'เปิดฟังเพลงเต็มบน YouTube ในแอป'}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#D4AF37]/92 hover:bg-[#E2BF4E] backdrop-blur-xs text-[#143326] text-[11px] font-extrabold cursor-pointer transition-colors whitespace-nowrap"
              >
                <YouTubeMiniIcon className="w-3.5 h-3.5" />
                <span>ฟังเพลง</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleTogglePlayClick}
                className="px-2.5 py-1.5 rounded-full bg-[#D4AF37]/85 hover:bg-[#E2BF4E]/95 backdrop-blur-xs text-[#143326] text-[11px] font-extrabold cursor-pointer transition-colors"
              >
                {isPlaying ? 'พักเพลง' : blockedByAutoplay ? 'แตะฟังเพลง' : 'ฟังเพลง'}
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleMuteClick}
              aria-label={isMuted || blockedByAutoplay ? 'เปิดเสียงเพลงประกอบ' : 'ปิดเสียงเพลงประกอบ'}
              aria-pressed={!(isMuted || blockedByAutoplay)}
              className="w-8 h-8 rounded-full bg-black/24 hover:bg-black/42 border border-white/20 text-[#F8E7B5] flex items-center justify-center cursor-pointer transition-colors"
            >
              {isMuted || blockedByAutoplay ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Slim Interactive Translucent Song Scrubber (Drag/Tap to jump smoothly to any part of the track) */}
        <div
          className="flex items-center gap-2 pt-0.5"
          onClick={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <span className="text-[10px] font-bold text-white/90 tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] w-8 shrink-0">
            {formatSecondsMmSs(currentTimeSec)}
          </span>
          <div className="relative flex-1 flex items-center h-4">
            <div className="pointer-events-none absolute inset-x-0 h-1 rounded-full bg-white/30 overflow-hidden">
              <div
                className="h-full bg-[#F5DC8E] rounded-full transition-[width] duration-100"
                style={{ width: `${scrubPct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={Math.max(1, Math.floor(safeDur * 10) / 10)}
              step={0.5}
              value={Math.min(safeDur, currentTimeSec)}
              onChange={(e) => {
                e.stopPropagation();
                seekTo(Number(e.target.value));
              }}
              aria-label={`เลื่อนเลือกท่อนเพลง ${musicTrack.title}`}
              className="music-overlay-scrubber relative z-10 w-full h-4 cursor-pointer"
            />
          </div>
          <span className="text-[10px] font-bold text-white/85 tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] w-8 text-right shrink-0">
            {formatSecondsMmSs(safeDur)}
          </span>
        </div>
      </div>
    );
  }

  const isEmbedded = variant === 'embedded';

  return (
    <div
      ref={barContainerRef}
      onClick={(e) => e.stopPropagation()}
      className={
        isEmbedded
          ? 'w-full px-3 py-2.5 bg-gradient-to-r from-[#1B4332] to-[#23533E] border-t border-[#D4AF37]/45 text-white flex items-center justify-between gap-2.5'
          : 'mt-2.5 px-3 py-2 rounded-2xl bg-gradient-to-r from-[#1B4332] to-[#23533E] border border-[#D4AF37]/55 text-white flex items-center justify-between gap-2.5 shadow-xs'
      }
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={handleTogglePlayClick}
          aria-label={isPlaying ? `หยุดเพลง ${musicTrack.title}` : `เล่นเพลง ${musicTrack.title}`}
          className="relative w-9 h-9 rounded-xl overflow-hidden bg-[#D4AF37] text-[#143326] flex items-center justify-center shrink-0 cursor-pointer shadow-xs"
        >
          {musicTrack.artworkUrl ? (
            <>
              <img
                src={musicTrack.artworkUrl}
                alt={musicTrack.title}
                className="w-full h-full object-cover opacity-80"
              />
              <span className="absolute inset-0 bg-black/35 flex items-center justify-center text-[#F8E7B5]">
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </span>
            </>
          ) : isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <Music2 className="w-3.5 h-3.5 text-[#F5DC8E] shrink-0" />
            <p className="text-xs font-extrabold text-[#F8E7B5] truncate">{musicTrack.title}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
            <span className="text-[11px] text-white/85 truncate max-w-[155px] sm:max-w-[220px]">
              {musicTrack.artist} • {normalizedMix.musicStartSec > 0 ? `เริ่ม ${formatSecondsMmSs(normalizedMix.musicStartSec)}` : musicTrack.durationLabel}
            </span>
            {musicTrack.isUserUploaded ? (
              <span className="px-1.5 py-0.5 rounded-full bg-[#D4AF37]/20 border border-[#F5DC8E]/45 text-[#F8E7B5] text-[9px] font-bold">
                MP3 จากเครื่อง
              </span>
            ) : isCC ? (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/40 text-emerald-100 text-[9px] font-bold">
                <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
                <span>ไม่ติดลิขสิทธิ์ · พรีวิว 60 วิ</span>
              </span>
            ) : (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-100 text-[9px] font-bold">
                พรีวิว 60 วิ
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {isInternalLibrary ? (
          <button
            type="button"
            onClick={handleOpenYouTubeInApp}
            aria-label={`ฟังเพลงเต็ม ${musicTrack.title} ในกล่องยูทูปลอย`}
            title={hasDirectYouTube ? 'ฟังเพลงเต็มบน YouTube ในแอป' : 'เปิดฟังเพลงเต็มบน YouTube ในแอป'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#143326] text-[11px] font-extrabold cursor-pointer transition-colors whitespace-nowrap"
          >
            <YouTubeMiniIcon className="w-3.5 h-3.5" />
            <span>ฟังเพลง</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleTogglePlayClick}
            className="px-2.5 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#143326] text-[11px] font-extrabold cursor-pointer transition-colors"
          >
            {isPlaying ? 'พักเพลง' : blockedByAutoplay ? 'แตะฟังเพลง' : 'ฟังเพลง'}
          </button>
        )}
        <button
          type="button"
          onClick={handleToggleMuteClick}
          aria-label={isMuted ? 'เปิดเสียงเพลงประกอบ' : 'ปิดเสียงเพลงประกอบ'}
          className="w-8 h-8 rounded-xl bg-white/12 hover:bg-white/22 text-[#F8E7B5] flex items-center justify-center cursor-pointer"
        >
          {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
};

/**
 * Compact bottom-left music bar exclusively for Video posts with Internal Music Library tracks.
 * Sits cleanly to the left of the video's bottom-right Mute / Language controls with zero overlap.
 */
const FeedVideoLibraryMusicTrigger: React.FC<{
  postKey: string;
  musicTrack: StoryMusicTrack;
}> = ({ postKey, musicTrack }) => {
  const { openTrack: openFloatingYouTube } = useFloatingYouTube();
  const label = musicTrack.artist
    ? `${musicTrack.title} · ${musicTrack.artist}`
    : musicTrack.title;

  const handleOpen = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    floatingYouTubePausedPosts.add(postKey);
    stopAnyActiveFeedMusic();
    claimAudioForFloatingYouTube();
    openFloatingYouTube(musicTrack);
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-none absolute left-2.5 bottom-3 right-32 sm:right-40 z-20 flex items-center"
    >
      <div className="pointer-events-auto inline-flex items-center gap-1.5 min-w-0 max-w-full">
        <span
          title={label}
          className="inline-flex items-center gap-1.5 min-w-0 max-w-full px-2 py-1 rounded-full bg-black/45 backdrop-blur-xs text-white/95"
        >
          <Music2 className="w-3 h-3 shrink-0 text-[#F5DC8E]" />
          <span className="text-[11px] font-medium truncate max-w-[115px] sm:max-w-[180px]">
            {label}
          </span>
        </span>
        <button
          type="button"
          onClick={handleOpen}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label={`ฟังเพลงเต็ม ${musicTrack.title} ในกล่องยูทูปลอย`}
          title="ฟังเพลงเต็มในกล่องยูทูปลอย (ปิดเสียงวิดีโอ/พรีวิวอัตโนมัติ)"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#143326]/88 hover:bg-[#1B4332] backdrop-blur-md border border-[#D4AF37]/80 text-[10.5px] font-extrabold text-[#F8E7B5] shrink-0 shadow-sm cursor-pointer touch-manipulation transition-colors whitespace-nowrap"
        >
          <YouTubeMiniIcon className="w-3 h-3" />
          <span>ฟังเพลง</span>
        </button>
      </div>
    </div>
  );
};

const getSinglePostAspectFrameClass = (aspect?: StoryCropAspect): string => {
  switch (aspect) {
    case '9:16':
      return 'w-full max-w-[360px] aspect-[9/16] min-h-[300px] max-h-[640px] mx-auto';
    case '4:5':
      return 'w-full max-w-[512px] aspect-[4/5] min-h-[280px] max-h-[640px] mx-auto';
    case '1:1':
      return 'w-full max-w-[600px] aspect-square min-h-[260px] max-h-[600px] mx-auto';
    case '16:9':
      return 'w-full aspect-video min-h-[200px] max-h-[520px]';
    case 'free':
    default:
      return 'w-full';
  }
};

const getLightboxAspectFrameClass = (aspect?: StoryCropAspect): string => {
  switch (aspect) {
    case '9:16':
      return 'aspect-[9/16] h-[100dvh] max-h-[100dvh] max-w-[100vw]';
    case '4:5':
      return 'aspect-[4/5] h-[100dvh] max-h-[100dvh] max-w-[100vw]';
    case '1:1':
      return 'aspect-square h-[min(100vw,100dvh)] max-h-[100dvh] max-w-[100vw]';
    case '16:9':
      return 'aspect-video w-full max-w-6xl max-h-[100dvh]';
    case 'free':
    default:
      return 'w-full h-full max-w-[100vw] max-h-[100dvh]';
  }
};

const renderOverlaysLayer = (overlays?: StoryOverlayItem[], compact = false) => {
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
        className={`rounded-2xl font-bold text-center break-words leading-snug ${
          compact ? 'px-2 py-0.5 text-[10px]' : 'px-3.5 py-1.5 text-xs sm:text-sm'
        } ${getFeedTextOverlayBadgeClass(ov.styleVariant)}`}
      >
        {ov.content}
      </div>
    </div>
  ));
};

const hasCustomStoryFraming = (item: FeedMediaItem): boolean =>
  Boolean(
    (item.cropAspect && item.cropAspect !== 'free') ||
      (typeof item.mediaZoom === 'number' && Math.abs(item.mediaZoom - 1) > 0.01) ||
      (typeof item.panNormX === 'number' && Math.abs(item.panNormX) > 0.01) ||
      (typeof item.panNormY === 'number' && Math.abs(item.panNormY) > 0.01)
  );

const MOTION_CLASSES = [
  'photo-beat-zoom-in',
  'photo-beat-pan-left',
  'photo-beat-zoom-out',
  'photo-beat-pan-right',
] as const;

interface FeedMediaGalleryProps {
  media: FeedMediaItem[];
  authorName: string;
  isAiGenerated?: boolean;
  postId?: string;
  musicTrack?: StoryMusicTrack;
  audioMix?: AudioMixSettings;
  photoMotion?: PhotoMotionConfig;
  audioScriptText?: string;
  captionText?: string;
  onOpenVideoViewer?: (mediaIndex: number) => void;
}

export const FeedMediaGallery: React.FC<FeedMediaGalleryProps> = ({
  media,
  authorName,
  isAiGenerated = false,
  postId,
  musicTrack,
  audioMix,
  photoMotion,
  audioScriptText,
  captionText,
  onOpenVideoViewer,
}) => {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [carouselDragX, setCarouselDragX] = useState<number>(0);
  const [isCarouselDragging, setIsCarouselDragging] = useState<boolean>(false);
  const [isCardVisible, setIsCardVisible] = useState<boolean>(true);
  const [motionStepIndex, setMotionStepIndex] = useState<number>(0);
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});

  const feedCardRef = useRef<HTMLDivElement | null>(null);
  const lightboxBackdropRef = useRef<HTMLDivElement | null>(null);
  const lightboxStageRef = useRef<HTMLDivElement | null>(null);
  const lightboxTouchRef = useRef<{
    x: number;
    y: number;
    lastX: number;
    lastY: number;
    ts: number;
    lockedAxis: 'x' | 'y' | null;
    pointerId?: number;
  } | null>(null);

  const postKey = postId || `${authorName}-${media[0]?.id ?? 'media'}`;
  const normalizedAudioMix = normalizeAudioMix(audioMix ?? DEFAULT_AUDIO_MIX);
  const hasVideoItem = media.some((item) => item.kind === 'video');
  const showEmbeddedFeedMusic = Boolean(musicTrack && !(onOpenVideoViewer && hasVideoItem));
  const isLightboxOpen = lightboxIndex !== null;

  // Auto Photo-Beat Motion: active silently in background when photoMotion.enabled is true on photo-only posts
  const canUsePhotoMotion = Boolean(photoMotion?.enabled && !hasVideoItem && media.length > 0);
  const showPhotoMotionStage = canUsePhotoMotion;

  const musicDurationEstimateSec = useMemo(() => {
    const manualDur =
      normalizedAudioMix.musicDurationMode === 'manual' && normalizedAudioMix.musicClipDurationSec
        ? normalizedAudioMix.musicClipDurationSec
        : null;
    if (manualDur) return manualDur;
    return musicTrack?.durationSec ?? parseDurationLabelSec(musicTrack?.durationLabel) ?? null;
  }, [
    normalizedAudioMix.musicDurationMode,
    normalizedAudioMix.musicClipDurationSec,
    musicTrack?.durationSec,
    musicTrack?.durationLabel,
  ]);

  const motionIntervalSec = useMemo(
    () =>
      photoMotion
        ? resolvePhotoMotionIntervalSec(
            media.length,
            photoMotion.style,
            musicDurationEstimateSec,
            photoMotion.secondsPerSlide
          )
        : 3.6,
    [media.length, photoMotion, musicDurationEstimateSec]
  );

  // Ordered slide sequence (supports normal order or deterministic-shuffled / reshuffled order)
  const slideOrder = useMemo(() => {
    const base = media.map((_, idx) => idx);
    const shouldShuffle = Boolean(
      photoMotion && (photoMotion.shuffleOrder || photoMotion.style === 'shuffle-dynamic')
    );
    if (!shouldShuffle || base.length <= 1) return base;
    // Deterministic Fisher-Yates shuffle keyed on postKey
    let hash = 17;
    for (let i = 0; i < postKey.length; i += 1) {
      hash = (hash * 31 + postKey.charCodeAt(i)) >>> 0;
    }
    const copy = [...base];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      hash = (hash * 1664525 + 1013904223) >>> 0;
      const j = hash % (i + 1);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }, [media, photoMotion, postKey]);

  // Keep motion step index bounded when media changes
  useEffect(() => {
    setMotionStepIndex(0);
  }, [media.length]);

  // Pause Auto Photo-Beat Motion smoothly when scrolled out of view to save mobile battery
  useEffect(() => {
    if (!showPhotoMotionStage || typeof IntersectionObserver === 'undefined') return;
    const el = feedCardRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsCardVisible(entry.isIntersecting);
        }
      },
      { threshold: 0.2 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [showPhotoMotionStage]);

  // Auto-advance slides cleanly on the beat cadence in the background while visible
  const isMotionActivelyRunning = showPhotoMotionStage && isCardVisible && !isLightboxOpen;

  useEffect(() => {
    if (!isMotionActivelyRunning || slideOrder.length <= 1) return;
    const timer = window.setInterval(() => {
      setMotionStepIndex((prev) => (prev + 1) % slideOrder.length);
    }, Math.round(motionIntervalSec * 1000));
    return () => window.clearInterval(timer);
  }, [isMotionActivelyRunning, slideOrder.length, motionIntervalSec]);

  const musicTrackRef = useRef<StoryMusicTrack | undefined>(musicTrack);
  musicTrackRef.current = musicTrack;
  const normalizedAudioMixRef = useRef<AudioMixSettings>(normalizedAudioMix);
  normalizedAudioMixRef.current = normalizedAudioMix;

  const closeLightbox = () => {
    if (lightboxIndex !== null && slideOrder.length > 0) {
      const matchedStep = slideOrder.indexOf(lightboxIndex);
      if (matchedStep >= 0) {
        setMotionStepIndex(matchedStep);
      }
    }
    setCarouselDragX(0);
    setIsCarouselDragging(false);
    setLightboxIndex(null);
  };

  const resetLightboxSwipeVisuals = (animate = false) => {
    const stageEl = lightboxStageRef.current;
    const backdropEl = lightboxBackdropRef.current;
    if (stageEl) {
      stageEl.style.transition = animate ? 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)' : '';
      stageEl.style.transform = 'translate3d(0px, 0px, 0px) scale(1)';
    }
    if (backdropEl) {
      backdropEl.style.transition = animate ? 'opacity 200ms ease-out' : '';
      backdropEl.style.opacity = '1';
    }
  };

  const beginCarouselDrag = (clientX: number, clientY: number, pointerId?: number) => {
    lightboxTouchRef.current = {
      x: clientX,
      y: clientY,
      lastX: clientX,
      lastY: clientY,
      ts: Date.now(),
      lockedAxis: null,
      pointerId,
    };
  };

  const updateCarouselDrag = (clientX: number, clientY: number) => {
    const start = lightboxTouchRef.current;
    if (!start) return;

    start.lastX = clientX;
    start.lastY = clientY;
    const dx = clientX - start.x;
    const dy = clientY - start.y;

    if (!start.lockedAxis && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      start.lockedAxis = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x';
    }

    const stageEl = lightboxStageRef.current;
    const backdropEl = lightboxBackdropRef.current;

    if (start.lockedAxis === 'y') {
      const scale = Math.max(0.84, 1 - Math.abs(dy) / 1400);
      if (stageEl) {
        stageEl.style.transition = 'none';
        stageEl.style.transform = `translate3d(0px, ${dy}px, 0px) scale(${scale})`;
      }
      if (backdropEl) {
        backdropEl.style.transition = 'none';
        backdropEl.style.opacity = String(Math.max(0.24, 1 - Math.abs(dy) / 340));
      }
    } else if (start.lockedAxis === 'x' && media.length > 1 && lightboxIndex !== null) {
      // Smooth live horizontal drag preview with gentle edge rubber-banding
      const atStartEdge = lightboxIndex === 0 && dx > 0;
      const atEndEdge = lightboxIndex === media.length - 1 && dx < 0;
      const effectiveDx = atStartEdge || atEndEdge ? dx * 0.32 : dx;
      setIsCarouselDragging(true);
      setCarouselDragX(effectiveDx);
    }
  };

  const finishCarouselDrag = () => {
    const start = lightboxTouchRef.current;
    lightboxTouchRef.current = null;
    if (!start) return;

    const dx = start.lastX - start.x;
    const dy = start.lastY - start.y;
    const elapsedMs = Math.max(1, Date.now() - start.ts);

    if (start.lockedAxis === 'y') {
      const velocityY = Math.abs(dy) / elapsedMs;
      if (Math.abs(dy) > 85 || (Math.abs(dy) > 36 && velocityY > 0.4)) {
        resetLightboxSwipeVisuals(false);
        closeLightbox();
        return;
      }
      resetLightboxSwipeVisuals(true);
      return;
    }

    if (start.lockedAxis === 'x' && media.length > 1) {
      const velocityX = Math.abs(dx) / elapsedMs;
      const shouldStep = Math.abs(dx) > 50 || (Math.abs(dx) > 26 && velocityX > 0.32);
      setIsCarouselDragging(false);
      setCarouselDragX(0);
      if (shouldStep) {
        setLightboxIndex((prev) => {
          if (prev === null) return null;
          if (dx < 0) return Math.min(media.length - 1, prev + 1);
          return Math.max(0, prev - 1);
        });
      }
      return;
    }

    setIsCarouselDragging(false);
    setCarouselDragX(0);
  };

  const handleLightboxTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) {
      lightboxTouchRef.current = null;
      setIsCarouselDragging(false);
      setCarouselDragX(0);
      resetLightboxSwipeVisuals(true);
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, video, [data-lightbox-control="true"]')) {
      lightboxTouchRef.current = null;
      return;
    }
    const t = e.touches[0];
    if (!t) return;
    beginCarouselDrag(t.clientX, t.clientY);
  };

  const handleLightboxTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    if (!t) return;
    updateCarouselDrag(t.clientX, t.clientY);
  };

  const handleLightboxTouchEnd = () => {
    finishCarouselDrag();
  };

  const handleLightboxPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || media.length <= 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, video, [data-lightbox-control="true"]')) return;
    beginCarouselDrag(e.clientX, e.clientY, e.pointerId);
  };

  const handleLightboxPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const start = lightboxTouchRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    updateCarouselDrag(e.clientX, e.clientY);
  };

  const handleLightboxPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const start = lightboxTouchRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    finishCarouselDrag();
  };

  // Coordinate Lightbox open/close with Feed single-active autoplay & embedded photo music
  useEffect(() => {
    if (!isLightboxOpen) {
      return;
    }
    lightboxTouchRef.current = null;
    resetLightboxSwipeVisuals(false);

    const suspendToken = `photo-lightbox-${postKey}`;
    openLightboxPostKeys.add(postKey);
    setFeedInlineAutoplaySuspended(true, suspendToken);

    const prevOverflow = typeof document !== 'undefined' ? document.body.style.overflow : '';
    if (typeof document !== 'undefined') {
      document.body.style.overflow = 'hidden';
    }

    const track = musicTrackRef.current;
    if (track && !hasVideoItem && !userPausedMusicPosts.has(postKey)) {
      startOrResumeFeedPostMusic(postKey, track, normalizedAudioMixRef.current);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % media.length));
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + media.length) % media.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      openLightboxPostKeys.delete(postKey);
      if (typeof document !== 'undefined') {
        document.body.style.overflow = prevOverflow;
      }
      setFeedInlineAutoplaySuspended(false, suspendToken);

      // If this photo post is not the active centered Feed item after closing Lightbox, stop cleanly
      const closingTrackId = musicTrackRef.current?.id;
      window.setTimeout(() => {
        if (
          !openLightboxPostKeys.has(postKey) &&
          getActiveFeedInlineId() !== `feed-music-${postKey}`
        ) {
          stopFeedPostAudioIfActive(postKey, closingTrackId);
        }
      }, 150);
    };
  }, [isLightboxOpen, media.length, postKey, hasVideoItem]);

  if (media.length === 0) {
    return musicTrack ? (
      <FeedPostMusicBar postKey={postKey} musicTrack={musicTrack} audioMix={normalizedAudioMix} />
    ) : null;
  }

  const renderAiBadge = (extraClass = 'top-3 left-3') =>
    isAiGenerated ? (
      <div
        className={`absolute ${extraClass} z-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1B4332]/92 text-[#F5DC8E] border border-[#D4AF37]/85 text-[11px] sm:text-xs font-bold backdrop-blur-xs shadow-sm pointer-events-none`}
      >
        <Sparkles className="w-3.5 h-3.5 shrink-0" />
        <span>เนื้อหาที่สร้างโดย AI</span>
      </div>
    ) : null;

  const resolveImageSrc = (item: FeedMediaItem): string => item.url || item.posterUrl || '';

  const renderGridTile = (
    item: FeedMediaItem,
    index: number,
    aspectClass: string,
    overflowCount = 0
  ) => {
    const isVideo = item.kind === 'video';
    const imageSrc = resolveImageSrc(item);
    const isImageBroken = !isVideo && (!imageSrc || Boolean(failedImageIds[item.id]));
    const filterCls = getStoryEffectFilterClass(item.effectId);
    const tintCls = getStoryEffectOverlayTintClass(item.effectId);
    const isCustomFramed = hasCustomStoryFraming(item);
    const transformCls = isCustomFramed
      ? getStoryVideoTransformClass(item.mediaZoom ?? 1, item.panNormX ?? 0, item.panNormY ?? 0)
      : '';

    return (
      <div
        key={item.id}
        className={`relative w-full overflow-hidden ${
          isVideo || isCustomFramed ? 'bg-[#0F241B]' : 'bg-[#FAF0F2]'
        } ${aspectClass} group`}
      >
        {isVideo ? (
          <>
            <FeedAudioBoundVideo
              mediaId={item.id}
              src={item.url}
              poster={item.posterUrl}
              isCloudLoading={Boolean(item.cloudVideoId && !item.url)}
              audioMix={normalizedAudioMix}
              hasMusicTrack={Boolean(musicTrack)}
              musicTrack={musicTrack}
              controls={overflowCount === 0 && !onOpenVideoViewer}
              preload="metadata"
              inlineFeedId={overflowCount === 0 && onOpenVideoViewer ? `${postKey}-grid-${item.id}` : undefined}
              compactControls
              audioScriptText={audioScriptText}
              ariaLabel={item.fileName ? `วิดีโอ ${item.fileName}` : `วิดีโอที่ ${index + 1}`}
              className={`w-full h-full object-contain object-center bg-[#0F241B] block ${filterCls} ${transformCls}`}
              onOpenFullScreen={
                overflowCount === 0 && onOpenVideoViewer
                  ? () => onOpenVideoViewer(index)
                  : undefined
              }
            />
            {tintCls && <div className={`absolute inset-0 pointer-events-none ${tintCls}`} />}
            {renderOverlaysLayer(item.overlays, true)}
            <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px] font-bold pointer-events-none">
              <Clapperboard className="w-3 h-3 text-[#F0D27D]" />
              <span>วิดีโอ</span>
            </span>
            {overflowCount === 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onOpenVideoViewer) {
                    onOpenVideoViewer(index);
                  } else {
                    setLightboxIndex(index);
                  }
                }}
                aria-label={`ขยายดูวิดีโอที่ ${index + 1}`}
                title="ขยายดูเต็มจอ"
                className="absolute top-2 right-2 z-10 min-w-[36px] min-h-[36px] rounded-full bg-[#1B4332]/85 hover:bg-[#1B4332] text-[#F5DC8E] border border-[#D4AF37]/75 flex items-center justify-center shadow-sm cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={() => setLightboxIndex(index)}
            aria-label={`ดูรูปภาพที่ ${index + 1} จาก ${media.length} รูป`}
            className="absolute inset-0 w-full h-full block p-0 m-0 border-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] overflow-hidden"
          >
            {isImageBroken ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-[#F6E8EC] text-[#5C7468] p-3 text-center">
                <Sparkles className="w-5 h-5 text-[#B58922]" />
                <span className="text-[11px] font-semibold">กำลังโหลดรูปภาพ...</span>
              </div>
            ) : (
              <img
                src={imageSrc}
                decoding="async"
                onError={() =>
                  setFailedImageIds((prev) => (prev[item.id] ? prev : { ...prev, [item.id]: true }))
                }
                alt={
                  item.fileName
                    ? `รูปภาพจาก ${authorName} (${item.fileName})`
                    : `รูปภาพที่ ${index + 1} ของ ${authorName}`
                }
                className={`w-full h-full block transition-transform duration-300 ${
                  isCustomFramed
                    ? `object-contain object-center ${transformCls}`
                    : 'object-cover object-top group-hover:scale-[1.03]'
                } ${filterCls}`}
              />
            )}
            {tintCls && <div className={`absolute inset-0 pointer-events-none ${tintCls}`} />}
            {renderOverlaysLayer(item.overlays, true)}
          </button>
        )}

        {/* +N remaining overlay on the 5th tile for 6-10 item posts */}
        {overflowCount > 0 && (
          <button
            type="button"
            onClick={() => setLightboxIndex(index)}
            aria-label={`ดูสื่อเพิ่มเติมอีก ${overflowCount} รายการ`}
            className="absolute inset-0 z-20 bg-[#1B4332]/68 hover:bg-[#1B4332]/78 backdrop-blur-[1px] flex flex-col items-center justify-center text-white transition-colors cursor-pointer"
          >
            <span className="text-2xl sm:text-3xl font-extrabold text-[#F5DC8E] leading-none">
              +{overflowCount}
            </span>
            <span className="mt-1 text-[11px] sm:text-xs font-semibold text-white/95">
              ดูทั้งหมด ({media.length})
            </span>
          </button>
        )}
      </div>
    );
  };

  // Lightbox active item
  const activeLightboxItem = lightboxIndex !== null ? media[lightboxIndex] : null;
  const singleItem = media[0];
  const singleHasExplicitAspect = Boolean(
    singleItem?.cropAspect && singleItem.cropAspect !== 'free'
  );
  const singleHasCustomTransform = singleItem ? hasCustomStoryFraming(singleItem) : false;
  const singleFilterCls = singleItem ? getStoryEffectFilterClass(singleItem.effectId) : '';
  const singleTintCls = singleItem ? getStoryEffectOverlayTintClass(singleItem.effectId) : '';
  const singleTransformCls =
    singleItem && singleHasCustomTransform
      ? getStoryVideoTransformClass(
          singleItem.mediaZoom ?? 1,
          singleItem.panNormX ?? 0,
          singleItem.panNormY ?? 0
        )
      : '';

  return (
    <>
      {/* UNIFIED MEDIA + AUTO PHOTO-BEAT MOTION + TRANSLUCENT MUSIC CARD FRAME */}
      <div
        ref={feedCardRef}
        className={`relative mt-3.5 rounded-2xl overflow-hidden border border-[#EED8DC] ${
          showPhotoMotionStage
            ? 'bg-[#0F241B]'
            : media.length === 1 && singleItem
              ? singleItem.kind === 'video' || singleHasExplicitAspect || singleHasCustomTransform
                ? 'bg-[#0F241B]'
                : 'bg-[#FAF0F2]'
              : 'bg-[#F5E4E8]'
        }`}
      >
        {/* AUTO PHOTO-BEAT MOTION SHOWCASE (Ken Burns + Beat-Synced Transitions for 1-10 Photos) */}
        {showPhotoMotionStage && photoMotion ? (
          (() => {
            const safeOrderIdx = motionStepIndex % Math.max(1, slideOrder.length);
            const activeMediaIdx = slideOrder[safeOrderIdx] ?? 0;
            const activePhoto = media[activeMediaIdx] ?? media[0];
            if (!activePhoto) return null;

            const activeFilterCls = getStoryEffectFilterClass(activePhoto.effectId);
            const activeTintCls = getStoryEffectOverlayTintClass(activePhoto.effectId);
            const motionEffectCls = MOTION_CLASSES[safeOrderIdx % MOTION_CLASSES.length];

            return (
              <div className="relative w-full overflow-hidden bg-[#0F241B]">
                {/* Whisper-thin Top Slide Progress Hairlines (Zero text or technical parameters) */}
                {slideOrder.length > 1 && (
                  <div className="absolute top-1.5 inset-x-2 z-20 flex items-center gap-1 pointer-events-none">
                    {slideOrder.map((origIdx, stepIdx) => {
                      const isDone = stepIdx < safeOrderIdx;
                      const isCurrent = stepIdx === safeOrderIdx;
                      return (
                        <span
                          key={`${activePhoto.id}-dot-${origIdx}-${stepIdx}`}
                          className="flex-1 h-[2px] rounded-full bg-white/25 overflow-hidden"
                        >
                          <span
                            className={`block h-full rounded-full transition-all duration-300 ${
                              isDone
                                ? 'w-full bg-white/80'
                                : isCurrent
                                  ? 'w-full bg-white'
                                  : 'w-0 bg-transparent'
                            }`}
                          />
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Animated Full-Frame Photo Stage (Non-button aspect wrapper prevents iOS/Android WebView 0px collapse) */}
                <div className="relative w-full aspect-[4/5] sm:aspect-[16/11] min-h-[300px] max-h-[600px] overflow-hidden bg-[#0F241B]">
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(activeMediaIdx)}
                    aria-label={`ดูภาพที่ ${activeMediaIdx + 1} จาก ${media.length} รูปแบบเต็มจอ`}
                    className="absolute inset-0 w-full h-full p-0 m-0 border-0 flex items-center justify-center overflow-hidden bg-transparent cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
                  >
                    {/* Soft ambient blurred backdrop so portrait/landscape photos fill beautifully with zero harsh letterboxing */}
                    <img
                      src={resolveImageSrc(activePhoto)}
                      alt=""
                      aria-hidden="true"
                      decoding="async"
                      className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-35 pointer-events-none"
                    />
                    <div
                      key={`${activePhoto.id}-${safeOrderIdx}`}
                      className="photo-beat-enter relative z-10 w-full h-full flex items-center justify-center overflow-hidden"
                    >
                      <img
                        src={resolveImageSrc(activePhoto)}
                        decoding="async"
                        alt={
                          activePhoto.fileName
                            ? `รูปภาพจาก ${authorName} (${activePhoto.fileName})`
                            : `รูปภาพที่ ${activeMediaIdx + 1} ของ ${authorName}`
                        }
                        style={
                          {
                            '--photo-beat-dur': `${Math.max(2.2, motionIntervalSec + 0.4)}s`,
                          } as React.CSSProperties
                        }
                        className={`w-full h-full object-contain object-center block will-change-transform ${motionEffectCls} ${
                          !isMotionActivelyRunning ? 'photo-beat-paused' : ''
                        } ${activeFilterCls}`}
                      />
                    </div>
                    {activeTintCls && (
                      <div className={`absolute inset-0 z-10 pointer-events-none ${activeTintCls}`} />
                    )}
                    {renderOverlaysLayer(activePhoto.overlays)}
                  </button>
                </div>

                {/* Subtle Side Slide Steppers (visible gently on hover/focus without obstructing image) */}
                {slideOrder.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMotionStepIndex(
                          (prev) => (prev - 1 + slideOrder.length) % slideOrder.length
                        );
                      }}
                      aria-label="ภาพก่อนหน้า"
                      className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-black/24 hover:bg-black/48 backdrop-blur-xs text-white/90 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMotionStepIndex((prev) => (prev + 1) % slideOrder.length);
                      }}
                      aria-label="ภาพถัดไป"
                      className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-black/24 hover:bg-black/48 backdrop-blur-xs text-white/90 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}

                {renderAiBadge('top-3 left-3')}
              </div>
            );
          })()
        ) : (
          <>

            {/* 1 ITEM LAYOUT: Full-frame head-safe object-contain photo OR playable <video controls> with Story framing & text overlays */}
            {media.length === 1 && singleItem && (
              <div className="relative">
                {singleItem.kind === 'video' ? (
                  <div className="relative bg-[#0F241B] flex items-center justify-center">
                    <div
                      className={`relative overflow-hidden flex items-center justify-center ${getSinglePostAspectFrameClass(
                        singleItem.cropAspect
                      )}`}
                    >
                      <FeedAudioBoundVideo
                        mediaId={singleItem.id}
                        src={singleItem.url}
                        poster={singleItem.posterUrl}
                        isCloudLoading={Boolean(singleItem.cloudVideoId && !singleItem.url)}
                        audioMix={normalizedAudioMix}
                        hasMusicTrack={Boolean(musicTrack)}
                        musicTrack={musicTrack}
                        controls={!onOpenVideoViewer}
                        preload="metadata"
                        inlineFeedId={
                          onOpenVideoViewer ? `${postKey}-single-${singleItem.id}` : undefined
                        }
                        audioScriptText={audioScriptText}
                        ariaLabel={
                          singleItem.fileName
                            ? `วิดีโอ ${singleItem.fileName}`
                            : `วิดีโอของ ${authorName}`
                        }
                        className={`w-full max-h-[540px] object-contain object-center bg-[#0F241B] block ${singleFilterCls} ${singleTransformCls}`}
                        onOpenFullScreen={onOpenVideoViewer ? () => onOpenVideoViewer(0) : undefined}
                      />
                      {singleTintCls && (
                        <div className={`absolute inset-0 pointer-events-none ${singleTintCls}`} />
                      )}
                      {renderOverlaysLayer(singleItem.overlays)}
                    </div>

                    <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-1.5 pointer-events-none">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 text-white text-[11px] font-bold backdrop-blur-xs">
                        <Clapperboard className="w-3.5 h-3.5 text-[#F0D27D]" />
                        <span>PopClips วิดีโอ</span>
                      </span>
                      {isAiGenerated && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1B4332]/92 text-[#F5DC8E] border border-[#D4AF37]/85 text-[11px] font-bold backdrop-blur-xs shadow-sm">
                          <Sparkles className="w-3.5 h-3.5 shrink-0" />
                          <span>เนื้อหาที่สร้างโดย AI</span>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onOpenVideoViewer) {
                          onOpenVideoViewer(0);
                        } else {
                          setLightboxIndex(0);
                        }
                      }}
                      aria-label="ขยายดูวิดีโอเต็มจอ"
                      className="absolute top-3 right-3 z-10 min-w-[38px] min-h-[38px] rounded-full bg-[#1B4332]/85 hover:bg-[#1B4332] text-[#F5DC8E] border border-[#D4AF37]/75 flex items-center justify-center shadow-sm cursor-pointer"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(0)}
                    aria-label={`ขยายดูรูปภาพของ ${authorName}`}
                    className={`relative block w-full p-0 m-0 border-0 group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
                      singleHasExplicitAspect || singleHasCustomTransform
                        ? 'bg-[#0F241B]'
                        : 'bg-[#FAF0F2]'
                    }`}
                  >
                    <div
                      className={`relative overflow-hidden ${getSinglePostAspectFrameClass(
                        singleItem.cropAspect
                      )}`}
                    >
                      {!resolveImageSrc(singleItem) || failedImageIds[singleItem.id] ? (
                        <div className="w-full min-h-[240px] flex flex-col items-center justify-center gap-2 bg-[#F6E8EC] text-[#5C7468] p-6 text-center">
                          <Sparkles className="w-6 h-6 text-[#B58922]" />
                          <span className="text-xs font-semibold">กำลังโหลดรูปภาพ...</span>
                        </div>
                      ) : (
                        <img
                          src={resolveImageSrc(singleItem)}
                          decoding="async"
                          onError={() =>
                            setFailedImageIds((prev) =>
                              prev[singleItem.id] ? prev : { ...prev, [singleItem.id]: true }
                            )
                          }
                          alt={
                            singleItem.fileName
                              ? `รูปภาพจาก ${authorName} (${singleItem.fileName})`
                              : `รูปภาพโพสต์ของ ${authorName}`
                          }
                          className={`${
                            singleHasExplicitAspect
                              ? 'absolute inset-0 w-full h-full'
                              : 'w-full h-auto max-h-[640px] sm:max-h-[680px]'
                          } object-contain object-center block ${singleFilterCls} ${singleTransformCls}`}
                        />
                      )}
                      {singleTintCls && (
                        <div className={`absolute inset-0 pointer-events-none ${singleTintCls}`} />
                      )}
                      {renderOverlaysLayer(singleItem.overlays)}
                    </div>
                    {renderAiBadge()}
                    <span className="absolute top-3 right-3 z-10 px-2.5 py-1 rounded-full bg-black/52 backdrop-blur-xs text-[#F5DC8E] border border-white/25 text-[11px] font-bold inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shadow-sm">
                      <Maximize2 className="w-3 h-3" />
                      <span>ขยายรูป</span>
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* 2 ITEMS LAYOUT: Balanced 2-column side-by-side grid (mobile-safe explicit min-h + aspect) */}
            {media.length === 2 && (
              <div className="relative w-full">
                {renderAiBadge()}
                <div className="grid grid-cols-2 gap-1 w-full">
                  {media.map((item, idx) =>
                    renderGridTile(item, idx, 'aspect-square sm:aspect-[4/3] min-h-[150px]')
                  )}
                </div>
              </div>
            )}

            {/* 3 ITEMS LAYOUT: 1 wide hero on top + 2 tiles below */}
            {media.length === 3 && (
              <div className="relative w-full">
                {renderAiBadge()}
                <div className="grid grid-cols-2 gap-1 w-full">
                  <div className="col-span-2 w-full">
                    {renderGridTile(media[0], 0, 'aspect-[16/10] min-h-[180px]')}
                  </div>
                  {renderGridTile(media[1], 1, 'aspect-[4/3] min-h-[130px]')}
                  {renderGridTile(media[2], 2, 'aspect-[4/3] min-h-[130px]')}
                </div>
              </div>
            )}

            {/* 4 ITEMS LAYOUT: Crisp 2x2 Grid */}
            {media.length === 4 && (
              <div className="relative w-full">
                {renderAiBadge()}
                <div className="grid grid-cols-2 gap-1 w-full">
                  {media.map((item, idx) =>
                    renderGridTile(item, idx, 'aspect-[4/3] min-h-[130px]')
                  )}
                </div>
              </div>
            )}

            {/* 5 TO 10 ITEMS LAYOUT: Facebook-style 2-top + 3-bottom bento with +N overflow viewer */}
            {media.length >= 5 && (
              <div className="relative w-full">
                {renderAiBadge()}
                <div className="space-y-1 w-full">
                  <div className="grid grid-cols-2 gap-1 w-full">
                    {renderGridTile(media[0], 0, 'aspect-[4/3] min-h-[135px]')}
                    {renderGridTile(media[1], 1, 'aspect-[4/3] min-h-[135px]')}
                  </div>
                  <div className="grid grid-cols-3 gap-1 w-full">
                    {renderGridTile(media[2], 2, 'aspect-square min-h-[104px]')}
                    {renderGridTile(media[3], 3, 'aspect-square min-h-[104px]')}
                    {renderGridTile(
                      media[4],
                      4,
                      'aspect-square min-h-[104px]',
                      Math.max(0, media.length - 5)
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* MINIMALIST MARQUEE MUSIC BAR + FEED MUTE/UNMUTE BUTTON (Single Photo & Auto-Rerun Slideshow) */}
        {showEmbeddedFeedMusic && musicTrack && (
          <div className="pointer-events-none absolute inset-x-2.5 bottom-2 z-20">
            <FeedPostMusicBar
              postKey={postKey}
              musicTrack={musicTrack}
              audioMix={normalizedAudioMix}
              variant="marquee"
              focusContainerRef={feedCardRef}
            />
          </div>
        )}

        {/* VIDEO POSTS WITH INTERNAL LIBRARY MUSIC ONLY: Non-overlapping bottom-left Listen bar -> Floating YouTube Player */}
        {!showEmbeddedFeedMusic &&
          hasVideoItem &&
          musicTrack &&
          isInternalLibraryMusicTrack(musicTrack) && (
            <FeedVideoLibraryMusicTrigger
              postKey={postKey}
              musicTrack={musicTrack}
            />
          )}
      </div>

      {/* FULL-SCREEN SWIPEABLE CAROUSEL PHOTO VIEWER (Smooth horizontal slide carousel, synced audio & zero overlap) */}
      {activeLightboxItem && lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-50 overflow-hidden touch-none select-none"
          role="dialog"
          aria-modal="true"
          aria-label={`แสดงสื่อที่ ${lightboxIndex + 1} จาก ${media.length} รายการ`}
          onTouchStart={handleLightboxTouchStart}
          onTouchMove={handleLightboxTouchMove}
          onTouchEnd={handleLightboxTouchEnd}
          onTouchCancel={handleLightboxTouchEnd}
          onPointerDown={handleLightboxPointerDown}
          onPointerMove={handleLightboxPointerMove}
          onPointerUp={handleLightboxPointerUp}
          onPointerCancel={handleLightboxPointerUp}
        >
          {/* Fading Backdrop Layer */}
          <div
            ref={lightboxBackdropRef}
            onClick={closeLightbox}
            className="absolute inset-0 bg-black/95 backdrop-blur-xs"
          />

          {/* Smooth Horizontal Swipeable Carousel Stage (padded clear of top & bottom docks so nothing overlaps) */}
          <div
            ref={lightboxStageRef}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                closeLightbox();
              }
            }}
            className={`relative z-10 w-full h-[100dvh] overflow-hidden will-change-transform ${
              media.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''
            }`}
          >
            <div
              className={`flex h-full w-full will-change-transform ${
                isCarouselDragging
                  ? ''
                  : 'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
              }`}
              style={{
                transform: `translate3d(calc(-${lightboxIndex * 100}% + ${carouselDragX}px), 0, 0)`,
              }}
            >
              {media.map((slideItem, slideIdx) => {
                const isSlideActive = slideIdx === lightboxIndex;
                const lbFilterCls = getStoryEffectFilterClass(slideItem.effectId);
                const lbTintCls = getStoryEffectOverlayTintClass(slideItem.effectId);
                const lbCustom = hasCustomStoryFraming(slideItem);
                const lbTransformCls = lbCustom
                  ? getStoryVideoTransformClass(
                      slideItem.mediaZoom ?? 1,
                      slideItem.panNormX ?? 0,
                      slideItem.panNormY ?? 0
                    )
                  : '';
                const lbHasExplicitAspect = Boolean(
                  slideItem.cropAspect && slideItem.cropAspect !== 'free'
                );

                return (
                  <div
                    key={slideItem.id}
                    onClick={(e) => {
                      if (e.target === e.currentTarget) {
                        closeLightbox();
                      }
                    }}
                    className="w-full h-full shrink-0 flex items-center justify-center"
                  >
                    <div
                      onClick={(e) => {
                        if (e.target === e.currentTarget) {
                          closeLightbox();
                        }
                      }}
                      className={`relative overflow-hidden flex items-center justify-center ${
                        lbHasExplicitAspect
                          ? getLightboxAspectFrameClass(slideItem.cropAspect)
                          : 'w-full h-full max-w-[100vw] max-h-[100dvh]'
                      }`}
                    >
                      {slideItem.kind === 'video' ? (
                        isSlideActive ? (
                          <FeedAudioBoundVideo
                            key={slideItem.id}
                            mediaId={slideItem.id}
                            src={slideItem.url}
                            poster={slideItem.posterUrl}
                            isCloudLoading={Boolean(slideItem.cloudVideoId && !slideItem.url)}
                            audioMix={normalizedAudioMix}
                            hasMusicTrack={Boolean(musicTrack)}
                            musicTrack={musicTrack}
                            controls
                            autoPlay
                            pauseWhenOffscreen={false}
                            className="w-full h-full max-w-full max-h-full object-contain object-center bg-black"
                          />
                        ) : slideItem.posterUrl ? (
                          <img
                            src={slideItem.posterUrl}
                            draggable={false}
                            alt={`ตัวอย่างวิดีโอที่ ${slideIdx + 1}`}
                            className="w-full h-full max-w-full max-h-full object-contain object-center"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-[#0F241B] text-[#F5DC8E]">
                            <Clapperboard className="w-10 h-10 opacity-80" />
                          </div>
                        )
                      ) : (
                        <img
                          src={resolveImageSrc(slideItem)}
                          draggable={false}
                          decoding="async"
                          alt={
                            slideItem.fileName
                              ? `รูปภาพ ${slideItem.fileName}`
                              : `รูปภาพที่ ${slideIdx + 1}`
                          }
                          className={`w-full h-full max-w-full max-h-full object-contain object-center ${lbFilterCls} ${lbTransformCls}`}
                        />
                      )}
                      {lbTintCls && (
                        <div className={`absolute inset-0 pointer-events-none ${lbTintCls}`} />
                      )}
                      {renderOverlaysLayer(slideItem.overlays)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Translucent Top Overlay Controls (Slide Counter + Close) */}
          <div className="pointer-events-none absolute top-0 inset-x-0 z-30 bg-gradient-to-b from-black/62 via-black/20 to-transparent px-3 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-5 flex items-center justify-between gap-3 text-white">
            <div className="flex items-center gap-2 min-w-0">
              {media.length > 1 && (
                <span className="px-3 py-1 rounded-full bg-black/48 backdrop-blur-md border border-white/22 text-xs font-bold text-[#F5DC8E] tabular-nums shrink-0">
                  {lightboxIndex + 1} / {media.length}
                </span>
              )}
              {isAiGenerated && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1B4332]/82 backdrop-blur-md border border-[#D4AF37]/80 text-[11px] font-bold text-[#F5DC8E] shrink-0">
                  <Sparkles className="w-3 h-3" />
                  <span>เนื้อหาที่สร้างโดย AI</span>
                </span>
              )}
            </div>

            <button
              type="button"
              data-lightbox-control="true"
              onClick={(e) => {
                e.stopPropagation();
                closeLightbox();
              }}
              aria-label="ปิดหน้าต่างดูภาพขยาย"
              className="pointer-events-auto min-w-[42px] min-h-[42px] rounded-full bg-black/50 hover:bg-black/75 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow-lg cursor-pointer transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Side Carousel Arrows for Multi-Photo Posts */}
          {media.length > 1 && (
            <>
              <button
                type="button"
                data-lightbox-control="true"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((prev) =>
                    prev === null ? null : (prev - 1 + media.length) % media.length
                  );
                }}
                aria-label="รายการก่อนหน้า"
                className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/45 hover:bg-black/72 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow-lg cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                data-lightbox-control="true"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((prev) =>
                    prev === null ? null : (prev + 1) % media.length
                  );
                }}
                aria-label="รายการถัดไป"
                className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/45 hover:bg-black/72 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow-lg cursor-pointer transition-colors"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}

          {/* Clean Bottom Dock (Image Translation + Full Synced Music Controls + Swipe Carousel Dots & Thumbnails) */}
          {(() => {
            const overlayTexts = (activeLightboxItem.overlays ?? [])
              .map((ov) => (ov.content ?? '').trim())
              .filter(Boolean);
            const cleanedFileName = activeLightboxItem.fileName
              ? activeLightboxItem.fileName.replace(/\.[a-zA-Z0-9]{2,5}$/, '').replace(/[-_]+/g, ' ').trim()
              : '';
            const primaryTextParts = [
              (captionText ?? audioScriptText ?? '').trim(),
              ...overlayTexts,
            ].filter(Boolean);
            const fallbackPhotoText = musicTrack
              ? `${musicTrack.title}${musicTrack.artist ? ` — ${musicTrack.artist}` : ''}`
              : cleanedFileName ||
                (isAiGenerated
                  ? `ภาพสร้างโดย AI จาก ${authorName}`
                  : `โพสต์รูปภาพจาก ${authorName}`);
            const lightboxTranslatableText =
              primaryTextParts.length > 0 ? primaryTextParts.join(' · ') : fallbackPhotoText;

            return (
              <div className="pointer-events-none absolute bottom-0 inset-x-0 z-30 bg-gradient-to-t from-black/55 via-black/22 to-transparent pt-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] px-3 sm:px-5">
                <div className="max-w-xl mx-auto space-y-2">
                  {media.length > 1 && (
                    <div
                      data-lightbox-control="true"
                      className="pointer-events-auto flex items-center justify-center gap-1.5"
                      aria-label="ตัวบอกตำแหน่งรูปภาพ"
                    >
                      {media.map((item, idx) => {
                        const isSelected = idx === lightboxIndex;
                        return (
                          <button
                            key={`${item.id}-dot`}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setLightboxIndex(idx);
                            }}
                            aria-label={`ไปยังรูปที่ ${idx + 1}`}
                            className={`h-1.5 rounded-full transition-all cursor-pointer ${
                              isSelected
                                ? 'w-5 bg-[#F5DC8E]'
                                : 'w-1.5 bg-white/40 hover:bg-white/70'
                            }`}
                          />
                        );
                      })}
                    </div>
                  )}

                  {lightboxTranslatableText && (
                    <div
                      data-lightbox-control="true"
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                      onTouchStart={(e) => e.stopPropagation()}
                      className="pointer-events-auto rounded-2xl bg-black/50 backdrop-blur-md border border-white/15 px-3 py-2 text-white"
                    >
                      {(captionText || overlayTexts.length > 0) && (
                        <p className="text-xs text-white/90 line-clamp-2 leading-relaxed">
                          {primaryTextParts.join(' · ')}
                        </p>
                      )}
                      <PostTextTranslationBlock
                        sourceText={lightboxTranslatableText}
                        contentKind={musicTrack ? 'music' : 'image'}
                        variant="overlay"
                      />
                    </div>
                  )}

                  {musicTrack && (
                    <FeedPostMusicBar
                      postKey={postKey}
                      musicTrack={musicTrack}
                      audioMix={normalizedAudioMix}
                      variant="overlay"
                      isLightboxInstance
                      disableAutoStopOnScroll
                    />
                  )}

                  {media.length > 1 && (
                    <div
                      data-lightbox-control="true"
                      onClick={(e) => e.stopPropagation()}
                      onTouchStart={(e) => e.stopPropagation()}
                      className="pointer-events-auto flex items-center justify-center gap-2 overflow-x-auto touch-pan-x pb-0.5"
                    >
                      {media.map((item, idx) => {
                        const isSelected = idx === lightboxIndex;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setLightboxIndex(idx)}
                            aria-label={`เลือกรายการที่ ${idx + 1}`}
                            className={`relative w-11 h-11 rounded-xl overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                              isSelected
                                ? 'border-[#D4AF37] scale-105 shadow-md'
                                : 'border-white/30 opacity-65 hover:opacity-100'
                            }`}
                          >
                            {item.kind === 'video' ? (
                              <div className="w-full h-full bg-[#163628] flex flex-col items-center justify-center text-[#F5DC8E]">
                                <Clapperboard className="w-4 h-4" />
                                <span className="text-[9px] font-bold mt-0.5">{idx + 1}</span>
                              </div>
                            ) : (
                              <img
                                src={item.url}
                                alt={`ตัวอย่างที่ ${idx + 1}`}
                                className="w-full h-full object-cover object-top block"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </>
  );
};
