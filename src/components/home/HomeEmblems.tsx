import React from 'react';

/**
 * Metallic gold sculpted "U" emblem with orbital swoosh for UniSociety header.
 */
export const UniSocietyLogoMark: React.FC<{ className?: string }> = ({
  className = 'w-9 h-8',
}) => (
  <svg viewBox="0 0 48 40" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="uniGold" x1="4" y1="2" x2="44" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFF0B8" />
        <stop offset="45%" stopColor="#DEC06B" />
        <stop offset="100%" stopColor="#9E741E" />
      </linearGradient>
    </defs>
    {/* Orbital golden ribbon */}
    <path
      d="M5 24C4 16 14 10 26 11C37 12 45 17 43 23C41 29 31 33 19 32C11 31 6 28 5 24Z"
      stroke="url(#uniGold)"
      strokeWidth="2.2"
      strokeLinecap="round"
      opacity="0.88"
    />
    {/* Sculpted U body */}
    <path
      d="M14 7V21.5C14 27.2 18.2 31.2 24 31.2C29.8 31.2 34 27.2 34 21.5V7"
      stroke="url(#uniGold)"
      strokeWidth="5.2"
      strokeLinecap="round"
    />
    {/* Inner highlight accent */}
    <path
      d="M16.5 9V21C16.5 25.2 19.6 28.4 24 28.4C28.4 28.4 31.5 25.2 31.5 21V9"
      stroke="#FFF7D6"
      strokeWidth="1.2"
      strokeLinecap="round"
      opacity="0.65"
    />
    {/* Subtle metallic sparkles */}
    <circle cx="9.5" cy="12" r="1.5" fill="#FBE8A4" />
    <circle cx="40.5" cy="13.5" r="1.3" fill="#FBE8A4" />
    <path d="M36 4L37 6.8L39.8 7.8L37 8.8L36 11.6L35 8.8L32.2 7.8L35 6.8L36 4Z" fill="#FBE8A4" />
  </svg>
);

/**
 * Gold circular Accessibility person emblem for the UniSociety top header.
 */
export const HomeAccessibilityIcon: React.FC<{ className?: string }> = ({
  className = 'w-7 h-7',
}) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <circle cx="16" cy="16" r="14" stroke="#E5C56F" strokeWidth="2" />
    <circle cx="16" cy="9.5" r="2.2" fill="#E5C56F" />
    <path
      d="M9.5 13.5H22.5M16 13.5V19M16 19L12.8 24.5M16 19L19.2 24.5"
      stroke="#E5C56F"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Signature gold tapping hand icon displayed in the top-right corner of all 4 Pillar cards.
 */
export const TapHandGoldIcon: React.FC<{ className?: string }> = ({
  className = 'w-6 h-6 sm:w-7 sm:h-7',
}) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="tapGold" x1="6" y1="2" x2="26" y2="30" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F8E39A" />
        <stop offset="55%" stopColor="#D7B24B" />
        <stop offset="100%" stopColor="#A67E23" />
      </linearGradient>
    </defs>
    {/* Tap ripple arc around fingertip */}
    <path
      d="M11 9.5C9.8 8.3 9.8 6.2 11 5C12.2 3.8 14.3 3.8 15.5 5C16.7 6.2 16.7 8.3 15.5 9.5"
      stroke="#F3DA89"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    {/* Index finger + hand silhouette */}
    <path
      d="M13.2 7.2C12.2 7.2 11.4 8 11.4 9V17.4L9.7 15.9C8.9 15.2 7.7 15.3 7 16.1C6.4 16.8 6.5 17.9 7.1 18.6L11.8 24.4C12.9 25.8 14.6 26.6 16.4 26.6H20.1C23.1 26.6 25.5 24.2 25.5 21.2V16C25.5 14.9 24.6 14 23.5 14C22.8 14 22.2 14.3 21.8 14.9C21.5 13.8 20.6 13.1 19.5 13.1C18.8 13.1 18.1 13.4 17.7 14C17.4 13 16.5 12.3 15.4 12.3H15V9C15 8 14.2 7.2 13.2 7.2Z"
      fill="url(#tapGold)"
    />
  </svg>
);

