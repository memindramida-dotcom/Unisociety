/**
 * Single-active Feed inline video autoplay coordinator (Mobile + Desktop safe).
 *
 * Guarantees:
 * - Only ONE video card on the Feed is actively mounted/playing at any moment,
 *   preserving mobile hardware video decoder limits (no freeze/stall when scrolling).
 * - Activates the most centered visible video once scroll settles (or immediately on view),
 *   and deactivates immediately when scrolled out of view or when a full-screen modal opens.
 * - Shares a clean Feed-level inline mute/unmute preference across all Feed video posts
 *   (both current user's posts and other users' posts).
 */

import { markMobileAudioUnlocked } from './mobileVideoPlayback';
import {
  claimGlobalMediaFocus,
  notifyAppMediaAudioClaimed,
  registerAppAudioPauseHandler,
  registerFloatingYouTubeCloseHandler,
  registerGlobalMediaController,
} from './singleAudioManager';

interface RegisteredFeedVideo {
  id: string;
  element: HTMLElement;
  onActiveChange: (isActive: boolean) => void;
}

const registry = new Map<string, RegisteredFeedVideo>();
// Single Facebook-style Global Feed Mute State (default = true / Muted on Feed entry).
// Muting OR unmuting ANY post on the Feed updates this single shared state for all posts.
let globalFeedMuted = true;
const globalMuteListeners = new Set<(muted: boolean) => void>();

let activeVideoId: string | null = null;
const suspendTokens = new Set<string>();
let scrollSettleTimer: number | null = null;
let evalRafId: number | null = null;
let listenersAttached = false;
let sharedObserver: IntersectionObserver | null = null;

const isGloballySuspended = (): boolean => {
  if (suspendTokens.size > 0) return true;
  if (typeof document !== 'undefined') {
    if (document.hidden) return true;
    // If any full-screen viewer modal (FeedVideoViewerModal / PopClipsViewerModal / StoryViewer) locked body scroll
    if (document.body?.style.overflow === 'hidden') return true;
  }
  return false;
};

const computeVisibilityRatio = (rect: DOMRect, viewH: number): number => {
  if (rect.height <= 0 || viewH <= 0) return 0;
  const topBound = 56; // Account for sticky top navbar
  const visibleTop = Math.max(rect.top, topBound);
  const visibleBottom = Math.min(rect.bottom, viewH);
  const visibleHeight = Math.max(0, visibleBottom - visibleTop);
  return visibleHeight / rect.height;
};

const setActiveId = (nextId: string | null): void => {
  if (activeVideoId === nextId) return;
  const prevId = activeVideoId;
  activeVideoId = nextId;

  if (prevId) {
    registry.get(prevId)?.onActiveChange(false);
  }
  if (nextId) {
    if (!globalFeedMuted) {
      claimGlobalMediaFocus('feed-inline-audio');
    }
    registry.get(nextId)?.onActiveChange(true);
  }
};

const evaluateNow = (): void => {
  if (typeof window === 'undefined') return;
  if (isGloballySuspended() || registry.size === 0) {
    setActiveId(null);
    return;
  }

  const viewH = window.innerHeight || document.documentElement.clientHeight || 0;
  if (viewH <= 0) return;
  const viewportCenterY = viewH * 0.48;

  let bestId: string | null = null;
  let bestScore = -Infinity;

  registry.forEach((entry) => {
    const rect = entry.element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const ratio = computeVisibilityRatio(rect, viewH);
    if (ratio < 0.42) return;

    const cardCenterY = rect.top + rect.height / 2;
    const distNorm = Math.abs(cardCenterY - viewportCenterY) / Math.max(1, viewH);
    // Prioritize higher visibility ratio and closer proximity to viewport center
    const score = ratio * 2 - distNorm;
    if (score > bestScore) {
      bestScore = score;
      bestId = entry.id;
    }
  });

  setActiveId(bestId);
};

const scheduleEvaluate = (delayMs = 0): void => {
  if (typeof window === 'undefined') return;
  if (scrollSettleTimer !== null) {
    window.clearTimeout(scrollSettleTimer);
    scrollSettleTimer = null;
  }
  if (delayMs > 0) {
    scrollSettleTimer = window.setTimeout(() => {
      scrollSettleTimer = null;
      evaluateNow();
    }, delayMs);
    return;
  }
  if (evalRafId !== null) return;
  evalRafId = window.requestAnimationFrame(() => {
    evalRafId = null;
    evaluateNow();
  });
};

const handleWindowScroll = (): void => {
  if (typeof window === 'undefined') return;
  // Immediately pause the currently playing card if it scrolled mostly off-screen
  if (activeVideoId) {
    const current = registry.get(activeVideoId);
    if (current) {
      const viewH = window.innerHeight || document.documentElement.clientHeight || 0;
      const ratio = computeVisibilityRatio(current.element.getBoundingClientRect(), viewH);
      if (ratio < 0.25) {
        setActiveId(null);
      }
    }
  }
  // Activate the centered visible video smoothly once scrolling settles/pauses
  scheduleEvaluate(130);
};

const handleVisibilityOrResize = (): void => {
  scheduleEvaluate(60);
};

const ensureListeners = (): void => {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;

  window.addEventListener('scroll', handleWindowScroll, { passive: true });
  window.addEventListener('resize', handleVisibilityOrResize, { passive: true });
  document.addEventListener('visibilitychange', handleVisibilityOrResize);

  if (typeof IntersectionObserver !== 'undefined') {
    sharedObserver = new IntersectionObserver(
      () => {
        scheduleEvaluate(90);
      },
      { threshold: [0, 0.25, 0.45, 0.7] }
    );
  }
};

