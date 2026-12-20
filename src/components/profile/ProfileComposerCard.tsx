import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Clapperboard,
  Crop,
  Film,
  Flag,
  Globe,
  ImagePlus,
  Loader2,
  Lock,
  Music2,
  Plus,
  Shuffle,
  Smile,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Users,
  Video,
  X,
} from 'lucide-react';
import type {
  FeedLinkPreview,
  FeedMediaItem,
  FeedPost,
  PhotoMotionConfig,
  PhotoMotionStyle,
  PostPrivacySetting,
} from '../../types/feed';
import { useAppLanguage } from '../../context/AppLanguageContext';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAiFeaturesEnabled } from '../../utils/aiPreferenceStore';
import {
  extractFirstUrl,
  fetchUniversalLinkPreview,
  resolveClientMediaEmbed,
} from '../../utils/linkPreview';
import { enrichTrackWithYouTubeVideoId } from '../../utils/youtubeResolver';
import {
  MAX_MEDIA_PER_POST,
  isSupportedImageFile,
  isSupportedVideoFile,
  prepareMediaFile,
} from '../../utils/feedMediaStorage';
import { formatThaiRelativeTime } from '../../utils/relativeTime';
import {
  DEFAULT_AUDIO_MIX,
  STANDARD_MUSIC_PREVIEW_DURATION_SEC,
  applyVideoManualAudioMix,
  normalizeAudioMix,
  parseDurationLabelSec,
  resolvePhotoMotionIntervalSec,
  storyAudioEngine,
  type AudioMixSettings,
} from '../../utils/storyMusicEngine';
import { FeedPersonAvatar, FeedPostSceneArtwork } from '../feed/FeedArtwork';
import { FeedPostMusicBar } from '../feed/FeedMediaGallery';
import { FeedPostMusicPickerModal } from '../feed/FeedPostMusicPickerModal';
import {
  FeedPostMediaEditorModal,
  getFeedTextOverlayBadgeClass,
  type FeedMediaEditorTab,
} from '../feed/FeedPostMediaEditorModal';
import {
  getStoryEffectFilterClass,
  getStoryEffectOverlayTintClass,
  getStoryOverlayPositionClass,
  getStoryVideoTransformClass,
  type StoryMusicTrack,
} from '../feed/storiesAndClipsData';
import { AudioMixControlPanel } from '../feed/AudioMixControlPanel';
import { LocationPickerField } from '../feed/LocationPickerField';
import { LinkPreviewCard } from '../feed/LinkPreviewCard';

type DraftMediaMode = 'none' | 'photo' | 'video' | 'ai';

interface ProfileComposerCardProps {
  currentUserId: string;
  displayName: string;
  avatarUrl?: string;
  onPublishPost: (post: FeedPost) => void;
  onStartLive: () => void;
  onOpenStudio?: () => void;
}

const LIFE_EVENT_TEMPLATES = [
  '🎉 เริ่มต้นโปรเจกต์ใหม่ที่ภูมิใจ',
  '✈️ ออกเดินทางไปเปิดประสบการณ์ใหม่',
  '🎓 ความสำเร็จครั้งสำคัญในวันนี้',
  '🏡 ย้ายมาเริ่มต้นบทใหม่ที่อบอุ่น',
];

