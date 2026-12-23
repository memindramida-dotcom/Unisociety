import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookmarkCheck,
  Camera,
  Check,
  Clapperboard,
  Crop,
  Film,
  Globe,
  Heart,
  Home,
  ImagePlus,
  Loader2,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Pause,
  Pin,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  Shuffle,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Type,
  Upload,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  INITIAL_FEED_POSTS,
  LIVE_STREAMERS,
  TRENDING_HASHTAGS,
} from '../../config/feedMockData';
import type {
  CanonicalReactionKind,
  FeedComment,
  FeedLinkPreview,
  FeedMediaItem,
  FeedPost,
  LiveStreamer,
  PhotoMotionConfig,
  PhotoMotionStyle,
  PostCommentPermission,
  PostPrivacySetting,
} from '../../types/feed';
import type { PopSocialRouteId, UserIdentity } from '../../types/popsocial';
import type { ProfileTargetDescriptor } from '../profile/profileExtrasStorage';
import {
  enqueuePendingSupabasePost,
  flushPendingSupabasePosts,
  isNonRetryableSupabaseError,
} from '../../utils/supabasePostOutbox';
import { PopSocialMessenger } from '../messenger/PopSocialMessenger';
import type { SharedFeedPostCard } from '../messenger/messengerTypes';
import { PopLiveArena } from '../live/PopLiveArena';
import { FeedOrganicPagesShelf, FeedPagePostCard } from '../community/FeedPageCards';
import {
  POPSOCIAL_PAGES_SYNC_EVENT,
  STORAGE_KEY_FOLLOWED_PAGES,
  STORAGE_KEY_PAGES_LIST,
  addPagePostFeedComment,
  computeOrganicPageRecommendations,
  deletePagePostFeedComment,
  editPagePostFeedComment,
  emitPagesSyncEvent,
  loadFollowedPages,
  loadPagesList,
  pinPagePostFeedComment,
  reactPagePostFeedComment,
  type CreatorPageItem,
} from '../community/pagesAndGroupsTypes';
import { useAppLanguage } from '../../context/AppLanguageContext';
import { useAiFeaturesEnabled } from '../../utils/aiPreferenceStore';
import {
  getStoredPiSession,
  isAuthenticatedPiSession,
  subscribePiSession,
} from '../../utils/piIntegration';
import { openLoginModal } from '../EntryChoiceModal';
import { auth } from '../../firebase';
import {
  addNotInterestedPostId,
  buildPostPermalink,
  createSupabasePost,
  fetchSupabaseFriendAndOwnPosts,
  fetchSupabaseFriendships,
  fetchSupabaseLiveRooms,
  fetchSupabasePostById,
  fetchSupabaseProfilesByIds,
  fetchSupabasePublicDiscoveryPosts,
  filterOutNegativeSignals,
  formatSupabaseError,
  getAcceptedFriendIdsFromRows,
  getBlockedUserIdsFromRows,
  isRealAccountUid,
  isSupabaseConfigured,
  loadBlockedUserIds,
  loadNotInterestedPostIds,
  sanitizeMediaUrls,
  saveBlockedUserIds,
  subscribeSupabaseLiveRooms,
  upsertSupabaseProfile,
  type SupabaseLiveRoomRecord,
  type SupabasePostRecord,
} from '../../lib/supabaseClient';
import {
  extractFirstUrl,
  fetchUniversalLinkPreview,
  resolveClientMediaEmbed,
} from '../../utils/linkPreview';
import { enrichTrackWithYouTubeVideoId } from '../../utils/youtubeResolver';
import { AutoPostLinkPreview, LinkPreviewCard } from './LinkPreviewCard';
import { SectionErrorBoundary } from '../common/SectionErrorBoundary';
import { copyTextWithFallback } from '../../utils/clipboard';
import {
  FeedPersonAvatar,
  FeedPostSceneArtwork,
  PopSocialGoldLogoIcon,
} from './FeedArtwork';
import {
  FeedMediaGallery,
  FeedPostMusicBar,
  stopFeedPostAudioIfActive,
} from './FeedMediaGallery';
import { FeedPostMusicPickerModal } from './FeedPostMusicPickerModal';
import {
  FeedPostMediaEditorModal,
  getFeedTextOverlayBadgeClass,
  type FeedMediaEditorTab,
} from './FeedPostMediaEditorModal';
import {
  getStoryEffectFilterClass,
  getStoryEffectOverlayTintClass,
  getStoryOverlayPositionClass,
  getStoryVideoTransformClass,
  type StoryMusicTrack,
} from './storiesAndClipsData';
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
import { AudioMixControlPanel } from './AudioMixControlPanel';
import {
  ReactionSummaryPill,
  ReactionTriggerButton,
} from './AnimatedReactionBar';
import { PostOptionsModal, type PostEditUpdates } from './PostOptionsModal';
import { FeedCommentSection, countAllComments } from './FeedCommentSection';
import { FeedVideoViewerModal } from './FeedVideoViewerModal';
import { LocationPickerField } from './LocationPickerField';
import { FeedStoriesAndClipsShelf } from './FeedStoriesAndClipsShelf';
import {
  MAX_MEDIA_PER_POST,
  isSupportedImageFile,
  isSupportedVideoFile,
  prepareMediaFile,
} from '../../utils/feedMediaStorage';
import { formatThaiRelativeTime } from '../../utils/relativeTime';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAccountSync } from '../../context/AccountSyncContext';
import { AccountSyncControl } from '../common/AccountSyncControl';
import {
  getFeedClipMuted,
  registerFeedInlineVideo,
  requestFeedInlineVideoActive,
  resetGlobalFeedMuted,
  setFeedClipMuted,
  setFeedInlineAutoplaySuspended,
  subscribeFeedClipMuted,
} from '../../utils/feedInlineAutoplay';
import { stopAllFeedAndEmbeddedMedia } from '../../utils/singleAudioManager';
import {
  videoAudioDubEngine,
  type ContentLanguageCode,
  type VideoDubSnapshot,
} from '../../utils/contentTranslation';
import {
  PostTextTranslationBlock,
  VideoAudioLanguageControl,
  VideoTranslatedSubtitleBar,
  useTranslationPreferences,
} from './ContentTranslationControls';
import AutoBeautyProfileEngine from '../AutoBeautyProfileEngine';
import PopStudioUltraEngine from '../PopStudioUltraEngine';

interface FeedSceneAutoplayCardProps {
  postId: string;
  scene: NonNullable<FeedPost['mediaScene']>;
  isAiGenerated?: boolean;
  videoDuration?: string;
  audioScriptText?: string;
  onOpenFullScreen: () => void;
  onAnnounce: (msg: string) => void;
}

const FeedSceneAutoplayCard: React.FC<FeedSceneAutoplayCardProps> = ({
  postId,
  scene,
  isAiGenerated,
  videoDuration,
  audioScriptText,
  onOpenFullScreen,
  onAnnounce,
}) => {
  const clipId = `feed-scene-${postId}`;
  const dubOwnerId = `scene-dub-${postId}`;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { audioTargetLang } = useTranslationPreferences();
  const [audioMode, setAudioMode] = useState<'original' | 'translated'>('original');
  const [dubSnapshot, setDubSnapshot] = useState<VideoDubSnapshot>(() =>
    videoAudioDubEngine.getSnapshot()
  );
  const [isActive, setIsActive] = useState(false);
  const [isMuted, setIsMuted] = useState<boolean>(() => getFeedClipMuted(clipId));
  const [progressPct, setProgressPct] = useState(0);

  useEffect(() => {
    setIsMuted(getFeedClipMuted(clipId));
    return subscribeFeedClipMuted(clipId, setIsMuted);
  }, [clipId]);

  useEffect(() => {
    setDubSnapshot(videoAudioDubEngine.getSnapshot());
    const unsub = videoAudioDubEngine.subscribe(setDubSnapshot);
    return () => {
      unsub();
      videoAudioDubEngine.stop(dubOwnerId);
    };
  }, [dubOwnerId]);

  useEffect(() => {
    if (audioMode !== 'translated') {
      videoAudioDubEngine.stop(dubOwnerId);
      return;
    }
    if (!isActive || isMuted) {
      videoAudioDubEngine.pause(dubOwnerId);
      return;
    }
    void videoAudioDubEngine.startTranslatedAudio({
      ownerId: dubOwnerId,
      scriptText: audioScriptText ?? '',
      targetLang: audioTargetLang,
      loop: true,
    });
  }, [audioMode, isActive, isMuted, audioTargetLang, audioScriptText, dubOwnerId]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    return registerFeedInlineVideo(clipId, el, setIsActive);
  }, [clipId]);

  useEffect(() => {
    if (!isActive) return;
    const parts = (videoDuration ?? '0:24').split(':').map((n) => Number.parseInt(n, 10));
    const totalSec =
      parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])
        ? Math.max(8, parts[0] * 60 + parts[1])
        : 24;
    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dtSec = Math.min(0.25, (now - lastTs) / 1000);
      lastTs = now;
      setProgressPct((prev) => {
        const next = prev + (dtSec / totalSec) * 100;
        return next >= 100 ? 0 : next;
      });
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isActive, videoDuration]);

  return (
    <div
      ref={containerRef}
      className="relative mt-3.5 rounded-2xl overflow-hidden border border-[#EED8DC] aspect-[16/10] bg-[#F8E9EC]"
    >
      <FeedPostSceneArtwork scene={scene} isPlaying={isActive} />

      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-1.5 pointer-events-none">
        {isAiGenerated && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1B4332]/90 text-[#F5DC8E] border border-[#D4AF37]/80 text-[11px] sm:text-xs font-bold backdrop-blur-xs shadow-sm">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>เนื้อหาที่สร้างโดย AI</span>
          </div>
        )}

        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 text-white text-[11px] font-bold backdrop-blur-xs tabular-nums">
          <Clapperboard className="w-3.5 h-3.5 text-[#F0D27D]" />
          <span>PopClips · {videoDuration ?? '0:24'}</span>
        </div>
      </div>

      {/* Tap video body -> Open Full-Screen Video Viewer (play icon fades cleanly while playing inline) */}
      <button
        type="button"
        onClick={onOpenFullScreen}
        aria-label="เปิดดูคลิปเต็มจอ"
        className={`absolute inset-0 flex items-center justify-center transition-opacity cursor-pointer group touch-manipulation ${
          isActive
            ? 'bg-black/0 hover:bg-black/15'
            : 'bg-black/10 hover:bg-black/22'
        }`}
      >
        <span
          className={`w-14 h-14 rounded-full bg-black/55 border-2 border-white/85 text-white flex items-center justify-center shadow-xl transition-all group-hover:scale-105 ${
            isActive ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'
          }`}
        >
          <Play className="w-7 h-7 ml-0.5 fill-white" />
        </span>
      </button>

      {/* Translated Subtitle / Safe Fallback Overlay */}
      {audioMode === 'translated' && isActive && (
        <div className="absolute bottom-14 inset-x-3 z-20 pointer-events-none">
          <VideoTranslatedSubtitleBar
            mode={audioMode}
            dubSnapshot={dubSnapshot}
            ownerId={dubOwnerId}
            audioTargetLang={audioTargetLang}
            isMuted={isMuted}
            onRestoreOriginal={() => {
              setAudioMode('original');
              videoAudioDubEngine.stop(dubOwnerId);
            }}
            compact
          />
        </div>
      )}

      {/* Bottom-Right Independent Video Audio Language + Mute/Unmute Controls */}
      <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5">
        <VideoAudioLanguageControl
          mode={audioMode}
          audioTargetLang={audioTargetLang}
          dubState={dubSnapshot.ownerId === dubOwnerId ? dubSnapshot.state : undefined}
          variant="inline"
          menuAlign="right"
          menuDirection="up"
          onSelectOriginal={() => {
            setAudioMode('original');
            videoAudioDubEngine.stop(dubOwnerId);
            onAnnounce('สลับกลับเป็นเสียงต้นฉบับแล้ว');
          }}
          onSelectTranslatedLanguage={(_lang: ContentLanguageCode) => {
            setAudioMode('translated');
            setFeedClipMuted(clipId, false);
            storyAudioEngine.stop();
            if (!isActive) {
              requestFeedInlineVideoActive(clipId);
            }
          }}
        />

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            const nextMuted = !isMuted;
            setFeedClipMuted(clipId, nextMuted);
            storyAudioEngine.stop();
            if (nextMuted) {
              videoAudioDubEngine.pause(dubOwnerId);
            } else if (!isActive) {
              requestFeedInlineVideoActive(clipId);
            }
            onAnnounce(nextMuted ? 'ปิดเสียงทั้งหมดบนหน้าฟีดแล้ว' : 'เปิดเสียงบนหน้าฟีดแล้ว');
          }}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          aria-label={isMuted ? 'เปิดเสียงวิดีโอ' : 'ปิดเสียงวิดีโอ'}
          aria-pressed={!isMuted}
          className="min-h-[38px] px-3 py-1.5 rounded-full bg-[#1B4332]/90 hover:bg-[#1B4332] text-white border border-[#D4AF37]/80 text-xs font-bold inline-flex items-center gap-1.5 shadow-md cursor-pointer touch-manipulation"
        >
          {isMuted ? (
            <>
              <VolumeX className="w-4 h-4 text-[#F3D88B]" />
              <span>ปิดเสียง</span>
            </>
          ) : (
            <>
              <Volume2 className="w-4 h-4 text-[#F3D88B]" />
              <span>เปิดเสียง</span>
            </>
          )}
        </button>
      </div>

      {/* Live Video Progress Line along Bottom Edge */}
      <div className="pointer-events-none absolute bottom-0 inset-x-0 z-10 h-1 bg-white/30">
        <div
          className="h-full bg-[#D4AF37] transition-[width] duration-150"
          style={{ width: `${isActive ? progressPct : 0}%` }}
        />
      </div>
    </div>
  );
};

interface PopSocialFeedPageProps {
  user: UserIdentity;
  onNavigateRoute: (route: PopSocialRouteId) => void;
  onOpenProfile?: (target: ProfileTargetDescriptor | null) => void;
  onOpenPagesAndGroups?: (pageId?: string | null) => void;
  onBackToHub: () => void;
  onBackToHome: () => void;
}

type DraftMediaMode = 'none' | 'photo' | 'video' | 'ai';

