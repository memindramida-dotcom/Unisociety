import React from 'react';
import type { FeedPost, LiveStreamer } from '../../types/feed';

/**
 * Glossy Champagne-Gold Speech Bubble + Play Icon matching 1000064388.jpg top-left logo.
 */
export const PopSocialGoldLogoIcon: React.FC<{ className?: string }> = ({
  className = 'w-10 h-10',
}) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <defs>
      <radialGradient id="popGoldOrb" cx="35%" cy="28%" r="72%">
        <stop offset="0%" stopColor="#FFF7D4" />
        <stop offset="45%" stopColor="#F0CB5A" />
        <stop offset="82%" stopColor="#D4AF37" />
        <stop offset="100%" stopColor="#A67C1E" />
      </radialGradient>
      <linearGradient id="popPlayFill" x1="22" y1="18" x2="46" y2="46" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#C98A16" />
        <stop offset="100%" stopColor="#8F5C0A" />
      </linearGradient>
    </defs>
    {/* Speech bubble orb silhouette */}
    <path
      d="M32 6C17.64 6 6 16.97 6 30.5C6 36.8 8.52 42.54 12.66 46.88L8.5 57L19.6 52.8C23.38 54.22 27.58 55 32 55C46.36 55 58 44.03 58 30.5C58 16.97 46.36 6 32 6Z"
      fill="url(#popGoldOrb)"
      stroke="#E6C255"
      strokeWidth="1.6"
    />
    {/* Glossy top-left sheen */}
    <ellipse cx="25" cy="18" rx="12" ry="6" fill="#FFFFFF" opacity="0.45" transform="rotate(-16 25 18)" />
    {/* Center play triangle */}
    <path
      d="M25.5 20.8C25.5 19.3 27.1 18.4 28.4 19.1L43.2 28.1C44.5 28.9 44.5 30.7 43.2 31.5L28.4 40.5C27.1 41.2 25.5 40.3 25.5 38.8V20.8Z"
      fill="url(#popPlayFill)"
    />
  </svg>
);

type AvatarVariant = LiveStreamer['avatarVariant'] | FeedPost['authorAvatar'];

const AVATAR_PALETTES: Record<
  AvatarVariant,
  { bg: [string, string]; shirt: string; hair: string; skin: string; glasses?: boolean; shortHair?: boolean }
> = {
  songkhun: {
    bg: ['#F7ECE3', '#E4D2C1'],
    shirt: '#EDE4D8',
    hair: '#2A1D18',
    skin: '#F9D8C8',
  },
  nene: {
    bg: ['#EAF0EE', '#CBD9D4'],
    shirt: '#23342E',
    hair: '#1E1B1A',
    skin: '#F4CEBC',
    glasses: true,
    shortHair: true,
  },
  pmark: {
    bg: ['#F7ECE6', '#E5D3C7'],
    shirt: '#5A4A3E',
    hair: '#4D3225',
    skin: '#FBDCCB',
  },
  somsai: {
    bg: ['#FBECEF', '#F3D6DC'],
    shirt: '#F3C7CE',
    hair: '#3E271E',
    skin: '#FCE0D1',
  },
  boss: {
    bg: ['#ECEFE8', '#D1D9CC'],
    shirt: '#3C4A3E',
    hair: '#1E1A18',
    skin: '#F0C7B2',
    shortHair: true,
  },
  milin: {
    bg: ['#F6EEF4', '#E4D2DF'],
    shirt: '#1B4332',
    hair: '#36231D',
    skin: '#FBE0D0',
  },
  tonnam: {
    bg: ['#EEF2F5', '#D2DCE4'],
    shirt: '#264653',
    hair: '#1F1C1A',
    skin: '#EFC6B0',
    shortHair: true,
  },
  khaohom: {
    bg: ['#F5EDE6', '#E0D1C3'],
    shirt: '#4A3B32',
    hair: '#3F281E',
    skin: '#FCDFD0',
  },
  ramida: {
    bg: ['#FDF2F4', '#F3D9DE'],
    shirt: '#1B4332',
    hair: '#3B231E',
    skin: '#FDE1D3',
  },
};

