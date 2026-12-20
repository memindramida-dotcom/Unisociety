import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Play,
  Plus,
  SlidersHorizontal,
  Video,
} from 'lucide-react';
import type { UserIdentity } from '../../types/popsocial';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAccountSync } from '../../context/AccountSyncContext';
import { FeedPersonAvatar } from './FeedArtwork';
import { STORY_GRADIENT_CLASSES, VerticalSceneArtwork } from './StoriesClipsArtwork';
import {
  formatThaiCompactCount,
  getStoryEffectFilterClass,
  getStoryEffectOverlayTintClass,
  type FeedPopClipItem,
  type FeedStoryItem,
  type StoryPrivacyLevel,
} from './storiesAndClipsData';
import { StoryViewerModal } from './StoryViewerModal';
import { StoryArchiveModal } from './StoryArchiveModal';
import { PopClipsViewerModal } from './PopClipsViewerModal';
import { CreateStoryOrClipModal } from './CreateStoryOrClipModal';
import { StoryCreationFlowModal } from './StoryCreationFlowModal';
import { formatThaiRelativeTime } from '../../utils/relativeTime';
import { storyAudioEngine } from '../../utils/storyMusicEngine';

interface FeedStoriesAndClipsShelfProps {
  user: UserIdentity;
  onOpenPopStudio: () => void;
  onOpenPagesAndGroups?: () => void;
}

type ShelfTab = 'stories' | 'popclips';