/**
 * Pillar 1 Icon: PopSocial (Human-First Social & Live)
 * Play card + live broadcast signal + circular play + hearts + 3-dot speech bubble.
 */
export const PopSocialPillarIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24',
}) => (
  <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="p1Gold" x1="10" y1="8" x2="86" y2="88" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FBE8A4" />
        <stop offset="50%" stopColor="#DFBA52" />
        <stop offset="100%" stopColor="#AE8321" />
      </linearGradient>
    </defs>
    {/* Top-left video play card */}
    <rect x="12" y="13" width="32" height="24" rx="6" fill="url(#p1Gold)" />
    <path d="M24 20.5L32.5 25L24 29.5V20.5Z" fill="#0B4A35" />

    {/* Top-right live broadcast signal tower */}
    <circle cx="67" cy="23" r="3.4" fill="url(#p1Gold)" />
    <path d="M67 27V44" stroke="url(#p1Gold)" strokeWidth="2.8" strokeLinecap="round" />
    <path
      d="M61 18.5C58.6 21 58.6 25 61 27.5M73 18.5C75.4 21 75.4 25 73 27.5"
      stroke="url(#p1Gold)"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <path
      d="M56.5 14.5C52 19.2 52 26.8 56.5 31.5M77.5 14.5C82 19.2 82 26.8 77.5 31.5"
      stroke="url(#p1Gold)"
      strokeWidth="2.4"
      strokeLinecap="round"
    />

    {/* Center circular PopClips badge */}
    <circle cx="46" cy="48" r="15.5" fill="url(#p1Gold)" />
    <path d="M41.5 41.5L53 48L41.5 54.5V41.5Z" fill="#0B4A35" />

    {/* Hearts around cluster */}
    <path
      d="M23 58C23 58 14 52.5 14 47.4C14 44.7 16.2 42.8 18.7 42.8C20.4 42.8 22 43.8 23 45.2C24 43.8 25.6 42.8 27.3 42.8C29.8 42.8 32 44.7 32 47.4C32 52.5 23 58 23 58Z"
      fill="url(#p1Gold)"
    />
    <path
      d="M75.5 47.5C75.5 47.5 70 44.2 70 41.1C70 39.5 71.3 38.4 72.9 38.4C73.9 38.4 74.9 39 75.5 39.9C76.1 39 77.1 38.4 78.1 38.4C79.7 38.4 81 39.5 81 41.1C81 44.2 75.5 47.5 75.5 47.5Z"
      fill="url(#p1Gold)"
    />
    <path
      d="M41.5 78.5C41.5 78.5 35.5 74.8 35.5 71.3C35.5 69.5 37 68.2 38.7 68.2C39.9 68.2 40.9 68.9 41.5 69.9C42.1 68.9 43.1 68.2 44.3 68.2C46 68.2 47.5 69.5 47.5 71.3C47.5 74.8 41.5 78.5 41.5 78.5Z"
      fill="url(#p1Gold)"
    />

    {/* Bottom-right chat speech bubble with 3 emerald dots */}
    <path
      d="M52 57C52 54.2 54.2 52 57 52H79C81.8 52 84 54.2 84 57V69.5C84 72.3 81.8 74.5 79 74.5H75.5L78 82.5L68.5 74.5H57C54.2 74.5 52 72.3 52 69.5V57Z"
      fill="url(#p1Gold)"
    />
    <circle cx="61.5" cy="63.2" r="2.4" fill="#0B4A35" />
    <circle cx="68" cy="63.2" r="2.4" fill="#0B4A35" />
    <circle cx="74.5" cy="63.2" r="2.4" fill="#0B4A35" />
  </svg>
);

/**
 * Pillar 2 Icon: Pi Modern Trade Hub (Global Mall)
 * Multi-tier shopping mall architecture + foreground shopping bag.
 */
