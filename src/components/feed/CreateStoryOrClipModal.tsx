import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Clapperboard,
  ImagePlus,
  Sparkles,
  Type,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type { UserIdentity } from '../../types/popsocial';
import {
  isSupportedImageFile,
  isSupportedVideoFile,
  prepareMediaFile,
} from '../../utils/feedMediaStorage';
import { STORY_GRADIENT_CLASSES, VerticalSceneArtwork } from './StoriesClipsArtwork';
import type {
  FeedPopClipItem,
  FeedStoryItem,
  StoryGradientId,
  VerticalSceneId,
} from './storiesAndClipsData';

interface CreateStoryOrClipModalProps {
  mode: 'story' | 'clip';
  user: UserIdentity;
  userAvatarUrl?: string;
  onClose: () => void;
  onPublishStory: (story: FeedStoryItem) => void;
  onPublishClip: (clip: FeedPopClipItem) => void;
  onOpenPopStudio: () => void;
}

const GRADIENT_OPTIONS: Array<{ id: StoryGradientId; label: string }> = [
  { id: 'emerald-gold', label: 'เขียวมรกต-ทอง' },
  { id: 'pearl-rose', label: 'ชมพูพาสเทล' },
  { id: 'sunset-amber', label: 'แสงเย็นอบอุ่น' },
  { id: 'deep-forest', label: 'เขียวเข้มหรู' },
];

const CLIP_TEMPLATE_SCENES: Array<{ id: VerticalSceneId; label: string }> = [
  { id: 'studio-color-grade', label: 'โทนสตูดิโอฟิล์ม' },
  { id: 'matcha-craft-bar', label: 'คาเฟ่ไลฟ์สไตล์' },
  { id: 'chiangmai-mist-trail', label: 'ธรรมชาติ-ท่องเที่ยว' },
  { id: 'bangkok-neon-stroll', label: 'แสงไฟยามค่ำคืน' },
];

