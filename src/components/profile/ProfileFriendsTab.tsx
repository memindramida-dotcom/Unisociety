import React, { useMemo, useState } from 'react';
import {
  Ban,
  MessageCircle,
  MoreHorizontal,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { FeedPersonAvatar } from '../feed/FeedArtwork';
import type {
  FriendRelationStatus,
  ProfileCommunityPerson,
  ProfileTargetDescriptor,
} from './profileExtrasStorage';

interface ProfileFriendsTabProps {
  people: ProfileCommunityPerson[];
  friendStatuses: Record<string, FriendRelationStatus>;
  onToggleFriend: (personName: string, targetUid?: string) => void;
  onOpenPersonProfile: (target: ProfileTargetDescriptor) => void;
  onMessagePerson: (personName: string) => void;
  onUnfriendPerson?: (personName: string, targetUid?: string) => void;
  onBlockPerson?: (personName: string, targetUid?: string) => void;
  busyKey?: string | null;
  sectionTitle?: string;
  sectionSubtitle?: string;
}

export const ProfileFriendsTab: React.FC<ProfileFriendsTabProps> = ({
  people,
  friendStatuses,
  onToggleFriend,
  onOpenPersonProfile,
  onMessagePerson,
  onUnfriendPerson,
  onBlockPerson,
  busyKey = null,
  sectionTitle = 'สมาชิกที่แนะนำ',
  sectionSubtitle,
}) => {
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'mutual'>('all');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return people.filter((person) => {
      if (filterMode === 'mutual' && person.mutualFriends < 15) return false;
      if (!q) return true;
      return (
        person.name.toLowerCase().includes(q) ||
        person.roleTitle.toLowerCase().includes(q) ||
        person.intro.currentCity.toLowerCase().includes(q)
      );
    });
  }, [people, query, filterMode]);

  return (
    <section
      aria-label="รายชื่อเพื่อน"
      className="bg-white/95 rounded-[24px] p-4 sm:p-5 border border-[#EED8DC] shadow-[0_12px_30px_-16px_rgba(27,67,50,0.16)] space-y-4"
    >
      {/* Header + Search Bar (Facebook Friends Header) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-extrabold text-[#1B4332]">{sectionTitle}</h3>
          <p className="text-xs font-medium text-[#4C6B5D] tabular-nums">
            {sectionSubtitle ?? `ทั้งหมด ${people.length} คน · แตะที่ชื่อหรือรูปเพื่อเปิดหน้าโปรไฟล์`}
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[#5C7468] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาเพื่อน..."
            className="w-full min-h-[40px] pl-9 pr-3 rounded-full bg-[#FDF2F4] border border-[#EED0D6] text-xs sm:text-sm text-[#1B4332] placeholder:text-[#6B8075] focus:outline-none focus:border-[#D4AF37]"
          />
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-2 border-b border-[#F4E2E6] pb-3">
        <button
          type="button"
          onClick={() => setFilterMode('all')}
          className={`min-h-[36px] px-3.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
            filterMode === 'all'
              ? 'bg-[#1B4332] text-[#F5DC8E] border border-[#D4AF37]'
              : 'bg-[#FDF2F4] text-[#1B4332] hover:bg-[#F8E2E7]'
          }`}
        >
          เพื่อนทั้งหมด ({people.length})
        </button>
        <button
          type="button"
          onClick={() => setFilterMode('mutual')}
          className={`min-h-[36px] px-3.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
            filterMode === 'mutual'
              ? 'bg-[#1B4332] text-[#F5DC8E] border border-[#D4AF37]'
              : 'bg-[#FDF2F4] text-[#1B4332] hover:bg-[#F8E2E7]'
          }`}
        >
          เพื่อนร่วมกัน
        </button>
      </div>

      {/* 2-Column Facebook Friends Card Grid */}
      {filtered.length === 0 ? (
        <div className="py-10 rounded-2xl bg-[#FDF2F4] border border-dashed border-[#D4AF37]/55 text-center space-y-1.5">
          <Users className="w-8 h-8 text-[#C49B33] mx-auto" />
          <p className="text-sm font-bold text-[#1B4332]">ไม่พบเพื่อนที่ตรงกับคำค้นหา</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((person) => {
            const status = friendStatuses[person.name] ?? person.defaultRelation;
            return (
              <div
                key={person.id}
                className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-[#EED8DC] bg-[#FFFDFD] hover:border-[#D4AF37]/80 transition-colors"
              >
                <button
                  type="button"
                  onClick={() =>
                    onOpenPersonProfile({
                      isOwner: false,
                      authorName: person.name,
                      authorAvatar: person.avatarVariant,
                    })
                  }
                  className="flex items-center gap-3 min-w-0 text-left group cursor-pointer flex-1"
                >
                  <div className="rounded-2xl p-[2px] bg-gradient-to-br from-[#ECD282] to-[#C89B2D] shrink-0">
                    <div className="rounded-[14px] overflow-hidden bg-white">
                      <FeedPersonAvatar
                        variant={person.avatarVariant}
                        name={person.name}
                        sizeClass="w-16 h-16"
                      />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm sm:text-[15px] font-extrabold text-[#1B4332] group-hover:underline truncate">
                      {person.name}
                    </p>
                    <p className="text-xs font-medium text-[#4C6B5D] truncate">{person.roleTitle}</p>
                    <p className="text-[11px] font-semibold text-[#5C7468] mt-0.5 tabular-nums">
                      มีเพื่อนร่วมกัน {person.mutualFriends} คน
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0 relative">
                  <button
                    type="button"
                    disabled={busyKey === person.id || busyKey === person.name}
                    onClick={() => onToggleFriend(person.name, person.id)}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                      status === 'friend'
                        ? 'bg-[#FDF2F4] hover:bg-[#F8E2E7] text-[#1B4332] border border-[#D4AF37]/60'
                        : status === 'requested'
                          ? 'bg-[#FFF7F8] text-[#9C761C] border border-[#D4AF37]'
                          : 'bg-[#D4AF37] hover:bg-[#C39B28] text-white'
                    }`}
                  >
                    {status === 'friend' ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5 text-[#C49B33]" />
                        <span>เพื่อน</span>
                      </>
                    ) : status === 'requested' ? (
                      <span>ส่งคำขอแล้ว</span>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>เพิ่มเพื่อน</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onMessagePerson(person.name)}
                    aria-label={`ส่งข้อความถึง ${person.name}`}
                    title={`ส่งข้อความถึง ${person.name}`}
                    className="min-w-[36px] min-h-[36px] rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] text-[#1B4332] border border-[#EED0D6] flex items-center justify-center cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 text-[#C49B33]" />
                  </button>
                  {(onUnfriendPerson || onBlockPerson) && (
                    <div className="relative">
                      <button
                        type="button"
                        aria-label={`จัดการความสัมพันธ์กับ ${person.name}`}
                        aria-expanded={openMenuId === person.id}
                        onClick={() =>
                          setOpenMenuId((prev) => (prev === person.id ? null : person.id))
                        }
                        className="min-w-[36px] min-h-[36px] rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] text-[#1B4332] border border-[#EED0D6] flex items-center justify-center cursor-pointer"
                      >
                        <MoreHorizontal className="w-4 h-4 text-[#5C7468]" />
                      </button>
                      {openMenuId === person.id && (
                        <div
                          role="menu"
                          className="absolute right-0 top-full mt-1.5 w-40 rounded-2xl bg-white border border-[#EED0D6] shadow-[0_14px_30px_-10px_rgba(27,67,50,0.22)] p-1.5 z-30 space-y-0.5"
                        >
                          {onUnfriendPerson && status === 'friend' && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null);
                                onUnfriendPerson(person.name, person.id);
                              }}
                              className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-bold text-[#1B4332] hover:bg-[#FDF2F4] flex items-center gap-2 cursor-pointer"
                            >
                              <UserMinus className="w-3.5 h-3.5 text-[#C49B33]" />
                              <span>เลิกเป็นเพื่อน</span>
                            </button>
                          )}
                          {onBlockPerson && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null);
                                onBlockPerson(person.name, person.id);
                              }}
                              className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-bold text-[#B42318] hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>บล็อก</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