export const ModernTradePillarIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24',
}) => (
  <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="p2Gold" x1="12" y1="10" x2="86" y2="86" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FBE8A4" />
        <stop offset="50%" stopColor="#DFBA52" />
        <stop offset="100%" stopColor="#AE8321" />
      </linearGradient>
    </defs>
    {/* Top crown tier */}
    <rect x="37" y="13" width="22" height="7" rx="1.5" fill="url(#p2Gold)" />
    <rect x="32" y="22" width="32" height="10" rx="1.5" fill="url(#p2Gold)" />
    {/* Main mall facade */}
    <rect x="16" y="34" width="58" height="44" rx="2.5" fill="url(#p2Gold)" />
    {/* Window grid cutouts */}
    <g fill="#0A4733">
      <rect x="21" y="39" width="7" height="6" rx="0.8" />
      <rect x="31" y="39" width="7" height="6" rx="0.8" />
      <rect x="41" y="39" width="7" height="6" rx="0.8" />
      <rect x="51" y="39" width="7" height="6" rx="0.8" />
      <rect x="61" y="39" width="7" height="6" rx="0.8" />

      <rect x="21" y="48" width="7" height="6" rx="0.8" />
      <rect x="31" y="48" width="7" height="6" rx="0.8" />
      <rect x="41" y="48" width="7" height="6" rx="0.8" />
      <rect x="51" y="48" width="7" height="6" rx="0.8" />
      <rect x="61" y="48" width="7" height="6" rx="0.8" />

      <rect x="21" y="57" width="7" height="6" rx="0.8" />
      <rect x="31" y="57" width="7" height="6" rx="0.8" />
      {/* Grand mall entrance */}
      <rect x="41" y="59" width="14" height="19" rx="1.5" />
      <line x1="48" y1="59" x2="48" y2="78" stroke="url(#p2Gold)" strokeWidth="2" />
    </g>
    {/* Ground plinth */}
    <rect x="12" y="77" width="60" height="3.5" rx="1.5" fill="url(#p2Gold)" />

    {/* Foreground shopping bag (bottom-right) */}
    <path
      d="M65.5 54V50.5C65.5 46.9 68.4 44 72 44C75.6 44 78.5 46.9 78.5 50.5V54"
      stroke="url(#p2Gold)"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <path
      d="M59.5 54H84.5L87 81.5C87.2 83.2 85.8 84.5 84.2 84.5H59.8C58.2 84.5 56.8 83.2 57 81.5L59.5 54Z"
      fill="url(#p2Gold)"
      stroke="#0A4733"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    <circle cx="66.5" cy="60.5" r="2" fill="#0A4733" />
    <circle cx="77.5" cy="60.5" r="2" fill="#0A4733" />
  </svg>
);

/**
 * Pillar 3 Icon: PiLogis Hub (Global Logistics)
 * Wireframe globe + curved flight route + airplane + delivery truck.
 */
export const PiLogisPillarIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24',
}) => (
  <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="p3Gold" x1="10" y1="10" x2="86" y2="86" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FBE8A4" />
        <stop offset="50%" stopColor="#DFBA52" />
        <stop offset="100%" stopColor="#AE8321" />
      </linearGradient>
    </defs>
    {/* Wireframe globe */}
    <circle cx="44" cy="47" r="29" stroke="url(#p3Gold)" strokeWidth="2.8" />
    <ellipse cx="44" cy="47" rx="14.5" ry="29" stroke="url(#p3Gold)" strokeWidth="2.2" />
    <line x1="15.5" y1="47" x2="72.5" y2="47" stroke="url(#p3Gold)" strokeWidth="2.2" />
    <path d="M21 31C32 35.5 56 35.5 67 31" stroke="url(#p3Gold)" strokeWidth="2.1" />
    <path d="M21 63C32 58.5 56 58.5 67 63" stroke="url(#p3Gold)" strokeWidth="2.1" />

    {/* Curved dotted flight trajectory */}
    <path
      d="M27 25C37 37 46 50 56 61"
      stroke="#FFF4CC"
      strokeWidth="2.6"
      strokeDasharray="3.5 4"
      strokeLinecap="round"
    />

    {/* Airplane top-left */}
    <path
      d="M14 21L26 24.5L34.5 14L38 15.8L33 27L42 30.2L40.5 33.4L30.5 31.8L25.5 41L22.2 39.2L24.8 29.8L15 26.2L16.5 23.4L14 21Z"
      fill="url(#p3Gold)"
      stroke="#0A4733"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />

    {/* Delivery truck bottom-right */}
    <g>
      <rect
        x="47"
        y="59"
        width="25"
        height="19"
        rx="2.5"
        fill="url(#p3Gold)"
        stroke="#0A4733"
        strokeWidth="2"
      />
      <path
        d="M72 64.5H81.5L86 70.5V78H72V64.5Z"
        fill="url(#p3Gold)"
        stroke="#0A4733"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M74.5 67.5H79.8L82.5 71H74.5V67.5Z" fill="#0A4733" />
      <circle cx="56" cy="79.5" r="4.5" fill="url(#p3Gold)" stroke="#0A4733" strokeWidth="2.2" />
      <circle cx="78.5" cy="79.5" r="4.5" fill="url(#p3Gold)" stroke="#0A4733" strokeWidth="2.2" />
    </g>
  </svg>
);

