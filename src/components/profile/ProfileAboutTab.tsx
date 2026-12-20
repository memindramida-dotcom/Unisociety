import React, { useState } from 'react';
import {
  Briefcase,
  Calendar,
  Globe,
  GraduationCap,
  Heart,
  Home,
  Info,
  MapPin,
  Pencil,
  Sparkles,
  Users,
} from 'lucide-react';
import type { ProfileIntroDetails } from './profileExtrasStorage';

type AboutCategoryId = 'overview' | 'work-edu' | 'places' | 'contact' | 'family';

interface ProfileAboutTabProps {
  displayName: string;
  roleTitle: string;
  followersLabel: string;
  intro: ProfileIntroDetails;
  canEdit: boolean;
  onOpenEditProfile: () => void;
}

const ABOUT_CATEGORIES: Array<{ id: AboutCategoryId; label: string }> = [
  { id: 'overview', label: 'ภาพรวม' },
  { id: 'work-edu', label: 'งานและการศึกษา' },
  { id: 'places', label: 'สถานที่ที่เคยอยู่' },
  { id: 'contact', label: 'ข้อมูลติดต่อและพื้นฐาน' },
  { id: 'family', label: 'ครอบครัวและความสัมพันธ์' },
];

export const ProfileAboutTab: React.FC<ProfileAboutTabProps> = ({
  displayName,
  roleTitle,
  followersLabel,
  intro,
  canEdit,
  onOpenEditProfile,
}) => {
  const [category, setCategory] = useState<AboutCategoryId>('overview');

  const renderRow = (icon: React.ReactNode, primary: string, secondary?: string) => (
    <div className="flex items-start justify-between gap-3 py-3 border-b border-[#F4E2E6] last:border-b-0">
      <div className="flex items-start gap-3 min-w-0">
        <span className="w-9 h-9 rounded-full bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center text-[#C49B33] shrink-0">
          {icon}
        </span>
        <div className="min-w-0 pt-0.5">
          <p className="text-sm font-bold text-[#1B4332] leading-snug break-words">{primary}</p>
          {secondary && (
            <p className="text-xs font-medium text-[#5C7468] mt-0.5">{secondary}</p>
          )}
        </div>
      </div>

      {canEdit && (
        <button
          type="button"
          onClick={onOpenEditProfile}
          aria-label="แก้ไขข้อมูลส่วนนี้"
          className="min-w-[34px] min-h-[34px] rounded-full bg-[#FDF2F4] hover:bg-[#F8E2E7] text-[#1B4332] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );

  return (
    <section
      aria-label={`เกี่ยวกับ ${displayName}`}
      className="bg-white/95 rounded-[24px] border border-[#EED8DC] shadow-[0_12px_30px_-16px_rgba(27,67,50,0.16)] overflow-hidden grid grid-cols-1 md:grid-cols-[260px_minmax(0,1fr)]"
    >
      {/* Left Category Menu (Facebook About Sidebar) */}
      <div className="p-4 border-b md:border-b-0 md:border-r border-[#F1DCE1] bg-[#FFF7F8]/60 space-y-2">
        <h3 className="px-2.5 text-lg font-extrabold text-[#1B4332]">เกี่ยวกับ</h3>
        <nav aria-label="หมวดหมู่ข้อมูลเกี่ยวกับ" className="flex md:flex-col gap-1 overflow-x-auto pb-1 md:pb-0">
          {ABOUT_CATEGORIES.map((item) => {
            const active = category === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategory(item.id)}
                className={`min-h-[40px] px-3 rounded-xl text-left text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer shrink-0 ${
                  active
                    ? 'bg-[#FDF2F4] text-[#1B4332] border border-[#D4AF37]/75 shadow-2xs'
                    : 'text-[#4C6B5D] hover:bg-[#FDF2F4]/70 hover:text-[#1B4332]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Right Details Panel */}
      <div className="p-4 sm:p-6">
        {category === 'overview' && (
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h4 className="text-base font-extrabold text-[#1B4332]">ภาพรวมของ {displayName}</h4>
              {canEdit && (
                <button
                  type="button"
                  onClick={onOpenEditProfile}
                  className="min-h-[34px] px-3 rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/50 text-xs font-bold text-[#1B4332] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#C49B33]" />
                  <span>แก้ไขข้อมูล</span>
                </button>
              )}
            </div>
            {renderRow(
              <Briefcase className="w-4.5 h-4.5" />,
              intro.work || roleTitle,
              'การทำงาน'
            )}
            {renderRow(
              <GraduationCap className="w-4.5 h-4.5" />,
              intro.education || 'ยังไม่ได้ระบุข้อมูลการศึกษา',
              'การศึกษา'
            )}
            {renderRow(
              <Home className="w-4.5 h-4.5" />,
              `อาศัยอยู่ที่ ${intro.currentCity || 'ประเทศไทย'}`,
              'เมืองปัจจุบัน'
            )}
            {renderRow(
              <MapPin className="w-4.5 h-4.5" />,
              `มาจาก ${intro.hometown || 'ประเทศไทย'}`,
              'บ้านเกิด'
            )}
            {renderRow(
              <Heart className="w-4.5 h-4.5" />,
              intro.relationship || 'ไม่ระบุ',
              'สถานะความสัมพันธ์'
            )}
            {renderRow(
              <Users className="w-4.5 h-4.5" />,
              followersLabel,
              intro.joinedDate
            )}
          </div>
        )}

        {category === 'work-edu' && (
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-extrabold text-[#1B4332] mb-1">งาน</h4>
              {renderRow(
                <Briefcase className="w-4.5 h-4.5" />,
                intro.work || roleTitle,
                'บทบาทปัจจุบันบน PopSocial'
              )}
            </div>
            <div>
              <h4 className="text-sm font-extrabold text-[#1B4332] mb-1">การศึกษา</h4>
              {renderRow(
                <GraduationCap className="w-4.5 h-4.5" />,
                intro.education || 'ยังไม่ได้ระบุข้อมูลการศึกษา',
                'ประวัติการศึกษา'
              )}
            </div>
          </div>
        )}

        {category === 'places' && (
          <div>
            <h4 className="text-sm font-extrabold text-[#1B4332] mb-1">สถานที่ที่เคยอยู่</h4>
            {renderRow(
              <Home className="w-4.5 h-4.5" />,
              intro.currentCity || 'ประเทศไทย',
              'เมืองปัจจุบัน'
            )}
            {renderRow(
              <MapPin className="w-4.5 h-4.5" />,
              intro.hometown || 'ประเทศไทย',
              'บ้านเกิด'
            )}
          </div>
        )}

        {category === 'contact' && (
          <div>
            <h4 className="text-sm font-extrabold text-[#1B4332] mb-1">ข้อมูลติดต่อและพื้นฐาน</h4>
            {renderRow(
              <Globe className="w-4.5 h-4.5" />,
              intro.website || 'unisociety.app/popsocial',
              'เว็บไซต์และโปรไฟล์สาธารณะ'
            )}
            {renderRow(
              <Calendar className="w-4.5 h-4.5" />,
              intro.joinedDate,
              'วันที่เข้าร่วมชุมชน PopSocial'
            )}
            {renderRow(
              <Info className="w-4.5 h-4.5" />,
              intro.bio || 'ยังไม่ได้เพิ่มคำอธิบายตัวเอง',
              'คำอธิบายตัวเอง (Bio)'
            )}
            {intro.hobbies.length > 0 && (
              <div className="pt-3">
                <p className="text-xs font-bold text-[#4C6B5D] mb-2 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#C49B33]" />
                  <span>งานอดิเรกและความสนใจ</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {intro.hobbies.map((hobby) => (
                    <span
                      key={hobby}
                      className="px-3 py-1 rounded-full bg-[#FDF2F4] border border-[#EED0D6] text-xs font-bold text-[#1B4332]"
                    >
                      {hobby}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {category === 'family' && (
          <div>
            <h4 className="text-sm font-extrabold text-[#1B4332] mb-1">ความสัมพันธ์</h4>
            {renderRow(
              <Heart className="w-4.5 h-4.5" />,
              intro.relationship || 'เปิดรับมิตรภาพใหม่ๆ',
              'สถานะความสัมพันธ์'
            )}
            {renderRow(
              <Users className="w-4.5 h-4.5" />,
              'สมาชิกชุมชน UniSociety · PopSocial',
              'เครือข่ายชุมชน'
            )}
          </div>
        )}
      </div>
    </section>
  );
};
