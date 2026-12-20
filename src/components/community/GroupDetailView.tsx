import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  FileText,
  FolderOpen,
  Globe,
  Heart,
  Image as ImageIcon,
  KeyRound,
  Lock,
  MessageSquare,
  Pin,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  formatNowThaiTimestamp,
  formatThaiLargeNumber,
  type CommunityGroupItem,
  type CommunityGroupPost,
  type GroupPostTag,
} from './pagesAndGroupsTypes';

interface GroupDetailViewProps {
  group: CommunityGroupItem;
  posts: CommunityGroupPost[];
  currentUserName: string;
  onBack: () => void;
  onJoinPublicGroup: (groupId: string) => void;
  onLeaveGroup: (groupId: string) => void;
  onRequestPrivateGroup: (groupId: string) => void;
  onAdminApprovePrivateGroup: (groupId: string) => void;
  onAdminRejectPrivateGroup: (groupId: string) => void;
  onCreateGroupPost: (post: CommunityGroupPost) => void;
  onToggleLikeGroupPost: (postId: string) => void;
  onTogglePinGroupPost: (postId: string) => void;
  onAddGroupPostComment: (postId: string, text: string) => void;
}

const POST_TAG_META: Record<GroupPostTag, { label: string; badgeClass: string }> = {
  discussion: {
    label: '💬 พูดคุยทั่วไป',
    badgeClass: 'bg-emerald-50 text-[#0E4D34] border-emerald-200',
  },
  qa: {
    label: '❓ กระทู้ถาม-ตอบ',
    badgeClass: 'bg-[#FFE4EC] text-[#B82D65] border-[#FF85CE]/60',
  },
  announcement: {
    label: '📌 ประกาศกลุ่ม',
    badgeClass: 'bg-amber-50 text-[#8F6510] border-[#D4AF37]/60',
  },
};

