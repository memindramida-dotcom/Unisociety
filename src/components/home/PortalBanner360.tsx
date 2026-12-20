import React, { useRef, useState } from 'react';
import { PORTAL_360_SLIDES } from '../../config/popsocialData';
import type { AppScreenId } from '../../types/popsocial';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAppLanguage } from '../../context/AppLanguageContext';

interface PortalBanner360Props {
  onEnterPortalSlide?: (target: AppScreenId) => void;
}

export const PortalBanner360: React.FC<PortalBanner360Props> = ({ onEnterPortalSlide }) => {
  const [activeSlide, setActiveSlide] = useState(0);
  const [panOffset, setPanOffset] = useState(0);
  const dragStartRef = useRef<number | null>(null);
  const { announce } = useAccessibility();
  const { t } = useAppLanguage();

  const slide = PORTAL_360_SLIDES[activeSlide];
  const localizedSlide = t.portalSlides[activeSlide] ?? {
    title: slide.title,
    subtitle: slide.subtitle,
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartRef.current = e.clientX;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current === null) return;
    const delta = e.clientX - dragStartRef.current;
    setPanOffset(Math.max(-36, Math.min(36, delta * 0.25)));
  };

  const handlePointerUp = () => {
    if (dragStartRef.current === null) return;
    if (panOffset < -18) {
      setActiveSlide((prev) => (prev + 1) % PORTAL_360_SLIDES.length);
    } else if (panOffset > 18) {
      setActiveSlide((prev) => (prev - 1 + PORTAL_360_SLIDES.length) % PORTAL_360_SLIDES.length);
    }
    dragStartRef.current = null;
    setPanOffset(0);
  };

  const handleSelectDot = (index: number) => {
    setActiveSlide(index);
    const nextLocalized = t.portalSlides[index] ?? PORTAL_360_SLIDES[index];
    announce(`${t.portalTitle}: ${nextLocalized.title}`);
  };

  return (
    <section
      aria-label="360° Immersive Portal"
      className="relative rounded-[20px] sm:rounded-[24px] overflow-hidden border-[2.5px] border-[#C49E48] shadow-[0_14px_30px_-14px_rgba(32,26,12,0.45)] select-none"
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onClick={() => {
          if (Math.abs(panOffset) < 4 && slide.targetScreen !== 'home' && onEnterPortalSlide) {
            onEnterPortalSlide(slide.targetScreen);
          }
        }}
        className="relative h-[186px] sm:h-[228px] lg:h-[260px] xl:h-[285px] w-full overflow-hidden cursor-grab active:cursor-grabbing"
        style={{
          background: `linear-gradient(180deg, ${slide.skyTop} 0%, ${slide.skyBottom} 58%, #34414B 100%)`,
        }}
      >
        {/* Curved Wrap-Around 360° Architectural Panoramic Scene */}
        <svg
          viewBox="0 0 960 320"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 w-full h-full transition-transform duration-300 ease-out"
          style={{ transform: `translateX(${panOffset}px) scale(1.04)` }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="portalSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={slide.skyTop} />
              <stop offset="65%" stopColor={slide.skyBottom} />
              <stop offset="100%" stopColor="#DCE8F2" />
            </linearGradient>
            <linearGradient id="portalFloor" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#46596A" />
              <stop offset="55%" stopColor="#2A3844" />
              <stop offset="100%" stopColor="#1D262E" />
            </linearGradient>
            <linearGradient id="leftRoom" x1="0" y1="0" x2="1" y2="0.4">
              <stop offset="0%" stopColor="#2E2119" />
              <stop offset="48%" stopColor="#7A5D44" />
              <stop offset="100%" stopColor="#D7C3AA" />
            </linearGradient>
            <linearGradient id="rightGallery" x1="0" y1="0" x2="1" y2="0.6">
              <stop offset="0%" stopColor="#86A7C5" />
              <stop offset="55%" stopColor="#DCE6EE" />
              <stop offset="100%" stopColor="#7C6D5E" />
            </linearGradient>
            <linearGradient id="greenTerrace" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6EA558" />
              <stop offset="100%" stopColor="#2B6744" />
            </linearGradient>
            <radialGradient id="portalVignette" cx="50%" cy="50%" r="65%">
              <stop offset="55%" stopColor="#000000" stopOpacity="0" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.85" />
            </radialGradient>
          </defs>

          {/* Panoramic sky dome */}
          <rect width="960" height="220" fill="url(#portalSky)" />
          {/* Soft sunlight clouds */}
          <ellipse cx="380" cy="66" rx="130" ry="26" fill="#FFFFFF" opacity="0.22" />
          <ellipse cx="620" cy="54" rx="150" ry="24" fill="#FFF9E6" opacity="0.2" />

          {/* Futuristic eco-city skyline center */}
          <g opacity="0.92">
            <rect x="424" y="66" width="22" height="114" rx="3" fill="#466B8A" />
            <rect x="448" y="42" width="28" height="138" rx="4" fill="#638EB0" />
            <rect x="454" y="52" width="6" height="115" fill="#B6D6EE" opacity="0.5" />
            <rect x="480" y="78" width="24" height="102" rx="3" fill="#4E738E" />
            <rect x="508" y="96" width="20" height="84" rx="3" fill="#5D849F" />
            <rect x="394" y="96" width="26" height="84" rx="3" fill="#5B7E96" />
          </g>

          {/* Curved modern pavilions & eco-park terraces */}
          <path
            d="M240 182 Q360 154 480 170 Q600 186 735 156 L735 236 L240 236 Z"
            fill="url(#greenTerrace)"
          />
          {/* Organic futuristic canopy left-center */}
          <path
            d="M270 156 Q335 112 406 146 Q350 152 270 156 Z"
            fill="#E7D9C1"
            stroke="#B6996A"
            strokeWidth="2"
          />
          <rect x="310" y="148" width="58" height="34" fill="#3B4D54" opacity="0.82" />
          {/* Organic futuristic canopy right-center */}
          <path
            d="M548 134 Q634 102 718 140 Q644 150 548 134 Z"
            fill="#EFE3CE"
            stroke="#BEA172"
            strokeWidth="2"
          />
          <rect x="580" y="138" width="76" height="36" fill="#3A5058" opacity="0.8" />

          {/* Sweeping reflective walkway floor */}
          <path
            d="M170 320 Q480 175 790 320 Z"
            fill="url(#portalFloor)"
          />
          <path
            d="M280 320 Q480 198 680 320"
            stroke={slide.accentColor}
            strokeOpacity="0.45"
            strokeWidth="3"
            fill="none"
          />

          {/* Left Curved 360° Interior Architectural Wing */}
          <g>
            <path
              d="M0 16 L248 64 Q264 160 246 254 L0 320 Z"
              fill="url(#leftRoom)"
            />
            {/* Warm wood wall panels & illuminated window */}
            <path d="M24 58 L212 90 L212 224 L24 252 Z" fill="#EFE4D2" opacity="0.86" />
            <path d="M84 82 L198 98 L198 188 L84 196 Z" fill="#C4D6E4" />
            {/* Desk / lounge silhouette */}
            <path d="M18 228 L168 206 L216 234 L62 276 Z" fill="#5D422E" />
            <ellipse cx="78" cy="198" rx="16" ry="22" fill="#3B6B3B" />
            <path
              d="M248 64 Q264 160 246 254"
              stroke="#FFFFFF"
              strokeOpacity="0.42"
              strokeWidth="2.5"
              fill="none"
            />
          </g>

          {/* Right Curved 360° Gallery Pavilion Wing */}
          <g>
            <path
              d="M960 16 L714 64 Q698 160 716 254 L960 320 Z"
              fill="url(#rightGallery)"
            />
            {/* Modern sculptural pavilion interior */}
            <path d="M746 112 L842 96 L878 192 L746 202 Z" fill="#F6F2EA" opacity="0.92" />
            <path d="M768 184 L896 164 L960 232 L768 242 Z" fill="#9E8C79" />
            <path d="M838 118 L866 190 L812 194 Z" fill="#61788C" opacity="0.72" />
            <path
              d="M714 64 Q698 160 716 254"
              stroke="#FFFFFF"
              strokeOpacity="0.45"
              strokeWidth="2.5"
              fill="none"
            />
          </g>

          {/* Subtle cinematic vignette */}
          <rect width="960" height="320" fill="url(#portalVignette)" opacity="0.18" />
        </svg>

        {/* Top gradient scrim for title contrast */}
        <div
          className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/55 via-black/20 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        {/* Bottom gradient scrim for pagination dots */}
        <div
          className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/55 via-black/15 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        {/* Top-Left Title */}
        <div className="absolute top-3 left-4 sm:top-4 sm:left-5 z-10 pointer-events-none">
          <h2 className="text-lg sm:text-2xl lg:text-[26px] font-bold tracking-tight text-[#F0D27D] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
            {t.portalTitle}
          </h2>
          <p className="hidden sm:block text-xs text-white/90 font-medium drop-shadow">
            {localizedSlide.title} — {localizedSlide.subtitle}
          </p>
        </div>

        {/* Center Metallic Gold 360° Emblem + Curved Orbit Arrow */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10 pt-2">
          <div className="flex flex-col items-center">
            <span className="text-[38px] sm:text-[48px] lg:text-[54px] font-extrabold leading-none tracking-tight text-[#F3D88B] drop-shadow-[0_3px_10px_rgba(0,0,0,0.68)] tabular-nums">
              360°
            </span>
            <svg
              viewBox="0 0 180 42"
              className="w-36 sm:w-44 lg:w-48 h-9 -mt-2.5 drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]"
              fill="none"
            >
              <defs>
                <linearGradient id="arrow360Gold" x1="12" y1="8" x2="168" y2="34" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FBF0C4" />
                  <stop offset="50%" stopColor="#DFB84B" />
                  <stop offset="100%" stopColor="#F5DB8A" />
                </linearGradient>
              </defs>
              <path
                d="M36 9C16 14 14 28 54 33C92 38 144 34 159 23C167 17 161 11 146 8"
                stroke="url(#arrow360Gold)"
                strokeWidth="4.2"
                strokeLinecap="round"
              />
              {/* Arrow head pointing right at bottom-center */}
              <path
                d="M84 25L99 34L83 41"
                fill="url(#arrow360Gold)"
              />
            </svg>
          </div>
        </div>

        {/* Bottom-Center 5 Interactive Pagination Dots */}
        <div
          className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 px-3 py-1 rounded-full bg-black/25 backdrop-blur-[2px]"
          role="tablist"
          aria-label="เลือกมุมมอง 360 องศา"
        >
          {PORTAL_360_SLIDES.map((item, idx) => {
            const isActive = idx === activeSlide;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`สไลด์ที่ ${idx + 1}: ${item.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectDot(idx);
                }}
                className={`rounded-full transition-all duration-200 cursor-pointer ${
                  isActive
                    ? 'w-2.5 h-2.5 bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)] scale-110'
                    : 'w-2 h-2 bg-[#7FA696]/80 hover:bg-white/80'
                }`}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
};
