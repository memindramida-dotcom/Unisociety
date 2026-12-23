import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  BadgeCheck,
  Ban,
  BookmarkCheck,
  Briefcase,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Film,
  FolderPlus,
  Globe,
  GraduationCap,
  Heart,
  Home,
  Image as ImageIcon,
  ImagePlus,
  Images,
  LayoutGrid,
  List,
  Lock,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Pin,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  AlbumKind,
  CanonicalReactionKind,
  CustomPhotoAlbum,
  FeedAvatarVariant,
  FeedComment,
  FeedPost,
  PostCommentPermission,
  PostPrivacySetting,
  ProfilePhotoItem,
  SystemAlbumEngagement,
} from '../../types/feed';
import type { PopSocialRouteId, UserIdentity } from '../../types/popsocial';
import {
  enqueuePendingSupabasePost,
  isNonRetryableSupabaseError,
} from '../../utils/supabasePostOutbox';
import { FeedPersonAvatar, FeedPostSceneArtwork } from '../feed/FeedArtwork';
import { FeedMediaGallery } from '../feed/FeedMediaGallery';
import { AutoPostLinkPreview } from '../feed/LinkPreviewCard';
import { SectionErrorBoundary } from '../common/SectionErrorBoundary';
import { copyTextWithFallback } from '../../utils/clipboard';
import { ReactionSummaryPill, ReactionTriggerButton } from '../feed/AnimatedReactionBar';
import { PostOptionsModal, type PostEditUpdates } from '../feed/PostOptionsModal';
import { FeedCommentSection, countAllComments } from '../feed/FeedCommentSection';
import { FeedVideoViewerModal } from '../feed/FeedVideoViewerModal';
import {
  MAX_MEDIA_PER_POST,
  isSupportedImageFile,
  prepareMediaFile,
} from '../../utils/feedMediaStorage';
import {
  canViewerSeePrivacy,
  getPrivacyThaiLabel,
  type ProfileViewerRole,
} from '../../utils/profileGalleryStorage';
import { formatThaiRelativeTime } from '../../utils/relativeTime';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAccountSync } from '../../context/AccountSyncContext';
import { ImageCropModal, type CropTargetMode } from './ImageCropModal';
import {
  COMMUNITY_PROFILE_DIRECTORY,
  findCommunityProfileByName,
  loadFriendStatuses,
  loadOwnerProfileIntro,
  saveFriendStatuses,
  saveOwnerProfileIntro,
  type FriendRelationStatus,
  type ProfileIntroDetails,
  type ProfileTargetDescriptor,
} from './profileExtrasStorage';
import { ProfileEditModal } from './ProfileEditModal';
import { ProfileComposerCard } from './ProfileComposerCard';
import { ProfileAboutTab } from './ProfileAboutTab';
import { ProfileFriendsTab } from './ProfileFriendsTab';
import AutoBeautyProfileEngine from '../AutoBeautyProfileEngine';
import {
  getStoredPiSession,
  initPiSDK,
  isAuthenticatedPiSession,
  isServerVerifiedPiSession,
  loginWithPi,
  subscribePiSession,
  type PiUserSession,
} from '../../utils/piIntegration';
import { useAiFeaturesEnabled } from '../../utils/aiPreferenceStore';
import { openLoginModal } from '../EntryChoiceModal';
import { auth } from '../../firebase';
import {
  createSupabasePost,
  fetchSupabaseFriendAndOwnPosts,
  fetchSupabaseFriendships,
  fetchSupabaseProfilesByIds,
  fetchSupabasePublicDiscoveryPosts,
  formatSupabaseError,
  getAcceptedFriendIdsFromRows,
  getBlockedUserIdsFromRows,
  isRealAccountUid,
  isSupabaseConfigured,
  loadBlockedUserIds,
  requestSupabaseFriendship,
  sanitizeMediaUrls,
  saveBlockedUserIds,
  searchSupabaseProfiles,
  updateSupabaseFriendshipStatus,
  upsertSupabaseProfile,
  type SupabaseFriendshipRecord,
  type SupabaseProfileRecord,
} from '../../lib/supabaseClient';
import { savePermanentVerifiedAccount } from '../../utils/mobileVerifyClient';

interface PopSocialProfilePageProps {
  user: UserIdentity;
  onNavigateRoute: (route: PopSocialRouteId) => void;
  onBackToHub: () => void;
  onBackToHome: () => void;
  profileTarget?: ProfileTargetDescriptor | null;
  onSelectProfileTarget?: (target: ProfileTargetDescriptor | null) => void;
  onOpenLegal?: () => void;
}

type ProfileTab = 'posts' | 'about' | 'friends' | 'photos' | 'videos' | 'archive';
type PostFilterMode = 'all' | 'pinned' | 'photos' | 'videos';
type PostViewMode = 'list' | 'grid';

interface ResolvedAlbum {
  id: string;
  kind: AlbumKind;
  title: string;
  description: string;
  privacy: PostPrivacySetting;
  createdAt: number;
  photos: ProfilePhotoItem[];
  engagement: SystemAlbumEngagement;
}

const renderPrivacyBadgeIcon = (privacy: PostPrivacySetting | undefined, className = 'w-3 h-3') => {
  switch (privacy ?? 'public') {
    case 'only-me':
      return <Lock className={className} />;
    case 'followers':
      return <Users className={className} />;
    default:
      return <Globe className={className} />;
  }
};

