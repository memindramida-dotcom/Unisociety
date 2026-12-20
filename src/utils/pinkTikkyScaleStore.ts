/**
 * pinkTikkyScaleStore.ts
 * Single Source of Truth for Pink Tikky's scale (0.6x – 2.8x, default 1.2x),
 * persisted in localStorage and synchronized in real time across:
 * - 2-finger Pinch-to-Zoom gestures
 * - Desktop mouse wheel & subtle +/- hover controls
 * - Voice resize commands from BOTH PinkTikkyAnchor & PinkTikkyCompanionOverlay
 */

export const PINK_TIKKY_SCALE_STORAGE_KEY = 'pink_tikky_scale_v5';
const LEGACY_SCALE_STORAGE_KEY = 'pink_tikky_scale_v4';
export const PINK_TIKKY_SCALE_EVENT = 'pink-tikky-scale-changed';

export const PINK_TIKKY_SCALE_MIN = 0.6;
export const PINK_TIKKY_SCALE_MAX = 2.8;
export const PINK_TIKKY_SCALE_DEFAULT = 1.2;

export const PINK_TIKKY_SCALE_PRESETS = {
  min: 0.6,
  small: 0.78,
  normal: 1.2,
  medium: 1.2,
  large: 1.85,
  max: 2.8,
} as const;

export const PINK_TIKKY_SCALE_STEP_VOICE = 0.36;
export const PINK_TIKKY_SCALE_STEP_BUTTON = 0.22;
export const PINK_TIKKY_SCALE_STEP_WHEEL = 0.12;

export function clampPinkTikkyScale(value: number): number {
  if (!Number.isFinite(value)) return PINK_TIKKY_SCALE_DEFAULT;
  const clamped = Math.min(PINK_TIKKY_SCALE_MAX, Math.max(PINK_TIKKY_SCALE_MIN, value));
  return Math.round(clamped * 100) / 100;
}

export function getStoredPinkTikkyScale(): number {
  if (typeof window === 'undefined') return PINK_TIKKY_SCALE_DEFAULT;
  try {
    const saved = window.localStorage.getItem(PINK_TIKKY_SCALE_STORAGE_KEY);
    if (saved !== null) {
      const parsed = Number(saved);
      if (Number.isFinite(parsed) && parsed > 0) {
        return clampPinkTikkyScale(parsed);
      }
    }
    // Smooth one-time migration from legacy key only if user had explicitly enlarged her (> 1.05)
    const legacy = window.localStorage.getItem(LEGACY_SCALE_STORAGE_KEY);
    if (legacy !== null) {
      const parsedLegacy = Number(legacy);
      if (Number.isFinite(parsedLegacy) && parsedLegacy > 1.05) {
        const migrated = clampPinkTikkyScale(parsedLegacy);
        window.localStorage.setItem(PINK_TIKKY_SCALE_STORAGE_KEY, String(migrated));
        return migrated;
      }
    }
  } catch {
    // ignore storage errors
  }
  return PINK_TIKKY_SCALE_DEFAULT;
}

export function setStoredPinkTikkyScale(
  nextScale: number,
  options?: { persist?: boolean; source?: 'pinch' | 'wheel' | 'button' | 'voice' | 'system' }
): number {
  const clamped = clampPinkTikkyScale(nextScale);
  const persist = options?.persist ?? true;
  if (typeof window !== 'undefined') {
    if (persist) {
      try {
        window.localStorage.setItem(PINK_TIKKY_SCALE_STORAGE_KEY, String(clamped));
      } catch {
        // ignore storage quota errors
      }
    }
    window.dispatchEvent(
      new CustomEvent<{ scale: number; source: string }>(PINK_TIKKY_SCALE_EVENT, {
        detail: { scale: clamped, source: options?.source ?? 'system' },
      })
    );
  }
  return clamped;
}

export function subscribePinkTikkyScale(listener: (scale: number, source: string) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const custom = event as CustomEvent<{ scale?: number; source?: string }>;
    if (typeof custom.detail?.scale === 'number') {
      listener(clampPinkTikkyScale(custom.detail.scale), custom.detail.source ?? 'system');
    }
  };
  window.addEventListener(PINK_TIKKY_SCALE_EVENT, handler);
  return () => window.removeEventListener(PINK_TIKKY_SCALE_EVENT, handler);
}

export type PinkTikkyVoiceResizeIntent =
  | { kind: 'max' }
  | { kind: 'min' }
  | { kind: 'small' }
  | { kind: 'medium' }
  | { kind: 'normal' }
  | { kind: 'bigger' }
  | { kind: 'smaller' };

/**
 * Matches rich Thai + English natural voice resize commands consistently
 * across both PinkTikkyAnchor and PinkTikkyCompanionOverlay.
 */
