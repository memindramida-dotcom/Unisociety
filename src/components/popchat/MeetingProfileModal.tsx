import React, { useRef, useState } from 'react';
import {
  Camera,
  Check,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { PinkTikkyAvatar } from '../messenger/PinkTikkySticker';
import type {
  MeetingSubProfile,
  SubProfileAvatarType,
} from './popChatTypes';

interface MeetingProfileModalProps {
  roomId: string;
  roomName: string;
  mainAccountName: string;
  subProfiles: MeetingSubProfile[];
  activeProfileId: string; // 'main' or subProfile.id
  onSelectProfile: (profileId: string) => void;
  onSaveSubProfile: (
    profile: Omit<MeetingSubProfile, 'id' | 'createdAt'>,
    editId?: string,
    activateImmediately?: boolean
  ) => void;
  onDeleteSubProfile: (profileId: string) => void;
  onClose: () => void;
}

const ROLE_SYMBOL_PRESETS = ['💼', '💻', '🎭', '👑', '🛡️', '🌸', '🚀', '🎨'] as const;

const GRADIENT_PRESETS = [
  { id: 'emerald_gold', label: 'มรกต-ทอง', value: 'from-[#0E4D34] to-[#D4AF37]' },
  { id: 'pink_gold', label: 'ชมพูมุก-ทอง', value: 'from-[#FF85CE] to-[#D4AF37]' },
  { id: 'forest_mint', label: 'เขียวมรกตสด', value: 'from-[#14532D] to-[#10B981]' },
  { id: 'rose_berry', label: 'โรสพาสเทล', value: 'from-[#DB2777] to-[#FF85CE]' },
] as const;

export const MeetingProfileModal: React.FC<MeetingProfileModalProps> = ({
  roomName,
  mainAccountName,
  subProfiles,
  activeProfileId,
  onSelectProfile,
  onSaveSubProfile,
  onDeleteSubProfile,
  onClose,
}) => {
  const [editorMode, setEditorMode] = useState<'none' | 'create' | 'edit'>('none');
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [displayName, setDisplayName] = useState('');
  const [roleLabel, setRoleLabel] = useState('');
  const [avatarType, setAvatarType] = useState<SubProfileAvatarType>('symbol');
  const [avatarImageUrl, setAvatarImageUrl] = useState<string | undefined>(undefined);
  const [avatarSymbol, setAvatarSymbol] = useState<string>('💼');
  const [avatarGradient, setAvatarGradient] = useState<string>(GRADIENT_PRESETS[0].value);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const openCreateForm = () => {
    setEditorMode('create');
    setEditingId(undefined);
    setDisplayName('');
    setRoleLabel('');
    setAvatarType('symbol');
    setAvatarImageUrl(undefined);
    setAvatarSymbol('🎭');
    setAvatarGradient(GRADIENT_PRESETS[0].value);
    setFormError(null);
    setConfirmDeleteId(null);
  };

  const openEditForm = (profile: MeetingSubProfile) => {
    setEditorMode('edit');
    setEditingId(profile.id);
    setDisplayName(profile.displayName);
    setRoleLabel(profile.roleLabel);
    setAvatarType(profile.avatarType);
    setAvatarImageUrl(profile.avatarImageUrl);
    setAvatarSymbol(profile.avatarSymbol || '💼');
    setAvatarGradient(profile.avatarGradient);
    setFormError(null);
    setConfirmDeleteId(null);
  };

  const handleUploadAvatarImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarImageUrl(reader.result);
        setAvatarType('image');
        setFormError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitForm = (activateImmediately: boolean) => {
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setFormError('กรุณาตั้งชื่อแสดงผลสำหรับโปรไฟล์ย่อยก่อนค่ะ');
      return;
    }
    if (avatarType === 'image' && !avatarImageUrl) {
      setFormError('กรุณาอัปโหลดรูปภาพ หรือเลือกอวาตาร์น้อง Pink Tikky / สัญลักษณ์');
      return;
    }
    onSaveSubProfile(
      {
        displayName: trimmedName,
        roleLabel: roleLabel.trim() || 'โปรไฟล์เฉพาะห้องประชุม',
        avatarType,
        avatarImageUrl: avatarType === 'image' ? avatarImageUrl : undefined,
        avatarSymbol: avatarType === 'symbol' ? avatarSymbol : undefined,
        avatarGradient,
      },
      editingId,
      activateImmediately
    );
    setEditorMode('none');
    setEditingId(undefined);
  };

  const renderProfileAvatar = (profile: {
    avatarType: SubProfileAvatarType;
    avatarImageUrl?: string;
    avatarSymbol?: string;
    avatarGradient: string;
    displayName: string;
  }, sizePx = 48) => (
    <div
      style={{ width: sizePx, height: sizePx }}
      className={`rounded-full bg-gradient-to-br ${profile.avatarGradient} border-2 border-[#D4AF37] overflow-hidden flex items-center justify-center text-white font-extrabold shrink-0 shadow-xs`}
    >
      {profile.avatarType === 'image' && profile.avatarImageUrl ? (
        <img
          src={profile.avatarImageUrl}
          alt={profile.displayName}
          className="w-full h-full object-cover"
        />
      ) : profile.avatarType === 'pink_tikky' ? (
        <PinkTikkyAvatar size={sizePx} />
      ) : (
        <span className={sizePx >= 60 ? 'text-2xl' : 'text-lg'}>
          {profile.avatarSymbol || profile.displayName.slice(0, 2)}
        </span>
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="ตั้งค่าโปรไฟล์เฉพาะห้องประชุม"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[470px] max-h-[90vh] rounded-[26px] bg-[#FFF5F6] border-2 border-[#D4AF37] shadow-[0_24px_64px_rgba(14,77,52,0.45)] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 bg-[#0E4D34] text-white px-4 py-3.5 border-b-2 border-[#D4AF37] flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-1.5">
              <span>🎭</span>
              <span className="truncate">ตั้งค่าโปรไฟล์เฉพาะห้องประชุม</span>
            </h3>
            <p className="text-[11px] text-[#F6D87E]/95 mt-0.5 leading-snug">
              ไม่กระทบโปรไฟล์หลักของบัญชี · ห้อง:{' '}
              <strong className="text-white">{roomName}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างจัดการโปรไฟล์ห้องประชุม"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Privacy Assurance Notice */}
          <div className="p-2.5 rounded-2xl bg-[#FFFBE6] border border-[#D4AF37]/75 flex items-start gap-2 text-[11px] text-[#0E4D34]">
            <ShieldCheck className="w-4 h-4 text-[#B68816] shrink-0 mt-0.5" />
            <p className="leading-snug font-semibold">
              <strong>Multi-Profile สไตล์ LINE:</strong> สลับชื่อและรูปเฉพาะห้องนี้ได้ใน 1 แตะ
              แม้กำลังประชุมอยู่ โดยไม่เปลี่ยนโปรไฟล์หลักบนหน้าฟีดหรือ Messenger ค่ะ
            </p>
          </div>

          {/* CREATE / EDIT SUB-PROFILE FORM */}
          {editorMode !== 'none' ? (
            <div className="p-4 rounded-2xl bg-white border-2 border-[#D4AF37] shadow-sm space-y-3.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs sm:text-sm font-extrabold text-[#0E4D34]">
                  {editorMode === 'edit'
                    ? '✏️ แก้ไขชื่อ / เปลี่ยนรูปโปรไฟล์ย่อย'
                    : '✨ สร้างโปรไฟล์ย่อยใหม่ (ไม่จำกัดจำนวน)'}
                </h4>
                <button
                  type="button"
                  onClick={() => setEditorMode('none')}
                  className="text-xs font-bold text-[#B82D65] hover:underline cursor-pointer"
                >
                  ย้อนกลับ
                </button>
              </div>

              {/* Live Avatar Preview */}
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#FFF5F6] border border-[#F2D2DF]">
                {renderProfileAvatar(
                  {
                    avatarType,
                    avatarImageUrl,
                    avatarSymbol,
                    avatarGradient,
                    displayName: displayName || 'โปรไฟล์ใหม่',
                  },
                  64
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-[#0E4D34] truncate">
                    {displayName.trim() || 'ชื่อแสดงผลในห้องประชุม'}
                  </p>
                  <p className="text-[11px] font-bold text-[#B82D65] truncate">
                    {roleLabel.trim() || 'บทบาท / ตำแหน่งเฉพาะห้อง'}
                  </p>
                  <p className="text-[10px] text-[#60766C] mt-0.5">
                    ตัวอย่างที่จะแสดงในรายชื่อผู้ประชุมและช่องแชท
                  </p>
                </div>
              </div>

              {/* Display Name & Role */}
              <div className="space-y-2">
                <div>
                  <label className="text-[11px] font-extrabold text-[#0E4D34]">
                    ชื่อแสดงผลเฉพาะห้องประชุม *
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => {
                      setDisplayName(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="เช่น คุณรมิดา (ผู้บริหาร), Mind Dev, น้องพิงค์โฮสต์..."
                    className="mt-1 w-full h-10 px-3 rounded-xl bg-[#FFF5F6] border border-[#D4AF37]/70 text-xs sm:text-sm text-[#0E4D34] focus:outline-none focus:border-[#0E4D34]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-extrabold text-[#0E4D34]">
                    บทบาทหรือหมวดโปรไฟล์
                  </label>
                  <input
                    type="text"
                    value={roleLabel}
                    onChange={(e) => setRoleLabel(e.target.value)}
                    placeholder="เช่น โปรไฟล์งานทางการ, ทีมพัฒนา, ไม่เปิดเผยใบหน้า"
                    className="mt-1 w-full h-9 px-3 rounded-xl bg-[#FFF5F6] border border-[#D4AF37]/50 text-xs text-[#0E4D34] focus:outline-none focus:border-[#0E4D34]"
                  />
                </div>
              </div>

              {/* Avatar Source Picker */}
              <div className="space-y-2">
                <p className="text-[11px] font-extrabold text-[#0E4D34]">
                  เลือกรูปโปรไฟล์ย่อย:
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadAvatarImage}
                  className="hidden"
                />

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`p-2 rounded-xl border text-[11px] font-extrabold flex flex-col items-center gap-1 cursor-pointer transition-all ${
                      avatarType === 'image'
                        ? 'bg-[#FFE4EC] border-[#D4AF37] text-[#0E4D34] ring-2 ring-[#FF85CE]/60'
                        : 'bg-[#FFF5F6] border-[#F0D3DF] text-[#355447] hover:border-[#D4AF37]'
                    }`}
                  >
                    <Camera className="w-4 h-4 text-[#0E4D34]" />
                    <span>อัปโหลดรูป</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAvatarType('pink_tikky');
                      setFormError(null);
                    }}
                    className={`p-2 rounded-xl border text-[11px] font-extrabold flex flex-col items-center gap-1 cursor-pointer transition-all ${
                      avatarType === 'pink_tikky'
                        ? 'bg-[#FFE4EC] border-[#D4AF37] text-[#0E4D34] ring-2 ring-[#FF85CE]/60'
                        : 'bg-[#FFF5F6] border-[#F0D3DF] text-[#355447] hover:border-[#D4AF37]'
                    }`}
                  >
                    <div className="w-5 h-5 rounded-full overflow-hidden border border-[#D4AF37]">
                      <PinkTikkyAvatar size={20} />
                    </div>
                    <span>Pink Tikky 3D</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAvatarType('symbol');
                      setFormError(null);
                    }}
                    className={`p-2 rounded-xl border text-[11px] font-extrabold flex flex-col items-center gap-1 cursor-pointer transition-all ${
                      avatarType === 'symbol'
                        ? 'bg-[#FFE4EC] border-[#D4AF37] text-[#0E4D34] ring-2 ring-[#FF85CE]/60'
                        : 'bg-[#FFF5F6] border-[#F0D3DF] text-[#355447] hover:border-[#D4AF37]'
                    }`}
                  >
                    <Sparkles className="w-4 h-4 text-[#B68816]" />
                    <span>สัญลักษณ์</span>
                  </button>
                </div>

                {avatarType === 'image' && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-2 rounded-xl bg-[#FFFBE6] hover:bg-[#FFF2C6] border border-dashed border-[#D4AF37] text-xs font-extrabold text-[#0E4D34] cursor-pointer"
                  >
                    📷 {avatarImageUrl ? 'เปลี่ยนรูปภาพจากเครื่อง' : 'เลือกรูปภาพจากเครื่องของคุณ'}
                  </button>
                )}

                {avatarType === 'symbol' && (
                  <div className="space-y-2 pt-1">
                    <div className="grid grid-cols-8 gap-1.5">
                      {ROLE_SYMBOL_PRESETS.map((sym) => (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => setAvatarSymbol(sym)}
                          className={`h-9 rounded-xl border text-base flex items-center justify-center cursor-pointer transition-transform ${
                            avatarSymbol === sym
                              ? 'bg-[#FFE4EC] border-[#D4AF37] scale-105'
                              : 'bg-[#FFF5F6] border-[#F0D3DF]'
                          }`}
                        >
                          {sym}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {GRADIENT_PRESETS.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setAvatarGradient(g.value)}
                          className={`py-1.5 px-2 rounded-xl border text-[10px] font-extrabold flex items-center justify-center gap-1 cursor-pointer ${
                            avatarGradient === g.value
                              ? 'border-[#0E4D34] bg-[#FFFBE6] text-[#0E4D34]'
                              : 'border-[#F0D3DF] bg-white text-[#5A7066]'
                          }`}
                        >
                          <span
                            className={`w-3 h-3 rounded-full bg-gradient-to-br ${g.value} shrink-0`}
                          />
                          <span className="truncate">{g.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {formError && (
                <p className="text-xs font-bold text-[#D92D62] bg-[#FFE4EC] px-3 py-2 rounded-xl border border-[#FF85CE]">
                  {formError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditorMode('none')}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-[#5A7066] hover:bg-[#FFF5F6] cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={() => handleSubmitForm(true)}
                  className="px-4 py-2 rounded-xl bg-[#0E4D34] hover:bg-[#0B3B28] border border-[#D4AF37] text-[#F6D87E] text-xs font-extrabold cursor-pointer shadow-xs"
                >
                  {editorMode === 'edit'
                    ? 'บันทึกการแก้ไขและใช้งาน'
                    : 'สร้างและใช้ในห้องนี้ทันที'}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Create Unlimited Sub-Profiles CTA */}
              <button
                type="button"
                onClick={openCreateForm}
                className="w-full py-2.5 px-4 rounded-2xl border-2 border-dashed border-[#D4AF37] bg-gradient-to-r from-[#FFFBE6] to-[#FFE4EC] hover:brightness-98 text-[#0E4D34] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
              >
                <Plus className="w-4 h-4 text-[#B68816] stroke-[3]" />
                <span>+ สร้างโปรไฟล์ย่อยใหม่ (ไม่จำกัดจำนวน)</span>
              </button>

              {/* Main Account Profile Option */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-extrabold text-[#0E4D34]/80 px-1">
                  โปรไฟล์หลักของบัญชี
                </p>
                <button
                  type="button"
                  onClick={() => onSelectProfile('main')}
                  className={`w-full p-3 rounded-2xl border-2 flex items-center justify-between gap-3 text-left transition-all cursor-pointer ${
                    activeProfileId === 'main'
                      ? 'bg-gradient-to-r from-[#FFFBE6] to-[#FFE4EC] border-[#D4AF37] ring-2 ring-[#FF85CE]/70 shadow-xs'
                      : 'bg-white border-[#F0D3DF] hover:border-[#D4AF37]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#0E4D34] to-[#D4AF37] border-2 border-[#D4AF37] text-[#F6D87E] font-extrabold text-sm flex items-center justify-center shrink-0">
                      {mainAccountName.slice(0, 2) || 'คุณ'}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#0E4D34] truncate flex items-center gap-1.5">
                        <span className="truncate">{mainAccountName}</span>
                        <span className="px-1.5 py-0.5 rounded-full bg-[#0E4D34] text-[#F6D87E] text-[9px] font-extrabold shrink-0">
                          โปรไฟล์หลัก
                        </span>
                      </p>
                      <p className="text-[11px] text-[#5C7369] truncate">
                        ใช้ชื่อและรูปจริงของบัญชี UniSociety
                      </p>
                    </div>
                  </div>

                  {activeProfileId === 'main' ? (
                    <span className="px-2.5 py-1 rounded-full bg-[#0E4D34] text-[#F6D87E] text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                      <span>กำลังใช้</span>
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full bg-[#FFF5F6] border border-[#F0D3DF] text-[10px] font-bold text-[#0E4D34] shrink-0">
                      เลือกใช้
                    </span>
                  )}
                </button>
              </div>

              {/* Sub-Profiles List (1-Tap Switch + Live Edit) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <p className="text-[11px] font-extrabold text-[#0E4D34]/80">
                    โปรไฟล์ย่อยของคุณ ({subProfiles.length} โปรไฟล์)
                  </p>
                  <span className="text-[10px] font-bold text-[#B82D65]">
                    แตะสลับได้ทันที 1 แตะ
                  </span>
                </div>

                {subProfiles.length === 0 ? (
                  <p className="text-xs text-center text-[#6B7F76] py-6 bg-white rounded-2xl border border-[#F0D3DF]">
                    ยังไม่มีโปรไฟล์ย่อย กดปุ่ม "+ สร้างโปรไฟล์ย่อยใหม่" ด้านบนได้เลยค่ะ
                  </p>
                ) : (
                  subProfiles.map((sp) => {
                    const isSelected = activeProfileId === sp.id;
                    const confirmingDelete = confirmDeleteId === sp.id;
                    return (
                      <div
                        key={sp.id}
                        className={`rounded-2xl border-2 p-3 transition-all space-y-2 ${
                          isSelected
                            ? 'bg-gradient-to-r from-[#FFFBE6] to-[#FFE4EC] border-[#D4AF37] ring-2 ring-[#FF85CE]/70 shadow-xs'
                            : 'bg-white border-[#F0D3DF] hover:border-[#D4AF37]'
                        }`}
                      >
                        <div
                          onClick={() => onSelectProfile(sp.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectProfile(sp.id);
                            }
                          }}
                          className="flex items-center justify-between gap-2.5 cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {renderProfileAvatar(sp, 48)}
                            <div className="min-w-0">
                              <p className="text-sm font-extrabold text-[#0E4D34] truncate">
                                {sp.displayName}
                              </p>
                              <p className="text-[11px] font-bold text-[#B82D65] truncate">
                                🎭 {sp.roleLabel}
                              </p>
                            </div>
                          </div>

                          {isSelected ? (
                            <span className="px-2.5 py-1 rounded-full bg-[#0E4D34] text-[#F6D87E] text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0">
                              <UserCheck className="w-3 h-3" />
                              <span>ใช้งานอยู่</span>
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full bg-[#FFF5F6] border border-[#F0D3DF] text-[10px] font-extrabold text-[#0E4D34] shrink-0">
                              สลับใช้
                            </span>
                          )}
                        </div>

                        {/* Edit / Delete Actions Row */}
                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#F4DAE4]/80">
                          <button
                            type="button"
                            onClick={() => openEditForm(sp)}
                            className="px-2.5 py-1 rounded-xl bg-[#FFF5F6] hover:bg-[#FFE4EC] border border-[#D4AF37]/60 text-[11px] font-extrabold text-[#0E4D34] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3 text-[#B68816]" />
                            <span>✏️ แก้ไขชื่อ / เปลี่ยนรูป</span>
                          </button>

                          {confirmingDelete ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteSubProfile(sp.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#E11D48] text-white text-[10px] font-extrabold cursor-pointer"
                              >
                                ยืนยันลบ
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-lg bg-[#EEF2F0] text-[#0E4D34] text-[10px] font-bold cursor-pointer"
                              >
                                ยกเลิก
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(sp.id)}
                              aria-label={`ลบโปรไฟล์ ${sp.displayName}`}
                              className="w-7 h-7 rounded-lg hover:bg-[#FFE4EC] text-[#B82D65] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 p-3 bg-white border-t border-[#F0D3DF] flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-[#5C7369]">
            บันทึกแยกตามแต่ละห้องอัตโนมัติ
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#0E4D34] hover:bg-[#0B3B28] border border-[#D4AF37] text-[#F6D87E] text-xs font-extrabold cursor-pointer"
          >
            เสร็จสิ้น
          </button>
        </div>
      </div>
    </div>
  );
};
