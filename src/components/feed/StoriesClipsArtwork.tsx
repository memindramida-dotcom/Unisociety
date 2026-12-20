import React from 'react';
import type { StoryGradientId, VerticalSceneId } from './storiesAndClipsData';

export const STORY_GRADIENT_CLASSES: Record<StoryGradientId, string> = {
  'emerald-gold': 'bg-gradient-to-br from-[#1B4332] via-[#285E47] to-[#B68E27]',
  'pearl-rose': 'bg-gradient-to-br from-[#E498AC] via-[#D87D95] to-[#1B4332]',
  'sunset-amber': 'bg-gradient-to-br from-[#D4AF37] via-[#C87D55] to-[#1B4332]',
  'deep-forest': 'bg-gradient-to-br from-[#0F2C20] via-[#1B4332] to-[#3A755B]',
};

/**
 * High-craft 9:16 vertical visual scenes for Stories & PopClips (zero external broken links).
 */
export const VerticalSceneArtwork: React.FC<{
  sceneId: VerticalSceneId;
  className?: string;
}> = ({ sceneId, className = 'w-full h-full' }) => {
  if (sceneId === 'ari-latte-pour') {
    return (
      <svg viewBox="0 0 360 640" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="sc-latte-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FCE9EE" />
            <stop offset="50%" stopColor="#F3CFD8" />
            <stop offset="100%" stopColor="#D7A78B" />
          </linearGradient>
        </defs>
        <rect width="360" height="640" fill="url(#sc-latte-bg)" />
        <circle cx="290" cy="110" r="85" fill="#FFF8EE" opacity="0.55" />
        <ellipse cx="180" cy="490" rx="190" ry="120" fill="#FFF7F8" opacity="0.88" />
        <path d="M104 335 L256 335 L240 448 C236 474, 124 474, 120 448 Z" fill="#FFFDFC" stroke="#E5C8BF" strokeWidth="4" />
        <ellipse cx="180" cy="335" rx="76" ry="26" fill="#B87A44" stroke="#FFFDFC" strokeWidth="5" />
        <path d="M180 350 C162 340, 152 330, 160 322 C168 316, 176 322, 180 328 C184 322, 192 316, 200 322 C208 330, 198 340, 180 350 Z" fill="#FFF7EC" />
        <path d="M210 170 Q192 248 184 322" stroke="#FFF9F0" strokeWidth="10" strokeLinecap="round" fill="none" opacity="0.85" />
        <circle cx="96" cy="240" r="24" fill="#F09CB0" opacity="0.82" />
        <circle cx="122" cy="222" r="18" fill="#E87D96" opacity="0.85" />
        <circle cx="272" cy="250" r="6" fill="#D4AF37" opacity="0.65" />
      </svg>
    );
  }

  if (sceneId === 'chiangmai-mist-trail') {
    return (
      <svg viewBox="0 0 360 640" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="sc-cm-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#123426" />
            <stop offset="42%" stopColor="#2E6B53" />
            <stop offset="76%" stopColor="#E9C790" />
            <stop offset="100%" stopColor="#1B4332" />
          </linearGradient>
        </defs>
        <rect width="360" height="640" fill="url(#sc-cm-sky)" />
        <circle cx="235" cy="195" r="52" fill="#FFF0C2" opacity="0.9" />
        <circle cx="235" cy="195" r="90" fill="#FFF0C2" opacity="0.22" />
        <path d="M0 365 Q95 270 190 325 T360 305 L360 640 L0 640 Z" fill="#1F503B" />
        <path d="M0 435 Q125 360 250 420 T360 395 L360 640 L0 640 Z" fill="#123426" />
        <ellipse cx="140" cy="390" rx="170" ry="30" fill="#FFF8EB" opacity="0.34" />
        <ellipse cx="265" cy="438" rx="160" ry="26" fill="#FFF8EB" opacity="0.26" />
        <path d="M126 304 L132 256 L138 304 Z" fill="#E9C86C" />
      </svg>
    );
  }

  if (sceneId === 'botanical-gold-light') {
    return (
      <svg viewBox="0 0 360 640" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="sc-bot-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#183E2E" />
            <stop offset="52%" stopColor="#265A44" />
            <stop offset="100%" stopColor="#B89030" />
          </linearGradient>
        </defs>
        <rect width="360" height="640" fill="url(#sc-bot-bg)" />
        <circle cx="180" cy="240" r="128" fill="#FBE5A4" opacity="0.22" />
        <path d="M64 470 C64 250, 118 164, 180 164 C242 164, 296 250, 296 470 Z" fill="#112E22" fillOpacity="0.45" stroke="#E8C973" strokeWidth="4" />
        <line x1="180" y1="164" x2="180" y2="470" stroke="#E8C973" strokeWidth="2.5" opacity="0.7" />
        <path d="M132 470 V340 C132 302, 228 302, 228 340 V470 Z" fill="#FBE5A4" opacity="0.32" stroke="#F4D88A" strokeWidth="3" />
        <circle cx="88" cy="472" r="34" fill="#F2A4B6" opacity="0.8" />
        <circle cx="272" cy="484" r="38" fill="#F5BAC8" opacity="0.75" />
      </svg>
    );
  }

  if (sceneId === 'sunset-river-walk') {
    return (
      <svg viewBox="0 0 360 640" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="sc-sun-bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#EFAAC0" />
            <stop offset="46%" stopColor="#FADCB8" />
            <stop offset="72%" stopColor="#2B5E49" />
            <stop offset="100%" stopColor="#123225" />
          </linearGradient>
        </defs>
        <rect width="360" height="640" fill="url(#sc-sun-bg)" />
        <circle cx="180" cy="272" r="56" fill="#FFF7DE" opacity="0.92" />
        <path d="M0 356 Q120 330 220 352 T360 342 L360 640 L0 640 Z" fill="#183F2F" />
        <ellipse cx="180" cy="410" rx="120" ry="14" fill="#F4D688" opacity="0.52" />
        <ellipse cx="180" cy="452" rx="82" ry="9" fill="#FBE5A8" opacity="0.4" />
        <ellipse cx="180" cy="492" rx="48" ry="6" fill="#FFF2CA" opacity="0.3" />
      </svg>
    );
  }

  if (sceneId === 'matcha-craft-bar') {
    return (
      <svg viewBox="0 0 360 640" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="sc-mat-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1B4332" />
            <stop offset="55%" stopColor="#3B7A57" />
            <stop offset="100%" stopColor="#F5DCE2" />
          </linearGradient>
        </defs>
        <rect width="360" height="640" fill="url(#sc-mat-bg)" />
        <rect x="96" y="218" width="168" height="236" rx="34" fill="#FFF9F6" opacity="0.92" stroke="#E9D6C8" strokeWidth="4" />
        <path d="M100 320 L260 320 L254 426 C252 444, 108 444, 106 426 Z" fill="#FAF0E4" />
        <path d="M100 248 C145 262, 215 244, 260 256 L260 332 C210 342, 148 318, 100 334 Z" fill="#4E945F" />
        <rect x="132" y="268" width="32" height="32" rx="8" fill="#FFFFFF" opacity="0.35" transform="rotate(-10 148 284)" />
        <rect x="192" y="286" width="34" height="34" rx="8" fill="#FFFFFF" opacity="0.32" transform="rotate(14 209 303)" />
        <line x1="214" y1="142" x2="188" y2="392" stroke="#D4AF37" strokeWidth="8" strokeLinecap="round" />
      </svg>
    );
  }

  if (sceneId === 'bangkok-neon-stroll') {
    return (
      <svg viewBox="0 0 360 640" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="sc-bkk-bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0D221A" />
            <stop offset="55%" stopColor="#1A4131" />
            <stop offset="100%" stopColor="#2C2130" />
          </linearGradient>
        </defs>
        <rect width="360" height="640" fill="url(#sc-bkk-bg)" />
        <circle cx="88" cy="186" r="56" fill="#F29CB0" opacity="0.34" />
        <circle cx="268" cy="230" r="68" fill="#E8C25B" opacity="0.32" />
        <rect x="38" y="256" width="84" height="220" rx="8" fill="#132F24" stroke="#D4AF37" strokeWidth="2" opacity="0.85" />
        <rect x="234" y="220" width="90" height="260" rx="8" fill="#132F24" stroke="#F2A4B6" strokeWidth="2" opacity="0.85" />
        <path d="M98 640 L158 380 L202 380 L262 640 Z" fill="#0B1D16" />
        <line x1="180" y1="400" x2="180" y2="620" stroke="#F5DC8E" strokeWidth="4" strokeDasharray="16 14" opacity="0.7" />
        <circle cx="145" cy="316" r="14" fill="#F7DE93" opacity="0.85" />
        <circle cx="215" cy="298" r="12" fill="#F5A6B9" opacity="0.85" />
      </svg>
    );
  }

  if (sceneId === 'studio-color-grade') {
    return (
      <svg viewBox="0 0 360 640" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="sc-st-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#123124" />
            <stop offset="50%" stopColor="#265B45" />
            <stop offset="100%" stopColor="#E49EB0" />
          </linearGradient>
        </defs>
        <rect width="360" height="640" fill="url(#sc-st-bg)" />
        <rect x="36" y="128" width="288" height="270" rx="26" fill="#0C2118" fillOpacity="0.58" stroke="#D4AF37" strokeWidth="3" />
        <circle cx="180" cy="262" r="56" fill="#D4AF37" fillOpacity="0.22" stroke="#F5DC8E" strokeWidth="3" />
        <path d="M168 242 L202 262 L168 282 Z" fill="#F5DC8E" />
        <rect x="44" y="428" width="272" height="16" rx="8" fill="#FFFFFF" opacity="0.18" />
        <rect x="44" y="428" width="166" height="16" rx="8" fill="#D4AF37" />
        <rect x="44" y="460" width="212" height="12" rx="6" fill="#F2A7B8" opacity="0.72" />
      </svg>
    );
  }

  // acoustic-night-live
  return (
    <svg viewBox="0 0 360 640" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="sc-ac-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1B3D2E" />
          <stop offset="55%" stopColor="#2F5241" />
          <stop offset="100%" stopColor="#9D6C3A" />
        </linearGradient>
      </defs>
      <rect width="360" height="640" fill="url(#sc-ac-bg)" />
      <circle cx="180" cy="210" r="108" fill="#F8DDA0" opacity="0.24" />
      <ellipse cx="180" cy="378" rx="76" ry="96" fill="#C98A46" stroke="#F5DC8E" strokeWidth="4" />
      <circle cx="180" cy="356" r="28" fill="#173326" stroke="#F5DC8E" strokeWidth="3" />
      <rect x="168" y="138" width="24" height="156" rx="8" fill="#6F4622" />
      <line x1="174" y1="142" x2="174" y2="420" stroke="#FFF4D8" strokeWidth="1.5" opacity="0.7" />
      <line x1="180" y1="142" x2="180" y2="420" stroke="#FFF4D8" strokeWidth="1.5" opacity="0.7" />
      <line x1="186" y1="142" x2="186" y2="420" stroke="#FFF4D8" strokeWidth="1.5" opacity="0.7" />
    </svg>
  );
};
