import React, { useEffect, useState } from 'react';
import {
  Archive,
  Check,
  Clock,
  Eye,
  Globe,
  History,
  Music,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { STORY_GRADIENT_CLASSES, VerticalSceneArtwork } from './StoriesClipsArtwork';
import {
  formatRemainingStoryHours,
  formatSecondsMmSs,
  getStoryEffectFilterClass,
  getStoryEffectOverlayTintClass,
  getStoryPrivacyLabel,
  resolveStoryDurationSec,
  type FeedStoryItem,
  type StoryPrivacyLevel,
} from './storiesAndClipsData';
import { formatThaiRelativeTime } from '../../utils/relativeTime';

interface StoryArchiveModalProps {
  activeOwnStories: FeedStoryItem[];
  archivedStories: FeedStoryItem[];
  initialTab?: 'archive' | 'active';
  onClose: () => void;
  onCreateStory: () => void;
  onWatchActiveStory: (storyId: string) => void;
  onWatchArchivedStory: (index: number) => void;
  onArchiveActiveStory: (storyId: string) => void;
  onRepostArchivedStory: (story: FeedStoryItem) => void;
  onDeleteActiveStory: (storyId: string) => void;
  onDeleteArchivedStory: (storyId: string) => void;
  onUpdateStoryPrivacy: (storyId: string, privacy: StoryPrivacyLevel) => void;
}

const PRIVACY_CHOICES: Array<{ id: StoryPrivacyLevel; label: string }> = [
  { id: 'public', label: 'สาธารณะ' },
  { id: 'friends', label: 'เพื่อน' },
  { id: 'custom', label: 'กำหนดเอง' },
];

export const StoryArchiveModal: React.FC<StoryArchiveModalProps> = ({
  activeOwnStories,
  archivedStories,
  initialTab = 'archive',
  onClose,
  onCreateStory,
  onWatchActiveStory,
  onWatchArchivedStory,
  onArchiveActiveStory,
  onRepostArchivedStory,
  onDeleteActiveStory,
  onDeleteArchivedStory,
  onUpdateStoryPrivacy,
}) => {
  const [tab, setTab] = useState<'archive' | 'active'>(initialTab);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingPrivacyId, setEditingPrivacyId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const renderStoryThumbnail = (story: FeedStoryItem) => (
    <div
      className={`absolute inset-0 ${getStoryEffectFilterClass(story.effectId)}`}
    >
      {story.mediaKind === 'image' && story.mediaUrl ? (
        <img
          src={story.mediaUrl}
          alt={story.caption || 'สตอรี่ของคุณ'}
          draggable={false}
          className="w-full h-full object-cover object-top block"
        />
      ) : story.mediaKind === 'video' && story.mediaUrl ? (
        <video
          src={story.mediaUrl}
          poster={story.posterUrl}
          muted
          playsInline
          preload="metadata"
          className="w-full h-full object-cover object-top block"
        />
      ) : story.mediaKind === 'video' && story.posterUrl ? (
        <img
          src={story.posterUrl}
          alt={story.caption || 'ตัวอย่างวิดีโอสตอรี่ของคุณ'}
          draggable={false}
          className="w-full h-full object-cover object-top block"
        />
      ) : story.mediaKind === 'text' ? (
        <div
          className={`w-full h-full flex items-center justify-center p-3 text-center ${
            STORY_GRADIENT_CLASSES[story.gradientId ?? 'emerald-gold']
          }`}
        >
          <p className="text-xs font-extrabold text-white leading-snug line-clamp-4">
            {story.caption ||
              story.overlays?.find((o) => o.kind === 'text')?.content ||
              'สตอรี่ข้อความ'}
          </p>
        </div>
      ) : (
        <VerticalSceneArtwork sceneId={story.sceneId ?? 'ari-latte-pour'} />
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[72] bg-[#0B2119]/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="คลังสตอรี่และการจัดการ"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[700px] max-h-[90dvh] rounded-t-[26px] sm:rounded-[26px] bg-[#FDF2F4] border-2 border-[#D4AF37]/75 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-white/95 border-b border-[#EED5DC] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#1B4332] border border-[#D4AF37] text-[#F6DE92] flex items-center justify-center shrink-0">
              <Archive className="w-4.5 h-4.5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-[#1B4332] truncate">
                คลังสตอรี่และการจัดการ
              </h2>
              <p className="text-[11px] font-semibold text-[#5A7569] truncate">
                สตอรี่จะแสดงบนฟีดครบ 24 ชั่วโมงก่อนย้ายเข้าคลังอัตโนมัติ และลบออกจากคลังได้ทุกเมื่อ
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างคลังสตอรี่"
            className="w-9 h-9 rounded-full bg-[#FDF2F4] hover:bg-[#F3DDE2] border border-[#E6CCD2] text-[#1B4332] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-Tabs: คลังสตอรี่ | กำลังเผยแพร่ 24 ชม. */}
        <div
          role="tablist"
          aria-label="สลับมุมมองคลังสตอรี่และสตอรี่ที่กำลังเผยแพร่"
          className="px-4 pt-3 pb-2 bg-[#FDF2F4] flex items-center gap-2 border-b border-[#EED5DC] shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'archive'}
            onClick={() => {
              setTab('archive');
              setConfirmDeleteId(null);
              setEditingPrivacyId(null);
            }}
            className={`flex-1 min-h-[40px] px-3 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
              tab === 'archive'
                ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37] shadow-xs'
                : 'bg-white text-[#1B4332] border-[#E6CCD2] hover:bg-[#FFF7F8]'
            }`}
          >
            <History className="w-4 h-4 shrink-0" />
            <span>คลังสตอรี่ ({archivedStories.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'active'}
            onClick={() => {
              setTab('active');
              setConfirmDeleteId(null);
              setEditingPrivacyId(null);
            }}
            className={`flex-1 min-h-[40px] px-3 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
              tab === 'active'
                ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37] shadow-xs'
                : 'bg-white text-[#1B4332] border-[#E6CCD2] hover:bg-[#FFF7F8]'
            }`}
          >
            <Clock className="w-4 h-4 shrink-0" />
            <span>กำลังเผยแพร่ 24 ชม. ({activeOwnStories.length})</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {tab === 'archive' ? (
            <>
              <div className="rounded-2xl bg-white/90 border border-[#E6CCD2] px-3.5 py-2.5 flex items-center justify-between gap-3">
                <p className="text-xs font-semibold text-[#3C5B4D] leading-relaxed">
                  สตอรี่ที่แสดงบนฟีดครบ 24 ชั่วโมงแล้ว (หรือที่คุณเลือกเก็บเข้าคลัง) จะย้ายมาเก็บไว้ที่นี่อย่างเป็นส่วนตัว สามารถเปิดชมย้อนหลัง แชร์ลงฟีดอีกครั้ง หรือลบ/ยกเลิกออกจากคลังได้ทุกเมื่อ
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onCreateStory();
                  }}
                  className="shrink-0 px-3 py-1.5 rounded-xl bg-[#1B4332] hover:bg-[#143527] text-[#F6DE92] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>สร้างใหม่</span>
                </button>
              </div>

              {archivedStories.length === 0 ? (
                <div className="rounded-2xl bg-white border border-dashed border-[#D4AF37]/70 p-8 text-center space-y-3">
                  <div className="w-12 h-12 mx-auto rounded-full bg-[#FDF2F4] border border-[#D4AF37]/60 text-[#1B4332] flex items-center justify-center">
                    <Archive className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-extrabold text-[#1B4332]">
                    ยังไม่มีสตอรี่ในคลังของคุณ
                  </p>
                  <p className="text-xs font-medium text-[#5A7569]">
                    สตอรี่ที่คุณแชร์จะแสดงบนฟีด 24 ชั่วโมงก่อน แล้วจึงย้ายมาเก็บในคลังสตอรี่อัตโนมัติ
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {archivedStories.map((story, idx) => {
                    const isConfirming = confirmDeleteId === story.id;
                    const durationSec = resolveStoryDurationSec(story);
                    return (
                      <div
                        key={story.id}
                        className="rounded-2xl bg-white border border-[#E6CCD2] shadow-xs overflow-hidden flex flex-col"
                      >
                        {/* Vertical Story Preview Tile */}
                        <button
                          type="button"
                          onClick={() => onWatchArchivedStory(idx)}
                          aria-label={`เปิดชมสตอรี่ในคลัง: ${story.caption || 'สตอรี่ของคุณ'}`}
                          className="relative w-full aspect-[9/14] overflow-hidden text-left group cursor-pointer bg-[#10291F]"
                        >
                          {renderStoryThumbnail(story)}
                          {getStoryEffectOverlayTintClass(story.effectId) && (
                            <div
                              className={`absolute inset-0 pointer-events-none ${getStoryEffectOverlayTintClass(
                                story.effectId
                              )}`}
                              aria-hidden="true"
                            />
                          )}
                          <div className="absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-black/65 to-transparent pointer-events-none" />
                          <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 via-black/40 to-transparent pointer-events-none" />

                          {/* Top-Left Date Badge */}
                          <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-lg bg-black/55 text-[10px] font-bold text-[#F6DE92]">
                            {formatThaiRelativeTime(story.createdAt, Date.now())}
                          </span>

                          {/* Top-Right Duration Badge */}
                          <span className="absolute top-2 right-2 z-10 px-1.5 py-0.5 rounded-lg bg-black/55 text-[10px] font-bold text-white tabular-nums">
                            {formatSecondsMmSs(durationSec)}
                          </span>

                          {/* Bottom Meta */}
                          <div className="absolute inset-x-0 bottom-0 z-10 p-2.5 space-y-1">
                            {story.musicTrack && (
                              <p className="inline-flex items-center gap-1 text-[10px] font-bold text-[#F6DE92] max-w-full truncate">
                                <Music className="w-3 h-3 shrink-0" />
                                <span className="truncate">{story.musicTrack.title}</span>
                              </p>
                            )}
                            <p className="text-[11px] font-bold text-white leading-snug line-clamp-2 drop-shadow-xs">
                              {story.caption || 'แตะเพื่อเปิดชมสตอรี่แบบเต็มจอ'}
                            </p>
                          </div>
                        </button>

                        {/* Action Bar */}
                        <div className="p-2 bg-white space-y-1.5">
                          {isConfirming ? (
                            <div className="p-2 rounded-xl bg-rose-50 border border-rose-200 space-y-1.5">
                              <p className="text-[10.5px] font-extrabold text-rose-800 text-center">
                                ยืนยันลบ/ยกเลิกรายการนี้จากคลัง?
                              </p>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="flex-1 py-1 rounded-lg bg-white border border-rose-200 text-[11px] font-bold text-[#1B4332] cursor-pointer"
                                >
                                  ไม่ลบ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteArchivedStory(story.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="flex-1 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-[11px] font-extrabold text-white cursor-pointer"
                                >
                                  ลบออกจากคลัง
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onRepostArchivedStory(story)}
                                className="w-full py-1.5 px-2 rounded-xl bg-[#1B4332] hover:bg-[#143527] text-[#F6DE92] text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                                <span>แชร์ลงสตอรี่อีกครั้ง</span>
                              </button>
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onWatchArchivedStory(idx)}
                                  className="py-1.5 px-2 rounded-xl bg-[#FDF2F4] hover:bg-[#F5DFE4] border border-[#E6CCD2] text-[#1B4332] text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                                >
                                  <Eye className="w-3 h-3 shrink-0" />
                                  <span>ดูเต็มจอ</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(story.id)}
                                  className="py-1.5 px-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3 shrink-0" />
                                  <span>ลบจากคลัง</span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <>
              {activeOwnStories.length === 0 ? (
                <div className="rounded-2xl bg-white border border-dashed border-[#D4AF37]/70 p-8 text-center space-y-3">
                  <div className="w-12 h-12 mx-auto rounded-full bg-[#FDF2F4] border border-[#D4AF37]/60 text-[#1B4332] flex items-center justify-center">
                    <Clock className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-extrabold text-[#1B4332]">
                    ยังไม่มีสตอรี่ของคุณที่กำลังเผยแพร่ใน 24 ชม. นี้
                  </p>
                  <p className="text-xs font-medium text-[#5A7569]">
                    คุณสามารถสร้างสตอรี่ใหม่ หรือแชร์สตอรี่เดิมจากแท็บ “คลังสตอรี่” กลับมาได้ทันที
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onCreateStory();
                    }}
                    className="mt-1 px-4 py-2 rounded-xl bg-[#1B4332] hover:bg-[#143527] text-[#F6DE92] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>สร้างสตอรี่ใหม่เลย</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {activeOwnStories.map((story) => {
                    const isConfirming = confirmDeleteId === story.id;
                    const isEditingPrivacy = editingPrivacyId === story.id;
                    const durationSec = resolveStoryDurationSec(story);
                    return (
                      <div
                        key={story.id}
                        className="rounded-2xl bg-white border border-[#E6CCD2] p-3 shadow-xs flex gap-3 items-stretch"
                      >
                        {/* Mini Vertical Preview */}
                        <button
                          type="button"
                          onClick={() => onWatchActiveStory(story.id)}
                          aria-label="เปิดชมสตอรี่ที่กำลังเผยแพร่"
                          className="relative w-[78px] sm:w-[88px] aspect-[9/15] shrink-0 rounded-xl overflow-hidden bg-[#10291F] border border-[#E6CCD2] cursor-pointer"
                        >
                          {renderStoryThumbnail(story)}
                          {getStoryEffectOverlayTintClass(story.effectId) && (
                            <div
                              className={`absolute inset-0 pointer-events-none ${getStoryEffectOverlayTintClass(
                                story.effectId
                              )}`}
                              aria-hidden="true"
                            />
                          )}
                          <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/60 text-[9.5px] font-bold text-[#F6DE92] tabular-nums">
                            {formatSecondsMmSs(durationSec)}
                          </span>
                        </button>

                        {/* Details & Management Actions */}
                        <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E9F5EE] text-[#1B4332] text-[10.5px] font-extrabold">
                                <Clock className="w-3 h-3 text-[#2D6A4F]" />
                                <span>{formatRemainingStoryHours(story.createdAt)}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingPrivacyId(isEditingPrivacy ? null : story.id)
                                }
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FDF2F4] hover:bg-[#F5DFE4] border border-[#E6CCD2] text-[#1B4332] text-[10.5px] font-bold cursor-pointer"
                              >
                                {story.privacy === 'friends' ? (
                                  <Users className="w-3 h-3" />
                                ) : story.privacy === 'custom' ? (
                                  <SlidersHorizontal className="w-3 h-3" />
                                ) : (
                                  <Globe className="w-3 h-3" />
                                )}
                                <span>{getStoryPrivacyLabel(story.privacy)}</span>
                              </button>
                            </div>

                            <p className="text-xs sm:text-[13px] font-bold text-[#1B4332] line-clamp-2">
                              {story.caption ||
                                story.overlays?.find((o) => o.kind === 'text')?.content ||
                                'สตอรี่ของคุณบน PopSocial'}
                            </p>

                            {story.musicTrack && (
                              <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5A7569] truncate max-w-full">
                                <Music className="w-3 h-3 text-[#B68E27] shrink-0" />
                                <span className="truncate">
                                  {story.musicTrack.title} • {story.musicTrack.artist}
                                </span>
                              </p>
                            )}
                          </div>

                          {/* Inline Privacy Picker */}
                          {isEditingPrivacy && (
                            <div className="grid grid-cols-3 gap-1.5 pt-1">
                              {PRIVACY_CHOICES.map((opt) => {
                                const active = (story.privacy ?? 'public') === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => {
                                      onUpdateStoryPrivacy(story.id, opt.id);
                                      setEditingPrivacyId(null);
                                    }}
                                    className={`py-1 px-2 rounded-lg text-[11px] font-extrabold border inline-flex items-center justify-center gap-1 cursor-pointer ${
                                      active
                                        ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37]'
                                        : 'bg-[#FDF2F4] text-[#1B4332] border-[#E6CCD2]'
                                    }`}
                                  >
                                    {active && <Check className="w-3 h-3 shrink-0" />}
                                    <span>{opt.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* Inline Delete Confirmation or Standard Controls */}
                          {isConfirming ? (
                            <div className="p-2 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 flex-wrap">
                              <span className="text-[11px] font-extrabold text-rose-800">
                                ยืนยันลบสตอรี่นี้ออกจากฟีด?
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-[11px] font-bold text-[#1B4332] cursor-pointer"
                                >
                                  ยกเลิก
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteActiveStory(story.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-[11px] font-extrabold text-white cursor-pointer"
                                >
                                  ยืนยันลบ
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => onWatchActiveStory(story.id)}
                                className="px-2.5 py-1.5 rounded-xl bg-[#1B4332] hover:bg-[#143527] text-[#F6DE92] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 shrink-0" />
                                <span>ดูสตอรี่</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onArchiveActiveStory(story.id)}
                                className="px-2.5 py-1.5 rounded-xl bg-[#FDF2F4] hover:bg-[#F5DFE4] border border-[#E6CCD2] text-[#1B4332] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Archive className="w-3.5 h-3.5 text-[#B68E27] shrink-0" />
                                <span>เก็บเข้าคลัง</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(story.id)}
                                className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                <span>ลบสตอรี่</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
