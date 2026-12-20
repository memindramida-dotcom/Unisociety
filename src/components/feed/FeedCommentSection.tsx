import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  ImagePlus,
  MoreHorizontal,
  PenLine,
  Pencil,
  Pin,
  Reply,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CanonicalReactionKind,
  FeedAvatarVariant,
  FeedComment,
  FeedPost,
} from '../../types/feed';
import type { UserIdentity } from '../../types/popsocial';
import { FeedPersonAvatar } from './FeedArtwork';
import {
  AnimatedReactionTray,
  ReactionSummaryPill,
  ReactionTriggerButton,
} from './AnimatedReactionBar';
import { isSupportedImageFile, prepareMediaFile } from '../../utils/feedMediaStorage';
import { formatThaiRelativeTime } from '../../utils/relativeTime';

const QUICK_COMMENT_EMOJIS = ['❤️', '🙌', '🔥', '👏', '😢', '😍', '😮', '😂'] as const;

const resolveAvatarVariant = (
  authorName: string,
  explicitAvatar: FeedAvatarVariant | undefined,
  currentUserName: string
): FeedAvatarVariant => {
  if (explicitAvatar) return explicitAvatar;
  if (authorName === currentUserName) return 'ramida';
  if (authorName.includes('ข้าวหอม')) return 'khaohom';
  if (authorName.includes('มาร์ค')) return 'pmark';
  if (authorName.includes('ส้มใส')) return 'somsai';
  if (authorName.includes('เนเน่')) return 'nene';
  if (authorName.includes('ซองคุณ')) return 'songkhun';
  if (authorName.includes('บอส')) return 'boss';
  if (authorName.includes('มิลิน')) return 'milin';
  if (authorName.includes('ต้นน้ำ')) return 'tonnam';
  return 'ramida';
};

export const countAllComments = (comments: FeedComment[]): number =>
  comments.reduce((acc, c) => acc + 1 + (c.replies ? c.replies.length : 0), 0);

interface ActiveCommentActionTarget {
  comment: FeedComment;
  parentCommentId?: string;
}

interface FeedCommentSectionProps {
  post: FeedPost;
  user: UserIdentity;
  currentUserId?: string;
  nowMs: number;
  onAddComment: (
    postId: string,
    payload: {
      text: string;
      imageUrl?: string;
      parentCommentId?: string;
    }
  ) => void;
  onReactComment: (
    postId: string,
    commentId: string,
    parentCommentId: string | undefined,
    chosenReaction?: CanonicalReactionKind
  ) => void;
  onPinComment: (postId: string, commentId: string, parentCommentId?: string) => void;
  onDeleteComment: (postId: string, commentId: string, parentCommentId?: string) => void;
  onEditComment: (
    postId: string,
    commentId: string,
    parentCommentId: string | undefined,
    nextText: string
  ) => void;
  onCopyComment: (text: string) => void;
}

