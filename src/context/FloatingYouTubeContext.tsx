import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  resolveMusicYouTubeUrl,
  type StoryMusicTrack,
} from '../components/feed/storiesAndClipsData';
import {
  buildYouTubeEmbedUrl,
  formatYouTubePlayerError,
  getCachedYouTubeVideoId,
  resolveTrackYouTubeVideoId,
  toYouTubeEmbedUrl,
} from '../utils/youtubeResolver';
import {
  claimAudioForFloatingYouTube,
  notifyFloatingYouTubeClosed,
  registerFloatingYouTubeAudioController,
} from '../utils/singleAudioManager';

export type FloatingYouTubeMode = 'mini' | 'pip';

interface FloatingYouTubeContextValue {
  activeTrack: StoryMusicTrack | null;
  videoId: string | null;
  embedUrl: string | null;
  watchUrl: string;
  resolvedTitle: string | null;
  resolvedThumbnailUrl: string | null;
  isResolving: boolean;
  embedUnavailable: boolean;
  embedErrorReason: string | null;
  mode: FloatingYouTubeMode;
  isPlaying: boolean;
  isBuffering: boolean;
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  openTrack: (track: StoryMusicTrack) => void;
  togglePlay: () => void;
  pausePlayer: () => void;
  setMode: (nextMode: FloatingYouTubeMode) => void;
  closePlayer: () => void;
  handleIframeLoad: () => void;
  retryStandardHost: () => void;
  prepareSafeExternalOpen: () => void;
}

const FloatingYouTubeContext = createContext<FloatingYouTubeContextValue | null>(null);

const YOUTUBE_ALLOWED_ORIGINS = new Set([
  'https://www.youtube.com',
  'https://www.youtube-nocookie.com',
]);

const getDefaultPlayerMode = (): FloatingYouTubeMode => {
  if (typeof window === 'undefined') return 'mini';
  // Sticky Mini-Bar is default on mobile/tablet portrait; compact PiP on desktop
  return window.innerWidth < 1024 ? 'mini' : 'pip';
};

