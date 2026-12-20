/**
 * Centralized Single-Audio Manager for PopSocial / UniSociety.
 *
 * Guarantees zero overlapping audio across:
 * - Embedded YouTube iframes in Feed & Profile posts (LinkPreviewCard)
 * - In-App Floating YouTube Player (Sticky Mini-Bar & Floating PiP Box)
 * - Feed / Lightbox / Story preview music (`storyAudioEngine`)
 * - Feed inline videos, PopClips, Story videos, and LinkPreview media (`<video>` / `<audio>`)
 * - Translated speech dubbing (`window.speechSynthesis`)
 *
 * Enforces a single Global Active Media ID so at most ONE post/player is audible at any time,
 * and exposes `stopAllFeedAndEmbeddedMedia()` for instant silence on route/tab transitions.
 */

export interface FloatingYouTubeAudioController {
  pause: () => void;
  isPlaying: () => boolean;
}

export interface GlobalMediaAudioController {
  pauseOrMute: () => void;
}

const appAudioPauseHandlers = new Set<() => void>();
const floatingYouTubeCloseHandlers = new Set<() => void>();
const globalMediaControllers = new Map<string, GlobalMediaAudioController>();
const activeMediaListeners = new Set<(activeId: string | null) => void>();

let floatingYouTubeController: FloatingYouTubeAudioController | null = null;
let activeGlobalMediaId: string | null = null;
let domListenersInstalled = false;
let isSilencingAppMedia = false;
let modalMusicOwnerCount = 0;

const notifyActiveMediaListeners = (): void => {
  activeMediaListeners.forEach((listener) => {
    try {
      listener(activeGlobalMediaId);
    } catch {
      // Never allow one listener failure to disrupt other subscribers
    }
  });
};

const pauseOtherRegisteredMedia = (exceptMediaId?: string | null): void => {
  globalMediaControllers.forEach((controller, id) => {
    if (exceptMediaId && id === exceptMediaId) return;
    try {
      controller.pauseOrMute();
    } catch {
      // Ignore individual controller errors
    }
  });
};

/**
 * Returns the currently active Global Media ID owning audio focus (or null).
 */
export const getActiveGlobalMediaId = (): string | null => activeGlobalMediaId;

/**
 * Subscribes to changes in the Global Active Media ID.
 */
export const subscribeActiveGlobalMediaId = (
  listener: (activeId: string | null) => void
): (() => void) => {
  activeMediaListeners.add(listener);
  return () => {
    activeMediaListeners.delete(listener);
  };
};

/**
 * Registers any playable Feed/Profile media instance (YouTube iframe, direct video/audio preview,
 * Feed inline video coordinator, Feed music bar, PopClips viewer) so the Global Single-Audio
 * Manager can automatically pause or mute it whenever another post claims audio focus or when
 * the user switches tabs/screens.
 */
export const registerGlobalMediaController = (
  mediaId: string,
  controller: GlobalMediaAudioController
): (() => void) => {
  installGlobalMediaCaptureListeners();
  globalMediaControllers.set(mediaId, controller);
  return () => {
    if (globalMediaControllers.get(mediaId) === controller) {
      globalMediaControllers.delete(mediaId);
    }
    if (activeGlobalMediaId === mediaId) {
      activeGlobalMediaId = null;
      notifyActiveMediaListeners();
    }
  };
};

/**
 * Claims Global Single-Audio Focus for `mediaId`.
 * Automatically pauses/mutes EVERY OTHER registered YouTube embed, Feed video, PopClip,
 * preview song, speech dubbing, and Floating YouTube player so audio NEVER overlaps.
 */
export const claimGlobalMediaFocus = (
  mediaId: string,
  options?: { excludeElement?: HTMLMediaElement | null }
): void => {
  installGlobalMediaCaptureListeners();
  if (isSilencingAppMedia) return;

  isSilencingAppMedia = true;
  try {
    activeGlobalMediaId = mediaId;
    notifyActiveMediaListeners();

    const isEmbedOrDirectClaim =
      mediaId.startsWith('yt-embed:') || mediaId.startsWith('link-media:');

    // 1. Pause/mute competing registered media controllers
    //    - If a YouTube embed or direct link media claims focus: pause/mute EVERYTHING else (including Feed inline videos).
    //    - If Feed inline video, Feed music, or PopClips claims focus: pause all YouTube embeds & direct link media
    //      without muting Feed's own shared unmute state.
    globalMediaControllers.forEach((controller, id) => {
      if (id === mediaId) return;
      if (
        isEmbedOrDirectClaim ||
        id.startsWith('yt-embed:') ||
        id.startsWith('link-media:')
      ) {
        try {
          controller.pauseOrMute();
        } catch {
          // Ignore individual controller errors
        }
      }
    });

    // 2. Pause Floating YouTube unless it is the claimant
    if (
      mediaId !== 'floating-youtube' &&
      floatingYouTubeController &&
      floatingYouTubeController.isPlaying()
    ) {
      try {
        floatingYouTubeController.pause();
      } catch {
        // Ignore iframe pause errors
      }
    }

    // 3. When an embedded iframe/external player claims focus (e.g., YouTube embed),
    // also silence all app audio handlers & audible DOM <video>/<audio> elements.
    if (isEmbedOrDirectClaim) {
      appAudioPauseHandlers.forEach((handler) => {
        try {
          handler();
        } catch {
          // Ignore individual handler failures
        }
      });

      if (typeof document !== 'undefined') {
        const mediaNodes = document.querySelectorAll<HTMLMediaElement>('video, audio');
        mediaNodes.forEach((el) => {
          if (options?.excludeElement && el === options.excludeElement) return;
          try {
            if (el instanceof HTMLAudioElement) {
              if (!el.paused) el.pause();
              el.muted = true;
            } else {
              if (!el.paused) el.pause();
              el.defaultMuted = true;
              el.muted = true;
            }
          } catch {
            // Ignore media element errors
          }
        });
      }

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore speech synthesis errors
        }
      }
    }
  } finally {
    isSilencingAppMedia = false;
  }
};

