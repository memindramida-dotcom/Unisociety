import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  FileText,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { PageDetailView } from './PageDetailView';
import { GroupDetailView } from './GroupDetailView';
import type { CanonicalReactionKind } from '../../types/feed';
import { useAccountSync } from '../../context/AccountSyncContext';
import {
  PAGE_CATEGORIES,
  STORAGE_KEY_COMMUNITY_GROUPS,
  STORAGE_KEY_FOLLOWED_PAGES,
  STORAGE_KEY_GROUP_POSTS,
  STORAGE_KEY_PAGES_LIST,
  addPagePostFeedComment,
  deletePagePostFeedComment,
  editPagePostFeedComment,
  emitPagesSyncEvent,
  formatNowThaiTimestamp,
  formatThaiLargeNumber,
  loadCommunityGroups,
  loadFollowedPages,
  loadGroupPosts,
  loadPagesList,
  pinPagePostFeedComment,
  reactPagePostFeedComment,
  type CommunityGroupItem,
  type CommunityGroupPost,
  type CreatorPageItem,
  type CreatorPagePost,
  type GroupPrivacyType,
  type PageCategoryId,
} from './pagesAndGroupsTypes';

interface PagesAndGroupsHubProps {
  currentUserName: string;
  initialTab?: 'pages' | 'groups';
  initialPageId?: string | null;
  onClose: () => void;
}