export const FeedPersonAvatar: React.FC<{
  variant: AvatarVariant;
  name: string;
  sizeClass?: string;
}> = ({ variant, name, sizeClass = 'w-12 h-12' }) => {
  const p = AVATAR_PALETTES[variant];

  return (
    <div className={`${sizeClass} rounded-full overflow-hidden shrink-0 bg-[#FDF2F4]`}>
      <svg viewBox="0 0 100 100" className="w-full h-full" role="img" aria-label={`รูปโปรไฟล์ ${name}`}>
        <defs>
          <linearGradient id={`av-${variant}`} x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={p.bg[0]} />
            <stop offset="100%" stopColor={p.bg[1]} />
          </linearGradient>
        </defs>
        <rect width="100" height="100" fill={`url(#av-${variant})`} />
        {/* Soft studio backdrop highlight */}
        <circle cx="50" cy="44" r="34" fill="#FFFFFF" opacity="0.35" />
        {/* Shoulders */}
        <path d="M14 100 C18 76, 33 70, 50 70 C67 70, 82 76, 86 100 Z" fill={p.shirt} />
        {/* Neck */}
        <rect x="43" y="61" width="14" height="13" rx="6" fill={p.skin} />
        {/* Hair Back */}
        {p.shortHair ? (
          <path
            d="M28 45 C28 24, 38 17, 50 17 C62 17, 72 24, 72 45 C70 36, 63 31, 50 31 C37 31, 30 36, 28 45 Z"
            fill={p.hair}
          />
        ) : (
          <path
            d="M23 54 C22 30, 32 18, 50 18 C68 18, 78 30, 77 54 C76 74, 72 86, 66 90 L34 90 C28 86, 24 74, 23 54 Z"
            fill={p.hair}
          />
        )}
        {/* Face */}
        <ellipse cx="50" cy="48" rx="17.5" ry="20.5" fill={p.skin} />
        {/* Front Hair Framing */}
        {p.shortHair ? (
          <path d="M32 39 C35 25, 65 23, 68 38 C60 31, 41 31, 32 39 Z" fill={p.hair} />
        ) : (
          <path
            d="M31 44 C33 27, 45 23, 52 27 C59 23, 68 29, 69 44 C64 34, 56 32, 50 33 C43 32, 36 35, 31 44 Z"
            fill={p.hair}
          />
        )}
        {/* Warm cheeks */}
        <ellipse cx="40" cy="53" rx="3.8" ry="2" fill="#E88B98" opacity="0.34" />
        <ellipse cx="60" cy="53" rx="3.8" ry="2" fill="#E88B98" opacity="0.34" />
        {/* Eyes */}
        <circle cx="43" cy="47" r="2" fill="#231815" />
        <circle cx="57" cy="47" r="2" fill="#231815" />
        {/* Optional glasses */}
        {p.glasses && (
          <g stroke="#2F2A26" strokeWidth="1.6" fill="none">
            <rect x="36.5" y="42.5" width="12" height="9" rx="3" />
            <rect x="51.5" y="42.5" width="12" height="9" rx="3" />
            <line x1="48.5" y1="47" x2="51.5" y2="47" />
          </g>
        )}
        {/* Friendly smile */}
        <path
          d="M44.5 57.5 Q50 61.5 55.5 57.5"
          stroke="#B55C66"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
        />
      </svg>
    </div>
  );
};

/**
 * Editorial Bespoke Post Media Scenes (Zero broken images, ultra-crisp at any DPI)
 */