/**
 * Releases focus cleanly when a media player pauses or scrolls out of view.
 */
export const releaseGlobalMediaFocus = (mediaId: string): void => {
  if (activeGlobalMediaId !== mediaId) return;
  activeGlobalMediaId = null;
  notifyActiveMediaListeners();
};

/**
 * Immediately stops/pauses ALL YouTube iframes, Feed inline videos, PopClips, background music,
 * speech dubbing, and Floating YouTube when switching routes/tabs or leaving the Feed.
 */
export const stopAllFeedAndEmbeddedMedia = (): void => {
  installGlobalMediaCaptureListeners();
  isSilencingAppMedia = true;
  try {
    activeGlobalMediaId = null;
    notifyActiveMediaListeners();

    // 1. Pause/mute every registered media controller (all YouTube iframes, direct media, Feed inline, music)
    pauseOtherRegisteredMedia(null);

    // 2. Run all app audio pause handlers (storyAudioEngine, Feed mute, etc.)
    appAudioPauseHandlers.forEach((handler) => {
      try {
        handler();
      } catch {
        // Ignore handler errors
      }
    });

    // 3. Pause Floating YouTube Player if active
    if (floatingYouTubeController && floatingYouTubeController.isPlaying()) {
      try {
        floatingYouTubeController.pause();
      } catch {
        // Ignore iframe pause errors
      }
    }

    // 4. Pause & mute any mounted HTML <video> or <audio> elements
    if (typeof document !== 'undefined') {
      const mediaNodes = document.querySelectorAll<HTMLMediaElement>('video, audio');
      mediaNodes.forEach((el) => {
        try {
          if (!el.paused) el.pause();
          el.muted = true;
        } catch {
          // Ignore media errors
        }
      });
    }

    // 5. Cancel any translated speech dubbing
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speech synthesis errors
      }
    }
  } finally {
    isSilencingAppMedia = false;
  }
};

/**
 * Marks when a full-screen viewer modal (e.g., FeedVideoViewerModal / PopClipsViewerModal)
 * owns audio focus so background Feed cards deactivating never kill the modal's hook music.
 */
export const setModalMusicOwnerActive = (active: boolean): void => {
  if (active) {
    modalMusicOwnerCount += 1;
  } else {
    modalMusicOwnerCount = Math.max(0, modalMusicOwnerCount - 1);
  }
};

export const isModalMusicOwnerActive = (): boolean => modalMusicOwnerCount > 0;

const isMediaElementAudible = (el: HTMLMediaElement): boolean =>
  !el.paused && !el.ended && !el.muted && el.volume > 0.005;

const installGlobalMediaCaptureListeners = (): void => {
  if (domListenersInstalled || typeof document === 'undefined') return;
  domListenersInstalled = true;

  // Capture-phase listeners catch every <video> and <audio> across Feed, Profile,
  // PopClipsViewerModal, FeedVideoViewerModal, StoryViewerModal, and LinkPreviewCard.
  document.addEventListener(
    'play',
    (event) => {
      if (isSilencingAppMedia) return;
      const target = event.target;
      if (target instanceof HTMLMediaElement && !target.muted && target.volume > 0.005) {
        const ownerId = target.dataset.mediaFocusId;
        notifyAppMediaAudioClaimed(ownerId);
      }
    },
    true
  );

  document.addEventListener(
    'volumechange',
    (event) => {
      if (isSilencingAppMedia) return;
      const target = event.target;
      if (target instanceof HTMLMediaElement && isMediaElementAudible(target)) {
        const ownerId = target.dataset.mediaFocusId;
        notifyAppMediaAudioClaimed(ownerId);
      }
    },
    true
  );

  // Stop background YouTube & Feed audio immediately if the user switches browser tabs or backgrounds the app
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopAllFeedAndEmbeddedMedia();
    }
  });
};

