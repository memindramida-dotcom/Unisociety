import React, { useState } from 'react';
import {
  Check,
  MessageCircle,
  Plus,
  Share2,
  ShieldCheck,
  Sparkles,
  Users,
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
  formatThaiLargeNumber,
  type CreatorPageItem,
  type CreatorPagePost,
  type OrganicPageRecommendation,
} from './pagesAndGroupsTypes';

interface FeedPagePostCardProps {
  page: CreatorPageItem;
  post: CreatorPagePost;
  isFollowed: boolean;
  user: UserIdentity;
  currentUserId?: string;
  nowMs: number;
  contextLabel?: string;
  contextDetail?: string;
  isOrganicDiscovery?: boolean;
  onToggleFollowPage: (pageId: string) => void;
  onToggleLikePost: (pageId: string, postId: string, reaction?: CanonicalReactionKind) => void;
  onSharePost?: (page: CreatorPageItem, post: CreatorPagePost) => void;
  onAddComment: (
    pageId: string,
    postId: string,
    payload: { text: string; imageUrl?: string; parentCommentId?: string }
  ) => void;
  onReactComment: (
    pageId: string,
    postId: string,
    commentId: string,
    parentCommentId: string | undefined,
    chosenReaction?: CanonicalReactionKind
  ) => void;
  onPinComment: (
    pageId: string,
    postId: string,
    commentId: string,
    parentCommentId?: string
  ) => void;
  onDeleteComment: (
    pageId: string,
    postId: string,
    commentId: string,
    parentCommentId?: string
  ) => void;
  onEditComment: (
    pageId: string,
    postId: string,
    commentId: string,
    parentCommentId: string | undefined,
    nextText: string
  ) => void;
  onCopyComment: (text: string) => void;
  onOpenPage: (pageId: string) => void;
}

