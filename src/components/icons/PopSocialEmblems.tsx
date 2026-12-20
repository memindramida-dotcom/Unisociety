import React from 'react';
import type { KycVerificationStatus } from '../../types/popsocial';

/**
 * Refined champagne-gold sparkle mark for the PopSocial brand header.
 */
export const GoldSparkleMark: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="goldSparkleGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F6E29C" />
        <stop offset="50%" stopColor="#D4AF37" />
        <stop offset="100%" stopColor="#9E761F" />
      </linearGradient>
    </defs>
    <path
      d="M17.5 3L19.8 11.4L28 13.7L19.8 16L17.5 24.5L15.2 16L7 13.7L15.2 11.4L17.5 3Z"
      fill="url(#goldSparkleGrad)"
    />
    <path
      d="M7.5 2L8.5 5.4L11.8 6.4L8.5 7.4L7.5 10.8L6.5 7.4L3.2 6.4L6.5 5.4L7.5 2Z"
      fill="url(#goldSparkleGrad)"
      opacity="0.85"
    />
    <path
      d="M7.5 21L8.4 23.8L11.2 24.7L8.4 25.6L7.5 28.4L6.6 25.6L3.8 24.7L6.6 23.8L7.5 21Z"
      fill="url(#goldSparkleGrad)"
      opacity="0.72"
    />
  </svg>
);

/**
 * Verified / Pending KYC badge component — Step 2 ready.
 */
export const VerifiedKycBadge: React.FC<{
  status: KycVerificationStatus;
  className?: string;
}> = ({ status, className = 'w-5 h-5' }) => {
  if (status === 'verified') {
    return (
      <span
        className="inline-flex items-center justify-center shrink-0"
        title="ยืนยันตัวตนแล้ว (Verified)"
        aria-label="บัญชีที่ยืนยันตัวตนแล้ว"
      >
        <svg viewBox="0 0 24 24" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M12 2L14.5 4.1L17.7 3.9L18.9 6.9L21.7 8.5L21 11.7L22.5 14.5L20.1 16.7L19.9 19.9L16.7 20.6L14.5 22.8L12 21.5L9.5 22.8L7.3 20.6L4.1 19.9L3.9 16.7L1.5 14.5L3 11.7L2.3 8.5L5.1 6.9L6.3 3.9L9.5 4.1L12 2Z"
            fill="#1D9BF0"
          />
          <path
            d="M8.5 12.4L10.8 14.7L15.8 9.6"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center justify-center shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300"
      title="รอการยืนยันตัวตน (Pending KYC)"
    >
      Pending KYC
    </span>
  );
};

/**
 * Editorial stylized creator avatar for Ramida MoonChai with warm blush/gold aesthetic.
 * Automatically renders live `avatarUrl` when supplied in Step 2 (Pi Auth profile).
 */
export const CreatorAvatar: React.FC<{
  displayName: string;
  avatarUrl?: string;
  size?: 'sm' | 'lg';
}> = ({ displayName, avatarUrl, size = 'lg' }) => {
  const dim = size === 'lg' ? 'w-16 h-16 sm:w-20 sm:h-20 lg:w-22 lg:h-22' : 'w-11 h-11';
  const starDim = size === 'lg' ? 'w-5 h-5 -top-1 -right-1' : 'w-3.5 h-3.5 -top-0.5 -right-0.5';

  return (
    <div className="relative shrink-0">
      <div
        className={`${dim} rounded-full p-[3px] bg-gradient-to-br from-[#F3DC96] via-[#D4AF37] to-[#9B721D] shadow-md`}
      >
        <div className="w-full h-full rounded-full overflow-hidden bg-gradient-to-br from-[#FFE9EC] via-[#F9D8DE] to-[#F3E2BE] flex items-center justify-center relative">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <svg
              viewBox="0 0 100 100"
              className="w-full h-full"
              role="img"
              aria-label={`รูปโปรไฟล์ของ ${displayName}`}
            >
              <defs>
                <linearGradient id="avatarBg" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FDF2F4" />
                  <stop offset="55%" stopColor="#F5D9DE" />
                  <stop offset="100%" stopColor="#E6CE9D" />
                </linearGradient>
                <linearGradient id="capGrad" x1="15" y1="12" x2="80" y2="48" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#6B9AC4" />
                  <stop offset="100%" stopColor="#3B6289" />
                </linearGradient>
                <linearGradient id="hairGrad" x1="25" y1="30" x2="75" y2="95" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#4A2E2B" />
                  <stop offset="100%" stopColor="#261614" />
                </linearGradient>
                <linearGradient id="skinGrad" x1="35" y1="34" x2="65" y2="75" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FDE5D8" />
                  <stop offset="100%" stopColor="#F3C5B1" />
                </linearGradient>
              </defs>
              <rect width="100" height="100" fill="url(#avatarBg)" />
              {/* Soft halo glow */}
              <circle cx="50" cy="48" r="36" fill="#FFFFFF" opacity="0.45" />
              {/* Shoulders / Emerald cardigan */}
              <path
                d="M16 100 C20 79, 34 73, 50 73 C66 73, 80 79, 84 100 Z"
                fill="#0E4D34"
              />
              <path
                d="M36 74 L50 88 L64 74 C59 73, 41 73, 36 74 Z"
                fill="#FFF5F6"
              />
              {/* Hair back */}
              <path
                d="M24 54 C22 36, 33 22, 52 22 C72 22, 80 38, 78 62 C76 76, 72 86, 66 90 L32 90 C26 83, 25 69, 24 54 Z"
                fill="url(#hairGrad)"
              />
              {/* Face */}
              <ellipse cx="52" cy="52" rx="18" ry="21" fill="url(#skinGrad)" />
              {/* Warm blush cheeks */}
              <ellipse cx="42" cy="56" rx="4.2" ry="2.4" fill="#E88B98" opacity="0.38" />
              <ellipse cx="62" cy="56" rx="4.2" ry="2.4" fill="#E88B98" opacity="0.38" />
              {/* Friendly eyes */}
              <path d="M41 49 Q44.5 46.5 48 49" stroke="#2D1B18" strokeWidth="2.1" strokeLinecap="round" fill="none" />
              <path d="M56 49 Q59.5 46.5 63 49" stroke="#2D1B18" strokeWidth="2.1" strokeLinecap="round" fill="none" />
              <circle cx="44.5" cy="50.2" r="1.7" fill="#2D1B18" />
              <circle cx="59.5" cy="50.2" r="1.7" fill="#2D1B18" />
              {/* Warm smile */}
              <path
                d="M46.5 60.5 Q52 65.5 57.5 60.5"
                stroke="#B85662"
                strokeWidth="2.1"
                strokeLinecap="round"
                fill="none"
              />
              {/* Denim casual cap inspired by creator portrait */}
              <path
                d="M27 39 C30 22, 46 16, 64 21 C73 24, 78 31, 79 38 C64 33, 44 33, 27 39 Z"
                fill="url(#capGrad)"
              />
              <path
                d="M22 40 C37 33, 57 32, 74 37 C62 39, 39 41, 22 40 Z"
                fill="#2C4C6C"
              />
              {/* Gold hair pin / accent */}
              <circle cx="67" cy="40" r="2.2" fill="#D4AF37" />
            </svg>
          )}
        </div>
      </div>
      {/* Four-point champagne star accent on avatar frame */}
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={`absolute ${starDim} drop-shadow-sm`}
        aria-hidden="true"
      >
        <path
          d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z"
          fill="#D4AF37"
          stroke="#FFF8E1"
          strokeWidth="1"
        />
      </svg>
    </div>
  );
};