export const FeedPostSceneArtwork: React.FC<{
  scene: NonNullable<FeedPost['mediaScene']>;
  isPlaying?: boolean;
}> = ({ scene, isPlaying = false }) => {
  if (scene === 'ari-cafe') {
    return (
      <svg
        viewBox="0 0 720 420"
        className="w-full h-full object-cover"
        role="img"
        aria-label="ภาพแก้วลาเต้อาร์ต ครัวซองต์ และแจกันดอกกุหลาบในคาเฟ่โทนชมพูพาสเทลย่านอารีย์"
      >
        <defs>
          <linearGradient id="cafeWall" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FCEEF1" />
            <stop offset="55%" stopColor="#F7DDE3" />
            <stop offset="100%" stopColor="#EFD2D9" />
          </linearGradient>
          <linearGradient id="cafeTable" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FDF6F7" />
            <stop offset="100%" stopColor="#F1D6DC" />
          </linearGradient>
          <linearGradient id="latteFoam" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#D79E68" />
            <stop offset="100%" stopColor="#AE713C" />
          </linearGradient>
          <linearGradient id="croissantGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#E6A454" />
            <stop offset="55%" stopColor="#C4782B" />
            <stop offset="100%" stopColor="#8E4E16" />
          </linearGradient>
        </defs>
        {/* Sunlit pastel cafe interior */}
        <rect width="720" height="420" fill="url(#cafeWall)" />
        {/* Large sunlit window right */}
        <rect x="490" y="18" width="205" height="210" rx="8" fill="#FFFDFB" opacity="0.88" />
        <line x1="592" y1="18" x2="592" y2="228" stroke="#E5C8CF" strokeWidth="6" />
        <line x1="490" y1="120" x2="695" y2="120" stroke="#E5C8CF" strokeWidth="6" />
        {/* Soft greenery outside window */}
        <circle cx="540" cy="84" r="36" fill="#6D9B6E" opacity="0.35" />
        <circle cx="645" cy="96" r="42" fill="#4E8357" opacity="0.32" />

        {/* Pastel pink wainscoted counter left */}
        <rect x="0" y="150" width="295" height="175" fill="#F2CFD8" />
        <rect x="0" y="144" width="302" height="14" rx="4" fill="#FFF9FA" />
        <rect x="20" y="176" width="76" height="110" rx="6" fill="none" stroke="#E2B4C0" strokeWidth="4" />
        <rect x="112" y="176" width="76" height="110" rx="6" fill="none" stroke="#E2B4C0" strokeWidth="4" />
        <rect x="204" y="176" width="76" height="110" rx="6" fill="none" stroke="#E2B4C0" strokeWidth="4" />

        {/* Potted fiddle-leaf fig plant */}
        <path d="M342 270 L358 175 L372 270 Z" fill="#1B4332" opacity="0.25" />
        <ellipse cx="342" cy="148" rx="34" ry="20" fill="#2D6A4F" transform="rotate(-24 342 148)" />
        <ellipse cx="384" cy="138" rx="36" ry="20" fill="#1B4332" transform="rotate(20 384 138)" />
        <ellipse cx="362" cy="112" rx="28" ry="18" fill="#40916C" />
        <rect x="336" y="218" width="54" height="58" rx="10" fill="#E9D6CA" />

        {/* Soft cafe chairs background right */}
        <ellipse cx="566" cy="242" rx="54" ry="20" fill="#FFF8F9" stroke="#E3C4CB" strokeWidth="3" />
        <path d="M510 218 C504 176, 540 166, 548 216" fill="#E8BEC8" />
        <path d="M598 214 C606 172, 642 178, 636 226" fill="#E8BEC8" />

        {/* Foreground marble-blush round cafe table */}
        <ellipse cx="370" cy="400" rx="320" ry="125" fill="url(#cafeTable)" stroke="#FFFFFF" strokeWidth="5" />

        {/* Glass vase with pink roses (right-center) */}
        <path d="M446 276 L494 276 L488 340 C486 350, 454 350, 452 340 Z" fill="#FFFFFF" opacity="0.72" stroke="#E4C8CE" strokeWidth="2.5" />
        <path d="M452 308 L488 308 L485 338 C484 345, 456 345, 455 338 Z" fill="#D4AF37" opacity="0.16" />
        <line x1="466" y1="276" x2="454" y2="236" stroke="#2D6A4F" strokeWidth="3.5" />
        <line x1="472" y1="276" x2="478" y2="232" stroke="#1B4332" strokeWidth="3.5" />
        <line x1="478" y1="276" x2="496" y2="244" stroke="#40916C" strokeWidth="3.5" />
        <circle cx="450" cy="236" r="18" fill="#F29EB0" />
        <circle cx="450" cy="236" r="9" fill="#FAD2DB" />
        <circle cx="478" cy="226" r="20" fill="#E98299" />
        <circle cx="478" cy="226" r="10" fill="#F8C2CE" />
        <circle cx="498" cy="246" r="16" fill="#F4AEBD" />
        <circle cx="498" cy="246" r="7" fill="#FDE1E7" />

        {/* Flaky Croissant on ceramic plate (left-center) */}
        <ellipse cx="242" cy="368" rx="92" ry="30" fill="#FFFDFB" stroke="#E8D2C6" strokeWidth="3" />
        <path
          d="M174 366 C188 318, 224 300, 260 314 C290 326, 308 354, 304 370 C282 378, 212 380, 174 366 Z"
          fill="url(#croissantGrad)"
        />
        <path d="M210 316 C220 338, 222 358, 216 374" stroke="#F6CB88" strokeWidth="3.5" strokeLinecap="round" opacity="0.72" />
        <path d="M244 312 C252 336, 254 358, 248 375" stroke="#F6CB88" strokeWidth="3.5" strokeLinecap="round" opacity="0.72" />
        <path d="M276 326 C282 344, 282 360, 276 372" stroke="#F6CB88" strokeWidth="3" strokeLinecap="round" opacity="0.65" />

        {/* Latte Art Cup & Saucer (center focal point) */}
        <ellipse cx="384" cy="382" rx="88" ry="26" fill="#FFFDFB" stroke="#E5CBBF" strokeWidth="3" />
        {/* Cup handle */}
        <path d="M446 318 C472 318, 474 356, 442 360" fill="none" stroke="#F7ECE8" strokeWidth="9" strokeLinecap="round" />
        {/* Cup body */}
        <path d="M316 310 L452 310 L440 368 C436 384, 332 384, 328 368 Z" fill="#FFFDFC" stroke="#EAD5CC" strokeWidth="2.5" />
        {/* Latte surface */}
        <ellipse cx="384" cy="310" rx="66" ry="22" fill="url(#latteFoam)" stroke="#FFFDFC" strokeWidth="4" />
        {/* Rosetta heart latte art */}
        <path
          d="M384 324 C368 316, 358 308, 366 301 C372 296, 380 301, 384 306 C388 301, 396 296, 402 301 C410 308, 400 316, 384 324 Z"
          fill="#FFF8EE"
        />
        <path d="M384 296 C374 294, 370 298, 384 303 C398 298, 394 294, 384 296 Z" fill="#FFF8EE" opacity="0.88" />
        {/* Subtle gold table sunlight sparkle */}
        <circle cx="312" cy="282" r="4" fill="#D4AF37" opacity="0.4" />
        <circle cx="526" cy="272" r="3" fill="#D4AF37" opacity="0.35" />
      </svg>
    );
  }

  if (scene === 'doi-suthep-clip') {
    return (
      <svg
        viewBox="0 0 720 420"
        className="w-full h-full object-cover"
        role="img"
        aria-label="คลิปวิดีโอบรรยากาศหมอกยามเช้าและภูเขาเชียงใหม่"
      >
        <defs>
          <linearGradient id="cmSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1B4332" />
            <stop offset="48%" stopColor="#3B7A62" />
            <stop offset="100%" stopColor="#F5D9A6" />
          </linearGradient>
        </defs>
        <rect width="720" height="420" fill="url(#cmSky)" />
        {/* Warm sunrise sun */}
        <circle cx="520" cy="148" r="54" fill="#FBE4A8" opacity="0.88" />
        <circle
          cx="520"
          cy="148"
          r="88"
          fill="#FBE4A8"
          opacity="0.22"
          className={isPlaying ? 'animate-pulse' : ''}
        />
        {/* Layered Chiang Mai mountains */}
        <path d="M0 265 Q140 165 290 230 T590 190 L720 240 L720 420 L0 420 Z" fill="#225740" />
        <path d="M0 305 Q190 215 375 278 T720 250 L720 420 L0 420 Z" fill="#163C2B" />
        {/* Soft morning mist ribbons */}
        <ellipse
          cx="220"
          cy="274"
          rx="210"
          ry="26"
          fill="#FFF7EC"
          opacity="0.34"
          className={isPlaying ? 'animate-pulse' : ''}
        />
        <ellipse cx="515" cy="296" rx="230" ry="30" fill="#FFF7EC" opacity="0.28" />
        {/* Golden pagoda silhouette on ridge */}
        <path d="M210 218 L216 176 L222 218 Z" fill="#E8C66A" />
        <rect x="204" y="218" width="24" height="10" rx="2" fill="#D4AF37" />
        {/* Subtle motion indicator waves when playing */}
        {isPlaying && (
          <g opacity="0.55" className="animate-pulse">
            <circle cx="520" cy="148" r="115" stroke="#F8E4A8" strokeWidth="2" fill="none" />
            <circle cx="520" cy="148" r="142" stroke="#F8E4A8" strokeWidth="1.5" fill="none" opacity="0.6" />
          </g>
        )}
      </svg>
    );
  }

  if (scene === 'thai-ai-pavilion') {
    return (
      <svg
        viewBox="0 0 720 420"
        className="w-full h-full object-cover"
        role="img"
        aria-label="ภาพสถาปัตยกรรมเรือนกระจกพฤกษศาสตร์สีเขียวมรกตและทองแชมเปญที่สร้างโดย AI"
      >
        <defs>
          <linearGradient id="aiBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FDF2F4" />
            <stop offset="50%" stopColor="#F5DCE2" />
            <stop offset="100%" stopColor="#DFECE4" />
          </linearGradient>
          <linearGradient id="aiGold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F5DC93" />
            <stop offset="50%" stopColor="#D4AF37" />
            <stop offset="100%" stopColor="#9C731D" />
          </linearGradient>
        </defs>
        <rect width="720" height="420" fill="url(#aiBg)" />
        {/* Luminous golden halo */}
        <circle cx="360" cy="186" r="142" fill="#FFF8E3" opacity="0.65" />
        {/* Botanical glass dome pavilion */}
        <path
          d="M170 300 C170 155, 250 90, 360 90 C470 90, 550 155, 550 300 Z"
          fill="#1B4332"
          fillOpacity="0.16"
          stroke="url(#aiGold)"
          strokeWidth="5"
        />
        <path d="M235 300 C235 168, 290 94, 360 94 C430 94, 485 168, 485 300" fill="none" stroke="url(#aiGold)" strokeWidth="3" />
        <line x1="360" y1="90" x2="360" y2="300" stroke="url(#aiGold)" strokeWidth="3" />
        {/* Thai-inspired gilded roof spire */}
        <path d="M360 44 L374 92 L346 92 Z" fill="url(#aiGold)" />
        {/* Emerald botanical arch doorway */}
        <path d="M312 300 V218 C312 188, 408 188, 408 218 V300 Z" fill="#1B4332" stroke="url(#aiGold)" strokeWidth="4" />
        <path d="M332 300 V226 C332 206, 388 206, 388 226 V300 Z" fill="#FBE8B0" opacity="0.88" />
        {/* Reflective garden pool & pastel blossoms */}
        <rect x="0" y="300" width="720" height="120" fill="#1B4332" />
        <ellipse cx="360" cy="360" rx="220" ry="38" fill="#2D6A4F" />
        <ellipse cx="360" cy="360" rx="140" ry="18" fill="#F5DC93" opacity="0.32" />
        {/* Foreground rose petals */}
        <circle cx="110" cy="312" r="28" fill="#F29EB0" />
        <circle cx="152" cy="326" r="22" fill="#FAD2DB" />
        <circle cx="606" cy="316" r="28" fill="#F29EB0" />
        <circle cx="566" cy="330" r="20" fill="#FAD2DB" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 720 420"
      className="w-full h-full object-cover"
      role="img"
      aria-label="ภาพบรรยากาศแสงเย็นริมน้ำอันอบอุ่นของชุมชน PopSocial"
    >
      <defs>
        <linearGradient id="sunBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F5D3DC" />
          <stop offset="52%" stopColor="#FBE5C8" />
          <stop offset="100%" stopColor="#214E3B" />
        </linearGradient>
      </defs>
      <rect width="720" height="420" fill="url(#sunBg)" />
      <circle cx="360" cy="215" r="68" fill="#FFF7DE" opacity="0.9" />
      <path d="M0 260 Q180 235 360 255 T720 248 L720 420 L0 420 Z" fill="#1B4332" />
      <ellipse cx="360" cy="310" rx="160" ry="18" fill="#E8C66A" opacity="0.45" />
      <ellipse cx="360" cy="348" rx="95" ry="10" fill="#FBE5B0" opacity="0.32" />
    </svg>
  );
};
