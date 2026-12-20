import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Film,
  Globe,
  Image as ImageIcon,
  Info,
  MapPin,
  MessageCircle,
  MessageSquare,
  Plus,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  Users,
  X,
} from 'lucide-react';
import type { CanonicalReactionKind } from '../../types/feed';
import type { UserIdentity } from '../../types/popsocial';
import {
  ReactionSummaryPill,
  ReactionTriggerButton,
} from '../feed/AnimatedReactionBar';
import { FeedCommentSection, countAllComments } from '../feed/FeedCommentSection';
import {
  adaptPagePostToFeedPost,
  formatNowThaiTimestamp,
  formatThaiLargeNumber,
  type CreatorPageItem,
  type CreatorPagePost,
} from './pagesAndGroupsTypes';

interface PageDetailViewProps {
  page: CreatorPageItem;
  isFollowed: boolean;
  user: UserIdentity;
  currentUserId?: string;
  onBack: () => void;
  onToggleFollow: (pageId: string) => void;
  onAddPagePost: (pageId: string, post: CreatorPagePost) => void;
  onToggleLikePagePost: (
    pageId: string,
    postId: string,
    reaction?: CanonicalReactionKind
  ) => void;
  onSharePagePost?: (pageId: string, postId: string) => void;
  onAddPagePostComment: (
    pageId: string,
    postId: string,
    payload: { text: string; imageUrl?: string; parentCommentId?: string }
  ) => void;
  onReactPagePostComment: (
    pageId: string,
    postId: string,
    commentId: string,
    parentCommentId: string | undefined,
    chosenReaction?: CanonicalReactionKind
  ) => void;
  onPinPagePostComment: (
    pageId: string,
    postId: string,
    commentId: string,
    parentCommentId?: string
  ) => void;
  onDeletePagePostComment: (
    pageId: string,
    postId: string,
    commentId: string,
    parentCommentId?: string
  ) => void;
  onEditPagePostComment: (
    pageId: string,
    postId: string,
    commentId: string,
    parentCommentId: string | undefined,
    nextText: string
  ) => void;
}

