import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ExternalLink, Globe, Music2, Play, Video, X } from 'lucide-react';
import type { FeedLinkPreview } from '../../types/feed';
import {
  ensureYouTubeEmbedJsApi,
  extractFirstUrl,
  fetchUniversalLinkPreview,
  isSafeHttpUrl,
  isYouTubeEmbedUrl,
  resolveClientMediaEmbed,
} from '../../utils/linkPreview';
import { useAppLanguage } from '../../context/AppLanguageContext';
import { extractYouTubeVideoId } from './storiesAndClipsData';
import { formatYouTubePlayerError } from '../../utils/youtubeResolver';
import {
  claimGlobalMediaFocus,
  registerGlobalMediaController,
  releaseGlobalMediaFocus,
} from '../../utils/singleAudioManager';

const YOUTUBE_MESSAGE_ORIGINS = new Set([
  'https://www.youtube.com',
  'https://www.youtube-nocookie.com',
]);

function formatDirectMediaError(code?: number | null): string {
  switch (code) {
    case 1:
      return 'การโหลดสื่อถูกยกเลิกก่อนเล่นเสร็จ (MEDIA_ERR_ABORTED)';
    case 2:
      return 'เครือข่ายขัดข้องระหว่างโหลดไฟล์สื่อ (MEDIA_ERR_NETWORK)';
    case 3:
      return 'เบราว์เซอร์ถอดรหัสไฟล์สื่อนี้ไม่ได้ (MEDIA_ERR_DECODE)';
    case 4:
      return 'ไม่รองรับรูปแบบไฟล์หรือลิงก์สื่อนี้ในเบราว์เซอร์ (MEDIA_ERR_SRC_NOT_SUPPORTED)';
    default:
      return 'ไม่สามารถเล่นไฟล์สื่อนี้ในหน้าเว็บได้ กรุณากดเปิดลิงก์ต้นฉบับด้านล่างค่ะ';
  }
}

interface LinkPreviewCardProps {
  preview: FeedLinkPreview;
  onRemove?: () => void;
  compact?: boolean;
}

