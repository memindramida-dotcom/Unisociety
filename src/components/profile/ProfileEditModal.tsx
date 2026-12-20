import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Camera,
  Globe,
  GraduationCap,
  Heart,
  Home,
  MapPin,
  Sparkles,
  X,
} from 'lucide-react';
import { FeedPersonAvatar, FeedPostSceneArtwork } from '../feed/FeedArtwork';
import type { ProfileIntroDetails } from './profileExtrasStorage';

interface ProfileEditModalProps {
  open: boolean;
  displayName: string;
  avatarUrl?: string;
  coverUrl?: string;
  intro: ProfileIntroDetails;
  onClose: () => void;
  onSave: (nextIntro: ProfileIntroDetails, nextDisplayName?: string) => void;
  onPickAvatar: () => void;
  onPickCover: () => void;
}

export const ProfileEditModal: React.FC<ProfileEditModalProps> = ({
  open,
  displayName,
  avatarUrl,
  coverUrl,
  intro,
  onClose,
  onSave,
  onPickAvatar,
  onPickCover,
}) => {
  const [draft, setDraft] = useState<ProfileIntroDetails>(intro);
  const [displayNameDraft, setDisplayNameDraft] = useState<string>(displayName);
  const [hobbyInput, setHobbyInput] = useState('');

  useEffect(() => {
    if (open) {
      setDraft(intro);
      setDisplayNameDraft(displayName);
      setHobbyInput('');
    }
  }, [open, intro, displayName]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleAddHobby = () => {
    const clean = hobbyInput.trim();
    if (!clean) return;
    if (draft.hobbies.includes(clean)) {
      setHobbyInput('');
      return;
    }
    setDraft((prev) => ({ ...prev, hobbies: [...prev.hobbies, clean].slice(0, 8) }));
    setHobbyInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = displayNameDraft.trim().slice(0, 120);
    onSave(
      {
        ...draft,
        bio: draft.bio.trim(),
        work: draft.work.trim(),
        education: draft.education.trim(),
        currentCity: draft.currentCity.trim(),
        hometown: draft.hometown.trim(),
        relationship: draft.relationship.trim(),
        website: draft.website.trim(),
      },
      cleanName || displayName
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="แก้ไขโปรไฟล์"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="w-full max-w-[600px] max-h-[90dvh] flex flex-col bg-[#FFFDFD] rounded-3xl border-2 border-[#D4AF37]/70 shadow-2xl overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-[#F1DCE1] bg-[#FFF7F8] flex items-center justify-between shrink-0">
          <h3 className="text-base sm:text-lg font-extrabold text-[#1B4332]">แก้ไขโปรไฟล์</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างแก้ไขโปรไฟล์"
            className="min-w-[38px] min-h-[38px] rounded-full bg-[#FDF2F4] hover:bg-[#F8E2E7] flex items-center justify-center text-[#1B4332] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* 1. Profile Photo */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-sm sm:text-base font-extrabold text-[#1B4332]">รูปโปรไฟล์</h4>
              <button
                type="button"
                onClick={onPickAvatar}
                className="min-h-[36px] px-3 rounded-xl text-xs sm:text-sm font-bold text-[#9C761C] hover:bg-[#FDF2F4] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>เปลี่ยนรูป</span>
              </button>
            </div>
            <div className="flex justify-center">
              <button
                type="button"
                onClick={onPickAvatar}
                className="group relative p-[3px] rounded-full bg-gradient-to-br from-[#F3D88B] via-[#D4AF37] to-[#9B7218] shadow-md cursor-pointer"
              >
                <div className="p-[2px] rounded-full bg-white">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      className="w-28 h-28 rounded-full object-cover object-top block"
                    />
                  ) : (
                    <FeedPersonAvatar variant="ramida" name={displayName} sizeClass="w-28 h-28" />
                  )}
                </div>
                <span className="absolute bottom-1 right-1 w-8 h-8 rounded-full bg-[#1B4332] text-[#F5DC8E] border-2 border-[#D4AF37] flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                  <Camera className="w-4 h-4" />
                </span>
              </button>
            </div>
          </div>

          <hr className="border-[#F3DFE4]" />

          {/* 2. Cover Photo */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-sm sm:text-base font-extrabold text-[#1B4332]">รูปภาพหน้าปก</h4>
              <button
                type="button"
                onClick={onPickCover}
                className="min-h-[36px] px-3 rounded-xl text-xs sm:text-sm font-bold text-[#9C761C] hover:bg-[#FDF2F4] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>เปลี่ยนหน้าปก</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onPickCover}
              className="relative w-full h-36 rounded-2xl overflow-hidden border border-[#EED8DC] bg-[#F7E5EA] group cursor-pointer block"
            >
              {coverUrl ? (
                <img src={coverUrl} alt="รูปภาพหน้าปก" className="w-full h-full object-cover block" />
              ) : (
                <div className="w-full h-full">
                  <FeedPostSceneArtwork scene="thai-ai-pavilion" />
                </div>
              )}
              <span className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                <span className="opacity-0 group-hover:opacity-100 transition-opacity px-3.5 py-1.5 rounded-full bg-[#1B4332]/90 text-[#F5DC8E] border border-[#D4AF37] text-xs font-bold inline-flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5" />
                  <span>อัปเดตภาพหน้าปก</span>
                </span>
              </span>
            </button>
          </div>

          <hr className="border-[#F3DFE4]" />

          {/* 2.5 Display Name */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="profile-edit-display-name"
                className="text-sm sm:text-base font-extrabold text-[#1B4332]"
              >
                ชื่อที่แสดง (Display Name)
              </label>
              <span className="text-[11px] font-semibold text-[#5C7468] tabular-nums">
                {displayNameDraft.length}/120
              </span>
            </div>
            <input
              id="profile-edit-display-name"
              type="text"
              required
              maxLength={120}
              value={displayNameDraft}
              onChange={(e) => setDisplayNameDraft(e.target.value)}
              placeholder="กรอกชื่อโปรไฟล์ของคุณ..."
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FDF2F4] border border-[#EED0D6] text-sm font-semibold text-[#1B4332] placeholder:text-[#7A9086] focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          <hr className="border-[#F3DFE4]" />

          {/* 3. Bio */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="profile-edit-bio" className="text-sm sm:text-base font-extrabold text-[#1B4332]">
                คำอธิบายตัวเอง (Bio)
              </label>
              <span className="text-[11px] font-semibold text-[#5C7468] tabular-nums">
                {draft.bio.length}/160
              </span>
            </div>
            <textarea
              id="profile-edit-bio"
              rows={3}
              maxLength={160}
              value={draft.bio}
              onChange={(e) => setDraft((prev) => ({ ...prev, bio: e.target.value }))}
              placeholder="เล่าเรื่องราวสั้นๆ เกี่ยวกับตัวคุณ..."
              className="w-full p-3 rounded-2xl bg-[#FDF2F4] border border-[#EED0D6] text-sm text-[#1B4332] placeholder:text-[#7A9086] focus:outline-none focus:border-[#D4AF37] resize-none"
            />
          </div>

          <hr className="border-[#F3DFE4]" />

          {/* 4. Intro Details */}
          <div className="space-y-3">
            <h4 className="text-sm sm:text-base font-extrabold text-[#1B4332]">รายละเอียดแนะนำตัว</h4>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#355A49] inline-flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-[#C49B33]" />
                <span>การทำงาน</span>
              </span>
              <input
                type="text"
                value={draft.work}
                onChange={(e) => setDraft((prev) => ({ ...prev, work: e.target.value }))}
                placeholder="เช่น ครีเอเตอร์ที่ PopSocial"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#355A49] inline-flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-[#C49B33]" />
                <span>การศึกษา</span>
              </span>
              <input
                type="text"
                value={draft.education}
                onChange={(e) => setDraft((prev) => ({ ...prev, education: e.target.value }))}
                placeholder="เช่น จบการศึกษาที่..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#355A49] inline-flex items-center gap-1.5">
                  <Home className="w-3.5 h-3.5 text-[#C49B33]" />
                  <span>อาศัยอยู่ที่</span>
                </span>
                <input
                  type="text"
                  value={draft.currentCity}
                  onChange={(e) => setDraft((prev) => ({ ...prev, currentCity: e.target.value }))}
                  placeholder="เช่น กรุงเทพมหานคร"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#355A49] inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#C49B33]" />
                  <span>มาจาก</span>
                </span>
                <input
                  type="text"
                  value={draft.hometown}
                  onChange={(e) => setDraft((prev) => ({ ...prev, hometown: e.target.value }))}
                  placeholder="เช่น เชียงใหม่"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#355A49] inline-flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-[#C49B33]" />
                  <span>สถานะความสัมพันธ์</span>
                </span>
                <input
                  type="text"
                  value={draft.relationship}
                  onChange={(e) => setDraft((prev) => ({ ...prev, relationship: e.target.value }))}
                  placeholder="เช่น โสด, มีแฟนแล้ว"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#355A49] inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#C49B33]" />
                  <span>เว็บไซต์ / ลิงก์</span>
                </span>
                <input
                  type="text"
                  value={draft.website}
                  onChange={(e) => setDraft((prev) => ({ ...prev, website: e.target.value }))}
                  placeholder="unisociety.app/popsocial"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
                />
              </label>
            </div>

            {/* Hobbies / Interests */}
            <div className="space-y-2 pt-1">
              <span className="text-xs font-bold text-[#355A49] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#C49B33]" />
                <span>ความสนใจและงานอดิเรก</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {draft.hobbies.map((hobby) => (
                  <span
                    key={hobby}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FDF2F4] border border-[#D4AF37]/55 text-xs font-bold text-[#1B4332]"
                  >
                    <span>{hobby}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          hobbies: prev.hobbies.filter((item) => item !== hobby),
                        }))
                      }
                      aria-label={`ลบ ${hobby}`}
                      className="text-[#5C7468] hover:text-[#B42318] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={hobbyInput}
                  onChange={(e) => setHobbyInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddHobby();
                    }
                  }}
                  placeholder="เพิ่มความสนใจ เช่น ถ่ายภาพ, ทำอาหาร..."
                  className="flex-1 px-3.5 py-2 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] text-xs sm:text-sm text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
                />
                <button
                  type="button"
                  onClick={handleAddHobby}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/60 text-xs font-bold text-[#1B4332] cursor-pointer whitespace-nowrap"
                >
                  เพิ่ม
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-[#F1DCE1] bg-[#FFF7F8] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] text-xs sm:text-sm font-bold text-[#1B4332] cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            className="min-h-[42px] px-5 rounded-xl bg-[#1B4332] hover:bg-[#133325] text-[#F5DC8E] border border-[#D4AF37] text-xs sm:text-sm font-bold cursor-pointer shadow-xs"
          >
            บันทึกการเปลี่ยนแปลง
          </button>
        </div>
      </form>
    </div>
  );
};