export const PopSocialProfilePage: React.FC<PopSocialProfilePageProps> = ({
  user,
  onNavigateRoute,
  onBackToHub,
  onBackToHome: _onBackToHome,
  profileTarget = null,
  onSelectProfileTarget,
  onOpenLegal,
}) => {
  const { announce } = useAccessibility();
  const {
    currentUserId,
    effectiveUser,
    verifiedAccount,
    isOwnPost,
    isCloudSynced,
    posts,
    archivedPosts,
    galleryStore,
    coverPhotoUrl: syncedCoverPhotoUrl,
    upsertPost,
    setPostsSynced: setPosts,
    updateGalleryStore: setGalleryStore,
    togglePinPost,
    hidePost,
    archivePost,
    trashPost,
    restoreArchivedPost,
    deleteArchivedPostPermanently,
    deleteSyncedProfilePhoto,
    updateUserProfileIdentity,
  } = useAccountSync();

  // Determine whether we are viewing our own profile or another creator's profile (clicked from Feed / Friends)
  const isViewingOwnProfile =
    !profileTarget ||
    profileTarget.isOwner ||
    (Boolean(profileTarget.authorId) && profileTarget.authorId === currentUserId) ||
    profileTarget.authorName === effectiveUser.displayName;

  const viewedCommunityPerson = useMemo(
    () =>
      isViewingOwnProfile
        ? null
        : findCommunityProfileByName(profileTarget!.authorName, profileTarget!.authorAvatar),
    [isViewingOwnProfile, profileTarget]
  );

  // 100% user-controlled persistent AI features toggle (Zero-PII localStorage)
  const [aiEnabled, setAiEnabled] = useAiFeaturesEnabled();

  // Default to Facebook's iconic 'posts' timeline tab
  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
  const [viewerRole, setViewerRole] = useState<ProfileViewerRole>('owner');
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [albumCommentsOpen, setAlbumCommentsOpen] = useState(false);

  // Facebook Timeline filters & List/Grid view mode
  const [postFilter, setPostFilter] = useState<PostFilterMode>('all');
  const [postViewMode, setPostViewMode] = useState<PostViewMode>('list');

  // Owner Intro / Bio & Friend status persistence
  const [ownerIntro, setOwnerIntro] = useState<ProfileIntroDetails>(() =>
    loadOwnerProfileIntro(currentUserId)
  );
  const [friendStatuses, setFriendStatuses] = useState<Record<string, FriendRelationStatus>>(() =>
    loadFriendStatuses(currentUserId)
  );
  const [followedCreators, setFollowedCreators] = useState<Record<string, boolean>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem(`unisociety_followed_creators_v1:${currentUserId}`);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [beautyIdModalOpen, setBeautyIdModalOpen] = useState(false);
  const [inlineBioEditing, setInlineBioEditing] = useState(false);
  const [inlineBioDraft, setInlineBioDraft] = useState('');

  // Live relative clock (30s + visibility/focus sync)
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Post interactive states inside Profile
  const [openCommentsMap, setOpenCommentsMap] = useState<Record<string, boolean>>({});
  const [optionsModalPostId, setOptionsModalPostId] = useState<string | null>(null);
  const [activeVideoViewer, setActiveVideoViewer] = useState<{
    postId: string;
    mediaIndex: number;
  } | null>(null);

  // Create Custom Album Modal state
  const [createAlbumOpen, setCreateAlbumOpen] = useState(false);
  const [newAlbumTitle, setNewAlbumTitle] = useState('');
  const [newAlbumDesc, setNewAlbumDesc] = useState('');
  const [newAlbumPrivacy, setNewAlbumPrivacy] = useState<PostPrivacySetting>('public');
  const [newAlbumDraftPhotos, setNewAlbumDraftPhotos] = useState<ProfilePhotoItem[]>([]);
  const [isUploadingPhotos, setIsUploadingPhotos] = useState(false);

  // Lightbox for browsing photos
  const [lightboxState, setLightboxState] = useState<{
    photos: ProfilePhotoItem[];
    index: number;
    albumTitle: string;
  } | null>(null);

  // Profile Header Search (magnifying glass toggle)
  const [profileSearchOpen, setProfileSearchOpen] = useState(false);
  const [profileSearchQuery, setProfileSearchQuery] = useState('');

  // Share Album / Photo / Post modal + toast
  const [shareLabel, setShareLabel] = useState<{
    title: string;
    isProfileOnlyPost?: boolean;
    onShareToMainFeed?: () => void;
    onConfirm: (dest: string) => void;
  } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Interactive Profile / Cover Crop & Reposition draft
  const [cropDraft, setCropDraft] = useState<{
    target: CropTargetMode;
    objectUrl: string;
    fileName: string;
  } | null>(null);
  const cropDraftUrlRef = useRef<string | null>(null);

  // Hidden file inputs
  const profileAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const albumAddPhotosInputRef = useRef<HTMLInputElement | null>(null);
  const newAlbumPhotosInputRef = useRef<HTMLInputElement | null>(null);

  // Effective edit permission: only own profile when viewing as 'owner'
  const canEditOwnerProfile = isViewingOwnProfile && viewerRole === 'owner';

  // Pi Network SDK identity state (@username & verified status)
  const [piSession, setPiSession] = useState<PiUserSession | null>(() => getStoredPiSession());
  const [piLoggingIn, setPiLoggingIn] = useState(false);

  const isPiAuthed = isAuthenticatedPiSession(piSession);
  const isPiServerVerified = isServerVerifiedPiSession(piSession);

  const isSignedInAccount = Boolean(
    isCloudSynced || isPiAuthed || auth.currentUser?.uid
  );

  const resolvedAccountUid = useMemo(() => {
    if (isPiAuthed && isRealAccountUid(piSession.uid)) {
      return piSession.uid;
    }
    if (auth.currentUser?.uid && isRealAccountUid(auth.currentUser.uid)) {
      return auth.currentUser.uid;
    }
    return currentUserId;
  }, [isPiAuthed, piSession, currentUserId, isCloudSynced]);

  // Supabase Cross-Device Friends Search & Requests (strictly skipped for Guest users)
  const [sbSearchQuery, setSbSearchQuery] = useState('');
  const [sbSearchResults, setSbSearchResults] = useState<SupabaseProfileRecord[]>([]);
  const [sbSearchLoading, setSbSearchLoading] = useState(false);
  const [sbSearchDone, setSbSearchDone] = useState(false);
  const [sbFriendships, setSbFriendships] = useState<SupabaseFriendshipRecord[]>([]);
  const [sbProfilesById, setSbProfilesById] = useState<Record<string, SupabaseProfileRecord>>({});
  const [sbFriendBusyId, setSbFriendBusyId] = useState<string | null>(null);
  const [sbFriendsLoading, setSbFriendsLoading] = useState(false);
  const [sbFriendsError, setSbFriendsError] = useState<string | null>(null);
  const [sbPostsSyncing, setSbPostsSyncing] = useState(false);
  const [sbPostsErrorBanner, setSbPostsErrorBanner] = useState<string | null>(null);
  const [localBlockedIds, setLocalBlockedIds] = useState<string[]>(() => loadBlockedUserIds());
  const [profileHeaderMenuOpen, setProfileHeaderMenuOpen] = useState(false);
  const [cloudFriendMenuId, setCloudFriendMenuId] = useState<string | null>(null);
  const [friendActionSubmitting, setFriendActionSubmitting] = useState(false);
  const [friendActionConfirm, setFriendActionConfirm] = useState<{
    kind: 'unfriend' | 'block';
    displayName: string;
    targetUid?: string;
    existingRow?: SupabaseFriendshipRecord;
  } | null>(null);

  useEffect(() => {
    initPiSDK();
    const unsubscribe = subscribePiSession((nextSession) => {
      setPiSession(nextSession);
    });
    return unsubscribe;
  }, []);

  const loadCloudFriendships = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!isSignedInAccount || !isSupabaseConfigured()) return;
      if (!isRealAccountUid(resolvedAccountUid)) return;
      setSbFriendsLoading(true);
      setSbFriendsError(null);
      try {
        const res = await fetchSupabaseFriendships(resolvedAccountUid, { allowNetwork: true });
        if (!res.ok && res.error) {
          const msg = `ไม่สามารถโหลดรายชื่อเพื่อนได้ (${res.error.code}: ${res.error.message})`;
          setSbFriendsError(msg);
          if (!options?.silent) showNotice(msg, 4200);
          return;
        }
        const rows = res.data;
        setSbFriendships(rows);
        const cloudBlocked = getBlockedUserIdsFromRows(rows, resolvedAccountUid);
        if (cloudBlocked.length > 0) {
          const merged = Array.from(new Set([...loadBlockedUserIds(), ...cloudBlocked]));
          saveBlockedUserIds(merged);
          setLocalBlockedIds(merged);
        }
        const otherIds = rows
          .map((r) => (r.requester_id === resolvedAccountUid ? r.addressee_id : r.requester_id))
          .filter((id) => isRealAccountUid(id));
        if (otherIds.length > 0) {
          const profRes = await fetchSupabaseProfilesByIds(otherIds);
          if (profRes.ok) {
            setSbProfilesById((prev) => {
              const next = { ...prev };
              for (const p of profRes.data) next[p.id] = p;
              return next;
            });
          }
        }
      } finally {
        setSbFriendsLoading(false);
      }
    },
    [isSignedInAccount, resolvedAccountUid]
  );

  useEffect(() => {
    if (!isSignedInAccount || !isSupabaseConfigured()) return;
    if (!isRealAccountUid(resolvedAccountUid)) return;
    void loadCloudFriendships({ silent: activeTab !== 'friends' });
  }, [activeTab, isSignedInAccount, resolvedAccountUid, loadCloudFriendships]);

  const handleConnectPiLogin = async () => {
    if (piLoggingIn) return;
    setPiLoggingIn(true);
    try {
      const result = await loginWithPi();
      if (!result.ok || !result.user || result.user.isFallback) {
        showNotice(
          result.errorMessage ||
            'ไม่สามารถเชื่อมต่อบัญชี Pi Network ได้ กรุณาเปิดผ่านแอป Pi Browser ค่ะ',
          4800
        );
        return;
      }
      setPiSession(result.user);
      if (isServerVerifiedPiSession(result.user)) {
        savePermanentVerifiedAccount({
          accountId: result.user.uid,
          displayName: effectiveUser.displayName || `@${result.user.username}`,
          roleTitle: effectiveUser.roleTitle || 'Pioneer สมาชิก UniSociety (Pi KYC Verified)',
          followerSummary: effectiveUser.followerSummary,
          avatarUrl: effectiveUser.avatarUrl,
          verified: true,
          verifiedMethod: 'pi_network',
          kycBadge: 'verify',
          piUsername: result.user.username,
          verifiedAt: Date.now(),
          verificationToken: `pi_verified_${result.user.uid}`,
        });
        showNotice(`ยืนยันตัวตนผ่าน Pi แล้ว (@${result.user.username})`);
      } else {
        showNotice(
          `เชื่อมต่อบัญชี Pi จริงแล้ว (@${result.user.username}) — สถานะรอตรวจสอบเซิร์ฟเวอร์`
        );
      }
    } finally {
      setPiLoggingIn(false);
    }
  };

  useEffect(() => {
    setOwnerIntro(loadOwnerProfileIntro(currentUserId));
    setFriendStatuses(loadFriendStatuses(currentUserId));
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(`unisociety_followed_creators_v1:${currentUserId}`);
        const parsed = raw ? (JSON.parse(raw) as unknown) : null;
        setFollowedCreators(
          parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {}
        );
      } catch {
        setFollowedCreators({});
      }
    }
  }, [currentUserId]);

  // Reset tab cleanly when switching between profiles
  useEffect(() => {
    setActiveTab('posts');
    setSelectedAlbumId(null);
    setPostFilter('all');
    setInlineBioEditing(false);
    setProfileSearchOpen(false);
    setProfileSearchQuery('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [profileTarget?.authorName, profileTarget?.isOwner]);

  useEffect(() => {
    const refreshNow = () => setNowMs(Date.now());
    const intervalId = window.setInterval(refreshNow, 30_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshNow();
    };
    window.addEventListener('focus', refreshNow);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshNow);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    cropDraftUrlRef.current = cropDraft?.objectUrl ?? null;
  }, [cropDraft]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (cropDraftUrlRef.current) {
        URL.revokeObjectURL(cropDraftUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (optionsModalPostId || editProfileOpen) return;
        if (shareLabel) {
          setShareLabel(null);
          return;
        }
        if (activeVideoViewer) return;
        setLightboxState(null);
        setCreateAlbumOpen(false);
        setOptionsModalPostId(null);
        setShareLabel(null);
      } else if (lightboxState && e.key === 'ArrowRight') {
        setLightboxState((prev) =>
          prev ? { ...prev, index: (prev.index + 1) % prev.photos.length } : null
        );
      } else if (lightboxState && e.key === 'ArrowLeft') {
        setLightboxState((prev) =>
          prev
            ? { ...prev, index: (prev.index - 1 + prev.photos.length) % prev.photos.length }
            : null
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeVideoViewer, editProfileOpen, lightboxState, optionsModalPostId, shareLabel]);

  // If viewer switches away from Owner while viewing Archive tab, switch to Posts
  useEffect(() => {
    if (!canEditOwnerProfile && activeTab === 'archive') {
      setActiveTab('posts');
    }
  }, [canEditOwnerProfile, activeTab]);

  const showNotice = (msg: string, durationMs = 2800) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMsg(msg);
    announce(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, durationMs);
  };

  // Current profile identity (either Owner or viewed creator from Feed)
  const latestProfilePhotoUrl = galleryStore.profilePhotos[0]?.url || effectiveUser.avatarUrl;
  const latestCoverPhotoUrl = galleryStore.coverPhotos[0]?.url || syncedCoverPhotoUrl;
  const syncedCommentUser: UserIdentity = {
    ...effectiveUser,
    avatarUrl: latestProfilePhotoUrl,
  };

  const activeProfileName = isViewingOwnProfile
    ? effectiveUser.displayName
    : viewedCommunityPerson?.name ?? profileTarget?.authorName ?? effectiveUser.displayName;
  const activeProfileRole = isViewingOwnProfile
    ? effectiveUser.roleTitle
    : viewedCommunityPerson?.roleTitle ?? 'PopSocial Creator';
  // Honest follower label: never display hardcoded mock counts (keep UserIdentity.followerSummary type intact)
  const activeProfileFollowersLabel = 'ผู้ติดตาม 0 คน';
  const viewedTargetUid = useMemo(() => {
    if (isViewingOwnProfile) return null;
    return profileTarget?.authorId && isRealAccountUid(profileTarget.authorId)
      ? profileTarget.authorId
      : null;
  }, [isViewingOwnProfile, profileTarget?.authorId]);

  const viewedCloudFriendship = useMemo(() => {
    if (isViewingOwnProfile || !viewedTargetUid || !isRealAccountUid(resolvedAccountUid)) {
      return undefined;
    }
    return sbFriendships.find(
      (r) =>
        (r.requester_id === resolvedAccountUid && r.addressee_id === viewedTargetUid) ||
        (r.requester_id === viewedTargetUid && r.addressee_id === resolvedAccountUid)
    );
  }, [isViewingOwnProfile, viewedTargetUid, resolvedAccountUid, sbFriendships]);

  const isBlockedWithViewed = Boolean(
    !isViewingOwnProfile &&
      (viewedCloudFriendship?.status === 'blocked' ||
        (viewedTargetUid && localBlockedIds.includes(viewedTargetUid)))
  );

  const effectiveViewerRole: ProfileViewerRole = useMemo(() => {
    if (isViewingOwnProfile) return viewerRole;
    if (viewedCloudFriendship?.status === 'accepted') return 'friend';
    return 'public';
  }, [isViewingOwnProfile, viewerRole, viewedCloudFriendship?.status]);

  const activeProfileAvatarVariant: FeedAvatarVariant = isViewingOwnProfile
    ? 'ramida'
    : viewedCommunityPerson?.avatarVariant ?? profileTarget?.authorAvatar ?? 'nene';
  const activeProfileAvatarUrl = isViewingOwnProfile
    ? latestProfilePhotoUrl
    : profileTarget?.authorAvatarUrl;
  const activeProfileCoverUrl = isViewingOwnProfile ? latestCoverPhotoUrl : undefined;
  const activeProfileCoverScene = isViewingOwnProfile
    ? ('thai-ai-pavilion' as const)
    : viewedCommunityPerson?.coverScene ?? ('community-sunset' as const);
  const activeIntro: ProfileIntroDetails = isViewingOwnProfile
    ? ownerIntro
    : viewedCommunityPerson?.intro ?? ownerIntro;

  // Profile timeline posts (authorId-first matching + strict privacy enforcement from real friendship state)
  const profilePosts = useMemo(() => {
    if (!isViewingOwnProfile && isBlockedWithViewed) return [];
    return posts
      .filter((p) => {
        if (isViewingOwnProfile) {
          return isOwnPost(p) && canViewerSeePrivacy(p.privacy ?? 'public', effectiveViewerRole);
        }
        const matchesAuthor = viewedTargetUid
          ? Boolean(p.authorId) && p.authorId === viewedTargetUid
          : !isOwnPost(p) && p.authorName === activeProfileName;
        if (!matchesAuthor) return false;
        return canViewerSeePrivacy(p.privacy ?? 'public', effectiveViewerRole);
      })
      .sort((a, b) => {
        const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
        if (pinDiff !== 0) return pinDiff;
        return (b.createdAt ?? 0) - (a.createdAt ?? 0);
      });
  }, [
    posts,
    isViewingOwnProfile,
    isBlockedWithViewed,
    isOwnPost,
    effectiveViewerRole,
    viewedTargetUid,
    activeProfileName,
  ]);

  // Filtered posts according to Facebook Timeline filter chips & Profile Header Search
  const filteredTimelinePosts = useMemo(() => {
    const q = profileSearchQuery.trim().toLowerCase();
    return profilePosts.filter((post) => {
      if (q) {
        const matchesQuery =
          post.content.toLowerCase().includes(q) ||
          post.location.toLowerCase().includes(q) ||
          post.hashtags.some((h) => h.toLowerCase().includes(q));
        if (!matchesQuery) return false;
      }
      if (postFilter === 'pinned') return Boolean(post.isPinned);
      if (postFilter === 'photos') {
        return Boolean(
          post.media?.some((m) => m.kind === 'image') ||
            (post.uploadedMediaUrl && post.mediaType !== 'video') ||
            (post.mediaScene && post.mediaType !== 'video')
        );
      }
      if (postFilter === 'videos') {
        return Boolean(post.media?.some((m) => m.kind === 'video') || post.mediaType === 'video');
      }
      return true;
    });
  }, [profilePosts, postFilter, profileSearchQuery]);

  // Videos belonging to this profile (for the Videos tab)
  const profileVideoPosts = useMemo(
    () =>
      profilePosts.filter(
        (p) => Boolean(p.media?.some((m) => m.kind === 'video') || p.mediaType === 'video')
      ),
    [profilePosts]
  );

  // Follow state synced directly with Feed posts & persisted per user (never snaps back on empty feed/refresh)
  const isFollowingViewedCreator = useMemo(() => {
    if (isViewingOwnProfile) return false;
    if (Object.prototype.hasOwnProperty.call(followedCreators, activeProfileName)) {
      return Boolean(followedCreators[activeProfileName]);
    }
    const creatorPost = posts.find((p) => !isOwnPost(p) && p.authorName === activeProfileName);
    return Boolean(creatorPost?.isFollowing);
  }, [isViewingOwnProfile, followedCreators, posts, isOwnPost, activeProfileName]);

  const viewedFriendStatus: FriendRelationStatus = useMemo(() => {
    if (isViewingOwnProfile) return 'friend';
    if (viewedCloudFriendship) {
      if (viewedCloudFriendship.status === 'accepted') return 'friend';
      if (viewedCloudFriendship.status === 'pending') return 'requested';
      return 'none';
    }
    return friendStatuses[activeProfileName] ?? 'none';
  }, [isViewingOwnProfile, viewedCloudFriendship, friendStatuses, activeProfileName]);

  const handleToggleFollowViewedCreator = () => {
    if (isViewingOwnProfile) return;
    const nextFollow = !isFollowingViewedCreator;
    setFollowedCreators((prev) => {
      const next = { ...prev, [activeProfileName]: nextFollow };
      try {
        window.localStorage.setItem(
          `unisociety_followed_creators_v1:${currentUserId}`,
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage quota restrictions safely
      }
      return next;
    });
    const hasCreatorPosts = posts.some((p) => !isOwnPost(p) && p.authorName === activeProfileName);
    if (hasCreatorPosts) {
      setPosts((prev) =>
        prev.map((p) =>
          !isOwnPost(p) && p.authorName === activeProfileName
            ? { ...p, isFollowing: nextFollow }
            : p
        )
      );
    }
    showNotice(
      nextFollow ? `เริ่มติดตาม ${activeProfileName} แล้ว` : `เลิกติดตาม ${activeProfileName} แล้ว`
    );
  };

  const handleToggleFriendStatus = (personName: string, targetUid?: string) => {
    if (!isSignedInAccount) {
      openLoginModal(`กรุณาเข้าสู่ระบบด้วย Pi Network หรือบัญชี Google เพื่อเพิ่มเพื่อนกับ ${personName}`);
      return;
    }
    const current = friendStatuses[personName] ?? 'none';
    const next: FriendRelationStatus =
      current === 'friend' ? 'none' : current === 'requested' ? 'friend' : 'requested';
    const effectiveTargetUid = targetUid && isRealAccountUid(targetUid) ? targetUid : null;
    const canSyncCloud = Boolean(
      effectiveTargetUid && isRealAccountUid(resolvedAccountUid) && isSupabaseConfigured()
    );

    const prevMap = friendStatuses;
    const updated = { ...prevMap, [personName]: next };
    setFriendStatuses(updated);

    if (!canSyncCloud || !effectiveTargetUid) {
      saveFriendStatuses(currentUserId, updated);
      showNotice(
        next === 'requested'
          ? `ส่งคำขอเป็นเพื่อนถึง ${personName} แล้ว`
          : next === 'friend'
            ? `เป็นเพื่อนกับ ${personName} เรียบร้อยแล้ว`
            : `ยกเลิกการเป็นเพื่อนกับ ${personName} แล้ว`
      );
      return;
    }

    if (next === 'requested') {
      void requestSupabaseFriendship(resolvedAccountUid, effectiveTargetUid).then((res) => {
        if (!res.ok || !res.data) {
          setFriendStatuses(prevMap);
          saveFriendStatuses(currentUserId, prevMap);
          showNotice(
            res.error
              ? `ส่งคำขอไม่สำเร็จ (${res.error.code}: ${res.error.message})`
              : 'ไม่สามารถส่งคำขอเป็นเพื่อนได้ชั่วคราว',
            4200
          );
          return;
        }
        const saved = res.data;
        saveFriendStatuses(currentUserId, updated);
        setSbFriendships((rows) => [
          saved,
          ...rows.filter(
            (r) =>
              !(
                r.requester_id === saved.requester_id &&
                r.addressee_id === saved.addressee_id
              )
          ),
        ]);
        showNotice(`ส่งคำขอเป็นเพื่อนถึง ${personName} แล้ว`);
      });
    } else if (next === 'friend') {
      void updateSupabaseFriendshipStatus(effectiveTargetUid, resolvedAccountUid, 'accepted').then(
        (res) => {
          if (!res.ok) {
            setFriendStatuses(prevMap);
            saveFriendStatuses(currentUserId, prevMap);
            showNotice(
              res.error
                ? `ตอบรับเพื่อนไม่สำเร็จ (${res.error.code}: ${res.error.message})`
                : 'ไม่สามารถตอบรับคำขอเป็นเพื่อนได้ชั่วคราว',
              4200
            );
            return;
          }
          saveFriendStatuses(currentUserId, updated);
          setSbFriendships((rows) =>
            rows.map((r) =>
              r.requester_id === effectiveTargetUid && r.addressee_id === resolvedAccountUid
                ? { ...r, status: 'accepted', updated_at: new Date().toISOString() }
                : r
            )
          );
          showNotice(`เป็นเพื่อนกับ ${personName} เรียบร้อยแล้ว`);
        }
      );
    } else {
      const existingRow = sbFriendships.find(
        (r) =>
          (r.requester_id === resolvedAccountUid && r.addressee_id === effectiveTargetUid) ||
          (r.requester_id === effectiveTargetUid && r.addressee_id === resolvedAccountUid)
      );
      if (existingRow) {
        void updateSupabaseFriendshipStatus(
          existingRow.requester_id,
          existingRow.addressee_id,
          'declined'
        ).then((res) => {
          if (!res.ok) {
            setFriendStatuses(prevMap);
            saveFriendStatuses(currentUserId, prevMap);
            showNotice(
              res.error
                ? `ยกเลิกการเป็นเพื่อนไม่สำเร็จ (${res.error.code}: ${res.error.message})`
                : 'ไม่สามารถอัปเดตสถานะเพื่อนได้ชั่วคราว',
              4200
            );
            return;
          }
          saveFriendStatuses(currentUserId, updated);
          setSbFriendships((rows) =>
            rows.map((r) =>
              r.requester_id === existingRow.requester_id &&
              r.addressee_id === existingRow.addressee_id
                ? { ...r, status: 'declined', updated_at: new Date().toISOString() }
                : r
            )
          );
          showNotice(`ยกเลิกการเป็นเพื่อนกับ ${personName} แล้ว`);
        });
      } else {
        saveFriendStatuses(currentUserId, updated);
        showNotice(`ยกเลิกการเป็นเพื่อนกับ ${personName} แล้ว`);
      }
    }
  };

  const handleSearchSupabaseFriends = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedInAccount) {
      openLoginModal('กรุณาเข้าสู่ระบบเพื่อค้นหาเพื่อนจากระบบ UniSociety');
      return;
    }
    const q = sbSearchQuery.trim();
    if (!q || !isSupabaseConfigured()) return;
    setSbSearchLoading(true);
    setSbSearchDone(false);
    try {
      const res = await searchSupabaseProfiles(q, 12);
      if (!res.ok && res.error) {
        showNotice(`ค้นหาเพื่อนไม่สำเร็จ (${res.error.code}: ${res.error.message})`, 4200);
        return;
      }
      const filtered = res.data.filter((p) => p.id !== resolvedAccountUid);
      setSbSearchResults(filtered);
      if (filtered.length > 0) {
        setSbProfilesById((prev) => {
          const next = { ...prev };
          for (const p of filtered) next[p.id] = p;
          return next;
        });
      }
      setSbSearchDone(true);
    } finally {
      setSbSearchLoading(false);
    }
  };

  const handleSendSupabaseFriendRequest = async (target: SupabaseProfileRecord) => {
    if (!isSignedInAccount || !isRealAccountUid(resolvedAccountUid)) {
      openLoginModal('กรุณาเข้าสู่ระบบก่อนส่งคำขอเป็นเพื่อนค่ะ');
      return;
    }
    setSbFriendBusyId(target.id);
    try {
      const res = await requestSupabaseFriendship(resolvedAccountUid, target.id);
      if (!res.ok || !res.data) {
        showNotice(
          res.error
            ? `ส่งคำขอไม่สำเร็จ (${res.error.code}: ${res.error.message})`
            : 'ไม่สามารถส่งคำขอเป็นเพื่อนได้ชั่วคราว กรุณาลองใหม่ค่ะ',
          4200
        );
        return;
      }
      const saved = res.data;
      setSbProfilesById((prev) => ({ ...prev, [target.id]: target }));
      setSbFriendships((prev) => [
        saved,
        ...prev.filter(
          (r) => !(r.requester_id === saved.requester_id && r.addressee_id === saved.addressee_id)
        ),
      ]);
      showNotice(`ส่งคำขอเป็นเพื่อนถึง ${target.display_name || (target.username ? `@${target.username}` : 'สมาชิก UniSociety')} แล้ว ✨`);
    } finally {
      setSbFriendBusyId(null);
    }
  };

  const handleRespondSupabaseFriendRequest = async (
    req: SupabaseFriendshipRecord,
    nextStatus: 'accepted' | 'declined'
  ) => {
    setSbFriendBusyId(req.requester_id);
    try {
      const res = await updateSupabaseFriendshipStatus(
        req.requester_id,
        req.addressee_id,
        nextStatus
      );
      if (!res.ok) {
        showNotice(
          res.error
            ? `อัปเดตสถานะเพื่อนไม่สำเร็จ (${res.error.code}: ${res.error.message})`
            : 'ไม่สามารถอัปเดตคำขอเป็นเพื่อนได้ชั่วคราว',
          4200
        );
        return;
      }
      setSbFriendships((prev) =>
        prev.map((row) =>
          row.requester_id === req.requester_id && row.addressee_id === req.addressee_id
            ? { ...row, status: nextStatus, updated_at: new Date().toISOString() }
            : row
        )
      );
      showNotice(
        nextStatus === 'accepted'
          ? 'ตอบรับคำขอเป็นเพื่อนเรียบร้อยแล้ว 🎉'
          : 'ปฏิเสธคำขอเป็นเพื่อนแล้ว'
      );
    } finally {
      setSbFriendBusyId(null);
    }
  };

  const handleRequestFriendAction = (
    kind: 'unfriend' | 'block',
    displayName: string,
    targetUid?: string,
    explicitRow?: SupabaseFriendshipRecord
  ) => {
    if (!isSignedInAccount) {
      openLoginModal(
        kind === 'block'
          ? `กรุณาเข้าสู่ระบบเพื่อจัดการการบล็อก ${displayName}`
          : `กรุณาเข้าสู่ระบบเพื่อจัดการรายชื่อเพื่อน`
      );
      return;
    }
    const cleanUid = targetUid && isRealAccountUid(targetUid) ? targetUid : undefined;
    const existingRow =
      explicitRow ??
      (cleanUid
        ? sbFriendships.find(
            (r) =>
              (r.requester_id === resolvedAccountUid && r.addressee_id === cleanUid) ||
              (r.requester_id === cleanUid && r.addressee_id === resolvedAccountUid)
          )
        : undefined);
    setFriendActionConfirm({ kind, displayName, targetUid: cleanUid, existingRow });
  };

  const handleConfirmFriendAction = async () => {
    if (!friendActionConfirm || friendActionSubmitting) return;
    const { kind, displayName, targetUid, existingRow } = friendActionConfirm;
    const nextStatus = kind === 'unfriend' ? 'declined' : 'blocked';
    const prevFriendships = sbFriendships;
    const prevStatuses = friendStatuses;
    setFriendActionSubmitting(true);
    try {
      if (existingRow && isRealAccountUid(resolvedAccountUid) && isSupabaseConfigured()) {
        const res = await updateSupabaseFriendshipStatus(
          existingRow.requester_id,
          existingRow.addressee_id,
          nextStatus
        );
        if (!res.ok) {
          setSbFriendships(prevFriendships);
          setFriendStatuses(prevStatuses);
          showNotice(
            res.error
              ? `${kind === 'block' ? 'บล็อก' : 'เลิกเป็นเพื่อน'}ไม่สำเร็จ (${res.error.code}: ${res.error.message})`
              : `ไม่สามารถ${kind === 'block' ? 'บล็อก' : 'เลิกเป็นเพื่อน'}ได้ชั่วคราว กรุณาลองใหม่ค่ะ`,
            4200
          );
          return;
        }
        setSbFriendships((rows) =>
          rows.map((r) =>
            r.requester_id === existingRow.requester_id &&
            r.addressee_id === existingRow.addressee_id
              ? { ...r, status: nextStatus, updated_at: new Date().toISOString() }
              : r
          )
        );
      }

      if (kind === 'block' && targetUid) {
        const merged = Array.from(new Set([...loadBlockedUserIds(), targetUid]));
        saveBlockedUserIds(merged);
        setLocalBlockedIds(merged);
      }

      const updatedLocal: Record<string, FriendRelationStatus> = {
        ...prevStatuses,
        [displayName]: 'none',
      };
      setFriendStatuses(updatedLocal);
      saveFriendStatuses(currentUserId, updatedLocal);

      setFriendActionConfirm(null);
      if (kind === 'block') {
        showNotice(
          existingRow
            ? `บล็อก ${displayName} แล้ว และซ่อนโพสต์ของผู้ใช้นี้ออกจากฟีดเรียบร้อย`
            : `ซ่อน ${displayName} บนอุปกรณ์นี้แล้ว (ยังไม่พบความสัมพันธ์ในระบบคลาวด์)`,
          3600
        );
      } else {
        showNotice(`เลิกเป็นเพื่อนกับ ${displayName} แล้ว`);
      }
    } finally {
      setFriendActionSubmitting(false);
    }
  };

  const handleSyncProfilePostsFromSupabase = async (options?: {
    silent?: boolean;
    forceRefresh?: boolean;
    bypassRateLimit?: boolean;
  }) => {
    if (sbPostsSyncing) return;
    const isSilent = Boolean(options?.silent);
    if (!isSupabaseConfigured()) {
      const msg = 'ยังไม่ได้ตั้งค่าตัวแปรเชื่อมต่อ Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)';
      setSbPostsErrorBanner(msg);
      if (!isSilent) showNotice(msg, 4500);
      return;
    }
    setSbPostsSyncing(true);
    setSbPostsErrorBanner(null);
    try {
      const viewerUid =
        isSignedInAccount && isRealAccountUid(resolvedAccountUid) ? resolvedAccountUid : null;
      const friendIds = getAcceptedFriendIdsFromRows(sbFriendships, viewerUid);
      const shouldForce = options?.forceRefresh ?? !isSilent;

      // Stage 1: Fetch public posts first (Cache-First for Guests, fresh when signed in or manual refresh)
      const publicRes = await fetchSupabasePublicDiscoveryPosts(25, {
        forceRefresh: shouldForce,
        bypassRateLimit: options?.bypassRateLimit ?? !isSilent,
        blockedIds: localBlockedIds,
      });
      // Stage 2: Fetch own/confirmed-friends posts separately (signed-in only)
      const scopedRes = viewerUid
        ? await fetchSupabaseFriendAndOwnPosts(25, {
            allowNetwork: true,
            forceRefresh: shouldForce,
            bypassRateLimit: options?.bypassRateLimit ?? !isSilent,
            viewerUserId: viewerUid,
            friendIds,
            blockedIds: localBlockedIds,
          })
        : { ok: true, data: [], error: null };

      if (!publicRes.ok && publicRes.error && !scopedRes.data.length) {
        const detail = formatSupabaseError(publicRes.error);
        setSbPostsErrorBanner(`ซิงก์โพสต์ไม่สำเร็จ (${detail})`);
        if (!isSilent) showNotice(`ซิงก์โพสต์ไม่สำเร็จ (${detail})`, 5200);
        return;
      }
      if (!scopedRes.ok && scopedRes.error) {
        const detail = formatSupabaseError(scopedRes.error);
        setSbPostsErrorBanner(`ซิงก์โพสต์เพื่อน/ส่วนตัวบางส่วนไม่สำเร็จ (${detail})`);
      } else {
        setSbPostsErrorBanner(null);
      }

      const combinedRows = [...publicRes.data, ...scopedRes.data];
      if (combinedRows.length === 0) {
        if (!isSilent) showNotice('ยังไม่มีโพสต์เพิ่มเติมบนคลาวด์ค่ะ');
        return;
      }
      let added = 0;
      setPosts((prev) => {
        const ids = new Set(prev.map((p) => p.id));
        const incoming: FeedPost[] = [];
        for (const row of combinedRows) {
          const id = row.id || `sb-post-${row.created_at || Date.now()}`;
          if (ids.has(id)) continue;
          const rawPrivacy = (row.privacy ?? 'public').trim().toLowerCase();
          // Defense-in-depth: never import another user's private/only-me/draft posts
          if (
            (rawPrivacy === 'only-me' || rawPrivacy === 'private' || rawPrivacy === 'draft') &&
            (!viewerUid || row.author_id !== viewerUid)
          ) {
            continue;
          }
          ids.add(id);
          const createdAt = row.created_at ? Date.parse(row.created_at) : Date.now();
          const safeTime = Number.isFinite(createdAt) ? createdAt : Date.now();
          const safeMediaUrls = sanitizeMediaUrls(row.media_urls);
          const mediaItems = safeMediaUrls.map((url, idx) => {
            const isVideo = /\.(?:mp4|webm|mov|m4v)(?:[?#]|$)/i.test(url);
            return {
              id: `sb-m-${id}-${idx}`,
              kind: isVideo ? ('video' as const) : ('image' as const),
              url,
              fileName: isVideo ? `video-${idx + 1}.mp4` : `image-${idx + 1}.jpg`,
            };
          });
          const hasVideo = mediaItems.some((m) => m.kind === 'video');
          const privacyVal = (rawPrivacy || 'public') as PostPrivacySetting;
          const cachedProfileName = sbProfilesById[row.author_id]?.display_name?.trim() || '';
          const cleanName =
            typeof row.author_name === 'string' && row.author_name.trim() && row.author_name.trim() !== row.author_id
              ? row.author_name.trim()
              : cachedProfileName && cachedProfileName !== row.author_id
                ? cachedProfileName
                : 'สมาชิก UniSociety';
          incoming.push({
            id,
            authorId: row.author_id,
            authorName: cleanName,
            authorAvatar: 'ramida',
            authorAvatarUrl:
              typeof row.author_avatar_url === 'string' && /^https?:\/\//i.test(row.author_avatar_url)
                ? row.author_avatar_url
                : undefined,
            timeAgo: formatThaiRelativeTime(safeTime, Date.now()),
            createdAt: safeTime,
            location: '',
            isFollowing: false,
            content: row.content || '',
            hashtags: row.content?.match(/#[\u0E00-\u0E7Fa-zA-Z0-9_]+/g) ?? ['#PopSocial'],
            media: mediaItems.length > 0 ? mediaItems : undefined,
            mediaType: mediaItems.length > 0 ? (hasVideo ? 'video' : 'image') : undefined,
            privacy: privacyVal,
            likesCount: 0,
            likedByMe: false,
            sharesCount: 0,
            comments: [],
            origin: 'feed',
            publishedToFeed:
              rawPrivacy !== 'only-me' && rawPrivacy !== 'private' && rawPrivacy !== 'draft',
          });
        }
        added = incoming.length;
        if (!incoming.length) return prev;
        return [...incoming, ...prev].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
      });
      const authorIds = Array.from(new Set(combinedRows.map((r) => r.author_id).filter((id) => isRealAccountUid(id))));
      if (authorIds.length > 0) {
        void fetchSupabaseProfilesByIds(authorIds).then((profRes) => {
          if (!profRes.ok || profRes.data.length === 0) return;
          const byId = new Map(profRes.data.map((p) => [p.id, p]));
          setSbProfilesById((prev) => {
            const next = { ...prev };
            for (const p of profRes.data) next[p.id] = p;
            return next;
          });
          setPosts((prev) =>
            prev.map((post) => {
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
              return nextName === post.authorName && nextAvatar === post.authorAvatarUrl
                ? post
                : { ...post, authorName: nextName, authorAvatarUrl: nextAvatar };
            })
          );
        });
      }
      if (!isSilent) {
        showNotice(added > 0 ? `ซิงก์โพสต์ข้ามเครื่องแล้ว ${added} รายการ ✨` : 'โพสต์เป็นข้อมูลล่าสุดแล้วค่ะ');
      }
    } finally {
      setSbPostsSyncing(false);
    }
  };

  // Auto-sync cross-device posts when opening or switching profile (or after Pi/account sign-in)
  const lastProfileAutoSyncSigRef = useRef<string>('');
  useEffect(() => {
    const sig = `${isSignedInAccount ? '1' : '0'}:${resolvedAccountUid || 'guest'}:${isViewingOwnProfile ? 'own' : activeProfileName}`;
    if (lastProfileAutoSyncSigRef.current === sig) return;
    lastProfileAutoSyncSigRef.current = sig;
    void handleSyncProfilePostsFromSupabase({
      silent: true,
      forceRefresh: isSignedInAccount,
      bypassRateLimit: isSignedInAccount,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedInAccount, resolvedAccountUid, isViewingOwnProfile, activeProfileName]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void handleSyncProfilePostsFromSupabase({
          silent: true,
          forceRefresh: false,
          bypassRateLimit: false,
        });
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedInAccount, resolvedAccountUid]);

  // Friends list (excludes self if viewing another creator)
  const visibleFriendsList = useMemo(
    () =>
      COMMUNITY_PROFILE_DIRECTORY.filter(
        (p) => isViewingOwnProfile || p.name !== activeProfileName
      ),
    [isViewingOwnProfile, activeProfileName]
  );

  // Real accepted cloud friends hydrated with fetched Supabase profile records
  const acceptedCloudFriends = useMemo(() => {
    if (!isSignedInAccount || !isRealAccountUid(resolvedAccountUid)) return [];
    const seen = new Set<string>();
    const list: Array<{
      peerId: string;
      row: SupabaseFriendshipRecord;
      profile?: SupabaseProfileRecord;
      displayName: string;
      username?: string | null;
      avatarUrl?: string | null;
    }> = [];
    for (const row of sbFriendships) {
      if (row.status !== 'accepted') continue;
      const peerId = row.requester_id === resolvedAccountUid ? row.addressee_id : row.requester_id;
      if (!peerId || peerId === resolvedAccountUid || seen.has(peerId)) continue;
      seen.add(peerId);
      const profile = sbProfilesById[peerId];
      list.push({
        peerId,
        row,
        profile,
        displayName:
          profile?.display_name ||
          (profile?.username ? `@${profile.username}` : `สมาชิก ${peerId.slice(0, 6)}`),
        username: profile?.username ?? null,
        avatarUrl: profile?.avatar_url ?? null,
      });
    }
    return list;
  }, [isSignedInAccount, resolvedAccountUid, sbFriendships, sbProfilesById]);

  // Honest real friends count: strictly accepted Supabase friendships (never add mock directoryCount)
  const friendsCount = isSignedInAccount ? acceptedCloudFriends.length : 0;

  // Auto-collected photos from ALL active posts of this profile
  const uploadedPostPhotos = useMemo<ProfilePhotoItem[]>(() => {
    const collected: ProfilePhotoItem[] = [];
    const effectiveViewer: ProfileViewerRole = effectiveViewerRole;

    for (const post of profilePosts) {
      const postPrivacy: PostPrivacySetting = post.privacy ?? 'public';
      if (!canViewerSeePrivacy(postPrivacy, effectiveViewer)) continue;
      const postTimestamp = post.createdAt ?? Date.now();

      if (post.media && post.media.length > 0) {
        post.media.forEach((m, idx) => {
          if (m.kind === 'image') {
            collected.push({
              id: `postphoto-${post.id}-${m.id}`,
              url: m.url,
              caption: post.content,
              fileName: m.fileName,
              createdAt: postTimestamp - idx,
              privacy: postPrivacy,
              sourcePostId: post.id,
              sourceMediaId: m.id,
              albumId: 'album-uploads',
            });
          }
        });
      } else if (post.uploadedMediaUrl && post.mediaType !== 'video') {
        collected.push({
          id: `postphoto-${post.id}-single`,
          url: post.uploadedMediaUrl,
          caption: post.content,
          fileName: post.uploadedMediaFileName,
          createdAt: postTimestamp,
          privacy: postPrivacy,
          sourcePostId: post.id,
          albumId: 'album-uploads',
        });
      }
    }

    return collected.sort((a, b) => b.createdAt - a.createdAt);
  }, [profilePosts, isViewingOwnProfile, viewerRole]);

  // Resolved Auto-Albums + Custom Albums (for Owner; Creator shows uploaded post photos)
  const visibleAlbums = useMemo<ResolvedAlbum[]>(() => {
    if (!isViewingOwnProfile) {
      return [
        {
          id: 'album-uploads',
          kind: 'uploads',
          title: `รูปภาพจากโพสต์ของ ${activeProfileName}`,
          description: 'รวมรูปภาพสาธารณะที่แชร์บนหน้าฟีด PopSocial',
          privacy: 'public',
          createdAt: uploadedPostPhotos[0]?.createdAt ?? nowMs,
          photos: uploadedPostPhotos,
          engagement: {
            likesCount: 0,
            likedByMe: false,
            sharesCount: 0,
            comments: [],
          },
        },
      ];
    }

    const visibleProfilePhotos = galleryStore.profilePhotos
      .filter((p) => canViewerSeePrivacy(p.privacy, viewerRole))
      .sort((a, b) => b.createdAt - a.createdAt);

    const visibleCoverPhotos = galleryStore.coverPhotos
      .filter((p) => canViewerSeePrivacy(p.privacy, viewerRole))
      .sort((a, b) => b.createdAt - a.createdAt);

    const systemAlbums: ResolvedAlbum[] = [
      {
        id: 'album-uploads',
        kind: 'uploads',
        title: 'รูปภาพที่อัปโหลด/โพสต์ทั้งหมด',
        description:
          'รวบรวมรูปภาพจากทุกโพสต์ของคุณโดยอัตโนมัติ (อ้างอิงสิทธิ์ความเป็นส่วนตัวตามโพสต์ต้นทาง)',
        privacy: 'public',
        createdAt: uploadedPostPhotos[0]?.createdAt ?? nowMs,
        photos: uploadedPostPhotos,
        engagement: galleryStore.systemEngagement.uploads,
      },
      {
        id: 'album-profile',
        kind: 'profile',
        title: 'รูปภาพโปรไฟล์',
        description: 'รวมรูปภาพโปรไฟล์ทั้งหมดของคุณบน PopSocial',
        privacy: 'public',
        createdAt: visibleProfilePhotos[0]?.createdAt ?? nowMs,
        photos: visibleProfilePhotos,
        engagement: galleryStore.systemEngagement.profile,
      },
      {
        id: 'album-cover',
        kind: 'cover',
        title: 'รูปภาพหน้าปก',
        description: 'รวมรูปภาพหน้าปกโปรไฟล์ทั้งหมดของคุณ',
        privacy: 'public',
        createdAt: visibleCoverPhotos[0]?.createdAt ?? nowMs,
        photos: visibleCoverPhotos,
        engagement: galleryStore.systemEngagement.cover,
      },
    ];

    const customAlbums: ResolvedAlbum[] = galleryStore.customAlbums
      .filter((album) => canViewerSeePrivacy(album.privacy, viewerRole))
      .map((album) => ({
        id: album.id,
        kind: 'custom' as const,
        title: album.title,
        description: album.description || 'อัลบั้มที่กำหนดเอง',
        privacy: album.privacy,
        createdAt: album.createdAt,
        photos: album.photos
          .filter((p) => canViewerSeePrivacy(p.privacy ?? album.privacy, viewerRole))
          .sort((a, b) => b.createdAt - a.createdAt),
        engagement: {
          likesCount: album.likesCount,
          likedByMe: album.likedByMe,
          myReaction: album.myReaction,
          sharesCount: album.sharesCount,
          comments: album.comments,
        },
      }))
      .sort((a, b) => b.createdAt - a.createdAt);

    return [...systemAlbums, ...customAlbums];
  }, [isViewingOwnProfile, activeProfileName, galleryStore, uploadedPostPhotos, viewerRole, nowMs]);

  const allVisiblePhotos = useMemo<ProfilePhotoItem[]>(() => {
    const map = new Map<string, ProfilePhotoItem>();
    for (const album of visibleAlbums) {
      for (const photo of album.photos) {
        if (!map.has(photo.id)) {
          map.set(photo.id, photo);
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
  }, [visibleAlbums]);

  const activeAlbum = useMemo(
    () => (selectedAlbumId ? visibleAlbums.find((a) => a.id === selectedAlbumId) ?? null : null),
    [selectedAlbumId, visibleAlbums]
  );

  // --- Save Owner Profile Identity (displayName) + Intro / Inline Bio to localStorage & Firestore ---
  const handleSaveOwnerIntro = (nextIntro: ProfileIntroDetails, nextDisplayName?: string) => {
    setOwnerIntro(nextIntro);
    saveOwnerProfileIntro(currentUserId, nextIntro);
    void updateUserProfileIdentity({
      displayName: nextDisplayName,
      bio: nextIntro.bio,
      intro: nextIntro,
    });
    showNotice('บันทึกข้อมูลโปรไฟล์ลงเครื่องและคลาวด์เรียบร้อยแล้ว');
  };

  const handleSaveInlineBio = () => {
    const nextIntro = { ...ownerIntro, bio: inlineBioDraft.trim() };
    setOwnerIntro(nextIntro);
    saveOwnerProfileIntro(currentUserId, nextIntro);
    void updateUserProfileIdentity({
      bio: nextIntro.bio,
      intro: nextIntro,
    });
    setInlineBioEditing(false);
    showNotice('อัปเดตคำอธิบายตัวเองแล้ว');
  };

  // --- Publish New Post directly on Profile (Separate Profile Data Routing — stays on Profile until explicitly shared to Main Feed) ---
  const handlePublishFromProfile = (newPost: FeedPost) => {
    if (!isSignedInAccount) {
      openLoginModal('กรุณาเข้าสู่ระบบด้วย Pi Network หรือบัญชี Google ก่อนโพสต์ข้อความนะคะ');
      return;
    }
    const profileScopedPost: FeedPost = {
      ...newPost,
      origin: 'profile',
      publishedToFeed: false,
    };
    setNowMs(profileScopedPost.createdAt ?? Date.now());
    const syncPromise = upsertPost(profileScopedPost, true);
    if (!isSupabaseConfigured()) {
      const msg = 'บันทึกโพสต์บนเครื่องแล้ว แต่ยังไม่ได้ตั้งค่า Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)';
      setSbPostsErrorBanner(msg);
      showNotice(msg, 4800);
    } else if (!isRealAccountUid(resolvedAccountUid)) {
      const msg = `บันทึกโพสต์บนเครื่องแล้ว แต่ข้ามการส่งขึ้น Supabase เนื่องจากไม่พบรหัสบัญชีจริง (author_id="${resolvedAccountUid}")`;
      setSbPostsErrorBanner(msg);
      showNotice(msg, 4800);
    } else {
      const rawMediaUrls = (profileScopedPost.media ?? []).map((m) => m.url);
      const safeMediaUrls = sanitizeMediaUrls(rawMediaUrls);
      const hadLocalOnlyMedia = rawMediaUrls.length > 0 && safeMediaUrls.length < rawMediaUrls.length;
      setSbPostsErrorBanner(null);
      void (async () => {
        const profileHint = {
          username: isPiAuthed ? piSession.username : undefined,
          display_name: effectiveUser.displayName,
          role_title: effectiveUser.roleTitle,
          avatar_url: effectiveUser.avatarUrl,
          auth_provider: isPiAuthed ? 'pi_network' : 'google',
        };
        const profRes = await upsertSupabaseProfile({
          id: resolvedAccountUid,
          ...profileHint,
        });
        if (!profRes.ok && profRes.error) {
          console.warn('[SupabaseProfile] upsert error:', profRes.error);
        }
        const postPayload = {
          id: profileScopedPost.id,
          author_id: resolvedAccountUid,
          author_name: effectiveUser.displayName,
          author_avatar_url: effectiveUser.avatarUrl,
          content: profileScopedPost.content || '',
          media_urls: safeMediaUrls.length > 0 ? safeMediaUrls : null,
          privacy: profileScopedPost.privacy || 'public',
        };
        const postRes = await createSupabasePost(postPayload);
        if (!postRes.ok && postRes.error) {
          const profSuffix =
            !profRes.ok && profRes.error ? ` | profile: ${formatSupabaseError(profRes.error)}` : '';
          const detail = `${formatSupabaseError(postRes.error)}${profSuffix}`;
          if (!isNonRetryableSupabaseError(postRes.error)) {
            enqueuePendingSupabasePost(postPayload, profileHint, postRes.error);
            setSbPostsErrorBanner(
              `บันทึกบนเครื่องแล้ว และเข้าคิวรอซิงก์ Supabase อัตโนมัติ (${detail})`
            );
            showNotice(`เข้าคิวรอส่งโพสต์ขึ้น Supabase อัตโนมัติ (${detail})`, 5500);
          } else {
            setSbPostsErrorBanner(`บันทึกบนเครื่องแล้ว แต่ส่งขึ้น Supabase ไม่สำเร็จ (${detail})`);
            showNotice(`ส่งโพสต์ขึ้น Supabase ไม่สำเร็จ (${detail})`, 5500);
          }
          return;
        }
        setSbPostsErrorBanner(null);
        if (hadLocalOnlyMedia) {
          showNotice(
            'ส่งข้อความโพสต์ขึ้น Supabase แล้ว (สื่อในเครื่อง blob/data จะยังแสดงเฉพาะบนอุปกรณ์นี้)',
            4500
          );
        }
      })();
    }
    const baseMsg = 'เผยแพร่โพสต์บนหน้าโปรไฟล์ของคุณแล้ว (กดปุ่ม “แชร์” หากต้องการส่งขึ้นหน้าฟีดหลัก)';
    if (isCloudSynced) {
      showNotice(`${baseMsg}`);
      void syncPromise;
    } else {
      showNotice(baseMsg);
    }
  };

  // --- Explicitly Share / Publish a Profile Post to Main Feed ---
  const handleSharePostToMainFeed = (post: FeedPost) => {
    const now = Date.now();
    if (post.publishedToFeed === false) {
      const promotedPost: FeedPost = {
        ...post,
        publishedToFeed: true,
        sharesCount: post.sharesCount + 1,
      };
      setNowMs(now);
      void upsertPost(promotedPost, true);
      showNotice('แชร์โพสต์นี้ไปยังหน้าฟีดหลัก (Main Feed) เรียบร้อยแล้ว');
      return;
    }

    // Already published to feed: create a clean shared post on Main Feed & bump share count
    const sharedCopy: FeedPost = {
      ...post,
      id: `post-shared-${now}-${Math.random().toString(36).slice(2, 6)}`,
      authorId: currentUserId,
      authorName: effectiveUser.displayName,
      authorAvatar: 'ramida',
      authorAvatarUrl: latestProfilePhotoUrl ?? effectiveUser.avatarUrl,
      timeAgo: formatThaiRelativeTime(now, now),
      createdAt: now,
      origin: 'feed',
      publishedToFeed: true,
      likesCount: 0,
      likedByMe: false,
      myReaction: undefined,
      sharesCount: 0,
      comments: [],
    };
    setNowMs(now);
    setPosts((prev) => [
      sharedCopy,
      ...prev.map((p) => (p.id === post.id ? { ...p, sharesCount: p.sharesCount + 1 } : p)),
    ]);
    showNotice('แชร์โพสต์ไปยังหน้าฟีดหลัก (Main Feed) เรียบร้อยแล้ว');
  };

  // --- Profile & Cover Photo Upload (opens Crop & Reposition modal before saving) ---
  const openImageCropper = (file: File, target: CropTargetMode) => {
    if (cropDraft?.objectUrl) {
      URL.revokeObjectURL(cropDraft.objectUrl);
    }
    const objectUrl = URL.createObjectURL(file);
    setCropDraft({
      target,
      objectUrl,
      fileName: file.name,
    });
  };

  const handleUploadProfileOrCover = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: CropTargetMode
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isSupportedImageFile(file)) return;
    openImageCropper(file, target);
  };

  const handleCancelCrop = () => {
    if (cropDraft?.objectUrl) {
      URL.revokeObjectURL(cropDraft.objectUrl);
    }
    setCropDraft(null);
  };

  const handleConfirmCrop = (croppedDataUrl: string) => {
    if (!cropDraft) return;
    const { target, fileName, objectUrl } = cropDraft;
    const now = Date.now();
    const newItem: ProfilePhotoItem = {
      id: `${target}-photo-${now}`,
      url: croppedDataUrl,
      fileName,
      caption: target === 'profile' ? 'อัปเดตรูปภาพโปรไฟล์ใหม่' : 'อัปเดตรูปภาพหน้าปกใหม่',
      createdAt: now,
      privacy: 'public',
      albumId: target === 'profile' ? 'album-profile' : 'album-cover',
    };
    setNowMs(now);
    setGalleryStore((prev) => ({
      ...prev,
      profilePhotos:
        target === 'profile' ? [newItem, ...prev.profilePhotos] : prev.profilePhotos,
      coverPhotos: target === 'cover' ? [newItem, ...prev.coverPhotos] : prev.coverPhotos,
    }));
    URL.revokeObjectURL(objectUrl);
    setCropDraft(null);
    showNotice(
      target === 'profile'
        ? 'บันทึกรูปโปรไฟล์ใหม่และจัดเก็บลงอัลบั้ม “รูปภาพโปรไฟล์” แล้ว'
        : 'บันทึกภาพหน้าปกใหม่และจัดเก็บลงอัลบั้ม “รูปภาพหน้าปก” แล้ว'
    );
  };

  // --- Create Custom Album ---
  const handlePickNewAlbumPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter(isSupportedImageFile);
    e.target.value = '';
    if (files.length === 0) return;

    setIsUploadingPhotos(true);
    try {
      const now = Date.now();
      const prepared = await Promise.all(
        files.slice(0, MAX_MEDIA_PER_POST).map((f, idx) => prepareMediaFile(f, idx))
      );
      const mapped: ProfilePhotoItem[] = prepared.map((res, idx) => ({
        id: `draft-album-photo-${now}-${idx}`,
        url: res.item.url,
        fileName: res.item.fileName,
        createdAt: now - idx,
        privacy: newAlbumPrivacy,
        albumId: 'pending',
      }));
      setNewAlbumDraftPhotos((prev) => [...prev, ...mapped]);
    } finally {
      setIsUploadingPhotos(false);
    }
  };

  const handleCreateCustomAlbum = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newAlbumTitle.trim();
    if (!title) return;

    const now = Date.now();
    const albumId = `album-custom-${now}`;
    const finalizedPhotos = newAlbumDraftPhotos.map((p) => ({
      ...p,
      privacy: newAlbumPrivacy,
      albumId,
    }));

    const newAlbum: CustomPhotoAlbum = {
      id: albumId,
      title,
      description: newAlbumDesc.trim() || undefined,
      privacy: newAlbumPrivacy,
      createdAt: now,
      photos: finalizedPhotos,
      likesCount: 0,
      likedByMe: false,
      sharesCount: 0,
      comments: [],
    };

    setNowMs(now);
    setGalleryStore((prev) => ({
      ...prev,
      customAlbums: [newAlbum, ...prev.customAlbums],
    }));

    setNewAlbumTitle('');
    setNewAlbumDesc('');
    setNewAlbumPrivacy('public');
    setNewAlbumDraftPhotos([]);
    setCreateAlbumOpen(false);
    setSelectedAlbumId(albumId);
    showNotice(`สร้างอัลบั้ม “${title}” เรียบร้อยแล้ว`);
  };

  // --- Add Photos Inside Any Album ---
  const handleAddPhotosToActiveAlbum = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!activeAlbum) return;
    const files = Array.from(e.target.files ?? []).filter(isSupportedImageFile);
    e.target.value = '';
    if (files.length === 0) return;

    if (files.length === 1 && (activeAlbum.kind === 'profile' || activeAlbum.kind === 'cover')) {
      openImageCropper(files[0], activeAlbum.kind);
      return;
    }

    setIsUploadingPhotos(true);
    try {
      const now = Date.now();
      const prepared = await Promise.all(
        files.slice(0, MAX_MEDIA_PER_POST).map((f, idx) => prepareMediaFile(f, idx))
      );

      if (activeAlbum.kind === 'uploads') {
        const mediaItems = prepared.map((r) => r.item);
        const newPost: FeedPost = {
          id: `post-${now}-${Math.random().toString(36).slice(2, 7)}`,
          authorId: currentUserId,
          authorName: effectiveUser.displayName,
          authorAvatar: 'ramida',
          authorAvatarUrl: latestProfilePhotoUrl,
          timeAgo: formatThaiRelativeTime(now, now),
          createdAt: now,
          location: '',
          isFollowing: false,
          content: '',
          hashtags: ['#PopSocial'],
          media: mediaItems,
          mediaType: 'image',
          isAiGenerated: false,
          likesCount: 1,
          likedByMe: true,
          myReaction: 'like',
          sharesCount: 0,
          comments: [],
          privacy: 'public',
        };
        setNowMs(now);
        setPosts((prev) => [newPost, ...prev.filter((p) => p.id !== newPost.id)]);
        showNotice(`เพิ่มรูปภาพ ${mediaItems.length} รูปลงอัลบั้มและโพสต์แล้ว`);
        return;
      }

      const newItems: ProfilePhotoItem[] = prepared.map((res, idx) => ({
        id: `albumphoto-${now}-${idx}`,
        url: res.item.url,
        fileName: res.item.fileName,
        createdAt: now - idx,
        privacy: activeAlbum.privacy,
        albumId: activeAlbum.id,
      }));

      setNowMs(now);
      setGalleryStore((prev) => {
        if (activeAlbum.kind === 'profile') {
          return { ...prev, profilePhotos: [...newItems, ...prev.profilePhotos] };
        }
        if (activeAlbum.kind === 'cover') {
          return { ...prev, coverPhotos: [...newItems, ...prev.coverPhotos] };
        }
        return {
          ...prev,
          customAlbums: prev.customAlbums.map((a) =>
            a.id === activeAlbum.id ? { ...a, photos: [...newItems, ...a.photos] } : a
          ),
        };
      });
      showNotice(`เพิ่มรูปภาพ ${newItems.length} รูปเข้าอัลบั้ม “${activeAlbum.title}” แล้ว`);
    } finally {
      setIsUploadingPhotos(false);
    }
  };

  // --- Remove Photo from Album ---
  const handleDeletePhotoFromAlbum = (photo: ProfilePhotoItem) => {
    if (photo.sourcePostId) {
      setPosts((prev) =>
        prev.map((post) => {
          if (post.id !== photo.sourcePostId) return post;
          if (post.media && photo.sourceMediaId) {
            const nextMedia = post.media.filter((m) => m.id !== photo.sourceMediaId);
            return {
              ...post,
              media: nextMedia.length > 0 ? nextMedia : undefined,
              mediaType:
                nextMedia.length > 0
                  ? nextMedia[0].kind === 'video'
                    ? 'video'
                    : 'image'
                  : undefined,
            };
          }
          return {
            ...post,
            uploadedMediaUrl: undefined,
            uploadedMediaFileName: undefined,
          };
        })
      );
      showNotice('ลบรูปภาพออกจากอัลบั้มเรียบร้อยแล้ว');
      return;
    }

    if (galleryStore.profilePhotos.some((p) => p.id === photo.id)) {
      deleteSyncedProfilePhoto('profile', photo.id);
    } else if (galleryStore.coverPhotos.some((p) => p.id === photo.id)) {
      deleteSyncedProfilePhoto('cover', photo.id);
    } else {
      deleteSyncedProfilePhoto('album', photo.id, photo.albumId);
    }
    showNotice('ลบรูปภาพออกจากอัลบั้มแล้ว');
  };

  // --- Album-level Engagement ---
  const updateAlbumEngagement = (
    album: ResolvedAlbum,
    updater: (eng: SystemAlbumEngagement) => SystemAlbumEngagement
  ) => {
    setGalleryStore((prev) => {
      if (album.kind === 'custom') {
        return {
          ...prev,
          customAlbums: prev.customAlbums.map((a) => {
            if (a.id !== album.id) return a;
            const nextEng = updater({
              likesCount: a.likesCount,
              likedByMe: a.likedByMe,
              myReaction: a.myReaction,
              sharesCount: a.sharesCount,
              comments: a.comments,
            });
            return { ...a, ...nextEng };
          }),
        };
      }
      return {
        ...prev,
        systemEngagement: {
          ...prev.systemEngagement,
          [album.kind]: updater(prev.systemEngagement[album.kind]),
        },
      };
    });
  };

  const handleToggleAlbumReaction = (
    album: ResolvedAlbum,
    chosenReaction?: CanonicalReactionKind
  ) => {
    updateAlbumEngagement(album, (eng) => {
      if (chosenReaction) {
        return {
          ...eng,
          likedByMe: true,
          myReaction: chosenReaction,
          likesCount: eng.likedByMe ? eng.likesCount : eng.likesCount + 1,
        };
      }
      const nextLiked = !eng.likedByMe;
      return {
        ...eng,
        likedByMe: nextLiked,
        myReaction: nextLiked ? 'like' : undefined,
        likesCount: nextLiked ? eng.likesCount + 1 : Math.max(0, eng.likesCount - 1),
      };
    });
  };

  const handleAddAlbumComment = (
    album: ResolvedAlbum,
    payload: { text: string; imageUrl?: string; parentCommentId?: string }
  ) => {
    const now = Date.now();
    const newComment: FeedComment = {
      id: `c-${now}-${Math.random().toString(36).slice(2, 6)}`,
      authorId: currentUserId,
      author: syncedCommentUser.displayName,
      authorAvatar: 'ramida',
      authorAvatarUrl: syncedCommentUser.avatarUrl,
      text: payload.text,
      imageUrl: payload.imageUrl,
      timeAgo: formatThaiRelativeTime(now, now),
      createdAt: now,
      likesCount: 0,
      likedByMe: false,
      replies: [],
    };
    setNowMs(now);
    updateAlbumEngagement(album, (eng) => {
      if (payload.parentCommentId) {
        return {
          ...eng,
          comments: eng.comments.map((c) =>
            c.id === payload.parentCommentId
              ? { ...c, replies: [...(c.replies ?? []), newComment] }
              : c
          ),
        };
      }
      return { ...eng, comments: [...eng.comments, newComment] };
    });
  };

  const applyCommentReactionUpdate = (
    comment: FeedComment,
    chosenReaction?: CanonicalReactionKind
  ): FeedComment => {
    const currentLikes = comment.likesCount ?? 0;
    if (chosenReaction) {
      return {
        ...comment,
        likedByMe: true,
        myReaction: chosenReaction,
        likesCount: comment.likedByMe ? currentLikes : currentLikes + 1,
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

  const handleReactAlbumComment = (
    album: ResolvedAlbum,
    commentId: string,
    parentCommentId: string | undefined,
    chosenReaction?: CanonicalReactionKind
  ) => {
    updateAlbumEngagement(album, (eng) => ({
      ...eng,
      comments: eng.comments.map((c) => {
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
    }));
  };

  const handlePinAlbumComment = (
    album: ResolvedAlbum,
    commentId: string,
    parentCommentId?: string
  ) => {
    updateAlbumEngagement(album, (eng) => ({
      ...eng,
      comments: eng.comments.map((c) => {
        if (parentCommentId && c.id === parentCommentId) {
          return {
            ...c,
            replies: (c.replies ?? []).map((r) =>
              r.id === commentId ? { ...r, isPinned: !r.isPinned } : r
            ),
          };
        }
        if (!parentCommentId && c.id === commentId) {
          return { ...c, isPinned: !c.isPinned };
        }
        return c;
      }),
    }));
  };

  const handleDeleteAlbumComment = (
    album: ResolvedAlbum,
    commentId: string,
    parentCommentId?: string
  ) => {
    updateAlbumEngagement(album, (eng) => ({
      ...eng,
      comments: parentCommentId
        ? eng.comments.map((c) =>
            c.id === parentCommentId
              ? { ...c, replies: (c.replies ?? []).filter((r) => r.id !== commentId) }
              : c
          )
        : eng.comments.filter((c) => c.id !== commentId),
    }));
    showNotice('ลบความคิดเห็นแล้ว');
  };

  const handleEditAlbumComment = (
    album: ResolvedAlbum,
    commentId: string,
    parentCommentId: string | undefined,
    nextText: string
  ) => {
    updateAlbumEngagement(album, (eng) => ({
      ...eng,
      comments: eng.comments.map((c) => {
        if (parentCommentId && c.id === parentCommentId) {
          return {
            ...c,
            replies: (c.replies ?? []).map((r) =>
              r.id === commentId ? { ...r, text: nextText, isEdited: true } : r
            ),
          };
        }
        if (!parentCommentId && c.id === commentId) {
          return { ...c, text: nextText, isEdited: true };
        }
        return c;
      }),
    }));
    showNotice('แก้ไขความคิดเห็นแล้ว');
  };

  // --- Archive Restore & Trash Handlers ---
  const handleRestoreArchivedPost = (postId: string) => {
    const entry = archivedPosts.find((item) => item.post.id === postId);
    if (!entry) return;
    restoreArchivedPost(postId);
    showNotice('กู้คืนโพสต์กลับสู่โปรไฟล์และหน้าฟีดหลักเรียบร้อยแล้ว');
  };

  const handleTrashArchivedPost = (postId: string) => {
    const entry = archivedPosts.find((item) => item.post.id === postId);
    if (!entry) return;
    deleteArchivedPostPermanently(postId);
    showNotice('ย้ายโพสต์จากคลังไปที่ถังขยะแล้ว');
  };

  // --- Profile Post Management Handlers ---
  const handleArchiveProfilePost = (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    if (!target) return;
    archivePost(target);
    setOptionsModalPostId(null);
    if (activeVideoViewer?.postId === postId) {
      setActiveVideoViewer(null);
    }
    showNotice('ย้ายโพสต์ไปที่คลัง (Archive) แล้ว');
  };

  const handleTrashProfilePost = (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    if (!target) return;
    trashPost(target);
    setOptionsModalPostId(null);
    if (activeVideoViewer?.postId === postId) {
      setActiveVideoViewer(null);
    }
    showNotice('ย้ายโพสต์ไปที่ถังขยะแล้ว');
  };

  const handleSaveProfilePostEdit = (postId: string, updates: PostEditUpdates) => {
    const extractedTags = updates.content
      ? updates.content.match(/#[\u0E00-\u0E7Fa-zA-Z0-9_]+/g) ?? ['#PopSocial']
      : ['#PopSocial'];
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
              isEdited: true,
            }
          : post
      )
    );
    showNotice('บันทึกการแก้ไขโพสต์เรียบร้อยแล้ว');
  };

  const handleTogglePostLike = (postId: string, chosenReaction?: CanonicalReactionKind) => {
    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        if (chosenReaction) {
          return {
            ...post,
            likedByMe: true,
            myReaction: chosenReaction,
            likesCount: post.likedByMe ? post.likesCount : post.likesCount + 1,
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

  const handleAddPostComment = (
    postId: string,
    payload: { text: string; imageUrl?: string; parentCommentId?: string }
  ) => {
    const now = Date.now();
    const newComment: FeedComment = {
      id: `c-${now}-${Math.random().toString(36).slice(2, 6)}`,
      authorId: currentUserId,
      author: syncedCommentUser.displayName,
      authorAvatar: 'ramida',
      authorAvatarUrl: syncedCommentUser.avatarUrl,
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
        return { ...post, comments: [...post.comments, newComment] };
      })
    );
  };

  const handleReactPostComment = (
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

  const handlePinPostComment = (postId: string, commentId: string, parentCommentId?: string) => {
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
                  r.id === commentId ? { ...r, isPinned: !r.isPinned } : r
                ),
              };
            }
            if (!parentCommentId && c.id === commentId) {
              return { ...c, isPinned: !c.isPinned };
            }
            return c;
          }),
        };
      })
    );
  };

  const handleDeletePostComment = (
    postId: string,
    commentId: string,
    parentCommentId?: string
  ) => {
    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        return {
          ...post,
          comments: parentCommentId
            ? post.comments.map((c) =>
                c.id === parentCommentId
                  ? { ...c, replies: (c.replies ?? []).filter((r) => r.id !== commentId) }
                  : c
              )
            : post.comments.filter((c) => c.id !== commentId),
        };
      })
    );
    showNotice('ลบความคิดเห็นแล้ว');
  };

  const handleEditPostComment = (
    postId: string,
    commentId: string,
    parentCommentId: string | undefined,
    nextText: string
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
                  r.id === commentId ? { ...r, text: nextText, isEdited: true } : r
                ),
              };
            }
            if (!parentCommentId && c.id === commentId) {
              return { ...c, text: nextText, isEdited: true };
            }
            return c;
          }),
        };
      })
    );
    showNotice('แก้ไขความคิดเห็นแล้ว');
  };

  const copyTextWithNotice = (text: string, notice: string) => {
    void copyTextWithFallback(text).then((copied) => {
      showNotice(
        copied ? notice : 'ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาคัดลอกลิงก์ด้วยตนเอง'
      );
    });
  };

  const activeOptionsPost = optionsModalPostId
    ? posts.find((p) => p.id === optionsModalPostId) ?? null
    : null;

  const activeAlbumCommentPost: FeedPost | null = activeAlbum
    ? {
        id: activeAlbum.id,
        authorId: currentUserId,
        authorName: activeProfileName,
        authorAvatar: isViewingOwnProfile ? 'ramida' : 'nene',
        authorAvatarUrl: activeProfileAvatarUrl,
        timeAgo: formatThaiRelativeTime(activeAlbum.createdAt, nowMs),
        createdAt: activeAlbum.createdAt,
        location: '',
        isFollowing: false,
        content: activeAlbum.title,
        hashtags: [],
        likesCount: activeAlbum.engagement.likesCount,
        likedByMe: activeAlbum.engagement.likedByMe,
        myReaction: activeAlbum.engagement.myReaction,
        sharesCount: activeAlbum.engagement.sharesCount,
        comments: activeAlbum.engagement.comments,
      }
    : null;

  // Scene-based fallback photos for creators whose posts use built-in scenes (so Left Photo Grid always feels alive)
  const creatorScenePosts = useMemo(
    () => profilePosts.filter((p) => Boolean(p.mediaScene) && !p.media?.length && !p.uploadedMediaUrl),
    [profilePosts]
  );

  const handleOpenFriendTarget = (target: ProfileTargetDescriptor) => {
    if (onSelectProfileTarget) {
      onSelectProfileTarget(target);
    }
  };

  const profileTabs: Array<{ id: ProfileTab; label: string; count?: number }> = [
    { id: 'posts', label: 'โพสต์', count: profilePosts.length },
    { id: 'about', label: 'เกี่ยวกับ' },
    { id: 'friends', label: 'เพื่อน', count: isViewingOwnProfile ? friendsCount : undefined },
    { id: 'photos', label: 'รูปภาพ', count: allVisiblePhotos.length + creatorScenePosts.length },
    { id: 'videos', label: 'วิดีโอ', count: profileVideoPosts.length },
    ...(canEditOwnerProfile
      ? [{ id: 'archive' as const, label: 'คลัง (Archive)', count: archivedPosts.length }]
      : []),
  ];

  return (
    <div className="min-h-[100dvh] bg-[#FDF2F4] text-[#1B4332] flex flex-col">
      {/* Always-mounted hidden photo file inputs */}
      <input
        ref={profileAvatarInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/*"
        onChange={(e) => void handleUploadProfileOrCover(e, 'profile')}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />
      <input
        ref={coverPhotoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/*"
        onChange={(e) => void handleUploadProfileOrCover(e, 'cover')}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />
      <input
        ref={albumAddPhotosInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif,image/*"
        onChange={(e) => void handleAddPhotosToActiveAlbum(e)}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />
      <input
        ref={newAlbumPhotosInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif,image/*"
        onChange={(e) => void handlePickNewAlbumPhotos(e)}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* Sticky Top Header (Minimalist: ONLY Left Back Arrow & Right Search Magnifying Glass) */}
      <header className="sticky top-0 z-30 pt-safe bg-[#FFF7F8]/95 backdrop-blur-md border-b border-[#EBD5DA]">
        <div className="max-w-[1060px] mx-auto px-3.5 sm:px-6 h-14 flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (!isViewingOwnProfile && onSelectProfileTarget) {
                onNavigateRoute('feed');
                return;
              }
              onBackToHub();
            }}
            aria-label={isViewingOwnProfile ? 'กลับสู่ PopSocial Hub' : 'กลับสู่หน้าฟีดหลัก'}
            className="min-w-[38px] min-h-[38px] rounded-full bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/45 flex items-center justify-center text-[#1B4332] cursor-pointer shrink-0 transition-colors"
          >
            <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
          </button>

          {profileSearchOpen ? (
            <div className="flex-1 max-w-md flex items-center gap-2 px-3.5 h-10 rounded-full bg-[#FDF2F4] border border-[#D4AF37]/65">
              <Search className="w-4 h-4 text-[#8C6A1B] shrink-0" />
              <input
                type="search"
                autoFocus
                value={profileSearchQuery}
                onChange={(e) => {
                  setProfileSearchQuery(e.target.value);
                  if (activeTab !== 'posts') setActiveTab('posts');
                }}
                placeholder={`ค้นหาโพสต์ในโปรไฟล์ของ ${activeProfileName}...`}
                className="flex-1 bg-transparent text-xs sm:text-sm text-[#1B4332] placeholder:text-[#6B8075] focus:outline-none min-w-0"
              />
              <button
                type="button"
                onClick={() => {
                  setProfileSearchQuery('');
                  setProfileSearchOpen(false);
                }}
                aria-label="ปิดการค้นหา"
                className="w-6 h-6 rounded-full hover:bg-[#F3DDE2] flex items-center justify-center text-[#1B4332] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex-1" />
          )}

          <button
            type="button"
            onClick={() => {
              if (profileSearchOpen && !profileSearchQuery.trim()) {
                setProfileSearchOpen(false);
              } else {
                setProfileSearchOpen((prev) => !prev);
              }
            }}
            aria-label="ค้นหาในโปรไฟล์"
            aria-expanded={profileSearchOpen}
            className={`min-w-[38px] min-h-[38px] rounded-full border flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
              profileSearchOpen || profileSearchQuery.trim()
                ? 'bg-[#1B4332] text-[#F5DC8E] border-[#D4AF37]'
                : 'bg-[#FDF2F4] hover:bg-[#F8E2E7] text-[#1B4332] border-[#D4AF37]/45'
            }`}
          >
            <Search className="w-4.5 h-4.5 stroke-[2.2]" />
          </button>
        </div>
      </header>

      {/* ================================================================== */}
      {/* FACEBOOK-STYLE FULL-WIDTH PROFILE HERO HEADER (EXACT FEED PALETTE) */}
      {/* ================================================================== */}
      <section className="bg-white/95 border-b border-[#EED8DC] shadow-[0_12px_30px_-18px_rgba(27,67,50,0.14)]">
        <div className="max-w-[1060px] mx-auto">
          {/* 1. Enlarged Spacious Facebook Cover Photo + Small Translucent Bottom-Right Camera Icon */}
          <div className="relative h-56 sm:h-72 md:h-[360px] sm:mx-4 lg:mx-6 sm:rounded-b-[26px] overflow-hidden bg-gradient-to-br from-[#1B4332] via-[#265D46] to-[#D4AF37]/75 border-x border-b border-[#EED8DC]">
            {activeProfileCoverUrl ? (
              <img
                src={activeProfileCoverUrl}
                alt={`รูปภาพหน้าปกของ ${activeProfileName}`}
                className="w-full h-full object-cover block"
              />
            ) : (
              <div className="w-full h-full">
                <FeedPostSceneArtwork scene={activeProfileCoverScene} />
              </div>
            )}

            {/* Subtle bottom vignette for clean contrast */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/30 via-black/10 to-transparent" />

            {canEditOwnerProfile && (
              <button
                type="button"
                onClick={() => coverPhotoInputRef.current?.click()}
                disabled={isUploadingPhotos}
                aria-label="แก้ไขรูปภาพหน้าปก"
                title="แก้ไขรูปภาพหน้าปก"
                className="absolute bottom-3 right-3 w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md text-white/95 border border-white/35 flex items-center justify-center shadow-sm transition-colors cursor-pointer"
              >
                <Camera className="w-4.5 h-4.5" />
              </button>
            )}
          </div>

          {/* 2. Left-Aligned Overlapping Circular Avatar + Small Translucent Camera Icon + Identity + Action Buttons */}
          <div className="px-4 sm:px-8 lg:px-10 pb-4">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 -mt-16 sm:-mt-20 md:-mt-14">
              {/* Left-Aligned Avatar & Identity on ALL Viewports */}
              <div className="flex flex-col md:flex-row items-start md:items-end gap-3 md:gap-5 text-left">
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (activeProfileAvatarUrl) {
                        setLightboxState({
                          photos: [
                            {
                              id: 'hero-avatar-preview',
                              url: activeProfileAvatarUrl,
                              caption: `รูปภาพโปรไฟล์ของ ${activeProfileName}`,
                              createdAt: nowMs,
                              privacy: 'public',
                              albumId: 'album-profile',
                            },
                          ],
                          index: 0,
                          albumTitle: 'รูปภาพโปรไฟล์',
                        });
                      }
                    }}
                    className="p-[3.5px] rounded-full bg-gradient-to-br from-[#F3D88B] via-[#D4AF37] to-[#9B7218] shadow-lg block cursor-pointer"
                  >
                    <div className="p-[3px] rounded-full bg-white">
                      {activeProfileAvatarUrl ? (
                        <img
                          src={activeProfileAvatarUrl}
                          alt={`รูปโปรไฟล์ ${activeProfileName}`}
                          className="w-28 h-28 sm:w-36 sm:h-36 md:w-40 md:h-40 rounded-full object-cover object-top block"
                        />
                      ) : (
                        <FeedPersonAvatar
                          variant={activeProfileAvatarVariant}
                          name={activeProfileName}
                          sizeClass="w-28 h-28 sm:w-36 sm:h-36 md:w-40 md:h-40"
                        />
                      )}
                    </div>
                  </button>

                  {canEditOwnerProfile && (
                    <button
                      type="button"
                      onClick={() => profileAvatarInputRef.current?.click()}
                      disabled={isUploadingPhotos}
                      aria-label="เปลี่ยนรูปภาพโปรไฟล์"
                      title="เปลี่ยนรูปโปรไฟล์"
                      className="absolute bottom-1 right-1 w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md text-white/95 border border-white/40 flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="pb-1 space-y-1.5 min-w-0">
                  <div className="flex items-center justify-start gap-1.5 flex-wrap">
                    <h2 className="text-2xl sm:text-[28px] font-extrabold text-[#1B4332] tracking-tight leading-tight">
                      {activeProfileName}
                    </h2>
                    <BadgeCheck className="w-5 h-5 text-[#D4AF37] shrink-0" />
                  </div>

                  {isViewingOwnProfile && (
                    <div className="flex items-center justify-start gap-2 flex-wrap">
                      {piSession?.username ? (
                        <>
                          <span className="text-xs sm:text-sm font-bold text-[#1B4332]/80 tracking-tight">
                            @{piSession.username}
                          </span>
                          <button
                            type="button"
                            onClick={handleConnectPiLogin}
                            disabled={piLoggingIn}
                            title="ยืนยันตัวตนผ่าน Pi Network SDK"
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E9F5EE] text-[#1B4332] border border-[#D4AF37]/70 hover:bg-[#DCF0E4] transition-colors cursor-pointer disabled:opacity-60"
                          >
                            <BadgeCheck className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                            <span>
                              {piLoggingIn
                                ? 'กำลังตรวจสอบ Pi...'
                                : isPiServerVerified
                                  ? 'ยืนยันตัวตนผ่าน Pi แล้ว'
                                  : 'เชื่อมต่อ Pi แล้ว (รอตรวจเซิร์ฟเวอร์)'}
                            </span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={handleConnectPiLogin}
                          disabled={piLoggingIn}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#1B4332] hover:bg-[#133325] text-[#F5DC8E] border border-[#D4AF37]/80 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <BadgeCheck className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                          <span>{piLoggingIn ? 'กำลังเชื่อมต่อ Pi...' : 'เชื่อมต่อ Pi Login'}</span>
                        </button>
                      )}

                      {!isSignedInAccount && (
                        <button
                          type="button"
                          onClick={() => openLoginModal()}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-white hover:bg-[#FFF9FA] text-[#1B4332] border border-[#D4AF37] shadow-2xs transition-colors cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-[#C49B33] shrink-0" />
                          <span>เข้าสู่ระบบ (Pi / Google Cloud Sync)</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Clickable Real Friend Count + Overlapping Avatars (only when real friends exist) */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-start gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('friends')}
                      className="text-xs sm:text-sm font-bold text-[#4C6B5D] hover:underline tabular-nums cursor-pointer"
                    >
                      {isViewingOwnProfile ? `เพื่อน ${friendsCount} คน · ` : ''}
                      {activeProfileFollowersLabel}
                    </button>

                    {isViewingOwnProfile && acceptedCloudFriends.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('friends')}
                        aria-label="ดูรายชื่อเพื่อนทั้งหมด"
                        className="flex items-center -space-x-2 cursor-pointer"
                      >
                        {acceptedCloudFriends.slice(0, 6).map((friend) => (
                          <span
                            key={friend.peerId}
                            className="w-7 h-7 rounded-full ring-2 ring-white inline-flex items-center justify-center overflow-hidden bg-[#FDF2F4] text-[10px] font-extrabold text-[#1B4332]"
                          >
                            {friend.avatarUrl ? (
                              <img
                                src={friend.avatarUrl}
                                alt={friend.displayName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              friend.displayName.slice(0, 1).toUpperCase()
                            )}
                          </span>
                        ))}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Facebook Primary & Secondary Profile Action Buttons */}
              <div className="flex flex-wrap items-center justify-start md:justify-end gap-2 pb-1 shrink-0">
                {isViewingOwnProfile ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigateRoute('feed')}
                      className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#C39B28] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4 stroke-[2.6]" />
                      <span>เพิ่มลงในสตอรี่</span>
                    </button>

                    {canEditOwnerProfile && (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditProfileOpen(true)}
                          className="min-h-[40px] px-4 rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] text-[#1B4332] border border-[#EED0D6] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Pencil className="w-4 h-4 text-[#C49B33]" />
                          <span>แก้ไขโปรไฟล์</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setBeautyIdModalOpen(true)}
                          className="min-h-[40px] px-3.5 rounded-xl bg-[#134632] hover:bg-[#0c2d20] text-[#f6d87e] border border-[#D4AF37]/75 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <span>✨ ตั้งค่าฟิลเตอร์ประจำตัว (Auto-Beauty ID)</span>
                        </button>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleToggleFollowViewedCreator}
                      aria-pressed={isFollowingViewedCreator}
                      className={`min-h-[40px] px-4 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        isFollowingViewedCreator
                          ? 'bg-[#FDF2F4] hover:bg-[#F8E2E7] text-[#1B4332] border border-[#D4AF37]'
                          : 'bg-[#D4AF37] hover:bg-[#C39B28] text-white shadow-xs'
                      }`}
                    >
                      {isFollowingViewedCreator ? (
                        <>
                          <Check className="w-4 h-4 text-[#C49B33]" />
                          <span>กำลังติดตาม</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-4 h-4 stroke-[2.5]" />
                          <span>ติดตาม</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleToggleFriendStatus(activeProfileName, viewedTargetUid ?? undefined)
                      }
                      className={`min-h-[40px] px-4 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        viewedFriendStatus === 'friend'
                          ? 'bg-[#1B4332] hover:bg-[#133325] text-[#F5DC8E] border border-[#D4AF37]/80'
                          : 'bg-[#FDF2F4] hover:bg-[#F8E2E7] text-[#1B4332] border border-[#EED0D6]'
                      }`}
                    >
                      {viewedFriendStatus === 'friend' ? (
                        <>
                          <UserCheck className="w-4 h-4" />
                          <span>เพื่อน</span>
                        </>
                      ) : viewedFriendStatus === 'requested' ? (
                        <span>ส่งคำขอแล้ว</span>
                      ) : (
                        <>
                          <UserPlus className="w-4 h-4 text-[#C49B33]" />
                          <span>เพิ่มเพื่อน</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigateRoute('chat')}
                      className="min-h-[40px] px-4 rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] text-[#1B4332] border border-[#EED0D6] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4 text-[#C49B33]" />
                      <span>ส่งข้อความ</span>
                    </button>

                    <div className="relative">
                      <button
                        type="button"
                        aria-label={`ตัวเลือกเพิ่มเติมสำหรับ ${activeProfileName}`}
                        aria-expanded={profileHeaderMenuOpen}
                        onClick={() => setProfileHeaderMenuOpen((prev) => !prev)}
                        className="min-w-[40px] min-h-[40px] rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] text-[#1B4332] border border-[#EED0D6] inline-flex items-center justify-center cursor-pointer"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                      {profileHeaderMenuOpen && (
                        <div
                          role="menu"
                          className="absolute right-0 top-full mt-1.5 w-44 rounded-2xl bg-white border border-[#EED0D6] shadow-[0_14px_30px_-10px_rgba(27,67,50,0.22)] p-1.5 z-30 space-y-0.5"
                        >
                          {viewedFriendStatus === 'friend' && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setProfileHeaderMenuOpen(false);
                                handleRequestFriendAction(
                                  'unfriend',
                                  activeProfileName,
                                  viewedTargetUid ?? undefined,
                                  viewedCloudFriendship
                                );
                              }}
                              className="w-full px-3 py-2 rounded-xl text-left text-xs font-bold text-[#1B4332] hover:bg-[#FDF2F4] flex items-center gap-2 cursor-pointer"
                            >
                              <UserMinus className="w-4 h-4 text-[#C49B33]" />
                              <span>เลิกเป็นเพื่อน</span>
                            </button>
                          )}
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setProfileHeaderMenuOpen(false);
                              handleRequestFriendAction(
                                'block',
                                activeProfileName,
                                viewedTargetUid ?? undefined,
                                viewedCloudFriendship
                              );
                            }}
                            className="w-full px-3 py-2 rounded-xl text-left text-xs font-bold text-[#B42318] hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                          >
                            <Ban className="w-4 h-4" />
                            <span>บล็อก</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Audience Privacy Preview Switcher (Owner only — preserves live privacy audit) */}
            {isViewingOwnProfile && (
              <div className="mt-3 flex justify-center md:justify-end">
                <div className="inline-flex flex-wrap items-center gap-1 bg-[#FDF2F4] p-1 rounded-2xl border border-[#EED0D6]">
                  <span className="px-2 text-[11px] font-bold text-[#4C6B5D] inline-flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5 text-[#C49B33]" />
                    <span>ดูในมุมมอง:</span>
                  </span>
                  {(
                    [
                      { id: 'owner', label: 'เจ้าของบัญชี' },
                      { id: 'friend', label: 'เพื่อน' },
                      { id: 'public', label: 'สาธารณะ' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        setViewerRole(mode.id);
                        setSelectedAlbumId(null);
                      }}
                      className={`min-h-[28px] px-2.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                        viewerRole === mode.id
                          ? 'bg-[#1B4332] text-[#F5DC8E]'
                          : 'text-[#1B4332] hover:bg-white'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 3. Classic Facebook Profile Navigation Tabs Bar */}
            <nav
              aria-label="แถบนำทางโปรไฟล์"
              className="mt-4 pt-1 border-t border-[#F2DDE2] flex items-center gap-1 overflow-x-auto"
            >
              {profileTabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setSelectedAlbumId(null);
                    }}
                    className={`relative min-h-[46px] px-3.5 sm:px-4 rounded-t-xl text-xs sm:text-[14px] font-extrabold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'text-[#1B4332] bg-[#FDF2F4]/65'
                        : 'text-[#4C6B5D] hover:bg-[#FDF2F4]/80 hover:text-[#1B4332]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {typeof tab.count === 'number' && (
                      <span
                        className={`text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded-full ${
                          isActive
                            ? 'bg-[#1B4332] text-[#F5DC8E]'
                            : 'bg-[#FDF2F4] text-[#5C7468]'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 inset-x-2 h-[3px] rounded-full bg-[#D4AF37]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </section>

      {/* ================================================================== */}
      {/* MAIN PROFILE CONTENT CANVAS                                        */}
      {/* ================================================================== */}
      <main className="flex-1 w-full max-w-[1060px] mx-auto px-3.5 sm:px-6 pt-5 pb-[96px] lg:pb-14">
        {/* ================================================================ */}
        {/* TAB 1: FACEBOOK 2-COLUMN TIMELINE ("โพสต์")                       */}
        {/* ================================================================ */}
        {activeTab === 'posts' && (
          <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-5 items-start">
            {/* LEFT STICKY SIDEBAR: แนะนำตัว (Intro) + รูปภาพ (3x3) + เพื่อน (3x3) */}
            <aside className="space-y-4 lg:sticky lg:top-[76px]">
              {/* 1. Intro Card ("แนะนำตัว") */}
              <section
                aria-label="แนะนำตัว"
                className="bg-white/95 rounded-[22px] p-4 sm:p-5 border border-[#EED8DC] shadow-[0_12px_30px_-16px_rgba(27,67,50,0.16)] space-y-3.5"
              >
                <h3 className="text-[17px] font-extrabold text-[#1B4332]">แนะนำตัว</h3>

                {/* Bio block + inline quick editor (Facebook pattern) */}
                {inlineBioEditing && canEditOwnerProfile ? (
                  <div className="space-y-2">
                    <textarea
                      rows={3}
                      maxLength={160}
                      value={inlineBioDraft}
                      onChange={(e) => setInlineBioDraft(e.target.value)}
                      placeholder="เขียนคำอธิบายตัวเองสั้นๆ..."
                      className="w-full p-2.5 rounded-xl bg-[#FDF2F4] border border-[#D4AF37]/70 text-xs sm:text-sm text-[#1B4332] text-center focus:outline-none resize-none"
                    />
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[#5C7468] tabular-nums">
                        เหลืออีก {160 - inlineBioDraft.length} ตัวอักษร
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInlineBioEditing(false)}
                          className="min-h-[32px] px-3 rounded-lg bg-[#FDF2F4] text-xs font-bold text-[#1B4332] cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveInlineBio}
                          className="min-h-[32px] px-3 rounded-lg bg-[#1B4332] text-[#F5DC8E] text-xs font-bold cursor-pointer"
                        >
                          บันทึก
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5 text-center">
                    {activeIntro.bio && (
                      <p className="text-sm text-[#1B4332] leading-relaxed">{activeIntro.bio}</p>
                    )}
                    {canEditOwnerProfile && (
                      <button
                        type="button"
                        onClick={() => {
                          setInlineBioDraft(ownerIntro.bio);
                          setInlineBioEditing(true);
                        }}
                        className="w-full min-h-[38px] rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#EED0D6] text-xs sm:text-sm font-bold text-[#1B4332] transition-colors cursor-pointer"
                      >
                        แก้ไขคำอธิบายตัวเอง
                      </button>
                    )}
                  </div>
                )}

                {/* Structured Intro Items */}
                <ul className="space-y-2.5 pt-1 text-[13px] text-[#1B4332]">
                  {activeIntro.work && (
                    <li className="flex items-start gap-2.5">
                      <Briefcase className="w-4 h-4 text-[#C49B33] mt-0.5 shrink-0" />
                      <span className="leading-snug">{activeIntro.work}</span>
                    </li>
                  )}
                  {activeIntro.education && (
                    <li className="flex items-start gap-2.5">
                      <GraduationCap className="w-4 h-4 text-[#C49B33] mt-0.5 shrink-0" />
                      <span className="leading-snug">{activeIntro.education}</span>
                    </li>
                  )}
                  {activeIntro.currentCity && (
                    <li className="flex items-start gap-2.5">
                      <Home className="w-4 h-4 text-[#C49B33] mt-0.5 shrink-0" />
                      <span className="leading-snug">
                        อาศัยอยู่ที่ <strong>{activeIntro.currentCity}</strong>
                      </span>
                    </li>
                  )}
                  {activeIntro.hometown && (
                    <li className="flex items-start gap-2.5">
                      <MapPin className="w-4 h-4 text-[#C49B33] mt-0.5 shrink-0" />
                      <span className="leading-snug">
                        มาจาก <strong>{activeIntro.hometown}</strong>
                      </span>
                    </li>
                  )}
                  {activeIntro.relationship && (
                    <li className="flex items-start gap-2.5">
                      <Heart className="w-4 h-4 text-[#C49B33] mt-0.5 shrink-0" />
                      <span className="leading-snug">{activeIntro.relationship}</span>
                    </li>
                  )}
                  <li className="flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-[#C49B33] mt-0.5 shrink-0" />
                    <span className="leading-snug text-[#4C6B5D]">{activeIntro.joinedDate}</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Users className="w-4 h-4 text-[#C49B33] mt-0.5 shrink-0" />
                    <span className="leading-snug font-semibold">{activeProfileFollowersLabel}</span>
                  </li>
                </ul>

                {/* Interests / Hobbies */}
                {activeIntro.hobbies.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {activeIntro.hobbies.map((hobby) => (
                      <span
                        key={hobby}
                        className="px-2.5 py-1 rounded-full bg-[#FDF2F4] border border-[#EED0D6] text-[11.5px] font-bold text-[#1B4332]"
                      >
                        {hobby}
                      </span>
                    ))}
                  </div>
                )}

                {canEditOwnerProfile && (
                  <button
                    type="button"
                    onClick={() => setEditProfileOpen(true)}
                    className="w-full min-h-[38px] rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#EED0D6] text-xs sm:text-sm font-bold text-[#1B4332] transition-colors cursor-pointer"
                  >
                    แก้ไขรายละเอียด
                  </button>
                )}

                {/* Single Entry Point: Terms, Privacy & Human-First Face Scan (My Profile Only) */}
                {isViewingOwnProfile && (
                  <div className="pt-3 border-t border-[#F2DDE2] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#1B4332] inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-[#D4AF37] shrink-0" />
                        <span>ข้อกำหนดการใช้งานและความเป็นส่วนตัว</span>
                      </span>
                      {onOpenLegal && (
                        <button
                          type="button"
                          onClick={onOpenLegal}
                          className="text-[11px] font-bold text-[#9C761C] hover:underline cursor-pointer shrink-0"
                        >
                          อ่านฉบับเต็ม
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-[#4C6B5D] leading-relaxed">
                      Zero-PII &amp; ข้อมูลเป็นของคุณ 100% ·{' '}
                      {isSignedInAccount ? 'เชื่อมต่อบัญชีเรียบร้อยแล้ว' : 'กำลังใช้งานแบบ Guest Mode'}
                    </p>
                    {!isSignedInAccount && (
                      <button
                        type="button"
                        onClick={() => openLoginModal()}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#133325] text-[#F7E3A3] border border-[#D4AF37] text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <BadgeCheck className="w-4 h-4 text-[#D4AF37] shrink-0" />
                        <span>เข้าสู่ระบบด้วย Pi Network / Google Cloud Sync</span>
                      </button>
                    )}
                    <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#FDF2F4] border border-[#EED0D6]">
                      <div className="min-w-0">
                        <p className="text-[11.5px] font-bold text-[#1B4332] inline-flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                          <span>ฟีเจอร์ AI (เปิด-ปิดได้เอง 100%)</span>
                        </p>
                        <p className="text-[10.5px] text-[#4C6B5D] leading-snug">
                          {aiEnabled
                            ? 'เปิดใช้งานช่วยแปลภาษาและสร้างเนื้อหา AI'
                            : 'ปิดฟีเจอร์ AI แล้ว · แสดงเนื้อหามนุษย์ต้นฉบับเท่านั้น'}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={aiEnabled}
                        aria-label="เปิดหรือปิดฟีเจอร์ AI"
                        onClick={() => {
                          const next = !aiEnabled;
                          setAiEnabled(next);
                          showNotice(
                            next
                              ? 'เปิดฟีเจอร์ AI แล้ว (บันทึกถาวรในเครื่อง)'
                              : 'ปิดฟีเจอร์ AI แล้ว · แสดงเนื้อหามนุษย์ต้นฉบับ 100%'
                          );
                        }}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                          aiEnabled
                            ? 'bg-[#1B4332] border-[#D4AF37]'
                            : 'bg-[#DEC5CB] border-[#C9AEB5]'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                            aiEnabled ? 'translate-x-5.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* 2. Photos 3x3 Preview Card ("รูปภาพ") */}
              <section
                aria-label="ตัวอย่างรูปภาพ"
                className="bg-white/95 rounded-[22px] p-4 sm:p-5 border border-[#EED8DC] shadow-[0_12px_30px_-16px_rgba(27,67,50,0.16)] space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[17px] font-extrabold text-[#1B4332]">รูปภาพ</h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('photos')}
                    className="text-xs sm:text-sm font-bold text-[#9C761C] hover:underline cursor-pointer"
                  >
                    ดูรูปภาพทั้งหมด
                  </button>
                </div>

                {allVisiblePhotos.length > 0 ? (
                  <div className="grid grid-cols-3 gap-1.5 rounded-2xl overflow-hidden">
                    {allVisiblePhotos.slice(0, 9).map((photo, idx) => (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() =>
                          setLightboxState({
                            photos: allVisiblePhotos,
                            index: idx,
                            albumTitle: `รูปภาพของ ${activeProfileName}`,
                          })
                        }
                        className="aspect-square bg-[#FAF0F2] overflow-hidden cursor-pointer group block"
                      >
                        <img
                          src={photo.url}
                          alt={photo.caption || `รูปภาพที่ ${idx + 1}`}
                          className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300 block"
                        />
                      </button>
                    ))}
                  </div>
                ) : creatorScenePosts.length > 0 ? (
                  <div className="grid grid-cols-3 gap-1.5 rounded-2xl overflow-hidden">
                    {creatorScenePosts.slice(0, 9).map((post) => (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => setActiveTab('photos')}
                        className="aspect-square bg-[#FAF0F2] overflow-hidden cursor-pointer block"
                      >
                        <FeedPostSceneArtwork scene={post.mediaScene!} />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="py-6 px-3 rounded-2xl bg-[#FDF2F4] border border-dashed border-[#D4AF37]/50 text-center space-y-1.5">
                    <Images className="w-7 h-7 text-[#C49B33] mx-auto" />
                    <p className="text-xs font-semibold text-[#4C6B5D]">
                      ยังไม่มีรูปภาพที่อัปโหลด
                    </p>
                  </div>
                )}
              </section>

              {/* 3. Friends 3x3 Preview Card ("เพื่อน") */}
              <section
                aria-label="ตัวอย่างรายชื่อเพื่อน"
                className="bg-white/95 rounded-[22px] p-4 sm:p-5 border border-[#EED8DC] shadow-[0_12px_30px_-16px_rgba(27,67,50,0.16)] space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[17px] font-extrabold text-[#1B4332]">เพื่อน</h3>
                    <p className="text-xs font-medium text-[#5C7468] tabular-nums">
                      {isViewingOwnProfile
                        ? acceptedCloudFriends.length > 0
                          ? `เพื่อน ${friendsCount} คน`
                          : 'เพื่อน 0 คน · แนะนำสมาชิกในชุมชน'
                        : 'แนะนำสมาชิกในชุมชน'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('friends')}
                    className="text-xs sm:text-sm font-bold text-[#9C761C] hover:underline cursor-pointer"
                  >
                    ดูเพื่อนทั้งหมด
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  {visibleFriendsList.slice(0, 9).map((friend) => (
                    <button
                      key={friend.id}
                      type="button"
                      onClick={() =>
                        handleOpenFriendTarget({
                          isOwner: false,
                          authorName: friend.name,
                          authorAvatar: friend.avatarVariant,
                        })
                      }
                      className="group text-left space-y-1 cursor-pointer"
                    >
                      <div className="aspect-square rounded-2xl overflow-hidden border border-[#EED8DC] group-hover:border-[#D4AF37] bg-[#FDF2F4] transition-colors">
                        <FeedPersonAvatar
                          variant={friend.avatarVariant}
                          name={friend.name}
                          sizeClass="w-full h-full"
                        />
                      </div>
                      <p className="text-[11.5px] font-bold text-[#1B4332] group-hover:underline truncate">
                        {friend.name}
                      </p>
                    </button>
                  ))}
                </div>
              </section>
            </aside>

            {/* RIGHT TIMELINE COLUMN: Inline Composer + Posts Control Bar + Synced Feed Posts */}
            <div className="space-y-4 min-w-0">
              {/* Inline Facebook Create Post Box (Full Feed Composer Parity + Separate Profile Data Routing) */}
              {canEditOwnerProfile && (
                <ProfileComposerCard
                  currentUserId={currentUserId}
                  displayName={effectiveUser.displayName}
                  avatarUrl={latestProfilePhotoUrl}
                  onPublishPost={handlePublishFromProfile}
                  onStartLive={() => onNavigateRoute('feed')}
                  onOpenStudio={() => onNavigateRoute('studio')}
                />
              )}
              {/* Facebook Posts Header Bar (Filter Chips + Sync + List View / Grid View Toggle) */}
              <section
                aria-label="ตัวกรองและมุมมองโพสต์"
                className="bg-white/95 rounded-[22px] p-3.5 sm:p-4 border border-[#EED8DC] shadow-[0_12px_30px_-16px_rgba(27,67,50,0.16)] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-[17px] font-extrabold text-[#1B4332]">โพสต์</h3>
                    {isSignedInAccount && isSupabaseConfigured() && isViewingOwnProfile && (
                      <button
                        type="button"
                        onClick={() => void handleSyncProfilePostsFromSupabase()}
                        disabled={sbPostsSyncing}
                        className="inline-flex items-center gap-1.5 min-h-[30px] px-2.5 rounded-full bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/55 text-[11px] font-bold text-[#1B4332] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        <RefreshCw
                          className={`w-3 h-3 text-[#B58922] ${sbPostsSyncing ? 'animate-spin' : ''}`}
                        />
                        <span>{sbPostsSyncing ? 'กำลังซิงก์...' : 'ซิงก์โพสต์ข้ามเครื่อง'}</span>
                      </button>
                    )}
                  </div>
                  {sbPostsErrorBanner && (
                    <div
                      role="alert"
                      className="w-full flex items-start justify-between gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11.5px] font-semibold text-rose-800 leading-relaxed"
                    >
                      <span className="break-words min-w-0">⚠️ {sbPostsErrorBanner}</span>
                      <button
                        type="button"
                        onClick={() => setSbPostsErrorBanner(null)}
                        className="text-rose-600 hover:text-rose-900 font-bold shrink-0 cursor-pointer"
                        aria-label="ปิดการแจ้งเตือนข้อผิดพลาด Supabase"
                      >
                        ✕
                      </button>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'ทั้งหมด' },
                        { id: 'pinned', label: 'ปักหมุด' },
                        { id: 'photos', label: 'รูปภาพ' },
                        { id: 'videos', label: 'วิดีโอ' },
                      ] as const
                    ).map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setPostFilter(chip.id)}
                        className={`min-h-[32px] px-3 rounded-full text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          postFilter === chip.id
                            ? 'bg-[#1B4332] text-[#F5DC8E] border border-[#D4AF37]'
                            : 'bg-[#FDF2F4] text-[#1B4332] hover:bg-[#F8E2E7]'
                        }`}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Classic Facebook List View / Grid View Switcher */}
                <div className="pt-2.5 border-t border-[#F4E2E6] grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPostViewMode('list')}
                    className={`min-h-[38px] rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      postViewMode === 'list'
                        ? 'bg-[#FDF2F4] text-[#1B4332] border border-[#D4AF37]/80'
                        : 'text-[#4C6B5D] hover:bg-[#FDF2F4]/70'
                    }`}
                  >
                    <List className="w-4 h-4 text-[#C49B33]" />
                    <span>มุมมองรายการ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPostViewMode('grid')}
                    className={`min-h-[38px] rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      postViewMode === 'grid'
                        ? 'bg-[#FDF2F4] text-[#1B4332] border border-[#D4AF37]/80'
                        : 'text-[#4C6B5D] hover:bg-[#FDF2F4]/70'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4 text-[#C49B33]" />
                    <span>มุมมองตาราง</span>
                  </button>
                </div>
              </section>

              {/* Timeline Posts Feed */}
              {filteredTimelinePosts.length === 0 ? (
                <div className="bg-white/95 rounded-[24px] p-8 text-center border border-[#EED8DC] space-y-2.5">
                  <p className="text-sm font-bold text-[#1B4332]">
                    {postFilter !== 'all'
                      ? 'ไม่พบโพสต์ในหมวดหมู่ที่เลือก'
                      : isViewingOwnProfile
                        ? viewerRole === 'owner'
                          ? 'ยังไม่มีโพสต์บนโปรไฟล์ของคุณ — เริ่มแชร์เรื่องราวแรกได้เลย!'
                          : 'ไม่มีโพสต์ที่เปิดสิทธิ์ให้มองเห็นในมุมมองนี้'
                        : `${activeProfileName} ยังไม่มีโพสต์เพิ่มเติมในตอนนี้`}
                  </p>
                  {postFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setPostFilter('all')}
                      className="min-h-[38px] px-4 rounded-xl bg-[#FDF2F4] border border-[#D4AF37]/60 text-xs font-bold text-[#1B4332] cursor-pointer"
                    >
                      แสดงโพสต์ทั้งหมด
                    </button>
                  )}
                </div>
              ) : postViewMode === 'grid' ? (
                /* FACEBOOK GRID VIEW MODE */
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {filteredTimelinePosts.map((post) => {
                    const firstMedia = post.media?.[0];
                    const totalCommentsCount = countAllComments(post.comments);
                    return (
                      <article
                        key={post.id}
                        className="bg-white/95 rounded-[22px] overflow-hidden border border-[#EED8DC] shadow-[0_12px_30px_-16px_rgba(27,67,50,0.16)] flex flex-col"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (firstMedia || post.uploadedMediaUrl || post.mediaScene) {
                              setActiveVideoViewer({ postId: post.id, mediaIndex: 0 });
                            } else {
                              setPostViewMode('list');
                            }
                          }}
                          className="relative aspect-[16/10] w-full bg-[#FAF0F2] overflow-hidden cursor-pointer block"
                        >
                          {firstMedia ? (
                            firstMedia.kind === 'video' ? (
                              <video
                                src={firstMedia.url}
                                poster={firstMedia.posterUrl}
                                className="w-full h-full object-cover block"
                                muted
                                playsInline
                              />
                            ) : (
                              <img
                                src={firstMedia.url}
                                alt={post.content || 'รูปโพสต์'}
                                className="w-full h-full object-cover block"
                              />
                            )
                          ) : post.uploadedMediaUrl ? (
                            <img
                              src={post.uploadedMediaUrl}
                              alt={post.content || 'รูปโพสต์'}
                              className="w-full h-full object-cover block"
                            />
                          ) : post.mediaScene ? (
                            <FeedPostSceneArtwork scene={post.mediaScene} />
                          ) : (
                            <div className="w-full h-full p-4 bg-gradient-to-br from-[#FDF2F4] to-[#F7E1E6] flex items-center justify-center text-center">
                              <p className="text-xs sm:text-sm font-bold text-[#1B4332] line-clamp-4">
                                {post.content}
                              </p>
                            </div>
                          )}
                          {post.isPinned && (
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-[#1B4332]/90 text-[#F5DC8E] text-[10px] font-bold inline-flex items-center gap-1">
                              <Pin className="w-2.5 h-2.5" />
                              <span>ปักหมุด</span>
                            </span>
                          )}
                        </button>
                        <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                          <div className="space-y-1">
                            <p className="text-xs sm:text-sm font-semibold text-[#1B4332] line-clamp-2">
                              {post.content || 'โพสต์รูปภาพ/วิดีโอ'}
                            </p>
                            <p className="text-[11px] font-medium text-[#5C7468] tabular-nums">
                              {formatThaiRelativeTime(post.createdAt, nowMs, post.timeAgo)}
                            </p>
                          </div>
                          <div className="pt-2 border-t border-[#F4E2E6] flex items-center justify-between text-[11px] font-bold text-[#4C6B5D] tabular-nums">
                            <span>ถูกใจ {post.likesCount}</span>
                            <span>{totalCommentsCount} ความคิดเห็น</span>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                /* FACEBOOK LIST VIEW MODE (FULL INTERACTIVE SYNCED POST CARDS) */
                filteredTimelinePosts.map((post) => {
                  const commentsOpen = Boolean(openCommentsMap[post.id]);
                  const totalCommentsCount = countAllComments(post.comments);
                  const postOwner = isOwnPost(post);
                  const postAuthorName = postOwner ? effectiveUser.displayName : post.authorName;
                  const postAuthorAvatarUrl = postOwner
                    ? latestProfilePhotoUrl
                    : post.authorAvatarUrl;

                  return (
                    <article
                      key={post.id}
                      className="bg-white/95 rounded-[24px] p-4 sm:p-5 border border-[#EED8DC] shadow-[0_12px_30px_-16px_rgba(27,67,50,0.16)]"
                    >
                      {post.isPinned && (
                        <div className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FDF2F4] border border-[#D4AF37]/55 text-[11px] font-bold text-[#9C761C]">
                          <Pin className="w-3 h-3 shrink-0" />
                          <span>โพสต์ที่ปักหมุด</span>
                        </div>
                      )}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="rounded-full p-[1.5px] bg-[#D4AF37]/60 shrink-0">
                            {postAuthorAvatarUrl ? (
                              <img
                                src={postAuthorAvatarUrl}
                                alt={postAuthorName}
                                className="w-11 h-11 rounded-full object-cover object-top block"
                              />
                            ) : (
                              <FeedPersonAvatar
                                variant={postOwner ? 'ramida' : post.authorAvatar}
                                name={postAuthorName}
                                sizeClass="w-11 h-11"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h3 className="text-sm sm:text-base font-bold text-[#1B4332] truncate">
                                {postAuthorName}
                              </h3>
                              {post.isSaved && (
                                <BookmarkCheck className="w-3.5 h-3.5 text-[#C49B33] shrink-0" />
                              )}
                            </div>
                            <p className="text-xs font-medium text-[#355A49] tabular-nums flex flex-wrap items-center gap-1">
                              <span>
                                {formatThaiRelativeTime(post.createdAt, nowMs, post.timeAgo)}
                                {post.location && post.location.trim().length > 0
                                  ? ` • ${post.location}`
                                  : ''}
                              </span>
                              <span className="inline-flex items-center gap-0.5 text-[11px] text-[#8C6A1B]">
                                • {renderPrivacyBadgeIcon(post.privacy)}{' '}
                                {getPrivacyThaiLabel(post.privacy)}
                              </span>
                              {post.publishedToFeed === false && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FDF2F4] border border-[#D4AF37]/50 text-[10.5px] font-bold text-[#8C6A1B]">
                                  เฉพาะโปรไฟล์
                                </span>
                              )}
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

                        {(canEditOwnerProfile || !postOwner) && (
                          <button
                            type="button"
                            onClick={() => setOptionsModalPostId(post.id)}
                            aria-label="ตัวเลือกเพิ่มเติมของโพสต์"
                            className="min-w-[38px] min-h-[38px] rounded-full hover:bg-[#FDF2F4] text-[#1B4332] flex items-center justify-center cursor-pointer shrink-0"
                          >
                            <MoreHorizontal className="w-5 h-5" />
                          </button>
                        )}
                      </div>

                      {post.content && (
                        <p className="mt-3 text-sm sm:text-[15px] text-[#1B4332] leading-relaxed whitespace-pre-line">
                          {post.content}
                        </p>
                      )}

                      {post.hashtags && post.hashtags.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {post.hashtags.map((tag) => (
                            <span
                              key={tag}
                              className="text-xs font-bold text-[#9C761C]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      <SectionErrorBoundary sectionName="ตัวอย่างลิงก์" compact>
                        <AutoPostLinkPreview content={post.content} linkPreview={post.linkPreview} />
                      </SectionErrorBoundary>

                      {post.media && post.media.length > 0 ? (
                        <FeedMediaGallery
                          postId={post.id}
                          media={post.media}
                          authorName={postAuthorName}
                          isAiGenerated={post.isAiGenerated}
                          musicTrack={post.musicTrack}
                          audioMix={post.audioMix}
                          photoMotion={post.photoMotion}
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
                          authorName={postAuthorName}
                          isAiGenerated={post.isAiGenerated}
                          musicTrack={post.musicTrack}
                          audioMix={post.audioMix}
                          photoMotion={post.photoMotion}
                          onOpenVideoViewer={(idx) =>
                            setActiveVideoViewer({ postId: post.id, mediaIndex: idx })
                          }
                        />
                      ) : post.mediaScene ? (
                        <div
                          role={post.mediaType === 'video' ? 'button' : undefined}
                          tabIndex={post.mediaType === 'video' ? 0 : undefined}
                          onClick={
                            post.mediaType === 'video'
                              ? () => setActiveVideoViewer({ postId: post.id, mediaIndex: 0 })
                              : undefined
                          }
                          onKeyDown={
                            post.mediaType === 'video'
                              ? (e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setActiveVideoViewer({ postId: post.id, mediaIndex: 0 });
                                  }
                                }
                              : undefined
                          }
                          className={`relative mt-3 rounded-2xl overflow-hidden border border-[#EED8DC] aspect-[16/10] bg-[#F8E9EC] ${
                            post.mediaType === 'video' ? 'cursor-pointer' : ''
                          }`}
                        >
                          <FeedPostSceneArtwork scene={post.mediaScene} />
                          {post.isAiGenerated && (
                            <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1B4332]/90 text-[#F5DC8E] border border-[#D4AF37]/80 text-xs font-bold">
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>เนื้อหาที่สร้างโดย AI</span>
                            </div>
                          )}
                        </div>
                      ) : null}

                      {/* Engagement Summary */}
                      {(post.likesCount > 0 || totalCommentsCount > 0 || post.sharesCount > 0) && (
                        <div className="mt-3 flex items-center justify-between text-xs text-[#4C6B5D]">
                          <ReactionSummaryPill
                            count={post.likesCount}
                            likedByMe={post.likedByMe}
                            myReaction={post.myReaction}
                            size="post"
                          />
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

                      <div className="mt-2.5 pt-2 border-t border-[#F4E2E6] flex items-center justify-between gap-2">
                        <ReactionTriggerButton
                          variant="post"
                          likedByMe={post.likedByMe}
                          myReaction={post.myReaction}
                          likesCount={post.likesCount}
                          showCount={false}
                          onQuickToggle={() => handleTogglePostLike(post.id)}
                          onSelectReaction={(kind) => handleTogglePostLike(post.id, kind)}
                        />

                        <button
                          type="button"
                          onClick={() =>
                            setOpenCommentsMap((prev) => ({ ...prev, [post.id]: !commentsOpen }))
                          }
                          className="min-h-[40px] px-3 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1B4332] hover:bg-[#FDF2F4] cursor-pointer"
                        >
                          <MessageCircle className="w-5 h-5 text-[#C49B33]" />
                          <span>ความคิดเห็น</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setShareLabel({
                              title: `โพสต์ของ ${postAuthorName}`,
                              isProfileOnlyPost: post.publishedToFeed === false,
                              onShareToMainFeed: () => handleSharePostToMainFeed(post),
                              onConfirm: (dest) => {
                                setPosts((prev) =>
                                  prev.map((p) =>
                                    p.id === post.id ? { ...p, sharesCount: p.sharesCount + 1 } : p
                                  )
                                );
                                showNotice(`แชร์โพสต์ไปยัง${dest}แล้ว`);
                              },
                            })
                          }
                          className="min-h-[40px] px-3 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1B4332] hover:bg-[#FDF2F4] cursor-pointer"
                        >
                          <Share2 className="w-5 h-5 text-[#C49B33]" />
                          <span>แชร์</span>
                        </button>
                      </div>

                      {commentsOpen && (
                        <FeedCommentSection
                          post={post}
                          user={syncedCommentUser}
                          currentUserId={currentUserId}
                          nowMs={nowMs}
                          onAddComment={handleAddPostComment}
                          onReactComment={handleReactPostComment}
                          onPinComment={handlePinPostComment}
                          onDeleteComment={handleDeletePostComment}
                          onEditComment={handleEditPostComment}
                          onCopyComment={(text) =>
                            copyTextWithNotice(text, 'คัดลอกข้อความความคิดเห็นแล้ว')
                          }
                        />
                      )}
                    </article>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: FACEBOOK ABOUT ("เกี่ยวกับ")                               */}
        {/* ================================================================ */}
        {activeTab === 'about' && (
          <ProfileAboutTab
            displayName={activeProfileName}
            roleTitle={activeProfileRole}
            followersLabel={activeProfileFollowersLabel}
            intro={activeIntro}
            canEdit={canEditOwnerProfile}
            onOpenEditProfile={() => setEditProfileOpen(true)}
          />
        )}

        {/* ================================================================ */}
        {/* TAB 3: FACEBOOK FRIENDS ("เพื่อน")                                */}
        {/* ================================================================ */}
        {activeTab === 'friends' && (
          <div className="space-y-4">
            {isSignedInAccount && isSupabaseConfigured() && (
              <section
                aria-label="ค้นหาเพื่อนและคำขอเป็นเพื่อนข้ามเครื่อง"
                className="bg-white/95 rounded-[22px] p-4 border border-[#EED8DC] shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#1B4332] flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#B58922]" />
                      <span>ค้นหาเพื่อน &amp; คำขอเป็นเพื่อน (Cloud Sync)</span>
                    </h3>
                    <p className="text-[11px] text-[#5C7367]">
                      ค้นหาจากชื่อแสดงผลหรือชื่อผู้ใช้ (@username) เพื่อเพิ่มเพื่อนข้ามอุปกรณ์
                    </p>
                  </div>
                </div>

                <form onSubmit={(e) => void handleSearchSupabaseFriends(e)} className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-[#7D9487] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={sbSearchQuery}
                      onChange={(e) => setSbSearchQuery(e.target.value)}
                      placeholder="พิมพ์ชื่อเพื่อน หรือ username..."
                      className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#FDF2F4] border border-[#E5CFD4] text-xs sm:text-sm text-[#1B4332] placeholder:text-[#7A8F84] focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={sbSearchLoading || !sbSearchQuery.trim()}
                    className="h-10 px-4 rounded-xl bg-[#1B4332] hover:bg-[#133225] disabled:opacity-55 text-[#F6D87E] text-xs font-extrabold cursor-pointer shrink-0"
                  >
                    {sbSearchLoading ? 'กำลังค้นหา...' : 'ค้นหา'}
                  </button>
                </form>

                {sbSearchDone && sbSearchResults.length === 0 && (
                  <p className="text-xs text-[#6B8075]">ไม่พบสมาชิกที่ตรงกับคำค้นหา “{sbSearchQuery.trim()}”</p>
                )}

                {sbSearchResults.length > 0 && (
                  <div className="space-y-2">
                    {sbSearchResults.map((person) => {
                      const existing = sbFriendships.find(
                        (f) =>
                          (f.requester_id === resolvedAccountUid && f.addressee_id === person.id) ||
                          (f.addressee_id === resolvedAccountUid && f.requester_id === person.id)
                      );
                      const label =
                        person.display_name || (person.username ? `@${person.username}` : 'สมาชิก UniSociety');
                      return (
                        <div
                          key={person.id}
                          className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#FDF2F4]/75 border border-[#EED8DC]"
                        >
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-[#1B4332] truncate">{label}</p>
                            {person.username && (
                              <p className="text-[11px] text-[#6B8075] truncate">@{person.username}</p>
                            )}
                          </div>
                          {existing?.status === 'accepted' ? (
                            <span className="px-3 py-1.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold inline-flex items-center gap-1 shrink-0">
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>เป็นเพื่อนแล้ว</span>
                            </span>
                          ) : existing?.status === 'pending' && existing.requester_id === resolvedAccountUid ? (
                            <span className="px-3 py-1.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold shrink-0">
                              ส่งคำขอแล้ว
                            </span>
                          ) : existing?.status === 'pending' && existing.addressee_id === resolvedAccountUid ? (
                            <button
                              type="button"
                              disabled={sbFriendBusyId === person.id}
                              onClick={() => void handleRespondSupabaseFriendRequest(existing, 'accepted')}
                              className="px-3 py-1.5 rounded-full bg-[#1B4332] text-[#F6D87E] text-[11px] font-bold cursor-pointer shrink-0 disabled:opacity-60"
                            >
                              ตอบรับเพื่อน
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={sbFriendBusyId === person.id}
                              onClick={() => void handleSendSupabaseFriendRequest(person)}
                              className="px-3 py-1.5 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#B89022] text-[#102E21] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-60"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>เพิ่มเพื่อน</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {sbFriendships.some(
                  (f) => f.addressee_id === resolvedAccountUid && f.status === 'pending'
                ) && (
                  <div className="pt-2 border-t border-[#F0DCE1] space-y-2">
                    <p className="text-xs font-extrabold text-[#1B4332]">คำขอเป็นเพื่อนที่รอตอบรับ</p>
                    {sbFriendships
                      .filter((f) => f.addressee_id === resolvedAccountUid && f.status === 'pending')
                      .map((req) => {
                        const senderProfile = sbProfilesById[req.requester_id];
                        const senderName =
                          senderProfile?.display_name ||
                          (senderProfile?.username ? `@${senderProfile.username}` : 'สมาชิก UniSociety');
                        return (
                        <div
                          key={`${req.requester_id}-${req.addressee_id}`}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-amber-50/80 border border-amber-200/80"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#1B4332] truncate">{senderName}</p>
                            {senderProfile?.username && (
                              <p className="text-[10.5px] text-[#6B8075] truncate">
                                @{senderProfile.username}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={sbFriendBusyId === req.requester_id}
                              onClick={() => void handleRespondSupabaseFriendRequest(req, 'accepted')}
                              className="px-2.5 py-1 rounded-full bg-[#1B4332] text-[#F6D87E] text-[11px] font-bold cursor-pointer disabled:opacity-60"
                            >
                              รับเป็นเพื่อน
                            </button>
                            <button
                              type="button"
                              disabled={sbFriendBusyId === req.requester_id}
                              onClick={() => void handleRespondSupabaseFriendRequest(req, 'declined')}
                              className="px-2.5 py-1 rounded-full bg-white border border-[#E5CFD4] text-[#6B8075] text-[11px] font-bold cursor-pointer disabled:opacity-60"
                            >
                              ปฏิเสธ
                            </button>
                          </div>
                        </div>
                        );
                      })}
                  </div>
                )}
                {sbFriendsError && (
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-[#B42318]">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{sbFriendsError}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void loadCloudFriendships()}
                      className="px-3 py-1 rounded-full bg-white border border-red-300 text-[11px] font-bold hover:bg-red-100 cursor-pointer shrink-0"
                    >
                      ลองโหลดใหม่
                    </button>
                  </div>
                )}

                <div className="pt-2 border-t border-[#F0DCE1] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#1B4332] tabular-nums">
                      เพื่อนที่เชื่อมต่อแล้ว ({acceptedCloudFriends.length})
                    </p>
                    <button
                      type="button"
                      disabled={sbFriendsLoading}
                      onClick={() => void loadCloudFriendships()}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9C761C] hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${sbFriendsLoading ? 'animate-spin' : ''}`} />
                      <span>รีเฟรช</span>
                    </button>
                  </div>

                  {sbFriendsLoading && acceptedCloudFriends.length === 0 ? (
                    <p className="text-xs text-[#6B8075] py-2">กำลังโหลดรายชื่อเพื่อนจากระบบคลาวด์...</p>
                  ) : acceptedCloudFriends.length === 0 ? (
                    <p className="text-xs text-[#6B8075] py-2">
                      ยังไม่มีเพื่อนที่ยืนยันแล้วในบัญชีนี้ (สามารถค้นหาและส่งคำขอเป็นเพื่อนด้านบนได้ค่ะ)
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {acceptedCloudFriends.map((friend) => (
                        <div
                          key={friend.peerId}
                          className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#FFFDFD] border border-[#EED8DC] relative"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenFriendTarget({
                                isOwner: false,
                                authorId: friend.peerId,
                                authorName: friend.displayName,
                                authorAvatar: 'nene',
                                authorAvatarUrl: friend.avatarUrl ?? undefined,
                              })
                            }
                            className="flex items-center gap-2.5 min-w-0 text-left flex-1 cursor-pointer group"
                          >
                            <div className="w-11 h-11 rounded-2xl overflow-hidden bg-[#FDF2F4] border border-[#D4AF37]/60 shrink-0 flex items-center justify-center text-sm font-extrabold text-[#1B4332]">
                              {friend.avatarUrl ? (
                                <img
                                  src={friend.avatarUrl}
                                  alt={friend.displayName}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                friend.displayName.slice(0, 1).toUpperCase()
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-extrabold text-[#1B4332] group-hover:underline truncate">
                                {friend.displayName}
                              </p>
                              {friend.username && (
                                <p className="text-[11px] text-[#6B8075] truncate">@{friend.username}</p>
                              )}
                            </div>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0 relative">
                            <button
                              type="button"
                              onClick={() => onNavigateRoute('chat')}
                              aria-label={`ส่งข้อความถึง ${friend.displayName}`}
                              className="min-w-[34px] min-h-[34px] rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#EED0D6] flex items-center justify-center cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5 text-[#C49B33]" />
                            </button>
                            <button
                              type="button"
                              aria-label={`จัดการเพื่อน ${friend.displayName}`}
                              aria-expanded={cloudFriendMenuId === friend.peerId}
                              onClick={() =>
                                setCloudFriendMenuId((prev) =>
                                  prev === friend.peerId ? null : friend.peerId
                                )
                              }
                              className="min-w-[34px] min-h-[34px] rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#EED0D6] flex items-center justify-center cursor-pointer"
                            >
                              <MoreHorizontal className="w-4 h-4 text-[#5C7468]" />
                            </button>
                            {cloudFriendMenuId === friend.peerId && (
                              <div
                                role="menu"
                                className="absolute right-0 top-full mt-1.5 w-40 rounded-2xl bg-white border border-[#EED0D6] shadow-[0_14px_30px_-10px_rgba(27,67,50,0.22)] p-1.5 z-30 space-y-0.5"
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setCloudFriendMenuId(null);
                                    handleRequestFriendAction(
                                      'unfriend',
                                      friend.displayName,
                                      friend.peerId,
                                      friend.row
                                    );
                                  }}
                                  className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-bold text-[#1B4332] hover:bg-[#FDF2F4] flex items-center gap-2 cursor-pointer"
                                >
                                  <UserMinus className="w-3.5 h-3.5 text-[#C49B33]" />
                                  <span>เลิกเป็นเพื่อน</span>
                                </button>
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setCloudFriendMenuId(null);
                                    handleRequestFriendAction(
                                      'block',
                                      friend.displayName,
                                      friend.peerId,
                                      friend.row
                                    );
                                  }}
                                  className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-bold text-[#B42318] hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>บล็อก</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}

            <ProfileFriendsTab
              people={visibleFriendsList}
              friendStatuses={friendStatuses}
              onToggleFriend={handleToggleFriendStatus}
              onOpenPersonProfile={handleOpenFriendTarget}
              onMessagePerson={() => onNavigateRoute('chat')}
              onUnfriendPerson={(name, uid) => handleRequestFriendAction('unfriend', name, uid)}
              onBlockPerson={(name, uid) => handleRequestFriendAction('block', name, uid)}
              busyKey={sbFriendBusyId}
              sectionTitle="สมาชิกชุมชนที่แนะนำ"
              sectionSubtitle={`รายชื่อตัวอย่างสำหรับสำรวจชุมชน · แตะเพื่อดูโปรไฟล์`}
            />
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 4: SMART PHOTO GALLERY & AUTO-ALBUMS ("รูปภาพ")               */}
        {/* ================================================================ */}
        {activeTab === 'photos' && (
          <section aria-label="คลังรูปภาพและอัลบั้มอัตโนมัติ" className="space-y-5">
            {activeAlbum && activeAlbumCommentPost ? (
              <div className="bg-white/95 rounded-[24px] p-4 sm:p-5 border border-[#EED8DC] shadow-xs space-y-4">
                {/* Album Detail Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#F4E2E6]">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAlbumId(null);
                        setAlbumCommentsOpen(false);
                      }}
                      aria-label="กลับไปยังรายการอัลบั้มทั้งหมด"
                      className="min-w-[38px] min-h-[38px] rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/45 flex items-center justify-center text-[#1B4332] cursor-pointer shrink-0"
                    >
                      <ArrowLeft className="w-4.5 h-4.5" />
                    </button>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base sm:text-lg font-extrabold text-[#1B4332]">
                          {activeAlbum.title}
                        </h3>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FDF2F4] border border-[#D4AF37]/50 text-[10.5px] font-bold text-[#8C6A1B]">
                          {renderPrivacyBadgeIcon(activeAlbum.privacy)}
                          <span>
                            {activeAlbum.kind === 'uploads'
                              ? 'สิทธิ์ตามโพสต์ต้นทาง'
                              : getPrivacyThaiLabel(activeAlbum.privacy)}
                          </span>
                        </span>
                      </div>
                      <p className="text-xs text-[#4C6B5D] mt-0.5">{activeAlbum.description}</p>
                      <p className="text-[11px] font-semibold text-[#6B8075] mt-0.5 tabular-nums">
                        ทั้งหมด {activeAlbum.photos.length} รูปภาพ
                      </p>
                    </div>
                  </div>

                  {canEditOwnerProfile && (
                    <button
                      type="button"
                      onClick={() => albumAddPhotosInputRef.current?.click()}
                      disabled={isUploadingPhotos}
                      className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#C39B28] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer shrink-0"
                    >
                      <ImagePlus className="w-4 h-4" />
                      <span>
                        {isUploadingPhotos ? 'กำลังเพิ่มรูป...' : 'เพิ่มรูปภาพเข้าอัลบั้ม'}
                      </span>
                    </button>
                  )}
                </div>

                {/* Album Photos Grid */}
                {activeAlbum.photos.length === 0 ? (
                  <div className="py-10 px-4 rounded-2xl bg-[#FDF2F4] border border-dashed border-[#D4AF37]/60 text-center space-y-2">
                    <ImageIcon className="w-9 h-9 text-[#C49B33] mx-auto" />
                    <p className="text-sm font-bold text-[#1B4332]">
                      ยังไม่มีรูปภาพที่มองเห็นได้ในอัลบั้มนี้
                    </p>
                    <p className="text-xs text-[#4C6B5D]">
                      {canEditOwnerProfile
                        ? 'แตะปุ่ม “เพิ่มรูปภาพเข้าอัลบั้ม” หรือโพสต์รูปภาพใหม่บนหน้าฟีดเพื่อสะสมในอัลบั้มอัตโนมัติ'
                        : 'รูปภาพบางส่วนอาจถูกจำกัดสิทธิ์ความเป็นส่วนตัวโดยเจ้าของบัญชี'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {activeAlbum.photos.map((photo, idx) => (
                      <div
                        key={photo.id}
                        className="group relative rounded-2xl overflow-hidden border border-[#EED8DC] bg-[#FAF0F2] flex flex-col"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxState({
                              photos: activeAlbum.photos,
                              index: idx,
                              albumTitle: activeAlbum.title,
                            })
                          }
                          className="relative aspect-square w-full overflow-hidden cursor-pointer block"
                        >
                          <img
                            src={photo.url}
                            alt={photo.caption || photo.fileName || `รูปภาพที่ ${idx + 1}`}
                            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300 block"
                          />
                          <span
                            title={`สิทธิ์การมองเห็น: ${getPrivacyThaiLabel(photo.privacy)}`}
                            className="absolute bottom-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#1B4332]/85 text-[#F5DC8E] text-[10px] font-bold backdrop-blur-xs"
                          >
                            {renderPrivacyBadgeIcon(photo.privacy, 'w-2.5 h-2.5')}
                            <span>{getPrivacyThaiLabel(photo.privacy)}</span>
                          </span>
                        </button>

                        {canEditOwnerProfile && (
                          <button
                            type="button"
                            onClick={() => handleDeletePhotoFromAlbum(photo)}
                            aria-label="ลบรูปภาพออกจากอัลบั้ม"
                            title="ลบรูปภาพออกจากอัลบั้ม"
                            className="absolute top-2 right-2 w-7 h-7 rounded-full bg-[#1B4332]/90 hover:bg-[#B42318] text-white border border-[#D4AF37]/80 flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <div className="px-2.5 py-1.5 bg-white text-[10.5px] text-[#5C7468] flex items-center justify-between gap-1 tabular-nums">
                          <span className="truncate">
                            {formatThaiRelativeTime(photo.createdAt, nowMs)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Album-Level Engagement Bar */}
                {isViewingOwnProfile && (
                  <div className="pt-3 border-t border-[#F4E2E6] space-y-2.5">
                    {(activeAlbum.engagement.likesCount > 0 ||
                      countAllComments(activeAlbum.engagement.comments) > 0 ||
                      activeAlbum.engagement.sharesCount > 0) && (
                      <div className="flex items-center justify-between text-xs text-[#4C6B5D]">
                        <ReactionSummaryPill
                          count={activeAlbum.engagement.likesCount}
                          likedByMe={activeAlbum.engagement.likedByMe}
                          myReaction={activeAlbum.engagement.myReaction}
                          size="post"
                        />
                        <div className="flex items-center gap-3 tabular-nums font-medium">
                          {countAllComments(activeAlbum.engagement.comments) > 0 && (
                            <button
                              type="button"
                              onClick={() => setAlbumCommentsOpen((prev) => !prev)}
                              className="hover:underline cursor-pointer"
                            >
                              {countAllComments(activeAlbum.engagement.comments)} ความคิดเห็น
                            </button>
                          )}
                          {activeAlbum.engagement.sharesCount > 0 && (
                            <span>{activeAlbum.engagement.sharesCount} แชร์</span>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F6E6EA]">
                      <ReactionTriggerButton
                        variant="post"
                        likedByMe={activeAlbum.engagement.likedByMe}
                        myReaction={activeAlbum.engagement.myReaction}
                        likesCount={activeAlbum.engagement.likesCount}
                        showCount={false}
                        onQuickToggle={() => handleToggleAlbumReaction(activeAlbum)}
                        onSelectReaction={(kind) => handleToggleAlbumReaction(activeAlbum, kind)}
                      />

                      <button
                        type="button"
                        onClick={() => setAlbumCommentsOpen((prev) => !prev)}
                        className={`min-h-[40px] px-3 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                          albumCommentsOpen
                            ? 'bg-[#FDF2F4] text-[#1B4332]'
                            : 'text-[#1B4332] hover:bg-[#FDF2F4]'
                        }`}
                      >
                        <MessageCircle className="w-5 h-5 text-[#C49B33]" />
                        <span>ความคิดเห็น</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setShareLabel({
                            title: `อัลบั้ม “${activeAlbum.title}”`,
                            onConfirm: (dest) => {
                              updateAlbumEngagement(activeAlbum, (eng) => ({
                                ...eng,
                                sharesCount: eng.sharesCount + 1,
                              }));
                              showNotice(`แชร์อัลบั้ม “${activeAlbum.title}” ไปยัง${dest}แล้ว`);
                            },
                          })
                        }
                        className="min-h-[40px] px-3 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1B4332] hover:bg-[#FDF2F4] transition-colors cursor-pointer"
                      >
                        <Share2 className="w-5 h-5 text-[#C49B33]" />
                        <span>แชร์</span>
                      </button>
                    </div>

                    {albumCommentsOpen && (
                      <FeedCommentSection
                        post={activeAlbumCommentPost}
                        user={syncedCommentUser}
                        currentUserId={currentUserId}
                        nowMs={nowMs}
                        onAddComment={(_, payload) => handleAddAlbumComment(activeAlbum, payload)}
                        onReactComment={(_, cId, pId, kind) =>
                          handleReactAlbumComment(activeAlbum, cId, pId, kind)
                        }
                        onPinComment={(_, cId, pId) => handlePinAlbumComment(activeAlbum, cId, pId)}
                        onDeleteComment={(_, cId, pId) =>
                          handleDeleteAlbumComment(activeAlbum, cId, pId)
                        }
                        onEditComment={(_, cId, pId, nextText) =>
                          handleEditAlbumComment(activeAlbum, cId, pId, nextText)
                        }
                        onCopyComment={(text) =>
                          copyTextWithNotice(text, 'คัดลอกข้อความความคิดเห็นแล้ว')
                        }
                      />
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* SECTION 1: อัลบั้ม (Auto-Albums + Custom Albums) */}
                <div className="bg-white/95 rounded-[24px] p-4 sm:p-5 border border-[#EED8DC] shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-[#1B4332]">
                        อัลบั้ม (Albums)
                      </h3>
                      <p className="text-xs text-[#4C6B5D]">
                        จัดกลุ่มอัตโนมัติตามประเภท และรองรับการสร้างอัลบั้มใหม่พร้อมตั้งค่าความเป็นส่วนตัว
                      </p>
                    </div>

                    {canEditOwnerProfile && (
                      <button
                        type="button"
                        onClick={() => setCreateAlbumOpen(true)}
                        className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#C39B28] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <FolderPlus className="w-4 h-4" />
                        <span>สร้างอัลบั้มใหม่</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
                    {visibleAlbums.map((album) => {
                      const coverPhoto = album.photos[0];
                      return (
                        <button
                          key={album.id}
                          type="button"
                          onClick={() => setSelectedAlbumId(album.id)}
                          className="group text-left rounded-2xl overflow-hidden border border-[#EED8DC] hover:border-[#D4AF37] bg-[#FDF2F4] transition-all shadow-2xs hover:shadow-md cursor-pointer flex flex-col"
                        >
                          <div className="relative aspect-[4/3] w-full bg-[#F7E5EA] overflow-hidden flex items-center justify-center">
                            {coverPhoto ? (
                              <img
                                src={coverPhoto.url}
                                alt={album.title}
                                className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300 block"
                              />
                            ) : album.kind === 'profile' ? (
                              <FeedPersonAvatar
                                variant={activeProfileAvatarVariant}
                                name={activeProfileName}
                                sizeClass="w-16 h-16"
                              />
                            ) : album.kind === 'cover' ? (
                              <div className="w-full h-full">
                                <FeedPostSceneArtwork scene={activeProfileCoverScene} />
                              </div>
                            ) : (
                              <div className="flex flex-col items-center gap-1 text-[#A6842D]">
                                <Images className="w-8 h-8 opacity-75" />
                                <span className="text-[11px] font-semibold">ยังไม่มีรูปภาพ</span>
                              </div>
                            )}

                            <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#1B4332]/85 text-[#F5DC8E] text-[10px] font-bold backdrop-blur-xs">
                              {renderPrivacyBadgeIcon(album.privacy, 'w-2.5 h-2.5')}
                              <span>
                                {album.kind === 'uploads'
                                  ? 'ตามโพสต์'
                                  : getPrivacyThaiLabel(album.privacy)}
                              </span>
                            </span>

                            <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/60 text-white text-[10.5px] font-bold tabular-nums">
                              {album.photos.length} รูป
                            </span>
                          </div>

                          <div className="p-2.5 bg-white flex-1">
                            <p className="text-xs sm:text-[13px] font-extrabold text-[#1B4332] line-clamp-1">
                              {album.title}
                            </p>
                            <p className="text-[11px] text-[#5C7468] mt-0.5">
                              {album.kind === 'custom' ? 'อัลบั้มที่สร้างเอง' : 'อัลบั้มอัตโนมัติ'}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* SECTION 2: รูปภาพทั้งหมด (All Photos sorted newest first) */}
                <div className="bg-white/95 rounded-[24px] p-4 sm:p-5 border border-[#EED8DC] shadow-xs space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-[#1B4332]">
                        รูปภาพทั้งหมด (All Photos)
                      </h3>
                      <p className="text-xs text-[#4C6B5D]">
                        เรียงลำดับจากรูปภาพล่าสุดลงไป พร้อมบังคับใช้สิทธิ์การมองเห็นตามโพสต์และอัลบั้มต้นทาง
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#FDF2F4] border border-[#D4AF37]/50 text-xs font-bold text-[#1B4332] tabular-nums shrink-0">
                      {allVisiblePhotos.length + creatorScenePosts.length} รูป
                    </span>
                  </div>

                  {allVisiblePhotos.length === 0 && creatorScenePosts.length === 0 ? (
                    <div className="py-10 px-4 rounded-2xl bg-[#FDF2F4] border border-dashed border-[#D4AF37]/60 text-center space-y-2">
                      <ImageIcon className="w-9 h-9 text-[#C49B33] mx-auto" />
                      <p className="text-sm font-bold text-[#1B4332]">
                        ยังไม่มีรูปภาพที่แสดงในมุมมองนี้
                      </p>
                      <p className="text-xs text-[#4C6B5D]">
                        เมื่อโพสต์รูปภาพบนหน้าฟีดหรือเพิ่มรูปลงอัลบั้ม รูปทั้งหมดจะถูกรวบรวมมาแสดงที่นี่อัตโนมัติ
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                      {allVisiblePhotos.map((photo, idx) => (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() =>
                            setLightboxState({
                              photos: allVisiblePhotos,
                              index: idx,
                              albumTitle: 'รูปภาพทั้งหมด',
                            })
                          }
                          className="group relative aspect-square rounded-xl overflow-hidden border border-[#EED8DC] bg-[#FAF0F2] cursor-pointer block"
                        >
                          <img
                            src={photo.url}
                            alt={photo.caption || `รูปภาพที่ ${idx + 1}`}
                            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300 block"
                          />
                          <span
                            title={`สิทธิ์การมองเห็น: ${getPrivacyThaiLabel(photo.privacy)}`}
                            className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#1B4332]/82 text-[#F5DC8E] flex items-center justify-center backdrop-blur-xs"
                          >
                            {renderPrivacyBadgeIcon(photo.privacy, 'w-3 h-3')}
                          </span>
                        </button>
                      ))}
                      {creatorScenePosts.map((post) => (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() => setActiveVideoViewer({ postId: post.id, mediaIndex: 0 })}
                          className="group relative aspect-square rounded-xl overflow-hidden border border-[#EED8DC] bg-[#FAF0F2] cursor-pointer block"
                        >
                          <FeedPostSceneArtwork scene={post.mediaScene!} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        )}

        {/* ================================================================ */}
        {/* TAB 5: FACEBOOK VIDEOS & POPCLIPS ("วิดีโอ")                      */}
        {/* ================================================================ */}
        {activeTab === 'videos' && (
          <section
            aria-label={`วิดีโอของ ${activeProfileName}`}
            className="bg-white/95 rounded-[24px] p-4 sm:p-5 border border-[#EED8DC] shadow-[0_12px_30px_-16px_rgba(27,67,50,0.16)] space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-extrabold text-[#1B4332]">วิดีโอ & PopClips</h3>
                <p className="text-xs text-[#4C6B5D]">
                  รวมวิดีโอทั้งหมดที่แชร์บนโปรไฟล์และหน้าฟีดหลัก แตะเพื่อรับชมแบบเต็มจอ
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#FDF2F4] border border-[#D4AF37]/55 text-xs font-bold text-[#1B4332] tabular-nums">
                {profileVideoPosts.length} วิดีโอ
              </span>
            </div>

            {profileVideoPosts.length === 0 ? (
              <div className="py-12 px-4 rounded-2xl bg-[#FDF2F4] border border-dashed border-[#D4AF37]/60 text-center space-y-2">
                <Film className="w-9 h-9 text-[#C49B33] mx-auto" />
                <p className="text-sm font-bold text-[#1B4332]">ยังไม่มีวิดีโอบนโปรไฟล์นี้</p>
                {canEditOwnerProfile && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('posts')}
                    className="mt-1 min-h-[38px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#C39B28] text-white text-xs font-bold cursor-pointer"
                  >
                    อัปโหลดวิดีโอแรกของคุณ
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {profileVideoPosts.map((post) => {
                  const firstVideo = post.media?.find((m) => m.kind === 'video');
                  const videoIdx = firstVideo
                    ? Math.max(
                        0,
                        (post.media ?? []).findIndex((m) => m.id === firstVideo.id)
                      )
                    : 0;
                  return (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => setActiveVideoViewer({ postId: post.id, mediaIndex: videoIdx })}
                      className="group text-left rounded-2xl overflow-hidden border border-[#EED8DC] hover:border-[#D4AF37] bg-[#FFFDFD] transition-all shadow-2xs hover:shadow-md cursor-pointer flex flex-col"
                    >
                      <div className="relative aspect-[16/10] w-full bg-[#1B4332]/10 overflow-hidden">
                        {firstVideo ? (
                          <video
                            src={firstVideo.url}
                            poster={firstVideo.posterUrl}
                            className="w-full h-full object-cover block"
                            muted
                            playsInline
                          />
                        ) : post.mediaScene ? (
                          <FeedPostSceneArtwork scene={post.mediaScene} />
                        ) : null}
                        <span className="absolute inset-0 bg-black/20 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                          <span className="w-12 h-12 rounded-full bg-[#1B4332]/90 border-2 border-[#D4AF37] text-[#F5DC8E] flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                            <Play className="w-5 h-5 fill-current ml-0.5" />
                          </span>
                        </span>
                        {post.videoDuration && (
                          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10.5px] font-bold tabular-nums">
                            {post.videoDuration}
                          </span>
                        )}
                      </div>
                      <div className="p-3 space-y-1">
                        <p className="text-xs sm:text-sm font-bold text-[#1B4332] line-clamp-2">
                          {post.content || 'วิดีโอ PopClips'}
                        </p>
                        <p className="text-[11px] font-medium text-[#5C7468] tabular-nums">
                          {formatThaiRelativeTime(post.createdAt, nowMs, post.timeAgo)} · ถูกใจ{' '}
                          {post.likesCount}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ================================================================ */}
        {/* TAB 6: ARCHIVE POSTS ("คลัง (Archive)") — OWNER ONLY              */}
        {/* ================================================================ */}
        {activeTab === 'archive' && canEditOwnerProfile && (
          <section aria-label="คลังโพสต์ที่จัดเก็บไว้" className="space-y-4">
            <div className="bg-white/95 rounded-[24px] p-4 sm:p-5 border border-[#EED8DC] shadow-xs flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-[#FDF2F4] border border-[#D4AF37]/60 flex items-center justify-center text-[#1B4332] shrink-0">
                <Archive className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-base font-extrabold text-[#1B4332]">คลังโพสต์ (Archive)</h3>
                <p className="text-xs text-[#4C6B5D] mt-0.5 leading-relaxed">
                  โพสต์ที่ย้ายมาเก็บไว้ที่นี่จะถูกซ่อนจากหน้าฟีดหลักและหน้าโปรไฟล์สาธารณะ
                  มีเพียงคุณเท่านั้นที่เห็น และสามารถกด “กู้คืนสู่โปรไฟล์” ได้ทุกเมื่อ
                </p>
              </div>
            </div>

            {archivedPosts.length === 0 ? (
              <div className="bg-white/95 rounded-[24px] p-10 text-center border border-dashed border-[#D4AF37]/60 space-y-2">
                <Archive className="w-9 h-9 text-[#C49B33] mx-auto" />
                <p className="text-sm font-bold text-[#1B4332]">ยังไม่มีโพสต์ในคลัง (Archive)</p>
                <p className="text-xs text-[#4C6B5D]">
                  คุณสามารถเลือก “ย้ายไปที่คลัง” ได้จากเมนูจุดสามจุด (•••) → ตัวเลือกเพิ่มเติม
                  บนโพสต์ของคุณ
                </p>
              </div>
            ) : (
              archivedPosts.map(({ post, archivedAt }) => (
                <article
                  key={post.id}
                  className="bg-white/95 rounded-[24px] p-4 sm:p-5 border border-[#D4AF37]/55 shadow-xs space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-[#F4E2E6]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {latestProfilePhotoUrl ? (
                        <img
                          src={latestProfilePhotoUrl}
                          alt={effectiveUser.displayName}
                          className="w-10 h-10 rounded-full object-cover object-top border border-[#D4AF37]/60 shrink-0 block"
                        />
                      ) : (
                        <FeedPersonAvatar
                          variant="ramida"
                          name={effectiveUser.displayName}
                          sizeClass="w-10 h-10"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#1B4332] truncate">
                          {effectiveUser.displayName}
                        </p>
                        <p className="text-[11px] text-[#5C7468] tabular-nums">
                          โพสต์เมื่อ {formatThaiRelativeTime(post.createdAt, nowMs, post.timeAgo)}
                          {post.location && post.location.trim().length > 0
                            ? ` • ${post.location}`
                            : ''}
                          {' · '}เก็บลงคลัง {formatThaiRelativeTime(archivedAt, nowMs)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleRestoreArchivedPost(post.id)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-[#1B4332] hover:bg-[#143527] text-[#F5DC8E] border border-[#D4AF37]/80 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ArchiveRestore className="w-3.5 h-3.5" />
                        <span>กู้คืนสู่โปรไฟล์</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleTrashArchivedPost(post.id)}
                        aria-label="ลบโพสต์นี้ออกจากคลังถาวร"
                        title="ลบโพสต์ถาวร"
                        className="min-w-[38px] min-h-[38px] rounded-xl bg-[#FEF3F2] hover:bg-[#FEE4E2] border border-[#FECDCA] text-[#B42318] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {post.content && (
                    <p className="text-sm text-[#1B4332] whitespace-pre-line leading-relaxed">
                      {post.content}
                    </p>
                  )}

                  {post.media && post.media.length > 0 && (
                    <FeedMediaGallery
                      postId={post.id}
                      media={post.media}
                      authorName={effectiveUser.displayName}
                      isAiGenerated={post.isAiGenerated}
                      musicTrack={post.musicTrack}
                      audioMix={post.audioMix}
                      photoMotion={post.photoMotion}
                      onOpenVideoViewer={(idx) =>
                        setActiveVideoViewer({ postId: post.id, mediaIndex: idx })
                      }
                    />
                  )}

                  <p className="text-[11px] font-medium text-[#5C7468] tabular-nums">
                    ถูกใจ {post.likesCount} · ความคิดเห็น {countAllComments(post.comments)} · แชร์{' '}
                    {post.sharesCount}
                  </p>
                </article>
              ))
            )}
          </section>
        )}
      </main>

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-[86px] lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-[#1B4332] text-[#F6DE95] border border-[#D4AF37] text-xs sm:text-sm font-bold shadow-xl flex items-center gap-2 max-w-[92vw]"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span className="truncate">{toastMsg}</span>
        </div>
      )}

      {/* FACEBOOK EDIT PROFILE MODAL */}
      <ProfileEditModal
        open={editProfileOpen}
        displayName={effectiveUser.displayName}
        avatarUrl={latestProfilePhotoUrl}
        coverUrl={latestCoverPhotoUrl}
        intro={ownerIntro}
        onClose={() => setEditProfileOpen(false)}
        onSave={handleSaveOwnerIntro}
        onPickAvatar={() => profileAvatarInputRef.current?.click()}
        onPickCover={() => coverPhotoInputRef.current?.click()}
      />

      {/* CREATE CUSTOM ALBUM MODAL */}
      {createAlbumOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="สร้างอัลบั้มรูปภาพใหม่"
          onClick={() => setCreateAlbumOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateCustomAlbum}
            className="w-full max-w-md max-h-[88dvh] overflow-y-auto bg-[#FFFDFD] rounded-3xl p-5 border-2 border-[#D4AF37]/70 shadow-2xl space-y-3.5"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[#F1DCE1]">
              <h3 className="text-base font-bold text-[#1B4332]">สร้างอัลบั้มใหม่</h3>
              <button
                type="button"
                onClick={() => setCreateAlbumOpen(false)}
                aria-label="ปิดหน้าต่างสร้างอัลบั้ม"
                className="min-w-[36px] min-h-[36px] rounded-full hover:bg-[#FDF2F4] flex items-center justify-center text-[#1B4332] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1B4332] mb-1">ชื่ออัลบั้ม</label>
              <input
                type="text"
                required
                value={newAlbumTitle}
                onChange={(e) => setNewAlbumTitle(e.target.value)}
                placeholder="เช่น ทริปเชียงใหม่ 2026, คาเฟ่โปรด..."
                className="w-full px-3 py-2 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1B4332] mb-1">
                คำอธิบายอัลบั้ม (ไม่บังคับ)
              </label>
              <textarea
                rows={2}
                value={newAlbumDesc}
                onChange={(e) => setNewAlbumDesc(e.target.value)}
                placeholder="เล่าเรื่องราวของอัลบั้มนี้..."
                className="w-full p-3 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] text-xs sm:text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37] resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1B4332] mb-1.5">
                ความเป็นส่วนตัวของอัลบั้ม
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { value: 'public', label: 'สาธารณะ', icon: <Globe className="w-3.5 h-3.5" /> },
                    {
                      value: 'followers',
                      label: 'เฉพาะเพื่อน',
                      icon: <Users className="w-3.5 h-3.5" />,
                    },
                    { value: 'only-me', label: 'เฉพาะฉัน', icon: <Lock className="w-3.5 h-3.5" /> },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setNewAlbumPrivacy(opt.value)}
                    className={`min-h-[40px] px-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 border transition-colors cursor-pointer ${
                      newAlbumPrivacy === opt.value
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

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#1B4332]">
                  เพิ่มรูปภาพเริ่มต้น ({newAlbumDraftPhotos.length})
                </span>
                <button
                  type="button"
                  onClick={() => newAlbumPhotosInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/60 text-[11px] font-bold text-[#1B4332] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#C49B33]" />
                  <span>เลือกรูปภาพ</span>
                </button>
              </div>

              {newAlbumDraftPhotos.length > 0 && (
                <div className="grid grid-cols-4 gap-2">
                  {newAlbumDraftPhotos.map((p) => (
                    <div
                      key={p.id}
                      className="relative aspect-square rounded-xl overflow-hidden border border-[#D4AF37]/60"
                    >
                      <img src={p.url} alt="" className="w-full h-full object-cover block" />
                      <button
                        type="button"
                        onClick={() =>
                          setNewAlbumDraftPhotos((prev) => prev.filter((item) => item.id !== p.id))
                        }
                        aria-label="ลบรูปภาพนี้"
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#1B4332]/90 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#F1DCE1]">
              <button
                type="button"
                onClick={() => setCreateAlbumOpen(false)}
                className="min-h-[42px] px-4 rounded-xl bg-[#FDF2F4] text-xs font-bold text-[#1B4332] cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={!newAlbumTitle.trim() || isUploadingPhotos}
                className="min-h-[42px] px-5 rounded-xl bg-[#D4AF37] hover:bg-[#C39B28] disabled:opacity-50 text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                สร้างอัลบั้ม
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PHOTO LIGHTBOX VIEWER */}
      {lightboxState && lightboxState.photos[lightboxState.index] && (
        <div
          className="fixed inset-0 z-50 bg-[#0B1E16]/94 backdrop-blur-sm flex flex-col justify-between p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={lightboxState.albumTitle}
          onClick={() => setLightboxState(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between gap-2 text-white"
          >
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="px-3 py-1 rounded-full bg-white/12 border border-[#D4AF37]/60 text-xs font-bold text-[#F5DC8E] tabular-nums">
                {lightboxState.index + 1} / {lightboxState.photos.length}
              </span>
              <span className="text-xs sm:text-sm font-bold truncate">
                {lightboxState.albumTitle}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#1B4332] border border-[#D4AF37]/70 text-[11px] font-bold text-[#F5DC8E]">
                {renderPrivacyBadgeIcon(lightboxState.photos[lightboxState.index].privacy)}
                <span>
                  {getPrivacyThaiLabel(lightboxState.photos[lightboxState.index].privacy)}
                </span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => setLightboxState(null)}
              aria-label="ปิดหน้าต่างดูภาพขยาย"
              className="min-w-[40px] min-h-[40px] rounded-full bg-white/12 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex-1 min-h-0 flex items-center justify-center my-3"
          >
            {lightboxState.photos.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxState((prev) =>
                    prev
                      ? {
                          ...prev,
                          index: (prev.index - 1 + prev.photos.length) % prev.photos.length,
                        }
                      : null
                  )
                }
                aria-label="รูปก่อนหน้า"
                className="absolute left-1 sm:left-3 z-20 w-11 h-11 rounded-full bg-[#1B4332]/85 hover:bg-[#1B4332] border border-[#D4AF37] text-[#F5DC8E] flex items-center justify-center shadow-lg cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            <img
              src={lightboxState.photos[lightboxState.index].url}
              alt={lightboxState.photos[lightboxState.index].caption || 'รูปภาพขยาย'}
              className="max-w-full max-h-[72dvh] rounded-2xl border border-[#D4AF37]/45 object-contain shadow-2xl"
            />

            {lightboxState.photos.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxState((prev) =>
                    prev ? { ...prev, index: (prev.index + 1) % prev.photos.length } : null
                  )
                }
                aria-label="รูปถัดไป"
                className="absolute right-1 sm:right-3 z-20 w-11 h-11 rounded-full bg-[#1B4332]/85 hover:bg-[#1B4332] border border-[#D4AF37] text-[#F5DC8E] flex items-center justify-center shadow-lg cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="text-center text-xs text-white/85 space-y-1"
          >
            {lightboxState.photos[lightboxState.index].caption && (
              <p className="max-w-xl mx-auto line-clamp-2 font-medium">
                {lightboxState.photos[lightboxState.index].caption}
              </p>
            )}
            <p className="text-[11px] text-[#F5DC8E]/90 tabular-nums">
              {formatThaiRelativeTime(lightboxState.photos[lightboxState.index].createdAt, nowMs)}
            </p>
          </div>
        </div>
      )}

      {/* FACEBOOK-STYLE FULL-SCREEN VIDEO POST VIEWER INSIDE PROFILE */}
      {(() => {
        const activeVideoPost = activeVideoViewer
          ? posts.find((p) => p.id === activeVideoViewer.postId) ??
            archivedPosts.find((a) => a.post.id === activeVideoViewer.postId)?.post ??
            null
          : null;
        if (!activeVideoPost || !activeVideoViewer) return null;
        const viewerIsOwner = isOwnPost(activeVideoPost);

        const isVideoPost = (p: FeedPost) =>
          Boolean(p.media?.some((m) => m.kind === 'video') || p.mediaType === 'video');
        const hasViewerVisual = (p: FeedPost) =>
          Boolean((p.media && p.media.length > 0) || p.uploadedMediaUrl || p.mediaScene);
        const profileReelPosts = [
          ...posts.filter((p) => isVideoPost(p)),
          ...posts.filter((p) => !isVideoPost(p) && hasViewerVisual(p)),
        ].filter((p, idx, arr) => arr.findIndex((x) => x.id === p.id) === idx);
        if (!profileReelPosts.some((p) => p.id === activeVideoPost.id)) {
          profileReelPosts.unshift(activeVideoPost);
        }

        return (
          <FeedVideoViewerModal
            key="profile-video-viewer"
            post={activeVideoPost}
            initialMediaIndex={activeVideoViewer.mediaIndex}
            reelPosts={profileReelPosts}
            onSelectReelPost={(nextPostId) =>
              setActiveVideoViewer({ postId: nextPostId, mediaIndex: 0 })
            }
            resolveAuthorDisplay={(targetPost) => {
              const own = isOwnPost(targetPost);
              return {
                name: own ? effectiveUser.displayName : targetPost.authorName,
                avatarUrl: own
                  ? latestProfilePhotoUrl ?? effectiveUser.avatarUrl
                  : targetPost.authorAvatarUrl,
              };
            }}
            user={syncedCommentUser}
            currentUserId={currentUserId}
            isOwner={viewerIsOwner}
            displayAuthorName={viewerIsOwner ? effectiveUser.displayName : activeVideoPost.authorName}
            displayAuthorAvatarUrl={
              viewerIsOwner
                ? latestProfilePhotoUrl ?? effectiveUser.avatarUrl
                : activeVideoPost.authorAvatarUrl
            }
            nowMs={nowMs}
            isOverlayOpen={Boolean(activeOptionsPost || shareLabel)}
            onClose={() => setActiveVideoViewer(null)}
            onToggleLike={handleTogglePostLike}
            onToggleFollow={(postId) => {
              const targetPost = posts.find((p) => p.id === postId);
              if (!targetPost || isOwnPost(targetPost)) return;
              const displayTargetName = targetPost.authorName;
              const nextFollow = !targetPost.isFollowing;
              setFollowedCreators((prev) => {
                const next = { ...prev, [displayTargetName]: nextFollow };
                try {
                  window.localStorage.setItem(
                    `unisociety_followed_creators_v1:${currentUserId}`,
                    JSON.stringify(next)
                  );
                } catch {
                  // Ignore storage quota restrictions safely
                }
                return next;
              });
              setPosts((prev) =>
                prev.map((p) => {
                  if (isOwnPost(p)) return p;
                  const isSameCreator =
                    p.id === postId ||
                    (Boolean(targetPost.authorId) && p.authorId === targetPost.authorId) ||
                    (!targetPost.authorId && !p.authorId && p.authorName === targetPost.authorName);
                  return isSameCreator ? { ...p, isFollowing: nextFollow } : p;
                })
              );
              showNotice(
                nextFollow
                  ? `เริ่มติดตาม ${displayTargetName} แล้ว`
                  : `เลิกติดตาม ${displayTargetName} แล้ว`
              );
            }}
            onToggleSave={(postId) => {
              setPosts((prev) =>
                prev.map((p) => (p.id === postId ? { ...p, isSaved: !p.isSaved } : p))
              );
              showNotice('อัปเดตสถานะการบันทึกโพสต์แล้ว');
            }}
            onSharePost={(targetPost) =>
              setShareLabel({
                title: `โพสต์ของ ${targetPost.authorName}`,
                isProfileOnlyPost: targetPost.publishedToFeed === false,
                onShareToMainFeed: () => handleSharePostToMainFeed(targetPost),
                onConfirm: (dest) => {
                  setPosts((prev) =>
                    prev.map((p) =>
                      p.id === targetPost.id ? { ...p, sharesCount: p.sharesCount + 1 } : p
                    )
                  );
                  showNotice(`แชร์โพสต์ไปยัง${dest}แล้ว`);
                },
              })
            }
            onOpenPostOptions={(postId) => setOptionsModalPostId(postId)}
            onAddComment={handleAddPostComment}
            onReactComment={handleReactPostComment}
            onPinComment={handlePinPostComment}
            onDeleteComment={handleDeletePostComment}
            onEditComment={handleEditPostComment}
            onCopyComment={(text) => copyTextWithNotice(text, 'คัดลอกข้อความความคิดเห็นแล้ว')}
          />
        );
      })()}

      {/* INTERNAL SHARE MODAL */}
      {shareLabel && (
        <div
          className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShareLabel(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#FFFDFD] rounded-3xl p-5 border-2 border-[#D4AF37]/65 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[#F1DCE1]">
              <h3 className="text-base font-bold text-[#1B4332]">แชร์ภายใน PopSocial</h3>
              <button
                type="button"
                onClick={() => setShareLabel(null)}
                aria-label="ปิดหน้าต่างแชร์"
                className="min-w-[36px] min-h-[36px] rounded-full hover:bg-[#FDF2F4] flex items-center justify-center text-[#1B4332] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#3C5B4E] font-semibold">{shareLabel.title}</p>
            <div className="space-y-2">
              {shareLabel.onShareToMainFeed && (
                <button
                  type="button"
                  onClick={() => {
                    shareLabel.onShareToMainFeed?.();
                    setShareLabel(null);
                  }}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#1B4332] hover:bg-[#143326] border border-[#D4AF37] text-left cursor-pointer flex items-center gap-2.5 transition-colors"
                >
                  <span className="w-8 h-8 rounded-full bg-[#D4AF37]/20 text-[#F5DC8E] flex items-center justify-center shrink-0">
                    <Send className="w-4 h-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-extrabold text-[#F5DC8E]">
                      แชร์ไปยังหน้าฟีดหลัก (Main Feed)
                    </span>
                    <span className="block text-[11px] font-medium text-white/80">
                      {shareLabel.isProfileOnlyPost
                        ? 'เผยแพร่โพสต์จากโปรไฟล์นี้ให้ปรากฏบนหน้าฟีดหลักทันที'
                        : 'แชร์โพสต์นี้ขึ้นสู่หน้าฟีดหลัก PopSocial'}
                    </span>
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  shareLabel.onConfirm('สตอรี่ PopSocial ของคุณ');
                  setShareLabel(null);
                }}
                className="w-full min-h-[44px] px-4 rounded-2xl bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/45 text-left text-sm font-bold text-[#1B4332] cursor-pointer"
              >
                ✨ แชร์ลงสตอรี่ PopSocial
              </button>
              <button
                type="button"
                onClick={() => {
                  shareLabel.onConfirm('ห้องแชท PopChat');
                  setShareLabel(null);
                }}
                className="w-full min-h-[44px] px-4 rounded-2xl bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/45 text-left text-sm font-bold text-[#1B4332] cursor-pointer"
              >
                💬 ส่งให้เพื่อนในห้องแชท PopChat
              </button>
              <button
                type="button"
                onClick={() => {
                  shareLabel.onConfirm('คลิปบอร์ดลิงก์ PopSocial');
                  setShareLabel(null);
                }}
                className="w-full min-h-[44px] px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#C39B28] text-center text-sm font-bold text-white cursor-pointer"
              >
                คัดลอกลิงก์ PopSocial
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PROFILE / COVER PHOTO CROP & REPOSITION MODAL */}
      {cropDraft && (
        <ImageCropModal
          target={cropDraft.target}
          imageUrl={cropDraft.objectUrl}
          fileName={cropDraft.fileName}
          onCancel={handleCancelCrop}
          onConfirm={handleConfirmCrop}
        />
      )}

      {/* AUTO-BEAUTY ID PERSONAL PROFILE ENGINE OVERLAY */}
      {beautyIdModalOpen && (
        <div
          className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs overflow-y-auto flex items-start sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="ตั้งค่าฟิลเตอร์ประจำตัว (Auto-Beauty ID)"
          onClick={() => setBeautyIdModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md mx-auto sm:rounded-3xl overflow-hidden shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setBeautyIdModalOpen(false)}
              aria-label="ปิดหน้าต่างตั้งค่าฟิลเตอร์ประจำตัว"
              className="fixed sm:absolute top-3 right-3 z-30 w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 text-[#f6d87e] border border-[#f6d87e]/50 flex items-center justify-center shadow-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <AutoBeautyProfileEngine />
          </div>
        </div>
      )}

      {/* POST OPTIONS MODAL INSIDE PROFILE */}
      {activeOptionsPost && (
        <PostOptionsModal
          key={`profile-post-options-${activeOptionsPost.id}`}
          post={activeOptionsPost}
          isOwner={isOwnPost(activeOptionsPost)}
          showSavedOnly={false}
          onClose={() => setOptionsModalPostId(null)}
          onTogglePin={(postId) => {
            const target = posts.find((p) => p.id === postId);
            togglePinPost(postId);
            if (target) {
              showNotice(
                target.isPinned
                  ? 'เลิกปักหมุดโพสต์แล้ว'
                  : 'ปักหมุดโพสต์ไว้ด้านบนสุดของโปรไฟล์แล้ว'
              );
            }
          }}
          onHidePost={(targetPost) => {
            hidePost(targetPost);
            setOptionsModalPostId(null);
            if (activeVideoViewer?.postId === targetPost.id) {
              setActiveVideoViewer(null);
            }
            showNotice('ซ่อนโพสต์นี้แล้ว');
          }}
          onToggleSave={(postId) => {
            setPosts((prev) =>
              prev.map((p) => (p.id === postId ? { ...p, isSaved: !p.isSaved } : p))
            );
            showNotice('อัปเดตสถานะการบันทึกโพสต์แล้ว');
          }}
          onToggleMuteNotifications={(postId) => {
            setPosts((prev) =>
              prev.map((p) =>
                p.id === postId ? { ...p, notificationsMuted: !p.notificationsMuted } : p
              )
            );
            showNotice('อัปเดตการแจ้งเตือนของโพสต์แล้ว');
          }}
          onArchivePost={handleArchiveProfilePost}
          onMoveToTrash={handleTrashProfilePost}
          onSaveEdit={handleSaveProfilePostEdit}
          onUpdateProducts={(postId, products) => {
            setPosts((prev) =>
              prev.map((p) => (p.id === postId ? { ...p, linkedProducts: products } : p))
            );
            showNotice('อัปเดตรายการจัดการสินค้าแล้ว');
          }}
          onUpdateCommentPermission={(postId, permission: PostCommentPermission) => {
            setPosts((prev) =>
              prev.map((p) => (p.id === postId ? { ...p, commentPermission: permission } : p))
            );
            showNotice('อัปเดตสิทธิ์การแสดงความคิดเห็นแล้ว');
          }}
          onUpdatePrivacy={(postId, privacy: PostPrivacySetting) => {
            setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, privacy } : p)));
            showNotice(`เปลี่ยนความเป็นส่วนตัวโพสต์เป็น “${getPrivacyThaiLabel(privacy)}” แล้ว`);
          }}
          onCopyLink={(targetPost) =>
            copyTextWithNotice(
              `https://unisociety.app/popsocial/post/${targetPost.id}`,
              'คัดลอกลิงก์โพสต์เรียบร้อยแล้ว'
            )
          }
          onToggleSavedOnlyFilter={() => {
            onNavigateRoute('feed');
          }}
        />
      )}

      {friendActionConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="friend-action-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white border border-[#EED0D6] shadow-[0_24px_60px_-20px_rgba(27,67,50,0.45)] p-5 space-y-4">
            <div className="space-y-1.5">
              <h4
                id="friend-action-confirm-title"
                className="text-base font-extrabold text-[#1B4332]"
              >
                {friendActionConfirm.kind === 'block'
                  ? `ยืนยันการบล็อก ${friendActionConfirm.displayName}?`
                  : `ยืนยันการเลิกเป็นเพื่อนกับ ${friendActionConfirm.displayName}?`}
              </h4>
              <p className="text-xs text-[#4C6B5D] leading-relaxed">
                {friendActionConfirm.kind === 'block'
                  ? 'โพสต์ของผู้ใช้นี้จะถูกซ่อนออกจากฟีดของคุณ และสถานะความสัมพันธ์จะถูกเปลี่ยนเป็นบล็อก'
                  : 'คุณสามารถส่งคำขอเป็นเพื่อนใหม่อีกครั้งในภายหลังได้'}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={friendActionSubmitting}
                onClick={() => setFriendActionConfirm(null)}
                className="min-h-[38px] px-4 rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] text-xs font-bold text-[#1B4332] border border-[#EED0D6] cursor-pointer disabled:opacity-60"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={friendActionSubmitting}
                onClick={() => void handleConfirmFriendAction()}
                className={`min-h-[38px] px-4 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-60 ${
                  friendActionConfirm.kind === 'block'
                    ? 'bg-[#B42318] hover:bg-[#912018] text-white'
                    : 'bg-[#1B4332] hover:bg-[#133225] text-[#F5DC8E] border border-[#D4AF37]'
                }`}
              >
                {friendActionSubmitting
                  ? 'กำลังดำเนินการ...'
                  : friendActionConfirm.kind === 'block'
                    ? 'ยืนยันบล็อก'
                    : 'ยืนยันเลิกเป็นเพื่อน'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
