/**
 * Mobile-safe HTML5 video playback helpers for PopSocial full-screen viewers.
 *
 * Solves two real mobile browser behaviors (iOS Safari / Android Chrome / WebViews):
 * 1. Unmuted autoplay is blocked on mobile until the user taps an audio control,
 *    and iOS Safari refuses to buffer/decode frames when <video autoPlay muted={false}> is rejected.
 * 2. Remembering session audio unlock lets subsequent clips play with sound smoothly
 *    once the user has explicitly unmuted inside a tap gesture.
 */

let sessionMobileAudioUnlocked = false;

export const isMobileTouchDevice = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const coarsePointer =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    const touchPoints =
      typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0;
    const mobileUa =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod|Mobile|CriOS|FxiOS/i.test(navigator.userAgent);
    return coarsePointer || touchPoints || mobileUa;
  } catch {
    return false;
  }
};

export const shouldStartMutedForMobileAutoplay = (): boolean => {
  return isMobileTouchDevice() && !sessionMobileAudioUnlocked;
};

export const markMobileAudioUnlocked = (): void => {
  sessionMobileAudioUnlocked = true;
};

export const applyMobileInlineVideoAttributes = (el: HTMLVideoElement | null): void => {
  if (!el) return;
  el.playsInline = true;
  el.setAttribute('playsinline', '');
  el.setAttribute('webkit-playsinline', '');
  el.setAttribute('x-webkit-airplay', 'allow');
  el.setAttribute('disableRemotePlayback', '');
};