const cleanupListenersIfEmpty = (): void => {
  if (registry.size > 0 || !listenersAttached || typeof window === 'undefined') return;
  listenersAttached = false;
  window.removeEventListener('scroll', handleWindowScroll);
  window.removeEventListener('resize', handleVisibilityOrResize);
  document.removeEventListener('visibilitychange', handleVisibilityOrResize);
  sharedObserver?.disconnect();
  sharedObserver = null;
  if (scrollSettleTimer !== null) {
    window.clearTimeout(scrollSettleTimer);
    scrollSettleTimer = null;
  }
  if (evalRafId !== null) {
    window.cancelAnimationFrame(evalRafId);
    evalRafId = null;
  }
  activeVideoId = null;
};

export const registerFeedInlineVideo = (
  id: string,
  element: HTMLElement,
  onActiveChange: (isActive: boolean) => void
): (() => void) => {
  ensureListeners();
  registry.set(id, { id, element, onActiveChange });
  sharedObserver?.observe(element);
  scheduleEvaluate(0);

  return () => {
    const existing = registry.get(id);
    if (existing) {
      sharedObserver?.unobserve(existing.element);
      registry.delete(id);
    }
    if (activeVideoId === id) {
      activeVideoId = null;
      scheduleEvaluate(0);
    }
    cleanupListenersIfEmpty();
  };
};

export const requestFeedInlineVideoActive = (id: string): void => {
  if (isGloballySuspended()) return;
  if (!registry.has(id)) return;
  setActiveId(id);
};

export const getActiveFeedInlineId = (): string | null => activeVideoId;

export const setFeedInlineAutoplaySuspended = (
  suspended: boolean,
  token = 'default'
): void => {
  const wasSuspended = suspendTokens.size > 0;
  if (suspended) {
    suspendTokens.add(token);
  } else {
    suspendTokens.delete(token);
  }
  const isNowSuspended = suspendTokens.size > 0;
  if (isNowSuspended) {
    setActiveId(null);
  } else if (wasSuspended) {
    scheduleEvaluate(80);
  }
};

export const isFeedInlineAutoplaySuspended = (): boolean => isGloballySuspended();

export const getGlobalFeedMuted = (): boolean => globalFeedMuted;

export const setGlobalFeedMuted = (nextMuted: boolean): void => {
  const normalized = Boolean(nextMuted);
  if (!normalized) {
    markMobileAudioUnlocked();
    claimGlobalMediaFocus('feed-inline-audio');
    notifyAppMediaAudioClaimed('feed-inline-audio');
  }
  if (globalFeedMuted === normalized) return;
  globalFeedMuted = normalized;
  globalMuteListeners.forEach((listener) => listener(normalized));
};

// Snapshot user's global mute preference before Floating YouTube claims audio so closing
// the floating player restores audio control cleanly without locking posts muted.
let preYouTubeGlobalMuted: boolean | null = null;

// When another media source (e.g., embedded YouTube post) claims Global Single-Audio Focus,
// mute all Feed inline videos immediately so audio never overlaps.
registerGlobalMediaController('feed-inline-audio', {
  pauseOrMute: () => {
    if (!globalFeedMuted) {
      globalFeedMuted = true;
      globalMuteListeners.forEach((listener) => listener(true));
    }
  },
});

// When Floating YouTube claims audio, mute feed autoplay so scrolling past posts stays silent
registerAppAudioPauseHandler(() => {
  if (preYouTubeGlobalMuted === null) {
    preYouTubeGlobalMuted = globalFeedMuted;
  }
  if (!globalFeedMuted) {
    globalFeedMuted = true;
    globalMuteListeners.forEach((listener) => listener(true));
  }
});

// When Floating YouTube closes, hand audio control cleanly back to the current active post / viewer
// WITHOUT forcing a post jump or switching activeVideoId if the current post is still visible.
registerFloatingYouTubeCloseHandler(() => {
  const restoreMuted = preYouTubeGlobalMuted;
  preYouTubeGlobalMuted = null;
  if (restoreMuted !== null && restoreMuted !== globalFeedMuted) {
    globalFeedMuted = restoreMuted;
    globalMuteListeners.forEach((listener) => listener(restoreMuted));
  }
  // Only evaluate if there is currently no active feed item (keep current visible post pinned)
  if (!activeVideoId && !isGloballySuspended()) {
    evaluateNow();
  }
});

export const resetGlobalFeedMuted = (): void => {
  preYouTubeGlobalMuted = null;
  globalFeedMuted = true;
  globalMuteListeners.forEach((listener) => listener(true));
};

export const subscribeGlobalFeedMuted = (
  listener: (muted: boolean) => void
): (() => void) => {
  globalMuteListeners.add(listener);
  return () => {
    globalMuteListeners.delete(listener);
  };
};

// Backward-compatible aliases — all Feed videos & clips share the single Global Feed Mute State
export const getFeedClipMuted = (_clipId?: string): boolean => getGlobalFeedMuted();

export const setFeedClipMuted = (_clipId: string, nextMuted: boolean): void => {
  setGlobalFeedMuted(nextMuted);
};

export const subscribeFeedClipMuted = (
  _clipId: string,
  listener: (muted: boolean) => void
): (() => void) => subscribeGlobalFeedMuted(listener);
