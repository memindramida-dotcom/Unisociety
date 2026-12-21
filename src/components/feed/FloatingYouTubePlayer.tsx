import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ExternalLink,
  Loader2,
  Maximize2,
  Music2,
  Pause,
  Play,
  X,
} from 'lucide-react';
import { useFloatingYouTube } from '../../context/FloatingYouTubeContext';
import { toYouTubeEmbedUrl } from '../../utils/youtubeResolver';

const YouTubeBadgeIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className={`${className} shrink-0`}
    fill="none"
  >
    <rect x="2" y="5" width="20" height="14" rx="4" fill="#FF0000" />
    <path d="M10 9.2L15.4 12L10 14.8V9.2Z" fill="#FFFFFF" />
  </svg>
);

/**
 * Global 2-Mode In-App Floating YouTube Player:
 * - Sticky Mini-Bar (default on mobile, sits cleanly above BottomNav without covering feed posts)
 * - Floating PiP Box (compact corner video window; user can still scroll & browse feed underneath)
 *
 * Uses ONE persistent YouTube <iframe> across both modes so minimizing/expanding never reloads
 * or interrupts playback, and closing (X) leaves the user at their exact feed scroll position.
 */
export const FloatingYouTubePlayer: React.FC = () => {
  const {
    activeTrack,
    embedUrl,
    watchUrl,
    resolvedTitle,
    resolvedThumbnailUrl,
    isResolving,
    embedUnavailable,
    mode,
    isPlaying,
    isBuffering,
    iframeRef,
    togglePlay,
    setMode,
    closePlayer,
    handleIframeLoad,
    prepareSafeExternalOpen,
  } = useFloatingYouTube();

  const [thumbFailed, setThumbFailed] = useState(false);

  useEffect(() => {
    setThumbFailed(false);
  }, [activeTrack?.id, resolvedThumbnailUrl]);

  if (!activeTrack) return null;

  const isPip = mode === 'pip';
  const displayTitle = activeTrack.title || resolvedTitle || 'YouTube Music';
  const displayArtist = activeTrack.artist || 'YouTube';
  const thumbSrc = !thumbFailed ? resolvedThumbnailUrl || activeTrack.artworkUrl : undefined;
  const effectiveEmbedUrl =
    embedUrl || toYouTubeEmbedUrl(activeTrack.youtubeVideoId || activeTrack.youtubeUrl);
  const hasEmbeddablePlayer = Boolean(effectiveEmbedUrl && !embedUnavailable);

  const statusLine = isResolving
    ? 'กำลังค้นหาวิดีโอบน YouTube...'
    : embedUnavailable
      ? 'ไม่สามารถฝังวิดีโอนี้ในแอปได้'
      : isBuffering && isPlaying
        ? `${displayArtist} · กำลังเชื่อมต่อ YouTube`
        : isPlaying
          ? `${displayArtist} · กำลังเล่น`
          : `${displayArtist} · หยุดชั่วคราว`;

  const handleCloseClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.blur();
    closePlayer();
  };

  return (
    <aside
      role="region"
      aria-label={`ตัวเล่นเพลง YouTube ในแอป: ${displayTitle}`}
      onClick={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className={`fixed z-[130] pointer-events-auto transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isPip
          ? 'bottom-[calc(68px+env(safe-area-inset-bottom,0px)+8px)] right-2.5 w-[min(calc(100vw-20px),340px)] lg:bottom-5 lg:right-5 lg:w-[360px]'
          : 'bottom-[calc(64px+env(safe-area-inset-bottom,0px)+8px)] inset-x-2.5 sm:left-auto sm:right-4 sm:w-[380px] lg:bottom-5 lg:right-5 lg:w-[380px]'
      }`}
    >
      <div className="relative overflow-hidden rounded-2xl bg-[#143326]/96 backdrop-blur-md border border-[#D4AF37]/65 text-white shadow-[0_14px_38px_-10px_rgba(11,30,22,0.72)]">
        {/* TOP HEADER FOR FLOATING PIP MODE */}
        {isPip && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/12 bg-[#10291E]/95">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <YouTubeBadgeIcon className="w-4 h-4" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[#F8E7B5] truncate leading-tight">
                  {displayTitle}
                </p>
                <p className="text-[11px] text-white/75 truncate leading-tight">
                  {displayArtist}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {watchUrl && (
                <a
                  href={watchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={prepareSafeExternalOpen}
                  aria-label={`เปิดเพลง ${displayTitle} บนแอป YouTube`}
                  title="เปิดในแอป YouTube"
                  className="min-w-[36px] min-h-[36px] rounded-xl text-white/80 hover:text-white hover:bg-white/12 flex items-center justify-center transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setMode('mini')}
                aria-label="ย่อเป็นแถบมินิ"
                title="ย่อเป็นแถบมินิ"
                className="min-w-[36px] min-h-[36px] rounded-xl text-white/85 hover:text-[#F8E7B5] hover:bg-white/12 flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}
                onClick={handleCloseClick}
                aria-label="ปิดตัวเล่น YouTube"
                title="ปิด"
                className="min-w-[36px] min-h-[36px] rounded-xl text-white/85 hover:text-white hover:bg-rose-500/30 flex items-center justify-center cursor-pointer transition-colors touch-manipulation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* PERSISTENT YOUTUBE IFRAME SLOT (Never unmounts when switching Mini-Bar <-> PiP Box) */}
        {hasEmbeddablePlayer && effectiveEmbedUrl && (
          <div
            className={
              isPip
                ? 'relative w-full aspect-video bg-black overflow-hidden'
                : 'absolute top-0 left-0 w-[200px] h-[112px] opacity-0 pointer-events-none overflow-hidden -z-10'
            }
            aria-hidden={!isPip}
          >
            <iframe
              key={effectiveEmbedUrl}
              ref={iframeRef}
              src={effectiveEmbedUrl}
              onLoad={handleIframeLoad}
              title={`เล่นเพลง ${displayTitle} บน YouTube`}
              className="w-full h-full border-0 block"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        )}

        {/* PIP MODE RESOLVING OR SAFE FALLBACK BODY */}
        {isPip && !hasEmbeddablePlayer && (
          <div className="px-4 py-5 bg-[#0E241B] flex flex-col items-center justify-center text-center gap-3">
            {isResolving ? (
              <>
                <Loader2 className="w-6 h-6 text-[#F5DC8E] animate-spin" />
                <p className="text-xs font-medium text-white/85">
                  กำลังเชื่อมต่อเพลงเต็มจาก YouTube...
                </p>
              </>
            ) : (
              <>
                <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center">
                  <YouTubeBadgeIcon className="w-6 h-6" />
                </div>
                <div className="space-y-1 max-w-[260px]">
                  <p className="text-xs font-bold text-[#F8E7B5]">
                    เพลงนี้ยังไม่มีวิดีโอแบบฝังในแอป
                  </p>
                  <p className="text-[11px] text-white/75 leading-relaxed">
                    สามารถเปิดฟังบนแท็บใหม่ของ YouTube ได้อย่างปลอดภัยโดยไม่เสียตำแหน่งฟีดเดิม
                  </p>
                </div>
                {watchUrl && (
                  <a
                    href={watchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={prepareSafeExternalOpen}
                    className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#143326] text-xs font-extrabold shadow-xs transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span>เปิดฟังบน YouTube</span>
                  </a>
                )}
              </>
            )}
          </div>
        )}

        {/* PIP MODE SLIM BOTTOM QUICK CONTROLS */}
        {isPip && hasEmbeddablePlayer && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#143326] border-t border-white/10">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? `หยุดเพลง ${displayTitle}` : `เล่นเพลง ${displayTitle}`}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#143326] text-xs font-extrabold cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              {isBuffering && isPlaying ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current" />
              )}
              <span>{isPlaying ? 'หยุดชั่วคราว' : 'เล่นต่อ'}</span>
            </button>

            <span className="text-[11px] text-white/75 truncate">
              เลื่อนดูฟีดต่อได้ขณะฟังเพลง
            </span>
          </div>
        )}

        {/* STICKY MINI-BAR MODE (Compact thumb-friendly bar above BottomNav) */}
        {!isPip && (
          <div className="relative z-10 flex items-center justify-between gap-2 px-2.5 py-2 bg-[#143326]">
            {/* Artwork + Track Metadata */}
            <button
              type="button"
              onClick={() => setMode('pip')}
              aria-label={`ขยายกล่องวิดีโอ ${displayTitle}`}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
            >
              <div className="relative w-10 h-10 rounded-xl overflow-hidden bg-[#1D4A37] border border-[#D4AF37]/45 shrink-0 flex items-center justify-center">
                {thumbSrc ? (
                  <img
                    src={thumbSrc}
                    alt={displayTitle}
                    referrerPolicy="no-referrer"
                    onError={() => setThumbFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Music2 className="w-4 h-4 text-[#F5DC8E]" />
                )}
                <span className="absolute bottom-0.5 right-0.5 bg-black/75 rounded-sm p-0.5">
                  <YouTubeBadgeIcon className="w-2.5 h-2.5" />
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold text-[#F8E7B5] truncate leading-snug">
                  {displayTitle}
                </p>
                <p className="text-[11px] text-white/80 truncate leading-snug">
                  {statusLine}
                </p>
              </div>
            </button>

            {/* Right Thumb Controls (>= 40px–44px tap targets) */}
            <div className="flex items-center gap-1 shrink-0">
              {embedUnavailable && watchUrl ? (
                <a
                  href={watchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={prepareSafeExternalOpen}
                  aria-label={`เปิดฟัง ${displayTitle} บน YouTube`}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#143326] text-[11px] font-extrabold whitespace-nowrap transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>YouTube</span>
                </a>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={togglePlay}
                    disabled={isResolving}
                    aria-label={isPlaying ? `หยุดเพลง ${displayTitle}` : `เล่นเพลง ${displayTitle}`}
                    title={isPlaying ? 'หยุดชั่วคราว' : 'เล่น'}
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#143326] flex items-center justify-center cursor-pointer disabled:opacity-75 transition-colors"
                  >
                    {isResolving || (isBuffering && isPlaying) ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode('pip')}
                    aria-label="ขยายเป็นกล่องวิดีโอลอย"
                    title="ขยายเป็นกล่องวิดีโอ"
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-[#F8E7B5] flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </>
              )}

              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}
                onClick={handleCloseClick}
                aria-label="ปิดแถบเล่นเพลง YouTube"
                title="ปิด"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-white/8 hover:bg-rose-500/30 text-white/90 flex items-center justify-center cursor-pointer transition-colors touch-manipulation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