export const PopSocialFeedPage: React.FC<PopSocialFeedPageProps> = ({
  user,
  onNavigateRoute,
  onOpenProfile,
  onOpenPagesAndGroups,
  onBackToHub,
  onBackToHome,
}) => {
  const { announce } = useAccessibility();
  const { t } = useAppLanguage();
  const {
    currentUserId,
    effectiveUser,
    isCloudSynced,
    isOwnPost,
    posts,
    clips,
    updatePopClip,
    setPostsSynced: setPosts,
    upsertPost,
    togglePinPost,
    hidePost,
    archivePost,
    trashPost,
    restoreArchivedPost,
    restoreTrashedPost,
  } = useAccountSync();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>(() => loadBlockedUserIds());
  const [notInterestedPostIds, setNotInterestedPostIds] = useState<string[]>(() =>
    loadNotInterestedPostIds()
  );

  // 100% user-controlled persistent AI features toggle (Zero-PII localStorage)
  const [aiEnabled, setAiEnabled] = useAiFeaturesEnabled();

  // Composer Modal & Multi-File Upload state (max 10 items per post, location strictly optional)
  const [composerOpen, setComposerOpen] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [draftLocation, setDraftLocation] = useState('');
  const [draftMediaMode, setDraftMediaMode] = useState<DraftMediaMode>('none');

  useEffect(() => {
    if (!aiEnabled && draftMediaMode === 'ai') {
      setDraftMediaMode('none');
    }
  }, [aiEnabled, draftMediaMode]);
  const [draftMediaItems, setDraftMediaItems] = useState<FeedMediaItem[]>([]);
  const [draftMusicTrack, setDraftMusicTrack] = useState<StoryMusicTrack | undefined>(undefined);
  const [draftAudioMix, setDraftAudioMix] = useState<AudioMixSettings>(() => ({
    ...DEFAULT_AUDIO_MIX,
  }));
  const [draftPhotoMotion, setDraftPhotoMotion] = useState<PhotoMotionConfig>({
    enabled: false,
    style: 'auto-beat',
    shuffleOrder: false,
  });
  const [draftVideoDurationSec, setDraftVideoDurationSec] = useState<number | undefined>(undefined);
  const [musicPickerOpen, setMusicPickerOpen] = useState(false);
  const [draftLinkPreview, setDraftLinkPreview] = useState<FeedLinkPreview | null>(null);
  const [isLoadingLinkPreview, setIsLoadingLinkPreview] = useState(false);
  const [dismissedPreviewUrl, setDismissedPreviewUrl] = useState<string | null>(null);

  // Live automatic link preview & media embed detection while typing/pasting any URL in Create Post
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
  const [mediaEditorState, setMediaEditorState] = useState<{
    itemId?: string;
    initialTab: FeedMediaEditorTab;
  } | null>(null);
  const [isProcessingMedia, setIsProcessingMedia] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  // Facebook-standard Global Feed Mute: always start Muted on Feed entry & stop ALL YouTube/Feed media on exit
  useEffect(() => {
    resetGlobalFeedMuted();
    storyAudioEngine.setMuted(true);
    storyAudioEngine.stop();
    return () => {
      stopAllFeedAndEmbeddedMedia();
      storyAudioEngine.stop();
      resetGlobalFeedMuted();
    };
  }, []);

  // Always-mounted file inputs so synchronous .click() works reliably across iOS/Android/WebView/Desktop
  const mediaFileInputRef = useRef<HTMLInputElement | null>(null);
  const photoFileInputRef = useRef<HTMLInputElement | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const createdObjectUrlsRef = useRef<string[]>([]);

  // Live Stream Viewer & All-Live Modal state
  const [allLiveOpen, setAllLiveOpen] = useState(false);
  const [activeLive, setActiveLive] = useState<LiveStreamer | null>(null);
  const [supabaseLiveRooms, setSupabaseLiveRooms] = useState<SupabaseLiveRoomRecord[]>([]);
  const [liveBeautyEngineOpen, setLiveBeautyEngineOpen] = useState(false);
  const [liveUltraStudioOpen, setLiveUltraStudioOpen] = useState(false);
  const [popLiveArenaOpen, setPopLiveArenaOpen] = useState(false);
  const [liveMuted, setLiveMuted] = useState(false);
  const [liveHearts, setLiveHearts] = useState(0);
  const [liveChatInput, setLiveChatInput] = useState('');
  const [liveChatMessages, setLiveChatMessages] = useState<
    Record<string, Array<{ id: string; author: string; text: string }>>
  >({});

  // Subscribe to Supabase Realtime active `live_rooms` (is_live = true) + tab-focus refresh fallback
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let disposed = false;
    const unsubscribe = subscribeSupabaseLiveRooms((rows) => {
      if (!disposed) setSupabaseLiveRooms(rows);
    });
    const onVisibilityRefresh = () => {
      if (document.visibilityState !== 'visible') return;
      void fetchSupabaseLiveRooms({ allowNetwork: true }).then((rows) => {
        if (!disposed) setSupabaseLiveRooms(rows);
      });
    };
    document.addEventListener('visibilitychange', onVisibilityRefresh);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityRefresh);
      unsubscribe();
    };
  }, []);

  const combinedLiveStreamers = useMemo<LiveStreamer[]>(() => {
    const cloudStreamers: LiveStreamer[] = supabaseLiveRooms
      .filter((r) => r.is_live)
      .map((room) => ({
        id: room.id,
        name: room.host_name || 'สมาชิก UniSociety',
        avatarVariant: 'milin',
        title: room.title || 'ถ่ายทอดสดจาก UniSociety',
        category: room.category || 'Live',
        viewers: Math.max(0, Number(room.viewer_count ?? 0)),
        initialChat: [],
      }));
    const seen = new Set(cloudStreamers.map((s) => s.id));
    return [...cloudStreamers, ...LIVE_STREAMERS.filter((s) => !seen.has(s.id))];
  }, [supabaseLiveRooms]);

  // Timeline interactive states
  const [communityPages, setCommunityPages] = useState<CreatorPageItem[]>(() => loadPagesList());
  const [followedCommunityPages, setFollowedCommunityPages] = useState<string[]>(() =>
    loadFollowedPages()
  );

  // Live-sync whenever user follows/creates/posts on Pages inside PagesAndGroupsHub
  useEffect(() => {
    const syncPagesFromStorage = () => {
      setCommunityPages(loadPagesList());
      setFollowedCommunityPages(loadFollowedPages());
    };
    window.addEventListener(POPSOCIAL_PAGES_SYNC_EVENT, syncPagesFromStorage);
    window.addEventListener('storage', syncPagesFromStorage);
    return () => {
      window.removeEventListener(POPSOCIAL_PAGES_SYNC_EVENT, syncPagesFromStorage);
      window.removeEventListener('storage', syncPagesFromStorage);
    };
  }, []);

  const handleToggleFollowCommunityPage = (pageId: string) => {
    const alreadyFollowed = followedCommunityPages.includes(pageId);
    const nextFollowed = alreadyFollowed
      ? followedCommunityPages.filter((id) => id !== pageId)
      : [...followedCommunityPages, pageId];
    const nextPages = communityPages.map((p) =>
      p.id === pageId
        ? { ...p, followersCount: Math.max(0, p.followersCount + (alreadyFollowed ? -1 : 1)) }
        : p
    );
    setFollowedCommunityPages(nextFollowed);
    setCommunityPages(nextPages);
    try {
      localStorage.setItem(STORAGE_KEY_FOLLOWED_PAGES, JSON.stringify(nextFollowed));
      localStorage.setItem(STORAGE_KEY_PAGES_LIST, JSON.stringify(nextPages));
      emitPagesSyncEvent();
    } catch {
      // ignore quota errors
    }
    const target = communityPages.find((p) => p.id === pageId);
    if (target) {
      announce(
        alreadyFollowed
          ? `เลิกติดตามเพจ ${target.name} แล้ว`
          : `กำลังติดตามเพจ ${target.name} แล้ว`
      );
    }
  };

  const handleToggleLikeCommunityPagePost = (
    pageId: string,
    postId: string,
    reactionKind?: CanonicalReactionKind
  ) => {
    const nextPages = communityPages.map((p) => {
      if (p.id !== pageId) return p;
      let likeDelta = 0;
      const nextPosts = p.posts.map((post) => {
        if (post.id !== postId) return post;
        const currentReaction = post.likedByMe ? post.myReaction ?? 'like' : undefined;
        let nextLiked: boolean;
        let nextReaction: CanonicalReactionKind | undefined;

        if (reactionKind) {
          if (currentReaction === reactionKind) {
            nextLiked = false;
            nextReaction = undefined;
          } else {
            nextLiked = true;
            nextReaction = reactionKind;
          }
        } else {
          if (post.likedByMe) {
            nextLiked = false;
            nextReaction = undefined;
          } else {
            nextLiked = true;
            nextReaction = 'like';
          }
        }

        likeDelta = (nextLiked ? 1 : 0) - (post.likedByMe ? 1 : 0);
        return {
          ...post,
          likedByMe: nextLiked,
          myReaction: nextReaction,
          likes: Math.max(0, post.likes + likeDelta),
        };
      });
      return {
        ...p,
        likesCount: Math.max(0, p.likesCount + likeDelta),
        posts: nextPosts,
      };
    });
    setCommunityPages(nextPages);
    try {
      localStorage.setItem(STORAGE_KEY_PAGES_LIST, JSON.stringify(nextPages));
      emitPagesSyncEvent();
    } catch {
      // ignore
    }
  };

  const handleShareCommunityPagePost = (
    page: CreatorPageItem,
    post: CreatorPageItem['posts'][number]
  ) => {
    const nextPages = communityPages.map((p) =>
      p.id !== page.id
        ? p
        : {
            ...p,
            posts: p.posts.map((item) =>
              item.id !== post.id
                ? item
                : { ...item, sharesCount: (item.sharesCount ?? 0) + 1 }
            ),
          }
    );
    setCommunityPages(nextPages);
    try {
      localStorage.setItem(STORAGE_KEY_PAGES_LIST, JSON.stringify(nextPages));
      emitPagesSyncEvent();
    } catch {
      // ignore
    }

    setPendingMessengerShare({
      postId: post.id,
      authorName: `${page.name} (📄 เพจ)`,
      excerpt: post.content.slice(0, 140),
      imageUrl: post.imageUrl,
    });
    setMessengerMinimized(false);
    setMessengerOpen(true);
    announce(`เลือกเพื่อนเพื่อแชร์โพสต์จากเพจ ${page.name}`);
  };

  const persistCommunityPages = (nextPages: CreatorPageItem[]) => {
    setCommunityPages(nextPages);
    try {
      localStorage.setItem(STORAGE_KEY_PAGES_LIST, JSON.stringify(nextPages));
      emitPagesSyncEvent();
    } catch {
      // ignore
    }
  };

  const handleAddCommunityPageComment = (
    pageId: string,
    postId: string,
    payload: { text: string; imageUrl?: string; parentCommentId?: string }
  ) => {
    const nextPages = addPagePostFeedComment(
      communityPages,
      pageId,
      postId,
      payload,
      effectiveUser,
      currentUserId
    );
    persistCommunityPages(nextPages);
    announce(
      payload.parentCommentId ? 'ตอบกลับความคิดเห็นเรียบร้อยแล้ว' : 'เพิ่มความคิดเห็นเรียบร้อยแล้ว'
    );
  };

  const handleReactCommunityPageComment = (
    pageId: string,
    postId: string,
    commentId: string,
    parentCommentId: string | undefined,
    chosenReaction?: CanonicalReactionKind
  ) => {
    const nextPages = reactPagePostFeedComment(
      communityPages,
      pageId,
      postId,
      commentId,
      parentCommentId,
      chosenReaction
    );
    persistCommunityPages(nextPages);
  };

  const handlePinCommunityPageComment = (
    pageId: string,
    postId: string,
    commentId: string,
    parentCommentId?: string
  ) => {
    const { nextPages, willPin } = pinPagePostFeedComment(
      communityPages,
      pageId,
      postId,
      commentId,
      parentCommentId
    );
    persistCommunityPages(nextPages);
    showNotice(willPin ? 'ปักหมุดความคิดเห็นเรียบร้อยแล้ว' : 'เลิกปักหมุดความคิดเห็นแล้ว');
  };

  const handleDeleteCommunityPageComment = (
    pageId: string,
    postId: string,
    commentId: string,
    parentCommentId?: string
  ) => {
    const nextPages = deletePagePostFeedComment(
      communityPages,
      pageId,
      postId,
      commentId,
      parentCommentId
    );
    persistCommunityPages(nextPages);
    showNotice('ลบความคิดเห็นแล้ว');
  };

  const handleEditCommunityPageComment = (
    pageId: string,
    postId: string,
    commentId: string,
    parentCommentId: string | undefined,
    nextText: string
  ) => {
    const nextPages = editPagePostFeedComment(
      communityPages,
      pageId,
      postId,
      commentId,
      parentCommentId,
      nextText
    );
    persistCommunityPages(nextPages);
    showNotice('แก้ไขความคิดเห็นเรียบร้อยแล้ว');
  };

  // 1) Posts from Pages the user is currently following (pulled automatically into Main Feed)
  const followedPageFeedEntries = useMemo(() => {
    const followedSet = new Set(followedCommunityPages);
    const entries: Array<{ page: CreatorPageItem; post: CreatorPageItem['posts'][number] }> = [];
    for (const page of communityPages) {
      if (followedSet.has(page.id) && page.posts.length > 0) {
        entries.push({ page, post: page.posts[0] });
      }
    }
    return entries;
  }, [communityPages, followedCommunityPages]);

  // 2) Organic Social Graph & Interest Page Recommendations (Friends / Friends-of-Friends / Interests)
  const organicPageRecommendations = useMemo(
    () => computeOrganicPageRecommendations(communityPages, followedCommunityPages),
    [communityPages, followedCommunityPages]
  );

  const [openCommentsMap, setOpenCommentsMap] = useState<Record<string, boolean>>({});
  const [optionsModalPostId, setOptionsModalPostId] = useState<string | null>(null);
  const [activeVideoViewer, setActiveVideoViewer] = useState<{
    postId: string;
    mediaIndex: number;
  } | null>(null);
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [sharePost, setSharePost] = useState<FeedPost | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [messengerOpen, setMessengerOpen] = useState(false);
  const [messengerMinimized, setMessengerMinimized] = useState(false);
  const [messengerUnreadCount, setMessengerUnreadCount] = useState(4);
  const [pendingMessengerShare, setPendingMessengerShare] =
    useState<SharedFeedPostCard | null>(null);
  const [postInterestFeedback, setPostInterestFeedback] = useState<
    Record<string, 'interested' | 'not-interested'>
  >(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem('popsocial_post_interest_feedback_v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });
  const [lastRemovedPost, setLastRemovedPost] = useState<{
    kind: 'trash' | 'archive';
    post: FeedPost;
    index: number;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Live clock updated every 30s so relative timestamps tick forward automatically
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Video playback & audio mute state per post
  const [playingVideos, setPlayingVideos] = useState<Record<string, boolean>>({
    'post-doi-suthep-video': true,
  });
  const [mutedVideos, setMutedVideos] = useState<Record<string, boolean>>({
    'post-doi-suthep-video': true,
  });

  useEffect(() => {
    const refreshNow = () => setNowMs(Date.now());
    const intervalId = window.setInterval(refreshNow, 30_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshNow();
      }
    };
    window.addEventListener('focus', refreshNow);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshNow);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (optionsModalPostId) return;
        if (sharePost) {
          setSharePost(null);
          return;
        }
        if (activeVideoViewer) return;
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
        setAllLiveOpen(false);
        setActiveLive(null);
        setSharePost(null);
        setOptionsModalPostId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeVideoViewer, mediaEditorState, musicPickerOpen, optionsModalPostId, sharePost]);

  // Pause inline Feed autoplay cleanly whenever any full-screen modal/viewer is open so mobile decoders never collide
  useEffect(() => {
    const hasOpenModal = Boolean(
      activeVideoViewer ||
        composerOpen ||
        activeLive ||
        allLiveOpen ||
        mediaEditorState ||
        sharePost ||
        optionsModalPostId
    );
    setFeedInlineAutoplaySuspended(hasOpenModal);
    return () => {
      setFeedInlineAutoplaySuspended(false);
    };
  }, [
    activeLive,
    activeVideoViewer,
    allLiveOpen,
    composerOpen,
    mediaEditorState,
    optionsModalPostId,
    sharePost,
  ]);

  useEffect(() => {
    const urls = createdObjectUrlsRef.current;
    return () => {
      storyAudioEngine.stop();
      urls.forEach((url) => URL.revokeObjectURL(url));
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const [highlightedPostId, setHighlightedPostId] = useState<string | null>(null);
  const handledPermalinkRef = useRef<string | null>(null);
  const fetchedPermalinkRef = useRef<string | null>(null);
  const isMountedFeedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedFeedRef.current = true;
    return () => {
      isMountedFeedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const targetId = new URLSearchParams(window.location.search).get('post')?.trim();
    if (!targetId || handledPermalinkRef.current === targetId) return;

    if (!posts.some((p) => p.id === targetId)) {
      if (fetchedPermalinkRef.current === targetId) return;
      if (!isSupabaseConfigured()) {
        fetchedPermalinkRef.current = targetId;
        const msg = 'ไม่สามารถโหลดโพสต์จากลิงก์ที่แชร์ได้ (NOT_CONFIGURED: Supabase ยังไม่ได้ตั้งค่าตัวแปรเชื่อมต่อ)';
        setSbSyncErrorBanner(msg);
        showNotice(msg, 4800);
        return;
      }
      fetchedPermalinkRef.current = targetId;
      const viewerUid = resolveActiveViewerUid();
      let cancelled = false;
      void (async () => {
        const friendIds = viewerUid
          ? getAcceptedFriendIdsFromRows(
              (await fetchSupabaseFriendships(viewerUid, { allowNetwork: true })).data,
              viewerUid
            )
          : [];
        const res = await fetchSupabasePostById(targetId, {
          viewerUserId: viewerUid,
          friendIds,
        });
        if (cancelled || !isMountedFeedRef.current) return;
        if (!res.ok && res.error) {
          const detail = formatSupabaseError(res.error);
          const msg = `ไม่สามารถโหลดโพสต์จากลิงก์ที่แชร์ได้ (${detail})`;
          setSbSyncErrorBanner(msg);
          showNotice(msg, 5200);
          return;
        }
        if (res.ok && res.data) {
          const allowed = filterOutNegativeSignals(
            [res.data],
            loadBlockedUserIds(),
            loadNotInterestedPostIds()
          );
          if (allowed.length > 0) {
            setSbSyncErrorBanner(null);
            mergeSupabasePostsIntoState(allowed);
          } else {
            showNotice('โพสต์จากลิงก์นี้ถูกซ่อนตามรายการบล็อกหรือโพสต์ที่ไม่สนใจบนเครื่องนี้ (POST_HIDDEN_BY_FILTER)', 4500);
          }
        } else if (res.ok && !res.data) {
          const msg =
            'ไม่พบโพสต์จากลิงก์ที่แชร์ หรือโพสต์ตั้งค่าเป็นส่วนตัว/ถูกลบแล้ว (POST_NOT_FOUND_OR_PRIVATE)';
          setSbSyncErrorBanner(msg);
          showNotice(msg, 4800);
        }
      })();
      return () => {
        cancelled = true;
      };
    }

    handledPermalinkRef.current = targetId;
    setShowSavedOnly(false);
    setHighlightedPostId(targetId);

    let clearTimer: number | null = null;
    const scrollTimer = window.setTimeout(() => {
      const safeSelector =
        typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
          ? `[data-post-id="${CSS.escape(targetId)}"]`
          : null;
      const el = safeSelector
        ? document.querySelector(safeSelector)
        : Array.from(document.querySelectorAll('[data-post-id]')).find(
            (node) => node.getAttribute('data-post-id') === targetId
          );
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      clearTimer = window.setTimeout(() => {
        if (isMountedFeedRef.current) setHighlightedPostId(null);
      }, 3500);
    }, 140);

    return () => {
      window.clearTimeout(scrollTimer);
      if (clearTimer !== null) window.clearTimeout(clearTimer);
    };
  }, [posts]);

  const showNotice = (msg: string, durationMs = 2600, keepUndoAction = false) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    if (!keepUndoAction) {
      setLastRemovedPost(null);
    }
    setShareToast(msg);
    announce(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setShareToast(null);
      setLastRemovedPost(null);
      toastTimerRef.current = null;
    }, durationMs);
  };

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
    // Reset input value immediately so selecting the same files again still fires onChange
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

  // Create & prepend new post live to top of timeline via Single-Page State Update (zero page reload on mobile)
  const publishDraftPost = (): FeedPost | null => {
    const cleaned = draftText.trim();
    if (!canPublishPost) return null;

    const extractedTags = cleaned
      ? (cleaned.match(/#[\u0E00-\u0E7Fa-zA-Z0-9_]+/g) ?? ['#PopSocial'])
      : ['#PopSocial'];

    const now = Date.now();
    const isAi = draftMediaMode === 'ai';
    const hasUploadedMedia = draftMediaItems.length > 0;
    const firstMedia = draftMediaItems[0];
    const postId = `post-${now}-${Math.random().toString(36).slice(2, 7)}`;

    const newPost: FeedPost = {
      id: postId,
      authorId: currentUserId,
      authorName: effectiveUser.displayName,
      authorAvatar: 'ramida',
      authorAvatarUrl: effectiveUser.avatarUrl,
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
      privacy: 'public',
      likesCount: 1,
      likedByMe: true,
      myReaction: 'heart',
      sharesCount: 0,
      comments: [],
    };

    // Immediate single-page prepend + Firestore cloud sync (when signed in) + localStorage persistence
    storyAudioEngine.stop();
    setNowMs(now);
    const syncPromise = upsertPost(newPost, true);

    // Reset composer form and close modal cleanly without revoking published media URLs
    setDraftText('');
    setDraftLocation('');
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
    setComposerOpen(false);
    setShowSavedOnly(false);

    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    const baseMsg = hasUploadedMedia
      ? `เผยแพร่โพสต์พร้อมสื่อ ${newPost.media?.length ?? 0} รายการ${
          newPost.musicTrack ? ' และเพลงประกอบ' : ''
        }ลงหน้าฟีดแล้ว`
      : 'เผยแพร่โพสต์ของคุณลงบนหน้าฟีด PopSocial แล้ว';

    if (!isCloudSynced) {
      showNotice(`${baseMsg} (กด “ซิงก์บัญชี” ด้วยบัญชีเดียวกันเพื่อดูข้ามคอม-มือถือ)`);
    } else {
      showNotice(`${baseMsg} (กำลังซิงก์รูปภาพและข้อมูลขึ้นคลาวด์...)`, 3200);
      void syncPromise.then((syncedOk) => {
        if (syncedOk) {
          showNotice(`${baseMsg} (ซิงก์ขึ้นคลาวด์เรียบร้อย ดูได้ทั้งคอมและมือถือ)`, 3200);
        } else {
          showNotice(
            `${baseMsg} (บันทึกบนเครื่องแล้ว แต่การซิงก์คลาวด์ขัดข้องชั่วคราว กรุณาลองรีเฟรช)`,
            4200
          );
        }
      });
    }
    return newPost;
  };

  const [isSyncingSupabaseFeed, setIsSyncingSupabaseFeed] = useState(false);
  const [sbSyncErrorBanner, setSbSyncErrorBanner] = useState<string | null>(null);

  const mapSupabasePostToFeedPost = (row: SupabasePostRecord): FeedPost => {
    const createdAtMs = row.created_at ? Date.parse(row.created_at) : Date.now();
    const safeCreatedAt = Number.isFinite(createdAtMs) ? createdAtMs : Date.now();
    const hashtags = row.content?.match(/#[\u0E00-\u0E7Fa-zA-Z0-9_]+/g) ?? ['#PopSocial'];
    const safeMediaUrls = sanitizeMediaUrls(row.media_urls);
    const mediaItems: FeedMediaItem[] = safeMediaUrls.map((url, idx) => {
      const isVideo = /\.(?:mp4|webm|mov|m4v)(?:[?#]|$)/i.test(url);
      return {
        id: `sb-m-${row.id ?? safeCreatedAt}-${idx}`,
        kind: isVideo ? 'video' : 'image',
        url,
        fileName: isVideo ? `video-${idx + 1}.mp4` : `image-${idx + 1}.jpg`,
      };
    });
    const hasVideo = mediaItems.some((m) => m.kind === 'video');
    const cleanAuthorName =
      typeof row.author_name === 'string' && row.author_name.trim() && row.author_name.trim() !== row.author_id
        ? row.author_name.trim()
        : 'สมาชิก UniSociety';
    return {
      id: row.id || `sb-post-${safeCreatedAt}-${Math.random().toString(36).slice(2, 6)}`,
      authorId: row.author_id,
      authorName: cleanAuthorName,
      authorAvatar: 'ramida',
      authorAvatarUrl:
        typeof row.author_avatar_url === 'string' && /^https?:\/\//i.test(row.author_avatar_url)
          ? row.author_avatar_url
          : undefined,
      timeAgo: formatThaiRelativeTime(safeCreatedAt, Date.now()),
      createdAt: safeCreatedAt,
      location: '',
      isFollowing: false,
      content: row.content || '',
      hashtags,
      media: mediaItems.length > 0 ? mediaItems : undefined,
      mediaType: mediaItems.length > 0 ? (hasVideo ? 'video' : 'image') : undefined,
      privacy: (row.privacy as PostPrivacySetting | undefined) || 'public',
      likesCount: 0,
      likedByMe: false,
      sharesCount: 0,
      comments: [],
      origin: 'feed',
      publishedToFeed: true,
    };
  };

  const hydratePostAuthorProfiles = (rows: SupabasePostRecord[]) => {
    const authorIds = Array.from(
      new Set(
        rows
          .filter((r) => isRealAccountUid(r.author_id))
          .map((r) => r.author_id)
      )
    );
    if (authorIds.length === 0 || !isSupabaseConfigured()) return;
    void fetchSupabaseProfilesByIds(authorIds).then((res) => {
      if (!isMountedFeedRef.current || !res.ok || res.data.length === 0) return;
      const byId = new Map(res.data.map((p) => [p.id, p]));
      setPosts((prev) => {
        let updated = false;
        const next = prev.map((post) => {
          if (!post.authorId) return post;
          const prof = byId.get(post.authorId);
          if (!prof) return post;
          const rawDisplay = typeof prof.display_name === 'string' ? prof.display_name.trim() : '';
          const rawHandle = typeof prof.username === 'string' ? prof.username.trim().replace(/^@+/, '') : '';
          const safeProfName =
            rawDisplay && rawDisplay !== post.authorId
              ? rawDisplay
              : rawHandle && rawHandle !== post.authorId
                ? `@${rawHandle}`
                : '';
          const safeExistingName =
            post.authorName && post.authorName.trim() !== post.authorId
              ? post.authorName
              : 'สมาชิก UniSociety';
          const nextName = safeProfName || safeExistingName;
          const nextAvatar =
            typeof prof.avatar_url === 'string' && /^https?:\/\//i.test(prof.avatar_url)
              ? prof.avatar_url
              : post.authorAvatarUrl;
          if (nextName === post.authorName && nextAvatar === post.authorAvatarUrl) return post;
          updated = true;
          return { ...post, authorName: nextName, authorAvatarUrl: nextAvatar };
        });
        return updated ? next : prev;
      });
    });
  };

  const mergeSupabasePostsIntoState = (rows: SupabasePostRecord[]): number => {
    if (!rows.length) return 0;
    let addedCount = 0;
    const safeRows = filterOutNegativeSignals(
      rows,
      loadBlockedUserIds(),
      loadNotInterestedPostIds()
    );
    if (!safeRows.length) return 0;
    setPosts((prev) => {
      const existingById = new Map(prev.map((p) => [p.id, p]));
      const additions: FeedPost[] = [];
      let changed = false;
      const repairedById = new Map<string, FeedPost>();

      for (const row of safeRows) {
        const mapped = mapSupabasePostToFeedPost(row);
        const existing = existingById.get(mapped.id);
        if (!existing) {
          existingById.set(mapped.id, mapped);
          additions.push(mapped);
          changed = true;
        } else {
          // Repair missing media or hidden publishedToFeed flag if cloud has valid public/friends post
          const existingHasUsableMedia = Boolean(
            existing.media?.some((m) => typeof m.url === 'string' && m.url.trim().length > 0)
          );
          const mappedHasMedia = Boolean(mapped.media && mapped.media.length > 0);
          const rowPrivacy = (row.privacy ?? 'public').trim().toLowerCase();
          const shouldBeVisibleOnFeed =
            rowPrivacy === 'public' || rowPrivacy === 'friends' || rowPrivacy === 'followers';
          const needsMediaRepair = !existingHasUsableMedia && mappedHasMedia;
          const needsVisibilityRepair = existing.publishedToFeed === false && shouldBeVisibleOnFeed;

          if (needsMediaRepair || needsVisibilityRepair) {
            repairedById.set(existing.id, {
              ...existing,
              ...(needsMediaRepair ? { media: mapped.media, mediaType: mapped.mediaType } : {}),
              ...(needsVisibilityRepair ? { publishedToFeed: true } : {}),
            });
            changed = true;
          }
        }
      }
      addedCount = additions.length;
      if (!changed) return prev;
      const updatedExisting =
        repairedById.size > 0 ? prev.map((p) => repairedById.get(p.id) ?? p) : prev;
      return [...additions, ...updatedExisting].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
    });
    hydratePostAuthorProfiles(safeRows);
    return addedCount;
  };

  const [piSessionUid, setPiSessionUid] = useState<string | null>(() => {
    const s = getStoredPiSession();
    return isAuthenticatedPiSession(s) && isRealAccountUid(s.uid) ? s.uid : null;
  });

  useEffect(() => {
    return subscribePiSession((nextSession) => {
      const nextUid =
        isAuthenticatedPiSession(nextSession) && isRealAccountUid(nextSession.uid)
          ? nextSession.uid
          : null;
      setPiSessionUid(nextUid);
    });
  }, []);

  const resolveActiveViewerUid = (): string | null => {
    if (piSessionUid && isRealAccountUid(piSessionUid)) return piSessionUid;
    const piSess = getStoredPiSession();
    if (isAuthenticatedPiSession(piSess) && isRealAccountUid(piSess.uid)) return piSess.uid;
    if (auth.currentUser?.uid && isRealAccountUid(auth.currentUser.uid)) return auth.currentUser.uid;
    if (isRealAccountUid(currentUserId)) return currentUserId;
    return null;
  };

  // Local-First Two-Stage Public-First Sync:
  // Stage 1: ALWAYS fetch public posts first (Cache-First for Guests; fresh network read on login/Pi session).
  // Stage 2: ONLY when signed in, load confirmed friendships & merge own/friends posts separately without overwriting local posts.
  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setSbSyncErrorBanner(
        'ยังไม่ได้ตั้งค่าตัวแปรเชื่อมต่อ Supabase (NOT_CONFIGURED: VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)'
      );
      return;
    }
    const piSess = getStoredPiSession();
    const signedInNow = Boolean(isCloudSynced || piSessionUid || isAuthenticatedPiSession(piSess));
    const viewerUid = resolveActiveViewerUid();
    let cancelled = false;

    const runTwoStageSync = async (isResumeEvent = false) => {
      // Flush any locally queued offline/transient Supabase post writes first (skips RLS/NOT_CONFIGURED)
      const outboxRes = await flushPendingSupabasePosts(!isResumeEvent);
      if (cancelled || !isMountedFeedRef.current) return;
      if (outboxRes.lastError && isNonRetryableSupabaseError(outboxRes.lastError)) {
        setSbSyncErrorBanner(
          `คิวโพสต์ค้างส่งขึ้น Supabase ไม่สำเร็จ (${formatSupabaseError(outboxRes.lastError)})`
        );
      }

      const localBlocked = loadBlockedUserIds();
      const localNotInterested = loadNotInterestedPostIds();

      // Stage 1: Public posts first (Cache-First for Guest; bypass stale cache & login rate-limit when signed in)
      const publicRes = await fetchSupabasePublicDiscoveryPosts(25, {
        forceRefresh: signedInNow && !isResumeEvent,
        bypassRateLimit: signedInNow && !isResumeEvent,
        blockedIds: localBlocked,
        notInterestedIds: localNotInterested,
      });
      if (cancelled || !isMountedFeedRef.current) return;
      if (publicRes.data.length > 0) {
        mergeSupabasePostsIntoState(publicRes.data);
        setSbSyncErrorBanner(null);
      }
      if (!publicRes.ok && publicRes.error && publicRes.error.code !== 'NOT_CONFIGURED') {
        const detail = formatSupabaseError(publicRes.error);
        console.warn('[SupabaseFeed] public discovery fetch error:', publicRes.error);
        setSbSyncErrorBanner(`โหลดโพสต์สาธารณะจาก Supabase ไม่สำเร็จ (${detail})`);
      }

      if (!signedInNow || !viewerUid) return;

      // Stage 2: Confirmed friends/followers & own non-public posts fetched separately
      const friendshipRes = await fetchSupabaseFriendships(viewerUid, {
        allowNetwork: true,
        bypassRateLimit: !isResumeEvent,
      });
      const friendIds = getAcceptedFriendIdsFromRows(friendshipRes.data, viewerUid);
      const cloudBlockedIds = getBlockedUserIdsFromRows(friendshipRes.data, viewerUid);
      const mergedBlocked = Array.from(new Set([...localBlocked, ...cloudBlockedIds]));
      if (cloudBlockedIds.length > 0) {
        saveBlockedUserIds(mergedBlocked);
        if (!cancelled && isMountedFeedRef.current) {
          setBlockedUserIds(mergedBlocked);
        }
      }

      const scopedRes = await fetchSupabaseFriendAndOwnPosts(25, {
        allowNetwork: true,
        forceRefresh: !isResumeEvent,
        bypassRateLimit: !isResumeEvent,
        viewerUserId: viewerUid,
        friendIds,
        blockedIds: mergedBlocked,
      });
      if (cancelled || !isMountedFeedRef.current) return;
      if (scopedRes.data.length > 0) {
        mergeSupabasePostsIntoState(scopedRes.data);
      }
      if (!scopedRes.ok && scopedRes.error && scopedRes.error.code !== 'NOT_CONFIGURED') {
        const detail = formatSupabaseError(scopedRes.error);
        console.warn('[SupabaseFeed] scoped friends/own fetch error:', scopedRes.error);
        setSbSyncErrorBanner(`โหลดโพสต์เพื่อน/ส่วนตัวบางส่วนไม่สำเร็จ (${detail})`);
      }
    };

    void runTwoStageSync(false);

    const handleVisibilityReturn = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void runTwoStageSync(true);
      }
    };
    const handleOnlineRetry = () => {
      void runTwoStageSync(false);
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityReturn);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnlineRetry);
    }
    return () => {
      cancelled = true;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityReturn);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnlineRetry);
      }
    };
  }, [isCloudSynced, currentUserId, piSessionUid]);

  const handleManualSupabaseRefresh = async () => {
    if (isSyncingSupabaseFeed) return;
    if (!isSupabaseConfigured()) {
      const msg = 'ยังไม่ได้ตั้งค่าตัวแปรเชื่อมต่อ Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)';
      setSbSyncErrorBanner(msg);
      showNotice(msg, 4500);
      return;
    }
    setIsSyncingSupabaseFeed(true);
    setSbSyncErrorBanner(null);
    try {
      const viewerUid = resolveActiveViewerUid();
      const localBlocked = loadBlockedUserIds();
      const localNotInterested = loadNotInterestedPostIds();

      // Stage 1: Sync strictly public posts first + live rooms in parallel
      const [publicRes, liveRooms] = await Promise.all([
        fetchSupabasePublicDiscoveryPosts(25, {
          forceRefresh: true,
          blockedIds: localBlocked,
          notInterestedIds: localNotInterested,
        }),
        fetchSupabaseLiveRooms({ allowNetwork: true, forceRefresh: true }),
      ]);
      if (!isMountedFeedRef.current) return;
      setSupabaseLiveRooms(liveRooms);

      let totalAdded = 0;
      let firstError = !publicRes.ok ? publicRes.error : null;
      if (publicRes.ok && publicRes.data.length > 0) {
        totalAdded += mergeSupabasePostsIntoState(publicRes.data);
      }

      // Stage 2: If signed in, refresh confirmed friendships & layer own/friends posts separately
      if (viewerUid) {
        const friendRes = await fetchSupabaseFriendships(viewerUid, {
          allowNetwork: true,
          forceRefresh: true,
        });
        const friendIds = getAcceptedFriendIdsFromRows(friendRes.data, viewerUid);
        const cloudBlocked = getBlockedUserIdsFromRows(friendRes.data, viewerUid);
        const mergedBlocked = Array.from(new Set([...localBlocked, ...cloudBlocked]));
        if (cloudBlocked.length > 0) {
          saveBlockedUserIds(mergedBlocked);
          if (isMountedFeedRef.current) setBlockedUserIds(mergedBlocked);
        }
        const scopedRes = await fetchSupabaseFriendAndOwnPosts(25, {
          allowNetwork: true,
          forceRefresh: true,
          viewerUserId: viewerUid,
          friendIds,
          blockedIds: mergedBlocked,
        });
        if (!isMountedFeedRef.current) return;
        if (scopedRes.ok && scopedRes.data.length > 0) {
          totalAdded += mergeSupabasePostsIntoState(scopedRes.data);
        } else if (!scopedRes.ok && !firstError) {
          firstError = scopedRes.error;
        }
      }

      if (firstError) {
        const detail = formatSupabaseError(firstError);
        setSbSyncErrorBanner(`ไม่สามารถดึงโพสต์จากคลาวด์ได้ (${detail})`);
        showNotice(`ไม่สามารถดึงโพสต์จากคลาวด์ได้ (${detail})`, 5200);
        return;
      }
      setSbSyncErrorBanner(null);
      if (totalAdded > 0) {
        showNotice(`ดึงโพสต์ใหม่จากคลาวด์สำเร็จ ${totalAdded} รายการ ✨`);
      } else if (publicRes.rateLimited) {
        showNotice('เพิ่งซิงก์โพสต์ล่าสุดไปแล้ว กรุณารอสักครู่ก่อนรีเฟรชอีกครั้งค่ะ');
      } else {
        showNotice('ฟีดเป็นข้อมูลล่าสุดแล้วค่ะ ✨');
      }
    } finally {
      if (isMountedFeedRef.current) setIsSyncingSupabaseFeed(false);
    }
  };

  const handlePublishPost = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const piSession = getStoredPiSession();
    const isPiAuthed = isAuthenticatedPiSession(piSession);
    const isSignedIn = Boolean(isCloudSynced || isPiAuthed || auth.currentUser?.uid);
    if (!isSignedIn) {
      openLoginModal('กรุณาเข้าสู่ระบบด้วย Pi Network หรือบัญชี Google ก่อนโพสต์ข้อความนะคะ');
      return;
    }
    const published = publishDraftPost();
    if (!published) return;
    if (!isSupabaseConfigured()) {
      const msg = 'บันทึกโพสต์บนเครื่องแล้ว แต่ยังไม่ได้ตั้งค่า Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)';
      setSbSyncErrorBanner(msg);
      showNotice(msg, 4800);
      return;
    }
    const realAuthorId =
      (isPiAuthed && isRealAccountUid(piSession.uid) ? piSession.uid : null) ||
      (auth.currentUser?.uid && isRealAccountUid(auth.currentUser.uid)
        ? auth.currentUser.uid
        : null) ||
      currentUserId;
    if (!isRealAccountUid(realAuthorId)) {
      const msg = `บันทึกโพสต์บนเครื่องแล้ว แต่ข้ามการส่งขึ้น Supabase เนื่องจากไม่พบรหัสบัญชีจริง (author_id="${realAuthorId}")`;
      setSbSyncErrorBanner(msg);
      showNotice(msg, 4800);
      return;
    }
    const rawMediaUrls = (published.media ?? []).map((m) => m.url);
    const safeHttpsMedia = sanitizeMediaUrls(rawMediaUrls);
    const hadLocalOnlyMedia = rawMediaUrls.length > 0 && safeHttpsMedia.length < rawMediaUrls.length;
    setSbSyncErrorBanner(null);
    void (async () => {
      const profileHint = {
        username: isPiAuthed ? piSession.username : undefined,
        display_name: effectiveUser.displayName,
        role_title: effectiveUser.roleTitle,
        avatar_url: effectiveUser.avatarUrl,
        auth_provider: isPiAuthed ? 'pi_network' : 'google',
      };
      // Ensure author profile row exists before inserting post (prevents FK errors on first post from Feed)
      const profRes = await upsertSupabaseProfile({
        id: realAuthorId,
        ...profileHint,
      });
      if (!profRes.ok && profRes.error) {
        console.warn('[SupabaseProfile] feed upsert error:', profRes.error);
      }
      const postPayload = {
        id: published.id,
        author_id: realAuthorId,
        author_name: effectiveUser.displayName,
        author_avatar_url: effectiveUser.avatarUrl,
        content: published.content || '',
        media_urls: safeHttpsMedia.length > 0 ? safeHttpsMedia : null,
        privacy: published.privacy || 'public',
      };
      const res = await createSupabasePost(postPayload);
      if (!isMountedFeedRef.current) return;
      if (!res.ok && res.error) {
        const profSuffix =
          !profRes.ok && profRes.error ? ` | profile: ${formatSupabaseError(profRes.error)}` : '';
        const detail = `${formatSupabaseError(res.error)}${profSuffix}`;
        if (!isNonRetryableSupabaseError(res.error)) {
          enqueuePendingSupabasePost(postPayload, profileHint, res.error);
          setSbSyncErrorBanner(
            `บันทึกบนเครื่องแล้ว และเข้าคิวรอซิงก์ Supabase อัตโนมัติ (${detail})`
          );
          showNotice(`เข้าคิวรอส่งโพสต์ขึ้น Supabase อัตโนมัติ (${detail})`, 5500);
        } else {
          setSbSyncErrorBanner(`บันทึกบนเครื่องแล้ว แต่ส่งขึ้น Supabase ไม่สำเร็จ (${detail})`);
          showNotice(`ส่งโพสต์ขึ้น Supabase ไม่สำเร็จ (${detail})`, 5500);
        }
        return;
      }
      setSbSyncErrorBanner(null);
      if (hadLocalOnlyMedia) {
        showNotice(
          'ส่งข้อความโพสต์ขึ้น Supabase แล้ว (สื่อในเครื่อง blob/data จะยังแสดงเฉพาะบนอุปกรณ์นี้)',
          4500
        );
      }
    })();
  };

  const handleToggleFollow = (postId: string) => {
    const targetPost = posts.find((post) => post.id === postId);
    if (!targetPost || isOwnPost(targetPost)) return;

    const displayTargetName = targetPost.authorName;
    const nextFollow = !targetPost.isFollowing;
    setPosts((prev) =>
      prev.map((post) => {
        if (isOwnPost(post)) return post;
        const isSameCreator =
          post.id === postId ||
          (Boolean(targetPost.authorId) && post.authorId === targetPost.authorId) ||
          (!targetPost.authorId && !post.authorId && post.authorName === targetPost.authorName);
        return isSameCreator ? { ...post, isFollowing: nextFollow } : post;
      })
    );
    // Keep follow state synced with any PopClips by the same non-own creator
    clips.forEach((clip) => {
      const clipIsOwn = Boolean(
        clip.isOwn ||
          (currentUserId && clip.authorId === currentUserId) ||
          clip.authorId === 'local-owner'
      );
      if (clipIsOwn) return;
      const matchesCreator =
        (Boolean(targetPost.authorId) && clip.authorId === targetPost.authorId) ||
        clip.authorName === targetPost.authorName;
      if (matchesCreator && clip.isFollowing !== nextFollow) {
        updatePopClip({ ...clip, isFollowing: nextFollow });
      }
    });
    const noticeMsg = nextFollow
      ? `เริ่มติดตาม ${displayTargetName} แล้ว`
      : `เลิกติดตาม ${displayTargetName} แล้ว`;
    showNotice(noticeMsg);
  };

  const handlePostInterestFeedback = (
    postId: string,
    choice: 'interested' | 'not-interested'
  ) => {
    setPostInterestFeedback((prev) => {
      const next = { ...prev, [postId]: choice };
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            'popsocial_post_interest_feedback_v1',
            JSON.stringify(next)
          );
        } catch {
          // Ignore storage quota errors
        }
      }
      return next;
    });
    showNotice(
      choice === 'interested'
        ? 'บันทึกความสนใจแล้ว — เราจะแนะนำโพสต์ลักษณะนี้ให้คุณมากขึ้น'
        : 'รับทราบแล้ว — เราจะลดการแสดงโพสต์ลักษณะนี้บนหน้าฟีดของคุณ'
    );
  };

  const handleToggleLike = (postId: string, chosenReaction?: CanonicalReactionKind) => {
    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        if (chosenReaction) {
          const alreadyLiked = post.likedByMe;
          return {
            ...post,
            likedByMe: true,
            myReaction: chosenReaction,
            likesCount: alreadyLiked ? post.likesCount : post.likesCount + 1,
          };
        }
        const nextLiked = !post.likedByMe;
        return {
          ...post,
          likedByMe: nextLiked,
          myReaction: nextLiked ? 'like' : undefined,
          likesCount: nextLiked ? post.likesCount + 1 : Math.max(0, post.likesCount - 1),
        };
      })
    );
  };

  // Comment & Nested Reply handlers
  const handleAddComment = (
    postId: string,
    payload: { text: string; imageUrl?: string; parentCommentId?: string }
  ) => {
    const now = Date.now();
    const newComment: FeedComment = {
      id: `c-${now}-${Math.random().toString(36).slice(2, 6)}`,
      authorId: currentUserId,
      author: effectiveUser.displayName,
      authorAvatar: 'ramida',
      authorAvatarUrl: effectiveUser.avatarUrl,
      text: payload.text,
      imageUrl: payload.imageUrl,
      timeAgo: formatThaiRelativeTime(now, now),
      createdAt: now,
      likesCount: 0,
      likedByMe: false,
      replies: [],
    };

    setNowMs(now);
    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        if (payload.parentCommentId) {
          return {
            ...post,
            comments: post.comments.map((c) =>
              c.id === payload.parentCommentId
                ? { ...c, replies: [...(c.replies ?? []), newComment] }
                : c
            ),
          };
        }
        return {
          ...post,
          comments: [...post.comments, newComment],
        };
      })
    );
    announce(
      payload.parentCommentId ? 'ตอบกลับความคิดเห็นเรียบร้อยแล้ว' : 'เพิ่มความคิดเห็นเรียบร้อยแล้ว'
    );
  };

  const applyCommentReactionUpdate = (
    comment: FeedComment,
    chosenReaction?: CanonicalReactionKind
  ): FeedComment => {
    const currentLikes = comment.likesCount ?? 0;
    if (chosenReaction) {
      const alreadyLiked = Boolean(comment.likedByMe);
      return {
        ...comment,
        likedByMe: true,
        myReaction: chosenReaction,
        likesCount: alreadyLiked ? currentLikes : currentLikes + 1,
      };
    }
    const nextLiked = !comment.likedByMe;
    return {
      ...comment,
      likedByMe: nextLiked,
      myReaction: nextLiked ? 'like' : undefined,
      likesCount: nextLiked ? currentLikes + 1 : Math.max(0, currentLikes - 1),
    };
  };

  const handleReactComment = (
    postId: string,
    commentId: string,
    parentCommentId: string | undefined,
    chosenReaction?: CanonicalReactionKind
  ) => {
    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        return {
          ...post,
          comments: post.comments.map((c) => {
            if (parentCommentId && c.id === parentCommentId) {
              return {
                ...c,
                replies: (c.replies ?? []).map((r) =>
                  r.id === commentId ? applyCommentReactionUpdate(r, chosenReaction) : r
                ),
              };
            }
            if (!parentCommentId && c.id === commentId) {
              return applyCommentReactionUpdate(c, chosenReaction);
            }
            return c;
          }),
        };
      })
    );
  };

  const handlePinComment = (
    postId: string,
    commentId: string,
    parentCommentId?: string
  ) => {
    const targetPost = posts.find((p) => p.id === postId);
    const targetComment = parentCommentId
      ? targetPost?.comments
          .find((c) => c.id === parentCommentId)
          ?.replies?.find((r) => r.id === commentId)
      : targetPost?.comments.find((c) => c.id === commentId);
    const willPin = !targetComment?.isPinned;

    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        if (parentCommentId) {
          return {
            ...post,
            comments: post.comments.map((c) =>
              c.id === parentCommentId
                ? {
                    ...c,
                    replies: (c.replies ?? []).map((r) =>
                      r.id === commentId ? { ...r, isPinned: willPin } : r
                    ),
                  }
                : c
            ),
          };
        }
        return {
          ...post,
          comments: post.comments.map((c) =>
            c.id === commentId ? { ...c, isPinned: willPin } : c
          ),
        };
      })
    );

    showNotice(willPin ? 'ปักหมุดความคิดเห็นเรียบร้อยแล้ว' : 'เลิกปักหมุดความคิดเห็นแล้ว');
  };

  const handleDeleteComment = (
    postId: string,
    commentId: string,
    parentCommentId?: string
  ) => {
    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        if (parentCommentId) {
          return {
            ...post,
            comments: post.comments.map((c) =>
              c.id === parentCommentId
                ? { ...c, replies: (c.replies ?? []).filter((r) => r.id !== commentId) }
                : c
            ),
          };
        }
        return {
          ...post,
          comments: post.comments.filter((c) => c.id !== commentId),
        };
      })
    );
    showNotice('ลบความคิดเห็นแล้ว');
  };

  const handleEditComment = (
    postId: string,
    commentId: string,
    parentCommentId: string | undefined,
    nextText: string
  ) => {
    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        if (parentCommentId) {
          return {
            ...post,
            comments: post.comments.map((c) =>
              c.id === parentCommentId
                ? {
                    ...c,
                    replies: (c.replies ?? []).map((r) =>
                      r.id === commentId ? { ...r, text: nextText, isEdited: true } : r
                    ),
                  }
                : c
            ),
          };
        }
        return {
          ...post,
          comments: post.comments.map((c) =>
            c.id === commentId ? { ...c, text: nextText, isEdited: true } : c
          ),
        };
      })
    );
    showNotice('บันทึกการแก้ไขความคิดเห็นแล้ว');
  };

  const copyToClipboard = (text: string, noticeMsg: string) => {
    void copyTextWithFallback(text).then((copied) => {
      showNotice(
        copied ? noticeMsg : 'ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาคัดลอกลิงก์ด้วยตนเอง'
      );
    });
  };

  // Post Three-Dot Management Handlers
  const handleToggleSavePost = (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    const nextSaved = !target?.isSaved;
    setPosts((prev) =>
      prev.map((post) => (post.id === postId ? { ...post, isSaved: nextSaved } : post))
    );
    showNotice(nextSaved ? 'บันทึกโพสต์เรียบร้อยแล้ว' : 'ยกเลิกการบันทึกโพสต์แล้ว');
  };

  const handleToggleMutePostNotifications = (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    const nextMuted = !target?.notificationsMuted;
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId ? { ...post, notificationsMuted: nextMuted } : post
      )
    );
    showNotice(
      nextMuted
        ? 'ปิดการแจ้งเตือนเกี่ยวกับโพสต์นี้แล้ว'
        : 'เปิดการแจ้งเตือนเกี่ยวกับโพสต์นี้แล้ว'
    );
  };

  const cleanupPostUiState = (postId: string, musicTrackId?: string) => {
    stopFeedPostAudioIfActive(postId, musicTrackId);
    setOpenCommentsMap((prev) => {
      if (!(postId in prev)) return prev;
      const next = { ...prev };
      delete next[postId];
      return next;
    });
    setPlayingVideos((prev) => {
      if (!(postId in prev)) return prev;
      const next = { ...prev };
      delete next[postId];
      return next;
    });
    setMutedVideos((prev) => {
      if (!(postId in prev)) return prev;
      const next = { ...prev };
      delete next[postId];
      return next;
    });
    if (sharePost?.id === postId) {
      setSharePost(null);
    }
    if (optionsModalPostId === postId) {
      setOptionsModalPostId(null);
    }
    if (activeVideoViewer?.postId === postId) {
      setActiveVideoViewer(null);
    }
  };

  const handleArchivePost = (postId: string) => {
    const targetIndex = posts.findIndex((post) => post.id === postId);
    if (targetIndex === -1) return;
    const targetPost = posts[targetIndex];

    // Stop lingering audio immediately if this archived post is currently playing
    stopFeedPostAudioIfActive(postId, targetPost.musicTrack?.id);

    // Hide from main feed & public profile and sync archive status across devices
    archivePost(targetPost);
    cleanupPostUiState(postId, targetPost.musicTrack?.id);

    setLastRemovedPost({ kind: 'archive', post: targetPost, index: targetIndex });
    showNotice('ย้ายโพสต์ไปที่คลัง (Archive) แล้ว — กู้คืนได้ในหน้าโปรไฟล์', 5000, true);
  };

  const handleMovePostToTrash = (postId: string) => {
    const targetIndex = posts.findIndex((post) => post.id === postId);
    if (targetIndex === -1) return;
    const targetPost = posts[targetIndex];

    // Stop lingering audio immediately if this deleted post is currently playing
    stopFeedPostAudioIfActive(postId, targetPost.musicTrack?.id);

    // Move post to trash and sync deletion across devices
    trashPost(targetPost);
    cleanupPostUiState(postId, targetPost.musicTrack?.id);

    setLastRemovedPost({ kind: 'trash', post: targetPost, index: targetIndex });
    showNotice('ลบโพสต์ออกจากหน้าฟีดและโปรไฟล์แล้ว', 5000, true);
  };

  const handleTogglePinPost = (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    togglePinPost(postId);
    if (target) {
      showNotice(target.isPinned ? 'เลิกปักหมุดโพสต์แล้ว' : 'ปักหมุดโพสต์ไว้ด้านบนสุดของโปรไฟล์แล้ว');
    }
  };

  const handleHidePost = (targetPost: FeedPost) => {
    stopFeedPostAudioIfActive(targetPost.id, targetPost.musicTrack?.id);
    const nextHidden = addNotInterestedPostId(targetPost.id);
    setNotInterestedPostIds(nextHidden);
    hidePost(targetPost);
    cleanupPostUiState(targetPost.id, targetPost.musicTrack?.id);
    showNotice('ซ่อนโพสต์นี้และบันทึกว่าไม่สนใจแล้วค่ะ');
  };

  const handleUndoRemovePost = () => {
    if (!lastRemovedPost) return;
    const { kind, post: restoredPost, index } = lastRemovedPost;
    if (kind === 'archive') {
      restoreArchivedPost(restoredPost.id);
    } else {
      restoreTrashedPost(restoredPost, index);
    }
    setLastRemovedPost(null);
    showNotice('กู้คืนโพสต์กลับสู่หน้าฟีดแล้ว');
  };

  const handleSavePostEdit = (postId: string, updates: PostEditUpdates) => {
    const extractedTags = updates.content
      ? (updates.content.match(/#[\u0E00-\u0E7Fa-zA-Z0-9_]+/g) ?? ['#PopSocial'])
      : ['#PopSocial'];

    // Track only non-video temporary blob: URLs (video blobs are persisted in localVideoStore)
    updates.media.forEach((item) => {
      if (
        item.kind !== 'video' &&
        item.url.startsWith('blob:') &&
        !createdObjectUrlsRef.current.includes(item.url)
      ) {
        createdObjectUrlsRef.current.push(item.url);
      }
    });

    const hasMedia = updates.media.length > 0;
    const firstMedia = updates.media[0];
    const nextMediaScene = hasMedia ? undefined : updates.mediaScene;
    const nextMediaType = hasMedia
      ? firstMedia.kind === 'video'
        ? 'video'
        : updates.isAiGenerated
          ? 'ai-image'
          : 'image'
      : nextMediaScene
        ? updates.isAiGenerated
          ? 'ai-image'
          : 'image'
        : undefined;

    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? {
              ...post,
              content: updates.content,
              location: updates.location,
              hashtags: extractedTags,
              isAiGenerated: updates.isAiGenerated,
              media: hasMedia ? [...updates.media] : undefined,
              uploadedMediaUrl: undefined,
              uploadedMediaFileName: undefined,
              mediaScene: nextMediaScene,
              mediaType: nextMediaType,
              audioMix: updates.audioMix ? normalizeAudioMix(updates.audioMix) : post.audioMix,
              isEdited: true,
            }
          : post
      )
    );
    showNotice('บันทึกการแก้ไขโพสต์เรียบร้อยแล้ว');
  };

  const handleUpdatePostProducts = (postId: string, products: string[]) => {
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId ? { ...post, linkedProducts: products } : post
      )
    );
    showNotice('อัปเดตรายการจัดการสินค้าแล้ว');
  };

  const handleUpdateCommentPermission = (
    postId: string,
    permission: PostCommentPermission
  ) => {
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId ? { ...post, commentPermission: permission } : post
      )
    );
    const label =
      permission === 'everyone'
        ? 'ทุกคน'
        : permission === 'followers'
          ? 'ผู้ติดตามของคุณ'
          : 'เฉพาะโปรไฟล์ที่กล่าวถึง';
    showNotice(`ตั้งค่าสิทธิ์การแสดงความคิดเห็นเป็น “${label}” แล้ว`);
  };

  const handleUpdatePostPrivacy = (postId: string, privacy: PostPrivacySetting) => {
    setPosts((prev) =>
      prev.map((post) => (post.id === postId ? { ...post, privacy } : post))
    );
    const label =
      privacy === 'public'
        ? 'สาธารณะ'
        : privacy === 'followers'
          ? 'ผู้ติดตามของคุณ'
          : 'เฉพาะฉัน';
    showNotice(`เปลี่ยนความเป็นส่วนตัวโพสต์เป็น “${label}” แล้ว`);
  };

  const handleConfirmInternalShare = (destinationLabel: string) => {
    if (!sharePost) return;
    setPosts((prev) =>
      prev.map((post) =>
        post.id === sharePost.id ? { ...post, sharesCount: post.sharesCount + 1 } : post
      )
    );
    setSharePost(null);
    showNotice(`แชร์โพสต์ไปยัง${destinationLabel}แล้ว`);
  };

  const handleSendPostToMessenger = () => {
    if (!sharePost) return;
    const firstMedia = sharePost.media?.[0];
    const imageUrl =
      firstMedia && firstMedia.kind === 'image'
        ? firstMedia.url
        : sharePost.uploadedMediaUrl;
    setPendingMessengerShare({
      postId: sharePost.id,
      authorName: sharePost.authorName,
      excerpt: sharePost.content.slice(0, 140),
      imageUrl,
    });
    setPosts((prev) =>
      prev.map((post) =>
        post.id === sharePost.id ? { ...post, sharesCount: post.sharesCount + 1 } : post
      )
    );
    setSharePost(null);
    setMessengerMinimized(false);
    setMessengerOpen(true);
  };

  const handleSharePostToFeed = () => {
    if (!sharePost) return;
    const now = Date.now();
    const sharedPost: FeedPost = {
      id: `post-shared-${now}`,
      authorId: currentUserId ?? 'local-owner',
      authorName: effectiveUser.displayName,
      authorAvatar: 'ramida',
      authorAvatarUrl: effectiveUser.avatarUrl,
      timeAgo: 'เมื่อสักครู่',
      createdAt: now,
      location: sharePost.location,
      isFollowing: true,
      content: sharePost.content
        ? `แชร์จาก ${sharePost.authorName}:\n${sharePost.content}`
        : `แชร์คลิปจาก ${sharePost.authorName}`,
      hashtags: sharePost.hashtags,
      mediaType: sharePost.mediaType,
      mediaScene: sharePost.mediaScene,
      media: sharePost.media,
      uploadedMediaUrl: sharePost.uploadedMediaUrl,
      uploadedMediaFileName: sharePost.uploadedMediaFileName,
      musicTrack: sharePost.musicTrack,
      audioMix: sharePost.audioMix,
      photoMotion: sharePost.photoMotion,
      videoDuration: sharePost.videoDuration,
      isAiGenerated: sharePost.isAiGenerated,
      privacy: 'public',
      likesCount: 0,
      likedByMe: false,
      sharesCount: 0,
      comments: [],
    };
    setPosts((prev) => [
      sharedPost,
      ...prev.map((post) =>
        post.id === sharePost.id ? { ...post, sharesCount: post.sharesCount + 1 } : post
      ),
    ]);
    setSharePost(null);
    showNotice('แชร์โพสต์/คลิปขึ้นหน้าฟีดของคุณเรียบร้อยแล้ว');
  };

  const handleSendLiveChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLive) return;
    const text = liveChatInput.trim();
    if (!text) return;
    setLiveChatMessages((prev) => ({
      ...prev,
      [activeLive.id]: [
        ...(prev[activeLive.id] ?? activeLive.initialChat),
        { id: `lc-${Date.now()}`, author: user.displayName, text },
      ],
    }));
    setLiveChatInput('');
  };

  const blockedUserIdSet = useMemo(() => new Set(blockedUserIds), [blockedUserIds]);
  const notInterestedPostIdSet = useMemo(() => new Set(notInterestedPostIds), [notInterestedPostIds]);

  const filteredPosts = posts.filter((post) => {
    if (post.publishedToFeed === false) return false;
    if (notInterestedPostIdSet.has(post.id)) return false;
    if (post.authorId && blockedUserIdSet.has(post.authorId)) return false;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      post.authorName.toLowerCase().includes(q) ||
      post.content.toLowerCase().includes(q) ||
      post.location.toLowerCase().includes(q) ||
      post.hashtags.some((h) => h.toLowerCase().includes(q));
    const matchesTag = !activeTag || post.hashtags.includes(activeTag);
    const matchesSaved = !showSavedOnly || Boolean(post.isSaved);
    return matchesSearch && matchesTag && matchesSaved;
  });

  const activeOptionsPost = optionsModalPostId
    ? posts.find((p) => p.id === optionsModalPostId) ?? null
    : null;

  const activeLiveChat = activeLive
    ? liveChatMessages[activeLive.id] ?? activeLive.initialChat
    : [];

  return (
    <div className="min-h-[100dvh] bg-[#FDF2F4] text-[#1B4332] flex flex-col">
      {/* Hidden Multi-File Inputs (Always mounted so native file picker / camera opens synchronously on click) */}
      <input
        ref={mediaFileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,image/*,video/*"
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
        onChange={(e) =>
          void handleFileInputChange(e, draftMediaMode === 'ai' ? 'ai' : 'photo')
        }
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
        onChange={(e) =>
          void handleFileInputChange(e, draftMediaMode === 'ai' ? 'ai' : 'photo')
        }
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* 1. Top Feed Header (Matches 1000064388.jpg: Gold PopSocial Logo + Search + Chat + Convenient Hub/Home Back) */}
      <header className="sticky top-0 z-30 pt-safe bg-[#FFF7F8]/95 backdrop-blur-md border-b border-[#EBD5DA]">
        <div className="max-w-[1160px] mx-auto px-3.5 sm:px-6 h-15 sm:h-16 flex items-center justify-between gap-2">
          {/* Left: Back to Hub + Gold PopSocial Play-Bubble Logo + Wordmark */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBackToHub}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/45 flex items-center justify-center text-[#1B4332] transition-colors cursor-pointer shrink-0"
              aria-label="กลับไปหน้า PopSocial Hub"
              title="กลับ PopSocial Hub"
            >
              <ArrowLeft className="w-4.5 h-4.5 stroke-[2.2]" />
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTag(null);
                setSearchQuery('');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex items-center gap-2 cursor-pointer shrink-0"
              aria-label="PopSocial หน้าฟีดหลัก"
            >
              <PopSocialGoldLogoIcon className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 drop-shadow-xs" />
              <span className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-[#1B4332] leading-none whitespace-nowrap">
                PopSocial
              </span>
            </button>
          </div>

          {/* Right: 100% User AI Switch + Cross-Device Account Sync + Quick UniSociety Home button + Gold Search Icon + Gold Chat Icon */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              role="switch"
              aria-checked={aiEnabled}
              onClick={() => {
                const next = !aiEnabled;
                setAiEnabled(next);
                announce(
                  next
                    ? 'เปิดฟีเจอร์ AI แล้ว (ช่วยแปลภาษาและสร้างเนื้อหา AI)'
                    : 'ปิดฟีเจอร์ AI แล้ว (แสดงเนื้อหามนุษย์ต้นฉบับ 100%)'
                );
              }}
              aria-label={aiEnabled ? 'ฟีเจอร์ AI กำลังเปิด (แตะเพื่อปิด)' : 'ฟีเจอร์ AI กำลังปิด (แตะเพื่อเปิด)'}
              title="เปิด-ปิดฟีเจอร์ AI ได้เอง 100% (บันทึกถาวรในเครื่อง)"
              className={`min-h-[34px] px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                aiEnabled
                  ? 'bg-[#1B4332] text-[#F5DC8E] border-[#D4AF37]/80 hover:bg-[#143326]'
                  : 'bg-[#FDF2F4] text-[#4C6B5D] border-[#DFC4CA] hover:border-[#D4AF37]'
              }`}
            >
              <Sparkles className={`w-3.5 h-3.5 shrink-0 ${aiEnabled ? 'text-[#D4AF37]' : 'text-[#8C9E95]'}`} />
              <span>AI: {aiEnabled ? 'เปิด' : 'ปิด'}</span>
            </button>
            <AccountSyncControl compact />
            <button
              type="button"
              onClick={onBackToHome}
              className="hidden sm:inline-flex min-h-[38px] px-3 rounded-full bg-[#FDF2F4] hover:bg-[#F7E1E6] border border-[#D4AF37]/50 text-xs font-bold text-[#1B4332] items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="กลับหน้าแรก UniSociety (4 เสาหลัก)"
            >
              <Home className="w-3.5 h-3.5 text-[#B68E27]" />
              <span>หน้าแรกหลัก</span>
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-label="ค้นหาโพสต์และครีเอเตอร์"
              aria-expanded={searchOpen}
              className={`min-w-[42px] min-h-[42px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                searchOpen
                  ? 'bg-[#D4AF37]/20 text-[#1B4332]'
                  : 'text-[#C49B33] hover:bg-[#FDF2F4]'
              }`}
            >
              <Search className="w-6 h-6 stroke-[2]" />
            </button>

            <button
              type="button"
              onClick={() => {
                announce('เปิด PopSocial Messenger');
                setMessengerMinimized(false);
                setMessengerOpen(true);
              }}
              aria-label="เปิด PopSocial Messenger"
              title="PopSocial Messenger"
              className="relative min-w-[42px] min-h-[42px] rounded-full flex items-center justify-center text-[#C49B33] hover:bg-[#FDF2F4] transition-colors cursor-pointer"
            >
              <MessageCircle className="w-6 h-6 stroke-[2]" />
              {messengerUnreadCount > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF85CE] text-white text-[10px] font-extrabold border-2 border-white flex items-center justify-center shadow-sm">
                  {messengerUnreadCount > 99 ? '99+' : messengerUnreadCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Expandable Real-Time Feed Search Bar */}
        {searchOpen && (
          <div className="max-w-[1160px] mx-auto px-4 sm:px-6 pb-3">
            <div className="max-w-[640px] mx-auto lg:mx-0 flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[#FDF2F4] border border-[#D4AF37]/60">
              <Search className="w-4 h-4 text-[#B68E27] shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อผู้โพสต์, สถานที่, หรือแฮชแท็ก เช่น #คาเฟ่กรุงเทพ..."
                autoFocus
                className="flex-1 bg-transparent text-sm text-[#1B4332] placeholder:text-[#6E7D75] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="p-1 text-[#1B4332]/70 hover:text-[#1B4332] cursor-pointer"
                  aria-label="ล้างคำค้นหา"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Content Wrapper: Faithful Mobile Single-Column + Spacious Desktop 2-Column Feed & Community Rail */}
      <div className="flex-1 w-full max-w-[1160px] mx-auto px-3.5 sm:px-6 pt-4 pb-[92px] lg:pb-12 grid grid-cols-1 xl:grid-cols-[minmax(0,680px)_320px] gap-6 justify-center">
        {/* Primary Feed Column */}
        <div className="w-full max-w-[680px] mx-auto space-y-5">
          {/* 2. Create Post Box ("คุณกำลังคิดอะไรอยู่? แชร์เรื่องราวของคุณ...") */}
          <section
            aria-label="สร้างโพสต์ใหม่"
            className="bg-white/95 rounded-[22px] p-3.5 sm:p-4 border border-[#EED8DC] shadow-[0_10px_28px_-14px_rgba(27,67,50,0.14)]"
          >
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  onOpenProfile ? onOpenProfile(null) : onNavigateRoute('profile')
                }
                aria-label={`เปิดโปรไฟล์ของ ${effectiveUser.displayName}`}
                title="เปิดหน้าโปรไฟล์ของคุณ"
                className="rounded-full p-[2px] bg-gradient-to-br from-[#ECD282] to-[#C89B2D] shrink-0 cursor-pointer transition-transform hover:scale-[1.03]"
              >
                {effectiveUser.avatarUrl ? (
                  <img
                    src={effectiveUser.avatarUrl}
                    alt={effectiveUser.displayName}
                    className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-cover object-top block"
                  />
                ) : (
                  <FeedPersonAvatar
                    variant="ramida"
                    name={effectiveUser.displayName}
                    sizeClass="w-12 h-12 sm:w-14 sm:h-14"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setUploadNotice(null);
                  setComposerOpen(true);
                }}
                className="flex-1 min-h-[54px] px-4 py-2.5 rounded-2xl bg-[#FDF2F4] hover:bg-[#F9E6EA] border border-[#EED0D6] text-left text-[13.5px] sm:text-[15px] font-medium text-[#1B4332]/90 leading-snug transition-colors cursor-pointer"
              >
                คุณกำลังคิดอะไรอยู่? แชร์เรื่องราวของคุณ...
              </button>

              <button
                type="button"
                onClick={() => {
                  setUploadNotice(null);
                  setComposerOpen(true);
                  mediaFileInputRef.current?.click();
                }}
                aria-label="แนบรูปภาพหรือวิดีโอหลายรายการ (สูงสุด 10 รายการ)"
                title="เลือกรูปภาพ / วิดีโอจากเครื่อง (สูงสุด 10 รายการ)"
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#D4AF37] hover:bg-[#FDF2F4] transition-transform active:scale-95 cursor-pointer shrink-0"
              >
                <Camera className="w-7 h-7 fill-[#D4AF37] stroke-white stroke-[1.6]" />
              </button>
            </div>
          </section>

          {/* 2.5 Stories & PopClips Tabs Shelf (Facebook-style placement right below Create Post & above Live Now) */}
          <FeedStoriesAndClipsShelf
            user={user}
            onOpenPopStudio={() => onNavigateRoute('studio')}
            onOpenPagesAndGroups={
              onOpenPagesAndGroups ? () => onOpenPagesAndGroups(null) : undefined
            }
          />

          {/* 3. Live Now Carousel ("กำลังถ่ายทอดสด •" & "ดูทั้งหมด") */}
          <section aria-label="กำลังถ่ายทอดสดตอนนี้" className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <h2 className="text-[16px] sm:text-[17px] font-bold text-[#1B4332] tracking-tight">
                  กำลังถ่ายทอดสด
                </h2>
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full bg-[#E55353]"
                  aria-hidden="true"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setPopLiveArenaOpen(true);
                    announce('เปิดเวทีไลฟ์สด PopLive สไตล์ TikTok');
                  }}
                  className="min-h-[32px] px-2.5 py-1 rounded-full bg-gradient-to-r from-[#FF85CE] via-[#E04F82] to-[#D4AF37] hover:brightness-105 text-white text-[11px] font-extrabold inline-flex items-center gap-1 shadow-xs transition cursor-pointer whitespace-nowrap"
                >
                  <span>🔴 PopLive (PK/คู่/กลุ่ม)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLiveUltraStudioOpen(true);
                    announce('เปิดห้องพรีวิวไลฟ์สด Pop Studio Ultra');
                  }}
                  className="min-h-[32px] px-2.5 py-1 rounded-full bg-gradient-to-r from-[#E04F54] to-[#FF6FA9] hover:brightness-105 text-white text-[11px] font-bold inline-flex items-center gap-1 shadow-xs transition cursor-pointer whitespace-nowrap"
                >
                  <span>🔴 ไลฟ์สด (Ultra)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLiveBeautyEngineOpen(true);
                    announce('เปิดฟิลเตอร์อัตโนมัติ Auto-Match สำหรับไลฟ์สด');
                  }}
                  className="min-h-[32px] px-2.5 py-1 rounded-full bg-[#134632] hover:bg-[#0c2d20] text-[#f6d87e] border border-[#D4AF37]/75 text-[11px] font-bold inline-flex items-center gap-1 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>✨ ฟิลเตอร์อัตโนมัติ (Auto-Match)</span>
                </button>
                {isSupabaseConfigured() && (
                  <button
                    type="button"
                    onClick={() => void handleManualSupabaseRefresh()}
                    disabled={isSyncingSupabaseFeed}
                    title="ดึงโพสต์ล่าสุดจาก Supabase ข้ามเครื่อง"
                    className="min-h-[32px] px-2.5 py-1 rounded-full bg-white/90 hover:bg-[#FDF2F4] border border-[#D4AF37]/60 text-[#1B4332] text-[11px] font-bold inline-flex items-center gap-1 shadow-xs transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-[#B58922] ${isSyncingSupabaseFeed ? 'animate-spin' : ''}`} />
                    <span>{isSyncingSupabaseFeed ? 'กำลังซิงก์...' : 'รีเฟรชฟีด'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAllLiveOpen(true)}
                  className="text-sm font-bold text-[#1B4332] hover:text-[#B58922] transition-colors cursor-pointer"
                >
                  ดูทั้งหมด
                </button>
              </div>
            </div>

            {sbSyncErrorBanner && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11.5px] font-semibold text-rose-800 leading-relaxed"
              >
                <span className="break-words min-w-0">⚠️ {sbSyncErrorBanner}</span>
                <button
                  type="button"
                  onClick={() => setSbSyncErrorBanner(null)}
                  className="text-rose-600 hover:text-rose-900 font-bold shrink-0 cursor-pointer"
                  aria-label="ปิดการแจ้งเตือนข้อผิดพลาด Supabase"
                >
                  ✕
                </button>
              </div>
            )}

            <div className="flex items-start gap-3.5 sm:gap-4 overflow-x-auto pb-2 pt-0.5 px-0.5">
              {combinedLiveStreamers.map((streamer) => (
                <button
                  key={streamer.id}
                  type="button"
                  onClick={() => {
                    setActiveLive(streamer);
                    setLiveHearts(0);
                    announce(`กำลังรับชมถ่ายทอดสดของ ${streamer.name}`);
                  }}
                  className="flex flex-col items-center shrink-0 w-[68px] sm:w-[76px] group cursor-pointer"
                >
                  <div className="relative">
                    <div className="p-[2.5px] rounded-full bg-gradient-to-b from-[#ECD282] via-[#D4AF37] to-[#A67C1E] shadow-xs group-hover:scale-[1.03] transition-transform">
                      <div className="p-[2px] rounded-full bg-[#FDF2F4]">
                        <FeedPersonAvatar
                          variant={streamer.avatarVariant}
                          name={streamer.name}
                          sizeClass="w-[58px] h-[58px] sm:w-[64px] sm:h-[64px]"
                        />
                      </div>
                    </div>

                    {/* Exact LIVE pill overlaid at bottom center of avatar ring */}
                    <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-[1.5px] rounded-md bg-[#E04F54] text-white text-[10px] font-extrabold tracking-wider leading-tight shadow-xs border border-white">
                      LIVE
                    </span>
                  </div>

                  <span className="mt-2.5 text-xs sm:text-[13px] font-bold text-[#1B4332] truncate max-w-full">
                    {streamer.name}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Active Hashtag Filter Notice */}
          {activeTag && (
            <div className="flex items-center justify-between px-4 py-2 rounded-2xl bg-white/90 border border-[#D4AF37]/50 text-xs sm:text-sm">
              <span className="font-semibold text-[#1B4332]">
                กำลังกรองโพสต์ตามแฮชแท็ก: <strong className="text-[#A87F1E]">{activeTag}</strong>
              </span>
              <button
                type="button"
                onClick={() => setActiveTag(null)}
                className="font-bold text-[#1B4332] hover:underline cursor-pointer"
              >
                แสดงทั้งหมด
              </button>
            </div>
          )}

          {/* Saved Posts Filter Notice (from "จัดการฟีดของคุณ") */}
          {showSavedOnly && (
            <div className="flex items-center justify-between px-4 py-2 rounded-2xl bg-white/90 border border-[#D4AF37]/50 text-xs sm:text-sm">
              <span className="font-semibold text-[#1B4332] inline-flex items-center gap-1.5">
                <BookmarkCheck className="w-4 h-4 text-[#C49B33]" />
                <span>กำลังแสดงเฉพาะโพสต์ที่บันทึกไว้</span>
              </span>
              <button
                type="button"
                onClick={() => setShowSavedOnly(false)}
                className="font-bold text-[#1B4332] hover:underline cursor-pointer"
              >
                แสดงทั้งหมด
              </button>
            </div>
          )}

          {/* 4. Continuous Timeline Feed Cards */}
          <section aria-label="ฟีดข่าวสารและโพสต์จากชุมชน" className="space-y-4 sm:space-y-5">
            {filteredPosts.map((post, postIdx) => {
              const commentsOpen = Boolean(openCommentsMap[post.id]);
              const isPlaying = Boolean(playingVideos[post.id]);
              const isMuted = mutedVideos[post.id] ?? true;
              const isOwner = isOwnPost(post);
              const displayAuthorName = isOwner ? effectiveUser.displayName : post.authorName;
              const displayAuthorAvatarUrl = isOwner
                ? effectiveUser.avatarUrl
                : post.authorAvatarUrl;
              const totalCommentsCount = countAllComments(post.comments);

              const showIntegratedPages =
                !showSavedOnly && !activeTag && searchQuery.trim().length === 0;
              const followedEntryAfter0 =
                showIntegratedPages && postIdx === 0 ? followedPageFeedEntries[0] : undefined;
              const organicRecAfter1 =
                showIntegratedPages && postIdx === 1
                  ? organicPageRecommendations.find((r) => r.page.posts.length > 0)
                  : undefined;
              const showOrganicShelfAfter2 =
                showIntegratedPages && postIdx === 2 && organicPageRecommendations.length > 0;
              const followedEntryAfter3 =
                showIntegratedPages && postIdx === 3 ? followedPageFeedEntries[1] : undefined;
              const organicRecAfter4 =
                showIntegratedPages && postIdx === 4
                  ? organicPageRecommendations.filter((r) => r.page.posts.length > 0)[1]
                  : undefined;

              return (
                <React.Fragment key={post.id}>
                  <article
                    data-post-id={post.id}
                    className={`bg-white/95 rounded-[24px] p-4 sm:p-5 border border-[#EED8DC] shadow-[0_12px_30px_-16px_rgba(27,67,50,0.16)] transition-shadow${
                      highlightedPostId === post.id ? ' ring-2 ring-[#D4AF37]' : ''
                    }`}
                  >
                  {post.isPinned && (
                    <div className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FDF2F4] border border-[#D4AF37]/55 text-[11px] font-bold text-[#9C761C]">
                      <Pin className="w-3 h-3 shrink-0" />
                      <span>โพสต์ที่ปักหมุด</span>
                    </div>
                  )}
                  {/* Post Header: Avatar + Name + Time/Location + Follow + Three-Dot Menu (•••) */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          const target: ProfileTargetDescriptor = {
                            isOwner,
                            authorId: post.authorId,
                            authorName: displayAuthorName,
                            authorAvatar: post.authorAvatar,
                            authorAvatarUrl: displayAuthorAvatarUrl,
                          };
                          if (onOpenProfile) {
                            onOpenProfile(isOwner ? null : target);
                          } else {
                            onNavigateRoute('profile');
                          }
                        }}
                        aria-label={`เปิดโปรไฟล์ของ ${displayAuthorName}`}
                        className="rounded-full p-[1.5px] bg-[#D4AF37]/60 shrink-0 cursor-pointer transition-transform hover:scale-[1.03]"
                      >
                        {displayAuthorAvatarUrl ? (
                          <img
                            src={displayAuthorAvatarUrl}
                            alt={displayAuthorName}
                            className="w-12 h-12 sm:w-13 sm:h-13 rounded-full object-cover object-top block"
                          />
                        ) : (
                          <FeedPersonAvatar
                            variant={post.authorAvatar}
                            name={displayAuthorName}
                            sizeClass="w-12 h-12 sm:w-13 sm:h-13"
                          />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              const target: ProfileTargetDescriptor = {
                                isOwner,
                                authorId: post.authorId,
                                authorName: displayAuthorName,
                                authorAvatar: post.authorAvatar,
                                authorAvatarUrl: displayAuthorAvatarUrl,
                              };
                              if (onOpenProfile) {
                                onOpenProfile(isOwner ? null : target);
                              } else {
                                onNavigateRoute('profile');
                              }
                            }}
                            className="text-left text-[16px] sm:text-[17px] font-bold text-[#1B4332] hover:underline leading-snug truncate cursor-pointer"
                          >
                            {displayAuthorName}
                          </button>
                          {!isOwner && (
                            <button
                              type="button"
                              onClick={() => handleToggleFollow(post.id)}
                              aria-pressed={Boolean(post.isFollowing)}
                              className={`min-h-[28px] px-3 py-0.5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                                post.isFollowing
                                  ? 'bg-[#FDF2F4] text-[#1B4332] border border-[#D4AF37]'
                                  : 'bg-[#D4AF37] hover:bg-[#C39B28] text-white shadow-2xs'
                              }`}
                            >
                              {post.isFollowing ? 'กำลังติดตาม ✓' : 'ติดตาม'}
                            </button>
                          )}
                          {post.isSaved && (
                            <BookmarkCheck
                              className="w-3.5 h-3.5 text-[#C49B33] shrink-0"
                              aria-label="บันทึกโพสต์แล้ว"
                            />
                          )}
                        </div>
                        <p className="text-xs sm:text-[13px] font-medium text-[#355A49] tabular-nums flex flex-wrap items-center gap-1">
                          <span>
                            {formatThaiRelativeTime(post.createdAt, nowMs, post.timeAgo)}
                            {post.location && post.location.trim().length > 0
                              ? ` • ${post.location}`
                              : ''}
                          </span>
                          <span
                            title={`ความเป็นส่วนตัว: ${
                              (post.privacy ?? 'public') === 'only-me'
                                ? 'เฉพาะฉัน'
                                : (post.privacy ?? 'public') === 'followers'
                                  ? 'ผู้ติดตาม'
                                  : 'สาธารณะ'
                            }`}
                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#8C6A1B]"
                          >
                            •{' '}
                            {(post.privacy ?? 'public') === 'only-me' ? (
                              <>
                                <Lock className="w-3 h-3 shrink-0" /> เฉพาะฉัน
                              </>
                            ) : (post.privacy ?? 'public') === 'followers' ? (
                              <>
                                <Users className="w-3 h-3 shrink-0" /> ผู้ติดตาม
                              </>
                            ) : (
                              <>
                                <Globe className="w-3 h-3 shrink-0" /> สาธารณะ
                              </>
                            )}
                          </span>
                          {post.isEdited && (
                            <span className="text-[11px] text-[#6B8075]">• แก้ไขแล้ว</span>
                          )}
                          {post.isAiGenerated ? (
                            <span
                              title="เนื้อหานี้มี AI ช่วยสร้างและเปิดเผยอย่างโปร่งใส"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#1B4332]/90 text-[#F5DC8E] border border-[#D4AF37]/70 text-[10.5px] font-bold"
                            >
                              <Sparkles className="w-2.5 h-2.5 shrink-0" />
                              <span>AI ช่วยสร้าง</span>
                            </span>
                          ) : (
                            <span
                              title="เนื้อหาต้นฉบับที่สร้างโดยมนุษย์จริง (Human-Origin)"
                              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#F4FBF7] text-[#1B4332] border border-[#1B4332]/20 text-[10.5px] font-semibold"
                            >
                              <Check className="w-2.5 h-2.5 text-[#2D6A4F] stroke-[2.6] shrink-0" />
                              <span>สร้างโดยมนุษย์จริง</span>
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center shrink-0">
                      {/* Top-Right Three-Dot Post Options Button (•••) */}
                      <button
                        type="button"
                        onClick={() => setOptionsModalPostId(post.id)}
                        aria-label="ตัวเลือกเพิ่มเติมของโพสต์"
                        title="ตัวเลือกโพสต์"
                        className="min-w-[38px] min-h-[38px] rounded-full hover:bg-[#FDF2F4] text-[#1B4332] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      >
                        <MoreHorizontal className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {/* Post Text, Independent Multi-Language Translation (Text, Image Overlays, Music) & Clickable Hashtags */}
                  {(() => {
                    const hasPhotoMedia = Boolean(
                      (post.media && post.media.some((m) => m.kind === 'image')) ||
                        (post.uploadedMediaUrl && post.mediaType !== 'video') ||
                        (post.mediaScene && post.mediaType !== 'video')
                    );
                    const imageOverlayTexts = (post.media ?? [])
                      .flatMap((m) => (m.overlays ?? []).map((ov) => (ov.content ?? '').trim()))
                      .filter(Boolean);
                    const fallbackMediaDescription = post.musicTrack
                      ? `${post.musicTrack.title}${post.musicTrack.artist ? ` — ${post.musicTrack.artist}` : ''}`
                      : hasPhotoMedia
                        ? post.uploadedMediaFileName
                            ?.replace(/\.[a-zA-Z0-9]{2,5}$/, '')
                            .replace(/[-_]+/g, ' ')
                            .trim() ||
                          (post.isAiGenerated
                            ? `ภาพสร้างโดย AI จาก ${displayAuthorName}`
                            : `โพสต์รูปภาพจาก ${displayAuthorName}`)
                        : '';
                    const combinedTranslatableText = [
                      post.content.trim(),
                      ...imageOverlayTexts,
                    ]
                      .filter(Boolean)
                      .join(' · ') || fallbackMediaDescription;
                    const translationKind: 'text' | 'image' | 'music' = post.musicTrack
                      ? 'music'
                      : hasPhotoMedia
                        ? 'image'
                        : 'text';

                    return (
                      <>
                        {(post.content || post.hashtags.length > 0 || combinedTranslatableText) && (
                          <div className="mt-3.5 text-[14.5px] sm:text-[15.5px] text-[#1B4332] leading-relaxed whitespace-pre-line">
                            {post.content && <p>{post.content}</p>}
                            {combinedTranslatableText && (
                              <PostTextTranslationBlock
                                sourceText={combinedTranslatableText}
                                contentKind={translationKind}
                                variant="feed"
                              />
                            )}
                            {post.hashtags.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-x-2 gap-y-1">
                                {post.hashtags.map((tag) => (
                                  <button
                                    key={tag}
                                    type="button"
                                    onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                                    className="font-semibold text-[#1B4332] hover:text-[#B58922] transition-colors cursor-pointer"
                                  >
                                    {tag}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Universal Link Preview & Auto Media Embed (YouTube, Vimeo, TikTok, Spotify, OG Cards, Direct Video/Audio/Image) */}
                        <SectionErrorBoundary sectionName="ตัวอย่างลิงก์" compact>
                          <AutoPostLinkPreview linkPreview={post.linkPreview} content={post.content} />
                        </SectionErrorBoundary>
                      </>
                    );
                  })()}

                  {/* Real User-Uploaded Multi-Photo / Video Gallery (1-10 Items, Facebook-style Grid + Lightbox + Music) */}
                  {post.media && post.media.length > 0 ? (
                    <FeedMediaGallery
                      postId={post.id}
                      media={post.media}
                      authorName={displayAuthorName}
                      isAiGenerated={post.isAiGenerated}
                      musicTrack={post.musicTrack}
                      audioMix={post.audioMix}
                      photoMotion={post.photoMotion}
                      audioScriptText={post.content}
                      captionText={post.content}
                      onOpenVideoViewer={(idx) =>
                        setActiveVideoViewer({ postId: post.id, mediaIndex: idx })
                      }
                    />
                  ) : post.uploadedMediaUrl ? (
                    <FeedMediaGallery
                      postId={post.id}
                      media={[
                        {
                          id: `${post.id}-single`,
                          kind: post.mediaType === 'video' ? 'video' : 'image',
                          url: post.uploadedMediaUrl,
                          fileName: post.uploadedMediaFileName,
                        },
                      ]}
                      authorName={displayAuthorName}
                      isAiGenerated={post.isAiGenerated}
                      musicTrack={post.musicTrack}
                      audioMix={post.audioMix}
                      photoMotion={post.photoMotion}
                      audioScriptText={post.content}
                      captionText={post.content}
                      onOpenVideoViewer={(idx) =>
                        setActiveVideoViewer({ postId: post.id, mediaIndex: idx })
                      }
                    />
                  ) : post.mediaScene && post.mediaType === 'video' ? (
                    <FeedSceneAutoplayCard
                      postId={post.id}
                      scene={post.mediaScene}
                      isAiGenerated={post.isAiGenerated}
                      videoDuration={post.videoDuration}
                      audioScriptText={post.content}
                      onOpenFullScreen={() => {
                        setPlayingVideos((prev) => ({ ...prev, [post.id]: false }));
                        setActiveVideoViewer({ postId: post.id, mediaIndex: 0 });
                      }}
                      onAnnounce={announce}
                    />
                  ) : post.mediaScene ? (
                    <div className="relative mt-3.5 rounded-2xl overflow-hidden border border-[#EED8DC] bg-[#F8E9EC]">
                      <div className="relative aspect-[16/10] bg-[#F8E9EC]">
                        <FeedPostSceneArtwork scene={post.mediaScene} isPlaying={isPlaying} />

                        {/* AI-Generated Content Badge ("เนื้อหาที่สร้างโดย AI") */}
                        {post.isAiGenerated && (
                          <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1B4332]/90 text-[#F5DC8E] border border-[#D4AF37]/80 text-[11px] sm:text-xs font-bold backdrop-blur-xs shadow-sm">
                            <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            <span>เนื้อหาที่สร้างโดย AI</span>
                          </div>
                        )}

                        {post.musicTrack && (
                          <div className="pointer-events-none absolute inset-x-2.5 bottom-2 z-20">
                            <FeedPostMusicBar
                              postKey={post.id}
                              musicTrack={post.musicTrack}
                              audioMix={post.audioMix}
                              variant="marquee"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  ) : null}

                  {/* Playable Music Bar for text-only posts (photo & AI-scene posts embed the music bar inside their card frame) */}
                  {post.musicTrack &&
                    post.mediaType !== 'video' &&
                    !(post.media && post.media.length > 0) &&
                    !post.uploadedMediaUrl &&
                    !post.mediaScene && (
                      <FeedPostMusicBar
                        postKey={post.id}
                        musicTrack={post.musicTrack}
                        audioMix={post.audioMix}
                      />
                    )}

                  {/* Reaction & Engagement Summary Row under Post */}
                  {(post.likesCount > 0 || totalCommentsCount > 0 || post.sharesCount > 0) && (
                    <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[#4C6B5D]">
                      <div>
                        <ReactionSummaryPill
                          count={post.likesCount}
                          likedByMe={post.likedByMe}
                          myReaction={post.myReaction}
                          size="post"
                        />
                      </div>
                      <div className="flex items-center gap-3 tabular-nums font-medium">
                        {totalCommentsCount > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setOpenCommentsMap((prev) => ({
                                ...prev,
                                [post.id]: !commentsOpen,
                              }))
                            }
                            className="hover:underline cursor-pointer"
                          >
                            {totalCommentsCount} ความคิดเห็น
                          </button>
                        )}
                        {post.sharesCount > 0 && <span>{post.sharesCount} แชร์</span>}
                      </div>
                    </div>
                  )}

                  {/* Post Interactive Footer Bar: Press-and-Hold Animated Reactions "ถูกใจ", ความคิดเห็น, แชร์ */}
                  <div className="relative mt-2.5 pt-2 border-t border-[#F4E2E6] flex items-center justify-between gap-2">
                    {/* Press-and-Hold / Slide Animated Reaction Trigger */}
                    <ReactionTriggerButton
                      variant="post"
                      likedByMe={post.likedByMe}
                      myReaction={post.myReaction}
                      likesCount={post.likesCount}
                      showCount={false}
                      onQuickToggle={() => handleToggleLike(post.id)}
                      onSelectReaction={(kind) => handleToggleLike(post.id, kind)}
                    />

                    {/* Comment Toggle */}
                    <button
                      type="button"
                      onClick={() =>
                        setOpenCommentsMap((prev) => ({
                          ...prev,
                          [post.id]: !commentsOpen,
                        }))
                      }
                      aria-expanded={commentsOpen}
                      className={`min-h-[40px] px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                        commentsOpen
                          ? 'bg-[#FDF2F4] text-[#1B4332]'
                          : 'text-[#1B4332] hover:bg-[#FDF2F4]'
                      }`}
                    >
                      <MessageCircle className="w-5 h-5 text-[#C49B33]" />
                      <span className="tabular-nums">ความคิดเห็น</span>
                    </button>

                    {/* Share Trigger */}
                    <button
                      type="button"
                      onClick={() => setSharePost(post)}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1B4332] hover:bg-[#FDF2F4] transition-colors cursor-pointer"
                    >
                      <Share2 className="w-5 h-5 text-[#C49B33]" />
                      <span className="tabular-nums">แชร์</span>
                    </button>
                  </div>

                  {/* Post Interest Feedback Prompt ("คุณสนใจโพสต์นี้ไหม") — Only on other users' posts */}
                  {!isOwner && !postInterestFeedback[post.id] && (
                    <div
                      role="region"
                      aria-label="แบบสอบถามความสนใจโพสต์"
                      className="mt-2.5 px-3.5 py-2.5 rounded-2xl bg-[#FDF2F4] border border-[#EED0D6] flex flex-wrap items-center justify-between gap-2.5"
                    >
                      <p className="text-xs sm:text-[13px] font-bold text-[#1B4332]">
                        คุณสนใจโพสต์นี้ไหม
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handlePostInterestFeedback(post.id, 'interested')}
                          className="min-h-[34px] px-3.5 py-1 rounded-xl bg-[#1B4332] hover:bg-[#143527] text-[#F5DC8E] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer touch-manipulation"
                        >
                          <ThumbsUp className="w-3.5 h-3.5 shrink-0" />
                          <span>สนใจ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePostInterestFeedback(post.id, 'not-interested')}
                          className="min-h-[34px] px-3.5 py-1 rounded-xl bg-white hover:bg-[#F9E4E9] text-[#1B4332] border border-[#D4AF37]/60 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer touch-manipulation"
                        >
                          <ThumbsDown className="w-3.5 h-3.5 shrink-0 text-[#8C6A1B]" />
                          <span>ไม่สนใจ</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Upgraded Comment & Nested Reply System */}
                  {commentsOpen && (
                    <FeedCommentSection
                      post={post}
                      user={effectiveUser}
                      currentUserId={currentUserId}
                      nowMs={nowMs}
                      onAddComment={handleAddComment}
                      onReactComment={handleReactComment}
                      onPinComment={handlePinComment}
                      onDeleteComment={handleDeleteComment}
                      onEditComment={handleEditComment}
                      onCopyComment={(text) =>
                        copyToClipboard(text, 'คัดลอกข้อความความคิดเห็นแล้ว')
                      }
                    />
                  )}
                  </article>

                  {/* Auto-injected Update from Followed Page #1 */}
                  {followedEntryAfter0 && (
                    <FeedPagePostCard
                      page={followedEntryAfter0.page}
                      post={followedEntryAfter0.post}
                      isFollowed={followedCommunityPages.includes(followedEntryAfter0.page.id)}
                      user={effectiveUser}
                      currentUserId={currentUserId}
                      nowMs={nowMs}
                      onToggleFollowPage={handleToggleFollowCommunityPage}
                      onToggleLikePost={handleToggleLikeCommunityPagePost}
                      onSharePost={handleShareCommunityPagePost}
                      onAddComment={handleAddCommunityPageComment}
                      onReactComment={handleReactCommunityPageComment}
                      onPinComment={handlePinCommunityPageComment}
                      onDeleteComment={handleDeleteCommunityPageComment}
                      onEditComment={handleEditCommunityPageComment}
                      onCopyComment={(text) =>
                        copyToClipboard(text, 'คัดลอกข้อความความคิดเห็นแล้ว')
                      }
                      onOpenPage={(pageId) => onOpenPagesAndGroups?.(pageId)}
                    />
                  )}

                  {/* Organic Social Graph Recommended Public Page Post #1 */}
                  {organicRecAfter1 && organicRecAfter1.page.posts[0] && (
                    <FeedPagePostCard
                      page={organicRecAfter1.page}
                      post={organicRecAfter1.page.posts[0]}
                      isFollowed={followedCommunityPages.includes(organicRecAfter1.page.id)}
                      user={effectiveUser}
                      currentUserId={currentUserId}
                      nowMs={nowMs}
                      isOrganicDiscovery
                      contextLabel={organicRecAfter1.contextLabel}
                      contextDetail={organicRecAfter1.contextDetail}
                      onToggleFollowPage={handleToggleFollowCommunityPage}
                      onToggleLikePost={handleToggleLikeCommunityPagePost}
                      onSharePost={handleShareCommunityPagePost}
                      onAddComment={handleAddCommunityPageComment}
                      onReactComment={handleReactCommunityPageComment}
                      onPinComment={handlePinCommunityPageComment}
                      onDeleteComment={handleDeleteCommunityPageComment}
                      onEditComment={handleEditCommunityPageComment}
                      onCopyComment={(text) =>
                        copyToClipboard(text, 'คัดลอกข้อความความคิดเห็นแล้ว')
                      }
                      onOpenPage={(pageId) => onOpenPagesAndGroups?.(pageId)}
                    />
                  )}

                  {/* Organic Social Graph Discovery Strip (Friends / Friends-of-Friends / Interest Match) */}
                  {showOrganicShelfAfter2 && (
                    <FeedOrganicPagesShelf
                      recommendations={organicPageRecommendations}
                      followedPages={followedCommunityPages}
                      onToggleFollowPage={handleToggleFollowCommunityPage}
                      onOpenPage={(pageId) => onOpenPagesAndGroups?.(pageId)}
                      onExploreAllPages={() => onOpenPagesAndGroups?.(null)}
                    />
                  )}

                  {/* Auto-injected Update from Followed Page #2 */}
                  {followedEntryAfter3 && (
                    <FeedPagePostCard
                      page={followedEntryAfter3.page}
                      post={followedEntryAfter3.post}
                      isFollowed={followedCommunityPages.includes(followedEntryAfter3.page.id)}
                      user={effectiveUser}
                      currentUserId={currentUserId}
                      nowMs={nowMs}
                      onToggleFollowPage={handleToggleFollowCommunityPage}
                      onToggleLikePost={handleToggleLikeCommunityPagePost}
                      onSharePost={handleShareCommunityPagePost}
                      onAddComment={handleAddCommunityPageComment}
                      onReactComment={handleReactCommunityPageComment}
                      onPinComment={handlePinCommunityPageComment}
                      onDeleteComment={handleDeleteCommunityPageComment}
                      onEditComment={handleEditCommunityPageComment}
                      onCopyComment={(text) =>
                        copyToClipboard(text, 'คัดลอกข้อความความคิดเห็นแล้ว')
                      }
                      onOpenPage={(pageId) => onOpenPagesAndGroups?.(pageId)}
                    />
                  )}

                  {/* Organic Social Graph Recommended Public Page Post #2 */}
                  {organicRecAfter4 && organicRecAfter4.page.posts[0] && (
                    <FeedPagePostCard
                      page={organicRecAfter4.page}
                      post={organicRecAfter4.page.posts[0]}
                      isFollowed={followedCommunityPages.includes(organicRecAfter4.page.id)}
                      user={effectiveUser}
                      currentUserId={currentUserId}
                      nowMs={nowMs}
                      isOrganicDiscovery
                      contextLabel={organicRecAfter4.contextLabel}
                      contextDetail={organicRecAfter4.contextDetail}
                      onToggleFollowPage={handleToggleFollowCommunityPage}
                      onToggleLikePost={handleToggleLikeCommunityPagePost}
                      onSharePost={handleShareCommunityPagePost}
                      onAddComment={handleAddCommunityPageComment}
                      onReactComment={handleReactCommunityPageComment}
                      onPinComment={handlePinCommunityPageComment}
                      onDeleteComment={handleDeleteCommunityPageComment}
                      onEditComment={handleEditCommunityPageComment}
                      onCopyComment={(text) =>
                        copyToClipboard(text, 'คัดลอกข้อความความคิดเห็นแล้ว')
                      }
                      onOpenPage={(pageId) => onOpenPagesAndGroups?.(pageId)}
                    />
                  )}
                </React.Fragment>
              );
            })}

            {filteredPosts.length === 0 && (
              <div className="bg-white/95 rounded-[24px] p-8 text-center border border-[#EED8DC]">
                <p className="text-sm font-bold text-[#1B4332]">
                  {showSavedOnly
                    ? 'ยังไม่มีโพสต์ที่คุณบันทึกไว้'
                    : 'ไม่พบโพสต์ที่ตรงกับคำค้นหา'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveTag(null);
                    setShowSavedOnly(false);
                  }}
                  className="mt-3 min-h-[40px] px-5 rounded-xl bg-[#D4AF37] text-white text-xs font-bold cursor-pointer"
                >
                  แสดงโพสต์ทั้งหมด
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Desktop Right Community & Navigation Rail (No Commerce Widgets!) */}
        <aside
          aria-label="ทางลัดชุมชนและแฮชแท็ก PopSocial"
          className="hidden xl:block space-y-4 sticky top-[82px] self-start"
        >
          {/* Quick Return to PopSocial Hub & UniSociety Home */}
          <div className="bg-white/95 rounded-[22px] p-4 border border-[#EED8DC] shadow-xs space-y-2.5">
            <h3 className="text-sm font-bold text-[#1B4332]">ทางลัดระบบนิเวศ</h3>
            <button
              type="button"
              onClick={onBackToHub}
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/50 text-xs font-bold text-[#1B4332] flex items-center justify-between cursor-pointer"
            >
              <span>กลับ PopSocial Hub</span>
              <ArrowLeft className="w-4 h-4 text-[#B68E27]" />
            </button>
            <button
              type="button"
              onClick={onBackToHome}
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#1B4332] hover:bg-[#133325] text-xs font-bold text-[#F5DC8E] flex items-center justify-between cursor-pointer"
            >
              <span>หน้าแรก UniSociety (4 เสาหลัก)</span>
              <Home className="w-4 h-4" />
            </button>
          </div>

          {/* Trending Community Hashtags */}
          <div className="bg-white/95 rounded-[22px] p-4 border border-[#EED8DC] shadow-xs">
            <h3 className="text-sm font-bold text-[#1B4332] mb-2.5">หัวข้อยอดนิยมใน PopSocial</h3>
            <div className="flex flex-wrap gap-2">
              {TRENDING_HASHTAGS.map((tag) => {
                const isSelected = activeTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setActiveTag(isSelected ? null : tag)}
                    className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#1B4332] text-[#F5DC8E]'
                        : 'bg-[#FDF2F4] text-[#1B4332] border border-[#D4AF37]/40 hover:border-[#D4AF37]'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Creator Studio Shortcut */}
          <div className="rounded-[22px] p-4 bg-gradient-to-br from-[#1B4332] to-[#0E2C1F] border border-[#D4AF37]/80 text-white shadow-sm">
            <p className="text-xs font-bold text-[#F3D88B]">Pop Studio · สร้างคลิปสั้น</p>
            <p className="text-xs text-[#E3EFE9] mt-1 leading-relaxed">
              ตัดต่อคลิป ปรับแสงฟิลเตอร์ หรือสร้างสรรค์งานภาพด้วย AI พร้อมเผยแพร่ลงหน้าฟีดทันที
            </p>
            <button
              type="button"
              onClick={() => onNavigateRoute('studio')}
              className="mt-3 w-full min-h-[40px] rounded-xl bg-[#D4AF37] hover:bg-[#C39B28] text-[#102E21] text-xs font-extrabold cursor-pointer"
            >
              เข้าสู่ Pop Studio →
            </button>
          </div>
        </aside>
      </div>

      {/* Share / Action Confirmation Toast (with Undo for Move to Trash) */}
      {shareToast && (
        <div
          role="status"
          className="fixed bottom-[86px] lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-[#1B4332] text-[#F6DE95] border border-[#D4AF37] text-xs sm:text-sm font-bold shadow-xl flex items-center gap-2.5 max-w-[92vw]"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span className="truncate">{shareToast}</span>
          {lastRemovedPost && (
            <button
              type="button"
              onClick={handleUndoRemovePost}
              className="px-2.5 py-0.5 rounded-full bg-[#D4AF37] hover:bg-[#E2BE52] text-[#102E21] text-xs font-extrabold cursor-pointer shrink-0"
            >
              เลิกทำ
            </button>
          )}
        </div>
      )}

      {/* MODAL 1: Create Post Composer with Real Photo/Video/Camera Upload & Instant Media Preview */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="สร้างโพสต์ใหม่ใน PopSocial"
        >
          <form
            noValidate
            onSubmit={handlePublishPost}
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-[#FFFDFD] rounded-3xl p-5 border-2 border-[#D4AF37]/65 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#F1DCE1]">
              <h3 className="text-base sm:text-lg font-bold text-[#1B4332]">สร้างโพสต์ใหม่</h3>
              <button
                type="button"
                onClick={() => {
                  storyAudioEngine.stop();
                  setMusicPickerOpen(false);
                  setMediaEditorState(null);
                  setComposerOpen(false);
                }}
                className="min-w-[38px] min-h-[38px] rounded-full hover:bg-[#FDF2F4] flex items-center justify-center text-[#1B4332] cursor-pointer"
                aria-label="ปิดหน้าต่างสร้างโพสต์"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center gap-3">
                {effectiveUser.avatarUrl ? (
                  <img
                    src={effectiveUser.avatarUrl}
                    alt={effectiveUser.displayName}
                    className="w-11 h-11 rounded-full object-cover object-top border border-[#D4AF37]/60 shrink-0 block"
                  />
                ) : (
                  <FeedPersonAvatar
                    variant="ramida"
                    name={effectiveUser.displayName}
                    sizeClass="w-11 h-11"
                  />
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-[#1B4332] truncate">
                    {effectiveUser.displayName}
                  </p>
                  <p className="text-[11px] text-[#5C7468]">
                    {draftLocation.trim() ? `📍 ${draftLocation.trim()}` : 'ไม่ระบุสถานที่ (เป็นส่วนตัว)'}
                  </p>
                </div>
              </div>

              {/* Optional GPS & Smart Place Search Location Picker */}
              <LocationPickerField
                value={draftLocation}
                onChange={setDraftLocation}
                compact
              />
            </div>

            <textarea
              rows={3}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder={t.feedCreatePostPlaceholder}
              className="w-full p-3.5 rounded-2xl bg-[#FDF2F4] border border-[#EED0D6] text-sm text-[#1B4332] placeholder:text-[#6B8075] focus:outline-none focus:border-[#D4AF37] resize-none"
            />

            {/* Live Universal Link Preview & Automatic Media Embed inside Create Post */}
            {isLoadingLinkPreview && !draftLinkPreview && (
              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[#FDF2F4] border border-[#EED0D6] text-xs font-semibold text-[#1B4332]">
                <Loader2 className="w-4 h-4 animate-spin text-[#B58922] shrink-0" />
                <span>{t.linkPreviewLoading}</span>
              </div>
            )}
            {draftLinkPreview && (
              <SectionErrorBoundary sectionName="ตัวอย่างลิงก์" compact>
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
              </SectionErrorBoundary>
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
                      : 'ปิดฟีเจอร์ AI อยู่ (เปิดได้เองที่สวิตช์ AI ด้านบน)'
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
                  {/* AI Mode Disclosure Banner if AI mode is active with uploaded media */}
                  {draftMediaMode === 'ai' && (
                    <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#1B4332] text-[#F5DC8E] border border-[#D4AF37] text-[11px] font-bold">
                      <span className="inline-flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>เนื้อหาที่สร้างโดย AI (จะแสดงป้ายนี้บนโพสต์ที่เผยแพร่)</span>
                      </span>
                    </div>
                  )}

                  {/* Single item preview uses clean full-fit head-safe preview; 2+ items use ordered grid */}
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
                          (typeof item.mediaZoom === 'number' && Math.abs(item.mediaZoom - 1) > 0.01) ||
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
                              item.kind === 'video' || hasCustomFrame ? 'bg-[#0F241B]' : 'bg-[#FAF0F2]'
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

                            {/* Live Effect Tint */}
                            {tintCls && (
                              <div className={`absolute inset-0 pointer-events-none ${tintCls}`} />
                            )}

                            {/* Live Placed Text Overlays Preview */}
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

                            {/* Order Number Badge (#1..#10) */}
                            <span className="absolute top-2 left-2 z-10 min-w-[24px] h-6 px-1.5 rounded-full bg-[#1B4332]/90 text-[#F5DC8E] border border-[#D4AF37]/80 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 tabular-nums shadow-xs">
                              <span>{idx + 1}</span>
                              {item.kind === 'video' && <Video className="w-3 h-3" />}
                            </span>

                            {/* Active Framing / Text Badges */}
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

                            {/* Per-Item Delete Button */}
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

                          {/* Story-Style Quick Polish Controls for Each Attached Photo/Video */}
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

                    {/* Add More Media Tile (while under 10 items) */}
                    {draftMediaItems.length < MAX_MEDIA_PER_POST && (
                      <button
                        type="button"
                        onClick={() => mediaFileInputRef.current?.click()}
                        className={`${
                          draftMediaItems.length === 1 ? 'min-h-[60px] py-3 flex-row gap-2' : 'aspect-square flex-col gap-1.5'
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

                  {/* Quick Footer Strip: Clear all / Add more */}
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
                /* AI Mode Preview when no local file uploaded yet */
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
                /* Clickable Multi-File Upload Dropzone */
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

            {/* Background Music Attachment Row (Opens Full-Size Story-Style Music Selector Modal) */}
            <div className="space-y-2.5">
              {draftMusicTrack ? (
                <div className="space-y-2">
                  <FeedPostMusicBar
                    postKey="composer-draft-music"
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

              {/* 100% Manual Separated Audio Track Controls for Composer (Video and/or Music) */}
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
              {/* Auto Photo-Beat Motion & Effects Engine (Zero-Friction Smart Slideshow for 1-10 Photos) */}
              {draftMediaItems.length > 0 && !draftMediaItems.some((m) => m.kind === 'video') && (() => {
                const musicDurSec =
                  draftAudioMix.musicDurationMode === 'manual' && draftAudioMix.musicClipDurationSec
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
                <button
                  type="button"
                  onClick={() => {
                    storyAudioEngine.stop();
                    setMusicPickerOpen(false);
                    setMediaEditorState(null);
                    setComposerOpen(false);
                    onNavigateRoute('studio');
                  }}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/60 text-xs font-bold text-[#1B4332] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Clapperboard className="w-4 h-4 text-[#C49B33]" />
                  <span>Pop Studio</span>
                </button>

                <button
                  type="submit"
                  disabled={!canPublishPost}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    publishDraftPost();
                  }}
                  className={`flex-1 sm:flex-none min-h-[42px] px-6 rounded-xl text-sm font-bold shadow-sm transition-colors touch-manipulation ${
                    canPublishPost
                      ? 'bg-[#D4AF37] hover:bg-[#C39B28] text-white cursor-pointer'
                      : 'bg-[#E5D3A1] text-white/80 cursor-not-allowed'
                  }`}
                >
                  {isProcessingMedia ? 'กำลังเตรียมสื่อ...' : 'โพสต์เลย'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* FULL-SIZE STORY-STYLE / FACEBOOK-STANDARD MUSIC SELECTOR MODAL FOR FEED POST COMPOSER */}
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

      {/* STORY-STYLE MEDIA & MUSIC EDITOR MODAL FOR FEED POST COMPOSER */}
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

      {/* MODAL 2: All Live Streamers Directory ("ดูทั้งหมด") */}
      {allLiveOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="กำลังถ่ายทอดสดทั้งหมด"
        >
          <div className="w-full max-w-lg bg-[#FFFDFD] rounded-3xl p-5 border-2 border-[#D4AF37]/65 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#F1DCE1]">
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-[#1B4332]">
                  กำลังถ่ายทอดสดทั้งหมด
                </h3>
                <span className="w-2.5 h-2.5 rounded-full bg-[#E55353]" />
              </div>
              <button
                type="button"
                onClick={() => setAllLiveOpen(false)}
                className="min-w-[38px] min-h-[38px] rounded-full hover:bg-[#FDF2F4] flex items-center justify-center text-[#1B4332] cursor-pointer"
                aria-label="ปิดรายการไลฟ์สด"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-3 space-y-2.5 max-h-[60vh] overflow-y-auto">
              {combinedLiveStreamers.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setAllLiveOpen(false);
                    setActiveLive(s);
                    setLiveHearts(0);
                  }}
                  className="w-full p-3 rounded-2xl bg-[#FDF2F4] hover:bg-[#F9E4E9] border border-[#EED0D6] flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      <div className="p-[2px] rounded-full bg-[#D4AF37]">
                        <FeedPersonAvatar variant={s.avatarVariant} name={s.name} sizeClass="w-12 h-12" />
                      </div>
                      <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 rounded bg-[#E04F54] text-white text-[9px] font-bold">
                        LIVE
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1B4332] truncate">{s.name}</p>
                      <p className="text-xs text-[#3D5B4E] truncate">{s.title}</p>
                      <p className="text-[11px] text-[#8F6E1E] font-semibold mt-0.5 tabular-nums">
                        {s.category} · ผู้ชม {s.viewers} คน
                      </p>
                    </div>
                  </div>
                  <span className="px-3 py-1.5 rounded-xl bg-[#D4AF37] text-white text-xs font-bold shrink-0">
                    รับชม
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Interactive Live Stream Room Viewer (Phase 1 PopLive) */}
      {activeLive && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/80 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={`ถ่ายทอดสดของ ${activeLive.name}`}
          onClick={() => setActiveLive(null)}
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[460px] my-auto">
            <PopLiveArena
              hostName={activeLive.name}
              roomTitle={activeLive.title}
              initialCategory={
                activeLive.category.includes('ดนตรี') || activeLive.category.includes('เพลง')
                  ? 'music'
                  : activeLive.category.includes('บันเทิง') || activeLive.category.includes('ร้อง')
                    ? 'singing'
                    : 'chat'
              }
              initialViewers={activeLive.viewers}
              onClose={() => setActiveLive(null)}
            />
          </div>
        </div>
      )}

      {/* AUTO-BEAUTY PROFILE ENGINE OVERLAY FOR LIVE AUTO-MATCH */}
      {liveBeautyEngineOpen && (
        <div
          className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs overflow-y-auto flex items-start sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="ฟิลเตอร์อัตโนมัติ (Auto-Match)"
          onClick={() => setLiveBeautyEngineOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md mx-auto sm:rounded-3xl overflow-hidden shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setLiveBeautyEngineOpen(false)}
              aria-label="ปิดหน้าต่างฟิลเตอร์อัตโนมัติ"
              className="fixed sm:absolute top-3 right-3 z-30 w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 text-[#f6d87e] border border-[#f6d87e]/50 flex items-center justify-center shadow-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <AutoBeautyProfileEngine />
          </div>
        </div>
      )}

      {/* TIKTOK-STYLE POPLIVE ARENA OVERLAY (SOLO / DUO / MULTI-GUEST / PK / GIFTS / SFX) */}
      {popLiveArenaOpen && (
        <div
          className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-xs overflow-y-auto flex items-start lg:items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="PopLive สด สไตล์ TikTok"
          onClick={() => setPopLiveArenaOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[840px] my-auto"
          >
            <PopLiveArena
              hostName={effectiveUser.displayName}
              hostUserId={
                (getStoredPiSession()?.verified && !getStoredPiSession()?.isFallback
                  ? getStoredPiSession()?.uid
                  : null) ||
                auth.currentUser?.uid ||
                currentUserId
              }
              isSignedIn={Boolean(
                isCloudSynced ||
                  (getStoredPiSession()?.verified && !getStoredPiSession()?.isFallback) ||
                  auth.currentUser?.uid
              )}
              onClose={() => setPopLiveArenaOpen(false)}
            />
          </div>
        </div>
      )}

      {/* POP STUDIO ULTRA ENGINE OVERLAY FOR PRIVATE LIVE PREVIEW & MULTI-MODE STUDIO */}
      {liveUltraStudioOpen && (
        <div
          className="fixed inset-0 z-[125] bg-black/75 backdrop-blur-xs overflow-y-auto flex items-start sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pop Studio Ultra Engine"
          onClick={() => setLiveUltraStudioOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md mx-auto sm:rounded-3xl overflow-hidden shadow-2xl"
          >
            <PopStudioUltraEngine
              initialMode="live"
              onClose={() => setLiveUltraStudioOpen(false)}
            />
          </div>
        </div>
      )}

      {/* MODAL 4: Facebook-Style Full-Screen Video Post Viewer (Continuous Playback & Filmstrip Reel) */}
      {(() => {
        const activeVideoPost = activeVideoViewer
          ? posts.find((p) => p.id === activeVideoViewer.postId) ?? null
          : null;
        if (!activeVideoPost || !activeVideoViewer) return null;
        const viewerIsOwner = isOwnPost(activeVideoPost);
        const viewerAuthorName = viewerIsOwner
          ? effectiveUser.displayName
          : activeVideoPost.authorName;
        const viewerAuthorAvatar = viewerIsOwner
          ? effectiveUser.avatarUrl
          : activeVideoPost.authorAvatarUrl;

        const isVideoPost = (p: FeedPost) =>
          Boolean(p.media?.some((m) => m.kind === 'video') || p.mediaType === 'video');
        const hasViewerVisual = (p: FeedPost) =>
          Boolean((p.media && p.media.length > 0) || p.uploadedMediaUrl || p.mediaScene);
        const videoFirst = posts.filter((p) => isVideoPost(p));
        const otherVisualPosts = posts.filter((p) => !isVideoPost(p) && hasViewerVisual(p));
        const viewerReelPosts = [
          ...videoFirst,
          ...otherVisualPosts,
        ].filter((p, idx, arr) => arr.findIndex((x) => x.id === p.id) === idx);
        if (!viewerReelPosts.some((p) => p.id === activeVideoPost.id)) {
          viewerReelPosts.unshift(activeVideoPost);
        }

        return (
          <FeedVideoViewerModal
            key="feed-video-viewer"
            post={activeVideoPost}
            initialMediaIndex={activeVideoViewer.mediaIndex}
            reelPosts={viewerReelPosts}
            onSelectReelPost={(nextPostId) =>
              setActiveVideoViewer({ postId: nextPostId, mediaIndex: 0 })
            }
            resolveAuthorDisplay={(targetPost) => {
              const own = isOwnPost(targetPost);
              return {
                name: own ? effectiveUser.displayName : targetPost.authorName,
                avatarUrl: own ? effectiveUser.avatarUrl : targetPost.authorAvatarUrl,
              };
            }}
            user={effectiveUser}
            currentUserId={currentUserId}
            isOwner={viewerIsOwner}
            displayAuthorName={viewerAuthorName}
            displayAuthorAvatarUrl={viewerAuthorAvatar}
            nowMs={nowMs}
            isOverlayOpen={Boolean(activeOptionsPost || sharePost)}
            onClose={() => setActiveVideoViewer(null)}
            onToggleLike={handleToggleLike}
            onToggleFollow={handleToggleFollow}
            onToggleSave={handleToggleSavePost}
            onSharePost={(targetPost) => setSharePost(targetPost)}
            onOpenPostOptions={(postId) => setOptionsModalPostId(postId)}
            onAddComment={handleAddComment}
            onReactComment={handleReactComment}
            onPinComment={handlePinComment}
            onDeleteComment={handleDeleteComment}
            onEditComment={handleEditComment}
            onCopyComment={(text) =>
              copyToClipboard(text, 'คัดลอกข้อความความคิดเห็นแล้ว')
            }
          />
        );
      })()}

      {/* MODAL 5: Internal PopSocial Share Sheet (Zero External Social Links!) */}
      {sharePost && (
        <div
          className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="แชร์โพสต์ภายใน PopSocial"
          onClick={() => setSharePost(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#FFFDFD] rounded-3xl p-5 border-2 border-[#D4AF37]/65 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[#F1DCE1]">
              <h3 className="text-base font-bold text-[#1B4332]">แชร์ภายใน PopSocial</h3>
              <button
                type="button"
                onClick={() => setSharePost(null)}
                className="min-w-[36px] min-h-[36px] rounded-full hover:bg-[#FDF2F4] flex items-center justify-center text-[#1B4332] cursor-pointer"
                aria-label="ปิดหน้าต่างแชร์"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#3C5B4E]">
              โพสต์ของ <strong>{sharePost.authorName}</strong>
            </p>

            <div className="space-y-2">
              <button
                type="button"
                onClick={handleSharePostToFeed}
                className="w-full min-h-[46px] px-4 rounded-2xl bg-[#1B4332] hover:bg-[#143527] border border-[#D4AF37]/75 text-left text-sm font-bold text-[#F6DE95] cursor-pointer"
              >
                🔁 แชร์โพสต์/คลิปขึ้นหน้าฟีดของคุณ
              </button>
              <button
                type="button"
                onClick={() => handleConfirmInternalShare('สตอรี่ PopSocial ของคุณ')}
                className="w-full min-h-[46px] px-4 rounded-2xl bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/45 text-left text-sm font-bold text-[#1B4332] cursor-pointer"
              >
                ✨ แชร์ลงสตอรี่ PopSocial
              </button>
              <button
                type="button"
                onClick={handleSendPostToMessenger}
                className="w-full min-h-[46px] px-4 rounded-2xl bg-[#FFE4EC] hover:bg-[#FFD4E2] border border-[#D4AF37]/65 text-left text-sm font-bold text-[#0E4D34] cursor-pointer"
              >
                💬 ส่งใน Messenger
              </button>
              <button
                type="button"
                onClick={() => {
                  const link = buildPostPermalink(sharePost.id);
                  copyToClipboard(link, 'คัดลอกลิงก์โพสต์ถาวรเรียบร้อยแล้ว');
                  setPosts((prev) =>
                    prev.map((post) =>
                      post.id === sharePost.id ? { ...post, sharesCount: post.sharesCount + 1 } : post
                    )
                  );
                  setSharePost(null);
                }}
                className="w-full min-h-[46px] px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#C39B28] text-center text-sm font-bold text-white cursor-pointer"
              >
                คัดลอกลิงก์โพสต์ PopSocial
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: Post Three-Dot Management Menu (Portaled Top Layer above Feed & Video Viewer) */}
      {activeOptionsPost && (
        <PostOptionsModal
          key={`post-options-${activeOptionsPost.id}`}
          post={activeOptionsPost}
          isOwner={isOwnPost(activeOptionsPost)}
          showSavedOnly={showSavedOnly}
          onClose={() => setOptionsModalPostId(null)}
          onTogglePin={handleTogglePinPost}
          onHidePost={handleHidePost}
          onToggleSave={handleToggleSavePost}
          onToggleMuteNotifications={handleToggleMutePostNotifications}
          onArchivePost={handleArchivePost}
          onMoveToTrash={handleMovePostToTrash}
          onSaveEdit={handleSavePostEdit}
          onUpdateProducts={handleUpdatePostProducts}
          onUpdateCommentPermission={handleUpdateCommentPermission}
          onUpdatePrivacy={handleUpdatePostPrivacy}
          onCopyLink={(targetPost) =>
            copyToClipboard(
              buildPostPermalink(targetPost.id),
              'คัดลอกลิงก์โพสต์เรียบร้อยแล้ว'
            )
          }
          onToggleSavedOnlyFilter={(savedOnly) => {
            setShowSavedOnly(savedOnly);
            showNotice(
              savedOnly
                ? 'กำลังแสดงเฉพาะโพสต์ที่บันทึกไว้'
                : 'แสดงโพสต์ทั้งหมดในหน้าฟีดแล้ว'
            );
          }}
        />
      )}
      {/* PopSocial Messenger Overlay & Floating Chat Head */}
      <PopSocialMessenger
        isOpen={messengerOpen}
        isMinimized={messengerMinimized}
        currentUserName={effectiveUser.displayName}
        pendingSharedPost={pendingMessengerShare}
        onOpen={() => {
          setMessengerMinimized(false);
          setMessengerOpen(true);
        }}
        onMinimize={() => {
          setMessengerOpen(false);
          setMessengerMinimized(true);
        }}
        onClose={() => {
          setMessengerOpen(false);
          setMessengerMinimized(false);
          setPendingMessengerShare(null);
        }}
        onClearPendingSharedPost={() => setPendingMessengerShare(null)}
        onUnreadCountChange={setMessengerUnreadCount}
      />
    </div>
  );
};