export const FeedCommentSection: React.FC<FeedCommentSectionProps> = ({
  post,
  user,
  currentUserId,
  nowMs,
  onAddComment,
  onReactComment,
  onPinComment,
  onDeleteComment,
  onEditComment,
  onCopyComment,
}) => {
  const [draftText, setDraftText] = useState('');
  const [attachedImageUrl, setAttachedImageUrl] = useState<string | undefined>(undefined);
  const [isAttachingPhoto, setIsAttachingPhoto] = useState(false);

  // Reply state ("กำลังตอบกลับ [ชื่อผู้ใช้] · ยกเลิก")
  const [replyTarget, setReplyTarget] = useState<{
    parentCommentId: string;
    replyToName: string;
  } | null>(null);

  // Edit state
  const [editTarget, setEditTarget] = useState<{
    commentId: string;
    parentCommentId?: string;
  } | null>(null);

  // Comment Management Popup (long-press or tap on comment bubble)
  const [actionTarget, setActionTarget] = useState<ActiveCommentActionTarget | null>(null);
  const [hoveredMenuReaction, setHoveredMenuReaction] =
    useState<CanonicalReactionKind | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const bubbleHoldTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (bubbleHoldTimerRef.current !== null) {
        window.clearTimeout(bubbleHoldTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!actionTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActionTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [actionTarget]);

  const handleInsertEmoji = (emoji: string) => {
    setDraftText((prev) => `${prev}${emoji}`);
    inputRef.current?.focus();
  };

  const handleAttachCommentPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isSupportedImageFile(file)) return;

    setIsAttachingPhoto(true);
    try {
      const prepared = await prepareMediaFile(file, 0);
      setAttachedImageUrl(prepared.item.url);
    } finally {
      setIsAttachingPhoto(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftText.trim();

    if (editTarget) {
      if (!cleaned) return;
      onEditComment(post.id, editTarget.commentId, editTarget.parentCommentId, cleaned);
      setEditTarget(null);
      setDraftText('');
      return;
    }

    if (!cleaned && !attachedImageUrl) return;

    onAddComment(post.id, {
      text: cleaned,
      imageUrl: attachedImageUrl,
      parentCommentId: replyTarget?.parentCommentId,
    });

    setDraftText('');
    setAttachedImageUrl(undefined);
    setReplyTarget(null);
  };

  const startReply = (parentCommentId: string, replyToName: string) => {
    setEditTarget(null);
    setReplyTarget({ parentCommentId, replyToName });
    window.setTimeout(() => inputRef.current?.focus(), 20);
  };

  const startEdit = (comment: FeedComment, parentCommentId?: string) => {
    setReplyTarget(null);
    setAttachedImageUrl(undefined);
    setEditTarget({ commentId: comment.id, parentCommentId });
    setDraftText(comment.text);
    window.setTimeout(() => inputRef.current?.focus(), 20);
  };

  const startBubblePress = (target: ActiveCommentActionTarget) => {
    if (bubbleHoldTimerRef.current !== null) {
      window.clearTimeout(bubbleHoldTimerRef.current);
    }
    bubbleHoldTimerRef.current = window.setTimeout(() => {
      setActionTarget(target);
    }, 380);
  };

  const cancelBubblePress = () => {
    if (bubbleHoldTimerRef.current !== null) {
      window.clearTimeout(bubbleHoldTimerRef.current);
      bubbleHoldTimerRef.current = null;
    }
  };

  // Sort pinned comments cleanly to the top
  const sortedComments = [...post.comments].sort((a, b) => {
    if (a.isPinned && !b.isPinned) return -1;
    if (!a.isPinned && b.isPinned) return 1;
    return 0;
  });

  const renderCommentItem = (
    comment: FeedComment,
    isNestedReply = false,
    parentCommentId?: string
  ) => {
    const isCurrentUserComment = Boolean(
      (comment.authorId && currentUserId && comment.authorId === currentUserId) ||
        comment.author === user.displayName ||
        (comment.authorAvatar === 'ramida' &&
          (comment.author === user.displayName || comment.author === 'รมิดา วัฒนากูล'))
    );
    const displayCommentAuthor = isCurrentUserComment ? user.displayName : comment.author;
    const displayCommentAvatarUrl = isCurrentUserComment
      ? user.avatarUrl || comment.authorAvatarUrl
      : comment.authorAvatarUrl;
    const isPostAuthor = Boolean(
      (comment.authorId && post.authorId && comment.authorId === post.authorId) ||
        displayCommentAuthor === post.authorName ||
        comment.author === post.authorName ||
        (isCurrentUserComment && post.authorId && currentUserId && post.authorId === currentUserId)
    );
    const avatarVariant = resolveAvatarVariant(
      displayCommentAuthor,
      comment.authorAvatar,
      user.displayName
    );
    const parentIdForReply = isNestedReply ? (parentCommentId ?? comment.id) : comment.id;

    const hasReactionPill = (comment.likesCount ?? 0) > 0;

    return (
      <div key={comment.id} className="space-y-2">
        <div className="flex items-start gap-2.5">
          <div className="rounded-full p-[1px] bg-[#D4AF37]/55 shrink-0 mt-0.5">
            {displayCommentAvatarUrl ? (
              <img
                src={displayCommentAvatarUrl}
                alt={displayCommentAuthor}
                className={`${
                  isNestedReply ? 'w-7 h-7' : 'w-8 h-8'
                } rounded-full object-cover object-top block`}
              />
            ) : (
              <FeedPersonAvatar
                variant={avatarVariant}
                name={displayCommentAuthor}
                sizeClass={isNestedReply ? 'w-7 h-7' : 'w-8 h-8'}
              />
            )}
          </div>

          <div className="flex-1 min-w-0">
            {/* Pinned Indicator */}
            {comment.isPinned && (
              <div className="mb-1 inline-flex items-center gap-1 text-[10.5px] font-bold text-[#9A741B]">
                <Pin className="w-3 h-3 fill-[#D4AF37] text-[#B5861D]" />
                <span>ความคิดเห็นที่ปักหมุด</span>
              </div>
            )}

            {/* Comment Bubble (Tap or Long-press opens Comment Management Popup) */}
            <div className="relative inline-block max-w-full group">
              <div
                role="button"
                tabIndex={0}
                onPointerDown={() =>
                  startBubblePress({
                    comment,
                    parentCommentId: isNestedReply ? parentCommentId : undefined,
                  })
                }
                onPointerUp={cancelBubblePress}
                onPointerLeave={cancelBubblePress}
                onClick={() =>
                  setActionTarget({
                    comment,
                    parentCommentId: isNestedReply ? parentCommentId : undefined,
                  })
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActionTarget({
                      comment,
                      parentCommentId: isNestedReply ? parentCommentId : undefined,
                    });
                  }
                }}
                aria-label={`ความคิดเห็นของ ${displayCommentAuthor} กดเพื่อจัดการหรือแสดงความรู้สึก`}
                className="px-3.5 py-2.5 rounded-2xl bg-[#FDF2F4] hover:bg-[#F9E5EA] border border-[#F2DCE1] transition-colors cursor-pointer select-none"
              >
                {/* Author Badge ("ผู้เขียน" + Pen Icon) ABOVE the commenter name if post owner */}
                {isPostAuthor && (
                  <div className="mb-0.5 inline-flex items-center gap-1 px-2 py-[1px] rounded-full bg-[#1B4332] text-[#F5DC8E] text-[10px] font-bold">
                    <PenLine className="w-2.5 h-2.5 shrink-0" />
                    <span>ผู้เขียน</span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#1B4332] leading-snug">
                    {displayCommentAuthor}
                  </span>
                  <span
                    className="text-[#9E7E36] opacity-70 group-hover:opacity-100"
                    aria-hidden="true"
                  >
                    <MoreHorizontal className="w-3.5 h-3.5" />
                  </span>
                </div>

                {comment.text && (
                  <p className="text-xs sm:text-[13.5px] text-[#1B4332]/95 mt-0.5 leading-relaxed whitespace-pre-line break-words">
                    {comment.text}
                  </p>
                )}

                {comment.imageUrl && (
                  <div className="mt-2 rounded-xl overflow-hidden border border-[#EED8DC] bg-white max-w-[220px]">
                    <img
                      src={comment.imageUrl}
                      alt={`รูปภาพในความคิดเห็นของ ${comment.author}`}
                      className="w-full max-h-[180px] object-contain block"
                    />
                  </div>
                )}
              </div>

              {/* Comment Reaction Count Pill docked neatly at bottom-right of bubble */}
              {hasReactionPill && (
                <div className="absolute -bottom-2.5 right-1.5 z-10 pointer-events-none select-none">
                  <ReactionSummaryPill
                    count={comment.likesCount ?? 0}
                    likedByMe={comment.likedByMe}
                    myReaction={comment.myReaction}
                    size="comment"
                  />
                </div>
              )}
            </div>

            {/* Comment Meta Row: TimeAgo + Animated Reaction "ถูกใจ" + "ตอบกลับ" */}
            <div
              className={`${
                hasReactionPill ? 'mt-2.5' : 'mt-1'
              } pl-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] select-none`}
            >
              <span className="text-[#5C7468] font-medium tabular-nums pr-1">
                {formatThaiRelativeTime(comment.createdAt, nowMs, comment.timeAgo)}
                {comment.isEdited ? ' · แก้ไขแล้ว' : ''}
              </span>

              <ReactionTriggerButton
                variant="comment"
                likedByMe={Boolean(comment.likedByMe)}
                myReaction={comment.myReaction}
                onQuickToggle={() =>
                  onReactComment(
                    post.id,
                    comment.id,
                    isNestedReply ? parentCommentId : undefined
                  )
                }
                onSelectReaction={(kind) =>
                  onReactComment(
                    post.id,
                    comment.id,
                    isNestedReply ? parentCommentId : undefined,
                    kind
                  )
                }
              />

              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  startReply(parentIdForReply, displayCommentAuthor);
                }}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl font-bold text-[#446354] hover:text-[#1B4332] hover:bg-[#FDF2F4] transition-colors cursor-pointer select-none touch-manipulation"
              >
                ตอบกลับ
              </button>
            </div>
          </div>
        </div>

        {/* Clean Uniformly Indented Nested Replies (Zero Colliding Vertical Divider Lines) */}
        {!isNestedReply && comment.replies && comment.replies.length > 0 && (
          <div className="pl-11 space-y-2.5">
            {comment.replies.map((reply) => renderCommentItem(reply, true, comment.id))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="mt-3 pt-3 border-t border-[#F4E2E6] space-y-3">
      {/* Hidden Photo Input for Comment Image Attachments */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/*"
        onChange={(e) => void handleAttachCommentPhoto(e)}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* Comment List */}
      <div className="relative z-10 space-y-3.5 max-h-[360px] overflow-y-auto pt-1 pb-2 pr-1">
        {sortedComments.length === 0 ? (
          <p className="text-xs text-[#4C6B5D] text-center py-2">
            ยังไม่มีความคิดเห็น — ร่วมแสดงความคิดเห็นคนแรกได้เลย
          </p>
        ) : (
          sortedComments.map((comment) => renderCommentItem(comment, false))
        )}
      </div>

      {/* Quick Emoji Bar + Reply/Edit Status + Comment Input Bar */}
      <div className="relative z-20 space-y-2.5 pt-2.5 border-t border-[#F6E6EA]">
        {/* Reply Status Bar: "กำลังตอบกลับ [ชื่อผู้ใช้] · ยกเลิก" */}
        {replyTarget && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FDF2F4] border border-[#D4AF37]/45 text-xs">
            <span className="font-semibold text-[#1B4332] truncate">
              กำลังตอบกลับ <strong>{replyTarget.replyToName}</strong> ·{' '}
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                className="font-bold text-[#B5861D] hover:underline cursor-pointer"
              >
                ยกเลิก
              </button>
            </span>
          </div>
        )}

        {/* Edit Status Bar */}
        {editTarget && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FFF6DF] border border-[#D4AF37]/70 text-xs">
            <span className="font-semibold text-[#1B4332]">
              กำลังแก้ไขความคิดเห็น ·{' '}
              <button
                type="button"
                onClick={() => {
                  setEditTarget(null);
                  setDraftText('');
                }}
                className="font-bold text-[#B42318] hover:underline cursor-pointer"
              >
                ยกเลิก
              </button>
            </span>
          </div>
        )}

        {/* Quick Emoji Bar above input (>= 42px hit targets + isolated pointer/mouse events) */}
        <div
          className="flex items-center justify-between gap-1 px-0.5 py-0.5 overflow-x-auto select-none"
          aria-label="แถบอีโมจิลัดสำหรับความคิดเห็น"
        >
          {QUICK_COMMENT_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                handleInsertEmoji(emoji);
              }}
              aria-label={`แทรกอีโมจิ ${emoji}`}
              className="min-w-[42px] min-h-[42px] p-1 rounded-full hover:bg-[#FDF2F4] active:scale-90 text-[20px] flex items-center justify-center transition-transform cursor-pointer select-none touch-manipulation shrink-0"
            >
              {emoji}
            </button>
          ))}
        </div>

        {/* Attached Comment Image Preview */}
        {attachedImageUrl && (
          <div className="relative inline-block ml-11">
            <img
              src={attachedImageUrl}
              alt="ตัวอย่างรูปภาพแนบในความคิดเห็น"
              className="h-20 max-w-[160px] rounded-xl object-cover border border-[#D4AF37]/65 shadow-xs"
            />
            <button
              type="button"
              onClick={() => setAttachedImageUrl(undefined)}
              aria-label="ลบรูปภาพที่แนบ"
              className="absolute -top-1.5 -right-1.5 w-7 h-7 rounded-full bg-[#1B4332] text-white border border-[#D4AF37] flex items-center justify-center shadow-sm cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Comment Input Row with Live User Profile Avatar + Photo Attach + Send */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="rounded-full p-[1px] bg-[#D4AF37]/65 shrink-0">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.displayName}
                className="w-8.5 h-8.5 rounded-full object-cover object-top block"
              />
            ) : (
              <FeedPersonAvatar variant="ramida" name={user.displayName} sizeClass="w-8.5 h-8.5" />
            )}
          </div>

          <div className="flex-1 flex items-center gap-1 min-h-[44px] pl-3.5 pr-1.5 py-1 rounded-full bg-[#FDF2F4] border border-[#D4AF37]/50 focus-within:border-[#1B4332]">
            <input
              ref={inputRef}
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder={
                editTarget
                  ? 'แก้ไขความคิดเห็นของคุณ...'
                  : replyTarget
                    ? `ตอบกลับ ${replyTarget.replyToName}...`
                    : `แสดงความคิดเห็นในชื่อ ${user.displayName}...`
              }
              className="flex-1 min-w-0 bg-transparent text-[14px] text-[#1B4332] placeholder:text-[#697F74] focus:outline-none"
            />

            {!editTarget && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => photoInputRef.current?.click()}
                disabled={isAttachingPhoto}
                aria-label="แนบรูปภาพในความคิดเห็น"
                title="แนบรูปภาพ"
                className="min-w-[40px] min-h-[40px] rounded-full hover:bg-white/80 text-[#C49B33] flex items-center justify-center transition-colors cursor-pointer select-none touch-manipulation shrink-0"
              >
                <ImagePlus className="w-4.5 h-4.5" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={isAttachingPhoto || (!draftText.trim() && !attachedImageUrl)}
            aria-label={editTarget ? 'บันทึกการแก้ไขความคิดเห็น' : 'ส่งความคิดเห็น'}
            className="min-w-[44px] min-h-[44px] rounded-full bg-[#1B4332] hover:bg-[#143527] disabled:opacity-45 text-[#F5DC8E] flex items-center justify-center transition-colors cursor-pointer select-none touch-manipulation shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* COMMENT MANAGEMENT POPUP: Animated Reactions Header + 5 Exact Options */}
      {actionTarget && (
        <div
          className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="จัดการความคิดเห็น"
          onClick={() => setActionTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#FFFDFD] rounded-3xl p-4 sm:p-5 border-2 border-[#D4AF37]/70 shadow-2xl space-y-4"
          >
            {/* Top Header: Animated Reactions ("แสดงความรู้สึกต่อความคิดเห็นนี้") */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs sm:text-sm font-bold text-[#1B4332]">
                  แสดงความรู้สึกต่อความคิดเห็นนี้
                </p>
                <button
                  type="button"
                  onClick={() => setActionTarget(null)}
                  aria-label="ปิดหน้าต่างจัดการความคิดเห็น"
                  className="min-w-[34px] min-h-[34px] rounded-full hover:bg-[#FDF2F4] flex items-center justify-center text-[#1B4332] cursor-pointer"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              <div className="flex justify-center">
                <AnimatedReactionTray
                  activeReaction={
                    actionTarget.comment.likedByMe
                      ? actionTarget.comment.myReaction ?? 'like'
                      : undefined
                  }
                  hoveredReaction={hoveredMenuReaction}
                  onHoverReaction={setHoveredMenuReaction}
                  onSelect={(kind) => {
                    onReactComment(
                      post.id,
                      actionTarget.comment.id,
                      actionTarget.parentCommentId,
                      kind
                    );
                    setActionTarget(null);
                    setHoveredMenuReaction(null);
                  }}
                />
              </div>
            </div>

            {/* Bottom 5 Management Options */}
            <div className="pt-2 border-t border-[#F1DCE1] space-y-1">
              {/* 1. ปักหมุดความคิดเห็น */}
              <button
                type="button"
                onClick={() => {
                  onPinComment(
                    post.id,
                    actionTarget.comment.id,
                    actionTarget.parentCommentId
                  );
                  setActionTarget(null);
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl hover:bg-[#FDF2F4] flex items-center gap-3 text-left transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#C49B33]">
                  <Pin className="w-4.5 h-4.5" />
                </span>
                <span className="text-sm font-semibold text-[#1B4332]">
                  {actionTarget.comment.isPinned
                    ? 'เลิกปักหมุดความคิดเห็น'
                    : 'ปักหมุดความคิดเห็น'}
                </span>
              </button>

              {/* 2. ตอบกลับ */}
              <button
                type="button"
                onClick={() => {
                  const parentId = actionTarget.parentCommentId ?? actionTarget.comment.id;
                  const isOwnTarget = Boolean(
                    (actionTarget.comment.authorId &&
                      currentUserId &&
                      actionTarget.comment.authorId === currentUserId) ||
                      actionTarget.comment.author === user.displayName
                  );
                  const targetName = isOwnTarget
                    ? user.displayName
                    : actionTarget.comment.author;
                  setActionTarget(null);
                  startReply(parentId, targetName);
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl hover:bg-[#FDF2F4] flex items-center gap-3 text-left transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#C49B33]">
                  <Reply className="w-4.5 h-4.5" />
                </span>
                <span className="text-sm font-semibold text-[#1B4332]">ตอบกลับ</span>
              </button>

              {/* 3. คัดลอก */}
              <button
                type="button"
                onClick={() => {
                  onCopyComment(actionTarget.comment.text || '');
                  setActionTarget(null);
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl hover:bg-[#FDF2F4] flex items-center gap-3 text-left transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#C49B33]">
                  <Copy className="w-4.5 h-4.5" />
                </span>
                <span className="text-sm font-semibold text-[#1B4332]">คัดลอก</span>
              </button>

              {/* 4. ลบ */}
              <button
                type="button"
                onClick={() => {
                  onDeleteComment(
                    post.id,
                    actionTarget.comment.id,
                    actionTarget.parentCommentId
                  );
                  setActionTarget(null);
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl hover:bg-[#FEF3F2] flex items-center gap-3 text-left transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] flex items-center justify-center text-[#B42318]">
                  <Trash2 className="w-4.5 h-4.5" />
                </span>
                <span className="text-sm font-semibold text-[#B42318]">ลบ</span>
              </button>

              {/* 5. แก้ไข */}
              <button
                type="button"
                onClick={() => {
                  const targetComment = actionTarget.comment;
                  const parentId = actionTarget.parentCommentId;
                  setActionTarget(null);
                  startEdit(targetComment, parentId);
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl hover:bg-[#FDF2F4] flex items-center gap-3 text-left transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#C49B33]">
                  <Pencil className="w-4.5 h-4.5" />
                </span>
                <span className="text-sm font-semibold text-[#1B4332]">แก้ไข</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