export const FloatingYouTubeProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [activeTrack, setActiveTrack] = useState<StoryMusicTrack | null>(null);
  const [videoId, setVideoId] = useState<string | null>(null);
  const [embedUrl, setEmbedUrl] = useState<string | null>(null);
  const [watchUrl, setWatchUrl] = useState<string>('');
  const [resolvedTitle, setResolvedTitle] = useState<string | null>(null);
  const [resolvedThumbnailUrl, setResolvedThumbnailUrl] = useState<string | null>(null);
  const [isResolving, setIsResolving] = useState<boolean>(false);
  const [embedUnavailable, setEmbedUnavailable] = useState<boolean>(false);
  const [embedErrorReason, setEmbedErrorReason] = useState<string | null>(null);
  const [mode, setModeState] = useState<FloatingYouTubeMode>(getDefaultPlayerMode);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const requestSeqRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const isResolvingRef = useRef<boolean>(false);
  const hasActiveTrackRef = useRef<boolean>(false);
  const embedUrlRef = useRef<string | null>(null);
  const videoIdRef = useRef<string | null>(null);
  const retriedStandardHostForRef = useRef<string | null>(null);

  isPlayingRef.current = isPlaying;
  isResolvingRef.current = isResolving;
  hasActiveTrackRef.current = Boolean(activeTrack);
  embedUrlRef.current = embedUrl;
  videoIdRef.current = videoId;

  const getIframeTargetOrigin = useCallback((): string => {
    const currentUrl = embedUrlRef.current;
    if (currentUrl) {
      try {
        const origin = new URL(currentUrl).origin;
        if (YOUTUBE_ALLOWED_ORIGINS.has(origin)) return origin;
      } catch {
        // Fall through to default nocookie origin
      }
    }
    return 'https://www.youtube-nocookie.com';
  }, []);

  const sendYouTubeCommand = useCallback(
    (func: 'playVideo' | 'pauseVideo' | 'stopVideo' | 'mute' | 'unMute') => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      try {
        win.postMessage(
          JSON.stringify({ event: 'command', func, args: [] }),
          getIframeTargetOrigin()
        );
      } catch {
        // Ignore cross-origin postMessage errors before iframe is ready
      }
    },
    [getIframeTargetOrigin]
  );

  const pausePlayer = useCallback(() => {
    sendYouTubeCommand('pauseVideo');
    setIsPlaying(false);
    setIsBuffering(false);
  }, [sendYouTubeCommand]);

  // Register with centralized Single-Audio Manager so playing/unmuting any feed clip or song
  // automatically pauses the Floating YouTube Player
  useEffect(() => {
    return registerFloatingYouTubeAudioController({
      pause: pausePlayer,
      isPlaying: () => isPlayingRef.current || isResolvingRef.current,
    });
  }, [pausePlayer]);

  // Listen for real-time YouTube IFrame API state & error events
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleMessage = (event: MessageEvent) => {
      if (!YOUTUBE_ALLOWED_ORIGINS.has(event.origin)) return;
      if (!hasActiveTrackRef.current) return;

      let payload: Record<string, unknown> | null = null;
      if (typeof event.data === 'string') {
        try {
          const parsed = JSON.parse(event.data) as unknown;
          if (parsed && typeof parsed === 'object') {
            payload = parsed as Record<string, unknown>;
          }
        } catch {
          return;
        }
      } else if (event.data && typeof event.data === 'object') {
        payload = event.data as Record<string, unknown>;
      }

      if (!payload) return;

      const eventName = typeof payload.event === 'string' ? payload.event : '';
      if (eventName === 'onError') {
        const code = typeof payload.info === 'number' ? payload.info : 0;
        const currentVid = videoIdRef.current;
        const currentEmbed = embedUrlRef.current || '';
        const isOnNoCookie = currentEmbed.includes('youtube-nocookie.com');
        // On mobile WebViews (e.g., Pi Browser), error 153 / 5 on nocookie can succeed via www.youtube.com
        if (
          (code === 153 || code === 5) &&
          currentVid &&
          isOnNoCookie &&
          retriedStandardHostForRef.current !== currentVid
        ) {
          retriedStandardHostForRef.current = currentVid;
          setEmbedUrl(buildYouTubeEmbedUrl(currentVid, { useStandardHost: true }));
          setEmbedUnavailable(false);
          setEmbedErrorReason(null);
          setIsBuffering(true);
          return;
        }
        // 2 = invalid param, 5 = HTML5 error, 100 = not found/private, 101/150 = embed disabled, 153 = referrer/embed blocked
        setEmbedErrorReason(formatYouTubePlayerError(code));
        if (code === 100 || code === 101 || code === 150 || code === 153 || code === 2 || code === 5) {
          setEmbedUnavailable(true);
          setIsPlaying(false);
          setIsBuffering(false);
        } else {
          setIsBuffering(false);
        }
        return;
      }

      let playerState: number | null = null;
      if (eventName === 'onStateChange' && typeof payload.info === 'number') {
        playerState = payload.info;
      } else if (
        eventName === 'infoDelivery' &&
        payload.info &&
        typeof payload.info === 'object'
      ) {
        const infoObj = payload.info as Record<string, unknown>;
        if (typeof infoObj.playerState === 'number') {
          playerState = infoObj.playerState;
        }
      }

      if (playerState === null) return;

      if (playerState === 1) {
        // Playing — ensure all in-app preview audio & unmuted videos stay paused
        claimAudioForFloatingYouTube();
        setEmbedUnavailable(false);
        setEmbedErrorReason(null);
        setIsPlaying(true);
        setIsBuffering(false);
      } else if (playerState === 2 || playerState === 0) {
        // Paused or Ended
        setIsPlaying(false);
        setIsBuffering(false);
      } else if (playerState === 3) {
        // Buffering
        setIsBuffering(true);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleIframeLoad = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const targetOrigin = getIframeTargetOrigin();
    try {
      win.postMessage(
        JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
        targetOrigin
      );
      win.postMessage(
        JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'] }),
        targetOrigin
      );
      win.postMessage(
        JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onError'] }),
        targetOrigin
      );
    } catch {
      // Ignore postMessage handshake errors
    }
  }, [getIframeTargetOrigin]);

  const retryStandardHost = useCallback(() => {
    const currentVid = videoIdRef.current;
    if (!currentVid) return;
    retriedStandardHostForRef.current = currentVid;
    setEmbedUnavailable(false);
    setEmbedErrorReason(null);
    setEmbedUrl(buildYouTubeEmbedUrl(currentVid, { useStandardHost: true }));
    setIsBuffering(true);
    setIsPlaying(true);
  }, []);

  const openTrack = useCallback(
    (track: StoryMusicTrack) => {
      // Step 1: Immediately pause all in-app preview music, audible videos & speech dubbing
      claimAudioForFloatingYouTube();

      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;

      // Reset mode to responsive default only when opening fresh from closed state
      if (!hasActiveTrackRef.current) {
        setModeState(getDefaultPlayerMode());
      }

      const fallbackMeta = resolveMusicYouTubeUrl(track);
      const cachedId = getCachedYouTubeVideoId(track);
      const directEmbedUrl = cachedId
        ? buildYouTubeEmbedUrl(cachedId)
        : toYouTubeEmbedUrl(track.youtubeUrl || track.youtubeVideoId);

      setActiveTrack(track);
      setWatchUrl(fallbackMeta.href);
      setResolvedTitle(null);
      setResolvedThumbnailUrl(track.artworkUrl || null);
      setEmbedUnavailable(false);
      setEmbedErrorReason(null);
      retriedStandardHostForRef.current = null;

      if (cachedId || directEmbedUrl) {
        setVideoId(cachedId || null);
        setEmbedUrl(directEmbedUrl);
        setWatchUrl(
          cachedId ? `https://www.youtube.com/watch?v=${cachedId}` : fallbackMeta.href
        );
        setResolvedThumbnailUrl(
          track.artworkUrl ||
            (cachedId ? `https://i.ytimg.com/vi/${cachedId}/hqdefault.jpg` : null)
        );
        setIsResolving(false);
        setIsBuffering(true);
        setIsPlaying(true);
        return;
      }

      // Resolve real embeddable YouTube Video ID
      setVideoId(null);
      setEmbedUrl(null);
      setIsResolving(true);
      setIsBuffering(true);
      setIsPlaying(false);

      void resolveTrackYouTubeVideoId(track).then((result) => {
        if (requestSeqRef.current !== seq) return;
        setIsResolving(false);
        setWatchUrl(result.watchUrl);
        if (result.resolvedTitle) {
          setResolvedTitle(result.resolvedTitle);
        }
        if (!track.artworkUrl && result.resolvedThumbnailUrl) {
          setResolvedThumbnailUrl(result.resolvedThumbnailUrl);
        }
        if (result.videoId && result.embedUrl) {
          claimAudioForFloatingYouTube();
          setVideoId(result.videoId);
          setEmbedUrl(result.embedUrl);
          setEmbedUnavailable(false);
          setEmbedErrorReason(null);
          setIsPlaying(true);
          setIsBuffering(true);
        } else {
          setVideoId(null);
          setEmbedUrl(null);
          setEmbedUnavailable(true);
          setEmbedErrorReason(
            result.errorMessage ||
              'ไม่สามารถฝังเล่นเพลงนี้ในหน้าแอปได้ กรุณากดเปิดฟังบน YouTube ค่ะ'
          );
          setIsPlaying(false);
          setIsBuffering(false);
        }
      });
    },
    []
  );

  const togglePlay = useCallback(() => {
    if (!embedUrl || embedUnavailable) return;
    if (isPlayingRef.current) {
      sendYouTubeCommand('pauseVideo');
      setIsPlaying(false);
      setIsBuffering(false);
    } else {
      claimAudioForFloatingYouTube();
      sendYouTubeCommand('playVideo');
      setIsPlaying(true);
    }
  }, [embedUrl, embedUnavailable, sendYouTubeCommand]);

  const setMode = useCallback((nextMode: FloatingYouTubeMode) => {
    setModeState(nextMode);
  }, []);

  const closePlayer = useCallback(() => {
    // Preserve exact viewport scroll coordinates before unmounting YouTube iframe & focused controls
    const hasWindow = typeof window !== 'undefined';
    const savedScrollX = hasWindow ? window.scrollX : 0;
    const savedScrollY = hasWindow ? window.scrollY : 0;
    const isScrollLockedByModal =
      typeof document !== 'undefined' && document.body?.style.overflow === 'hidden';

    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      try {
        document.activeElement.blur();
      } catch {
        // Ignore blur errors
      }
    }

    requestSeqRef.current += 1;
    sendYouTubeCommand('stopVideo');
    isPlayingRef.current = false;
    isResolvingRef.current = false;
    hasActiveTrackRef.current = false;
    setActiveTrack(null);
    setVideoId(null);
    setEmbedUrl(null);
    setWatchUrl('');
    setResolvedTitle(null);
    setResolvedThumbnailUrl(null);
    setIsResolving(false);
    setEmbedUnavailable(false);
    setEmbedErrorReason(null);
    retriedStandardHostForRef.current = null;
    setIsPlaying(false);
    setIsBuffering(false);

    // Notify synchronously inside the user click gesture so mobile/desktop browsers allow immediate Reverse Handover hook audio
    notifyFloatingYouTubeClosed();

    // Prevent browser focus-teardown or scroll-anchoring from jumping the Feed when iframe unmounts
    if (hasWindow && !isScrollLockedByModal) {
      const lockScrollPosition = () => {
        if (Math.abs(window.scrollY - savedScrollY) > 2 || Math.abs(window.scrollX - savedScrollX) > 2) {
          window.scrollTo({ left: savedScrollX, top: savedScrollY, behavior: 'auto' });
        }
      };
      window.requestAnimationFrame(() => {
        lockScrollPosition();
        window.requestAnimationFrame(lockScrollPosition);
      });
    }
  }, [sendYouTubeCommand]);

  const prepareSafeExternalOpen = useCallback(() => {
    claimAudioForFloatingYouTube();
    pausePlayer();
  }, [pausePlayer]);

  const value = useMemo<FloatingYouTubeContextValue>(
    () => ({
      activeTrack,
      videoId,
      embedUrl,
      watchUrl,
      resolvedTitle,
      resolvedThumbnailUrl,
      isResolving,
      embedUnavailable,
      embedErrorReason,
      mode,
      isPlaying,
      isBuffering,
      iframeRef,
      openTrack,
      togglePlay,
      pausePlayer,
      setMode,
      closePlayer,
      handleIframeLoad,
      retryStandardHost,
      prepareSafeExternalOpen,
    }),
    [
      activeTrack,
      videoId,
      embedUrl,
      watchUrl,
      resolvedTitle,
      resolvedThumbnailUrl,
      isResolving,
      embedUnavailable,
      embedErrorReason,
      mode,
      isPlaying,
      isBuffering,
      openTrack,
      togglePlay,
      pausePlayer,
      setMode,
      closePlayer,
      handleIframeLoad,
      retryStandardHost,
      prepareSafeExternalOpen,
    ]
  );

  return (
    <FloatingYouTubeContext.Provider value={value}>
      {children}
    </FloatingYouTubeContext.Provider>
  );
};

export const useFloatingYouTube = (): FloatingYouTubeContextValue => {
  const ctx = useContext(FloatingYouTubeContext);
  if (!ctx) {
    throw new Error('useFloatingYouTube must be used within a FloatingYouTubeProvider');
  }
  return ctx;
};
