import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowRight,
  Bell,
  BellOff,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronRight,
  EyeOff,
  Globe,
  ImagePlus,
  Link2,
  Lock,
  MessageSquareLock,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  Users,
  Video,
  X,
} from 'lucide-react';
import type {
  FeedMediaItem,
  FeedPost,
  PostCommentPermission,
  PostPrivacySetting,
} from '../../types/feed';
import {
  MAX_MEDIA_PER_POST,
  isSupportedImageFile,
  isSupportedVideoFile,
  prepareMediaFile,
} from '../../utils/feedMediaStorage';
import { FeedPostSceneArtwork } from './FeedArtwork';
import { countAllComments } from './FeedCommentSection';
import { LocationPickerField } from './LocationPickerField';
import { AudioMixControlPanel } from './AudioMixControlPanel';
import {
  normalizeAudioMix,
  resolveEffectiveMusicDurationSec,
  storyAudioEngine,
  type AudioMixSettings,
} from '../../utils/storyMusicEngine';

type MenuView =
  | 'root'
  | 'more'
  | 'edit'
  | 'confirm-archive'
  | 'confirm-trash'
  | 'products'
  | 'comment-permission'
  | 'privacy'
  | 'manage-feed';

export interface PostEditUpdates {
  content: string;
  location: string;
  isAiGenerated: boolean;
  media: FeedMediaItem[];
  mediaScene?: FeedPost['mediaScene'];
  audioMix?: AudioMixSettings;
}

const isAudioMixChanged = (a: AudioMixSettings, b: AudioMixSettings): boolean =>
  a.musicStartSec !== b.musicStartSec ||
  a.musicDurationMode !== b.musicDurationMode ||
  (a.musicClipDurationSec ?? null) !== (b.musicClipDurationSec ?? null) ||
  a.musicVolumePct !== b.musicVolumePct ||
  a.originalVolumePct !== b.originalVolumePct ||
  a.muteOriginal !== b.muteOriginal;

interface PostOptionsModalProps {
  post: FeedPost;
  isOwner: boolean;
  showSavedOnly: boolean;
  onClose: () => void;
  onToggleSave: (postId: string) => void;
  onToggleMuteNotifications: (postId: string) => void;
  onArchivePost: (postId: string) => void;
  onMoveToTrash: (postId: string) => void;
  onSaveEdit: (postId: string, updates: PostEditUpdates) => void;
  onUpdateProducts: (postId: string, products: string[]) => void;
  onUpdateCommentPermission: (postId: string, permission: PostCommentPermission) => void;
  onUpdatePrivacy: (postId: string, privacy: PostPrivacySetting) => void;
  onCopyLink: (post: FeedPost) => void;
  onToggleSavedOnlyFilter: (savedOnly: boolean) => void;
  onTogglePin?: (postId: string) => void;
  onHidePost?: (post: FeedPost) => void;
}

const PRIVACY_OPTIONS: Array<{
  value: PostPrivacySetting;
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  {
    value: 'public',
    label: 'สาธารณะ',
    desc: 'ทุกคนใน PopSocial สามารถมองเห็นโพสต์นี้ได้',
    icon: <Globe className="w-4.5 h-4.5 text-[#C49B33]" />,
  },
  {
    value: 'followers',
    label: 'ผู้ติดตามของคุณ',
    desc: 'เฉพาะเพื่อนและผู้ติดตามของคุณใน PopSocial',
    icon: <Users className="w-4.5 h-4.5 text-[#C49B33]" />,
  },
  {
    value: 'only-me',
    label: 'เฉพาะฉัน',
    desc: 'มีเพียงคุณเท่านั้นที่เห็นโพสต์นี้',
    icon: <Lock className="w-4.5 h-4.5 text-[#C49B33]" />,
  },
];

const COMMENT_PERMISSION_OPTIONS: Array<{
  value: PostCommentPermission;
  label: string;
  desc: string;
}> = [
  {
    value: 'everyone',
    label: 'สาธารณะ (ทุกคน)',
    desc: 'ทุกคนที่เห็นโพสต์นี้สามารถแสดงความคิดเห็นได้',
  },
  {
    value: 'followers',
    label: 'ผู้ติดตามของคุณ',
    desc: 'เฉพาะผู้ที่ติดตามบัญชีของคุณเท่านั้นที่คอมเมนต์ได้',
  },
  {
    value: 'mentioned',
    label: 'เฉพาะโปรไฟล์ที่กล่าวถึง',
    desc: 'จำกัดการคอมเมนต์เฉพาะผู้ที่คุณแท็กหรือกล่าวถึง',
  },
];

