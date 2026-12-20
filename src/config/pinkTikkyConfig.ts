/**
 * Official Licensed Mascot Configuration — Pink Tikky (เสือน้อยพิ้งค์ ทิกกี้)
 * © 2026 Pink Tikky. All Rights Reserved. Licensed Mascot Character.
 */

export const PINK_TIKKY_COPYRIGHT_NOTICE =
  '© 2026 Pink Tikky. All Rights Reserved. Licensed Mascot Character.';

// ล็อกใช้ภาพต้นฉบับลิขสิทธิ์แท้ของแม่ทัพมายด์ 100%
export const OFFICIAL_PINK_TIKKY_IMAGE_PATH = '/assets/aistudio/727624_2aa3c822.jpg';

export type PinkTikkyAssetKind = 'official-card' | 'custom-image' | 'sprite-sheet' | 'lottie-json';

export interface PinkTikkyAssetConfig {
  kind: PinkTikkyAssetKind;
  src: string;
  spriteFrames?: number;
  spriteFps?: number;
  lottieName?: string;
}

export const DEFAULT_PINK_TIKKY_ASSET: PinkTikkyAssetConfig = {
  kind: 'official-card',
  src: OFFICIAL_PINK_TIKKY_IMAGE_PATH,
};

const PINK_TIKKY_ASSET_STORAGE_KEY = 'popsocial_pink_tikky_asset_v2_locked';

export function loadPinkTikkyAssetConfig(): PinkTikkyAssetConfig {
  if (typeof window === 'undefined') return DEFAULT_PINK_TIKKY_ASSET;
  try {
    // ล้างแคชเวอร์ชันเก่าที่อาจทำให้หน้าตาเพี้ยน
    window.localStorage.removeItem('popsocial_pink_tikky_asset_v1');
    const raw = window.localStorage.getItem(PINK_TIKKY_ASSET_STORAGE_KEY);
    if (!raw) return DEFAULT_PINK_TIKKY_ASSET;
    const parsed = JSON.parse(raw) as Partial<PinkTikkyAssetConfig>;
    if (parsed && typeof parsed.src === 'string' && parsed.src.trim().length > 0) {
      return {
        kind: parsed.kind || 'official-card',
        src: parsed.src,
        spriteFrames: parsed.spriteFrames,
        spriteFps: parsed.spriteFps,
        lottieName: parsed.lottieName,
      };
    }
  } catch {
    // Fallback to official licensed artwork
  }
  return DEFAULT_PINK_TIKKY_ASSET;
}

export function savePinkTikkyAssetConfig(config: PinkTikkyAssetConfig): PinkTikkyAssetConfig {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PINK_TIKKY_ASSET_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage errors
    }
  }
  return config;
}

export function resetPinkTikkyAssetConfig(): PinkTikkyAssetConfig {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(PINK_TIKKY_ASSET_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  return DEFAULT_PINK_TIKKY_ASSET;
}