/**
 * Pillar 4 Icon: Pi Pro & Asset Services (Pro Services & High-Value Assets)
 * Architectural villa/estate building + verified gold shield with checkmark.
 */
export const PiProAssetPillarIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24',
}) => (
  <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="p4Gold" x1="12" y1="10" x2="86" y2="86" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FBE8A4" />
        <stop offset="50%" stopColor="#DFBA52" />
        <stop offset="100%" stopColor="#AE8321" />
      </linearGradient>
    </defs>
    {/* Estate gable roof & wings */}
    <path
      d="M48 16L22 36V76H74V36L48 16Z"
      fill="url(#p4Gold)"
      stroke="#0A4733"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    {/* Left & right side roof extensions */}
    <path d="M14 40L24 31V76H14V40Z" fill="url(#p4Gold)" />
    <path d="M82 40L72 31V62H82V40Z" fill="url(#p4Gold)" />
    {/* Roof overhang highlight */}
    <path
      d="M21 36L48 15L75 36"
      stroke="#FFF4CC"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Architectural windows & central doorway */}
    <g fill="#0A4733">
      <circle cx="48" cy="31" r="3.4" />
      <rect x="31" y="42" width="8.5" height="9" rx="1" />
      <rect x="43.8" y="42" width="8.5" height="9" rx="1" />
      <rect x="56.5" y="42" width="8.5" height="9" rx="1" />

      <rect x="18" y="47" width="4.5" height="8" rx="0.8" />
      <rect x="18" y="60" width="4.5" height="8" rx="0.8" />

      <rect x="30" y="58" width="9" height="10" rx="1" />
      <rect x="43.5" y="57" width="11" height="19" rx="1.5" />
    </g>

    {/* Verified Asset Protection Shield (bottom-right) */}
    <path
      d="M71 48L85 53.5V65.5C85 75.5 78.6 82.4 71 86C63.4 82.4 57 75.5 57 65.5V53.5L71 48Z"
      fill="url(#p4Gold)"
      stroke="#0A4733"
      strokeWidth="2.6"
      strokeLinejoin="round"
    />
    <path
      d="M65.2 66.5L69.4 70.7L77.5 62"
      stroke="#0A4733"
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Sleek dark-emerald headset icon inside the raised gold AI Concierge medallion.
 */
export const AiConciergeHeadsetIcon: React.FC<{ className?: string }> = ({
  className = 'w-7 h-7 sm:w-8 sm:h-8',
}) => (
  <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
    <path
      d="M8.5 19.5V16.5C8.5 11.25 12.75 7 18 7C23.25 7 27.5 11.25 27.5 16.5V19.5"
      stroke="#102F24"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
    <rect x="6" y="17.5" width="4.5" height="8.5" rx="2.2" fill="#102F24" />
    <rect x="25.5" y="17.5" width="4.5" height="8.5" rx="2.2" fill="#102F24" />
    <path
      d="M27.5 24.5C27.5 27.8 24.8 30 21.2 30H18.8"
      stroke="#102F24"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <circle cx="17.5" cy="30" r="2.2" fill="#102F24" />
  </svg>
);