export const ProfileComposerCard: React.FC<ProfileComposerCardProps> = ({
  currentUserId,
  displayName,
  avatarUrl,
  onPublishPost,
  onStartLive,
  onOpenStudio,
}) => {
  const { t } = useAppLanguage();
  const { announce } = useAccessibility();

  const [aiEnabled] = useAiFeaturesEnabled();
  const [composerOpen, setComposerOpen] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [draftLocation, setDraftLocation] = useState('');
  const [draftPrivacy, setDraftPrivacy] = useState<PostPrivacySetting>('public');
  const [draftMediaMode, setDraftMediaMode] = useState<DraftMediaMode>('none');

  useEffect(() => {
    if (!aiEnabled && draftMediaMode === 'ai') {
      setDraftMediaMode('none');
    }
  }, [aiEnabled, draftMediaMode]);
  const [draftMediaItems, setDraftMediaItems] = useState<FeedMediaItem[]>([]);
  const [draftMusicTrack, setDraftMusicTrack] = useState<StoryMusicTrack | undefined>(undefined);
  const [draftAudioMix, setDraftAudioMix] = useState<AudioMixSettings>({ ...DEFAULT_AUDIO_MIX });
  const [draftPhotoMotion, setDraftPhotoMotion] = useState<PhotoMotionConfig>({
    enabled: false,
    style: 'auto-beat',
    shuffleOrder: false,
  });
  const [draftVideoDurationSec, setDraftVideoDurationSec] = useState<number | undefined>(undefined);
  const [draftLinkPreview, setDraftLinkPreview] = useState<FeedLinkPreview | null>(null);
  const [isLoadingLinkPreview, setIsLoadingLinkPreview] = useState(false);
  const [dismissedPreviewUrl, setDismissedPreviewUrl] = useState<string | null>(null);
  const [musicPickerOpen, setMusicPickerOpen] = useState(false);
  const [mediaEditorState, setMediaEditorState] = useState<{
    itemId?: string;
    initialTab: FeedMediaEditorTab;
  } | null>(null);
  const [isProcessingMedia, setIsProcessingMedia] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [showLifeEvents, setShowLifeEvents] = useState(false);

  // Always-mounted file inputs for reliable iOS/Android/WebView/Desktop triggers
  const mediaFileInputRef = useRef<HTMLInputElement | null>(null);
  const photoFileInputRef = useRef<HTMLInputElement | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const createdObjectUrlsRef = useRef<string[]>([]);

  // Live automatic universal link preview & embed detection while typing/pasting any URL
  useEffect(() => {
    const detectedUrl = extractFirstUrl(draftText);
    if (!detectedUrl) {
      setDraftLinkPreview(null);
      setIsLoadingLinkPreview(false);
      setDismissedPreviewUrl(null);
      return;
    }
    if (dismissedPreviewUrl === detectedUrl) {
      setDraftLinkPreview(null);
      setIsLoadingLinkPreview(false);
      return;
    }

    let cancelled = false;
    const instantMedia = resolveClientMediaEmbed(detectedUrl);
    if (instantMedia) {
      setDraftLinkPreview(instantMedia);
    }

    setIsLoadingLinkPreview(true);
    const timer = window.setTimeout(() => {
      void fetchUniversalLinkPreview(detectedUrl).then((resolved) => {
        if (cancelled) return;
        setDraftLinkPreview(resolved);
        setIsLoadingLinkPreview(false);
      });
    }, instantMedia ? 150 : 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [draftText, dismissedPreviewUrl]);

  // Measure real duration of first attached draft video so music auto-sync shows exact clip duration
  const firstDraftVideoUrl = draftMediaItems.find((m) => m.kind === 'video')?.url ?? '';
  useEffect(() => {
    if (!firstDraftVideoUrl || firstDraftVideoUrl.startsWith('data:image/')) {
      setDraftVideoDurationSec(undefined);
      return;
    }
    let cancelled = false;
    const probeVideo = document.createElement('video');
    probeVideo.preload = 'metadata';
    probeVideo.muted = true;
    probeVideo.onloadedmetadata = () => {
      if (!cancelled && Number.isFinite(probeVideo.duration) && probeVideo.duration > 0) {
        const clampedSec = Math.max(1, Math.floor(probeVideo.duration));
        setDraftVideoDurationSec(clampedSec);
        setDraftAudioMix((prev) =>
          typeof prev.musicClipDurationSec === 'number' && prev.musicClipDurationSec > clampedSec
            ? { ...prev, musicClipDurationSec: clampedSec }
            : prev
        );
      }
      probeVideo.removeAttribute('src');
      probeVideo.load();
    };
    probeVideo.onerror = () => {
      if (!cancelled) setDraftVideoDurationSec(undefined);
    };
    probeVideo.src = firstDraftVideoUrl;
    return () => {
      cancelled = true;
      probeVideo.onloadedmetadata = null;
      probeVideo.onerror = null;
      probeVideo.removeAttribute('src');
      probeVideo.load();
    };
  }, [firstDraftVideoUrl]);

  // ESC key handler for layered modals
  useEffect(() => {
    if (!composerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (musicPickerOpen) {
        storyAudioEngine.stop();
        setMusicPickerOpen(false);
        return;
      }
      if (mediaEditorState) {
        storyAudioEngine.stop();
        setMediaEditorState(null);
        return;
      }
      storyAudioEngine.stop();
      setComposerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [composerOpen, mediaEditorState, musicPickerOpen]);

  // Cleanup tracked blob URLs on unmount
  useEffect(() => {
    const urls = createdObjectUrlsRef.current;
    return () => {
      storyAudioEngine.stop();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const revokeDraftBlobIfNeeded = (url: string) => {
    if (url.startsWith('blob:') && createdObjectUrlsRef.current.includes(url)) {
      URL.revokeObjectURL(url);
      createdObjectUrlsRef.current = createdObjectUrlsRef.current.filter((u) => u !== url);
    }
  };

  const handleFileInputChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    preferredMode?: DraftMediaMode
  ) => {
    const selectedFiles = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selectedFiles.length === 0) return;

    const validFiles = selectedFiles.filter(
      (file) => isSupportedImageFile(file) || isSupportedVideoFile(file)
    );
    const invalidCount = selectedFiles.length - validFiles.length;

    if (validFiles.length === 0) {
      setUploadNotice(
        'รองรับเฉพาะไฟล์รูปภาพ (.jpg, .png, .webp) หรือวิดีโอ (.mp4, .webm, .mov) เท่านั้น'
      );
      setComposerOpen(true);
      return;
    }

    const remainingSlots = MAX_MEDIA_PER_POST - draftMediaItems.length;
    if (remainingSlots <= 0) {
      setUploadNotice(
        `แนบสื่อครบสูงสุด ${MAX_MEDIA_PER_POST} รายการต่อโพสต์แล้ว กรุณาลบบางรายการก่อนเพิ่มไฟล์ใหม่`
      );
      setComposerOpen(true);
      return;
    }

    const filesToProcess = validFiles.slice(0, remainingSlots);
    const trimmedCount = validFiles.length - filesToProcess.length;

    setIsProcessingMedia(true);
    setComposerOpen(true);

    try {
      const prepared = await Promise.all(
        filesToProcess.map((file, idx) => prepareMediaFile(file, draftMediaItems.length + idx))
      );

      prepared.forEach((res) => {
        if (res.objectUrlToTrack) {
          createdObjectUrlsRef.current.push(res.objectUrlToTrack);
        }
      });

      const newItems = prepared.map((res) => res.item);
      setDraftMediaItems((prev) => [...prev, ...newItems].slice(0, MAX_MEDIA_PER_POST));

      if (preferredMode === 'ai' || draftMediaMode === 'ai') {
        setDraftMediaMode('ai');
      } else if (newItems.every((item) => item.kind === 'video')) {
        setDraftMediaMode('video');
      } else {
        setDraftMediaMode('photo');
      }

      if (trimmedCount > 0) {
        setUploadNotice(
          `เลือกเกินกำหนด! แนบสื่อได้สูงสุด ${MAX_MEDIA_PER_POST} รายการต่อโพสต์ (ตัดออก ${trimmedCount} ไฟล์อัตโนมัติ)`
        );
      } else if (invalidCount > 0) {
        setUploadNotice(
          `เพิ่มสื่อแล้ว ${newItems.length} รายการ (ข้าม ${invalidCount} ไฟล์ที่ไม่รองรับ)`
        );
      } else {
        setUploadNotice(null);
      }

      announce(`แนบสื่อเพิ่ม ${newItems.length} รายการเรียบร้อยแล้ว`);
    } catch {
      setUploadNotice('ไม่สามารถอ่านไฟล์บางรายการได้ กรุณาลองเลือกใหม่อีกครั้ง');
    } finally {
      setIsProcessingMedia(false);
    }
  };

  const handleRemoveMediaItem = (itemId: string) => {
    const target = draftMediaItems.find((item) => item.id === itemId);
    if (target) {
      revokeDraftBlobIfNeeded(target.url);
    }
    const next = draftMediaItems.filter((item) => item.id !== itemId);
    setDraftMediaItems(next);
    if (next.length === 0 && (draftMediaMode === 'photo' || draftMediaMode === 'video')) {
      setDraftMediaMode('none');
    }
    setUploadNotice(null);
    announce('ลบสื่อออกจากรายการแล้ว');
  };

  const handleClearAllDraftMedia = () => {
    draftMediaItems.forEach((item) => revokeDraftBlobIfNeeded(item.url));
    setDraftMediaItems([]);
    setDraftPhotoMotion((prev) => ({ ...prev, enabled: false }));
    setUploadNotice(null);
    setDraftMediaMode('none');
    announce('ล้างสื่อที่แนบทั้งหมดแล้ว');
  };

  const canPublishPost =
    !isProcessingMedia &&
    (draftText.trim().length > 0 ||
      draftMediaItems.length > 0 ||
      draftMediaMode === 'ai' ||
      Boolean(draftMusicTrack) ||
      Boolean(draftLinkPreview));

  const publishProfilePost = () => {
    const cleaned = draftText.trim();
    if (!canPublishPost) return;

    const extractedTags = cleaned
      ? cleaned.match(/#[\u0E00-\u0E7Fa-zA-Z0-9_]+/g) ?? ['#PopSocial']
      : ['#PopSocial'];

    const now = Date.now();
    const isAi = draftMediaMode === 'ai';
    const hasUploadedMedia = draftMediaItems.length > 0;
    const firstMedia = draftMediaItems[0];
    const postId = `post-${now}-${Math.random().toString(36).slice(2, 7)}`;

    const newPost: FeedPost = {
      id: postId,
      authorId: currentUserId,
      authorName: displayName,
      authorAvatar: 'ramida',
      authorAvatarUrl: avatarUrl,
      timeAgo: formatThaiRelativeTime(now, now),
      createdAt: now,
      location: draftLocation.trim(),
      isFollowing: false,
      content: cleaned,
      hashtags: extractedTags,
      linkPreview: draftLinkPreview ?? undefined,
      media: hasUploadedMedia ? [...draftMediaItems] : undefined,
      mediaType: hasUploadedMedia
        ? firstMedia.kind === 'video'
          ? 'video'
          : isAi
            ? 'ai-image'
            : 'image'
        : isAi
          ? 'ai-image'
          : undefined,
      mediaScene: !hasUploadedMedia && isAi ? 'thai-ai-pavilion' : undefined,
      isAiGenerated: isAi,
      musicTrack: draftMusicTrack,
      audioMix:
        draftMusicTrack || draftMediaItems.some((m) => m.kind === 'video')
          ? normalizeAudioMix(draftAudioMix)
          : undefined,
      photoMotion:
        draftPhotoMotion.enabled &&
        hasUploadedMedia &&
        !draftMediaItems.some((m) => m.kind === 'video')
          ? { ...draftPhotoMotion }
          : undefined,
      likesCount: 1,
      likedByMe: true,
      myReaction: 'heart',
      sharesCount: 0,
      comments: [],
      privacy: draftPrivacy,
      // Separate data routing: Profile posts appear on Profile first, NOT on Main Feed until shared!
      origin: 'profile',
      publishedToFeed: false,
    };

    storyAudioEngine.stop();
    onPublishPost(newPost);

    // Reset composer cleanly without revoking published media URLs
    setDraftText('');
    setDraftLocation('');
    setDraftPrivacy('public');
    setDraftMediaMode('none');
    setDraftMediaItems([]);
    setDraftMusicTrack(undefined);
    setDraftAudioMix({ ...DEFAULT_AUDIO_MIX });
    setDraftPhotoMotion({ enabled: false, style: 'auto-beat', shuffleOrder: false });
    setDraftLinkPreview(null);
    setIsLoadingLinkPreview(false);
    setDismissedPreviewUrl(null);
    setMusicPickerOpen(false);
    setMediaEditorState(null);
    setUploadNotice(null);
    setShowLifeEvents(false);
    setComposerOpen(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    publishProfilePost();
  };

  return (
    <>
      {/* Always-mounted file inputs for reliable photo, video & camera capture */}
      <input
        ref={mediaFileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif,image/*,video/mp4,video/webm,video/quicktime,video/*"
        onChange={(e) => void handleFileInputChange(e)}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />
      <input
        ref={photoFileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif,image/*"
        onChange={(e) => void handleFileInputChange(e, 'photo')}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />
      <input
        ref={videoFileInputRef}
        type="file"
        multiple
        accept="video/mp4,video/webm,video/quicktime,video/*"
        onChange={(e) => void handleFileInputChange(e, 'video')}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />
      <input
        ref={cameraCaptureInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => void handleFileInputChange(e, 'photo')}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* Classic Facebook-Style Profile Post Composer Card */}
      <section
        aria-label="สร้างโพสต์บนโปรไฟล์ของคุณ"
        className="bg-white/95 rounded-[22px] p-3.5 sm:p-4 border border-[#EED8DC] shadow-[0_12px_30px_-16px_rgba(27,67,50,0.16)] space-y-3"
      >
        <div className="flex items-center gap-3">
          <div className="rounded-full p-[2px] bg-gradient-to-br from-[#ECD282] to-[#C89B2D] shrink-0">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                className="w-11 h-11 rounded-full object-cover object-top block"
              />
            ) : (
              <FeedPersonAvatar variant="ramida" name={displayName} sizeClass="w-11 h-11" />
            )}
          </div>

          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="flex-1 min-h-[46px] px-4 py-2 rounded-full bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#EED0D6] text-left text-sm font-medium text-[#355A49] transition-colors cursor-pointer"
          >
            คุณกำลังคิดอะไรอยู่?
          </button>
        </div>

        <div className="pt-2.5 border-t border-[#F4E2E6] grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={onStartLive}
            className="min-h-[40px] px-2 rounded-xl hover:bg-[#FDF2F4] text-xs sm:text-[13px] font-bold text-[#1B4332] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Video className="w-4.5 h-4.5 text-[#E04F54] shrink-0" />
            <span className="truncate">วิดีโอสด</span>
          </button>

          <button
            type="button"
            onClick={() => mediaFileInputRef.current?.click()}
            className="min-h-[40px] px-2 rounded-xl hover:bg-[#FDF2F4] text-xs sm:text-[13px] font-bold text-[#1B4332] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ImagePlus className="w-4.5 h-4.5 text-[#2F855A] shrink-0" />
            <span className="truncate">รูปภาพ/วิดีโอ</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowLifeEvents(true);
              setComposerOpen(true);
            }}
            className="min-h-[40px] px-2 rounded-xl hover:bg-[#FDF2F4] text-xs sm:text-[13px] font-bold text-[#1B4332] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Flag className="w-4.5 h-4.5 text-[#D4AF37] shrink-0" />
            <span className="truncate">เหตุการณ์สำคัญ</span>
          </button>
        </div>
      </section>

      {/* FULL-FEATURED CREATE POST MODAL (100% Feature Parity with Main Feed Composer + Profile Data Routing) */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="สร้างโพสต์ใหม่บนโปรไฟล์"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-[#FFFDFD] rounded-3xl p-5 border-2 border-[#D4AF37]/65 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[#F1DCE1]">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-[#1B4332]">สร้างโพสต์ใหม่</h3>
                <p className="text-[11px] font-medium text-[#5C7468]">
                  แสดงบนหน้าโปรไฟล์ของคุณก่อน (กดปุ่ม “แชร์” เพื่อส่งขึ้นหน้าฟีดหลักได้ทุกเมื่อ)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  storyAudioEngine.stop();
                  setMusicPickerOpen(false);
                  setMediaEditorState(null);
                  setComposerOpen(false);
                }}
                className="min-w-[38px] min-h-[38px] rounded-full hover:bg-[#FDF2F4] flex items-center justify-center text-[#1B4332] cursor-pointer shrink-0"
                aria-label="ปิดหน้าต่างสร้างโพสต์"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center gap-3">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    className="w-11 h-11 rounded-full object-cover object-top border border-[#D4AF37]/60 shrink-0 block"
                  />
                ) : (
                  <FeedPersonAvatar variant="ramida" name={displayName} sizeClass="w-11 h-11" />
                )}
                <div className="flex-1 min-w-0 space-y-1">
                  <p className="text-sm font-bold text-[#1B4332] truncate">{displayName}</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'public', label: 'สาธารณะ', icon: <Globe className="w-3 h-3" /> },
                        { id: 'followers', label: 'เพื่อน', icon: <Users className="w-3 h-3" /> },
                        { id: 'only-me', label: 'เฉพาะฉัน', icon: <Lock className="w-3 h-3" /> },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDraftPrivacy(opt.id)}
                        className={`min-h-[24px] px-2 rounded-lg text-[10.5px] font-bold inline-flex items-center gap-1 border transition-colors cursor-pointer ${
                          draftPrivacy === opt.id
                            ? 'bg-[#1B4332] text-[#F5DC8E] border-[#D4AF37]'
                            : 'bg-[#FDF2F4] text-[#1B4332] border-[#EED0D6]'
                        }`}
                      >
                        {opt.icon}
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-[#5C7468]">
                {draftLocation.trim() ? `📍 ${draftLocation.trim()}` : 'ไม่ระบุสถานที่ (เป็นส่วนตัว)'}
              </p>

              {/* Optional GPS & Smart Place Search Location Picker */}
              <LocationPickerField value={draftLocation} onChange={setDraftLocation} compact />
            </div>

            <textarea
              rows={3}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder={t.feedCreatePostPlaceholder}
              className="w-full p-3.5 rounded-2xl bg-[#FDF2F4] border border-[#EED0D6] text-sm text-[#1B4332] placeholder:text-[#6B8075] focus:outline-none focus:border-[#D4AF37] resize-none"
            />

            {/* Optional Life Event Quick Chips */}
            {showLifeEvents && (
              <div className="p-3 rounded-2xl bg-[#FDF2F4] border border-[#D4AF37]/45 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[#1B4332] inline-flex items-center gap-1.5">
                    <Smile className="w-3.5 h-3.5 text-[#C49B33]" />
                    <span>เลือกเหตุการณ์สำคัญในชีวิต</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowLifeEvents(false)}
                    className="text-[#5C7468] hover:text-[#1B4332] cursor-pointer"
                    aria-label="ซ่อนเหตุการณ์สำคัญ"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {LIFE_EVENT_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() =>
                        setDraftText((prev) => (prev.trim() ? `${prev.trim()}\n${tpl}` : tpl))
                      }
                      className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F8E2E7] border border-[#EED8DC] text-xs font-semibold text-[#1B4332] cursor-pointer"
                    >
                      {tpl}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Live Universal Link Preview & Automatic Media Embed */}
            {isLoadingLinkPreview && !draftLinkPreview && (
              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[#FDF2F4] border border-[#EED0D6] text-xs font-semibold text-[#1B4332]">
                <Loader2 className="w-4 h-4 animate-spin text-[#B58922] shrink-0" />
                <span>{t.linkPreviewLoading}</span>
              </div>
            )}
            {draftLinkPreview && (
              <LinkPreviewCard
                preview={draftLinkPreview}
                compact
                onRemove={() => {
                  const currentUrl = extractFirstUrl(draftText);
                  setDismissedPreviewUrl(currentUrl || draftLinkPreview.url);
                  setDraftLinkPreview(null);
                  setIsLoadingLinkPreview(false);
                }}
              />
            )}

            {/* Multi-Media Upload & Ordered Preview Grid (Max 10 Items per Post) */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-bold text-[#1B4332]">
                    แนบรูปภาพ / วิดีโอ (สูงสุด {MAX_MEDIA_PER_POST} รายการ)
                  </p>
                  {draftMediaItems.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#1B4332] text-[#F5DC8E] text-[10.5px] font-bold tabular-nums">
                      {draftMediaItems.length} / {MAX_MEDIA_PER_POST}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => cameraCaptureInputRef.current?.click()}
                  disabled={draftMediaItems.length >= MAX_MEDIA_PER_POST}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/60 text-[11px] font-bold text-[#1B4332] disabled:opacity-50 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-[#C49B33]" />
                  <span>ถ่ายรูปจากกล้อง</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={handleClearAllDraftMedia}
                  className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    draftMediaMode === 'none' && draftMediaItems.length === 0
                      ? 'bg-[#1B4332] text-[#F5DC8E] border border-[#D4AF37]'
                      : 'bg-[#FDF2F4] text-[#1B4332] border border-[#EED0D6] hover:border-[#D4AF37]'
                  }`}
                >
                  ข้อความอย่างเดียว
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setUploadNotice(null);
                    setDraftMediaMode('photo');
                    photoFileInputRef.current?.click();
                  }}
                  className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                    draftMediaMode === 'photo'
                      ? 'bg-[#1B4332] text-[#F5DC8E] border border-[#D4AF37]'
                      : 'bg-[#FDF2F4] text-[#1B4332] border border-[#EED0D6] hover:border-[#D4AF37]'
                  }`}
                >
                  <ImagePlus className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span>ภาพถ่าย</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setUploadNotice(null);
                    setDraftMediaMode('video');
                    videoFileInputRef.current?.click();
                  }}
                  className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                    draftMediaMode === 'video'
                      ? 'bg-[#1B4332] text-[#F5DC8E] border border-[#D4AF37]'
                      : 'bg-[#FDF2F4] text-[#1B4332] border border-[#EED0D6] hover:border-[#D4AF37]'
                  }`}
                >
                  <Video className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span>วิดีโอ</span>
                </button>

                <button
                  type="button"
                  disabled={!aiEnabled}
                  onClick={() => {
                    if (!aiEnabled) return;
                    setUploadNotice(null);
                    setDraftMediaMode('ai');
                  }}
                  title={
                    aiEnabled
                      ? 'สร้างหรือแนบเนื้อหาโดย AI (ติดป้ายเปิดเผยอัตโนมัติ)'
                      : 'ปิดฟีเจอร์ AI อยู่ (เปิดได้เองที่สวิตช์ AI)'
                  }
                  className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 ${
                    !aiEnabled
                      ? 'bg-[#F5ECEE] text-[#8E9E96] border border-[#E7D5D9] cursor-not-allowed opacity-70'
                      : draftMediaMode === 'ai'
                        ? 'bg-[#1B4332] text-[#F5DC8E] border border-[#D4AF37] cursor-pointer'
                        : 'bg-[#FDF2F4] text-[#1B4332] border border-[#EED0D6] hover:border-[#D4AF37] cursor-pointer'
                  }`}
                >
                  <Sparkles className={`w-3.5 h-3.5 shrink-0 ${aiEnabled ? 'text-[#D4AF37]' : 'text-[#9EAE9F]'}`} />
                  <span>{aiEnabled ? 'ภาพ AI' : 'ภาพ AI (ปิด)'}</span>
                </button>
              </div>

              {/* Validation / Max-10 Limit Alert */}
              {uploadNotice && (
                <p
                  role="alert"
                  className="text-xs font-semibold text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-xl px-3 py-2"
                >
                  {uploadNotice}
                </p>
              )}

              {/* Processing Indicator */}
              {isProcessingMedia && (
                <div className="px-3 py-2.5 rounded-xl bg-[#FDF2F4] border border-[#D4AF37]/50 text-xs font-semibold text-[#1B4332] text-center">
                  กำลังเตรียมภาพตัวอย่างและจัดเรียงไฟล์สื่อ...
                </div>
              )}

              {/* Multi-Media Ordered Preview Grid (1 to 10 items) */}
              {draftMediaItems.length > 0 ? (
                <div className="space-y-2.5">
                  {draftMediaMode === 'ai' && (
                    <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#1B4332] text-[#F5DC8E] border border-[#D4AF37] text-[11px] font-bold">
                      <span className="inline-flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>เนื้อหาที่สร้างโดย AI (จะแสดงป้ายนี้บนโพสต์ที่เผยแพร่)</span>
                      </span>
                    </div>
                  )}

                  <div
                    className={
                      draftMediaItems.length === 1
                        ? 'grid grid-cols-1 gap-2.5'
                        : 'grid grid-cols-2 sm:grid-cols-3 gap-2.5'
                    }
                  >
                    {draftMediaItems.map((item, idx) => {
                      const filterCls = getStoryEffectFilterClass(item.effectId);
                      const tintCls = getStoryEffectOverlayTintClass(item.effectId);
                      const hasCustomFrame = Boolean(
                        (item.cropAspect && item.cropAspect !== 'free') ||
                          (typeof item.mediaZoom === 'number' &&
                            Math.abs(item.mediaZoom - 1) > 0.01) ||
                          (typeof item.panNormX === 'number' && Math.abs(item.panNormX) > 0.01) ||
                          (typeof item.panNormY === 'number' && Math.abs(item.panNormY) > 0.01)
                      );
                      const transformCls = hasCustomFrame
                        ? getStoryVideoTransformClass(
                            item.mediaZoom ?? 1,
                            item.panNormX ?? 0,
                            item.panNormY ?? 0
                          )
                        : '';
                      const overlaysCount = item.overlays?.length ?? 0;

                      return (
                        <div
                          key={item.id}
                          className="relative rounded-2xl overflow-hidden border border-[#D4AF37]/65 bg-[#FAF0F2] flex flex-col"
                        >
                          <div
                            className={`relative w-full ${
                              draftMediaItems.length === 1
                                ? 'min-h-[180px] max-h-[290px]'
                                : 'aspect-square'
                            } ${
                              item.kind === 'video' || hasCustomFrame
                                ? 'bg-[#0F241B]'
                                : 'bg-[#FAF0F2]'
                            } flex items-center justify-center overflow-hidden`}
                          >
                            {item.kind === 'video' ? (
                              <video
                                ref={(el) => {
                                  if (el) applyVideoManualAudioMix(el, draftAudioMix, false);
                                }}
                                src={item.url}
                                poster={item.posterUrl}
                                controls
                                playsInline
                                preload="metadata"
                                muted={
                                  draftAudioMix.muteOriginal ||
                                  draftAudioMix.originalVolumePct <= 0
                                }
                                onLoadedMetadata={(e) => {
                                  applyVideoManualAudioMix(e.currentTarget, draftAudioMix, false);
                                }}
                                className={`w-full h-full max-h-[290px] object-contain object-center bg-[#0F241B] block ${filterCls} ${transformCls}`}
                              />
                            ) : (
                              <img
                                src={item.url}
                                alt={`ตัวอย่างสื่อลำดับที่ ${idx + 1}: ${item.fileName ?? ''}`}
                                className={`${
                                  draftMediaItems.length === 1 || hasCustomFrame
                                    ? 'w-full max-h-[290px] object-contain object-center'
                                    : 'w-full h-full object-cover object-top'
                                } block ${filterCls} ${transformCls}`}
                              />
                            )}

                            {tintCls && (
                              <div className={`absolute inset-0 pointer-events-none ${tintCls}`} />
                            )}

                            {item.overlays?.map((ov) => (
                              <div
                                key={ov.id}
                                className={`absolute z-10 max-w-[85%] pointer-events-none ${getStoryOverlayPositionClass(
                                  ov.xPct,
                                  ov.yPct,
                                  ov.zone
                                )}`}
                              >
                                <div
                                  className={`rounded-xl font-bold text-center break-words leading-snug ${
                                    draftMediaItems.length === 1
                                      ? 'px-3 py-1 text-xs'
                                      : 'px-2 py-0.5 text-[10px]'
                                  } ${getFeedTextOverlayBadgeClass(ov.styleVariant)}`}
                                >
                                  {ov.content}
                                </div>
                              </div>
                            ))}

                            <span className="absolute top-2 left-2 z-10 min-w-[24px] h-6 px-1.5 rounded-full bg-[#1B4332]/90 text-[#F5DC8E] border border-[#D4AF37]/80 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 tabular-nums shadow-xs">
                              <span>{idx + 1}</span>
                              {item.kind === 'video' && <Video className="w-3 h-3" />}
                            </span>

                            {(overlaysCount > 0 || (item.cropAspect && item.cropAspect !== 'free')) && (
                              <div className="absolute bottom-2 left-2 z-10 flex items-center gap-1 pointer-events-none">
                                {item.cropAspect && item.cropAspect !== 'free' && (
                                  <span className="px-2 py-0.5 rounded-full bg-black/65 text-[#F5DC8E] text-[10px] font-bold">
                                    {item.cropAspect}
                                  </span>
                                )}
                                {overlaysCount > 0 && (
                                  <span className="px-2 py-0.5 rounded-full bg-[#1B4332]/90 text-[#F5DC8E] border border-[#D4AF37]/60 text-[10px] font-bold">
                                    ข้อความ {overlaysCount}
                                  </span>
                                )}
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => handleRemoveMediaItem(item.id)}
                              aria-label={`ลบสื่อรายการที่ ${idx + 1}`}
                              title="ลบรายการนี้"
                              className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-[#1B4332]/90 hover:bg-[#B42318] text-white border border-[#D4AF37]/80 flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5 stroke-[2.5]" />
                            </button>
                          </div>

                          <div className="px-2 py-1.5 bg-white/95 border-t border-[#F1DCE1] flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-[10.5px] font-semibold text-[#1B4332] truncate max-w-[120px]">
                              {item.fileName ?? `สื่อที่ ${idx + 1}`}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setMediaEditorState({ itemId: item.id, initialTab: 'frame' })
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FDF2F4] hover:bg-[#1B4332] text-[#1B4332] hover:text-[#F5DC8E] border border-[#E6CFD5] text-[10px] font-bold transition-colors cursor-pointer"
                              >
                                <Crop className="w-3 h-3 shrink-0" />
                                <span>กรอบ/ซูม</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setMediaEditorState({ itemId: item.id, initialTab: 'text' })
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#1B4332] hover:bg-[#143326] text-[#F5DC8E] text-[10px] font-bold transition-colors cursor-pointer"
                              >
                                <Type className="w-3 h-3 shrink-0" />
                                <span>ใส่ข้อความ</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {draftMediaItems.length < MAX_MEDIA_PER_POST && (
                      <button
                        type="button"
                        onClick={() => mediaFileInputRef.current?.click()}
                        className={`${
                          draftMediaItems.length === 1
                            ? 'min-h-[60px] py-3 flex-row gap-2'
                            : 'aspect-square flex-col gap-1.5'
                        } rounded-2xl border-2 border-dashed border-[#D4AF37]/75 bg-[#FDF2F4]/80 hover:bg-[#F8E2E7] flex items-center justify-center text-center px-2 transition-colors cursor-pointer`}
                      >
                        <span className="w-8 h-8 rounded-full bg-white border border-[#D4AF37]/70 flex items-center justify-center text-[#C49B33]">
                          <Plus className="w-4.5 h-4.5" />
                        </span>
                        <span className="text-[11px] font-bold text-[#1B4332]">
                          เพิ่มสื่อ (อีก {MAX_MEDIA_PER_POST - draftMediaItems.length})
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] text-[11px]">
                    <span className="font-semibold text-[#3C5E4E] tabular-nums">
                      เลือกแล้ว {draftMediaItems.length} จาก {MAX_MEDIA_PER_POST} รายการ
                    </span>
                    <button
                      type="button"
                      onClick={handleClearAllDraftMedia}
                      className="inline-flex items-center gap-1 font-bold text-[#B42318] hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ล้างสื่อทั้งหมด</span>
                    </button>
                  </div>
                </div>
              ) : draftMediaMode === 'ai' ? (
                <div className="space-y-2">
                  <div className="relative rounded-2xl overflow-hidden border-2 border-[#D4AF37]/75 aspect-[16/9] bg-[#F8E9EC]">
                    <FeedPostSceneArtwork scene="thai-ai-pavilion" />
                    <div className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1B4332]/92 text-[#F5DC8E] border border-[#D4AF37] text-[11px] font-bold backdrop-blur-xs shadow-sm">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>เนื้อหาที่สร้างโดย AI</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDraftMediaMode('none')}
                      aria-label="ยกเลิกภาพ AI"
                      className="absolute top-2.5 right-2.5 z-10 min-h-[34px] px-2.5 py-1 rounded-full bg-[#1B4332]/90 hover:bg-[#B42318] text-white border border-[#D4AF37]/80 text-[11px] font-bold inline-flex items-center gap-1 shadow-md transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ลบรูป</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FDF2F4] border border-[#D4AF37]/45">
                    <p className="text-[11px] font-semibold text-[#8C6A1B]">
                      โพสต์นี้จะแสดงป้าย “เนื้อหาที่สร้างโดย AI” บนการ์ดโพสต์อัตโนมัติ
                    </p>
                    <button
                      type="button"
                      onClick={() => photoFileInputRef.current?.click()}
                      className="min-h-[32px] px-2.5 rounded-lg bg-white hover:bg-[#F8E2E7] border border-[#D4AF37]/70 text-[11px] font-bold text-[#1B4332] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#C49B33]" />
                      <span>อัปโหลดภาพ AI จากเครื่อง</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (draftMediaMode === 'video') {
                      videoFileInputRef.current?.click();
                    } else if (draftMediaMode === 'photo') {
                      photoFileInputRef.current?.click();
                    } else {
                      mediaFileInputRef.current?.click();
                    }
                  }}
                  className="w-full py-4 px-3 rounded-2xl border-2 border-dashed border-[#D4AF37]/70 bg-[#FDF2F4]/80 hover:bg-[#F9E5EA] transition-colors flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer"
                >
                  <span className="w-10 h-10 rounded-full bg-white border border-[#D4AF37]/60 flex items-center justify-center text-[#C49B33] shadow-xs">
                    <Upload className="w-5 h-5" />
                  </span>
                  <span className="text-xs sm:text-[13px] font-bold text-[#1B4332]">
                    {draftMediaMode === 'video'
                      ? 'แตะเพื่อเลือกไฟล์วิดีโอหลายไฟล์ (.mp4, .webm)'
                      : 'แตะเพื่อเลือกรูปภาพหรือวิดีโอหลายไฟล์พร้อมกัน'}
                  </span>
                  <span className="text-[11px] text-[#4C6B5D]">
                    เลือกได้สูงสุด {MAX_MEDIA_PER_POST} รายการต่อโพสต์ (.jpg, .png, .webp, .mp4, .webm)
                  </span>
                </button>
              )}
            </div>

            {/* Background Music Attachment Row */}
            <div className="space-y-2.5">
              {draftMusicTrack ? (
                <div className="space-y-2">
                  <FeedPostMusicBar
                    postKey="profile-composer-draft-music"
                    musicTrack={draftMusicTrack}
                    audioMix={draftAudioMix}
                    disableAutoStopOnScroll
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        storyAudioEngine.stop();
                        setMusicPickerOpen(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#FDF2F4] hover:bg-[#F7E3E9] border border-[#E5CDD3] text-[11px] font-bold text-[#1B4332] cursor-pointer"
                    >
                      เปลี่ยนเพลงประกอบ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        storyAudioEngine.stop();
                        setDraftMusicTrack(undefined);
                      }}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#B42318] hover:bg-red-50 cursor-pointer"
                    >
                      เอาเพลงออก
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    storyAudioEngine.stop();
                    setMusicPickerOpen(true);
                  }}
                  className="w-full py-2.5 px-3.5 rounded-2xl bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/60 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-[#1B4332] text-[#F5DC8E] flex items-center justify-center shrink-0">
                      <Music2 className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-extrabold text-[#1B4332] truncate">
                        เพิ่มเพลงประกอบโพสต์ (เพลงไทย • สากล • อารมณ์ • ไม่ติดลิขสิทธิ์)
                      </span>
                      <span className="block text-[10.5px] text-[#567064] truncate">
                        เปิดหน้าต่างเลือกเพลงแบบเต็มจอ ปรับระดับเสียงแยก และปิดเสียงต้นฉบับได้ตามต้องการ
                      </span>
                    </span>
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-white border border-[#E5CDD3] text-[11px] font-bold text-[#1B4332] shrink-0">
                    เลือกเพลง
                  </span>
                </button>
              )}

              {/* 100% Manual Separated Audio Track Controls */}
              {(draftMusicTrack || draftMediaItems.some((m) => m.kind === 'video')) && (
                <AudioMixControlPanel
                  value={draftAudioMix}
                  onChange={setDraftAudioMix}
                  hasVideoTrack={draftMediaItems.some((m) => m.kind === 'video')}
                  musicTrack={draftMusicTrack}
                  videoDurationSec={draftVideoDurationSec}
                  compact
                  onStartOffsetChangeLive={(sec) => {
                    if (!draftMusicTrack) return;
                    const st = storyAudioEngine.getState();
                    if (st.trackId === draftMusicTrack.id) {
                      storyAudioEngine.setStartAtSec(sec, true);
                    } else {
                      void storyAudioEngine.playTrack(draftMusicTrack, {
                        loop: true,
                        volume: Math.max(0.08, draftAudioMix.musicVolumePct / 100),
                        startAtSec: sec,
                      });
                    }
                  }}
                />
              )}

              {/* Auto Photo-Beat Motion & Effects Engine */}
              {draftMediaItems.length > 0 &&
                !draftMediaItems.some((m) => m.kind === 'video') &&
                (() => {
                  const musicDurSec =
                    draftAudioMix.musicDurationMode === 'manual' &&
                    draftAudioMix.musicClipDurationSec
                      ? draftAudioMix.musicClipDurationSec
                      : draftMusicTrack?.durationSec ??
                        parseDurationLabelSec(draftMusicTrack?.durationLabel) ??
                        null;
                  const autoIntervalSec = resolvePhotoMotionIntervalSec(
                    draftMediaItems.length,
                    draftPhotoMotion.style,
                    musicDurSec
                  );
                  const totalCycleSec = Math.round(autoIntervalSec * draftMediaItems.length);
                  const motionPresets: Array<{ id: PhotoMotionStyle; label: string }> = [
                    { id: 'auto-beat', label: 'ออโต้ตามเพลง' },
                    { id: 'cinematic-chill', label: 'ชิลล์ละมุน' },
                    { id: 'upbeat-pop', label: 'จังหวะสนุก' },
                    { id: 'shuffle-dynamic', label: 'สุ่มจังหวะ' },
                  ];

                  return (
                    <div className="p-3 rounded-2xl bg-gradient-to-br from-[#FFF9EC] via-[#FFFDFD] to-[#FDF2F4] border border-[#D4AF37]/60 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-8 h-8 rounded-xl bg-[#1B4332] text-[#F5DC8E] flex items-center justify-center shrink-0">
                            <Film className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-[#1B4332] truncate">
                              Auto Photo-Beat สไลด์เคลื่อนไหวอัตโนมัติ
                            </p>
                            <p className="text-[10.5px] text-[#557063] truncate">
                              {draftPhotoMotion.enabled
                                ? `${draftMediaItems.length} รูป • ~${autoIntervalSec.toFixed(1)} วิ/ภาพ (รอบละ ${totalCycleSec} วิ) พร้อมซูม/แพนอัตโนมัติ`
                                : 'เปลี่ยนรูปหลายใบให้เลื่อนตามจังหวะเพลงและซูมละมุนอัตโนมัติใน 1 แตะ'}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={draftPhotoMotion.enabled}
                          onClick={() =>
                            setDraftPhotoMotion((prev) => ({ ...prev, enabled: !prev.enabled }))
                          }
                          className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold transition-colors cursor-pointer shrink-0 ${
                            draftPhotoMotion.enabled
                              ? 'bg-[#1B4332] text-[#F6DE92] border border-[#D4AF37]'
                              : 'bg-white text-[#1B4332] border border-[#E5CDD3] hover:bg-[#FDF2F4]'
                          }`}
                        >
                          {draftPhotoMotion.enabled ? 'เปิดใช้งานแล้ว' : 'เปิดอัตโนมัติ'}
                        </button>
                      </div>

                      {draftPhotoMotion.enabled && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {motionPresets.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() =>
                                setDraftPhotoMotion((prev) => ({
                                  ...prev,
                                  style: preset.id,
                                  shuffleOrder:
                                    preset.id === 'shuffle-dynamic' ? true : prev.shuffleOrder,
                                }))
                              }
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                                draftPhotoMotion.style === preset.id
                                  ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37]'
                                  : 'bg-white text-[#1B4332] border-[#E5CDD3] hover:bg-[#FDF2F4]'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                          {draftMediaItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraftPhotoMotion((prev) => ({
                                  ...prev,
                                  shuffleOrder: !prev.shuffleOrder,
                                }))
                              }
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 transition-colors cursor-pointer ${
                                draftPhotoMotion.shuffleOrder
                                  ? 'bg-[#D4AF37] text-[#143326] border-[#B89228]'
                                  : 'bg-white text-[#526E61] border-[#E5CDD3] hover:bg-[#FDF2F4]'
                              }`}
                            >
                              <Shuffle className="w-3 h-3" />
                              <span>สุ่มลำดับรูป</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}
            </div>

            {/* Sticky Bottom Footer Actions */}
            <div className="sticky bottom-0 z-20 -mx-5 -mb-5 px-4 py-3 bg-[#FFFDFD]/96 backdrop-blur-md border-t border-[#EED6DC] rounded-b-3xl shadow-[0_-6px_20px_rgba(27,67,50,0.06)]">
              <div className="flex items-center justify-between gap-2.5">
                {onOpenStudio ? (
                  <button
                    type="button"
                    onClick={() => {
                      storyAudioEngine.stop();
                      setMusicPickerOpen(false);
                      setMediaEditorState(null);
                      setComposerOpen(false);
                      onOpenStudio();
                    }}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/60 text-xs font-bold text-[#1B4332] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Clapperboard className="w-4 h-4 text-[#C49B33]" />
                    <span>Pop Studio</span>
                  </button>
                ) : (
                  <span />
                )}

                <button
                  type="submit"
                  disabled={!canPublishPost}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    publishProfilePost();
                  }}
                  className={`flex-1 sm:flex-none min-h-[42px] px-6 rounded-xl text-sm font-bold shadow-sm transition-colors touch-manipulation ${
                    canPublishPost
                      ? 'bg-[#D4AF37] hover:bg-[#C39B28] text-white cursor-pointer'
                      : 'bg-[#E5D3A1] text-white/80 cursor-not-allowed'
                  }`}
                >
                  {isProcessingMedia ? 'กำลังเตรียมสื่อ...' : 'โพสต์ลงโปรไฟล์'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* FULL-SIZE STORY-STYLE MUSIC SELECTOR MODAL */}
      {composerOpen && musicPickerOpen && (
        <FeedPostMusicPickerModal
          selectedTrack={draftMusicTrack}
          audioMix={draftAudioMix}
          onAudioMixChange={setDraftAudioMix}
          hasVideoTrack={draftMediaItems.some((m) => m.kind === 'video')}
          videoDurationSec={draftVideoDurationSec}
          onSelectTrack={(track) => {
            const isSame = draftMusicTrack?.id === track.id;
            const hasVideo = draftMediaItems.some((m) => m.kind === 'video');
            setDraftMusicTrack(track);
            if (!track.youtubeVideoId) {
              void enrichTrackWithYouTubeVideoId(track).then((enriched) => {
                if (enriched.youtubeVideoId) {
                  setDraftMusicTrack((prev) =>
                    prev && prev.id === track.id
                      ? {
                          ...prev,
                          youtubeVideoId: enriched.youtubeVideoId,
                          youtubeUrl: enriched.youtubeUrl,
                        }
                      : prev
                  );
                }
              });
            }
            if (!isSame) {
              setDraftAudioMix((prev) => ({
                ...prev,
                musicStartSec: 0,
                musicDurationMode: hasVideo
                  ? 'auto-video'
                  : track.isUserUploaded
                    ? 'full'
                    : 'manual',
                musicClipDurationSec:
                  hasVideo || track.isUserUploaded
                    ? undefined
                    : STANDARD_MUSIC_PREVIEW_DURATION_SEC,
              }));
            }
            setMusicPickerOpen(false);
            announce(`เลือกเพลงประกอบ “${track.title}” แล้ว`);
          }}
          onRemoveTrack={() => {
            storyAudioEngine.stop();
            setDraftMusicTrack(undefined);
            setMusicPickerOpen(false);
            announce('นำเพลงประกอบออกจากโพสต์แล้ว');
          }}
          onClose={() => setMusicPickerOpen(false)}
        />
      )}

      {/* STORY-STYLE MEDIA & MUSIC EDITOR MODAL */}
      {composerOpen && mediaEditorState && (
        <FeedPostMediaEditorModal
          item={
            mediaEditorState.itemId
              ? draftMediaItems.find((m) => m.id === mediaEditorState.itemId)
              : undefined
          }
          musicTrack={draftMusicTrack}
          audioMix={draftAudioMix}
          photoMotion={draftPhotoMotion}
          photoCount={draftMediaItems.filter((m) => m.kind === 'image').length}
          videoDurationSec={draftVideoDurationSec}
          initialTab={mediaEditorState.initialTab}
          onClose={() => setMediaEditorState(null)}
          onSave={({ updatedItem, musicTrack, audioMix, photoMotion }) => {
            if (updatedItem) {
              setDraftMediaItems((prev) =>
                prev.map((m) => (m.id === updatedItem.id ? updatedItem : m))
              );
            }
            setDraftMusicTrack(musicTrack);
            if (musicTrack && !musicTrack.youtubeVideoId) {
              void enrichTrackWithYouTubeVideoId(musicTrack).then((enriched) => {
                if (enriched.youtubeVideoId) {
                  setDraftMusicTrack((prev) =>
                    prev && prev.id === musicTrack.id
                      ? {
                          ...prev,
                          youtubeVideoId: enriched.youtubeVideoId,
                          youtubeUrl: enriched.youtubeUrl,
                        }
                      : prev
                  );
                }
              });
            }
            if (audioMix) {
              setDraftAudioMix(normalizeAudioMix(audioMix));
            }
            if (photoMotion) {
              setDraftPhotoMotion(photoMotion);
            }
            setMediaEditorState(null);
            announce('บันทึกการแต่งสื่อและเพลงประกอบเรียบร้อยแล้ว');
          }}
        />
      )}
    </>
  );
};
