import React, { useState } from 'react';
import { Check, ShieldAlert, Users, X } from 'lucide-react';
import { PinkTikkyAvatar } from './PinkTikkySticker';
import {
  REPORT_CATEGORIES,
  type GroupAvatarPreset,
  type MessengerContact,
  type ReportCategoryId,
} from './messengerTypes';

interface CreateGroupChatModalProps {
  friends: MessengerContact[];
  onClose: () => void;
  onCreateGroup: (payload: {
    name: string;
    avatarPreset: GroupAvatarPreset;
    memberIds: string[];
  }) => void;
}

const GROUP_AVATAR_PRESETS: Array<{
  id: GroupAvatarPreset;
  label: string;
  gradient: string;
  emoji?: string;
}> = [
  { id: 'pink_tikky', label: 'น้อง Pink Tikky', gradient: 'from-[#FF85CE] to-[#D4AF37]' },
  { id: 'family_rose', label: 'ครอบครัวอบอุ่น', gradient: 'from-[#FF85CE] to-[#B82D65]', emoji: '🏡' },
  { id: 'emerald_gold', label: 'หรูหรามรกตทอง', gradient: 'from-[#0E4D34] to-[#D4AF37]', emoji: '👑' },
  { id: 'team_mint', label: 'เพื่อนซี้ชิลๆ', gradient: 'from-[#1B6B4D] to-[#237A57]', emoji: '🌿' },
];