export const FeedStoriesAndClipsShelf: React.FC<FeedStoriesAndClipsShelfProps> = ({
  user,
  onOpenPopStudio,
  onOpenPagesAndGroups,
}) => {
  const { announce } = useAccessibility();
  const {
    currentUserId,
    isOwnPost,
    setPostsSynced,
    stories,
    archivedStories,
    clips,
    publishStories,
    updateStoryPrivacy,
    archiveStoryEarly,
    deleteActiveStory,
    deleteArchivedStory,
    repostArchivedStory,
    addPopClip,
    updatePopClip,
    effectiveUser,
  } = useAccountSync();

  // Default active tab = "สตอรี่" (matches Facebook Feed behavior)
  const [activeTab, setActiveTab] = useState<ShelfTab>('stories');
  const [seenStoryIds, setSeenStoryIds] = useState<Record<string, boolean>>({});

  // Full-screen viewers, archive & creator modal states
  const [activeStoryIndex, setActiveStoryIndex] = useState<number | null>(null);
  const [watchingArchiveIndex, setWatchingArchiveIndex] = useState<number | null>(null);
  const [storyArchiveModalTab, setStoryArchiveModalTab] = useState<'archive' | 'active' | null>(
    null
  );
  const [activeClipViewer, setActiveClipViewer] = useState<{
    index: number;
    exploreMode: boolean;
  } | null>(null);
  const [createMode, setCreateMode] = useState<'story' | 'clip' | null>(null);

  const [shelfToast, setShelfToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [isDraggingRow, setIsDraggingRow] = useState(false);
  const dragScrollRef = useRef<{
    active: boolean;
    pointerId: number;
    captured: boolean;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    captured: false,
    startX: 0,
    startScrollLeft: 0,
    moved: false,
  });
  const suppressNextClickRef = useRef(false);

  // Always reflect the latest synced profile photo immediately across Desktop & Mobile
  const latestProfilePhotoUrl = effectiveUser.avatarUrl || user.avatarUrl;

  const ownActiveStories = useMemo(() => stories.filter((s) => s.isOwn), [stories]);

  useEffect(() => {
    return () => {
      storyAudioEngine.stop();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Dynamic horizontal overflow tracking for PC/Desktop arrows & edge cues
  const updateScrollEdges = useCallback(() => {
    const el = rowRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(maxScroll - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const rafId = window.requestAnimationFrame(updateScrollEdges);
    const onScroll = () => updateScrollEdges();
    const onResize = () => updateScrollEdges();

    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => updateScrollEdges());
      observer.observe(el);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
    };
  }, [updateScrollEdges, activeTab, stories.length, clips.length]);

  const showShelfNotice = useCallback(
    (msg: string) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setShelfToast(msg);
      announce(msg);
      toastTimerRef.current = window.setTimeout(() => {
        setShelfToast(null);
        toastTimerRef.current = null;
      }, 2800);
    },
    [announce]
  );

  const handleMarkStorySeen = useCallback((storyId: string) => {
    setSeenStoryIds((prev) => (prev[storyId] ? prev : { ...prev, [storyId]: true }));
  }, []);

  const handlePublishStories = (newStories: FeedStoryItem[]) => {
    if (newStories.length === 0) return;
    publishStories(newStories);
    setCreateMode(null);
    setActiveTab('stories');
    rowRef.current?.scrollTo({ left: 0, behavior: 'smooth' });

    showShelfNotice(
      newStories.length > 1
        ? `แชร์สตอรี่ใหม่ ${newStories.length} รายการลงหน้าฟีดแล้ว (แสดงครบ 24 ชม. จะย้ายเข้าคลังอัตโนมัติ)`
        : 'แชร์สตอรี่ของคุณลงหน้าฟีดแล้ว (แสดงครบ 24 ชม. จะย้ายเข้าคลังสตอรี่อัตโนมัติ)'
    );
  };

  const handleDeleteActiveStory = useCallback(
    (storyId: string) => {
      storyAudioEngine.stop();
      deleteActiveStory(storyId);
      showShelfNotice('ลบสตอรี่ออกจากหน้าฟีดเรียบร้อยแล้ว');
    },
    [deleteActiveStory, showShelfNotice]
  );

  const handleArchiveActiveStory = useCallback(
    (storyId: string) => {
      storyAudioEngine.stop();
      archiveStoryEarly(storyId);
      showShelfNotice('ย้ายสตอรี่เก็บเข้าคลังสตอรี่แล้ว (ดูย้อนหลังได้ตลอด)');
    },
    [archiveStoryEarly, showShelfNotice]
  );

  const handleUpdateStoryPrivacy = useCallback(
    (storyId: string, privacy: StoryPrivacyLevel) => {
      updateStoryPrivacy(storyId, privacy);
    },
    [updateStoryPrivacy]
  );

  const handleRepostArchivedStory = useCallback(
    (story: FeedStoryItem) => {
      storyAudioEngine.stop();
      repostArchivedStory(story);
      setStoryArchiveModalTab(null);
      setActiveTab('stories');
      rowRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
      showShelfNotice('แชร์สตอรี่จากคลังลงหน้าฟีด 24 ชม. อีกครั้งแล้ว');
    },
    [repostArchivedStory, showShelfNotice]
  );

  const handleDeleteArchivedStory = useCallback(
    (storyId: string) => {
      storyAudioEngine.stop();
      deleteArchivedStory(storyId);
      showShelfNotice('ลบสตอรี่ออกจากคลังสตอรี่ถาวรแล้ว');
    },
    [deleteArchivedStory, showShelfNotice]
  );

  const handlePublishClip = (newClip: FeedPopClipItem) => {
    addPopClip(newClip);
    setCreateMode(null);
    setActiveTab('popclips');
    rowRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
    showShelfNotice('เผยแพร่คลิป PopClips ของคุณเรียบร้อยแล้ว');
  };

  const handleToggleClipLike = (clipId: string) => {
    const target = clips.find((c) => c.id === clipId);
    if (!target) return;
    const nextLiked = !target.likedByMe;
    updatePopClip({
      ...target,
      likedByMe: nextLiked,
      likesCount: nextLiked ? target.likesCount + 1 : Math.max(0, target.likesCount - 1),
    });
  };

  const handleToggleClipFollow = (clipId: string) => {
    const target = clips.find((c) => c.id === clipId);
    if (!target) return;
    const isOwnClip = Boolean(
      target.isOwn ||
        (currentUserId && target.authorId === currentUserId) ||
        target.authorId === 'local-owner'
    );
    if (isOwnClip) return;

    const nextFollow = !target.isFollowing;
    // Sync across all non-own PopClips by the same creator
    clips.forEach((c) => {
      const own = Boolean(
        c.isOwn || (currentUserId && c.authorId === currentUserId) || c.authorId === 'local-owner'
      );
      if (own) return;
      const sameCreator =
        c.id === clipId ||
        (Boolean(target.authorId) && c.authorId === target.authorId) ||
        c.authorName === target.authorName;
      if (sameCreator && c.isFollowing !== nextFollow) {
        updatePopClip({ ...c, isFollowing: nextFollow });
      }
    });
    // Also sync with Feed posts by the same non-own creator
    setPostsSynced((prev) =>
      prev.map((p) => {
        if (isOwnPost(p)) return p;
        const sameCreator =
          (Boolean(target.authorId) && p.authorId === target.authorId) ||
          p.authorName === target.authorName;
        return sameCreator ? { ...p, isFollowing: nextFollow } : p;
      })
    );
  };

  const handleToggleClipSave = (clipId: string) => {
    const target = clips.find((c) => c.id === clipId);
    if (!target) return;
    updatePopClip({ ...target, savedByMe: !target.savedByMe });
  };

  const handleShareClip = (clipId: string) => {
    const target = clips.find((c) => c.id === clipId);
    if (!target) return;
    updatePopClip({ ...target, sharesCount: target.sharesCount + 1 });
  };

  const handleAddClipComment = (clipId: string, text: string) => {
    const target = clips.find((c) => c.id === clipId);
    if (!target) return;
    const now = Date.now();
    updatePopClip({
      ...target,
      comments: [
        ...target.comments,
        {
          id: `clip-c-${now}`,
          author: effectiveUser.displayName,
          authorAvatar: 'ramida',
          text,
          timeAgo: formatThaiRelativeTime(now, now),
          createdAt: now,
        },
      ],
    });
  };

  const scrollRow = (direction: 'left' | 'right') => {
    const el = rowRef.current;
    if (!el) return;
    const step = Math.max(260, Math.round(el.clientWidth * 0.72));
    el.scrollBy({
      left: direction === 'right' ? step : -step,
      behavior: 'smooth',
    });
  };

  // Support Shift + Mouse Wheel horizontal scrolling on PC while keeping vertical page scrolling natural
  const handleRowWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = rowRef.current;
    if (!el) return;
    if (e.shiftKey && Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      el.scrollLeft += e.deltaY;
      updateScrollEdges();
    }
  };

  // Smooth horizontal drag-to-scroll for mouse/pen while letting touchscreens use native OS momentum physics
  const handleRowPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    const el = rowRef.current;
    if (!el) return;
    dragScrollRef.current = {
      active: true,
      pointerId: e.pointerId,
      captured: false,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      moved: false,
    };
  };

  const handleRowPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragScrollRef.current;
    const el = rowRef.current;
    if (!drag.active || !el || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) > 6) {
      drag.moved = true;
      setIsDraggingRow(true);
      if (!drag.captured) {
        try {
          el.setPointerCapture(e.pointerId);
          drag.captured = true;
        } catch {
          // Ignore if pointer capture is unavailable
        }
      }
    }

    if (drag.moved) {
      el.scrollLeft = drag.startScrollLeft - dx;
    }
  };

  const handleRowPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragScrollRef.current;
    const el = rowRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const didMove = drag.moved;
    if (drag.captured && el) {
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }

    dragScrollRef.current.active = false;
    dragScrollRef.current.captured = false;
    dragScrollRef.current.moved = false;
    setIsDraggingRow(false);
    updateScrollEdges();

    if (didMove) {
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);
    }
  };

  const handleRowClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressNextClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressNextClickRef.current = false;
    }
  };

  // Show up to 5 featured PopClips in the horizontal feed preview row before the "ดูคลิป PopClips เพิ่มเติม" card
  // (All clips remain continuously scrollable inside PopClipsViewerModal!)
  const shelfPreviewClips = useMemo(() => clips.slice(0, 5), [clips]);

  return (
    <>
      <section
        aria-label="สตอรี่และ PopClips"
        className="bg-white/95 rounded-[22px] border border-[#EED8DC] shadow-[0_10px_28px_-14px_rgba(27,67,50,0.14)] overflow-hidden"
      >
        {/* Top Horizontal Tabs: สตอรี่ (Default) | PopClips | 📄 เพจ & กลุ่ม */}
        <div
          role="tablist"
          aria-label="สลับระหว่างสตอรี่, PopClips และเพจและกลุ่ม"
          className={`grid ${onOpenPagesAndGroups ? 'grid-cols-3' : 'grid-cols-2'} border-b border-[#F2DFE4] px-2 pt-1.5`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'stories'}
            onClick={() => {
              storyAudioEngine.stop();
              setActiveTab('stories');
              rowRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
            }}
            className={`relative min-h-[46px] flex items-center justify-center gap-1.5 sm:gap-2 text-xs sm:text-[15px] font-extrabold rounded-t-xl transition-colors cursor-pointer ${
              activeTab === 'stories'
                ? 'text-[#1B4332]'
                : 'text-[#5D766A] hover:bg-[#FDF2F4]/80 hover:text-[#1B4332]'
            }`}
          >
            <BookOpen
              className={`w-4 h-4 sm:w-4.5 sm:h-4.5 ${
                activeTab === 'stories' ? 'text-[#D4AF37]' : 'text-[#7C9388]'
              }`}
            />
            <span>สตอรี่</span>
            {activeTab === 'stories' && (
              <span
                className="absolute bottom-0 inset-x-3 sm:inset-x-4 h-[3px] rounded-t-full bg-[#1B4332]"
                aria-hidden="true"
              />
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'popclips'}
            onClick={() => {
              storyAudioEngine.stop();
              setActiveTab('popclips');
              rowRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
            }}
            className={`relative min-h-[46px] flex items-center justify-center gap-1.5 sm:gap-2 text-xs sm:text-[15px] font-extrabold rounded-t-xl transition-colors cursor-pointer ${
              activeTab === 'popclips'
                ? 'text-[#1B4332]'
                : 'text-[#5D766A] hover:bg-[#FDF2F4]/80 hover:text-[#1B4332]'
            }`}
          >
            <Clapperboard
              className={`w-4 h-4 sm:w-4.5 sm:h-4.5 ${
                activeTab === 'popclips' ? 'text-[#D4AF37]' : 'text-[#7C9388]'
              }`}
            />
            <span>PopClips</span>
            {activeTab === 'popclips' && (
              <span
                className="absolute bottom-0 inset-x-3 sm:inset-x-4 h-[3px] rounded-t-full bg-[#1B4332]"
                aria-hidden="true"
              />
            )}
          </button>

          {onOpenPagesAndGroups && (
            <button
              type="button"
              role="tab"
              aria-selected={false}
              onClick={() => {
                storyAudioEngine.stop();
                announce('เปิดหน้าเพจและกลุ่มคอมมูนิตี้');
                onOpenPagesAndGroups();
              }}
              className="relative min-h-[46px] flex items-center justify-center gap-1.5 text-xs sm:text-[14.5px] font-extrabold rounded-t-xl text-[#0E4D34] hover:bg-[#FDF2F4] transition-colors cursor-pointer"
            >
              <span>📄 เพจ & กลุ่ม</span>
            </button>
          )}
        </div>

        {/* Slim Utility Bar: Story Archive & Own Story Management + Desktop Quick Horizontal Steppers */}
        <div className="px-3 sm:px-3.5 pt-2.5 pb-0.5 flex items-center justify-between gap-2 flex-wrap">
          {activeTab === 'stories' ? (
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setStoryArchiveModalTab('archive')}
                className="px-2.5 py-1 rounded-xl bg-[#FDF2F4] hover:bg-[#F6E1E6] border border-[#E8CFD5] text-[11.5px] font-extrabold text-[#1B4332] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5 text-[#B68E27] shrink-0" />
                <span>คลังสตอรี่ ({archivedStories.length})</span>
              </button>

              {ownActiveStories.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStoryArchiveModalTab('active')}
                  className="px-2.5 py-1 rounded-xl bg-[#EEF7F1] hover:bg-[#E1F1E7] border border-[#C6E2D1] text-[11.5px] font-extrabold text-[#1B4332] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#1B4332] shrink-0" />
                  <span>จัดการสตอรี่ของฉัน ({ownActiveStories.length})</span>
                </button>
              )}
            </div>
          ) : (
            <span className="text-[11.5px] font-bold text-[#5A7569]">
              เลื่อนชมคลิปสั้นแนวตั้งในชุมชน PopSocial
            </span>
          )}

          {/* Desktop Quick Prev/Next Controls (Always reachable on PC without overlapping cards) */}
          <div className="hidden sm:flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={() => scrollRow('left')}
              disabled={!canScrollLeft}
              aria-label="เลื่อนรายการไปทางซ้าย"
              title="เลื่อนไปทางซ้าย"
              className="w-7 h-7 rounded-full bg-[#FDF2F4] hover:bg-[#1B4332] hover:text-[#F6DE92] border border-[#D4AF37]/65 text-[#1B4332] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-[#FDF2F4] disabled:hover:text-[#1B4332]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollRow('right')}
              disabled={!canScrollRight}
              aria-label="เลื่อนรายการไปทางขวา"
              title="เลื่อนไปทางขวา"
              className="w-7 h-7 rounded-full bg-[#FDF2F4] hover:bg-[#1B4332] hover:text-[#F6DE92] border border-[#D4AF37]/65 text-[#1B4332] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-[#FDF2F4] disabled:hover:text-[#1B4332]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Inline Toast Feedback */}
        {shelfToast && (
          <div className="mx-3 sm:mx-3.5 mt-2 px-4 py-2 rounded-xl bg-[#1B4332] text-[#F6DE92] text-xs font-bold text-center">
            {shelfToast}
          </div>
        )}

        {/* Horizontal Scrollable Cards Viewport */}
        <div className="relative p-3 sm:p-3.5">
          {/* Desktop Left Edge Fade + Prominent Floating Previous Arrow */}
          {canScrollLeft && (
            <>
              <div
                aria-hidden="true"
                className="hidden sm:block pointer-events-none absolute inset-y-3 left-3 w-12 z-10 rounded-l-2xl bg-gradient-to-r from-white/90 via-white/45 to-transparent"
              />
              <button
                type="button"
                onClick={() => scrollRow('left')}
                aria-label="เลื่อนรายการก่อนหน้า"
                className="hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#1B4332]/92 hover:bg-[#143527] border-2 border-[#D4AF37] text-[#F6DE92] shadow-lg items-center justify-center transition-transform hover:scale-105 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5 stroke-[2.5]" />
              </button>
            </>
          )}

          {/* Desktop Right Edge Fade + Prominent Floating Next Arrow */}
          {canScrollRight && (
            <>
              <div
                aria-hidden="true"
                className="hidden sm:block pointer-events-none absolute inset-y-3 right-3 w-12 z-10 rounded-r-2xl bg-gradient-to-l from-white/90 via-white/45 to-transparent"
              />
              <button
                type="button"
                onClick={() => scrollRow('right')}
                aria-label="เลื่อนดูรายการถัดไป"
                className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#1B4332]/92 hover:bg-[#143527] border-2 border-[#D4AF37] text-[#F6DE92] shadow-lg items-center justify-center transition-transform hover:scale-105 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5 stroke-[2.5]" />
              </button>
            </>
          )}

          <div
            ref={rowRef}
            role="tabpanel"
            onPointerDown={handleRowPointerDown}
            onPointerMove={handleRowPointerMove}
            onPointerUp={handleRowPointerEnd}
            onPointerCancel={handleRowPointerEnd}
            onClickCapture={handleRowClickCapture}
            onWheel={handleRowWheel}
            onDragStart={(e) => e.preventDefault()}
            className={`flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto pb-1 touch-scroll-x select-none ${
              isDraggingRow ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            {activeTab === 'stories' ? (
              <>
                {/* 1. First Card (Leftmost): "สร้างสตอรี่" */}
                <button
                  type="button"
                  onClick={() => setCreateMode('story')}
                  aria-label="สร้างสตอรี่ใหม่"
                  className="snap-start w-[114px] sm:w-[126px] h-[196px] sm:h-[214px] shrink-0 rounded-2xl overflow-hidden bg-white border border-[#E8CFD5] shadow-xs flex flex-col group cursor-pointer hover:border-[#D4AF37] transition-all"
                >
                  {/* Top User Profile Photo Area (~68%) */}
                  <div className="relative flex-1 w-full overflow-hidden bg-[#FDF2F4]">
                    {latestProfilePhotoUrl ? (
                      <img
                        src={latestProfilePhotoUrl}
                        alt={`รูปโปรไฟล์ ${user.displayName}`}
                        draggable={false}
                        className="w-full h-full object-cover block group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-[#FDF2F4] to-[#F3D8DF] group-hover:scale-105 transition-transform duration-300">
                        <FeedPersonAvatar
                          variant="ramida"
                          name={user.displayName}
                          sizeClass="w-24 h-24 sm:w-28 sm:h-28"
                        />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/5 group-hover:bg-black/10 transition-colors pointer-events-none" />
                  </div>

                  {/* Bottom White Area (~32%) with Circular '+' Button on Seam */}
                  <div className="relative pt-5 pb-2.5 px-2 bg-white flex flex-col items-center justify-end shrink-0">
                    <span className="absolute -top-4.5 left-1/2 -translate-x-1/2 w-9 h-9 rounded-full bg-[#1B4332] group-hover:bg-[#143527] border-[3.5px] border-white text-[#F6DE92] flex items-center justify-center shadow-md transition-transform group-hover:scale-105">
                      <Plus className="w-5 h-5 stroke-[2.8]" />
                    </span>
                    <span className="text-xs font-extrabold text-[#1B4332] leading-tight text-center">
                      สร้างสตอรี่
                    </span>
                  </div>
                </button>

                {/* 2. Community & User Story Cards */}
                {stories.map((story, idx) => {
                  const isSeen = Boolean(seenStoryIds[story.id]);
                  return (
                    <button
                      key={story.id}
                      type="button"
                      onClick={() => {
                        setActiveStoryIndex(idx);
                        announce(`กำลังรับชมสตอรี่ของ ${story.authorName}`);
                      }}
                      aria-label={`ดูสตอรี่ของ ${story.authorName}`}
                      className="snap-start relative w-[114px] sm:w-[126px] h-[196px] sm:h-[214px] shrink-0 rounded-2xl overflow-hidden border border-[#E8CFD5] shadow-xs group cursor-pointer text-left"
                    >
                      {/* Full-Bleed Vertical Background */}
                      <div
                        className={`absolute inset-0 transition-transform duration-300 group-hover:scale-105 ${getStoryEffectFilterClass(
                          story.effectId
                        )}`}
                      >
                        {story.mediaKind === 'image' && story.mediaUrl ? (
                          <img
                            src={story.mediaUrl}
                            alt={story.caption || `สตอรี่ของ ${story.authorName}`}
                            draggable={false}
                            className="w-full h-full object-cover object-top block"
                          />
                        ) : story.mediaKind === 'video' && story.posterUrl ? (
                          <img
                            src={story.posterUrl}
                            alt={story.caption || `ตัวอย่างวิดีโอสตอรี่ของ ${story.authorName}`}
                            draggable={false}
                            loading="lazy"
                            className="w-full h-full object-cover object-top block"
                          />
                        ) : story.mediaKind === 'video' ? (
                          <div className="relative w-full h-full bg-gradient-to-br from-[#1B4332] via-[#133325] to-[#091C14] flex flex-col items-center justify-center gap-1.5 p-2 text-center">
                            <span className="w-9 h-9 rounded-full bg-black/45 border border-[#D4AF37]/80 text-[#F5DC8E] flex items-center justify-center">
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            </span>
                            <span className="text-[10px] font-bold text-[#F5DC8E]/90">วิดีโอสตอรี่</span>
                          </div>
                        ) : story.mediaKind === 'text' ? (
                          <div
                            className={`w-full h-full flex items-center justify-center p-3 text-center ${
                              STORY_GRADIENT_CLASSES[story.gradientId ?? 'emerald-gold']
                            }`}
                          >
                            <p className="text-[11px] font-extrabold text-white leading-snug line-clamp-4">
                              {story.caption ||
                                story.overlays?.find((o) => o.kind === 'text')?.content ||
                                'สตอรี่ข้อความ'}
                            </p>
                          </div>
                        ) : (
                          <VerticalSceneArtwork sceneId={story.sceneId ?? 'ari-latte-pour'} />
                        )}
                      </div>

                      {/* Effect Atmosphere Tint Layer */}
                      {getStoryEffectOverlayTintClass(story.effectId) && (
                        <div
                          className={`absolute inset-0 pointer-events-none ${getStoryEffectOverlayTintClass(
                            story.effectId
                          )}`}
                          aria-hidden="true"
                        />
                      )}

                      {/* Subtle Top & Bottom Scrim for Legibility */}
                      <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/40 to-transparent pointer-events-none" />
                      <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/35 to-transparent pointer-events-none" />

                      {/* Top-Left Circular User Avatar with Prominent Story Status Ring */}
                      <div
                        className={`absolute top-2.5 left-2.5 z-10 p-[2.5px] rounded-full shadow-md ${
                          isSeen
                            ? 'bg-white/75'
                            : 'bg-gradient-to-br from-[#F7DE91] via-[#D4AF37] to-[#1B4332]'
                        }`}
                      >
                        <div className="p-[1.5px] rounded-full bg-white">
                          {(story.isOwn ? latestProfilePhotoUrl : story.authorAvatarUrl) ? (
                            <img
                              src={story.isOwn ? latestProfilePhotoUrl : story.authorAvatarUrl}
                              alt={story.isOwn ? effectiveUser.displayName : story.authorName}
                              draggable={false}
                              className="w-8 h-8 rounded-full object-cover object-top block"
                            />
                          ) : (
                            <FeedPersonAvatar
                              variant={story.authorAvatar}
                              name={story.isOwn ? effectiveUser.displayName : story.authorName}
                              sizeClass="w-8 h-8"
                            />
                          )}
                        </div>
                      </div>

                      {/* Bottom Author Name */}
                      <div className="absolute inset-x-0 bottom-0 z-10 px-2.5 pb-2.5 pt-4">
                        <p className="text-xs font-bold text-white leading-tight line-clamp-2 drop-shadow-xs">
                          {story.isOwn ? 'สตอรี่ของคุณ' : story.authorName}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </>
            ) : (
              <>
                {/* 1. First Card (Leftmost): "สร้างคลิป PopClips" */}
                <button
                  type="button"
                  onClick={() => setCreateMode('clip')}
                  aria-label="สร้างคลิป PopClips ใหม่"
                  className="snap-start relative w-[118px] sm:w-[130px] h-[204px] sm:h-[222px] shrink-0 rounded-2xl overflow-hidden bg-gradient-to-br from-[#1B4332] via-[#22543E] to-[#B68E27] border border-[#D4AF37]/80 shadow-xs flex flex-col items-center justify-center p-3 text-center group cursor-pointer"
                >
                  {/* Soft decorative sheen */}
                  <span
                    className="absolute -top-8 -right-8 w-24 h-24 rounded-full bg-[#F6DE92]/20 blur-md pointer-events-none"
                    aria-hidden="true"
                  />

                  {/* Center Video/Camera Icon with '+' Badge */}
                  <div className="relative">
                    <span className="w-13 h-13 rounded-full bg-white/15 group-hover:bg-white/25 border-2 border-[#F5DC8E] text-white flex items-center justify-center shadow-md transition-transform group-hover:scale-105">
                      <Video className="w-6 h-6 text-[#F6DE92]" />
                    </span>
                    <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#D4AF37] border-2 border-[#1B4332] text-white flex items-center justify-center shadow-sm">
                      <Plus className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  </div>

                  <span className="mt-3.5 text-xs sm:text-[12.5px] font-extrabold text-white leading-snug drop-shadow-xs">
                    สร้างคลิป PopClips
                  </span>
                  <span className="mt-1 text-[10px] font-semibold text-[#F5DC8E]/90">
                    วิดีโอสั้นแนวตั้ง
                  </span>
                </button>

                {/* 2. Community PopClips Vertical Video Cards */}
                {shelfPreviewClips.map((clip, idx) => (
                  <button
                    key={clip.id}
                    type="button"
                    onClick={() => {
                      setActiveClipViewer({ index: idx, exploreMode: false });
                      announce(`กำลังเปิดคลิป PopClips ของ ${clip.authorName}`);
                    }}
                    aria-label={`รับชม PopClips: ${clip.title} (${formatThaiCompactCount(clip.viewsCount)} ครั้ง)`}
                    className="snap-start relative w-[118px] sm:w-[130px] h-[204px] sm:h-[222px] shrink-0 rounded-2xl overflow-hidden border border-[#E8CFD5] shadow-xs group cursor-pointer text-left"
                  >
                    {/* Full-Bleed Vertical Video Cover */}
                    <div className="absolute inset-0 transition-transform duration-300 group-hover:scale-105">
                      {clip.mediaKind === 'video' && clip.posterUrl ? (
                        <img
                          src={clip.posterUrl}
                          alt={clip.title}
                          draggable={false}
                          loading="lazy"
                          className="w-full h-full object-cover block"
                        />
                      ) : clip.mediaKind === 'video' ? (
                        <div className="relative w-full h-full bg-gradient-to-br from-[#1B4332] via-[#123124] to-[#081A12] flex items-center justify-center">
                          <VerticalSceneArtwork sceneId={clip.sceneId ?? 'matcha-craft-bar'} />
                        </div>
                      ) : clip.mediaKind === 'image' && clip.mediaUrl ? (
                        <img
                          src={clip.mediaUrl}
                          alt={clip.title}
                          draggable={false}
                          className="w-full h-full object-cover block"
                        />
                      ) : (
                        <VerticalSceneArtwork sceneId={clip.sceneId ?? 'matcha-craft-bar'} />
                      )}
                    </div>

                    {/* Top-right subtle clip duration pill */}
                    <span className="absolute top-2 right-2 z-10 px-1.5 py-0.5 rounded-md bg-black/45 text-[10px] font-bold text-white/95 tabular-nums">
                      {clip.durationLabel}
                    </span>

                    {/* Bottom Scrim + View Count Bottom-Left (Matches Facebook Reels) */}
                    <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/82 via-black/35 to-transparent pointer-events-none" />
                    <div className="absolute inset-x-0 bottom-0 z-10 px-2.5 pb-2.5 flex items-center gap-1 text-white">
                      <Play className="w-3.5 h-3.5 fill-white text-white shrink-0 drop-shadow-xs" />
                      <span className="text-xs font-extrabold tracking-tight tabular-nums drop-shadow-xs truncate">
                        {formatThaiCompactCount(clip.viewsCount)}
                      </span>
                    </div>
                  </button>
                ))}

                {/* 3. Last Card (Rightmost): "ดูคลิป PopClips เพิ่มเติม" */}
                <button
                  type="button"
                  onClick={() => {
                    setActiveClipViewer({ index: 0, exploreMode: true });
                    announce('เปิดหน้าชมคลิป PopClips เพิ่มเติมทั้งหมด');
                  }}
                  aria-label="ดูคลิป PopClips เพิ่มเติม"
                  className="snap-start w-[118px] sm:w-[130px] h-[204px] sm:h-[222px] shrink-0 rounded-2xl bg-[#FDF2F4] hover:bg-[#F7E1E6] border-2 border-dashed border-[#D4AF37]/75 flex flex-col items-center justify-center gap-3 p-3 text-center transition-colors group cursor-pointer"
                >
                  <span className="w-12 h-12 rounded-full bg-[#1B4332] group-hover:bg-[#133325] border-2 border-[#D4AF37] text-[#F6DE92] flex items-center justify-center shadow-sm transition-transform group-hover:translate-x-0.5">
                    <ArrowRight className="w-5 h-5 stroke-[2.5]" />
                  </span>
                  <span className="text-xs font-extrabold text-[#1B4332] leading-snug">
                    ดูคลิป PopClips เพิ่มเติม
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Full-Screen Active Story Viewer (with Own Story Management & Deletion) */}
      {activeStoryIndex !== null && (
        <StoryViewerModal
          stories={stories}
          initialIndex={activeStoryIndex}
          onClose={() => setActiveStoryIndex(null)}
          onMarkSeen={handleMarkStorySeen}
          onDeleteStory={handleDeleteActiveStory}
          onArchiveStory={handleArchiveActiveStory}
          onUpdateStoryPrivacy={handleUpdateStoryPrivacy}
        />
      )}

      {/* Full-Screen Archived Story Viewer */}
      {watchingArchiveIndex !== null && archivedStories.length > 0 && (
        <StoryViewerModal
          stories={archivedStories}
          initialIndex={watchingArchiveIndex}
          onClose={() => setWatchingArchiveIndex(null)}
          onMarkSeen={() => {}}
          onDeleteStory={handleDeleteArchivedStory}
          onUpdateStoryPrivacy={handleUpdateStoryPrivacy}
          isArchiveMode
        />
      )}

      {/* Story Archive & Own Story Management Modal */}
      {storyArchiveModalTab !== null && (
        <StoryArchiveModal
          activeOwnStories={ownActiveStories}
          archivedStories={archivedStories}
          initialTab={storyArchiveModalTab}
          onClose={() => setStoryArchiveModalTab(null)}
          onCreateStory={() => setCreateMode('story')}
          onWatchActiveStory={(storyId) => {
            const idx = stories.findIndex((s) => s.id === storyId);
            if (idx >= 0) {
              setStoryArchiveModalTab(null);
              setActiveStoryIndex(idx);
            }
          }}
          onWatchArchivedStory={(idx) => {
            setWatchingArchiveIndex(idx);
          }}
          onArchiveActiveStory={handleArchiveActiveStory}
          onRepostArchivedStory={handleRepostArchivedStory}
          onDeleteActiveStory={handleDeleteActiveStory}
          onDeleteArchivedStory={handleDeleteArchivedStory}
          onUpdateStoryPrivacy={handleUpdateStoryPrivacy}
        />
      )}

      {/* Full-Screen Vertical PopClips Viewer / Explore Feed */}
      {activeClipViewer !== null && (
        <PopClipsViewerModal
          clips={clips}
          initialIndex={activeClipViewer.index}
          exploreMode={activeClipViewer.exploreMode}
          user={effectiveUser}
          currentUserId={currentUserId}
          onClose={() => setActiveClipViewer(null)}
          onOpenCreateClip={() => {
            setActiveClipViewer(null);
            setCreateMode('clip');
          }}
          onToggleLike={handleToggleClipLike}
          onToggleFollow={handleToggleClipFollow}
          onToggleSave={handleToggleClipSave}
          onShareClip={handleShareClip}
          onAddComment={handleAddClipComment}
        />
      )}

      {/* Full Facebook-Style Story Creation & Editing Flow */}
      {createMode === 'story' && (
        <StoryCreationFlowModal
          user={user}
          userAvatarUrl={latestProfilePhotoUrl}
          onClose={() => setCreateMode(null)}
          onPublishStories={handlePublishStories}
        />
      )}

      {/* Create PopClip Modal (Unchanged) */}
      {createMode === 'clip' && (
        <CreateStoryOrClipModal
          mode="clip"
          user={user}
          userAvatarUrl={latestProfilePhotoUrl}
          onClose={() => setCreateMode(null)}
          onPublishStory={(s) => handlePublishStories([s])}
          onPublishClip={handlePublishClip}
          onOpenPopStudio={onOpenPopStudio}
        />
      )}
    </>
  );
};
