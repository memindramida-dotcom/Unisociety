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
  const [mode, setModeState] = useState<FloatingYouTubeMode>(getDefaultPlayerMode);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const requestSeqRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const isResolvingRef = useRef<boolean>(false);
  const hasActiveTrackRef = useRef<boolean>(false);

  isPlayingRef.current = isPlaying;
  isResolvingRef.current = isResolving;
  hasActiveTrackRef.current = Boolean(activeTrack);

  const sendYouTubeCommand = useCallback(
    (func: 'playVideo' | 'pauseVideo' | 'stopVideo' | 'mute' | 'unMute') => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      try {
        win.postMessage(
          JSON.stringify({ event: 'command', func, args: [] }),
          'https://www.youtube.com'
        );
      } catch {
        // Ignore cross-origin postMessage errors before iframe is ready
      }
    },
    []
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
        // 100 = not found/private, 101/150 = embed disabled by video owner
        if (code === 100 || code === 101 || code === 150) {
          setEmbedUnavailable(true);
          setIsPlaying(false);
          setIsBuffering(false);
        } else if (code === 2 || code === 5) {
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
    try {
      win.postMessage(
        JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
        'https://www.youtube.com'
      );
      win.postMessage(
        JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'] }),
        'https://www.youtube.com'
      );
      win.postMessage(
        JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onError'] }),
        'https://www.youtube.com'
      );
    } catch {
      // Ignore postMessage handshake errors
    }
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

      // Resolve real embeddable YouTube Video ID via server resolver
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
          setIsPlaying(true);
          setIsBuffering(true);
        } else {
          setVideoId(null);
          setEmbedUrl(null);
          setEmbedUnavailable(true);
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
      mode,
      isPlaying,
      isBuffering,
      openTrack,
      togglePlay,
      pausePlayer,
      setMode,
      closePlayer,
      handleIframeLoad,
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