export const CreateStoryOrClipModal: React.FC<CreateStoryOrClipModalProps> = ({
  mode,
  user,
  userAvatarUrl,
  onClose,
  onPublishStory,
  onPublishClip,
  onOpenPopStudio,
}) => {
  const isStory = mode === 'story';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Story specific states
  const [storyStyle, setStoryStyle] = useState<'media' | 'text'>('media');
  const [gradientId, setGradientId] = useState<StoryGradientId>('emerald-gold');
  const [caption, setCaption] = useState('');

  // PopClip specific states
  const [clipTitle, setClipTitle] = useState('');
  const [clipAudio, setClipAudio] = useState(`เสียงต้นฉบับ • ${user.displayName}`);
  const [templateScene, setTemplateScene] = useState<VerticalSceneId>('studio-color-grade');

  // Uploaded file preview
  const [uploadedKind, setUploadedKind] = useState<'image' | 'video' | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [uploadedPosterUrl, setUploadedPosterUrl] = useState<string | null>(null);
  const [uploadedMediaId, setUploadedMediaId] = useState<string | null>(null);
  const [uploadedName, setUploadedName] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validImage = isSupportedImageFile(file);
    const validVideo = isSupportedVideoFile(file);
    if (!validImage && !validVideo) {
      setErrorMsg('กรุณาเลือกไฟล์รูปภาพ (.jpg, .png, .webp) หรือวิดีโอ (.mp4, .webm, .mov)');
      return;
    }

    setErrorMsg(null);
    setIsProcessing(true);
    try {
      const prepared = await prepareMediaFile(file, 0);
      setUploadedKind(prepared.item.kind);
      setUploadedUrl(prepared.item.url);
      setUploadedPosterUrl(prepared.item.posterUrl ?? null);
      setUploadedMediaId(prepared.item.id);
      setUploadedName(file.name);
      if (isStory) {
        setStoryStyle('media');
      }
    } catch {
      setErrorMsg('ไม่สามารถอ่านไฟล์สื่อนี้ได้ กรุณาลองเลือกไฟล์ใหม่อีกครั้ง');
    } finally {
      setIsProcessing(false);
    }
  };

  const canPublish = isStory
    ? !isProcessing &&
      ((storyStyle === 'text' && caption.trim().length > 0) ||
        (storyStyle === 'media' && Boolean(uploadedUrl)))
    : !isProcessing && (clipTitle.trim().length > 0 || caption.trim().length > 0 || Boolean(uploadedUrl));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPublish) return;
    const now = Date.now();

    if (isStory) {
      const newStory: FeedStoryItem = {
        id: uploadedKind === 'video' && uploadedMediaId ? uploadedMediaId : `story-user-${now}`,
        authorName: user.displayName,
        authorAvatar: 'ramida',
        authorAvatarUrl: userAvatarUrl,
        createdAt: now,
        caption: caption.trim() || undefined,
        mediaKind:
          storyStyle === 'text'
            ? 'text'
            : uploadedKind === 'video'
              ? 'video'
              : 'image',
        mediaUrl: storyStyle === 'media' ? uploadedUrl ?? undefined : undefined,
        posterUrl:
          storyStyle === 'media' && uploadedKind === 'video'
            ? uploadedPosterUrl ?? undefined
            : undefined,
        gradientId: storyStyle === 'text' ? gradientId : undefined,
        isOwn: true,
        durationSec: uploadedKind === 'video' ? 10 : 6,
      };
      onPublishStory(newStory);
      return;
    }

    const cleanedCaption = caption.trim();
    const extractedTags = cleanedCaption.match(/#[\u0E00-\u0E7Fa-zA-Z0-9_]+/g) ?? ['#PopClips'];
    const newClip: FeedPopClipItem = {
      id: uploadedKind === 'video' && uploadedMediaId ? uploadedMediaId : `clip-user-${now}`,
      authorName: user.displayName,
      authorAvatar: 'ramida',
      authorAvatarUrl: userAvatarUrl,
      createdAt: now,
      title: clipTitle.trim() || 'คลิปสั้นใหม่บน PopClips',
      caption: cleanedCaption || 'แชร์โมเมนต์ใหม่ผ่าน PopClips ✨',
      hashtags: extractedTags,
      audioLabel: clipAudio.trim() || `เสียงต้นฉบับ • ${user.displayName}`,
      viewsCount: 1,
      likesCount: 1,
      likedByMe: true,
      isFollowing: false,
      sharesCount: 0,
      comments: [],
      durationLabel: uploadedKind === 'video' ? '0:15' : '0:10',
      mediaKind: uploadedUrl ? (uploadedKind === 'video' ? 'video' : 'image') : 'scene',
      mediaUrl: uploadedUrl ?? undefined,
      posterUrl: uploadedKind === 'video' ? uploadedPosterUrl ?? undefined : undefined,
      sceneId: uploadedUrl ? undefined : templateScene,
      isOwn: true,
    };
    onPublishClip(newClip);
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-[#081A13]/70 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={isStory ? 'สร้างสตอรี่ใหม่' : 'สร้างคลิป PopClips ใหม่'}
      onClick={onClose}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={
          isStory
            ? 'image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,image/*,video/*'
            : 'video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp,video/*,image/*'
        }
        onChange={(e) => void handleFileChange(e)}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />

      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[92dvh] flex flex-col rounded-[28px] bg-[#FFFDFD] border-2 border-[#D4AF37]/80 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 px-5 py-4 bg-[#FDF2F4] border-b border-[#EED5DC] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#1B4332] border border-[#D4AF37] text-[#F6DE92] flex items-center justify-center shrink-0">
              {isStory ? <Sparkles className="w-4.5 h-4.5" /> : <Clapperboard className="w-4.5 h-4.5" />}
            </span>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-extrabold text-[#1B4332] leading-tight">
                {isStory ? 'สร้างสตอรี่ของคุณ' : 'สร้างคลิป PopClips'}
              </h3>
              <p className="text-[11.5px] text-[#4C6B5D] truncate">
                {isStory
                  ? 'แชร์รูปภาพ วิดีโอ หรือข้อความสั้น ๆ ให้เพื่อนเห็นได้ 24 ชม.'
                  : 'อัปโหลดวิดีโอสั้นแนวตั้งหรือสร้างคลิปแชร์บนหน้าฟีด PopClips'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างสร้างสื่อ"
            className="w-9 h-9 rounded-full bg-white hover:bg-[#F7E1E6] border border-[#EED5DC] flex items-center justify-center text-[#1B4332] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Story Mode Switcher: Photo/Video vs Text Card */}
          {isStory && (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#FDF2F4] border border-[#EED5DC]">
              <button
                type="button"
                onClick={() => setStoryStyle('media')}
                className={`min-h-[38px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  storyStyle === 'media'
                    ? 'bg-[#1B4332] text-[#F6DE92]'
                    : 'text-[#1B4332] hover:bg-white'
                }`}
              >
                <ImagePlus className="w-4 h-4" />
                <span>สตอรี่รูปภาพ / วิดีโอ</span>
              </button>
              <button
                type="button"
                onClick={() => setStoryStyle('text')}
                className={`min-h-[38px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  storyStyle === 'text'
                    ? 'bg-[#1B4332] text-[#F6DE92]'
                    : 'text-[#1B4332] hover:bg-white'
                }`}
              >
                <Type className="w-4 h-4" />
                <span>สตอรี่ข้อความสีสัน</span>
              </button>
            </div>
          )}

          {/* Live 9:16 Preview Box + Upload Trigger */}
          <div className="flex flex-col sm:flex-row items-center sm:items-stretch gap-4">
            <div className="w-[152px] aspect-[9/16] rounded-2xl overflow-hidden bg-[#123325] border-2 border-[#D4AF37]/65 shadow-md relative shrink-0 flex items-center justify-center">
              {isStory && storyStyle === 'text' ? (
                <div
                  className={`w-full h-full flex items-center justify-center p-3 text-center ${STORY_GRADIENT_CLASSES[gradientId]}`}
                >
                  <p className="text-xs font-extrabold text-white leading-relaxed line-clamp-6">
                    {caption.trim() || 'พิมพ์ข้อความสตอรี่ของคุณที่นี่...'}
                  </p>
                </div>
              ) : uploadedUrl ? (
                uploadedKind === 'video' ? (
                  <video
                    src={uploadedUrl}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-full object-cover block"
                  />
                ) : (
                  <img
                    src={uploadedUrl}
                    alt="ตัวอย่างสื่อที่เลือก"
                    className="w-full h-full object-cover block"
                  />
                )
              ) : !isStory ? (
                <VerticalSceneArtwork sceneId={templateScene} />
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-full flex flex-col items-center justify-center gap-2 p-3 text-center text-[#F6DE92] hover:bg-white/5 cursor-pointer"
                >
                  <Upload className="w-7 h-7" />
                  <span className="text-[11px] font-bold leading-snug">
                    แตะเพื่อเลือกรูปภาพหรือวิดีโอ
                  </span>
                </button>
              )}
            </div>

            {/* Right Controls */}
            <div className="flex-1 w-full space-y-3">
              {(!isStory || storyStyle === 'media') && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isProcessing}
                    className="w-full min-h-[42px] px-4 rounded-xl bg-[#1B4332] hover:bg-[#143426] text-[#F6DE92] border border-[#D4AF37]/70 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isStory ? <ImagePlus className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                    <span>
                      {isProcessing
                        ? 'กำลังเตรียมไฟล์...'
                        : uploadedUrl
                          ? 'เปลี่ยนไฟล์สื่อจากเครื่อง'
                          : isStory
                            ? 'เลือกรูปภาพหรือวิดีโอจากเครื่อง'
                            : 'เลือกวิดีโอสั้นหรือรูปจากเครื่อง'}
                    </span>
                  </button>
                  {uploadedName && (
                    <p className="text-[11px] font-semibold text-[#3C5F50] truncate">
                      ไฟล์ที่เลือก: {uploadedName}
                    </p>
                  )}
                </div>
              )}

              {/* Gradient Selector for Text Story */}
              {isStory && storyStyle === 'text' && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-[#1B4332]">เลือกสีพื้นหลังสตอรี่</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {GRADIENT_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setGradientId(opt.id)}
                        className={`px-2.5 py-2 rounded-xl text-[11px] font-bold text-white border-2 transition-transform cursor-pointer ${
                          STORY_GRADIENT_CLASSES[opt.id]
                        } ${gradientId === opt.id ? 'border-[#D4AF37] scale-[1.02]' : 'border-transparent opacity-80'}`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Clip Title & Template Scene Selector */}
              {!isStory && (
                <>
                  <div className="space-y-1">
                    <label
                      htmlFor="popclip-title-input"
                      className="text-xs font-bold text-[#1B4332]"
                    >
                      หัวข้อคลิป PopClips
                    </label>
                    <input
                      id="popclip-title-input"
                      type="text"
                      value={clipTitle}
                      onChange={(e) => setClipTitle(e.target.value)}
                      placeholder="เช่น พาชมมุมโปรดในคาเฟ่วันนี้..."
                      className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#FDF2F4] border border-[#E6CCD2] text-xs sm:text-sm text-[#1B4332] placeholder:text-[#6B7F75] focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>

                  {!uploadedUrl && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-[#4C6B5D]">
                        หรือเลือกฉากตัวอย่างพร้อมเผยแพร่ทันที:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {CLIP_TEMPLATE_SCENES.map((tpl) => (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => setTemplateScene(tpl.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                              templateScene === tpl.id
                                ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37]'
                                : 'bg-[#FDF2F4] text-[#1B4332] border-[#E6CCD2]'
                            }`}
                          >
                            {tpl.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    <label
                      htmlFor="popclip-audio-input"
                      className="text-xs font-bold text-[#1B4332]"
                    >
                      ชื่อเพลง / เสียงประกอบ
                    </label>
                    <input
                      id="popclip-audio-input"
                      type="text"
                      value={clipAudio}
                      onChange={(e) => setClipAudio(e.target.value)}
                      className="w-full min-h-[38px] px-3.5 rounded-xl bg-[#FDF2F4] border border-[#E6CCD2] text-xs text-[#1B4332] focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </>
              )}

              {/* Caption */}
              <div className="space-y-1">
                <label
                  htmlFor="story-clip-caption-input"
                  className="text-xs font-bold text-[#1B4332]"
                >
                  {isStory ? 'ข้อความประกอบสตอรี่' : 'คำอธิบายและแฮชแท็ก'}
                </label>
                <textarea
                  id="story-clip-caption-input"
                  rows={3}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder={
                    isStory
                      ? 'บอกเล่าโมเมนต์ตอนนี้...'
                      : 'ใส่คำบรรยายคลิปและแฮชแท็ก เช่น #PopClips #PopSocial'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FDF2F4] border border-[#E6CCD2] text-xs sm:text-sm text-[#1B4332] placeholder:text-[#6B7F75] focus:outline-none focus:border-[#D4AF37] resize-none"
                />
              </div>
            </div>
          </div>

          {errorMsg && (
            <p className="px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {errorMsg}
            </p>
          )}
        </div>

        {/* Footer Actions */}
        <div className="shrink-0 px-5 py-3.5 bg-[#FFF7F8] border-t border-[#EED5DC] flex flex-wrap items-center justify-between gap-2">
          {!isStory ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPopStudio();
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#FDF2F4] hover:bg-[#F7E1E6] border border-[#D4AF37]/55 text-xs font-bold text-[#1B4332] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Clapperboard className="w-3.5 h-3.5 text-[#B68E27]" />
              <span>ตัดต่อใน Pop Studio</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 rounded-xl bg-white hover:bg-[#FDF2F4] border border-[#DFC6CC] text-xs sm:text-sm font-bold text-[#1B4332] cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={!canPublish}
              className="min-h-[40px] px-5 rounded-xl bg-[#D4AF37] hover:bg-[#C39B28] text-xs sm:text-sm font-extrabold text-white inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-45"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>{isStory ? 'เผยแพร่สตอรี่' : 'เผยแพร่คลิป PopClips'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