export const CreateGroupChatModal: React.FC<CreateGroupChatModalProps> = ({
  friends,
  onClose,
  onCreateGroup,
}) => {
  const [groupName, setGroupName] = useState('');
  const [avatarPreset, setAvatarPreset] = useState<GroupAvatarPreset>('pink_tikky');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [errorText, setErrorText] = useState<string | null>(null);

  const allSelected = friends.length > 0 && selectedIds.length === friends.length;

  const handleToggleSelectAll = () => {
    setErrorText(null);
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(friends.map((f) => f.id));
    }
  };

  const toggleMember = (id: string) => {
    setErrorText(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = () => {
    const trimmed = groupName.trim();
    if (!trimmed) {
      setErrorText('กรุณาตั้งชื่อกลุ่มแชทก่อนค่ะ');
      return;
    }
    if (selectedIds.length === 0) {
      setErrorText('กรุณาเลือกเพื่อนอย่างน้อย 1 คนเพื่อสร้างกลุ่ม');
      return;
    }
    onCreateGroup({
      name: trimmed,
      avatarPreset,
      memberIds: selectedIds,
    });
  };

  return (
    <div
      className="absolute inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[405px] max-h-[90%] rounded-[24px] bg-[#FFF5F6] border-2 border-[#D4AF37] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 bg-[#0E4D34] text-white px-4 py-3.5 border-b-2 border-[#D4AF37]/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#F6D87E]" />
            <h3 className="text-sm font-extrabold text-white">สร้างกลุ่มแชทใหม่</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างสร้างกลุ่ม"
            className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Group Name */}
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-[#0E4D34]">
              1. ตั้งชื่อกลุ่มแชท (ส่วนตัว / ครอบครัว / เพื่อนสนิท)
            </label>
            <input
              type="text"
              value={groupName}
              onChange={(e) => {
                setGroupName(e.target.value);
                setErrorText(null);
              }}
              placeholder="เช่น กลุ่มครอบครัว, แก๊งคาเฟ่สุดซี้..."
              className="w-full h-10 px-3.5 rounded-xl bg-white border border-[#D4AF37]/75 text-sm text-[#0E4D34] focus:outline-none focus:border-[#0E4D34]"
            />
          </div>

          {/* Group Avatar Picker */}
          <div className="space-y-1.5">
            <p className="text-xs font-extrabold text-[#0E4D34]">
              2. เลือกรูปโปรไฟล์กลุ่ม
            </p>
            <div className="grid grid-cols-4 gap-2">
              {GROUP_AVATAR_PRESETS.map((preset) => {
                const selected = avatarPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setAvatarPreset(preset.id)}
                    className={`p-2 rounded-2xl border flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#FFE4EC] border-[#D4AF37] ring-2 ring-[#D4AF37]/45'
                        : 'bg-white border-[#F0D3DF]'
                    }`}
                  >
                    <div
                      className={`w-11 h-11 rounded-full bg-gradient-to-br ${preset.gradient} border border-[#D4AF37] overflow-hidden flex items-center justify-center text-lg`}
                    >
                      {preset.id === 'pink_tikky' ? (
                        <PinkTikkyAvatar size={44} />
                      ) : (
                        <span>{preset.emoji}</span>
                      )}
                    </div>
                    <span className="text-[9px] font-extrabold text-[#0E4D34] text-center leading-tight">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Friends-Only Selection Checklist (All 20 Friends + Select All) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <p className="text-xs font-extrabold text-[#0E4D34]">
                  3. เลือกเพื่อนเข้ากลุ่ม
                </p>
                <p className="text-[11px] font-extrabold text-[#B82D65]">
                  เลือกแล้ว {selectedIds.length} / {friends.length} คน
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleSelectAll}
                className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition-all cursor-pointer ${
                  allSelected
                    ? 'bg-[#FFE4EC] border-[#FF85CE] text-[#B82D65]'
                    : 'bg-[#0E4D34] border-[#D4AF37] text-[#F6D87E] hover:bg-[#0B3B28]'
                }`}
              >
                {allSelected
                  ? `ยกเลิกเลือกทั้งหมด`
                  : `เลือกทั้งหมด (${friends.length} คน)`}
              </button>
            </div>

            <div className="flex items-center justify-between text-[10px] font-bold text-[#8F6510] bg-[#FFFBE6] border border-[#D4AF37]/50 rounded-xl px-2.5 py-1.5">
              <span>🔒 เฉพาะเพื่อนที่ยืนยันแล้วเท่านั้น ({friends.length} คน)</span>
              <span>รวมคุณ = {selectedIds.length + 1} คน</span>
            </div>

            {friends.length === 0 ? (
              <p className="text-xs text-[#6B7F76] py-4 text-center bg-white rounded-xl border border-[#F0D3DF]">
                ยังไม่มีรายชื่อเพื่อนที่สามารถเชิญได้
              </p>
            ) : (
              <div className="space-y-1.5">
                {friends.map((f, idx) => {
                  const checked = selectedIds.includes(f.id);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => toggleMember(f.id)}
                      className={`w-full p-2.5 rounded-2xl border flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                        checked
                          ? 'bg-[#FFE4EC] border-[#FF85CE]'
                          : 'bg-white border-[#F2D5E0] hover:border-[#D4AF37]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-5 text-[10px] font-extrabold text-[#8F6510] text-right shrink-0">
                          {idx + 1}.
                        </span>
                        <div
                          className={`w-9 h-9 rounded-full bg-gradient-to-br ${f.avatarColor} border border-[#D4AF37]/70 text-white text-xs font-extrabold flex items-center justify-center overflow-hidden shrink-0`}
                        >
                          {f.isAI ? <PinkTikkyAvatar size={36} /> : f.initials}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#0E4D34] truncate">
                            {f.name}
                          </p>
                          <p className="text-[10px] text-[#60766C] truncate">{f.role}</p>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-[#0E4D34] border-[#0E4D34] text-[#F6D87E]'
                            : 'border-[#D4AF37] bg-[#FFF5F6]'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {errorText && (
            <p className="text-xs font-bold text-[#D92D62] bg-[#FFE4EC] px-3 py-2 rounded-xl border border-[#FF85CE]">
              {errorText}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 p-3 bg-white border-t border-[#F0D3DF] flex items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold text-[#0E4D34]">
            เลือกแล้ว {selectedIds.length} / {friends.length} คน
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-[#5C7369] hover:bg-[#FFF5F6] cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="px-4 py-2.5 rounded-xl bg-[#0E4D34] hover:bg-[#0B3B28] border border-[#D4AF37] text-[#F6D87E] text-xs font-extrabold shadow-sm cursor-pointer"
            >
              สร้างกลุ่ม ({selectedIds.length + 1} คน)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ReportSafetyModalProps {
  targetName: string;
  messageExcerpt?: string;
  isGroup?: boolean;
  onClose: () => void;
  onSubmitReport: (category: ReportCategoryId, details: string) => void;
  onBlockImmediately: () => void;
  onHideChatImmediately: () => void;
}

export const ReportSafetyModal: React.FC<ReportSafetyModalProps> = ({
  targetName,
  messageExcerpt,
  isGroup,
  onClose,
  onSubmitReport,
  onBlockImmediately,
  onHideChatImmediately,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<ReportCategoryId>('harassment');
  const [details, setDetails] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleConfirm = () => {
    onSubmitReport(selectedCategory, details.trim());
    setSubmitted(true);
  };

  return (
    <div
      className="absolute inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] max-h-[88%] rounded-[24px] bg-[#FFF5F6] border-2 border-[#D4AF37] shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="shrink-0 bg-[#0E4D34] text-white px-4 py-3.5 border-b-2 border-[#D4AF37]/80 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="w-4 h-4 text-[#FF85CE] shrink-0" />
            <h3 className="text-sm font-extrabold truncate">
              🚨 รายงานความปลอดภัย White-Zone
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างรายงาน"
            className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <div className="p-5 text-center space-y-4">
            <div className="mx-auto w-14 h-14 rounded-full bg-[#0E4D34] border-2 border-[#D4AF37] text-[#F6D87E] flex items-center justify-center text-2xl shadow-md">
              ✅
            </div>
            <div className="space-y-1.5">
              <h4 className="text-sm font-extrabold text-[#0E4D34]">
                ✅ ส่งรายงานเข้าสู่ระบบตรวจสอบ White-Zone เรียบร้อยแล้ว
              </h4>
              <p className="text-xs text-[#4C665B] leading-relaxed">
                ขอบคุณที่ช่วยดูแลชุมชน UniSociety ให้ปลอดภัยสำหรับทุกคน ทีม White-Zone
                จะตรวจสอบและดำเนินการอย่างเคร่งครัดค่ะ
              </p>
            </div>
            <div className="space-y-2 pt-1">
              {!isGroup && (
                <button
                  type="button"
                  onClick={() => {
                    onBlockImmediately();
                    onClose();
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-extrabold cursor-pointer"
                >
                  ⛔ บล็อกผู้ใช้รายนี้ทันที
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onHideChatImmediately();
                  onClose();
                }}
                className="w-full py-2.5 rounded-xl bg-[#FFE4EC] hover:bg-[#FFD4E2] border border-[#FF85CE] text-[#0E4D34] text-xs font-extrabold cursor-pointer"
              >
                🙈 ซ่อนแชทนี้
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 rounded-xl bg-white border border-[#D4AF37]/60 text-xs font-bold text-[#0E4D34] cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <div className="p-2.5 rounded-xl bg-white border border-[#F0D3DF] text-xs text-[#0E4D34]">
                <p className="font-extrabold">เป้าหมายการรายงาน: {targetName}</p>
                {messageExcerpt && (
                  <p className="mt-1 text-[11px] text-[#5C7369] italic line-clamp-2">
                    ข้อความ: &ldquo;{messageExcerpt}&rdquo;
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-extrabold text-[#0E4D34]">
                  เลือกหมวดหมู่ที่ต้องการรายงาน (6 หมวดหมู่):
                </p>
                {REPORT_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`w-full p-2.5 rounded-xl border text-left flex items-center gap-2 text-xs transition-all cursor-pointer ${
                        active
                          ? 'bg-[#FFE4EC] border-[#D4AF37] font-extrabold text-[#0E4D34]'
                          : 'bg-white border-[#F2D5E0] text-[#284438] hover:border-[#D4AF37]/70'
                      }`}
                    >
                      <span className="text-base shrink-0">{cat.icon}</span>
                      <span className="flex-1 leading-snug">{cat.label}</span>
                      {active && (
                        <Check className="w-4 h-4 text-[#0E4D34] shrink-0 stroke-[3]" />
                      )}
                    </button>
                  );
                })}
              </div>

              <textarea
                rows={2}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="รายละเอียดเพิ่มเติม (ไม่บังคับ)..."
                className="w-full p-2.5 rounded-xl bg-white border border-[#D4AF37]/55 text-xs text-[#0E4D34] focus:outline-none resize-none"
              />
            </div>

            <div className="shrink-0 p-3 bg-white border-t border-[#F0D3DF] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-bold text-[#5C7369] cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="px-5 py-2.5 rounded-xl bg-[#0E4D34] hover:bg-[#0B3B28] border border-[#D4AF37] text-[#F6D87E] text-xs font-extrabold cursor-pointer"
              >
                ส่งรายงาน White-Zone
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