/**
 * Registers a handler to pause/silence in-app audio sources when Floating YouTube or an embedded YouTube post takes focus.
 */
export const registerAppAudioPauseHandler = (handler: () => void): (() => void) => {
  installGlobalMediaCaptureListeners();
  appAudioPauseHandlers.add(handler);
  return () => {
    appAudioPauseHandlers.delete(handler);
  };
};

/**
 * Registers a handler notified when the Floating YouTube Player closes so active posts/viewers
 * cleanly regain audio control (Audio Handover).
 */
export const registerFloatingYouTubeCloseHandler = (handler: () => void): (() => void) => {
  installGlobalMediaCaptureListeners();
  floatingYouTubeCloseHandlers.add(handler);
  return () => {
    floatingYouTubeCloseHandlers.delete(handler);
  };
};

/**
 * Registers the active Floating YouTube Player controller so in-app media can auto-pause it.
 */
export const registerFloatingYouTubeAudioController = (
  controller: FloatingYouTubeAudioController
): (() => void) => {
  installGlobalMediaCaptureListeners();
  floatingYouTubeController = controller;
  return () => {
    if (floatingYouTubeController === controller) {
      floatingYouTubeController = null;
    }
  };
};

/**
 * Returns true when the In-App Floating YouTube Player currently owns audio focus.
 */
export const isFloatingYouTubeAudioActive = (): boolean =>
  Boolean(floatingYouTubeController && floatingYouTubeController.isPlaying());

/**
 * Called whenever Floating YouTube starts playing OR before opening YouTube externally.
 * Immediately pauses all embedded YouTube iframes, preview/hook music & speech dubbing,
 * and mutes <video> elements cleanly so two audio streams never overlap.
 */
export const claimAudioForFloatingYouTube = (): void => {
  installGlobalMediaCaptureListeners();
  isSilencingAppMedia = true;
  try {
    activeGlobalMediaId = 'floating-youtube';
    notifyActiveMediaListeners();

    // Pause all registered embedded YouTube posts & direct preview media
    pauseOtherRegisteredMedia('floating-youtube');

    appAudioPauseHandlers.forEach((handler) => {
      try {
        handler();
      } catch {
        // Never allow one handler failure to prevent pausing other audio sources
      }
    });

    if (typeof document !== 'undefined') {
      const mediaNodes = document.querySelectorAll<HTMLMediaElement>('video, audio');
      mediaNodes.forEach((el) => {
        try {
          if (el instanceof HTMLAudioElement) {
            if (!el.paused) el.pause();
            el.muted = true;
          } else {
            // Mute <video> cleanly without freezing frames so user can keep watching while listening
            el.defaultMuted = true;
            el.muted = true;
          }
        } catch {
          // Ignore media element errors
        }
      });
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speech synthesis errors
      }
    }
  } finally {
    isSilencingAppMedia = false;
  }
};

/**
 * Called when the user closes the Floating YouTube Player so active posts & full-screen viewers
 * cleanly reclaim audio control.
 */
export const notifyFloatingYouTubeClosed = (): void => {
  if (activeGlobalMediaId === 'floating-youtube') {
    activeGlobalMediaId = null;
    notifyActiveMediaListeners();
  }
  floatingYouTubeCloseHandlers.forEach((handler) => {
    try {
      handler();
    } catch {
      // Never allow one handler failure to block other audio handover listeners
    }
  });
};

/**
 * Called whenever the user starts/unmutes any in-app audio, music preview, Feed video, or PopClip.
 * Automatically pauses the Floating YouTube Player AND any playing embedded YouTube post iframes
 * so two audio streams NEVER overlap.
 */
export const notifyAppMediaAudioClaimed = (claimingMediaId?: string): void => {
  if (isSilencingAppMedia) return;
  isSilencingAppMedia = true;
  try {
    const nextOwner = claimingMediaId ?? 'app-media';
    activeGlobalMediaId = nextOwner;
    notifyActiveMediaListeners();

    // Pause any embedded YouTube posts or other link-media players on the Feed
    globalMediaControllers.forEach((controller, id) => {
      if (id === nextOwner) return;
      if (
        id.startsWith('yt-embed:') ||
        id.startsWith('link-media:') ||
        (claimingMediaId && id !== claimingMediaId)
      ) {
        try {
          controller.pauseOrMute();
        } catch {
          // Ignore individual controller errors
        }
      }
    });

    if (floatingYouTubeController && floatingYouTubeController.isPlaying()) {
      try {
        floatingYouTubeController.pause();
      } catch {
        // Ignore iframe pause errors
      }
    }
  } finally {
    isSilencingAppMedia = false;
  }
};