export const PostOptionsModal: React.FC<PostOptionsModalProps> = ({
  post,
  isOwner,
  showSavedOnly,
  onClose,
  onToggleSave,
  onToggleMuteNotifications,
  onArchivePost,
  onMoveToTrash,
  onSaveEdit,
  onUpdateProducts,
  onUpdateCommentPermission,
  onUpdatePrivacy,
  onCopyLink,
  onToggleSavedOnlyFilter,
  onTogglePin,
  onHidePost,
}) => {
  const [view, setView] = useState<MenuView>('root');

  // Build initial editable media list from either post.media or legacy post.uploadedMediaUrl
  const getInitialMediaItems = (): FeedMediaItem[] => {
    if (post.media && post.media.length > 0) {
      return [...post.media];
    }
    if (post.uploadedMediaUrl) {
      return [
        {
          id: `${post.id}-single`,
          kind: post.mediaType === 'video' ? 'video' : 'image',
          url: post.uploadedMediaUrl,
          fileName: post.uploadedMediaFileName,
        },
      ];
    }
    return [];
  };

  // Snapshot initial values on mount so we only commit fields that actually changed
  const initialSnapshotRef = useRef({
    isPinned: Boolean(post.isPinned),
    isSaved: Boolean(post.isSaved),
    notificationsMuted: Boolean(post.notificationsMuted),
    privacy: (post.privacy ?? 'public') as PostPrivacySetting,
    commentPermission: (post.commentPermission ?? 'everyone') as PostCommentPermission,
    linkedProducts: Array.isArray(post.linkedProducts) ? [...post.linkedProducts] : [],
    showSavedOnly,
    content: post.content ?? '',
    location: post.location ?? '',
    isAiGenerated: Boolean(post.isAiGenerated),
    media: getInitialMediaItems(),
    mediaScene: post.mediaScene,
    audioMix: normalizeAudioMix(post.audioMix),
    hasMusicTrack: Boolean(post.musicTrack),
  });

  // Draft / pending state separated from modal open/close lifecycle so users can edit
  // multiple options in one session without the menu closing automatically
  const [draftPinned, setDraftPinned] = useState<boolean>(initialSnapshotRef.current.isPinned);
  const [draftSaved, setDraftSaved] = useState<boolean>(initialSnapshotRef.current.isSaved);
  const [draftNotificationsMuted, setDraftNotificationsMuted] = useState<boolean>(
    initialSnapshotRef.current.notificationsMuted
  );
  const [draftPrivacy, setDraftPrivacy] = useState<PostPrivacySetting>(
    initialSnapshotRef.current.privacy
  );
  const [draftCommentPerm, setDraftCommentPerm] = useState<PostCommentPermission>(
    initialSnapshotRef.current.commentPermission
  );
  const [draftSavedOnly, setDraftSavedOnly] = useState<boolean>(
    initialSnapshotRef.current.showSavedOnly
  );
  const [copiedLink, setCopiedLink] = useState(false);
  const [inlineStatus, setInlineStatus] = useState<string | null>(null);

  // Edit Post form draft state (text, location, AI badge, and real photo/video media)
  const [editContent, setEditContent] = useState(initialSnapshotRef.current.content);
  const [editLocation, setEditLocation] = useState(initialSnapshotRef.current.location);
  const [editAiFlag, setEditAiFlag] = useState(initialSnapshotRef.current.isAiGenerated);
  const [editMediaItems, setEditMediaItems] = useState<FeedMediaItem[]>(
    () => [...initialSnapshotRef.current.media]
  );
  const [editMediaScene, setEditMediaScene] = useState<FeedPost['mediaScene']>(
    initialSnapshotRef.current.mediaScene
  );
  const [editAudioMix, setEditAudioMix] = useState<AudioMixSettings>(
    () => ({ ...initialSnapshotRef.current.audioMix })
  );
  const [editVideoDurationSec, setEditVideoDurationSec] = useState<number | undefined>(undefined);
  const [isProcessingEditMedia, setIsProcessingEditMedia] = useState(false);
  const [editMediaNotice, setEditMediaNotice] = useState<string | null>(null);

  const replaceTargetIdRef = useRef<string | null>(null);
  const editAddMediaInputRef = useRef<HTMLInputElement | null>(null);
  const editReplaceMediaInputRef = useRef<HTMLInputElement | null>(null);
  const editCreatedBlobsRef = useRef<string[]>([]);
  const savedEditRef = useRef(false);
  const hasClosedRef = useRef(false);
  const backdropPointerDownRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Linked Products draft state (managed privately inside post options)
  const [productDraft, setProductDraft] = useState('');
  const [productsList, setProductsList] = useState<string[]>(
    () => [...initialSnapshotRef.current.linkedProducts]
  );

  // Keep latest callbacks & draft state in a ref so commitAndClose is always fresh and stable
  const latestCommitStateRef = useRef({
    postId: post.id,
    isOwner,
    draftPinned,
    draftSaved,
    draftNotificationsMuted,
    draftPrivacy,
    draftCommentPerm,
    draftSavedOnly,
    productsList,
    editContent,
    editLocation,
    editAiFlag,
    editMediaItems,
    editMediaScene,
    editAudioMix,
    isProcessingEditMedia,
    onTogglePin,
    onToggleSave,
    onToggleMuteNotifications,
    onSaveEdit,
    onUpdateProducts,
    onUpdateCommentPermission,
    onUpdatePrivacy,
    onToggleSavedOnlyFilter,
  });
  latestCommitStateRef.current = {
    postId: post.id,
    isOwner,
    draftPinned,
    draftSaved,
    draftNotificationsMuted,
    draftPrivacy,
    draftCommentPerm,
    draftSavedOnly,
    productsList,
    editContent,
    editLocation,
    editAiFlag,
    editMediaItems,
    editMediaScene,
    editAudioMix,
    isProcessingEditMedia,
    onTogglePin,
    onToggleSave,
    onToggleMuteNotifications,
    onSaveEdit,
    onUpdateProducts,
    onUpdateCommentPermission,
    onUpdatePrivacy,
    onToggleSavedOnlyFilter,
  };

  // Close immediately without committing pending edits (used after Archive / Delete / Hide)
  const closeWithoutCommit = useCallback(() => {
    if (hasClosedRef.current) return;
    hasClosedRef.current = true;
    storyAudioEngine.stop();
    setView('root');
    onCloseRef.current();
  }, []);

  // Commit all pending option/edit changes in one pass and close the modal cleanly
  const handleCloseModal = useCallback(() => {
    if (hasClosedRef.current) return;
    hasClosedRef.current = true;
    storyAudioEngine.stop();

    const init = initialSnapshotRef.current;
    const cur = latestCommitStateRef.current;

    const hasValidEditContent =
      !cur.isProcessingEditMedia &&
      (cur.editContent.trim().length > 0 ||
        cur.editMediaItems.length > 0 ||
        Boolean(cur.editMediaScene));

    const editDirty =
      cur.isOwner &&
      (cur.editContent.trim() !== init.content.trim() ||
        cur.editLocation.trim() !== init.location.trim() ||
        cur.editAiFlag !== init.isAiGenerated ||
        cur.editMediaScene !== init.mediaScene ||
        (init.hasMusicTrack && isAudioMixChanged(cur.editAudioMix, init.audioMix)) ||
        cur.editMediaItems.length !== init.media.length ||
        cur.editMediaItems.some(
          (item, idx) => item.id !== init.media[idx]?.id || item.url !== init.media[idx]?.url
        ));

    if (editDirty && hasValidEditContent) {
      savedEditRef.current = true;
      cur.onSaveEdit(cur.postId, {
        content: cur.editContent.trim(),
        location: cur.editLocation.trim(),
        isAiGenerated: cur.editAiFlag,
        media: cur.editMediaItems,
        mediaScene: cur.editMediaItems.length > 0 ? undefined : cur.editMediaScene,
        audioMix: init.hasMusicTrack ? cur.editAudioMix : undefined,
      });
    }

    if (cur.onTogglePin && cur.draftPinned !== init.isPinned) {
      cur.onTogglePin(cur.postId);
    }
    if (cur.draftSaved !== init.isSaved) {
      cur.onToggleSave(cur.postId);
    }
    if (cur.draftNotificationsMuted !== init.notificationsMuted) {
      cur.onToggleMuteNotifications(cur.postId);
    }
    if (cur.isOwner && cur.draftPrivacy !== init.privacy) {
      cur.onUpdatePrivacy(cur.postId, cur.draftPrivacy);
    }
    if (cur.isOwner && cur.draftCommentPerm !== init.commentPermission) {
      cur.onUpdateCommentPermission(cur.postId, cur.draftCommentPerm);
    }
    const productsDirty =
      cur.isOwner &&
      (cur.productsList.length !== init.linkedProducts.length ||
        cur.productsList.some((item, idx) => item !== init.linkedProducts[idx]));
    if (productsDirty) {
      cur.onUpdateProducts(cur.postId, cur.productsList);
    }
    if (cur.draftSavedOnly !== init.showSavedOnly) {
      cur.onToggleSavedOnlyFilter(cur.draftSavedOnly);
    }

    setView('root');
    onCloseRef.current();
  }, []);

  const handleNavigateBack = useCallback(() => {
    setView((current) => {
      if (current === 'products' || (current === 'manage-feed' && isOwner)) {
        return 'more';
      }
      return 'root';
    });
  }, [isOwner]);

  // Capture-phase Escape handler so PostOptionsModal never fights FeedVideoViewerModal or parent listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (view !== 'root') {
        handleNavigateBack();
      } else {
        handleCloseModal();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [handleCloseModal, handleNavigateBack, view]);

  // Safely lock background scroll while modal is open and always restore prior value on unmount
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    if (prevOverflow !== 'hidden') {
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const firstEditVideoUrl = editMediaItems.find((m) => m.kind === 'video')?.url ?? '';
  useEffect(() => {
    if (!firstEditVideoUrl || firstEditVideoUrl.startsWith('data:image/')) {
      setEditVideoDurationSec(undefined);
      return;
    }
    let cancelled = false;
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.muted = true;
    probe.onloadedmetadata = () => {
      if (!cancelled && Number.isFinite(probe.duration) && probe.duration > 0) {
        setEditVideoDurationSec(Math.max(1, Math.floor(probe.duration)));
      }
      probe.removeAttribute('src');
      probe.load();
    };
    probe.onerror = () => {
      if (!cancelled) setEditVideoDurationSec(undefined);
    };
    probe.src = firstEditVideoUrl;
    return () => {
      cancelled = true;
      probe.onloadedmetadata = null;
      probe.onerror = null;
      probe.removeAttribute('src');
      probe.load();
    };
  }, [firstEditVideoUrl]);

  useEffect(() => {
    const blobs = editCreatedBlobsRef.current;
    return () => {
      storyAudioEngine.stop();
      if (!savedEditRef.current) {
        blobs.forEach((url) => URL.revokeObjectURL(url));
      }
    };
  }, []);

  const handleEditAddMediaFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selectedFiles.length === 0) return;

    const validFiles = selectedFiles.filter(
      (file) => isSupportedImageFile(file) || isSupportedVideoFile(file)
    );
    const invalidCount = selectedFiles.length - validFiles.length;

    if (validFiles.length === 0) {
      setEditMediaNotice(
        'รองรับเฉพาะไฟล์รูปภาพ (.jpg, .png, .webp) หรือวิดีโอ (.mp4, .webm, .mov) เท่านั้น'
      );
      return;
    }

    const remainingSlots = MAX_MEDIA_PER_POST - editMediaItems.length;
    if (remainingSlots <= 0) {
      setEditMediaNotice(
        `แนบสื่อครบสูงสุด ${MAX_MEDIA_PER_POST} รายการต่อโพสต์แล้ว กรุณาลบบางรายการก่อนเพิ่มไฟล์ใหม่`
      );
      return;
    }

    const filesToProcess = validFiles.slice(0, remainingSlots);
    const trimmedCount = validFiles.length - filesToProcess.length;

    setIsProcessingEditMedia(true);
    try {
      const prepared = await Promise.all(
        filesToProcess.map((file, idx) => prepareMediaFile(file, editMediaItems.length + idx))
      );

      prepared.forEach((res) => {
        if (res.objectUrlToTrack) {
          editCreatedBlobsRef.current.push(res.objectUrlToTrack);
        }
      });

      const addedItems = prepared.map((res) => res.item);
      setEditMediaItems((prev) => [...prev, ...addedItems].slice(0, MAX_MEDIA_PER_POST));
      setEditMediaScene(undefined);

      if (trimmedCount > 0) {
        setEditMediaNotice(
          `เลือกเกินกำหนด! แนบสื่อได้สูงสุด ${MAX_MEDIA_PER_POST} รายการต่อโพสต์ (ตัดออก ${trimmedCount} ไฟล์อัตโนมัติ)`
        );
      } else if (invalidCount > 0) {
        setEditMediaNotice(
          `เพิ่มสื่อแล้ว ${addedItems.length} รายการ (ข้าม ${invalidCount} ไฟล์ที่ไม่รองรับ)`
        );
      } else {
        setEditMediaNotice(null);
      }
    } catch {
      setEditMediaNotice('ไม่สามารถอ่านไฟล์บางรายการได้ กรุณาลองเลือกใหม่อีกครั้ง');
    } finally {
      setIsProcessingEditMedia(false);
    }
  };

  const handleEditReplaceSingleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetId = replaceTargetIdRef.current;
    replaceTargetIdRef.current = null;
    if (!file || !targetId) return;

    if (!isSupportedImageFile(file) && !isSupportedVideoFile(file)) {
      setEditMediaNotice(
        'รองรับเฉพาะไฟล์รูปภาพ (.jpg, .png, .webp) หรือวิดีโอ (.mp4, .webm, .mov) เท่านั้น'
      );
      return;
    }

    setIsProcessingEditMedia(true);
    try {
      const prepared = await prepareMediaFile(file, 0);
      if (prepared.objectUrlToTrack) {
        editCreatedBlobsRef.current.push(prepared.objectUrlToTrack);
      }
      setEditMediaItems((prev) =>
        prev.map((item) => (item.id === targetId ? prepared.item : item))
      );
      setEditMediaNotice(null);
    } catch {
      setEditMediaNotice('ไม่สามารถสลับเปลี่ยนไฟล์สื่อได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsProcessingEditMedia(false);
    }
  };

  const handleRemoveEditMediaItem = (itemId: string) => {
    setEditMediaItems((prev) => prev.filter((item) => item.id !== itemId));
    setEditMediaNotice(null);
  };

  const handleSwapEditMediaOrder = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= editMediaItems.length) return;
    setEditMediaItems((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIdx];
      next[targetIdx] = temp;
      return next;
    });
  };

  const canSavePostEdit =
    !isProcessingEditMedia &&
    (editContent.trim().length > 0 || editMediaItems.length > 0 || Boolean(editMediaScene));

  const currentPrivacy: PostPrivacySetting = draftPrivacy;
  const currentCommentPerm: PostCommentPermission = draftCommentPerm;

  const initSnap = initialSnapshotRef.current;
  const hasPendingEditChanges =
    isOwner &&
    (editContent.trim() !== initSnap.content.trim() ||
      editLocation.trim() !== initSnap.location.trim() ||
      editAiFlag !== initSnap.isAiGenerated ||
      editMediaScene !== initSnap.mediaScene ||
      (initSnap.hasMusicTrack && isAudioMixChanged(editAudioMix, initSnap.audioMix)) ||
      editMediaItems.length !== initSnap.media.length ||
      editMediaItems.some(
        (item, idx) => item.id !== initSnap.media[idx]?.id || item.url !== initSnap.media[idx]?.url
      ));

  const hasPendingProductsChanges =
    isOwner &&
    (productsList.length !== initSnap.linkedProducts.length ||
      productsList.some((item, idx) => item !== initSnap.linkedProducts[idx]));

  const pendingChangesCount =
    Number(Boolean(onTogglePin) && draftPinned !== initSnap.isPinned) +
    Number(draftSaved !== initSnap.isSaved) +
    Number(draftNotificationsMuted !== initSnap.notificationsMuted) +
    Number(isOwner && draftPrivacy !== initSnap.privacy) +
    Number(isOwner && draftCommentPerm !== initSnap.commentPermission) +
    Number(hasPendingProductsChanges) +
    Number(draftSavedOnly !== initSnap.showSavedOnly) +
    Number(hasPendingEditChanges);

  const showPinnedFooter =
    view !== 'edit' && view !== 'confirm-archive' && view !== 'confirm-trash';

  const getHeaderTitle = (): string => {
    switch (view) {
      case 'root':
        return 'ตัวเลือกโพสต์';
      case 'more':
        return 'ตัวเลือกเพิ่มเติม';
      case 'edit':
        return 'แก้ไขโพสต์';
      case 'confirm-archive':
        return 'ย้ายไปที่คลัง (Archive)';
      case 'confirm-trash':
        return 'ลบโพสต์';
      case 'products':
        return 'จัดการสินค้า';
      case 'comment-permission':
        return 'ใครบ้างที่แสดงความคิดเห็นบนโพสต์ของคุณได้';
      case 'privacy':
        return 'แก้ไขความเป็นส่วนตัว';
      case 'manage-feed':
        return 'จัดการฟีดของคุณ';
    }
  };

  const safeCommentsCount = countAllComments(Array.isArray(post.comments) ? post.comments : []);

  const modalContent = (
    <div
      className="fixed inset-0 z-[120] isolate pointer-events-auto flex items-end sm:items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={getHeaderTitle()}
      onPointerDown={(e) => {
        backdropPointerDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (backdropPointerDownRef.current && e.target === e.currentTarget) {
          handleCloseModal();
        }
        backdropPointerDownRef.current = false;
      }}
    >
      {/* Dedicated Backdrop Scrim Layer (explicit z-0 behind z-10 dialog card so blur never traps hit-testing) */}
      <div
        aria-hidden="true"
        onPointerDown={(e) => {
          e.stopPropagation();
          backdropPointerDownRef.current = true;
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (backdropPointerDownRef.current) {
            handleCloseModal();
          }
          backdropPointerDownRef.current = false;
        }}
        className="absolute inset-0 z-0 bg-black/50 backdrop-blur-xs pointer-events-auto"
      />

      <div
        onPointerDown={(e) => {
          backdropPointerDownRef.current = false;
          e.stopPropagation();
        }}
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 pointer-events-auto w-full max-w-md max-h-[88dvh] flex flex-col overflow-hidden bg-[#FFFDFD] rounded-3xl border-2 border-[#D4AF37]/70 shadow-2xl"
      >
        {/* Always-mounted file inputs for adding multiple media & replacing an individual item */}
        <input
          ref={editAddMediaInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,image/*,video/*"
          onChange={(e) => void handleEditAddMediaFiles(e)}
          className="sr-only"
          aria-hidden="true"
          tabIndex={-1}
        />
        <input
          ref={editReplaceMediaInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,image/*,video/*"
          onChange={(e) => void handleEditReplaceSingleFile(e)}
          className="sr-only"
          aria-hidden="true"
          tabIndex={-1}
        />

        {/* Pinned Header Bar (Back < & Close X always accessible and never scrolled away) */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-5 pt-4 sm:pt-5 pb-3 border-b border-[#F1DCE1] bg-[#FFFDFD]">
          <div className="flex items-center gap-2 min-w-0">
            {view !== 'root' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleNavigateBack();
                }}
                aria-label="ย้อนกลับ"
                className="min-w-[38px] min-h-[38px] rounded-full hover:bg-[#FDF2F4] active:bg-[#F7DCE2] flex items-center justify-center text-[#1B4332] cursor-pointer touch-manipulation shrink-0"
              >
                <ArrowLeft className="w-4.5 h-4.5" />
              </button>
            )}
            <h3 className="text-sm sm:text-base font-bold text-[#1B4332] truncate">
              {getHeaderTitle()}
            </h3>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleCloseModal();
            }}
            aria-label="ปิดเมนูตัวเลือกโพสต์"
            className="min-w-[38px] min-h-[38px] rounded-full hover:bg-[#FDF2F4] active:bg-[#F7DCE2] flex items-center justify-center text-[#1B4332] cursor-pointer touch-manipulation shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body Container */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-3.5 space-y-3">
        {inlineStatus && view !== 'confirm-archive' && view !== 'confirm-trash' && (
          <div
            role="status"
            aria-live="polite"
            className="px-3 py-2 rounded-2xl bg-[#FDF2F4] border border-[#D4AF37]/60 text-[11.5px] font-semibold text-[#1B4332] flex items-center justify-between gap-2"
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <Check className="w-3.5 h-3.5 text-[#1B4332] shrink-0" />
              <span className="truncate">{inlineStatus}</span>
            </span>
          </div>
        )}

        {/* VIEW 1: Facebook-Standard Direct Three-Dot Menu (Strict Owner vs Viewer Separation) */}
        {view === 'root' && (
          <div className="space-y-1.5">
            {isOwner ? (
              <>
                {/* Owner 1: Pin / Unpin Post */}
                {onTogglePin && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !draftPinned;
                      setDraftPinned(next);
                      setInlineStatus(
                        next
                          ? 'เลือกปักหมุดโพสต์แล้ว · ปรับหัวข้ออื่นต่อได้'
                          : 'เลือกเลิกปักหมุดโพสต์แล้ว · ปรับหัวข้ออื่นต่อได้'
                      );
                    }}
                    className={`w-full min-h-[50px] px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                      draftPinned ? 'bg-[#FDF2F4] border border-[#D4AF37]/65' : 'hover:bg-[#FDF2F4]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#D4AF37]/55 flex items-center justify-center text-[#C49B33] shrink-0">
                        {draftPinned ? (
                          <PinOff className="w-4.5 h-4.5" />
                        ) : (
                          <Pin className="w-4.5 h-4.5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#1B4332]">
                          {draftPinned ? 'เลิกปักหมุดโพสต์' : 'ปักหมุดโพสต์'}
                        </p>
                        <p className="text-[11px] text-[#4C6B5D]">
                          {draftPinned
                            ? 'นำโพสต์นี้ออกจากด้านบนสุดของโปรไฟล์'
                            : 'แสดงโพสต์นี้ไว้ด้านบนสุดของหน้าโปรไฟล์คุณ'}
                        </p>
                      </div>
                    </div>
                    {draftPinned && <Check className="w-4 h-4 text-[#1B4332] shrink-0" />}
                  </button>
                )}

                {/* Owner 2: Save / Unsave Post */}
                <button
                  type="button"
                  onClick={() => {
                    const next = !draftSaved;
                    setDraftSaved(next);
                    setInlineStatus(
                      next
                        ? 'เลือกบันทึกโพสต์แล้ว · ปรับหัวข้ออื่นต่อได้'
                        : 'เลือกยกเลิกการบันทึกโพสต์แล้ว · ปรับหัวข้ออื่นต่อได้'
                    );
                  }}
                  className={`w-full min-h-[50px] px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    draftSaved ? 'bg-[#FDF2F4] border border-[#D4AF37]/65' : 'hover:bg-[#FDF2F4]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#C49B33] shrink-0">
                      {draftSaved ? (
                        <BookmarkCheck className="w-4.5 h-4.5 fill-[#D4AF37]/25" />
                      ) : (
                        <Bookmark className="w-4.5 h-4.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1B4332]">
                        {draftSaved ? 'ยกเลิกการบันทึกโพสต์' : 'บันทึกโพสต์'}
                      </p>
                      <p className="text-[11px] text-[#4C6B5D]">
                        {draftSaved
                          ? 'เก็บไว้ในรายการที่บันทึกแล้ว'
                          : 'เก็บโพสต์นี้ไว้ดูย้อนหลังได้ทุกเมื่อ'}
                      </p>
                    </div>
                  </div>
                  {draftSaved && <Check className="w-4 h-4 text-[#1B4332] shrink-0" />}
                </button>

                {/* Owner 3: Edit Post */}
                <button
                  type="button"
                  onClick={() => setView('edit')}
                  className={`w-full min-h-[50px] px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    hasPendingEditChanges
                      ? 'bg-[#FDF2F4] border border-[#D4AF37]/65'
                      : 'hover:bg-[#FDF2F4]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#C49B33] shrink-0">
                      <Pencil className="w-4.5 h-4.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1B4332]">แก้ไขโพสต์</p>
                      <p className="text-[11px] text-[#4C6B5D]">
                        {hasPendingEditChanges
                          ? 'มีการแก้ไขรออัปเดตเมื่อกดบันทึก/ปิด'
                          : 'แก้ไขข้อความ สถานที่ หรือรูปภาพ/วิดีโอในโพสต์'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#B68E27] shrink-0" />
                </button>

                {/* Owner 4: Edit Privacy */}
                <button
                  type="button"
                  onClick={() => setView('privacy')}
                  className="w-full min-h-[50px] px-3.5 py-2.5 rounded-2xl hover:bg-[#FDF2F4] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#C49B33] shrink-0">
                      {currentPrivacy === 'public' ? (
                        <Globe className="w-4.5 h-4.5" />
                      ) : currentPrivacy === 'followers' ? (
                        <Users className="w-4.5 h-4.5" />
                      ) : (
                        <Lock className="w-4.5 h-4.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1B4332]">แก้ไขความเป็นส่วนตัว</p>
                      <p className="text-[11px] text-[#4C6B5D]">
                        ปัจจุบัน:{' '}
                        {PRIVACY_OPTIONS.find((o) => o.value === currentPrivacy)?.label ?? 'สาธารณะ'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#B68E27] shrink-0" />
                </button>

                {/* Owner 5: Comment Permission */}
                <button
                  type="button"
                  onClick={() => setView('comment-permission')}
                  className="w-full min-h-[50px] px-3.5 py-2.5 rounded-2xl hover:bg-[#FDF2F4] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#C49B33] shrink-0">
                      <MessageSquareLock className="w-4.5 h-4.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1B4332] leading-snug">
                        ใครบ้างที่แสดงความคิดเห็นได้
                      </p>
                      <p className="text-[11px] text-[#4C6B5D]">
                        ปัจจุบัน:{' '}
                        {COMMENT_PERMISSION_OPTIONS.find((o) => o.value === currentCommentPerm)
                          ?.label ?? 'สาธารณะ (ทุกคน)'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#B68E27] shrink-0" />
                </button>

                <div className="border-t border-[#F1DCE1] my-1" />

                {/* Owner 6: Move to Archive */}
                <button
                  type="button"
                  onClick={() => setView('confirm-archive')}
                  className="w-full min-h-[50px] px-3.5 py-2.5 rounded-2xl hover:bg-[#FDF2F4] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#1B4332] shrink-0">
                      <Archive className="w-4.5 h-4.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1B4332]">ย้ายไปที่คลัง (Archive)</p>
                      <p className="text-[11px] text-[#4C6B5D]">
                        ซ่อนจากหน้าฟีดและโปรไฟล์โดยไม่ลบถาวร
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#B68E27] shrink-0" />
                </button>

                {/* Owner 7: Delete Post (Permanent) */}
                <button
                  type="button"
                  onClick={() => setView('confirm-trash')}
                  className="w-full min-h-[50px] px-3.5 py-2.5 rounded-2xl hover:bg-[#FEF3F2] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] flex items-center justify-center text-[#B42318] shrink-0">
                      <Trash2 className="w-4.5 h-4.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#B42318]">ลบโพสต์</p>
                      <p className="text-[11px] text-[#912018]/80">
                        ลบโพสต์นี้ออกจากฟีดและโปรไฟล์อย่างถาวร
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#B42318]/75 shrink-0" />
                </button>

                {/* Owner 8: More Options */}
                <button
                  type="button"
                  onClick={() => setView('more')}
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-2xl hover:bg-[#FDF2F4] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#1B4332] shrink-0">
                      <MoreHorizontal className="w-4.5 h-4.5" />
                    </span>
                    <span className="text-sm font-semibold text-[#1B4332]">
                      ตัวเลือกเพิ่มเติม (การแจ้งเตือน, ลิงก์, สินค้า)
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#B68E27] shrink-0" />
                </button>
              </>
            ) : (
              <>
                {/* Viewer 1: Save / Unsave Post */}
                <button
                  type="button"
                  onClick={() => {
                    const next = !draftSaved;
                    setDraftSaved(next);
                    setInlineStatus(
                      next
                        ? 'เลือกบันทึกโพสต์แล้ว · ปรับหัวข้ออื่นต่อได้'
                        : 'เลือกยกเลิกการบันทึกโพสต์แล้ว · ปรับหัวข้ออื่นต่อได้'
                    );
                  }}
                  className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    draftSaved
                      ? 'bg-[#FDF2F4] border-[#D4AF37] ring-1 ring-[#D4AF37]/40'
                      : 'bg-[#FDF2F4] hover:bg-[#F8E2E7] border-[#D4AF37]/45'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-white border border-[#D4AF37]/55 flex items-center justify-center text-[#C49B33] shrink-0">
                      {draftSaved ? (
                        <BookmarkCheck className="w-4.5 h-4.5 fill-[#D4AF37]/25" />
                      ) : (
                        <Bookmark className="w-4.5 h-4.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1B4332]">
                        {draftSaved ? 'ยกเลิกการบันทึกโพสต์' : 'บันทึกโพสต์'}
                      </p>
                      <p className="text-[11px] text-[#4C6B5D]">
                        {draftSaved
                          ? 'โพสต์นี้ถูกเก็บไว้ในรายการที่บันทึกแล้ว'
                          : 'เก็บโพสต์นี้ไว้ดูย้อนหลังในรายการบันทึกของคุณ'}
                      </p>
                    </div>
                  </div>
                  {draftSaved && <Check className="w-4 h-4 text-[#1B4332] shrink-0" />}
                </button>

                {/* Viewer 2: Hide Post */}
                {onHidePost && (
                  <button
                    type="button"
                    onClick={() => {
                      onHidePost(post);
                      closeWithoutCommit();
                    }}
                    className="w-full min-h-[50px] px-3.5 py-2.5 rounded-2xl hover:bg-[#FDF2F4] flex items-center gap-3 text-left transition-colors cursor-pointer"
                  >
                    <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#1B4332] shrink-0">
                      <EyeOff className="w-4.5 h-4.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1B4332]">ซ่อนโพสต์นี้</p>
                      <p className="text-[11px] text-[#4C6B5D]">
                        ไม่แสดงโพสต์นี้บนหน้าฟีดของคุณอีก
                      </p>
                    </div>
                  </button>
                )}

                {/* Viewer 3: Mute / Unmute Notifications */}
                <button
                  type="button"
                  onClick={() => {
                    const next = !draftNotificationsMuted;
                    setDraftNotificationsMuted(next);
                    setInlineStatus(
                      next
                        ? 'เลือกปิดการแจ้งเตือนโพสต์นี้แล้ว · ปรับหัวข้ออื่นต่อได้'
                        : 'เลือกเปิดการแจ้งเตือนโพสต์นี้แล้ว · ปรับหัวข้ออื่นต่อได้'
                    );
                  }}
                  className={`w-full min-h-[50px] px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    draftNotificationsMuted
                      ? 'bg-[#FDF2F4] border border-[#D4AF37]/65'
                      : 'hover:bg-[#FDF2F4]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#C49B33] shrink-0">
                      {draftNotificationsMuted ? (
                        <Bell className="w-4.5 h-4.5" />
                      ) : (
                        <BellOff className="w-4.5 h-4.5" />
                      )}
                    </span>
                    <span className="text-sm font-semibold text-[#1B4332]">
                      {draftNotificationsMuted
                        ? 'เปิดการแจ้งเตือนเกี่ยวกับโพสต์นี้'
                        : 'ปิดการแจ้งเตือนเกี่ยวกับโพสต์นี้'}
                    </span>
                  </div>
                  {draftNotificationsMuted && <Check className="w-4 h-4 text-[#1B4332] shrink-0" />}
                </button>

                {/* Viewer 4: Copy Link */}
                <button
                  type="button"
                  onClick={() => {
                    onCopyLink(post);
                    setCopiedLink(true);
                    setInlineStatus('คัดลอกลิงก์โพสต์แล้ว · ปรับหัวข้ออื่นต่อได้');
                  }}
                  className="w-full min-h-[50px] px-3.5 py-2.5 rounded-2xl hover:bg-[#FDF2F4] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#C49B33] shrink-0">
                      <Link2 className="w-4.5 h-4.5" />
                    </span>
                    <span className="text-sm font-semibold text-[#1B4332]">คัดลอกลิงก์</span>
                  </div>
                  {copiedLink && <Check className="w-4 h-4 text-[#1B4332] shrink-0" />}
                </button>

                {/* Viewer 5: Manage Feed */}
                <button
                  type="button"
                  onClick={() => setView('manage-feed')}
                  className="w-full min-h-[50px] px-3.5 py-2.5 rounded-2xl hover:bg-[#FDF2F4] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#C49B33] shrink-0">
                      <SlidersHorizontal className="w-4.5 h-4.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1B4332]">จัดการฟีดของคุณ</p>
                      <p className="text-[11px] text-[#4C6B5D]">
                        ปัจจุบัน: {draftSavedOnly ? 'เฉพาะโพสต์ที่บันทึกไว้' : 'โพสต์ทั้งหมด'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#B68E27]" />
                </button>
              </>
            )}
          </div>
        )}

        {/* VIEW 2: Secondary Owner Utilities ("ตัวเลือกเพิ่มเติม") */}
        {view === 'more' && (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                const next = !draftNotificationsMuted;
                setDraftNotificationsMuted(next);
                setInlineStatus(
                  next
                    ? 'เลือกปิดการแจ้งเตือนโพสต์นี้แล้ว · ปรับหัวข้ออื่นต่อได้'
                    : 'เลือกเปิดการแจ้งเตือนโพสต์นี้แล้ว · ปรับหัวข้ออื่นต่อได้'
                );
              }}
              className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                draftNotificationsMuted
                  ? 'bg-[#FDF2F4] border border-[#D4AF37]/65'
                  : 'hover:bg-[#FDF2F4]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#C49B33] shrink-0">
                  {draftNotificationsMuted ? (
                    <Bell className="w-4.5 h-4.5" />
                  ) : (
                    <BellOff className="w-4.5 h-4.5" />
                  )}
                </span>
                <span className="text-sm font-semibold text-[#1B4332]">
                  {draftNotificationsMuted
                    ? 'เปิดการแจ้งเตือนเกี่ยวกับโพสต์นี้'
                    : 'ปิดการแจ้งเตือนเกี่ยวกับโพสต์นี้'}
                </span>
              </div>
              {draftNotificationsMuted && <Check className="w-4 h-4 text-[#1B4332] shrink-0" />}
            </button>

            {isOwner && (
              <button
                type="button"
                onClick={() => setView('products')}
                className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl hover:bg-[#FDF2F4] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#C49B33] shrink-0">
                    <Tag className="w-4.5 h-4.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1B4332]">จัดการสินค้า</p>
                    {productsList.length > 0 && (
                      <p className="text-[11px] text-[#4C6B5D] tabular-nums">
                        เชื่อมโยงแล้ว {productsList.length} รายการ
                      </p>
                    )}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#B68E27]" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onCopyLink(post);
                setCopiedLink(true);
                setInlineStatus('คัดลอกลิงก์โพสต์แล้ว · ปรับหัวข้ออื่นต่อได้');
              }}
              className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl hover:bg-[#FDF2F4] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#C49B33] shrink-0">
                  <Link2 className="w-4.5 h-4.5" />
                </span>
                <span className="text-sm font-semibold text-[#1B4332]">คัดลอกลิงก์</span>
              </div>
              {copiedLink && <Check className="w-4 h-4 text-[#1B4332] shrink-0" />}
            </button>

            <button
              type="button"
              onClick={() => setView('manage-feed')}
              className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl hover:bg-[#FDF2F4] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#C49B33] shrink-0">
                  <SlidersHorizontal className="w-4.5 h-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1B4332]">จัดการฟีดของคุณ</p>
                  <p className="text-[11px] text-[#4C6B5D]">
                    ปัจจุบัน: {draftSavedOnly ? 'เฉพาะโพสต์ที่บันทึกไว้' : 'โพสต์ทั้งหมด'}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#B68E27]" />
            </button>
          </div>
        )}

        {/* VIEW 3: Edit Post Form (Location, Text, AI Label, AND Full Photo/Media Editor) */}
        {view === 'edit' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!canSavePostEdit) return;
              storyAudioEngine.stop();
              setInlineStatus('เก็บการแก้ไขโพสต์แล้ว · ปรับตัวเลือกอื่นต่อได้ หรือกด บันทึกและปิด / X');
              setView('root');
            }}
            className="space-y-3"
          >
            <LocationPickerField
              value={editLocation}
              onChange={setEditLocation}
              label="สถานที่ (ไม่บังคับ)"
            />

            <div>
              <label className="block text-xs font-bold text-[#1B4332] mb-1">ข้อความโพสต์</label>
              <textarea
                rows={4}
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                placeholder="แก้ไขเนื้อหาโพสต์..."
                className="w-full p-3 rounded-2xl bg-[#FDF2F4] border border-[#EED0D6] text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37] resize-none"
              />
            </div>

            {/* Editable Photo / Video Media Management Section */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <label className="text-xs font-bold text-[#1B4332]">
                    รูปภาพ / สื่อของโพสต์
                  </label>
                  {editMediaItems.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#1B4332] text-[#F5DC8E] text-[10.5px] font-bold tabular-nums">
                      {editMediaItems.length} / {MAX_MEDIA_PER_POST}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => editAddMediaInputRef.current?.click()}
                  disabled={isProcessingEditMedia || editMediaItems.length >= MAX_MEDIA_PER_POST}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/65 text-[11px] font-bold text-[#1B4332] disabled:opacity-45 cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-[#C49B33]" />
                  <span>เพิ่มรูป / วิดีโอ</span>
                </button>
              </div>

              {editMediaNotice && (
                <p
                  role="alert"
                  className="text-[11.5px] font-semibold text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-xl px-3 py-2"
                >
                  {editMediaNotice}
                </p>
              )}

              {isProcessingEditMedia && (
                <div className="px-3 py-2 rounded-xl bg-[#FDF2F4] border border-[#D4AF37]/50 text-xs font-semibold text-[#1B4332] text-center">
                  กำลังอัปเดตรูปภาพและสื่อ...
                </div>
              )}

              {editMediaItems.length > 0 ? (
                <div className="space-y-2">
                  <div
                    className={
                      editMediaItems.length === 1
                        ? 'grid grid-cols-1 gap-2'
                        : 'grid grid-cols-2 gap-2'
                    }
                  >
                    {editMediaItems.map((item, idx) => (
                      <div
                        key={item.id}
                        className="relative rounded-2xl overflow-hidden border border-[#D4AF37]/65 bg-[#FAF0F2] flex flex-col"
                      >
                        <div
                          className={`relative w-full ${
                            editMediaItems.length === 1 ? 'max-h-[220px]' : 'aspect-square'
                          } bg-[#FAF0F2] flex items-center justify-center overflow-hidden`}
                        >
                          {item.kind === 'video' ? (
                            <video
                              src={item.url}
                              controls
                              playsInline
                              muted
                              className="w-full h-full max-h-[220px] object-contain bg-[#10241B] block"
                            />
                          ) : (
                            <img
                              src={item.url}
                              alt={`สื่อในโพสต์ลำดับที่ ${idx + 1}`}
                              className={
                                editMediaItems.length === 1
                                  ? 'w-full max-h-[220px] object-contain block'
                                  : 'w-full h-full object-cover object-top block'
                              }
                            />
                          )}

                          {/* Order Badge */}
                          <span className="absolute top-2 left-2 z-10 min-w-[24px] h-6 px-1.5 rounded-full bg-[#1B4332]/90 text-[#F5DC8E] border border-[#D4AF37]/80 text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 tabular-nums">
                            <span>{idx + 1}</span>
                            {item.kind === 'video' && <Video className="w-3 h-3" />}
                          </span>

                          {/* Per-Item Delete Button */}
                          <button
                            type="button"
                            onClick={() => handleRemoveEditMediaItem(item.id)}
                            aria-label={`ลบรูปภาพลำดับที่ ${idx + 1}`}
                            title="ลบสื่อนี้"
                            className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-[#1B4332]/90 hover:bg-[#B42318] text-white border border-[#D4AF37]/80 flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5 stroke-[2.5]" />
                          </button>
                        </div>

                        {/* Item Actions: Replace Photo + Reorder Arrows */}
                        <div className="px-2 py-1.5 bg-white/95 border-t border-[#F1DCE1] flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              replaceTargetIdRef.current = item.id;
                              editReplaceMediaInputRef.current?.click();
                            }}
                            disabled={isProcessingEditMedia}
                            className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#1B4332] hover:text-[#B5861D] cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3 text-[#C49B33]" />
                            <span>เปลี่ยนรูปนี้</span>
                          </button>

                          {editMediaItems.length > 1 && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleSwapEditMediaOrder(idx, -1)}
                                disabled={idx === 0}
                                aria-label="ย้ายลำดับไปทางซ้าย"
                                title="ย้ายก่อนหน้า"
                                className="w-6 h-6 rounded-md bg-[#FDF2F4] hover:bg-[#F5DCE2] disabled:opacity-35 text-[#1B4332] flex items-center justify-center cursor-pointer"
                              >
                                <ArrowLeft className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSwapEditMediaOrder(idx, 1)}
                                disabled={idx === editMediaItems.length - 1}
                                aria-label="ย้ายลำดับไปทางขวา"
                                title="ย้ายถัดไป"
                                className="w-6 h-6 rounded-md bg-[#FDF2F4] hover:bg-[#F5DCE2] disabled:opacity-35 text-[#1B4332] flex items-center justify-center cursor-pointer"
                              >
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}

                    {/* Add More Tile when under 10 items */}
                    {editMediaItems.length < MAX_MEDIA_PER_POST && (
                      <button
                        type="button"
                        onClick={() => editAddMediaInputRef.current?.click()}
                        disabled={isProcessingEditMedia}
                        className={`${
                          editMediaItems.length === 1
                            ? 'min-h-[54px] py-2.5 flex-row gap-2'
                            : 'aspect-square flex-col gap-1.5'
                        } rounded-2xl border-2 border-dashed border-[#D4AF37]/75 bg-[#FDF2F4]/80 hover:bg-[#F8E2E7] flex items-center justify-center text-center px-2 transition-colors cursor-pointer`}
                      >
                        <span className="w-7 h-7 rounded-full bg-white border border-[#D4AF37]/70 flex items-center justify-center text-[#C49B33]">
                          <Plus className="w-4 h-4" />
                        </span>
                        <span className="text-[11px] font-bold text-[#1B4332]">
                          เพิ่มสื่อ (อีก {MAX_MEDIA_PER_POST - editMediaItems.length})
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] text-[11px]">
                    <span className="font-semibold text-[#3C5E4E] tabular-nums">
                      แนบอยู่ {editMediaItems.length} จาก {MAX_MEDIA_PER_POST} รายการ
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditMediaItems([]);
                        setEditMediaNotice(null);
                      }}
                      className="inline-flex items-center gap-1 font-bold text-[#B42318] hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>ลบรูปทั้งหมด</span>
                    </button>
                  </div>
                </div>
              ) : editMediaScene ? (
                <div className="space-y-1.5">
                  <div className="relative rounded-2xl overflow-hidden border border-[#D4AF37]/65 aspect-[16/9] bg-[#FAF0F2]">
                    <FeedPostSceneArtwork scene={editMediaScene} />
                    <button
                      type="button"
                      onClick={() => setEditMediaScene(undefined)}
                      aria-label="ลบภาพประกอบเดิมของโพสต์"
                      className="absolute top-2 right-2 z-10 min-h-[30px] px-2.5 py-1 rounded-full bg-[#1B4332]/90 hover:bg-[#B42318] text-white border border-[#D4AF37]/80 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>ลบภาพเดิม</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => editAddMediaInputRef.current?.click()}
                    className="w-full py-2 px-3 rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/60 text-[11.5px] font-bold text-[#1B4332] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#C49B33]" />
                    <span>เปลี่ยนเป็นรูปภาพ / วิดีโอจากเครื่อง</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => editAddMediaInputRef.current?.click()}
                  disabled={isProcessingEditMedia}
                  className="w-full py-3.5 px-3 rounded-2xl border-2 border-dashed border-[#D4AF37]/70 bg-[#FDF2F4]/80 hover:bg-[#F9E5EA] transition-colors flex flex-col items-center justify-center gap-1 text-center cursor-pointer"
                >
                  <Upload className="w-4.5 h-4.5 text-[#C49B33]" />
                  <span className="text-xs font-bold text-[#1B4332]">
                    แตะเพื่อเพิ่มรูปภาพหรือวิดีโอลงในโพสต์
                  </span>
                  <span className="text-[10.5px] text-[#4C6B5D]">
                    รองรับสูงสุด {MAX_MEDIA_PER_POST} รายการ (.jpg, .png, .webp, .mp4, .webm)
                  </span>
                </button>
              )}
            </div>

            {/* 60-Second Hook & Segment Trimmer when the post has an attached music track */}
            {post.musicTrack && (
              <AudioMixControlPanel
                value={editAudioMix}
                onChange={setEditAudioMix}
                hasVideoTrack={editMediaItems.some((m) => m.kind === 'video')}
                musicTrack={post.musicTrack}
                videoDurationSec={editVideoDurationSec}
                compact
                onStartOffsetChangeLive={(nextStartSec) => {
                  if (!post.musicTrack) return;
                  const st = storyAudioEngine.getState();
                  const hasVideo = editMediaItems.some((m) => m.kind === 'video');
                  const maxDur = resolveEffectiveMusicDurationSec(
                    { ...editAudioMix, musicStartSec: nextStartSec },
                    {
                      hasVideo,
                      isUserUploaded: Boolean(post.musicTrack.isUserUploaded),
                    }
                  );
                  if (st.trackId === post.musicTrack.id) {
                    storyAudioEngine.setMaxPlayDurationSec(maxDur);
                    storyAudioEngine.setStartAtSec(nextStartSec, true);
                  } else {
                    void storyAudioEngine.playTrack(post.musicTrack, {
                      loop: true,
                      volume: Math.max(0.08, editAudioMix.musicVolumePct / 100),
                      startAtSec: nextStartSec,
                      maxPlayDurationSec: maxDur,
                    });
                  }
                }}
              />
            )}

            <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#FDF2F4] border border-[#D4AF37]/45 cursor-pointer">
              <span className="inline-flex items-center gap-2 text-xs font-bold text-[#1B4332]">
                <Sparkles className="w-4 h-4 text-[#C49B33]" />
                <span>ติดป้าย “เนื้อหาที่สร้างโดย AI”</span>
              </span>
              <input
                type="checkbox"
                checked={editAiFlag}
                onChange={(e) => setEditAiFlag(e.target.checked)}
                className="w-4.5 h-4.5 accent-[#1B4332]"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  storyAudioEngine.stop();
                  const init = initialSnapshotRef.current;
                  setEditContent(init.content);
                  setEditLocation(init.location);
                  setEditAiFlag(init.isAiGenerated);
                  setEditMediaItems([...init.media]);
                  setEditMediaScene(init.mediaScene);
                  setEditAudioMix({ ...init.audioMix });
                  setEditMediaNotice(null);
                  setView('root');
                }}
                className="min-h-[42px] px-4 rounded-xl bg-[#FDF2F4] text-xs font-bold text-[#1B4332] cursor-pointer"
              >
                ยกเลิกการแก้
              </button>
              <button
                type="submit"
                disabled={!canSavePostEdit}
                className={`min-h-[42px] px-5 rounded-xl text-xs sm:text-sm font-bold transition-colors ${
                  canSavePostEdit
                    ? 'bg-[#D4AF37] hover:bg-[#C39B28] text-white cursor-pointer'
                    : 'bg-[#E5D3A1] text-white/80 cursor-not-allowed'
                }`}
              >
                {isProcessingEditMedia ? 'กำลังเตรียมสื่อ...' : 'เก็บการแก้ไขนี้'}
              </button>
            </div>
          </form>
        )}

        {/* VIEW 3A: Confirm Move Post to Archive */}
        {view === 'confirm-archive' && (
          <div className="space-y-3.5">
            <div className="p-3.5 rounded-2xl bg-[#FDF2F4] border border-[#D4AF37]/60 flex items-start gap-3">
              <span className="w-9 h-9 rounded-xl bg-white border border-[#D4AF37]/60 flex items-center justify-center text-[#1B4332] shrink-0 mt-0.5">
                <Archive className="w-5 h-5" />
              </span>
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-bold text-[#1B4332]">ย้ายโพสต์นี้ไปที่คลัง?</p>
                <p className="text-xs text-[#3C5E4E] leading-relaxed">
                  โพสต์นี้จะถูกซ่อนออกจากหน้าฟีดหลักและหน้าโปรไฟล์สาธารณะทันทีโดยไม่ถูกลบถาวร
                  คุณสามารถเปิดดูและกด “กู้คืนสู่โปรไฟล์” ได้ทุกเมื่อในเมนู คลัง (Archive) บนหน้าโปรไฟล์
                </p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-[#FFFDFD] border border-[#EED0D6] space-y-1">
              <p className="text-xs font-bold text-[#1B4332]">{post.authorName}</p>
              <p className="text-xs text-[#3C5E4E] line-clamp-2">
                {post.content || '(โพสต์สื่อรูปภาพ/วิดีโอ)'}
              </p>
              <p className="text-[11px] font-medium text-[#6B8075] tabular-nums">
                สื่อแนบ {post.media?.length ?? (post.uploadedMediaUrl || post.mediaScene ? 1 : 0)}{' '}
                รายการ · ความคิดเห็น {safeCommentsCount} รายการ
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setView('root')}
                className="min-h-[42px] px-4 rounded-xl bg-[#FDF2F4] hover:bg-[#F5DCE2] text-xs font-bold text-[#1B4332] cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={() => {
                  onArchivePost(post.id);
                  closeWithoutCommit();
                }}
                className="min-h-[42px] px-5 rounded-xl bg-[#1B4332] hover:bg-[#143527] text-[#F5DC8E] border border-[#D4AF37]/80 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Archive className="w-4 h-4" />
                <span>ยืนยันย้ายไปที่คลัง</span>
              </button>
            </div>
          </div>
        )}

        {/* VIEW 3B: Confirm Delete Entire Post */}
        {view === 'confirm-trash' && (
          <div className="space-y-3.5">
            <div className="p-3.5 rounded-2xl bg-[#FEF3F2] border border-[#FECDCA] flex items-start gap-3">
              <span className="w-9 h-9 rounded-xl bg-white border border-[#FECDCA] flex items-center justify-center text-[#B42318] shrink-0 mt-0.5">
                <AlertTriangle className="w-5 h-5" />
              </span>
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-bold text-[#912018]">ลบโพสต์นี้?</p>
                <p className="text-xs text-[#7A271A] leading-relaxed">
                  ระบบจะลบโพสต์นี้ (รวมรูปภาพ วิดีโอ และความคิดเห็นในโพสต์) ออกจากหน้าฟีดหลัก
                  หน้าโปรไฟล์ และฐานข้อมูลของคุณทันที
                </p>
              </div>
            </div>

            {/* Post Summary Preview so owner verifies exact target post */}
            <div className="p-3 rounded-2xl bg-[#FDF2F4] border border-[#EED0D6] space-y-1">
              <p className="text-xs font-bold text-[#1B4332]">{post.authorName}</p>
              <p className="text-xs text-[#3C5E4E] line-clamp-2">
                {post.content || '(โพสต์สื่อรูปภาพ/วิดีโอ)'}
              </p>
              <p className="text-[11px] font-medium text-[#6B8075] tabular-nums">
                สื่อแนบ {post.media?.length ?? (post.uploadedMediaUrl || post.mediaScene ? 1 : 0)}{' '}
                รายการ · ความคิดเห็น {safeCommentsCount} รายการ
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setView('root')}
                className="min-h-[42px] px-4 rounded-xl bg-[#FDF2F4] hover:bg-[#F5DCE2] text-xs font-bold text-[#1B4332] cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={() => {
                  onMoveToTrash(post.id);
                  closeWithoutCommit();
                }}
                className="min-h-[42px] px-5 rounded-xl bg-[#B42318] hover:bg-[#912018] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>ยืนยันการลบโพสต์</span>
              </button>
            </div>
          </div>
        )}

        {/* VIEW 4: Manage Products (Owner Post Tagging Metadata) */}
        {view === 'products' && (
          <div className="space-y-3">
            <p className="text-xs text-[#4C6B5D] leading-relaxed">
              จัดการรายการแท็กสินค้าที่เชื่อมโยงกับโพสต์นี้ (จะไม่แสดงวิดเจ็ตขายของรบกวนบนหน้าฟีดหลัก)
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={productDraft}
                onChange={(e) => setProductDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  e.preventDefault();
                  const trimmed = productDraft.trim();
                  if (!trimmed) return;
                  setProductsList((prev) => [...prev, trimmed]);
                  setProductDraft('');
                  setInlineStatus('เพิ่มรายการสินค้าแล้ว · ปรับหัวข้ออื่นต่อได้');
                }}
                placeholder="เพิ่มชื่อแท็กสินค้าอ้างอิง..."
                className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] text-xs sm:text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
              />
              <button
                type="button"
                onClick={() => {
                  const trimmed = productDraft.trim();
                  if (!trimmed) return;
                  setProductsList((prev) => [...prev, trimmed]);
                  setProductDraft('');
                  setInlineStatus('เพิ่มรายการสินค้าแล้ว · ปรับหัวข้ออื่นต่อได้');
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#1B4332] text-[#F5DC8E] text-xs font-bold cursor-pointer"
              >
                เพิ่ม
              </button>
            </div>

            {productsList.length === 0 ? (
              <div className="p-4 rounded-2xl bg-[#FDF2F4] border border-[#EED0D6] text-center text-xs text-[#4C6B5D]">
                ยังไม่มีรายการสินค้าที่เชื่อมโยงกับโพสต์นี้
              </div>
            ) : (
              <div className="space-y-1.5">
                {productsList.map((item, idx) => (
                  <div
                    key={`${item}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FDF2F4] border border-[#D4AF37]/45"
                  >
                    <span className="text-xs font-semibold text-[#1B4332] truncate">{item}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setProductsList((prev) => prev.filter((_, i) => i !== idx));
                        setInlineStatus('ลบรายการสินค้าแล้ว · ปรับหัวข้ออื่นต่อได้');
                      }}
                      className="text-xs font-bold text-[#B42318] hover:underline cursor-pointer"
                    >
                      ลบ
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* VIEW 5: Comment Permission */}
        {view === 'comment-permission' && (
          <div className="space-y-2">
            {COMMENT_PERMISSION_OPTIONS.map((opt) => {
              const selected = currentCommentPerm === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setDraftCommentPerm(opt.value);
                    setInlineStatus(`เลือกสิทธิ์คอมเมนต์เป็น “${opt.label}” แล้ว · ปรับหัวข้ออื่นต่อได้`);
                  }}
                  className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#FDF2F4] border-[#D4AF37] ring-1 ring-[#D4AF37]'
                      : 'bg-white border-[#EED0D6] hover:bg-[#FDF2F4]/60'
                  }`}
                >
                  <div>
                    <p className="text-sm font-bold text-[#1B4332]">{opt.label}</p>
                    <p className="text-[11.5px] text-[#4C6B5D] mt-0.5">{opt.desc}</p>
                  </div>
                  {selected && <Check className="w-4.5 h-4.5 text-[#1B4332] shrink-0" />}
                </button>
              );
            })}
          </div>
        )}

        {/* VIEW 6: Edit Privacy */}
        {view === 'privacy' && (
          <div className="space-y-2">
            {PRIVACY_OPTIONS.map((opt) => {
              const selected = currentPrivacy === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setDraftPrivacy(opt.value);
                    setInlineStatus(`เลือกความเป็นส่วนตัวเป็น “${opt.label}” แล้ว · ปรับหัวข้ออื่นต่อได้`);
                  }}
                  className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#FDF2F4] border-[#D4AF37] ring-1 ring-[#D4AF37]'
                      : 'bg-white border-[#EED0D6] hover:bg-[#FDF2F4]/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-xl bg-white border border-[#EED0D6] flex items-center justify-center shrink-0">
                      {opt.icon}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#1B4332]">{opt.label}</p>
                      <p className="text-[11.5px] text-[#4C6B5D]">{opt.desc}</p>
                    </div>
                  </div>
                  {selected && <Check className="w-4.5 h-4.5 text-[#1B4332] shrink-0" />}
                </button>
              );
            })}
          </div>
        )}

        {/* VIEW 7: Manage Your Feed */}
        {view === 'manage-feed' && (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setDraftSavedOnly(false);
                setInlineStatus('เลือกแสดงโพสต์ทั้งหมดในหน้าฟีดแล้ว · ปรับหัวข้ออื่นต่อได้');
              }}
              className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 cursor-pointer ${
                !draftSavedOnly
                  ? 'bg-[#FDF2F4] border-[#D4AF37] ring-1 ring-[#D4AF37]/40'
                  : 'bg-white border-[#EED0D6] hover:bg-[#FDF2F4]/60'
              }`}
            >
              <div>
                <p className="text-sm font-bold text-[#1B4332]">แสดงโพสต์ทั้งหมดในหน้าฟีด</p>
                <p className="text-[11.5px] text-[#4C6B5D]">
                  ดูเรื่องราวและโพสต์อัปเดตล่าสุดจากทุกคนตามลำดับเวลา
                </p>
              </div>
              {!draftSavedOnly && <Check className="w-4.5 h-4.5 text-[#1B4332] shrink-0" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setDraftSavedOnly(true);
                setInlineStatus('เลือกดูเฉพาะโพสต์ที่บันทึกไว้แล้ว · ปรับหัวข้ออื่นต่อได้');
              }}
              className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 cursor-pointer ${
                draftSavedOnly
                  ? 'bg-[#FDF2F4] border-[#D4AF37] ring-1 ring-[#D4AF37]/40'
                  : 'bg-white border-[#EED0D6] hover:bg-[#FDF2F4]/60'
              }`}
            >
              <div>
                <p className="text-sm font-bold text-[#1B4332]">ดูเฉพาะโพสต์ที่บันทึกไว้</p>
                <p className="text-[11.5px] text-[#4C6B5D]">
                  กรองแสดงเฉพาะโพสต์ที่คุณกดบันทึกไว้บนหน้าฟีด
                </p>
              </div>
              {draftSavedOnly && <Check className="w-4.5 h-4.5 text-[#1B4332] shrink-0" />}
            </button>
          </div>
        )}
        </div>

        {/* Pinned Footer Bar: Return to menu / Save & Close all pending changes in one pass */}
        {showPinnedFooter && (
          <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-[#F1DCE1] bg-[#FFFDFD]">
            {view !== 'root' ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleNavigateBack();
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#FDF2F4] hover:bg-[#F5DCE2] text-xs font-bold text-[#1B4332] inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>กลับไปเลือกหัวข้ออื่น</span>
              </button>
            ) : (
              <span className="text-[11.5px] font-semibold text-[#4C6B5D] tabular-nums">
                {pendingChangesCount > 0
                  ? `เลือกปรับแล้ว ${pendingChangesCount} รายการ`
                  : 'ปรับได้หลายหัวข้อก่อนกดปิด'}
              </span>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleCloseModal();
              }}
              className={`min-h-[40px] px-4 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer touch-manipulation shrink-0 ${
                pendingChangesCount > 0
                  ? 'bg-[#D4AF37] hover:bg-[#C39B28] text-white'
                  : 'bg-[#1B4332] hover:bg-[#143527] text-[#F5DC8E]'
              }`}
            >
              {pendingChangesCount > 0
                ? `บันทึกและปิด (${pendingChangesCount})`
                : 'เสร็จสิ้น'}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