export const PagesAndGroupsHub: React.FC<PagesAndGroupsHubProps> = ({
  currentUserName,
  initialTab = 'pages',
  initialPageId = null,
  onClose,
}) => {
  const { effectiveUser, currentUserId } = useAccountSync();

  // Persisted State (exact localStorage keys: pagesList, followedPages, communityGroups, groupPosts)
  const [pagesList, setPagesList] = useState<CreatorPageItem[]>(() => loadPagesList());
  const [followedPages, setFollowedPages] = useState<string[]>(() => loadFollowedPages());
  const [communityGroups, setCommunityGroups] = useState<CommunityGroupItem[]>(() =>
    loadCommunityGroups()
  );
  const [groupPosts, setGroupPosts] = useState<CommunityGroupPost[]>(() => loadGroupPosts());

  // Navigation & Filters
  const [activeTab, setActiveTab] = useState<'pages' | 'groups'>(
    initialPageId ? 'pages' : initialTab
  );
  const [selectedPageId, setSelectedPageId] = useState<string | null>(initialPageId);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [pageFilter, setPageFilter] = useState<'all' | 'following' | 'mine' | PageCategoryId>('all');
  const [groupFilter, setGroupFilter] = useState<'all' | 'joined' | 'public' | 'private'>('all');

  // Create Page Modal state
  const [createPageOpen, setCreatePageOpen] = useState(false);
  const [newPageName, setNewPageName] = useState('');
  const [newPageCategory, setNewPageCategory] = useState<PageCategoryId>('ครีเอเตอร์ดิจิทัล');
  const [newPageDesc, setNewPageDesc] = useState('');
  const [newPageAvatar, setNewPageAvatar] = useState<string | undefined>(undefined);
  const [newPageCover, setNewPageCover] = useState<string | undefined>(undefined);
  const pageAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const pageCoverInputRef = useRef<HTMLInputElement | null>(null);

  // Create Community Group Modal state
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupPrivacy, setNewGroupPrivacy] = useState<GroupPrivacyType>('public');
  const [newGroupCover, setNewGroupCover] = useState<string | undefined>(undefined);
  const groupCoverInputRef = useRef<HTMLInputElement | null>(null);

  const [hubToast, setHubToast] = useState('');

  const showToast = (msg: string) => {
    setHubToast(msg);
    window.setTimeout(() => setHubToast(''), 2800);
  };

  // Safe localStorage persistence + live cross-view sync with PopSocial Main Feed
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PAGES_LIST, JSON.stringify(pagesList));
      emitPagesSyncEvent();
    } catch {
      // ignore quota errors
    }
  }, [pagesList]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_FOLLOWED_PAGES, JSON.stringify(followedPages));
      emitPagesSyncEvent();
    } catch {
      // ignore
    }
  }, [followedPages]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_COMMUNITY_GROUPS, JSON.stringify(communityGroups));
    } catch {
      // ignore
    }
  }, [communityGroups]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_GROUP_POSTS, JSON.stringify(groupPosts));
    } catch {
      // ignore
    }
  }, [groupPosts]);

  // Helper to read uploaded image as DataURL
  const readFileAsDataUrl = (
    e: React.ChangeEvent<HTMLInputElement>,
    onLoaded: (dataUrl: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onLoaded(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // ==================== PAGE HANDLERS ====================
  const handleToggleFollowPage = (pageId: string) => {
    const alreadyFollowed = followedPages.includes(pageId);
    setFollowedPages((prev) =>
      alreadyFollowed ? prev.filter((id) => id !== pageId) : [...prev, pageId]
    );
    setPagesList((prev) =>
      prev.map((p) =>
        p.id === pageId
          ? {
              ...p,
              followersCount: Math.max(0, p.followersCount + (alreadyFollowed ? -1 : 1)),
            }
          : p
      )
    );
    const target = pagesList.find((p) => p.id === pageId);
    if (target) {
      showToast(
        alreadyFollowed
          ? `เลิกติดตามเพจ "${target.name}" แล้ว`
          : `✓ กำลังติดตามเพจ "${target.name}" แล้ว!`
      );
    }
  };

  const handleCreatePageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newPageName.trim();
    if (!name) return;

    const handleSlug =
      '@' +
      (name
        .toLowerCase()
        .replace(/[^a-z0-9ก-๙]+/g, '')
        .slice(0, 14) || 'mypage');

    const newPage: CreatorPageItem = {
      id: `page_${Date.now()}`,
      name,
      handle: handleSlug,
      category: newPageCategory,
      description:
        newPageDesc.trim() ||
        `เพจอย่างเป็นทางการของ ${name} ในหมวดหมู่ ${newPageCategory} — ติดตามอัปเดตและกิจกรรมดีๆ ได้ไม่จำกัด!`,
      aboutLocation: 'ประเทศไทย · PopSocial White-Zone',
      aboutWebsite: `popsocial.app/${handleSlug.slice(1)}`,
      avatarUrl: newPageAvatar,
      avatarInitials: name.slice(0, 2).toUpperCase(),
      avatarGradient: 'from-[#FF85CE] to-[#D4AF37]',
      coverUrl: newPageCover,
      coverGradient: 'from-[#0E4D34] via-[#1B5E43] to-[#D4AF37]',
      followersCount: 1,
      likesCount: 1,
      verifiedWhiteZone: true,
      isOwnedByMe: true,
      createdAt: 'สร้างเมื่อวันนี้',
      posts: [
        {
          id: `pp_welcome_${Date.now()}`,
          content: `🎉 ยินดีต้อนรับสู่หน้าเพจ "${name}"! ฝากกดติดตามเพจเพื่อรับข่าวสารและอัปเดตใหม่ๆ จาก ${currentUserName} ด้วยนะคะ ✨`,
          createdAt: formatNowThaiTimestamp(),
          likes: 1,
          likedByMe: true,
          comments: [],
        },
      ],
    };

    setPagesList((prev) => [newPage, ...prev]);
    setFollowedPages((prev) => [...prev, newPage.id]);
    setCreatePageOpen(false);
    setNewPageName('');
    setNewPageDesc('');
    setNewPageAvatar(undefined);
    setNewPageCover(undefined);
    setActiveTab('pages');
    setSelectedGroupId(null);
    setSelectedPageId(newPage.id);
    showToast(`สร้างเพจ "${newPage.name}" สำเร็จและเปิดหน้าเพจของคุณแล้ว! 🎉`);
  };

  const handleAddPagePost = (pageId: string, post: CreatorPagePost) => {
    setPagesList((prev) =>
      prev.map((p) => (p.id === pageId ? { ...p, posts: [post, ...p.posts] } : p))
    );
  };

  const handleToggleLikePagePost = (
    pageId: string,
    postId: string,
    reactionKind?: CanonicalReactionKind
  ) => {
    setPagesList((prev) =>
      prev.map((p) => {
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
      })
    );
  };

  const handleSharePagePost = (pageId: string, postId: string) => {
    setPagesList((prev) =>
      prev.map((p) =>
        p.id !== pageId
          ? p
          : {
              ...p,
              posts: p.posts.map((post) =>
                post.id !== postId
                  ? post
                  : { ...post, sharesCount: (post.sharesCount ?? 0) + 1 }
              ),
            }
      )
    );
    const shareUrl = `${window.location.origin}/?page=${encodeURIComponent(pageId)}&post=${encodeURIComponent(postId)}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
  };

  const handleAddPagePostComment = (
    pageId: string,
    postId: string,
    payload: { text: string; imageUrl?: string; parentCommentId?: string }
  ) => {
    setPagesList((prev) =>
      addPagePostFeedComment(prev, pageId, postId, payload, effectiveUser, currentUserId)
    );
  };

  const handleReactPagePostComment = (
    pageId: string,
    postId: string,
    commentId: string,
    parentCommentId: string | undefined,
    chosenReaction?: CanonicalReactionKind
  ) => {
    setPagesList((prev) =>
      reactPagePostFeedComment(prev, pageId, postId, commentId, parentCommentId, chosenReaction)
    );
  };

  const handlePinPagePostComment = (
    pageId: string,
    postId: string,
    commentId: string,
    parentCommentId?: string
  ) => {
    setPagesList((prev) => {
      const { nextPages, willPin } = pinPagePostFeedComment(
        prev,
        pageId,
        postId,
        commentId,
        parentCommentId
      );
      showToast(willPin ? 'ปักหมุดความคิดเห็นเรียบร้อยแล้ว' : 'เลิกปักหมุดความคิดเห็นแล้ว');
      return nextPages;
    });
  };

  const handleDeletePagePostComment = (
    pageId: string,
    postId: string,
    commentId: string,
    parentCommentId?: string
  ) => {
    setPagesList((prev) =>
      deletePagePostFeedComment(prev, pageId, postId, commentId, parentCommentId)
    );
    showToast('ลบความคิดเห็นแล้ว');
  };

  const handleEditPagePostComment = (
    pageId: string,
    postId: string,
    commentId: string,
    parentCommentId: string | undefined,
    nextText: string
  ) => {
    setPagesList((prev) =>
      editPagePostFeedComment(prev, pageId, postId, commentId, parentCommentId, nextText)
    );
    showToast('แก้ไขความคิดเห็นเรียบร้อยแล้ว');
  };

  // ==================== COMMUNITY GROUP HANDLERS ====================
  const handleJoinPublicGroup = (groupId: string) => {
    setCommunityGroups((prev) =>
      prev.map((g) =>
        g.id === groupId && g.membershipStatus !== 'joined'
          ? { ...g, membershipStatus: 'joined', memberCount: g.memberCount + 1 }
          : g
      )
    );
  };

  const handleLeaveGroup = (groupId: string) => {
    setCommunityGroups((prev) =>
      prev.map((g) =>
        g.id === groupId && g.membershipStatus === 'joined'
          ? { ...g, membershipStatus: 'none', memberCount: Math.max(0, g.memberCount - 1) }
          : g
      )
    );
  };

  const handleRequestPrivateGroup = (groupId: string) => {
    setCommunityGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, membershipStatus: 'pending' } : g))
    );
  };

  const handleAdminApprovePrivateGroup = (groupId: string) => {
    setCommunityGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? { ...g, membershipStatus: 'joined', memberCount: g.memberCount + 1 }
          : g
      )
    );
  };

  const handleAdminRejectPrivateGroup = (groupId: string) => {
    setCommunityGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, membershipStatus: 'none' } : g))
    );
  };

  const handleCreateGroupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newGroupName.trim();
    if (!name) return;

    const newGroup: CommunityGroupItem = {
      id: `grp_${Date.now()}`,
      name,
      description:
        newGroupDesc.trim() ||
        `คอมมูนิตี้ "${name}" สำหรับพูดคุยแลกเปลี่ยน ตั้งกระทู้ถาม-ตอบ และแบ่งปันเรื่องราวดีๆ ร่วมกัน`,
      privacy: newGroupPrivacy,
      memberCount: 1,
      dailyPostsCount: 1,
      coverUrl: newGroupCover,
      coverGradient:
        newGroupPrivacy === 'public'
          ? 'from-[#0E4D34] via-[#1F6A4A] to-[#D4AF37]'
          : 'from-[#102E21] via-[#1B4332] to-[#B82D65]',
      iconEmoji: newGroupPrivacy === 'public' ? '🌐' : '🔒',
      membershipStatus: 'joined',
      isAdmin: true,
      rules: [
        'พูดคุยแลกเปลี่ยนกันอย่างสุภาพและสร้างสรรค์ตามมาตรฐาน White-Zone',
        'ห้ามสแปมหรือเผยแพร่ข้อมูลหลอกลวงภายในกลุ่ม',
      ],
      featuredMembers: [],
      sharedFiles: [],
      createdAt: 'สร้างเมื่อวันนี้',
    };

    const welcomePost: CommunityGroupPost = {
      id: `gp_welcome_${Date.now()}`,
      groupId: newGroup.id,
      authorName: currentUserName,
      authorInitials: currentUserName.slice(0, 2) || 'คุณ',
      authorRole: 'แอดมินกลุ่ม',
      tag: 'announcement',
      content: `📌 ยินดีต้อนรับสู่กลุ่ม "${name}" (${
        newGroupPrivacy === 'public' ? '🌐 กลุ่มสาธารณะ' : '🔒 กลุ่มส่วนตัว / กลุ่มปิด'
      })! สามารถเริ่มตั้งกระทู้พูดคุย ถาม-ตอบ และแนบรูปภาพแลกเปลี่ยนกันได้เลยค่ะ ✨`,
      isPinned: true,
      likes: 1,
      likedByMe: true,
      createdAt: formatNowThaiTimestamp(),
      comments: [],
    };

    setCommunityGroups((prev) => [newGroup, ...prev]);
    setGroupPosts((prev) => [welcomePost, ...prev]);
    setCreateGroupOpen(false);
    setNewGroupName('');
    setNewGroupDesc('');
    setNewGroupCover(undefined);
    setNewGroupPrivacy('public');
    setActiveTab('groups');
    setSelectedPageId(null);
    setSelectedGroupId(newGroup.id);
    showToast(`สร้างกลุ่มคอมมูนิตี้ "${newGroup.name}" เรียบร้อยแล้ว! 🎉`);
  };

  const handleCreateGroupPost = (post: CommunityGroupPost) => {
    setGroupPosts((prev) => [post, ...prev]);
  };

  const handleToggleLikeGroupPost = (postId: string) => {
    setGroupPosts((prev) =>
      prev.map((p) =>
        p.id !== postId
          ? p
          : {
              ...p,
              likedByMe: !p.likedByMe,
              likes: Math.max(0, p.likes + (p.likedByMe ? -1 : 1)),
            }
      )
    );
  };

  const handleTogglePinGroupPost = (postId: string) => {
    setGroupPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, isPinned: !p.isPinned } : p))
    );
  };

  const handleAddGroupPostComment = (postId: string, text: string) => {
    setGroupPosts((prev) =>
      prev.map((p) =>
        p.id !== postId
          ? p
          : {
              ...p,
              comments: [
                ...p.comments,
                {
                  id: `gpc_${Date.now()}`,
                  authorName: currentUserName,
                  authorInitials: currentUserName.slice(0, 2) || 'คุณ',
                  text,
                  createdAt: formatNowThaiTimestamp(),
                },
              ],
            }
      )
    );
  };

  // Filtered Lists
  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pagesList.filter((page) => {
      if (pageFilter === 'following' && !followedPages.includes(page.id)) return false;
      if (pageFilter === 'mine' && !page.isOwnedByMe) return false;
      if (
        pageFilter !== 'all' &&
        pageFilter !== 'following' &&
        pageFilter !== 'mine' &&
        page.category !== pageFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        page.name.toLowerCase().includes(q) ||
        page.category.toLowerCase().includes(q) ||
        page.description.toLowerCase().includes(q)
      );
    });
  }, [pagesList, followedPages, pageFilter, searchQuery]);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return communityGroups.filter((group) => {
      if (groupFilter === 'joined' && group.membershipStatus !== 'joined') return false;
      if (groupFilter === 'public' && group.privacy !== 'public') return false;
      if (groupFilter === 'private' && group.privacy !== 'private') return false;
      if (!q) return true;
      return (
        group.name.toLowerCase().includes(q) || group.description.toLowerCase().includes(q)
      );
    });
  }, [communityGroups, groupFilter, searchQuery]);

  const selectedPage = useMemo(
    () => pagesList.find((p) => p.id === selectedPageId) ?? null,
    [pagesList, selectedPageId]
  );

  const selectedGroup = useMemo(
    () => communityGroups.find((g) => g.id === selectedGroupId) ?? null,
    [communityGroups, selectedGroupId]
  );

  const selectedGroupPosts = useMemo(
    () => groupPosts.filter((p) => p.groupId === selectedGroupId),
    [groupPosts, selectedGroupId]
  );

  return (
    <div
      className="fixed inset-0 z-[115] bg-[#FDF2F4] text-[#1B4332] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="เพจและคอมมูนิตี้ PopSocial"
    >
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#EED8DC] shadow-xs">
        <div className="max-w-[1040px] mx-auto px-3.5 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 rounded-full bg-[#FDF2F4] hover:bg-[#F7DCE3] border border-[#EED8DC] flex items-center justify-center text-[#1B4332] shrink-0 cursor-pointer"
              aria-label="กลับหน้าก่อนหน้า"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-black text-[#1B4332] truncate flex items-center gap-1.5">
                <span>📄 เพจ & คอมมูนิตี้</span>
                <span className="hidden sm:inline text-xs font-bold text-[#B82D65]">
                  (Pages & Groups)
                </span>
              </h1>
              <p className="text-[11px] font-semibold text-[#5C7267] truncate">
                เพจผู้ติดตามไม่จำกัด · กลุ่มสาธารณะ & กลุ่มปิดรองรับสมาชิกหลักแสนคน
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCreatePageOpen(true)}
              className="min-h-[38px] px-3 sm:px-4 py-1.5 rounded-full bg-gradient-to-r from-[#0E4D34] to-[#1B5E43] hover:brightness-105 text-[#F6D87E] border border-[#D4AF37] text-xs font-extrabold inline-flex items-center gap-1 shadow-sm cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>สร้างเพจใหม่</span>
            </button>
            {activeTab === 'groups' && (
              <button
                type="button"
                onClick={() => setCreateGroupOpen(true)}
                className="min-h-[38px] px-3 sm:px-3.5 py-1.5 rounded-full bg-[#FDF2F4] hover:bg-[#F7DCE3] text-[#1B4332] border border-[#D4AF37]/65 text-xs font-extrabold inline-flex items-center gap-1 shadow-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#B82D65]" />
                <span className="hidden sm:inline">สร้างกลุ่มคอมมูนิตี้</span>
                <span className="sm:hidden">สร้างกลุ่ม</span>
              </button>
            )}
          </div>
        </div>

        {/* Main 2-Mode Switcher (Hidden when inside a detail page/group to keep header clean, or always accessible to jump) */}
        <div className="max-w-[1040px] mx-auto px-3.5 sm:px-6 pb-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="grid grid-cols-2 sm:inline-flex gap-1.5 bg-[#FDF2F4] p-1 rounded-2xl border border-[#EED8DC]">
            <button
              type="button"
              onClick={() => {
                setActiveTab('pages');
                setSelectedPageId(null);
                setSelectedGroupId(null);
              }}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === 'pages'
                  ? 'bg-[#0E4D34] text-[#F6D87E] shadow-xs'
                  : 'text-[#4C6559] hover:text-[#1B4332]'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>📄 เพจ (Pages)</span>
              <span className="px-1.5 py-0.2 rounded-full bg-black/15 text-[10px]">
                {pagesList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('groups');
                setSelectedPageId(null);
                setSelectedGroupId(null);
              }}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === 'groups'
                  ? 'bg-[#0E4D34] text-[#F6D87E] shadow-xs'
                  : 'text-[#4C6559] hover:text-[#1B4332]'
              }`}
            >
              <Globe className="w-4 h-4" />
              <span>🌐 กลุ่มคอมมูนิตี้</span>
              <span className="px-1.5 py-0.2 rounded-full bg-black/15 text-[10px]">
                {communityGroups.length}
              </span>
            </button>
          </div>

          {!selectedPage && !selectedGroup && (
            <div className="relative flex-1 sm:max-w-[300px]">
              <Search className="w-4 h-4 text-[#7A8E83] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'pages'
                    ? 'ค้นหาชื่อเพจ หรือหมวดหมู่...'
                    : 'ค้นหาชื่อกลุ่มคอมมูนิตี้...'
                }
                className="w-full h-9 pl-9 pr-3.5 rounded-full bg-[#FDF2F4] border border-[#EED8DC] text-xs sm:text-sm text-[#1B4332] placeholder:text-[#7A8E83] focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          )}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-[1040px] mx-auto px-3.5 sm:px-6 py-5 pb-24 space-y-4">
        {hubToast && (
          <div className="px-4 py-2.5 rounded-2xl bg-[#0E4D34] text-[#F6D87E] border border-[#D4AF37] text-xs font-bold shadow-md flex items-center gap-2">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{hubToast}</span>
          </div>
        )}

        {/* ==================== DETAIL VIEWS ==================== */}
        {selectedPage ? (
          <PageDetailView
            page={selectedPage}
            isFollowed={followedPages.includes(selectedPage.id)}
            user={effectiveUser}
            currentUserId={currentUserId}
            onBack={() => setSelectedPageId(null)}
            onToggleFollow={handleToggleFollowPage}
            onAddPagePost={handleAddPagePost}
            onToggleLikePagePost={handleToggleLikePagePost}
            onSharePagePost={handleSharePagePost}
            onAddPagePostComment={handleAddPagePostComment}
            onReactPagePostComment={handleReactPagePostComment}
            onPinPagePostComment={handlePinPagePostComment}
            onDeletePagePostComment={handleDeletePagePostComment}
            onEditPagePostComment={handleEditPagePostComment}
          />
        ) : selectedGroup ? (
          <GroupDetailView
            group={selectedGroup}
            posts={selectedGroupPosts}
            currentUserName={currentUserName}
            onBack={() => setSelectedGroupId(null)}
            onJoinPublicGroup={handleJoinPublicGroup}
            onLeaveGroup={handleLeaveGroup}
            onRequestPrivateGroup={handleRequestPrivateGroup}
            onAdminApprovePrivateGroup={handleAdminApprovePrivateGroup}
            onAdminRejectPrivateGroup={handleAdminRejectPrivateGroup}
            onCreateGroupPost={handleCreateGroupPost}
            onToggleLikeGroupPost={handleToggleLikeGroupPost}
            onTogglePinGroupPost={handleTogglePinGroupPost}
            onAddGroupPostComment={handleAddGroupPostComment}
          />
        ) : activeTab === 'pages' ? (
          /* ==================== DISCOVER CREATOR & BRAND PAGES ==================== */
          <div className="space-y-4">
            {/* Hero Intro + Create Page CTA */}
            <section className="rounded-[24px] bg-gradient-to-r from-[#0E4D34] via-[#175C40] to-[#1E6D4C] p-5 text-white border border-[#D4AF37]/70 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-[#F6D87E]/50 text-[11px] font-extrabold text-[#F6D87E]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Creator & Brand Pages · ผู้ติดตามไม่จำกัด</span>
                </span>
                <h2 className="text-lg sm:text-xl font-black">
                  สำรวจเพจยอดนิยม หรือสร้างเพจของคุณเองได้ทันที
                </h2>
                <p className="text-xs text-emerald-100/90">
                  รองรับผู้ติดตามตั้งแต่หลักหมื่นถึงหลักล้านคน ไม่มีเพดานจำกัด พร้อมป้ายยืนยัน White-Zone
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreatePageOpen(true)}
                className="shrink-0 min-h-[44px] px-5 py-2.5 rounded-full bg-gradient-to-r from-[#FF85CE] via-[#F6D87E] to-[#D4AF37] hover:brightness-105 text-[#102E21] text-xs sm:text-sm font-black inline-flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ สร้างเพจใหม่</span>
              </button>
            </section>

            {/* Category & Status Filters */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {[
                { id: 'all' as const, label: 'ทั้งหมด' },
                { id: 'following' as const, label: `กำลังติดตาม (${followedPages.length})` },
                { id: 'mine' as const, label: 'เพจของฉัน' },
                ...PAGE_CATEGORIES.map((c) => ({ id: c, label: c })),
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPageFilter(f.id)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition cursor-pointer ${
                    pageFilter === f.id
                      ? 'bg-[#0E4D34] text-[#F6D87E] border-[#D4AF37]'
                      : 'bg-white text-[#4C6559] border-[#EED8DC] hover:bg-[#FFF5F8]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Pages Grid */}
            {filteredPages.length === 0 ? (
              <div className="rounded-3xl bg-white border border-[#EED8DC] p-10 text-center space-y-2">
                <p className="text-sm font-bold text-[#1B4332]">ไม่พบเพจที่ตรงกับตัวกรอง</p>
                <button
                  type="button"
                  onClick={() => {
                    setPageFilter('all');
                    setSearchQuery('');
                  }}
                  className="px-4 py-1.5 rounded-full bg-[#FDF2F4] text-xs font-bold text-[#0E4D34] cursor-pointer"
                >
                  แสดงเพจทั้งหมด
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredPages.map((page) => {
                  const isFollowed = followedPages.includes(page.id);
                  return (
                    <article
                      key={page.id}
                      onClick={() => setSelectedPageId(page.id)}
                      className="group rounded-[24px] overflow-hidden bg-white border border-[#EED8DC] hover:border-[#D4AF37] shadow-xs hover:shadow-md transition cursor-pointer flex flex-col"
                    >
                      {/* Cover */}
                      <div
                        className={`relative h-28 w-full bg-gradient-to-r ${page.coverGradient} overflow-hidden`}
                      >
                        {page.coverUrl && (
                          <img
                            src={page.coverUrl}
                            alt={page.name}
                            className="w-full h-full object-cover"
                          />
                        )}
                        <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-black/55 backdrop-blur-xs text-[10.5px] font-extrabold text-[#F6D87E]">
                          {page.category}
                        </span>
                      </div>

                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <div className="flex items-start justify-between gap-2 -mt-9 relative z-10">
                            <div className="w-16 h-16 rounded-2xl p-[2.5px] bg-gradient-to-br from-[#FF85CE] to-[#D4AF37] shadow-md shrink-0">
                              <div
                                className={`w-full h-full rounded-[13px] bg-gradient-to-br ${page.avatarGradient} flex items-center justify-center overflow-hidden`}
                              >
                                {page.avatarUrl ? (
                                  <img
                                    src={page.avatarUrl}
                                    alt={page.name}
                                    className="w-full h-full object-cover bg-[#FFF2F7]"
                                  />
                                ) : (
                                  <span className="text-lg font-black text-white">
                                    {page.avatarInitials}
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleFollowPage(page.id);
                              }}
                              className={`mt-7 px-3.5 py-1.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1 transition cursor-pointer ${
                                isFollowed
                                  ? 'bg-emerald-50 text-[#0E4D34] border border-[#0E4D34]/40'
                                  : 'bg-[#0E4D34] hover:bg-[#146545] text-[#F6D87E] border border-[#D4AF37]'
                              }`}
                            >
                              {isFollowed ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>กำลังติดตาม</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>ติดตาม</span>
                                </>
                              )}
                            </button>
                          </div>

                          <div className="mt-2.5">
                            <div className="flex items-center gap-1.5">
                              <h3 className="text-[15px] font-black text-[#1B4332] group-hover:text-[#0E4D34] truncate">
                                {page.name}
                              </h3>
                              {page.verifiedWhiteZone && (
                                <ShieldCheck className="w-4 h-4 text-[#0E4D34] shrink-0" />
                              )}
                            </div>
                            <p className="text-xs font-extrabold text-[#B82D65] mt-0.5 tabular-nums">
                              ผู้ติดตาม {formatThaiLargeNumber(page.followersCount)} คน · ถูกใจ{' '}
                              {formatThaiLargeNumber(page.likesCount)}
                            </p>
                            <p className="mt-1.5 text-xs text-[#4C6559] line-clamp-2 leading-relaxed">
                              {page.description}
                            </p>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-[#F4E3E7] flex items-center justify-between text-[11px] font-bold text-[#5C7267]">
                          <span>{page.posts.length} โพสต์อัปเดต</span>
                          <span className="text-[#0E4D34] group-hover:underline">
                            เปิดดูหน้าเพจ →
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* ==================== DISCOVER PUBLIC & PRIVATE COMMUNITY GROUPS (100K+) ==================== */
          <div className="space-y-4">
            {/* Hero Intro + Create Group CTA */}
            <section className="rounded-[24px] bg-gradient-to-r from-[#102E21] via-[#1B4332] to-[#265D46] p-5 text-white border border-[#D4AF37]/70 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-[#FF85CE]/60 text-[11px] font-extrabold text-[#FFE4F2]">
                  <Users className="w-3.5 h-3.5" />
                  <span>Facebook-Style Community Groups · รองรับสมาชิก 100,000+ คน</span>
                </span>
                <h2 className="text-lg sm:text-xl font-black">
                  กลุ่มคอมมูนิตี้สาธารณะ & กลุ่มส่วนตัว (กลุ่มปิด)
                </h2>
                <p className="text-xs text-emerald-100/90">
                  พื้นที่เว็บบอร์ดตั้งกระทู้ถาม-ตอบและคลังความรู้ขนาดใหญ่ แยกชัดเจนจากแชทกลุ่มใน Messenger
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateGroupOpen(true)}
                className="shrink-0 min-h-[44px] px-5 py-2.5 rounded-full bg-gradient-to-r from-[#FF85CE] via-[#F6D87E] to-[#D4AF37] hover:brightness-105 text-[#102E21] text-xs sm:text-sm font-black inline-flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ สร้างกลุ่มคอมมูนิตี้</span>
              </button>
            </section>

            {/* Privacy & Membership Filters */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {[
                { id: 'all' as const, label: 'ทั้งหมด' },
                { id: 'joined' as const, label: 'กลุ่มที่เข้าร่วมแล้ว' },
                { id: 'public' as const, label: '🌐 กลุ่มสาธารณะ (Public)' },
                { id: 'private' as const, label: '🔒 กลุ่มส่วนตัว / กลุ่มปิด (Private)' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setGroupFilter(f.id)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition cursor-pointer ${
                    groupFilter === f.id
                      ? 'bg-[#0E4D34] text-[#F6D87E] border-[#D4AF37]'
                      : 'bg-white text-[#4C6559] border-[#EED8DC] hover:bg-[#FFF5F8]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Community Groups Grid */}
            {filteredGroups.length === 0 ? (
              <div className="rounded-3xl bg-white border border-[#EED8DC] p-10 text-center space-y-2">
                <p className="text-sm font-bold text-[#1B4332]">ไม่พบกลุ่มคอมมูนิตี้ที่ค้นหา</p>
                <button
                  type="button"
                  onClick={() => {
                    setGroupFilter('all');
                    setSearchQuery('');
                  }}
                  className="px-4 py-1.5 rounded-full bg-[#FDF2F4] text-xs font-bold text-[#0E4D34] cursor-pointer"
                >
                  แสดงกลุ่มทั้งหมด
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredGroups.map((group) => {
                  const postCount = groupPosts.filter((p) => p.groupId === group.id).length;
                  return (
                    <article
                      key={group.id}
                      onClick={() => setSelectedGroupId(group.id)}
                      className="group rounded-[24px] overflow-hidden bg-white border border-[#EED8DC] hover:border-[#D4AF37] shadow-xs hover:shadow-md transition cursor-pointer flex flex-col"
                    >
                      <div
                        className={`relative h-32 w-full bg-gradient-to-r ${group.coverGradient} overflow-hidden`}
                      >
                        {group.coverUrl && (
                          <img
                            src={group.coverUrl}
                            alt={group.name}
                            className="w-full h-full object-cover"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/15" />

                        <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold backdrop-blur-xs border ${
                              group.privacy === 'public'
                                ? 'bg-[#0E4D34]/85 text-[#F6D87E] border-[#F6D87E]/50'
                                : 'bg-[#B82D65]/90 text-white border-[#FF85CE]/60'
                            }`}
                          >
                            {group.privacy === 'public'
                              ? '🌐 กลุ่มสาธารณะ'
                              : '🔒 กลุ่มส่วนตัว (กลุ่มปิด)'}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-black/55 text-[10.5px] font-extrabold text-white tabular-nums">
                            สมาชิก {group.memberCount.toLocaleString('th-TH')} คน
                          </span>
                        </div>

                        <div className="absolute bottom-2.5 left-3 right-3">
                          <h3 className="text-[15px] font-black text-white drop-shadow line-clamp-1">
                            {group.name}
                          </h3>
                        </div>
                      </div>

                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <p className="text-xs font-extrabold text-[#0E4D34]">
                            {group.privacy === 'public'
                              ? `🌐 กลุ่มสาธารณะ • สมาชิก ${group.memberCount.toLocaleString('th-TH')} คน`
                              : `🔒 กลุ่มส่วนตัว (กลุ่มปิด) • สมาชิก ${group.memberCount.toLocaleString('th-TH')} คน`}
                          </p>
                          <p className="text-xs text-[#4C6559] line-clamp-2 leading-relaxed">
                            {group.description}
                          </p>
                        </div>

                        <div className="pt-2 border-t border-[#F4E3E7] flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[#6B7E74]">
                            {group.privacy === 'private' && group.membershipStatus !== 'joined'
                              ? '🔒 ล็อกเนื้อหาเฉพาะสมาชิก'
                              : `${postCount} กระทู้เด่น · ~${group.dailyPostsCount} โพสต์/วัน`}
                          </span>

                          {group.membershipStatus === 'joined' ? (
                            <span className="px-3 py-1.5 rounded-full bg-emerald-50 border border-[#0E4D34]/35 text-[11px] font-extrabold text-[#0E4D34] inline-flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" />
                              <span>เป็นสมาชิกแล้ว</span>
                            </span>
                          ) : group.privacy === 'public' ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleJoinPublicGroup(group.id);
                                showToast(`🎉 เข้าร่วมกลุ่ม "${group.name}" เรียบร้อยแล้ว!`);
                              }}
                              className="px-3.5 py-1.5 rounded-full bg-[#0E4D34] hover:bg-[#146545] text-[#F6D87E] border border-[#D4AF37] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>เข้าร่วมกลุ่ม</span>
                            </button>
                          ) : group.membershipStatus === 'pending' ? (
                            <span className="px-3 py-1.5 rounded-full bg-amber-50 border border-[#D4AF37] text-[11px] font-extrabold text-[#8F6510] inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              <span>รอแอดมินอนุมัติ</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRequestPrivateGroup(group.id);
                                showToast(
                                  `ส่งคำขอเข้าร่วม "${group.name}" แล้ว · แตะเข้าไปเพื่อทดสอบแอดมินอนุมัติ`
                                );
                              }}
                              className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#B82D65] to-[#FF85CE] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>ขอเข้าร่วมกลุ่ม</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* ==================== MODAL 1: CREATE NEW PAGE (+ สร้างเพจใหม่) ==================== */}
      {createPageOpen && (
        <div
          className="fixed inset-0 z-[140] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="สร้างเพจใหม่"
          onClick={() => setCreatePageOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreatePageSubmit}
            className="w-full max-w-lg rounded-[28px] bg-white border-2 border-[#D4AF37] p-5 sm:p-6 shadow-2xl space-y-4 my-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-black text-[#1B4332]">
                  📄 สร้างเพจใหม่ (Creator & Brand Page)
                </h2>
                <p className="text-xs text-[#5C7267]">
                  สร้างเพจสาธารณะที่รองรับผู้ติดตามได้ไม่จำกัด พร้อมป้าย White-Zone
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreatePageOpen(false)}
                className="w-9 h-9 rounded-full bg-[#FDF2F4] flex items-center justify-center text-[#1B4332] cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {/* Cover + Avatar Live Upload Preview */}
            <div className="space-y-2">
              <div className="relative h-28 rounded-2xl overflow-hidden bg-gradient-to-r from-[#0E4D34] via-[#1B5E43] to-[#D4AF37] border border-[#EED8DC]">
                {newPageCover && (
                  <img
                    src={newPageCover}
                    alt="ตัวอย่างหน้าปกเพจ"
                    className="w-full h-full object-cover"
                  />
                )}
                <input
                  ref={pageCoverInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => readFileAsDataUrl(e, setNewPageCover)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => pageCoverInputRef.current?.click()}
                  className="absolute bottom-2 right-2 px-3 py-1.5 rounded-full bg-black/65 hover:bg-black/80 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#F6D87E]" />
                  <span>อัปโหลดภาพหน้าปก</span>
                </button>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#FF85CE] to-[#D4AF37] p-[2px] shrink-0">
                  <div className="w-full h-full rounded-[14px] bg-[#FDF2F4] flex items-center justify-center overflow-hidden">
                    {newPageAvatar ? (
                      <img
                        src={newPageAvatar}
                        alt="ตัวอย่างโปรไฟล์เพจ"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-6 h-6 text-[#B82D65]" />
                    )}
                  </div>
                </div>
                <div>
                  <input
                    ref={pageAvatarInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => readFileAsDataUrl(e, setNewPageAvatar)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => pageAvatarInputRef.current?.click()}
                    className="px-3.5 py-1.5 rounded-full bg-[#FDF2F4] hover:bg-[#F7DCE3] border border-[#EED8DC] text-xs font-extrabold text-[#1B4332] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>อัปโหลดรูปโปรไฟล์เพจ</span>
                  </button>
                  <p className="text-[10.5px] text-[#7A8E83] mt-0.5">
                    ไม่จำเป็นต้องเลือกก็ได้ ระบบจะสร้างไอคอนสวยๆ ให้อัตโนมัติ
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-extrabold text-[#1B4332] mb-1">
                  ชื่อเพจ *
                </label>
                <input
                  type="text"
                  required
                  value={newPageName}
                  onChange={(e) => setNewPageName(e.target.value)}
                  placeholder="เช่น ร้านขนมโฮมเมดบ้านชมพู หรือ สตูดิโอครีเอเตอร์..."
                  className="w-full h-11 px-3.5 rounded-2xl bg-[#FDF2F4] border border-[#EED8DC] text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#1B4332] mb-1">
                  หมวดหมู่เพจ *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {PAGE_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setNewPageCategory(cat)}
                      className={`py-2 px-3 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                        newPageCategory === cat
                          ? 'bg-[#0E4D34] text-[#F6D87E] border-[#D4AF37]'
                          : 'bg-[#FDF2F4] text-[#4C6559] border-[#EED8DC]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#1B4332] mb-1">
                  คำอธิบายเพจ
                </label>
                <textarea
                  rows={2}
                  value={newPageDesc}
                  onChange={(e) => setNewPageDesc(e.target.value)}
                  placeholder="แนะนำเรื่องราว สินค้า หรือคอนเทนต์ที่จะแบ่งปันให้ผู้ติดตาม..."
                  className="w-full rounded-2xl bg-[#FDF2F4] border border-[#EED8DC] p-3 text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCreatePageOpen(false)}
                className="px-4 py-2.5 rounded-full bg-[#FDF2F4] text-xs font-bold text-[#4C6559] cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={!newPageName.trim()}
                className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#0E4D34] to-[#1B5E43] disabled:opacity-45 text-[#F6D87E] border border-[#D4AF37] text-xs sm:text-sm font-black shadow cursor-pointer"
              >
                สร้างเพจและเปิดใช้งานทันที
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== MODAL 2: CREATE COMMUNITY GROUP (+ สร้างกลุ่มคอมมูนิตี้) ==================== */}
      {createGroupOpen && (
        <div
          className="fixed inset-0 z-[140] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="สร้างกลุ่มคอมมูนิตี้ใหม่"
          onClick={() => setCreateGroupOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateGroupSubmit}
            className="w-full max-w-lg rounded-[28px] bg-white border-2 border-[#D4AF37] p-5 sm:p-6 shadow-2xl space-y-4 my-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-black text-[#1B4332]">
                  🌐 สร้างกลุ่มคอมมูนิตี้ใหม่ (รองรับสมาชิกหลักแสน)
                </h2>
                <p className="text-xs text-[#5C7267]">
                  เลือกรูปแบบกลุ่มสาธารณะหรือกลุ่มปิดส่วนตัวได้เหมือน Facebook
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateGroupOpen(false)}
                className="w-9 h-9 rounded-full bg-[#FDF2F4] flex items-center justify-center text-[#1B4332] cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {/* Cover Upload */}
            <div
              className={`relative h-28 rounded-2xl overflow-hidden bg-gradient-to-r ${
                newGroupPrivacy === 'public'
                  ? 'from-[#0E4D34] via-[#1F6A4A] to-[#D4AF37]'
                  : 'from-[#102E21] via-[#1B4332] to-[#B82D65]'
              } border border-[#EED8DC]`}
            >
              {newGroupCover && (
                <img
                  src={newGroupCover}
                  alt="ตัวอย่างหน้าปกกลุ่ม"
                  className="w-full h-full object-cover"
                />
              )}
              <input
                ref={groupCoverInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => readFileAsDataUrl(e, setNewGroupCover)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => groupCoverInputRef.current?.click()}
                className="absolute bottom-2 right-2 px-3 py-1.5 rounded-full bg-black/65 hover:bg-black/80 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#F6D87E]" />
                <span>อัปโหลดรูปหน้าปกกลุ่ม</span>
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-extrabold text-[#1B4332] mb-1">
                  ชื่อกลุ่มคอมมูนิตี้ *
                </label>
                <input
                  type="text"
                  required
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="เช่น ชุมชนคนรักการปลูกต้นไม้ หรือ กลุ่มปิดแลกเปลี่ยนความรู้..."
                  className="w-full h-11 px-3.5 rounded-2xl bg-[#FDF2F4] border border-[#EED8DC] text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#1B4332] mb-1">
                  คำอธิบายกลุ่ม
                </label>
                <textarea
                  rows={2}
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                  placeholder="บอกเล่าจุดประสงค์ของกลุ่มและหัวข้อที่สมาชิกสามารถมาพูดคุยแลกเปลี่ยนกันได้..."
                  className="w-full rounded-2xl bg-[#FDF2F4] border border-[#EED8DC] p-3 text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              {/* Privacy Selector (Public vs Private) */}
              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-[#1B4332]">
                  ระดับความเป็นส่วนตัวของกลุ่ม (Group Privacy) *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setNewGroupPrivacy('public')}
                    className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer ${
                      newGroupPrivacy === 'public'
                        ? 'bg-emerald-50 border-[#0E4D34] shadow-xs'
                        : 'bg-[#FDF2F4]/60 border-[#EED8DC]'
                    }`}
                  >
                    <p className="text-xs font-black text-[#0E4D34] flex items-center gap-1.5">
                      <Globe className="w-4 h-4" />
                      <span>🌐 กลุ่มสาธารณะ (Public)</span>
                    </p>
                    <p className="mt-1 text-[11px] text-[#4C6559] leading-snug">
                      ทุกคนมองเห็นโพสต์และรายชื่อสมาชิกได้ และกดเข้าร่วมกลุ่มได้ทันที
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewGroupPrivacy('private')}
                    className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer ${
                      newGroupPrivacy === 'private'
                        ? 'bg-[#FFF0F6] border-[#B82D65] shadow-xs'
                        : 'bg-[#FDF2F4]/60 border-[#EED8DC]'
                    }`}
                  >
                    <p className="text-xs font-black text-[#B82D65] flex items-center gap-1.5">
                      <Lock className="w-4 h-4" />
                      <span>🔒 กลุ่มส่วนตัว / กลุ่มปิด</span>
                    </p>
                    <p className="mt-1 text-[11px] text-[#4C6559] leading-snug">
                      เฉพาะสมาชิกเท่านั้นที่เห็นโพสต์ คนนอกต้องกดขอเข้าร่วมและรอแอดมินอนุมัติ
                    </p>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCreateGroupOpen(false)}
                className="px-4 py-2.5 rounded-full bg-[#FDF2F4] text-xs font-bold text-[#4C6559] cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={!newGroupName.trim()}
                className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#0E4D34] to-[#1B5E43] disabled:opacity-45 text-[#F6D87E] border border-[#D4AF37] text-xs sm:text-sm font-black shadow cursor-pointer"
              >
                สร้างกลุ่มและเปิดใช้งานทันที
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