export const FeedPagePostCard: React.FC<FeedPagePostCardProps> = ({
  page,
  post,
  isFollowed,
  user,
  currentUserId,
  nowMs,
  contextLabel,
  contextDetail,
  isOrganicDiscovery = false,
  onToggleFollowPage,
  onToggleLikePost,
  onSharePost,
  onAddComment,
  onReactComment,
  onPinComment,
  onDeleteComment,
  onEditComment,
  onCopyComment,
  onOpenPage,
}) => {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const totalComments = countAllComments(post.comments);

  return (
    <article className="bg-white/95 rounded-[24px] p-4 sm:p-5 border border-[#EED8DC] shadow-[0_12px_30px_-16px_rgba(27,67,50,0.16)] space-y-3 transition-shadow">
      {/* Subtle Social Graph / Followed Context Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F6E6EA]">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#5C7267] min-w-0">
          {isOrganicDiscovery ? (
            <>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFF2F7] border border-[#FF85CE]/45 text-[#B82D65] font-extrabold shrink-0">
                <Sparkles className="w-3 h-3" />
                <span>{contextLabel ?? 'แนะนำสำหรับคุณ'}</span>
              </span>
              {contextDetail && (
                <span className="text-[11px] text-[#6B7E74] truncate">{contextDetail}</span>
              )}
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[#0E4D34] font-bold">
              <span className="w-2 h-2 rounded-full bg-[#D4AF37]" aria-hidden="true" />
              <span>โพสต์ใหม่จากเพจที่คุณกำลังติดตาม</span>
            </span>
          )}
        </div>

        <span className="text-[10.5px] font-bold text-[#8B6B1E] bg-[#FDF7E7] border border-[#D4AF37]/35 px-2 py-0.5 rounded-full shrink-0">
          📄 เพจ · {page.category}
        </span>
      </div>

      {/* Page Identity Row + Clear Follow Status & Button */}
      <div className="flex items-start justify-between gap-2.5">
        <button
          type="button"
          onClick={() => onOpenPage(page.id)}
          className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
        >
          <div className="w-11 h-11 rounded-2xl p-[2px] bg-gradient-to-br from-[#FF85CE] to-[#D4AF37] shrink-0 shadow-xs">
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
                <span className="text-sm font-black text-white">{page.avatarInitials}</span>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <span className="text-sm sm:text-[15px] font-extrabold text-[#1B4332] group-hover:text-[#0E4D34] group-hover:underline truncate">
                {page.name}
              </span>
              {page.verifiedWhiteZone && (
                <ShieldCheck
                  className="w-4 h-4 text-[#0E4D34] shrink-0"
                  aria-label="White-Zone Verified"
                />
              )}
            </div>
            <p className="text-[11px] font-semibold text-[#687D72] tabular-nums">
              {post.createdAt} · ผู้ติดตาม {formatThaiLargeNumber(page.followersCount)} คน
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onToggleFollowPage(page.id)}
          className={`shrink-0 min-h-[34px] px-3.5 py-1.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1 transition cursor-pointer ${
            isFollowed
              ? 'bg-emerald-50 hover:bg-emerald-100 text-[#0E4D34] border border-[#0E4D34]/35'
              : 'bg-gradient-to-r from-[#0E4D34] to-[#1B5E43] hover:brightness-105 text-[#F6D87E] border border-[#D4AF37] shadow-xs'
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

      {/* Post Content */}
      <p className="text-[13.5px] sm:text-sm text-[#1F3A2D] leading-relaxed whitespace-pre-line">
        {post.content}
      </p>

      {/* Media Preview */}
      {post.imageUrl && (
        <div
          onClick={() => onOpenPage(page.id)}
          className="rounded-2xl overflow-hidden border border-[#F2DFE4] bg-[#FDF7F9] cursor-pointer"
        >
          <img
            src={post.imageUrl}
            alt={`โพสต์จากเพจ ${page.name}`}
            className="w-full max-h-[360px] object-contain mx-auto"
          />
        </div>
      )}

      {post.videoLabel && (
        <button
          type="button"
          onClick={() => onOpenPage(page.id)}
          className="w-full text-left rounded-2xl bg-gradient-to-r from-[#0E4D34] to-[#1B5E43] p-3.5 border border-[#D4AF37]/60 text-white flex items-center justify-between hover:brightness-105 transition cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-[#FF85CE]/25 border border-[#FF85CE] flex items-center justify-center text-base">
              ▶️
            </span>
            <div>
              <p className="text-xs font-extrabold text-[#F6D87E]">{post.videoLabel}</p>
              <p className="text-[11px] text-emerald-100/85">แตะเพื่อดูเต็มหน้าเพจ {page.name}</p>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-bold">HD</span>
        </button>
      )}

      {/* Reaction Summary Row + Comments/Shares Count + View Page Link */}
      <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4C6559]">
        <div className="flex items-center gap-2">
          <ReactionSummaryPill
            count={post.likes}
            likedByMe={Boolean(post.likedByMe)}
            myReaction={post.myReaction}
            size="post"
          />
        </div>

        <div className="flex items-center gap-3 tabular-nums font-semibold">
          {totalComments > 0 && (
            <button
              type="button"
              onClick={() => setCommentsOpen((prev) => !prev)}
              className="hover:underline cursor-pointer"
            >
              {totalComments} ความคิดเห็น
            </button>
          )}
          {(post.sharesCount ?? 0) > 0 && <span>{post.sharesCount} แชร์</span>}
          <button
            type="button"
            onClick={() => onOpenPage(page.id)}
            className="font-extrabold text-[#0E4D34] hover:underline cursor-pointer"
          >
            ดูหน้าเพจ →
          </button>
        </div>
      </div>

      {/* Full 3-Button Interactive Action Bar: ถูกใจ (Hover/Long-Press Reaction Bar) / ความคิดเห็น / แชร์ */}
      <div className="relative pt-2 border-t border-[#F4E2E6] flex items-center justify-between gap-2">
        <ReactionTriggerButton
          variant="post"
          likedByMe={Boolean(post.likedByMe)}
          myReaction={post.myReaction}
          likesCount={post.likes}
          showCount={false}
          onQuickToggle={() => onToggleLikePost(page.id, post.id)}
          onSelectReaction={(kind) => onToggleLikePost(page.id, post.id, kind)}
        />

        <button
          type="button"
          onClick={() => setCommentsOpen((prev) => !prev)}
          aria-expanded={commentsOpen}
          className={`min-h-[40px] px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            commentsOpen
              ? 'bg-[#FDF2F4] text-[#1B4332]'
              : 'text-[#1B4332] hover:bg-[#FDF2F4]'
          }`}
        >
          <MessageCircle className="w-5 h-5 text-[#C49B33]" />
          <span>ความคิดเห็น</span>
        </button>

        <button
          type="button"
          onClick={() => onSharePost?.(page, post)}
          className="min-h-[40px] px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1B4332] hover:bg-[#FDF2F4] transition-colors cursor-pointer"
        >
          <Share2 className="w-5 h-5 text-[#C49B33]" />
          <span>แชร์</span>
        </button>
      </div>

      {/* Unified Feed Comment Section (Reactions, Nested Replies, Edit/Delete, Pin, Copy, Photo & Emoji) */}
      {commentsOpen && (
        <FeedCommentSection
          post={adaptPagePostToFeedPost(page, post, currentUserId)}
          user={user}
          currentUserId={currentUserId}
          nowMs={nowMs}
          onAddComment={(targetPostId, payload) => {
            onAddComment(page.id, targetPostId, payload);
            setCommentsOpen(true);
          }}
          onReactComment={(targetPostId, commentId, parentCommentId, chosenReaction) =>
            onReactComment(page.id, targetPostId, commentId, parentCommentId, chosenReaction)
          }
          onPinComment={(targetPostId, commentId, parentCommentId) =>
            onPinComment(page.id, targetPostId, commentId, parentCommentId)
          }
          onDeleteComment={(targetPostId, commentId, parentCommentId) =>
            onDeleteComment(page.id, targetPostId, commentId, parentCommentId)
          }
          onEditComment={(targetPostId, commentId, parentCommentId, nextText) =>
            onEditComment(page.id, targetPostId, commentId, parentCommentId, nextText)
          }
          onCopyComment={onCopyComment}
        />
      )}
    </article>
  );
};

interface FeedOrganicPagesShelfProps {
  recommendations: OrganicPageRecommendation[];
  followedPages: string[];
  onToggleFollowPage: (pageId: string) => void;
  onOpenPage: (pageId: string) => void;
  onExploreAllPages: () => void;
}

export const FeedOrganicPagesShelf: React.FC<FeedOrganicPagesShelfProps> = ({
  recommendations,
  followedPages,
  onToggleFollowPage,
  onOpenPage,
  onExploreAllPages,
}) => {
  if (recommendations.length === 0) return null;

  return (
    <section
      aria-label="เพจสาธารณะแนะนำสำหรับคุณ"
      className="bg-white/95 rounded-[24px] p-4 sm:p-5 border border-[#EED8DC] shadow-[0_12px_30px_-16px_rgba(27,67,50,0.16)] space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-[15px] font-black text-[#1B4332] flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#D4AF37]" />
            <span>เพจแนะนำสำหรับคุณ</span>
          </h3>
          <p className="text-[11px] font-medium text-[#6B7E74]">
            คัดสรรจากเพื่อนของคุณ เพื่อนของเพื่อน และหมวดหมู่ที่คุณสนใจ
          </p>
        </div>

        <button
          type="button"
          onClick={onExploreAllPages}
          className="shrink-0 text-xs font-extrabold text-[#0E4D34] hover:underline cursor-pointer"
        >
          ดูเพจทั้งหมด →
        </button>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-1 snap-x">
        {recommendations.slice(0, 5).map((rec) => {
          const isFollowed = followedPages.includes(rec.page.id);
          return (
            <div
              key={rec.page.id}
              onClick={() => onOpenPage(rec.page.id)}
              className="snap-start shrink-0 w-[225px] rounded-2xl overflow-hidden bg-[#FDFBFC] border border-[#EED8DC] hover:border-[#D4AF37] transition cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div
                  className={`relative h-18 bg-gradient-to-r ${rec.page.coverGradient} overflow-hidden`}
                >
                  {rec.page.coverUrl && (
                    <img
                      src={rec.page.coverUrl}
                      alt={rec.page.name}
                      className="w-full h-full object-cover"
                    />
                  )}
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-xs text-[9.5px] font-extrabold text-[#FFE4F2] max-w-[195px] truncate">
                    {rec.reasonType === 'friend_liked'
                      ? '💗 เพื่อนของคุณถูกใจเพจนี้'
                      : rec.reasonType === 'fof_trending'
                        ? '✨ เพื่อนของเพื่อนกำลังสนใจ'
                        : '🌟 แนะนำสำหรับคุณ'}
                  </span>
                </div>

                <div className="p-3 pt-0">
                  <div className="-mt-6 w-12 h-12 rounded-xl p-[2px] bg-gradient-to-br from-[#FF85CE] to-[#D4AF37] shadow-sm relative z-10">
                    <div
                      className={`w-full h-full rounded-[10px] bg-gradient-to-br ${rec.page.avatarGradient} flex items-center justify-center overflow-hidden`}
                    >
                      {rec.page.avatarUrl ? (
                        <img
                          src={rec.page.avatarUrl}
                          alt={rec.page.name}
                          className="w-full h-full object-cover bg-[#FFF2F7]"
                        />
                      ) : (
                        <span className="text-xs font-black text-white">
                          {rec.page.avatarInitials}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-2">
                    <div className="flex items-center gap-1">
                      <p className="text-xs font-black text-[#1B4332] truncate">{rec.page.name}</p>
                      {rec.page.verifiedWhiteZone && (
                        <ShieldCheck className="w-3.5 h-3.5 text-[#0E4D34] shrink-0" />
                      )}
                    </div>
                    <p className="text-[10.5px] font-bold text-[#5C7267] flex items-center gap-1 mt-0.5 tabular-nums">
                      <Users className="w-3 h-3 text-[#D4AF37]" />
                      <span>ผู้ติดตาม {formatThaiLargeNumber(rec.page.followersCount)}</span>
                    </p>
                    <p className="text-[10px] text-[#B82D65] font-semibold mt-1 line-clamp-1">
                      {rec.contextDetail}
                    </p>
                  </div>
                </div>
              </div>

              <div className="px-3 pb-3">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFollowPage(rec.page.id);
                  }}
                  className={`w-full py-1.5 rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-1 transition cursor-pointer ${
                    isFollowed
                      ? 'bg-emerald-50 text-[#0E4D34] border border-[#0E4D34]/35'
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
            </div>
          );
        })}
      </div>
    </section>
  );
};