export const PageDetailView: React.FC<PageDetailViewProps> = ({
  page,
  isFollowed,
  user,
  currentUserId,
  onBack,
  onToggleFollow,
  onAddPagePost,
  onToggleLikePagePost,
  onSharePagePost,
  onAddPagePostComment,
  onReactPagePostComment,
  onPinPagePostComment,
  onDeletePagePostComment,
  onEditPagePostComment,
}) => {
  const [activeTab, setActiveTab] = useState<'posts' | 'about' | 'media'>('posts');
  const [adminModeEnabled, setAdminModeEnabled] = useState<boolean>(Boolean(page.isOwnedByMe));
  const [postText, setPostText] = useState('');
  const [postImagePreview, setPostImagePreview] = useState<string | undefined>(undefined);
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [toast, setToast] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2600);
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPostImagePreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handlePublishPagePost = (e: React.FormEvent) => {
    e.preventDefault();
    const content = postText.trim();
    if (!content && !postImagePreview) return;

    const newPost: CreatorPagePost = {
      id: `pp_${Date.now()}`,
      content: content || 'อัปเดตภาพใหม่จากหน้าเพจ ✨',
      imageUrl: postImagePreview,
      createdAt: formatNowThaiTimestamp(),
      likes: 1,
      likedByMe: true,
      comments: [],
    };
    onAddPagePost(page.id, newPost);
    setPostText('');
    setPostImagePreview(undefined);
    showToast('เผยแพร่โพสต์อัปเดตลงหน้าเพจเรียบร้อยแล้ว! ✨');
  };

  const mediaPosts = page.posts.filter((p) => p.imageUrl || p.videoLabel);

  return (
    <div className="space-y-4">
      {/* Top Back Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-[#FDF2F4] border border-[#EED8DC] text-xs sm:text-sm font-bold text-[#1B4332] shadow-xs transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>กลับหน้ารวมเพจ</span>
        </button>

        {!page.isOwnedByMe && (
          <button
            type="button"
            onClick={() => {
              setAdminModeEnabled((v) => !v);
              showToast(
                !adminModeEnabled
                  ? 'เปิดโหมดแอดมินเพจแล้ว — สามารถทดลองโพสต์อัปเดตได้ทันที'
                  : 'สลับกลับมุมมองผู้ติดตาม'
              );
            }}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
              adminModeEnabled
                ? 'bg-[#0E4D34] text-[#F6D87E] border-[#D4AF37]'
                : 'bg-white text-[#1B4332] border-[#EED8DC] hover:bg-[#FDF2F4]'
            }`}
          >
            {adminModeEnabled ? '👑 โหมดแอดมินเพจ (เปิดอยู่)' : '👑 ทดลองโหมดแอดมินเพจ'}
          </button>
        )}
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-2xl bg-[#0E4D34] text-[#F6D87E] border border-[#D4AF37] text-xs font-bold shadow-md flex items-center gap-2">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Page Hero Card (Cover + Avatar + White-Zone Badge + Unlimited Followers + Follow Button) */}
      <section className="rounded-[26px] overflow-hidden bg-white border border-[#EED8DC] shadow-[0_14px_34px_-16px_rgba(27,67,50,0.2)]">
        {/* Cover Banner */}
        <div
          className={`relative h-40 sm:h-52 w-full bg-gradient-to-r ${page.coverGradient} overflow-hidden`}
        >
          {page.coverUrl && (
            <img
              src={page.coverUrl}
              alt={`หน้าปก ${page.name}`}
              className="w-full h-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/15" />

          <div className="absolute top-3 right-3 flex items-center gap-1.5">
            <span className="px-3 py-1 rounded-full bg-black/55 backdrop-blur-xs border border-[#F6D87E]/60 text-[11px] font-extrabold text-[#F6D87E]">
              📄 {page.category}
            </span>
          </div>
        </div>

        {/* Profile Identity Row */}
        <div className="px-4 sm:px-6 pb-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 -mt-10 sm:-mt-12 relative z-10">
            <div className="flex items-end gap-3.5 min-w-0">
              <div className="w-22 h-22 sm:w-26 sm:h-26 rounded-3xl p-[3px] bg-gradient-to-br from-[#FF85CE] via-[#F6D87E] to-[#D4AF37] shadow-xl shrink-0">
                <div
                  className={`w-full h-full rounded-[20px] bg-gradient-to-br ${page.avatarGradient} flex items-center justify-center overflow-hidden`}
                >
                  {page.avatarUrl ? (
                    <img
                      src={page.avatarUrl}
                      alt={page.name}
                      className="w-full h-full object-cover bg-[#FFF2F7]"
                    />
                  ) : (
                    <span className="text-2xl sm:text-3xl font-black text-white">
                      {page.avatarInitials}
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-10 sm:pt-12 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h1 className="text-lg sm:text-xl font-black text-[#1B4332] leading-tight">
                    {page.name}
                  </h1>
                  {page.verifiedWhiteZone && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-[#0E4D34]/30 text-[10.5px] font-extrabold text-[#0E4D34]">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#0E4D34]" />
                      <span>White-Zone Verified</span>
                    </span>
                  )}
                </div>
                <p className="text-xs font-semibold text-[#5C7267] mt-0.5">{page.handle}</p>
              </div>
            </div>

            {/* Follow Button */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onToggleFollow(page.id)}
                className={`min-h-[42px] px-5 py-2 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer ${
                  isFollowed
                    ? 'bg-emerald-50 hover:bg-emerald-100 text-[#0E4D34] border border-[#0E4D34]/40'
                    : 'bg-gradient-to-r from-[#0E4D34] to-[#1B5E43] hover:brightness-105 text-[#F6D87E] border border-[#D4AF37]'
                }`}
              >
                {isFollowed ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>กำลังติดตาม</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    <span>ติดตามเพจ</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Unlimited Followers & Likes Stats */}
          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs sm:text-[13px] font-bold text-[#1B4332]">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FDF2F4] border border-[#F2D5DD] tabular-nums">
              <Users className="w-4 h-4 text-[#D4AF37]" />
              <span>ผู้ติดตาม {formatThaiLargeNumber(page.followersCount)} คน</span>
              <span className="text-[10.5px] font-semibold text-[#B82D65]">(ไม่จำกัดจำนวน)</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50/80 border border-emerald-200 tabular-nums">
              <ThumbsUp className="w-4 h-4 text-[#0E4D34]" />
              <span>ถูกใจรวม {formatThaiLargeNumber(page.likesCount)} ครั้ง</span>
            </span>
          </div>

          <p className="mt-3 text-xs sm:text-sm text-[#3A5247] leading-relaxed">
            {page.description}
          </p>

          {/* Page Navigation Tabs */}
          <div className="mt-4 pt-3 border-t border-[#F2DFE4] flex items-center gap-2 overflow-x-auto">
            {[
              { id: 'posts' as const, label: `โพสต์ของเพจ (${page.posts.length})`, icon: MessageSquare },
              { id: 'about' as const, label: 'เกี่ยวกับเพจ', icon: Info },
              { id: 'media' as const, label: `รูปภาพ/คลิป (${mediaPosts.length})`, icon: Film },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 px-4 py-2 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    isActive
                      ? 'bg-[#0E4D34] text-[#F6D87E] shadow-xs'
                      : 'bg-[#FDF2F4] text-[#4C6559] hover:bg-[#F7E1E7]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* TAB 1: PAGE POSTS + ADMIN COMPOSER */}
      {activeTab === 'posts' && (
        <div className="space-y-4">
          {adminModeEnabled && (
            <form
              onSubmit={handlePublishPagePost}
              className="rounded-3xl bg-white border-2 border-[#D4AF37]/60 p-4 shadow-sm space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs sm:text-sm font-black text-[#0E4D34] flex items-center gap-1.5">
                  <span>👑 โพสต์อัปเดตในนามเพจ</span>
                  <span className="text-[#B82D65] truncate max-w-[200px]">{page.name}</span>
                </p>
                <span className="text-[10.5px] font-bold text-[#6E7D75]">
                  ส่งถึงผู้ติดตามทุกคน
                </span>
              </div>

              <textarea
                rows={3}
                value={postText}
                onChange={(e) => setPostText(e.target.value)}
                placeholder="เขียนข่าวสาร อัปเดตผลงาน หรือประกาศกิจกรรมลงหน้าเพจ..."
                className="w-full rounded-2xl bg-[#FDF2F4]/80 border border-[#EED8DC] p-3 text-sm text-[#1B4332] placeholder:text-[#788D82] focus:outline-none focus:border-[#D4AF37]"
              />

              {postImagePreview && (
                <div className="relative rounded-2xl overflow-hidden border border-[#EED8DC] max-h-60">
                  <img
                    src={postImagePreview}
                    alt="ตัวอย่างรูปโพสต์เพจ"
                    className="w-full max-h-60 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setPostImagePreview(undefined)}
                    className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center cursor-pointer"
                    aria-label="ลบรูปภาพ"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImagePick}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-full bg-[#FDF2F4] hover:bg-[#F8E2E8] border border-[#EED8DC] text-xs font-bold text-[#1B4332] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4 text-[#D4AF37]" />
                    <span>แนบรูปภาพ</span>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={!postText.trim() && !postImagePreview}
                  className="px-5 py-2 rounded-full bg-gradient-to-r from-[#0E4D34] to-[#1B5E43] disabled:opacity-45 text-[#F6D87E] border border-[#D4AF37] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>โพสต์ลงหน้าเพจ</span>
                </button>
              </div>
            </form>
          )}

          {page.posts.length === 0 ? (
            <div className="rounded-3xl bg-white border border-[#EED8DC] p-8 text-center">
              <p className="text-sm font-bold text-[#1B4332]">ยังไม่มีโพสต์บนหน้าเพจนี้</p>
              <p className="text-xs text-[#6B7E74] mt-1">
                แอดมินเพจสามารถเริ่มโพสต์อัปเดตแรกได้จากช่องด้านบนทันที
              </p>
            </div>
          ) : (
            page.posts.map((post) => {
              const totalComments = countAllComments(post.comments);
              const isCommentsShown = openComments[post.id] ?? totalComments > 0;
              return (
                <article
                  key={post.id}
                  className="rounded-3xl bg-white border border-[#EED8DC] p-4 sm:p-5 shadow-xs space-y-3"
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${page.avatarGradient} flex items-center justify-center overflow-hidden shrink-0 border border-[#D4AF37]/60`}
                    >
                      {page.avatarUrl ? (
                        <img
                          src={page.avatarUrl}
                          alt={page.name}
                          className="w-full h-full object-cover bg-[#FFF2F7]"
                        />
                      ) : (
                        <span className="text-xs font-black text-white">{page.avatarInitials}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-sm font-extrabold text-[#1B4332] truncate">
                          {page.name}
                        </span>
                        {page.verifiedWhiteZone && (
                          <ShieldCheck className="w-3.5 h-3.5 text-[#0E4D34] shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-[#6B7E74]">{post.createdAt}</p>
                    </div>
                  </div>

                  <p className="text-sm text-[#1F3A2D] leading-relaxed whitespace-pre-line">
                    {post.content}
                  </p>

                  {post.imageUrl && (
                    <div className="rounded-2xl overflow-hidden border border-[#F2DFE4] bg-[#FDF2F4]">
                      <img
                        src={post.imageUrl}
                        alt="รูปประกอบโพสต์เพจ"
                        className="w-full max-h-[380px] object-contain mx-auto"
                      />
                    </div>
                  )}

                  {post.videoLabel && (
                    <div className="rounded-2xl bg-gradient-to-r from-[#0E4D34] to-[#1D6346] p-4 border border-[#D4AF37]/60 text-white flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="w-10 h-10 rounded-full bg-[#FF85CE]/25 border border-[#FF85CE] flex items-center justify-center text-lg">
                          ▶️
                        </span>
                        <div>
                          <p className="text-xs font-extrabold text-[#F6D87E]">{post.videoLabel}</p>
                          <p className="text-[11px] text-emerald-100/80">
                            คลิปวิดีโอคุณภาพสูงจากหน้าเพจ {page.name}
                          </p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-white/15 text-[10px] font-bold">
                        HD
                      </span>
                    </div>
                  )}

                  {/* Reaction Summary Row */}
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4C6559]">
                    <ReactionSummaryPill
                      count={post.likes}
                      likedByMe={Boolean(post.likedByMe)}
                      myReaction={post.myReaction}
                      size="post"
                    />
                    <div className="flex items-center gap-3 tabular-nums font-semibold">
                      {totalComments > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenComments((prev) => ({ ...prev, [post.id]: !isCommentsShown }))
                          }
                          className="hover:underline cursor-pointer"
                        >
                          {totalComments} ความคิดเห็น
                        </button>
                      )}
                      {(post.sharesCount ?? 0) > 0 && <span>{post.sharesCount} แชร์</span>}
                    </div>
                  </div>

                  {/* Full 3-Button Action Bar: ถูกใจ (Reaction Picker) / ความคิดเห็น / แชร์ */}
                  <div className="relative pt-2 border-t border-[#F4E3E7] flex items-center justify-between gap-2">
                    <ReactionTriggerButton
                      variant="post"
                      likedByMe={Boolean(post.likedByMe)}
                      myReaction={post.myReaction}
                      likesCount={post.likes}
                      showCount={false}
                      onQuickToggle={() => onToggleLikePagePost(page.id, post.id)}
                      onSelectReaction={(kind) => onToggleLikePagePost(page.id, post.id, kind)}
                    />

                    <button
                      type="button"
                      onClick={() =>
                        setOpenComments((prev) => ({ ...prev, [post.id]: !isCommentsShown }))
                      }
                      aria-expanded={isCommentsShown}
                      className={`min-h-[40px] px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                        isCommentsShown
                          ? 'bg-[#FDF2F4] text-[#1B4332]'
                          : 'text-[#1B4332] hover:bg-[#FDF2F4]'
                      }`}
                    >
                      <MessageCircle className="w-5 h-5 text-[#C49B33]" />
                      <span>ความคิดเห็น</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onSharePagePost?.(page.id, post.id);
                        showToast('คัดลอกลิงก์และแชร์โพสต์จากเพจเรียบร้อยแล้ว! ✨');
                      }}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1B4332] hover:bg-[#FDF2F4] transition-colors cursor-pointer"
                    >
                      <Share2 className="w-5 h-5 text-[#C49B33]" />
                      <span>แชร์</span>
                    </button>
                  </div>

                  {/* Unified Feed Comment Section (Reactions, Nested Replies, Edit/Delete, Pin, Copy, Photo & Emoji) */}
                  {isCommentsShown && (
                    <FeedCommentSection
                      post={adaptPagePostToFeedPost(page, post, currentUserId)}
                      user={user}
                      currentUserId={currentUserId}
                      nowMs={nowMs}
                      onAddComment={(targetPostId, payload) => {
                        onAddPagePostComment(page.id, targetPostId, payload);
                        setOpenComments((prev) => ({ ...prev, [post.id]: true }));
                      }}
                      onReactComment={(targetPostId, commentId, parentCommentId, chosenReaction) =>
                        onReactPagePostComment(
                          page.id,
                          targetPostId,
                          commentId,
                          parentCommentId,
                          chosenReaction
                        )
                      }
                      onPinComment={(targetPostId, commentId, parentCommentId) =>
                        onPinPagePostComment(page.id, targetPostId, commentId, parentCommentId)
                      }
                      onDeleteComment={(targetPostId, commentId, parentCommentId) =>
                        onDeletePagePostComment(page.id, targetPostId, commentId, parentCommentId)
                      }
                      onEditComment={(targetPostId, commentId, parentCommentId, nextText) =>
                        onEditPagePostComment(
                          page.id,
                          targetPostId,
                          commentId,
                          parentCommentId,
                          nextText
                        )
                      }
                      onCopyComment={(text) => {
                        navigator.clipboard?.writeText(text).catch(() => {});
                        showToast('คัดลอกข้อความความคิดเห็นแล้ว');
                      }}
                    />
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: ABOUT PAGE */}
      {activeTab === 'about' && (
        <section className="rounded-3xl bg-white border border-[#EED8DC] p-5 space-y-4 shadow-xs">
          <h2 className="text-base font-black text-[#1B4332]">เกี่ยวกับเพจ {page.name}</h2>
          <p className="text-sm text-[#3A5247] leading-relaxed">{page.description}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-bold text-[#1B4332]">
            <div className="p-3 rounded-2xl bg-[#FDF2F4] border border-[#F2DFE4] flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[#0E4D34] shrink-0" />
              <div>
                <p className="text-[10.5px] text-[#6B7E74]">สถานะความน่าเชื่อถือ</p>
                <p>ยืนยันมาตรฐาน White-Zone Verified 100%</p>
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[#FDF2F4] border border-[#F2DFE4] flex items-center gap-2.5">
              <MapPin className="w-5 h-5 text-[#D4AF37] shrink-0" />
              <div>
                <p className="text-[10.5px] text-[#6B7E74]">พื้นที่ดำเนินการ</p>
                <p>{page.aboutLocation}</p>
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[#FDF2F4] border border-[#F2DFE4] flex items-center gap-2.5">
              <Globe className="w-5 h-5 text-[#0E4D34] shrink-0" />
              <div>
                <p className="text-[10.5px] text-[#6B7E74]">ช่องทางทางการ</p>
                <p>{page.aboutWebsite}</p>
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[#FDF2F4] border border-[#F2DFE4] flex items-center gap-2.5">
              <Users className="w-5 h-5 text-[#B82D65] shrink-0" />
              <div>
                <p className="text-[10.5px] text-[#6B7E74]">ฐานผู้ติดตาม (ไม่จำกัด)</p>
                <p>{page.followersCount.toLocaleString('th-TH')} คน · {page.createdAt}</p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: PHOTOS & CLIPS */}
      {activeTab === 'media' && (
        <section className="rounded-3xl bg-white border border-[#EED8DC] p-5 space-y-3 shadow-xs">
          <h2 className="text-base font-black text-[#1B4332]">รูปภาพ & คลิปของเพจ</h2>
          {mediaPosts.length === 0 ? (
            <p className="text-xs text-[#6B7E74] py-6 text-center">
              ยังไม่มีรูปภาพหรือคลิปในเพจนี้ — แอดมินสามารถแนบรูปภาพลงโพสต์เพื่อแสดงในแกลเลอรีได้ทันที
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {mediaPosts.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl overflow-hidden border border-[#EED8DC] bg-[#FDF2F4] flex flex-col"
                >
                  {p.imageUrl ? (
                    <img
                      src={p.imageUrl}
                      alt={p.content}
                      className="w-full h-36 object-cover bg-white"
                    />
                  ) : (
                    <div className="w-full h-36 bg-gradient-to-br from-[#0E4D34] to-[#1D6346] flex flex-col items-center justify-center text-white p-3 text-center">
                      <span className="text-2xl">🎬</span>
                      <span className="mt-1 text-[11px] font-bold text-[#F6D87E]">
                        {p.videoLabel}
                      </span>
                    </div>
                  )}
                  <p className="p-2 text-[11px] font-semibold text-[#1B4332] line-clamp-2">
                    {p.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