export function matchVoiceResizeIntent(transcript: string): PinkTikkyVoiceResizeIntent | null {
  const lower = (transcript || '').trim().toLowerCase();
  if (!lower) return null;

  if (
    /(ใหญ่สุด|ใหญ่ที่สุด|ขยายสุด|ขยายใหญ่สุด|ขยายเต็มที่|เต็มจอ|ใหญ่เต็มที่|max\s*size|maximum\s*size|biggest|largest|full\s*size)/i.test(
      lower
    )
  ) {
    return { kind: 'max' };
  }
  if (/(เล็กสุด|เล็กที่สุด|ย่อสุด|ย่อเล็กสุด|จิ๋วสุด|minimum\s*size|min\s*size|smallest|tiniest)/i.test(lower)) {
    return { kind: 'min' };
  }
  if (
    /(ขยายใหญ่ขึ้น|ใหญ่กว่านี้|ขยายอีก|ใหญ่ขึ้นอีก|ขยายตัวขึ้น|ขยายตัว|ตัวใหญ่ขึ้น|ขยายน้องเสือ|ขยายพิ้งค์|ขยายพิงค์|ตัวใหญ่หน่อย|ใหญ่ขึ้นหน่อย|ตัวใหญ่|ขยายให้ใหญ่|zoom\s*in|make\s*bigger|bigger|enlarge|grow\s*bigger|scale\s*up|larger)/i.test(
      lower
    )
  ) {
    return { kind: 'bigger' };
  }
  if (
    /(ย่อเล็กลง|เล็กกว่านี้|ย่ออีก|เล็กลงอีก|ย่อตัวลง|ย่อตัว|ตัวเล็กลง|ย่อน้องเสือ|ย่อพิ้งค์|ย่อพิงค์|ตัวเล็กหน่อย|เล็กลงหน่อย|zoom\s*out|make\s*smaller|smaller|shrink|scale\s*down)/i.test(
      lower
    )
  ) {
    return { kind: 'smaller' };
  }
  if (/(ขนาดเล็ก|ตัวเล็ก|เล็กๆ|ย่อเล็ก|small\s*size|\bsmall\b|mini\s*size|ตัวจิ๋ว)/i.test(lower)) {
    return { kind: 'small' };
  }
  if (/(ขนาดกลาง|ตัวกลาง|กลางๆ|ระดับกลาง|medium\s*size|\bmedium\b)/i.test(lower)) {
    return { kind: 'medium' };
  }
  if (
    /(ขนาดปกติ|เท่าเดิม|ขนาดเท่าเดิม|ขนาดเดิม|ตัวเท่าเดิม|รีเซ็ตขนาด|normal\s*size|default\s*size|original\s*size|reset\s*size)/i.test(
      lower
    )
  ) {
    return { kind: 'normal' };
  }
  return null;
}

export function applyVoiceResizeIntent(
  intent: PinkTikkyVoiceResizeIntent,
  isThai: boolean
): { nextScale: number; speechConfirmation: string } {
  const current = getStoredPinkTikkyScale();
  let target = current;
  let speechConfirmation = '';

  switch (intent.kind) {
    case 'max':
      target = PINK_TIKKY_SCALE_PRESETS.max;
      speechConfirmation = isThai
        ? 'ขยายตัว Pink Tikky เป็นขนาดใหญ่สุดให้แล้วค่ะ'
        : 'Enlarged Pink Tikky to maximum size!';
      break;
    case 'min':
      target = PINK_TIKKY_SCALE_PRESETS.min;
      speechConfirmation = isThai
        ? 'ย่อตัว Pink Tikky เป็นขนาดเล็กสุดให้แล้วค่ะ'
        : 'Resized Pink Tikky to minimum size!';
      break;
    case 'small':
      target = PINK_TIKKY_SCALE_PRESETS.small;
      speechConfirmation = isThai
        ? 'ย่อตัว Pink Tikky เป็นขนาดเล็กให้แล้วค่ะ'
        : 'Resized Pink Tikky to small size!';
      break;
    case 'medium':
      target = PINK_TIKKY_SCALE_PRESETS.medium;
      speechConfirmation = isThai
        ? 'ปรับขนาดตัว Pink Tikky เป็นขนาดกลางให้แล้วค่ะ'
        : 'Resized Pink Tikky to medium size!';
      break;
    case 'normal':
      target = PINK_TIKKY_SCALE_PRESETS.normal;
      speechConfirmation = isThai
        ? 'ปรับขนาดตัว Pink Tikky กลับมาขนาดปกติเรียบร้อยค่ะ'
        : 'Pink Tikky is back to normal size!';
      break;
    case 'bigger':
      target = clampPinkTikkyScale(current + PINK_TIKKY_SCALE_STEP_VOICE);
      speechConfirmation =
        target >= PINK_TIKKY_SCALE_MAX - 0.01
          ? isThai
            ? 'ขยายตัว Pink Tikky จนใหญ่สุดแล้วค่ะ'
            : 'Pink Tikky is now at maximum size!'
          : isThai
            ? 'ขยายตัว Pink Tikky ให้ใหญ่ขึ้นแล้วค่ะ'
            : 'Made Pink Tikky bigger!';
      break;
    case 'smaller':
      target = clampPinkTikkyScale(current - PINK_TIKKY_SCALE_STEP_VOICE);
      speechConfirmation =
        target <= PINK_TIKKY_SCALE_MIN + 0.01
          ? isThai
            ? 'ย่อตัว Pink Tikky จนเล็กสุดแล้วค่ะ'
            : 'Pink Tikky is now at minimum size!'
          : isThai
            ? 'ย่อตัว Pink Tikky ให้เล็กลงแล้วค่ะ'
            : 'Made Pink Tikky smaller!';
      break;
  }

  const nextScale = setStoredPinkTikkyScale(target, { persist: true, source: 'voice' });
  return { nextScale, speechConfirmation };
}