export const LinkPreviewCard: React.FC<LinkPreviewCardProps> = ({
  preview,
  onRemove,
  compact = false,
}) => {
  const { t } = useAppLanguage();
  const instanceUid = useId();
  const [imageFailed, setImageFailed] = useState(false);
  const [faviconFailed, setFaviconFailed] = useState(false);
  const [iframeActivated, setIframeActivated] = useState(false);
  const [useStandardYouTubeHost, setUseStandardYouTubeHost] = useState(false);
  const [youtubeErrorReason, setYoutubeErrorReason] = useState<string | null>(null);
  const [directMediaError, setDirectMediaError] = useState<string | null>(null);

  const embedContainerRef = useRef<HTMLDivElement | null>(null);
  const youtubeIframeRef = useRef<HTMLIFrameElement | null>(null);
  const directMediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);
  const isVisibleEnoughRef = useRef<boolean>(true);
  const isPointerOverEmbedRef = useRef<boolean>(false);

  const isYouTubeEmbed =
    preview.mediaType === 'embed' &&
    Boolean(preview.embedUrl) &&
    isYouTubeEmbedUrl(preview.embedUrl);

  const normalizedEmbedUrl = useMemo(() => {
    if (!preview.embedUrl) return undefined;
    return isYouTubeEmbed
      ? ensureYouTubeEmbedJsApi(preview.embedUrl, { useStandardHost: useStandardYouTubeHost })
      : preview.embedUrl;
  }, [isYouTubeEmbed, preview.embedUrl, useStandardYouTubeHost]);

  const activeYouTubeSrc = useMemo(() => {
    if (!isYouTubeEmbed || !normalizedEmbedUrl) return normalizedEmbedUrl;
    try {
      const parsed = new URL(normalizedEmbedUrl);
      parsed.searchParams.set('autoplay', '1');
      return parsed.toString();
    } catch {
      return normalizedEmbedUrl;
    }
  }, [isYouTubeEmbed, normalizedEmbedUrl]);

  const youtubeVideoId = useMemo(() => {
    if (!isYouTubeEmbed) return null;
    return (
      extractYouTubeVideoId(preview.embedUrl) ||
      extractYouTubeVideoId(preview.url)
    );
  }, [isYouTubeEmbed, preview.embedUrl, preview.url]);

  const youtubeThumbnailUrl = useMemo(() => {
    if (!isYouTubeEmbed) return undefined;
    if (preview.imageUrl && isSafeHttpUrl(preview.imageUrl)) return preview.imageUrl;
    return youtubeVideoId ? `https://i.ytimg.com/vi/${youtubeVideoId}/hqdefault.jpg` : undefined;
  }, [isYouTubeEmbed, preview.imageUrl, youtubeVideoId]);

  const youtubeTargetOrigin = useMemo(() => {
    if (!normalizedEmbedUrl || !isYouTubeEmbed) return 'https://www.youtube-nocookie.com';
    try {
      const origin = new URL(normalizedEmbedUrl).origin;
      return YOUTUBE_MESSAGE_ORIGINS.has(origin) ? origin : 'https://www.youtube-nocookie.com';
    } catch {
      return 'https://www.youtube-nocookie.com';
    }
  }, [isYouTubeEmbed, normalizedEmbedUrl]);

  const ytMediaId = `yt-embed:${instanceUid}`;
  const directMediaId = `link-media:${instanceUid}`;

  const pauseYouTubeIframe = useCallback(() => {
    const win = youtubeIframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(
        JSON.stringify({ event: 'command', func: 'pauseVideo', args: '' }),
        youtubeTargetOrigin
      );
    } catch {
      // Ignore cross-origin postMessage errors before iframe finishes loading
    }
  }, [youtubeTargetOrigin]);

  const sendYouTubeListeningHandshake = useCallback(() => {
    const win = youtubeIframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(
        JSON.stringify({ event: 'listening', id: ytMediaId, channel: 'widget' }),
        youtubeTargetOrigin
      );
      win.postMessage(
        JSON.stringify({
          event: 'command',
          func: 'addEventListener',
          args: ['onStateChange'],
        }),
        youtubeTargetOrigin
      );
      win.postMessage(
        JSON.stringify({
          event: 'command',
          func: 'addEventListener',
          args: ['onError'],
        }),
        youtubeTargetOrigin
      );
    } catch {
      // Ignore cross-origin handshake errors
    }
  }, [ytMediaId, youtubeTargetOrigin]);

  useEffect(() => {
    setImageFailed(false);
    setFaviconFailed(false);
    setIframeActivated(false);
    setUseStandardYouTubeHost(false);
    setYoutubeErrorReason(null);
    setDirectMediaError(null);
  }, [preview.url, preview.embedUrl, preview.imageUrl, preview.faviconUrl]);

  // 1. YouTube Embed Lifecycle:
  //    - Register with Global Single-Audio Manager (so any other post/PopClip/route switch pauses this iframe)
  //    - IntersectionObserver auto-pauses immediately whenever visibility drops below 50%
  //    - Listen to YouTube IFrame API postMessage state changes + error codes + iframe click-focus to claim Global Audio Focus
  useEffect(() => {
    if (!isYouTubeEmbed) return;

    const unregister = registerGlobalMediaController(ytMediaId, {
      pauseOrMute: pauseYouTubeIframe,
    });

    const handleWindowMessage = (event: MessageEvent) => {
      if (!YOUTUBE_MESSAGE_ORIGINS.has(event.origin)) return;
      const iframeWin = youtubeIframeRef.current?.contentWindow;
      if (!iframeWin || event.source !== iframeWin) return;

      let payload: unknown = event.data;
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload);
        } catch {
          return;
        }
      }
      if (!payload || typeof payload !== 'object') return;

      const msg = payload as {
        event?: string;
        info?: number | { playerState?: number };
      };

      if (msg.event === 'onError') {
        const code = typeof msg.info === 'number' ? msg.info : 0;
        if ((code === 153 || code === 5) && !useStandardYouTubeHost) {
          setUseStandardYouTubeHost(true);
          setYoutubeErrorReason(null);
          return;
        }
        setYoutubeErrorReason(formatYouTubePlayerError(code));
        releaseGlobalMediaFocus(ytMediaId);
        return;
      }

      let playerState: number | undefined;
      if (msg.event === 'onStateChange' && typeof msg.info === 'number') {
        playerState = msg.info;
      } else if (
        msg.event === 'infoDelivery' &&
        msg.info &&
        typeof msg.info === 'object' &&
        typeof msg.info.playerState === 'number'
      ) {
        playerState = msg.info.playerState;
      }

      if (playerState === 1 || playerState === 3) {
        setYoutubeErrorReason(null);
        // Playing or Buffering: enforce visibility guard & claim Global Single-Audio Focus
        if (!isVisibleEnoughRef.current) {
          pauseYouTubeIframe();
          releaseGlobalMediaFocus(ytMediaId);
        } else {
          claimGlobalMediaFocus(ytMediaId);
        }
      } else if (playerState === 0 || playerState === 2) {
        // Ended or Paused
        releaseGlobalMediaFocus(ytMediaId);
      }
    };

    // Immediate focus-claim fallback when user taps/clicks directly inside the cross-origin YouTube iframe
    const handleWindowBlur = () => {
      if (!isVisibleEnoughRef.current) return;
      const activeEl = document.activeElement;
      if (
        (youtubeIframeRef.current && activeEl === youtubeIframeRef.current) ||
        isPointerOverEmbedRef.current
      ) {
        claimGlobalMediaFocus(ytMediaId);
      }
    };

    window.addEventListener('message', handleWindowMessage);
    window.addEventListener('blur', handleWindowBlur);

    let observer: IntersectionObserver | null = null;
    const containerEl = embedContainerRef.current;
    if (containerEl && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          const visibleEnough = entry.isIntersecting && entry.intersectionRatio >= 0.5;
          isVisibleEnoughRef.current = visibleEnough;
          if (!visibleEnough) {
            pauseYouTubeIframe();
            releaseGlobalMediaFocus(ytMediaId);
          }
        },
        { threshold: [0, 0.1, 0.25, 0.49, 0.5, 0.75, 1] }
      );
      observer.observe(containerEl);
    }

    return () => {
      pauseYouTubeIframe();
      releaseGlobalMediaFocus(ytMediaId);
      unregister();
      window.removeEventListener('message', handleWindowMessage);
      window.removeEventListener('blur', handleWindowBlur);
      observer?.disconnect();
    };
  }, [isYouTubeEmbed, ytMediaId, pauseYouTubeIframe, useStandardYouTubeHost]);

  // 2. Direct <video> / <audio> Preview Lifecycle:
  //    - Auto-pause when scrolled < 50% visible & enforce Global Single-Audio Focus
  useEffect(() => {
    if (preview.mediaType !== 'video' && preview.mediaType !== 'audio') return;

    const pauseDirect = () => {
      const el = directMediaRef.current;
      if (el && !el.paused) {
        try {
          el.pause();
        } catch {
          // Ignore pause errors
        }
      }
    };

    const unregister = registerGlobalMediaController(directMediaId, {
      pauseOrMute: pauseDirect,
    });

    let observer: IntersectionObserver | null = null;
    const mediaEl = directMediaRef.current;
    if (mediaEl && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          if (!entry.isIntersecting || entry.intersectionRatio < 0.5) {
            pauseDirect();
            releaseGlobalMediaFocus(directMediaId);
          }
        },
        { threshold: [0, 0.25, 0.49, 0.5, 0.75] }
      );
      observer.observe(mediaEl);
    }

    return () => {
      pauseDirect();
      releaseGlobalMediaFocus(directMediaId);
      unregister();
      observer?.disconnect();
    };
  }, [preview.mediaType, preview.url, directMediaId]);

  if (!isSafeHttpUrl(preview.url)) return null;

  const isCompactAudioEmbed =
    preview.mediaType === 'embed' &&
    (preview.provider === 'Spotify' || preview.provider === 'SoundCloud');

  const isVerticalEmbed = preview.mediaType === 'embed' && preview.provider === 'TikTok';

  return (
    <div className="relative mt-3 rounded-2xl overflow-hidden border border-[#E7CFD5] bg-[#FFF9FA] shadow-xs">
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={t.linkPreviewRemove}
          title={t.linkPreviewRemove}
          className="absolute top-2.5 right-2.5 z-20 w-8 h-8 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center shadow-md cursor-pointer transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      {/* 1. Embedded Interactive Media Player (YouTube with enablejsapi=1 + Auto-Pause, Vimeo, TikTok, Spotify, SoundCloud) */}
      {preview.mediaType === 'embed' &&
        normalizedEmbedUrl &&
        isSafeHttpUrl(normalizedEmbedUrl) && (
          <div
            ref={embedContainerRef}
            onPointerEnter={() => {
              isPointerOverEmbedRef.current = true;
            }}
            onPointerLeave={() => {
              isPointerOverEmbedRef.current = false;
            }}
            onTouchStart={() => {
              isPointerOverEmbedRef.current = true;
            }}
            className={`relative w-full bg-black ${
              isCompactAudioEmbed
                ? 'h-[152px]'
                : isVerticalEmbed
                  ? 'h-[420px] sm:h-[480px]'
                  : 'aspect-video'
            }`}
          >
            {isYouTubeEmbed && youtubeErrorReason ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 p-4 text-center bg-gradient-to-br from-[#143728] to-[#0B1F16] text-white">
                <p className="text-xs sm:text-sm font-bold text-[#F5DC8E] max-w-md leading-relaxed">
                  {youtubeErrorReason}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {!useStandardYouTubeHost && (
                    <button
                      type="button"
                      onClick={() => {
                        setUseStandardYouTubeHost(true);
                        setYoutubeErrorReason(null);
                      }}
                      className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-[#D4AF37]/60 text-xs font-bold text-[#F5DC8E] cursor-pointer transition-colors"
                    >
                      ลองเล่นโหมดมาตรฐาน (youtube.com)
                    </button>
                  )}
                  <a
                    href={preview.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#D4AF37] text-[#143728] text-xs font-bold hover:brightness-105 transition-all"
                  >
                    <span>เปิดดูบน YouTube</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ) : isYouTubeEmbed && !iframeActivated ? (
              <button
                type="button"
                onClick={() => {
                  setYoutubeErrorReason(null);
                  claimGlobalMediaFocus(ytMediaId);
                  setIframeActivated(true);
                }}
                aria-label={`เล่นวิดีโอ ${preview.title || 'YouTube'}`}
                className="group relative w-full h-full block bg-black cursor-pointer overflow-hidden"
              >
                {youtubeThumbnailUrl && !imageFailed ? (
                  <img
                    src={youtubeThumbnailUrl}
                    alt={preview.title || 'YouTube Video'}
                    loading="lazy"
                    onError={() => setImageFailed(true)}
                    className="w-full h-full object-cover block transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#143728] to-[#0B1F16]" />
                )}
                <div className="absolute inset-0 bg-black/25 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                  <span className="w-16 h-11 rounded-2xl bg-[#1B4332]/90 group-hover:bg-[#1B4332] border border-[#D4AF37]/80 text-[#F5DC8E] flex items-center justify-center shadow-lg transition-transform duration-200 group-hover:scale-105">
                    <Play className="w-6 h-6 fill-current ml-0.5" />
                  </span>
                </div>
              </button>
            ) : (
              <iframe
                ref={isYouTubeEmbed ? youtubeIframeRef : undefined}
                src={isYouTubeEmbed ? activeYouTubeSrc : normalizedEmbedUrl}
                title={preview.title || preview.provider || 'Embedded Media'}
                className="w-full h-full border-0 block"
                loading="lazy"
                onLoad={isYouTubeEmbed ? sendYouTubeListeningHandshake : undefined}
                onError={() => {
                  if (isYouTubeEmbed) {
                    setYoutubeErrorReason('ไม่สามารถโหลดกรอบวิดีโอ YouTube ได้ในเบราว์เซอร์นี้ (IFRAME_LOAD_ERROR)');
                  }
                }}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                allowFullScreen
                sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
                referrerPolicy="strict-origin-when-cross-origin"
              />
            )}
          </div>
        )}

      {/* 2. Direct Playable Video URL */}
      {preview.mediaType === 'video' && (
        <div className="w-full bg-black aspect-video flex flex-col items-center justify-center">
          {directMediaError ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-center bg-[#0B1F16] text-[#F5DC8E]">
              <p className="text-xs font-bold leading-relaxed max-w-md">{directMediaError}</p>
              <a
                href={preview.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#D4AF37] text-[#143728] text-xs font-bold"
              >
                <span>เปิดวิดีโอต้นฉบับ</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ) : (
            <video
              ref={(el) => {
                directMediaRef.current = el;
              }}
              data-media-focus-id={directMediaId}
              src={preview.url}
              controls
              playsInline
              preload="metadata"
              onPlay={(e) => {
                setDirectMediaError(null);
                claimGlobalMediaFocus(directMediaId, { excludeElement: e.currentTarget });
              }}
              onPause={() => releaseGlobalMediaFocus(directMediaId)}
              onEnded={() => releaseGlobalMediaFocus(directMediaId)}
              onError={(e) => {
                releaseGlobalMediaFocus(directMediaId);
                setDirectMediaError(formatDirectMediaError(e.currentTarget.error?.code));
              }}
              className="w-full h-full object-contain"
            />
          )}
        </div>
      )}

      {/* 3. Direct Playable Audio URL */}
      {preview.mediaType === 'audio' && (
        <div className="p-3.5 bg-gradient-to-r from-[#143728] to-[#1E4F3A] text-white space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#F5DC8E]">
            <Music2 className="w-4 h-4 shrink-0" />
            <span className="truncate">{preview.title}</span>
          </div>
          {directMediaError ? (
            <p className="text-xs text-[#F5DC8E] leading-relaxed">{directMediaError}</p>
          ) : (
            <audio
              ref={(el) => {
                directMediaRef.current = el;
              }}
              data-media-focus-id={directMediaId}
              src={preview.url}
              controls
              preload="metadata"
              onPlay={(e) => {
                setDirectMediaError(null);
                claimGlobalMediaFocus(directMediaId, { excludeElement: e.currentTarget });
              }}
              onPause={() => releaseGlobalMediaFocus(directMediaId)}
              onEnded={() => releaseGlobalMediaFocus(directMediaId)}
              onError={(e) => {
                releaseGlobalMediaFocus(directMediaId);
                setDirectMediaError(formatDirectMediaError(e.currentTarget.error?.code));
              }}
              className="w-full h-9"
            />
          )}
        </div>
      )}

      {/* 4. Direct Image URL */}
      {preview.mediaType === 'image' && !imageFailed && (
        <a
          href={preview.url}
          target="_blank"
          rel="noopener noreferrer"
          className="block w-full bg-[#F8E9EC]"
        >
          <img
            src={preview.imageUrl || preview.url}
            alt={preview.title}
            loading="lazy"
            onError={() => setImageFailed(true)}
            className="w-full max-h-[420px] object-cover block"
          />
        </a>
      )}

      {/* 5. Open Graph Rich Link Preview Thumbnail */}
      {preview.mediaType === 'article' && preview.imageUrl && !imageFailed && (
        <a
          href={preview.url}
          target="_blank"
          rel="noopener noreferrer"
          className="block w-full bg-[#F5E6EA] overflow-hidden border-b border-[#EED8DC]"
        >
          <img
            src={preview.imageUrl}
            alt={preview.title}
            loading="lazy"
            onError={() => setImageFailed(true)}
            className={`w-full object-cover block ${compact ? 'max-h-[180px]' : 'max-h-[260px]'}`}
          />
        </a>
      )}

      {/* Card Footer Metadata & Safe External Link */}
      <a
        href={preview.url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-start justify-between gap-3 px-3.5 py-3 hover:bg-[#FDF1F4] transition-colors group"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#5C7468] uppercase tracking-wide">
            {preview.faviconUrl && !faviconFailed ? (
              <img
                src={preview.faviconUrl}
                alt=""
                onError={() => setFaviconFailed(true)}
                className="w-3.5 h-3.5 rounded-xs shrink-0 object-contain"
              />
            ) : preview.mediaType === 'embed' ? (
              <Play className="w-3.5 h-3.5 text-[#B58922] shrink-0" />
            ) : preview.mediaType === 'video' ? (
              <Video className="w-3.5 h-3.5 text-[#B58922] shrink-0" />
            ) : (
              <Globe className="w-3.5 h-3.5 text-[#B58922] shrink-0" />
            )}
            <span className="truncate">{preview.siteName || preview.domain}</span>
          </div>

          <p className="text-sm font-bold text-[#1B4332] group-hover:text-[#0F2A1F] line-clamp-2 leading-snug">
            {preview.title || preview.domain}
          </p>

          {preview.description && (
            <p className="text-xs text-[#4C6B5D] line-clamp-2 leading-relaxed">
              {preview.description}
            </p>
          )}
        </div>

        <span className="shrink-0 mt-0.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1B4332]/8 text-[#1B4332] text-[11px] font-bold group-hover:bg-[#1B4332] group-hover:text-[#F5DC8E] transition-colors">
          <span>{t.linkPreviewOpenExternal}</span>
          <ExternalLink className="w-3 h-3" />
        </span>
      </a>
    </div>
  );
};

interface AutoPostLinkPreviewProps {
  linkPreview?: FeedLinkPreview;
  content?: string;
}

export const AutoPostLinkPreview: React.FC<AutoPostLinkPreviewProps> = ({
  linkPreview,
  content,
}) => {
  const detectedUrl = linkPreview ? null : extractFirstUrl(content ?? '');
  const [resolved, setResolved] = useState<FeedLinkPreview | null>(() => {
    if (linkPreview) return linkPreview;
    if (detectedUrl) return resolveClientMediaEmbed(detectedUrl);
    return null;
  });

  useEffect(() => {
    if (linkPreview) {
      setResolved(linkPreview);
      return;
    }
    if (!detectedUrl) {
      setResolved(null);
      return;
    }
    let cancelled = false;
    const instant = resolveClientMediaEmbed(detectedUrl);
    if (instant) setResolved(instant);

    void fetchUniversalLinkPreview(detectedUrl).then((data) => {
      if (!cancelled) setResolved(data);
    });
    return () => {
      cancelled = true;
    };
  }, [linkPreview, detectedUrl]);

  if (!resolved) return null;
  return <LinkPreviewCard preview={resolved} />;
};
