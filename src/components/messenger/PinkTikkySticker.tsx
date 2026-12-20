import React from 'react';

export type PinkTikkyPose =
  | 'hi'
  | 'love'
  | 'laugh'
  | 'shy'
  | 'curious'
  | 'ok'
  | 'shop'
  | 'dance'
  | 'cheer'
  | 'sleep'
  | 'miss'
  | 'bye';

export interface PinkTikkyStickerMeta {
  pose: PinkTikkyPose;
  label: string;
}

export const PINK_TIKKY_AVATAR_URL = '/assets/pink-tikky/avatar_front.png';

const ANGLE_IMAGE_MAP = {
  front: '/assets/pink-tikky/front_0.png',
  frontRight: '/assets/pink-tikky/front_right_45.png',
  right: '/assets/pink-tikky/right_90.png',
  left: '/assets/pink-tikky/left_270.png',
  frontLeft: '/assets/pink-tikky/front_left_315.png',
} as const;

export const PINK_TIKKY_STICKERS: PinkTikkyStickerMeta[] = [
  { pose: 'hi', label: 'สวัสดีจ้า' },
  { pose: 'love', label: 'รักนะ' },
  { pose: 'laugh', label: 'ขำมาก' },
  { pose: 'shy', label: 'เขินจัง' },
  { pose: 'curious', label: 'สงสัย/มองดู' },
  { pose: 'ok', label: 'โอเคเลย' },
  { pose: 'shop', label: 'ช้อปปิ้ง' },
  { pose: 'dance', label: 'เต้นรำ' },
  { pose: 'cheer', label: 'สู้ๆ นะ' },
  { pose: 'sleep', label: 'ฝันดีนะ' },
  { pose: 'miss', label: 'คิดถึงจัง' },
  { pose: 'bye', label: 'บ๊ายบาย' },
];

export const ANIMATED_EMOJIS = [
  '❤️',
  '😂',
  '🔥',
  '🎉',
  '💗',
  '🐯',
  '😍',
  '😭',
  '👏',
  '✨',
  '🌸',
  '🍓',
] as const;

interface PoseConfig {
  image: string;
  imageAnim: string;
  imageFilter?: string;
  frameClass: string;
  topLeftBadge?: string;
  topRightBadge?: string;
  bottomRightBadge?: string;
  topRightAnim?: string;
  bottomRightAnim?: string;
  overlayTint?: string;
}