/**
 * Custom Hub Card Emblems matching the emerald + metallic gold visual identity
 */
export const FeedHubEmblem: React.FC<{ className?: string }> = ({ className = 'w-12 h-12 sm:w-14 sm:h-14' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="goldFeed" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F2D787" />
        <stop offset="50%" stopColor="#D4AF37" />
        <stop offset="100%" stopColor="#9C731D" />
      </linearGradient>
    </defs>
    {/* House roof & body */}
    <path
      d="M10 29L29 13L48 29"
      stroke="#0E4D34"
      strokeWidth="4.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M15 28V50C15 51.6569 16.3431 53 18 53H40C41.6569 53 43 51.6569 43 50V28"
      fill="#0E4D34"
      fillOpacity="0.14"
      stroke="#0E4D34"
      strokeWidth="3.2"
      strokeLinejoin="round"
    />
    {/* Door */}
    <path
      d="M25 53V39C25 37.3431 26.3431 36 28 36H30C31.6569 36 33 37.3431 33 39V53"
      fill="#0E4D34"
    />
    {/* Gold PopClips video card overlay */}
    <rect
      x="34"
      y="27"
      width="21"
      height="25"
      rx="5"
      fill="url(#goldFeed)"
      stroke="#FFF9E6"
      strokeWidth="2"
    />
    <path d="M42.5 34.5L49 38.5L42.5 42.5V34.5Z" fill="#0E4D34" />
    <rect x="38.5" y="45.5" width="12" height="2.4" rx="1.2" fill="#0E4D34" opacity="0.65" />
    {/* Gold sparkle */}
    <path d="M51 11L52.6 15.4L57 17L52.6 18.6L51 23L49.4 18.6L45 17L49.4 15.4L51 11Z" fill="url(#goldFeed)" />
  </svg>
);

export const ProfileHubEmblem: React.FC<{ className?: string }> = ({ className = 'w-12 h-12 sm:w-14 sm:h-14' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="goldProfile" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F5DC93" />
        <stop offset="50%" stopColor="#D4AF37" />
        <stop offset="100%" stopColor="#A0751C" />
      </linearGradient>
    </defs>
    {/* Gold-rimmed profile card */}
    <rect
      x="11"
      y="14"
      width="32"
      height="36"
      rx="7"
      fill="#FFF8EC"
      stroke="url(#goldProfile)"
      strokeWidth="3.2"
    />
    <circle cx="27" cy="28" r="6" fill="#0E4D34" />
    <path
      d="M17.5 42.5C19.5 37.5 23 35.5 27 35.5C31 35.5 34.5 37.5 36.5 42.5"
      stroke="#0E4D34"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    {/* Analytics bars */}
    <rect x="37" y="37" width="4.5" height="14" rx="2" fill="url(#goldProfile)" />
    <rect x="44" y="31" width="4.5" height="20" rx="2" fill="#0E4D34" />
    <rect x="51" y="25" width="4.5" height="26" rx="2" fill="url(#goldProfile)" />
    {/* Sparkle accent */}
    <path d="M51 10L52.3 13.7L56 15L52.3 16.3L51 20L49.7 16.3L46 15L49.7 13.7L51 10Z" fill="url(#goldProfile)" />
  </svg>
);

export const StudioHubEmblem: React.FC<{ className?: string }> = ({ className = 'w-12 h-12 sm:w-14 sm:h-14' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="goldStudio" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FCE7A2" />
        <stop offset="50%" stopColor="#DFB949" />
        <stop offset="100%" stopColor="#B28422" />
      </linearGradient>
    </defs>
    {/* Video editing frame */}
    <rect
      x="11"
      y="12"
      width="32"
      height="25"
      rx="6"
      fill="#0B3B28"
      stroke="url(#goldStudio)"
      strokeWidth="2.8"
    />
    <path d="M23.5 19.5L32.5 24.5L23.5 29.5V19.5Z" fill="url(#goldStudio)" />
    {/* Timeline scrubber */}
    <line x1="11" y1="45" x2="38" y2="45" stroke="url(#goldStudio)" strokeWidth="2.8" strokeLinecap="round" />
    <circle cx="24" cy="45" r="3.8" fill="#FCE7A2" stroke="#0B3B28" strokeWidth="1.5" />
    {/* AI badge circle */}
    <circle cx="46.5" cy="41.5" r="11.5" fill="#0A3322" stroke="url(#goldStudio)" strokeWidth="2.5" />
    <text
      x="46.5"
      y="45.5"
      textAnchor="middle"
      fill="#FCE7A2"
      fontSize="11.5"
      fontWeight="700"
      fontFamily="Noto Sans, sans-serif"
    >
      AI
    </text>
    {/* Sparkle */}
    <path d="M51 10L52.4 14.1L56.5 15.5L52.4 16.9L51 21L49.6 16.9L45.5 15.5L49.6 14.1L51 10Z" fill="#FCE7A2" />
  </svg>
);

export const ChatHubEmblem: React.FC<{ className?: string }> = ({ className = 'w-12 h-12 sm:w-14 sm:h-14' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="goldChat" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F5DC93" />
        <stop offset="50%" stopColor="#D4AF37" />
        <stop offset="100%" stopColor="#9C711A" />
      </linearGradient>
    </defs>
    {/* Back emerald bubble */}
    <path
      d="M27 32C27 25.3726 33.4919 20 41.5 20C49.5081 20 56 25.3726 56 32C56 35.1 54.57 37.93 52.23 40.06L54 47L46.7 43.4C45.06 43.8 43.31 44 41.5 44C33.4919 44 27 38.6274 27 32Z"
      fill="#0E4D34"
    />
    {/* Front ivory/gold speech bubble */}
    <path
      d="M8 26.5C8 19.0442 15.3873 13 24.5 13C33.6127 13 41 19.0442 41 26.5C41 33.9558 33.6127 40 24.5 40C22.4 40 20.38 39.68 18.52 39.09L10.5 43L12.6 35.85C9.74 33.46 8 30.15 8 26.5Z"
      fill="#FFF9EB"
      stroke="url(#goldChat)"
      strokeWidth="3.2"
      strokeLinejoin="round"
    />
    {/* Three crisp emerald message dots */}
    <circle cx="18.5" cy="26.5" r="2.3" fill="#0E4D34" />
    <circle cx="24.5" cy="26.5" r="2.3" fill="#0E4D34" />
    <circle cx="30.5" cy="26.5" r="2.3" fill="#0E4D34" />
    {/* Sparkle accent */}
    <path d="M51 11L52.3 14.7L56 16L52.3 17.3L51 21L49.7 17.3L46 16L49.7 14.7L51 11Z" fill="url(#goldChat)" />
  </svg>
);