export const GroupDetailView: React.FC<GroupDetailViewProps> = ({
  group,
  posts,
  currentUserName,
  onBack,
  onJoinPublicGroup,
  onLeaveGroup,
  onRequestPrivateGroup,
  onAdminApprovePrivateGroup,
  onAdminRejectPrivateGroup,
  onCreateGroupPost,
  onToggleLikeGroupPost,
  onTogglePinGroupPost,
  onAddGroupPostComment,
}) => {
  const [activeTab, setActiveTab] = useState<'feed' | 'pinned' | 'members' | 'media'>('feed');
  const [postTag, setPostTag] = useState<GroupPostTag>('discussion');
  const [postContent, setPostContent] = useState('');
  const [postImagePreview, setPostImagePreview] = useState<string | undefined>(undefined);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [memberSearch, setMemberSearch] = useState('');
  const [toast, setToast] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isLockedPrivate = group.privacy === 'private' && group.membershipStatus !== 'joined';
  const canPostInGroup = group.membershipStatus === 'joined';

  const pinnedPosts = useMemo(
    () => posts.filter((p) => p.isPinned || p.tag === 'announcement'),
    [posts]
  );

  const orderedFeedPosts = useMemo(
    () => [...posts].sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned))),
    [posts]
  );

  const mediaPosts = useMemo(() => posts.filter((p) => Boolean(p.imageUrl)), [posts]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const list = group.membershipStatus === 'joined'
      ? [
          {
            id: 'gm_me',
            name: `${currentUserName} (คุณ)`,
            initials: currentUserName.slice(0, 2) || 'คุณ',
            role: (group.isAdmin ? 'แอดมินกลุ่ม' : 'สมาชิก') as 'แอดมินกลุ่ม' | 'สมาชิก',
            avatarGradient: 'from-[#FF85CE] to-[#D4AF37]',
            joinedAgo: 'สมาชิกปัจจุบัน',
          },
          ...group.featuredMembers,
        ]
      : group.featuredMembers;

    if (!q) return list;
    return list.filter((m) => m.name.toLowerCase().includes(q) || m.role.toLowerCase().includes(q));
  }, [group.featuredMembers, group.isAdmin, group.membershipStatus, currentUserName, memberSearch]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2800);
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

  const handlePublishPost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPostInGroup) return;
    const content = postContent.trim();
    if (!content && !postImagePreview) return;

    const newPost: CommunityGroupPost = {
      id: `gp_${Date.now()}`,
      groupId: group.id,
      authorName: currentUserName,
      authorInitials: currentUserName.slice(0, 2) || 'คุณ',
      authorRole: group.isAdmin ? 'แอดมินกลุ่ม' : 'สมาชิกกลุ่ม',
      tag: postTag,
      content: content || 'แชร์รูปภาพให้เพื่อนๆ ในกลุ่มดูค่ะ ✨',
      imageUrl: postImagePreview,
      isPinned: postTag === 'announcement',
      likes: 1,
      likedByMe: true,
      createdAt: formatNowThaiTimestamp(),
      comments: [],
    };
    onCreateGroupPost(newPost);
    setPostContent('');
    setPostImagePreview(undefined);
    setPostTag('discussion');
    showToast('โพสต์กระทู้ลงในกลุ่มคอมมูนิตี้เรียบร้อยแล้ว! ✨');
  };

  const handleSubmitComment = (e: React.FormEvent, postId: string) => {
    e.preventDefault();
    const text = (commentInputs[postId] ?? '').trim();
    if (!text) return;
    onAddGroupPostComment(postId, text);
    setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
  };

  const renderPostCard = (post: CommunityGroupPost) => {
    const tagMeta = POST_TAG_META[post.tag];
    return (
      <article
        key={post.id}
        className={`rounded-3xl bg-white border p-4 sm:p-5 shadow-xs space-y-3 ${
          post.isPinned ? 'border-[#D4AF37] ring-1 ring-[#D4AF37]/30' : 'border-[#EED8DC]'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#0E4D34] to-[#237A57] text-[#F6D87E] font-black text-xs flex items-center justify-center shrink-0">
              {post.authorInitials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-extrabold text-[#1B4332]">{post.authorName}</span>
                {post.authorRole && (
                  <span className="px-2 py-0.5 rounded-full bg-[#FDF2F4] border border-[#F2D5DD] text-[10px] font-bold text-[#B82D65]">
                    {post.authorRole}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#6B7E74]">{post.createdAt}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-extrabold ${tagMeta.badgeClass}`}
            >
              {tagMeta.label}
            </span>
            {canPostInGroup && (
              <button
                type="button"
                onClick={() => {
                  onTogglePinGroupPost(post.id);
                  showToast(post.isPinned ? 'เลิกปักหมุดโพสต์แล้ว' : 'ปักหมุดโพสต์ไว้ด้านบนของกลุ่มแล้ว 📌');
                }}
                title={post.isPinned ? 'เลิกปักหมุด' : 'ปักหมุดประกาศ'}
                className={`w-7 h-7 rounded-full flex items-center justify-center transition cursor-pointer ${
                  post.isPinned
                    ? 'bg-[#D4AF37] text-[#102E21]'
                    : 'bg-[#FDF2F4] text-[#6B7E74] hover:text-[#1B4332]'
                }`}
              >
                <Pin className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <p className="text-sm text-[#1F3A2D] leading-relaxed whitespace-pre-line">{post.content}</p>

        {post.imageUrl && (
          <div className="rounded-2xl overflow-hidden border border-[#F2DFE4] bg-[#FDF2F4]">
            <img
              src={post.imageUrl}
              alt="รูปประกอบโพสต์กลุ่ม"
              className="w-full max-h-[380px] object-contain mx-auto"
            />
          </div>
        )}

        {/* Post Actions */}
        <div className="pt-2 border-t border-[#F4E3E7] flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleLikeGroupPost(post.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
              post.likedByMe
                ? 'bg-[#FFE4EC] text-[#B82D65] border border-[#FF85CE]'
                : 'bg-[#FDF2F4] text-[#4C6559] hover:bg-[#F7E1E7]'
            }`}
          >
            <Heart
              className={`w-3.5 h-3.5 ${post.likedByMe ? 'fill-[#FF4D94] text-[#FF4D94]' : ''}`}
            />
            <span className="tabular-nums">{post.likes.toLocaleString('th-TH')}</span>
          </button>

          <span className="px-3.5 py-1.5 rounded-full bg-[#FDF2F4] text-xs font-bold text-[#4C6559] inline-flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-[#0E4D34]" />
            <span>{post.comments.length} ความคิดเห็น</span>
          </span>
        </div>

        {/* Comments */}
        <div className="space-y-2 pt-1">
          {post.comments.map((cm) => (
            <div
              key={cm.id}
              className="flex items-start gap-2 bg-[#FDF7F8] rounded-2xl px-3 py-2 border border-[#F4E3E7]"
            >
              <div className="w-7 h-7 rounded-full bg-[#0E4D34] text-[#F6D87E] text-[10px] font-black flex items-center justify-center shrink-0">
                {cm.authorInitials}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-extrabold text-[#1B4332]">{cm.authorName}</span>
                  <span className="text-[10px] text-[#7A8E83]">{cm.createdAt}</span>
                </div>
                <p className="text-xs text-[#2E4A3D] mt-0.5">{cm.text}</p>
              </div>
            </div>
          ))}

          {canPostInGroup ? (
            <form
              onSubmit={(e) => handleSubmitComment(e, post.id)}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={commentInputs[post.id] ?? ''}
                onChange={(e) =>
                  setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))
                }
                placeholder="เขียนคำตอบหรือแสดงความคิดเห็นในกลุ่ม..."
                className="flex-1 h-9 px-3.5 rounded-full bg-[#FDF2F4] border border-[#EED8DC] text-xs text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
              />
              <button
                type="submit"
                className="w-9 h-9 rounded-full bg-[#0E4D34] text-[#F6D87E] flex items-center justify-center cursor-pointer"
                aria-label="ส่งความคิดเห็นในกลุ่ม"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : (
            <p className="text-[11px] font-semibold text-[#7A8E83] px-1">
              กดเข้าร่วมกลุ่มเพื่อร่วมคอมเมนต์และตั้งกระทู้พูดคุยกับสมาชิก
            </p>
          )}
        </div>
      </article>
    );
  };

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
          <span>กลับหน้ารวมกลุ่มคอมมูนิตี้</span>
        </button>

        <span
          className={`px-3 py-1 rounded-full text-xs font-extrabold border inline-flex items-center gap-1.5 ${
            group.privacy === 'public'
              ? 'bg-emerald-50 text-[#0E4D34] border-emerald-200'
              : 'bg-[#FFF0F5] text-[#B82D65] border-[#FF85CE]'
          }`}
        >
          {group.privacy === 'public' ? (
            <>
              <Globe className="w-3.5 h-3.5" />
              <span>กลุ่มสาธารณะ</span>
            </>
          ) : (
            <>
              <Lock className="w-3.5 h-3.5" />
              <span>กลุ่มส่วนตัว (กลุ่มปิด)</span>
            </>
          )}
        </span>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-2xl bg-[#0E4D34] text-[#F6D87E] border border-[#D4AF37] text-xs font-bold shadow-md flex items-center gap-2">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Group Hero Banner */}
      <section className="rounded-[26px] overflow-hidden bg-white border border-[#EED8DC] shadow-[0_14px_34px_-16px_rgba(27,67,50,0.2)]">
        <div
          className={`relative h-40 sm:h-52 w-full bg-gradient-to-r ${group.coverGradient} overflow-hidden`}
        >
          {group.coverUrl && (
            <img
              src={group.coverUrl}
              alt={`หน้าปกกลุ่ม ${group.name}`}
              className="w-full h-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />

          <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2 text-white">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/55 backdrop-blur-xs border border-white/20 text-[11px] font-extrabold text-[#F6D87E]">
                <span>{group.privacy === 'public' ? '🌐 กลุ่มสาธารณะ' : '🔒 กลุ่มส่วนตัว (กลุ่มปิด)'}</span>
                <span>•</span>
                <span className="tabular-nums">
                  สมาชิก {group.memberCount.toLocaleString('th-TH')} คน
                </span>
              </div>
              <h1 className="mt-1.5 text-lg sm:text-2xl font-black drop-shadow leading-tight">
                {group.name}
              </h1>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-[#3A5247] leading-relaxed flex-1">
              {group.description}
            </p>

            {/* Primary Membership Action */}
            <div className="flex items-center gap-2 shrink-0">
              {group.membershipStatus === 'joined' ? (
                <>
                  <span className="min-h-[40px] px-4 py-2 rounded-full bg-emerald-50 border border-[#0E4D34]/40 text-xs sm:text-sm font-extrabold text-[#0E4D34] inline-flex items-center gap-1.5">
                    <Check className="w-4 h-4" />
                    <span>เป็นสมาชิกแล้ว</span>
                  </span>
                  {!group.isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        onLeaveGroup(group.id);
                        showToast(`ออกจากกลุ่ม "${group.name}" แล้ว`);
                      }}
                      className="min-h-[40px] px-3.5 py-2 rounded-full bg-[#FDF2F4] hover:bg-rose-100 text-xs font-bold text-[#9B2C52] cursor-pointer"
                    >
                      ออกจากกลุ่ม
                    </button>
                  )}
                </>
              ) : group.privacy === 'public' ? (
                <button
                  type="button"
                  onClick={() => {
                    onJoinPublicGroup(group.id);
                    showToast(`🎉 เข้าร่วมกลุ่มสาธารณะ "${group.name}" สำเร็จแล้ว!`);
                  }}
                  className="min-h-[42px] px-5 py-2 rounded-full bg-gradient-to-r from-[#0E4D34] to-[#1B5E43] hover:brightness-105 text-[#F6D87E] border border-[#D4AF37] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>เข้าร่วมกลุ่ม</span>
                </button>
              ) : group.membershipStatus === 'pending' ? (
                <span className="min-h-[42px] px-4 py-2 rounded-full bg-amber-50 border border-[#D4AF37] text-xs sm:text-sm font-extrabold text-[#8F6510] inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  <span>⏳ รอแอดมินอนุมัติ</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onRequestPrivateGroup(group.id);
                    showToast('ส่งคำขอเข้าร่วมกลุ่มส่วนตัวแล้ว (สถานะ: รอแอดมินอนุมัติ)');
                  }}
                  className="min-h-[42px] px-5 py-2 rounded-full bg-gradient-to-r from-[#B82D65] to-[#FF85CE] hover:brightness-105 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>🔑 ขอเข้าร่วมกลุ่ม</span>
                </button>
              )}
            </div>
          </div>

          {/* Admin Approval Simulation Banner when Private Request is Pending */}
          {group.privacy === 'private' && group.membershipStatus === 'pending' && (
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#FFF8E6] to-[#FFF0F6] border-2 border-[#D4AF37] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs sm:text-sm font-black text-[#1B4332]">
                  👑 แผงจำลองเจ้าของกลุ่ม (แอดมิน): มีคำขอเข้าร่วมจาก "{currentUserName}"
                </p>
                <p className="text-[11px] text-[#5C7267]">
                  กดปุ่มอนุมัติด้านขวาเพื่อรับเข้ากลุ่มปิดและปลดล็อกฟีดโพสต์ภายในกลุ่มทันที
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onAdminApprovePrivateGroup(group.id);
                    showToast('✅ แอดมินอนุมัติรับคุณเข้ากลุ่มส่วนตัวเรียบร้อยแล้ว! ปลดล็อกเนื้อหาทั้งหมด');
                  }}
                  className="px-4 py-2 rounded-full bg-[#0E4D34] hover:bg-[#146545] text-[#F6D87E] text-xs font-black inline-flex items-center gap-1.5 shadow cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>อนุมัติรับเข้ากลุ่ม</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAdminRejectPrivateGroup(group.id);
                    showToast('ยกเลิกคำขอเข้าร่วมกลุ่มแล้ว');
                  }}
                  className="px-3 py-2 rounded-full bg-white border border-rose-200 text-xs font-bold text-rose-600 cursor-pointer"
                >
                  ปฏิเสธ
                </button>
              </div>
            </div>
          )}

          {/* Group Internal Tabs */}
          {!isLockedPrivate && (
            <div className="pt-2 border-t border-[#F2DFE4] flex items-center gap-2 overflow-x-auto">
              {[
                { id: 'feed' as const, label: `พูดคุย (${posts.length})`, icon: MessageSquare },
                { id: 'pinned' as const, label: `ประกาศ/ปักหมุด (${pinnedPosts.length})`, icon: Pin },
                {
                  id: 'members' as const,
                  label: `สมาชิก (${formatThaiLargeNumber(group.memberCount)})`,
                  icon: Users,
                },
                {
                  id: 'media' as const,
                  label: `สื่อ/ไฟล์ (${mediaPosts.length + group.sharedFiles.length})`,
                  icon: FolderOpen,
                },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`shrink-0 px-3.5 py-2 rounded-full text-xs sm:text-[13px] font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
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
          )}
        </div>
      </section>

      {/* ==================== LOCKED PRIVATE GROUP SCREEN ==================== */}
      {isLockedPrivate ? (
        <section className="rounded-[26px] bg-white border-2 border-[#FF85CE]/60 p-7 sm:p-10 text-center space-y-4 shadow-sm">
          <div className="mx-auto w-20 h-20 rounded-3xl bg-gradient-to-br from-[#FFF0F6] to-[#FFE4EC] border-2 border-[#FF85CE] flex items-center justify-center shadow-inner">
            <Lock className="w-9 h-9 text-[#B82D65]" />
          </div>

          <div className="max-w-md mx-auto space-y-2">
            <h2 className="text-base sm:text-lg font-black text-[#1B4332]">
              🔒 กลุ่มนี้เป็นกลุ่มส่วนตัว
            </h2>
            <p className="text-sm font-semibold text-[#4C6559] leading-relaxed">
              🔒 กลุ่มนี้เป็นกลุ่มส่วนตัว กรุณากดขอเข้าร่วมกลุ่มและรอการอนุมัติเพื่อดูโพสต์ภายในกลุ่ม
            </p>
            <p className="text-xs text-[#7A8E83]">
              เฉพาะสมาชิกที่ได้รับอนุมัติ ({group.memberCount.toLocaleString('th-TH')} คน)
              เท่านั้นที่สามารถเห็นโพสต์ กระทู้ถาม-ตอบ รายชื่อสมาชิก และไฟล์ในกลุ่มนี้ได้
            </p>
          </div>

          <div className="pt-2 flex flex-wrap justify-center gap-2.5">
            {group.membershipStatus === 'pending' ? (
              <button
                type="button"
                onClick={() => {
                  onAdminApprovePrivateGroup(group.id);
                  showToast('✅ แอดมินอนุมัติรับเข้ากลุ่มส่วนตัวเรียบร้อยแล้ว!');
                }}
                className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#0E4D34] to-[#1B5E43] text-[#F6D87E] border border-[#D4AF37] text-xs sm:text-sm font-black shadow cursor-pointer"
              >
                👑 จำลองแอดมิน: กดอนุมัติรับเข้ากลุ่มตอนนี้เลย
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onRequestPrivateGroup(group.id);
                  showToast('ส่งคำขอเข้าร่วมกลุ่มแล้ว — สามารถกดอนุมัติจำลองจากแถบแอดมินด้านบนได้ทันที');
                }}
                className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#B82D65] to-[#FF85CE] text-white text-xs sm:text-sm font-black shadow cursor-pointer inline-flex items-center gap-1.5"
              >
                <KeyRound className="w-4 h-4" />
                <span>🔑 ขอเข้าร่วมกลุ่มส่วนตัว</span>
              </button>
            )}
          </div>

          {/* Group Rules Preview */}
          <div className="mt-4 max-w-lg mx-auto text-left rounded-2xl bg-[#FDF7F8] border border-[#F2DFE4] p-4 space-y-2">
            <p className="text-xs font-extrabold text-[#1B4332] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#0E4D34]" />
              <span>กฎการอยู่ร่วมกันของกลุ่มนี้</span>
            </p>
            <ul className="space-y-1 text-xs text-[#4C6559] list-disc pl-4">
              {group.rules.map((rule, idx) => (
                <li key={idx}>{rule}</li>
              ))}
            </ul>
          </div>
        </section>
      ) : (
        /* ==================== UNLOCKED / PUBLIC GROUP CONTENT ==================== */
        <>
          {/* TAB 1: GROUP DISCUSSION FEED */}
          {activeTab === 'feed' && (
            <div className="space-y-4">
              {/* Group Post / Q&A Composer */}
              {canPostInGroup ? (
                <form
                  onSubmit={handlePublishPost}
                  className="rounded-3xl bg-white border border-[#EED8DC] p-4 shadow-xs space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-black text-[#1B4332]">
                      ✍️ เขียนโพสต์หรือตั้งกระทู้ในกลุ่ม
                    </span>
                    <div className="flex items-center gap-1.5">
                      {(['discussion', 'qa', 'announcement'] as GroupPostTag[]).map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setPostTag(tag)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border transition cursor-pointer ${
                            postTag === tag
                              ? 'bg-[#0E4D34] text-[#F6D87E] border-[#D4AF37]'
                              : 'bg-[#FDF2F4] text-[#5D766A] border-[#EED8DC]'
                          }`}
                        >
                          {POST_TAG_META[tag].label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <textarea
                    rows={3}
                    value={postContent}
                    onChange={(e) => setPostContent(e.target.value)}
                    placeholder={
                      postTag === 'qa'
                        ? 'ตั้งคำถามเพื่อขอคำแนะนำจากเพื่อนสมาชิกในกลุ่ม...'
                        : postTag === 'announcement'
                          ? 'เขียนประกาศสำคัญ (จะถูกปักหมุดไว้ในแท็บประกาศ/ปักหมุด)...'
                          : 'แชร์เรื่องราว รีวิว หรือพูดคุยแลกเปลี่ยนกับสมาชิกในกลุ่ม...'
                    }
                    className="w-full rounded-2xl bg-[#FDF2F4]/80 border border-[#EED8DC] p-3 text-sm text-[#1B4332] placeholder:text-[#788D82] focus:outline-none focus:border-[#D4AF37]"
                  />

                  {postImagePreview && (
                    <div className="relative rounded-2xl overflow-hidden border border-[#EED8DC] max-h-60">
                      <img
                        src={postImagePreview}
                        alt="ตัวอย่างรูปภาพในกลุ่ม"
                        className="w-full max-h-60 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setPostImagePreview(undefined)}
                        className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <div>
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
                      disabled={!postContent.trim() && !postImagePreview}
                      className="px-5 py-2 rounded-full bg-gradient-to-r from-[#0E4D34] to-[#1B5E43] disabled:opacity-45 text-[#F6D87E] border border-[#D4AF37] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>โพสต์ในกลุ่ม</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="rounded-3xl bg-[#FFFDF7] border border-[#D4AF37]/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs sm:text-sm font-extrabold text-[#1B4332]">
                      🌐 คุณกำลังดูกลุ่มสาธารณะนี้ในฐานะผู้เยี่ยมชม
                    </p>
                    <p className="text-xs text-[#5C7267]">
                      กดเข้าร่วมกลุ่มเพื่อเขียนโพสต์ ตั้งกระทู้ถาม-ตอบ และคอมเมนต์ร่วมกับสมาชิกกว่า{' '}
                      {group.memberCount.toLocaleString('th-TH')} คน
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onJoinPublicGroup(group.id);
                      showToast(`เข้าร่วมกลุ่ม "${group.name}" เรียบร้อยแล้ว!`);
                    }}
                    className="shrink-0 px-4 py-2 rounded-full bg-[#0E4D34] text-[#F6D87E] text-xs font-black cursor-pointer"
                  >
                    + เข้าร่วมกลุ่มทันที
                  </button>
                </div>
              )}

              {orderedFeedPosts.length === 0 ? (
                <div className="rounded-3xl bg-white border border-[#EED8DC] p-8 text-center">
                  <p className="text-sm font-bold text-[#1B4332]">ยังไม่มีกระทู้พูดคุยในกลุ่มนี้</p>
                  <p className="text-xs text-[#6B7E74] mt-1">
                    เริ่มต้นเปิดประเด็นสนทนาแรกให้เพื่อนสมาชิกได้เลย!
                  </p>
                </div>
              ) : (
                orderedFeedPosts.map(renderPostCard)
              )}
            </div>
          )}

          {/* TAB 2: PINNED / ANNOUNCEMENTS */}
          {activeTab === 'pinned' && (
            <div className="space-y-4">
              {pinnedPosts.length === 0 ? (
                <div className="rounded-3xl bg-white border border-[#EED8DC] p-8 text-center">
                  <p className="text-sm font-bold text-[#1B4332]">ยังไม่มีประกาศที่ปักหมุดไว้</p>
                </div>
              ) : (
                pinnedPosts.map(renderPostCard)
              )}
            </div>
          )}

          {/* TAB 3: MEMBERS (100K+ SCALE) */}
          {activeTab === 'members' && (
            <section className="rounded-3xl bg-white border border-[#EED8DC] p-5 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-black text-[#1B4332]">
                    สมาชิกทั้งหมด {group.memberCount.toLocaleString('th-TH')} คน
                  </h2>
                  <p className="text-xs text-[#5C7267]">
                    รองรับคอมมูนิตี้ขนาดใหญ่หลักแสนคน · โพสต์เฉลี่ย ~{group.dailyPostsCount}{' '}
                    กระทู้/วัน
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-[#0E4D34]">
                  🛡️ White-Zone Community
                </span>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-[#7A8E83] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="ค้นหาแอดมิน ผู้ดูแล หรือสมาชิกในกลุ่ม..."
                  className="w-full h-10 pl-10 pr-4 rounded-full bg-[#FDF2F4] border border-[#EED8DC] text-xs sm:text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredMembers.map((m) => (
                  <div
                    key={m.id}
                    className="p-3 rounded-2xl bg-[#FDF7F8] border border-[#F2DFE4] flex items-center gap-3"
                  >
                    <div
                      className={`w-11 h-11 rounded-full bg-gradient-to-br ${m.avatarGradient} flex items-center justify-center text-white font-black text-xs shrink-0`}
                    >
                      {m.initials}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-extrabold text-[#1B4332] truncate">
                        {m.name}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="px-2 py-0.2 rounded-full bg-white border border-[#EED8DC] text-[10px] font-bold text-[#0E4D34]">
                          {m.role}
                        </span>
                        <span className="text-[10.5px] text-[#7A8E83] truncate">{m.joinedAgo}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <p className="text-center text-[11px] font-semibold text-[#7A8E83] pt-1">
                และสมาชิกท่านอื่นๆ อีกกว่า{' '}
                {Math.max(0, group.memberCount - filteredMembers.length).toLocaleString('th-TH')} คน
                ในคอมมูนิตี้นี้
              </p>
            </section>
          )}

          {/* TAB 4: MEDIA & FILES */}
          {activeTab === 'media' && (
            <section className="rounded-3xl bg-white border border-[#EED8DC] p-5 space-y-4 shadow-xs">
              <div className="space-y-2.5">
                <h2 className="text-base font-black text-[#1B4332]">ไฟล์เอกสาร & คู่มือประจำกลุ่ม</h2>
                {group.sharedFiles.length === 0 ? (
                  <p className="text-xs text-[#6B7E74]">ยังไม่มีไฟล์เอกสารที่อัปโหลด</p>
                ) : (
                  <div className="space-y-2">
                    {group.sharedFiles.map((file) => (
                      <div
                        key={file.id}
                        className="p-3 rounded-2xl bg-[#FDF7F8] border border-[#F2DFE4] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-[#0E4D34] text-[#F6D87E] flex items-center justify-center shrink-0">
                            <FileText className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-extrabold text-[#1B4332] truncate">
                              {file.title}
                            </p>
                            <p className="text-[11px] text-[#6B7E74]">
                              {file.fileType} · {file.sizeLabel} · อัปโหลดโดย {file.uploadedBy} ({file.uploadedAt})
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => showToast(`เปิดดูไฟล์ "${file.title}" เรียบร้อยแล้ว 📄`)}
                          className="shrink-0 px-3 py-1.5 rounded-full bg-white hover:bg-[#FDF2F4] border border-[#D4AF37] text-xs font-extrabold text-[#0E4D34] cursor-pointer"
                        >
                          เปิดไฟล์
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[#F2DFE4]">
                <h3 className="text-sm font-black text-[#1B4332]">
                  รูปภาพที่แชร์ในกระทู้ ({mediaPosts.length})
                </h3>
                {mediaPosts.length === 0 ? (
                  <p className="text-xs text-[#6B7E74]">
                    ยังไม่มีรูปภาพในกระทู้ — ลองแนบรูปภาพในแท็บพูดคุยเพื่อแสดงในแกลเลอรีนี้!
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {mediaPosts.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-2xl overflow-hidden border border-[#EED8DC] bg-[#FDF2F4]"
                      >
                        <img
                          src={p.imageUrl}
                          alt={p.content}
                          className="w-full h-36 object-cover bg-white"
                        />
                        <p className="p-2 text-[11px] font-semibold text-[#1B4332] line-clamp-1">
                          {p.authorName}: {p.content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