const POSE_CONFIGS: Record<PinkTikkyPose, PoseConfig> = {
  hi: {
    image: ANGLE_IMAGE_MAP.front,
    imageAnim: 'animate-tikky-wave',
    frameClass: 'bg-gradient-to-b from-[#FFF9FB] to-[#FFEAF2] border-[#F6C8DB]',
    topLeftBadge: '👋',
    topRightBadge: '✨',
    topRightAnim: 'animate-tikky-wave',
  },
  love: {
    image: ANGLE_IMAGE_MAP.frontRight,
    imageAnim: 'animate-tikky-pulse',
    frameClass:
      'bg-gradient-to-b from-[#FFF5FA] to-[#FFE0EE] border-[#FF85CE]/80 shadow-[0_6px_18px_rgba(255,133,206,0.28)]',
    topLeftBadge: '💛',
    topRightBadge: '💗',
    bottomRightBadge: '💖',
    topRightAnim: 'animate-tikky-float',
    bottomRightAnim: 'animate-tikky-pulse',
  },
  laugh: {
    image: ANGLE_IMAGE_MAP.frontLeft,
    imageAnim: 'animate-tikky-laugh',
    frameClass: 'bg-gradient-to-b from-[#FFFDF4] to-[#FFEAF0] border-[#F3C969]',
    topLeftBadge: '✨',
    topRightBadge: '😆',
    topRightAnim: 'animate-tikky-laugh',
  },
  shy: {
    image: ANGLE_IMAGE_MAP.right,
    imageAnim: 'animate-tikky-shy',
    frameClass: 'bg-gradient-to-b from-[#FFF5F8] to-[#FFDCE9] border-[#F6AFCB]',
    topLeftBadge: '🌸',
    topRightBadge: '🌸',
    bottomRightBadge: '💗',
    topRightAnim: 'animate-tikky-pulse',
    overlayTint: 'bg-[radial-gradient(circle_at_68%_48%,rgba(255,133,206,0.26),transparent_48%)]',
  },
  curious: {
    image: ANGLE_IMAGE_MAP.left,
    imageAnim: 'animate-tikky-curious',
    frameClass: 'bg-gradient-to-b from-[#F9FBFF] to-[#FFF0F6] border-[#D7C4E8]',
    topLeftBadge: '❓',
    topRightBadge: '✨',
    topRightAnim: 'animate-tikky-pulse',
  },
  ok: {
    image: ANGLE_IMAGE_MAP.front,
    imageAnim: 'animate-tikky-ok',
    frameClass: 'bg-gradient-to-b from-[#F4FFF9] to-[#FFEFF5] border-[#8DD3B4]',
    topRightBadge: 'OK! 👌',
    topRightAnim: 'animate-tikky-ok',
  },
  shop: {
    image: ANGLE_IMAGE_MAP.frontRight,
    imageAnim: 'animate-tikky-sway',
    frameClass:
      'bg-gradient-to-b from-[#FFFBF0] to-[#FFE8F1] border-[2.5px] border-[#D4AF37] shadow-[0_6px_18px_rgba(212,175,55,0.3)]',
    topLeftBadge: '✨',
    topRightBadge: '🛍️',
    bottomRightBadge: '✨',
    topRightAnim: 'animate-tikky-sway',
  },
  dance: {
    image: ANGLE_IMAGE_MAP.frontLeft,
    imageAnim: 'animate-tikky-dance',
    frameClass: 'bg-gradient-to-b from-[#FFF4FA] to-[#F4E8FF] border-[#E6A4D2]',
    topLeftBadge: '🎵',
    topRightBadge: '🎶',
    topRightAnim: 'animate-tikky-float',
  },
  cheer: {
    image: ANGLE_IMAGE_MAP.front,
    imageAnim: 'animate-tikky-cheer',
    frameClass:
      'bg-gradient-to-b from-[#FFFBE8] to-[#FFEAF2] border-[2px] border-[#D4AF37] shadow-[0_0_20px_rgba(246,216,126,0.5)]',
    topLeftBadge: '⭐',
    topRightBadge: '✨',
    bottomRightBadge: '⭐',
    topRightAnim: 'animate-tikky-pulse',
    overlayTint: 'bg-[radial-gradient(circle_at_50%_40%,rgba(246,216,126,0.28),transparent_62%)]',
  },
  sleep: {
    image: ANGLE_IMAGE_MAP.right,
    imageAnim: 'animate-tikky-shy',
    imageFilter: 'brightness(0.95) saturate(0.92) sepia(0.08)',
    frameClass: 'bg-gradient-to-b from-[#F2F0FF] to-[#FCE9F3] border-[#C9C1EB]',
    topRightBadge: 'Zzz 🌙',
    topRightAnim: 'animate-tikky-float',
    overlayTint: 'bg-gradient-to-t from-[#3E356B]/12 via-transparent to-[#FFF7E0]/18',
  },
  miss: {
    image: ANGLE_IMAGE_MAP.frontLeft,
    imageAnim: 'animate-tikky-pulse',
    frameClass:
      'bg-gradient-to-b from-[#FFF4F9] to-[#FFDBE9] border-[2px] border-[#FF85CE] shadow-[0_6px_16px_rgba(255,133,206,0.26)]',
    topLeftBadge: '✨',
    topRightBadge: '🥺💗',
    topRightAnim: 'animate-tikky-pulse',
  },
  bye: {
    image: ANGLE_IMAGE_MAP.front,
    imageAnim: 'animate-tikky-wave',
    frameClass: 'bg-gradient-to-b from-[#FFF6FA] to-[#FFE6F0] border-[#F2A6C9]',
    topLeftBadge: '👋',
    topRightBadge: '💖',
    topRightAnim: 'animate-tikky-float',
  },
};

const normalizePose = (pose: string): PinkTikkyPose => {
  if (pose in POSE_CONFIGS) return pose as PinkTikkyPose;
  if (pose === 'cry') return 'miss';
  if (pose === 'angry') return 'curious';
  if (pose === 'eat') return 'cheer';
  return 'hi';
};

interface PinkTikkyAvatarProps {
  size?: number;
  className?: string;
}

/**
 * Real cropped 0° FRONT face & upper-body avatar of Pink Tikky from the user's original 3D turnaround sheet.
 */
export const PinkTikkyAvatar: React.FC<PinkTikkyAvatarProps> = ({
  size = 44,
  className = '',
}) => {
  return (
    <img
      src={PINK_TIKKY_AVATAR_URL}
      alt="น้องพิงค์ ทิกกี้"
      width={size}
      height={size}
      draggable={false}
      className={`w-full h-full object-cover object-top rounded-full select-none ${className}`}
    />
  );
};

interface PinkTikkyStickerProps {
  pose: PinkTikkyPose | string;
  size?: number;
  className?: string;
}

/**
 * Real 3D Pink Tikky Sticker Renderer using the user's original turnaround angles
 * (0° FRONT, 45° FRONT-RIGHT, 90° RIGHT, 270° LEFT, 315° FRONT-LEFT)
 * paired with decorative accents and bespoke CSS motion per pose.
 */
export const PinkTikkySticker: React.FC<PinkTikkyStickerProps> = ({
  pose,
  size = 130,
  className = '',
}) => {
  const safePose = normalizePose(pose);
  const cfg = POSE_CONFIGS[safePose];
  const isCompact = size <= 76;

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative rounded-[22px] border overflow-hidden flex items-center justify-center select-none ${cfg.frameClass} ${className}`}
    >
      {/* Subtle pose lighting/atmosphere tint */}
      {cfg.overlayTint && (
        <div className={`absolute inset-0 pointer-events-none ${cfg.overlayTint}`} />
      )}

      {/* Real 3D Pink Tikky Cutout */}
      <img
        src={cfg.image}
        alt={`สติกเกอร์น้องพิงค์ ทิกกี้ ${safePose}`}
        draggable={false}
        style={cfg.imageFilter ? { filter: cfg.imageFilter } : undefined}
        className={`relative z-10 w-[90%] h-[90%] object-contain drop-shadow-[0_4px_8px_rgba(14,77,52,0.16)] ${cfg.imageAnim}`}
      />

      {/* Top-Left Accent */}
      {cfg.topLeftBadge && (
        <span
          className={`absolute z-20 pointer-events-none leading-none drop-shadow-xs ${
            isCompact ? 'top-1 left-1 text-[11px]' : 'top-1.5 left-2 text-[17px]'
          } ${cfg.topRightAnim || ''}`}
        >
          {cfg.topLeftBadge}
        </span>
      )}

      {/* Top-Right Emotion / Pill Badge */}
      {cfg.topRightBadge && (
        <span
          className={`absolute z-20 pointer-events-none leading-none font-extrabold drop-shadow-xs ${
            cfg.topRightBadge.length > 3
              ? isCompact
                ? 'top-1 right-1 px-1 py-0.5 rounded-full bg-white/90 text-[#0E4D34] text-[8px] border border-[#D4AF37]/70'
                : 'top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-white/95 text-[#0E4D34] text-[10px] border border-[#D4AF37]/80 shadow-xs'
              : isCompact
                ? 'top-1 right-1 text-[12px]'
                : 'top-1.5 right-2 text-[18px]'
          } ${cfg.topRightAnim || ''}`}
        >
          {cfg.topRightBadge}
        </span>
      )}

      {/* Bottom-Right Accent */}
      {cfg.bottomRightBadge && (
        <span
          className={`absolute z-20 pointer-events-none leading-none drop-shadow-xs ${
            isCompact ? 'bottom-1 right-1 text-[10px]' : 'bottom-1.5 right-2 text-[15px]'
          } ${cfg.bottomRightAnim || ''}`}
        >
          {cfg.bottomRightBadge}
        </span>
      )}
    </div>
  );
};
