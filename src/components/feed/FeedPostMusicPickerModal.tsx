import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bookmark,
  Flame,
  Loader2,
  Music,
  Music2,
  Pause,
  Play,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  STORY_MUSIC_CATALOG,
  type StoryMusicTrack,
} from './storiesAndClipsData';
import {
  DEFAULT_AUDIO_MIX,
  normalizeAudioMix,
  searchStoryMusicCatalog,
  storyAudioEngine,
  type AudioMixSettings,
  type GlobalMusicLicenseFilter,
  type MusicCatalogTab,
  type StoryAudioState,
} from '../../utils/storyMusicEngine';
import { AudioMixControlPanel } from './AudioMixControlPanel';
import {
  getCachedYouTubeVideoId,
  resolveTrackYouTubeVideoId,
} from '../../utils/youtubeResolver';

interface FeedPostMusicPickerModalProps {
  selectedTrack?: StoryMusicTrack;
  audioMix?: AudioMixSettings;
  onAudioMixChange?: (next: AudioMixSettings) => void;
  hasVideoTrack?: boolean;
  videoDurationSec?: number;
  onSelectTrack: (track: StoryMusicTrack) => void;
  onRemoveTrack: () => void;
  onClose: () => void;
}

const MUSIC_CATEGORY_TABS: Array<{ id: MusicCatalogTab; label: string }> = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'thai', label: 'เพลงไทย' },
  { id: 'international', label: 'เพลงสากล' },
  { id: 'mood', label: 'อารมณ์/บรรยากาศ' },
  { id: 'royalty-free', label: 'ไม่ติดลิขสิทธิ์' },
];

const QUICK_MUSIC_SEARCH_CHIPS: Array<{
  label: string;
  query: string;
  suggestedTab?: MusicCatalogTab;
}> = [
  { label: 'ป๊อปไทย', query: 'ป๊อปไทย', suggestedTab: 'thai' },
  { label: 'อินดี้ไทย', query: 'อินดี้ไทย', suggestedTab: 'thai' },
  { label: 'ลูกทุ่ง', query: 'ลูกทุ่ง', suggestedTab: 'thai' },
  { label: 'ชิลล์ คาเฟ่', query: 'chill cafe' },
  { label: 'Lo-fi', query: 'lofi' },
  { label: 'อะคูสติก', query: 'acoustic' },
  { label: 'แจ๊ส', query: 'jazz' },
  { label: 'เปียโน', query: 'piano' },
  { label: 'ป๊อปสากล', query: 'pop', suggestedTab: 'international' },
  { label: 'โรแมนติก', query: 'romantic' },
];

export const FeedPostMusicPickerModal: React.FC<FeedPostMusicPickerModalProps> = ({
  selectedTrack,
  audioMix,
  onAudioMixChange,
  hasVideoTrack = false,
  videoDurationSec,
  onSelectTrack,
  onRemoveTrack,
  onClose,
}) => {
  const normalizedMix = normalizeAudioMix(audioMix ?? DEFAULT_AUDIO_MIX);
  const [showMixerDrawer, setShowMixerDrawer] = useState(false);
  const [musicSearch, setMusicSearch] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [musicCategoryTab, setMusicCategoryTab] = useState<MusicCatalogTab>('all');
  const [onlyCopyrightFree, setOnlyCopyrightFree] = useState(false);
  const [musicLicenseFilter, setMusicLicenseFilter] =
    useState<GlobalMusicLicenseFilter>('all');
  const [displayedTracks, setDisplayedTracks] =
    useState<StoryMusicTrack[]>(STORY_MUSIC_CATALOG);
  const [musicSourceNote, setMusicSourceNote] = useState(
    'คลังเพลงไทย • สากล • ไม่ติดลิขสิทธิ์'
  );
  const [globalTotalCount, setGlobalTotalCount] = useState<number>(
    STORY_MUSIC_CATALOG.length
  );
  const [globalMusicLoading, setGlobalMusicLoading] = useState(false);
  const [globalMusicError, setGlobalMusicError] = useState<string | null>(null);
  const [savedTrackIds, setSavedTrackIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('popsocial_saved_music_ids_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  });
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [discoveryQuickTab, setDiscoveryQuickTab] = useState<'for-you' | 'trending'>('for-you');
  const [audioState, setAudioState] = useState<StoryAudioState>(() =>
    storyAudioEngine.getState()
  );

  const toggleSavedTrackId = (trackId: string) => {
    setSavedTrackIds((prev) => {
      const next = prev.includes(trackId)
        ? prev.filter((id) => id !== trackId)
        : [trackId, ...prev];
      try {
        window.localStorage.setItem('popsocial_saved_music_ids_v1', JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const visibleTracks = useMemo(() => {
    const ordered =
      discoveryQuickTab === 'trending' && !debouncedQuery
        ? [...displayedTracks].sort((a, b) => {
            const aScore = (a.region === 'thai' ? 2 : 1) + (a.artworkUrl ? 1 : 0);
            const bScore = (b.region === 'thai' ? 2 : 1) + (b.artworkUrl ? 1 : 0);
            return bScore - aScore || b.title.localeCompare(a.title);
          })
        : displayedTracks;

    if (showSavedOnly) {
      return ordered.filter((t) => savedTrackIds.includes(t.id));
    }
    return ordered;
  }, [displayedTracks, discoveryQuickTab, debouncedQuery, showSavedOnly, savedTrackIds]);

  // Lock background scroll while full-screen picker is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Subscribe to unified audio engine and always clear preview audio when modal unmounts
  useEffect(() => {
    const unsubscribe = storyAudioEngine.subscribe(setAudioState);
    return () => {
      unsubscribe();
      storyAudioEngine.stop();
    };
  }, []);

  // Escape key closes this modal cleanly without leaving preview audio running
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        storyAudioEngine.stop();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  // Debounce search query
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(musicSearch.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [musicSearch]);

  // Live Global + Thai + Non-Copyright CC Music Search
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setGlobalMusicLoading(true);
    setGlobalMusicError(null);

    searchStoryMusicCatalog(
      debouncedQuery,
      musicCategoryTab,
      {
        onlyCopyrightFree,
        licenseFilter: musicLicenseFilter,
      },
      controller.signal
    )
      .then((res) => {
        if (cancelled) return;
        if (res.tracks.length > 0) {
          setDisplayedTracks(res.tracks);
        } else if (!debouncedQuery) {
          setDisplayedTracks(STORY_MUSIC_CATALOG);
        } else {
          setDisplayedTracks([]);
        }
        setGlobalTotalCount(res.totalCount);
        setMusicSourceNote(res.sourceLabel);
      })
      .catch(() => {
        if (cancelled) return;
        setDisplayedTracks(STORY_MUSIC_CATALOG);
        setGlobalTotalCount(STORY_MUSIC_CATALOG.length);
        setMusicSourceNote('คลังเพลงสำรองพร้อมเล่นทันที (CC0 / CC BY)');
        setGlobalMusicError(
          'เชื่อมต่อคลังเพลงออนไลน์ชั่วคราวไม่สำเร็จ กำลังแสดงเพลงแนะนำไม่ติดลิขสิทธิ์ที่พร้อมเล่นทันที'
        );
      })
      .finally(() => {
        if (!cancelled) setGlobalMusicLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [debouncedQuery, musicCategoryTab, onlyCopyrightFree, musicLicenseFilter]);

  const handleCloseClean = () => {
    storyAudioEngine.stop();
    onClose();
  };

  // Bind selected song immediately, stop preview audio, and auto-close back to Create Post
  const handlePickTrack = (track: StoryMusicTrack) => {
    storyAudioEngine.stop();
    const cachedVideoId = getCachedYouTubeVideoId(track);
    const enrichedTrack: StoryMusicTrack = cachedVideoId
      ? {
          ...track,
          youtubeVideoId: cachedVideoId,
          youtubeUrl: `https://www.youtube.com/watch?v=${cachedVideoId}`,
        }
      : track;
    onSelectTrack(enrichedTrack);
    onClose();
  };

  const handleRemoveCurrentTrack = () => {
    storyAudioEngine.stop();
    onRemoveTrack();
    onClose();
  };

  const handleTogglePreview = (track: StoryMusicTrack) => {
    void resolveTrackYouTubeVideoId(track);
    const isTrackPlaying = audioState.trackId === track.id && audioState.isPlaying;
    if (isTrackPlaying) {
      storyAudioEngine.pause();
    } else if (audioState.trackId === track.id && !audioState.isLoading) {
      void storyAudioEngine.resume();
    } else {
      const isSelected = selectedTrack?.id === track.id;
      void storyAudioEngine.playTrack(track, {
        loop: true,
        startMuted: false,
        volume: isSelected
          ? Math.max(0.08, normalizedMix.musicVolumePct / 100)
          : Math.max(0.32, normalizedMix.musicVolumePct / 100),
        startAtSec: isSelected ? normalizedMix.musicStartSec : 0,
      });
    }
  };

  // Sync live music volume while auditioning the selected track inside this modal
  useEffect(() => {
    if (!selectedTrack) return;
    if (audioState.trackId === selectedTrack.id) {
      storyAudioEngine.setVolume(normalizedMix.musicVolumePct / 100);
    }
  }, [selectedTrack, audioState.trackId, normalizedMix.musicVolumePct]);

  const modalContent = (
    <div
      className="fixed inset-0 z-[140] h-[100dvh] w-screen bg-[#0B1E16]/85 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="เลือกเพลงประกอบโพสต์"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleCloseClean();
        }
      }}
    >
      {/* Full-Screen on Mobile / Spacious Clear Modal on Desktop with Strict Non-Overlapping Zones */}
      <div className="w-full h-[100dvh] sm:max-w-3xl sm:h-[92dvh] sm:max-h-[880px] rounded-none sm:rounded-3xl bg-[#FDF2F4] sm:border-2 sm:border-[#D4AF37]/75 shadow-2xl flex flex-col overflow-hidden">
        {/* ZONE 1: Solid Top Title Header (Never overlapped by scrolling list) */}
        <div className="pt-safe px-4 sm:px-6 py-3 bg-gradient-to-r from-[#1B4332] to-[#23533E] text-white flex items-center justify-between gap-3 shrink-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/70 text-[#F6DE92] flex items-center justify-center shrink-0">
              <Music2 className="w-4.5 h-4.5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[15px] sm:text-lg font-extrabold truncate leading-tight">
                เลือกเพลงประกอบโพสต์
              </h3>
              <p className="text-[11px] text-[#E4EFE9]/90 truncate">
                {musicSourceNote}
                {globalTotalCount > 0 && ` • ${globalTotalCount.toLocaleString('th-TH')} เพลง`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {audioState.trackId && (
              <button
                type="button"
                onClick={() => storyAudioEngine.setMuted(!audioState.isMuted)}
                aria-label={audioState.isMuted ? 'เปิดเสียงพรีวิวเพลง' : 'ปิดเสียงพรีวิวเพลง'}
                className="w-9 h-9 rounded-full bg-white/12 hover:bg-white/24 text-[#F6DE92] flex items-center justify-center cursor-pointer"
              >
                {audioState.isMuted ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={handleCloseClean}
              aria-label="ปิดหน้าต่างเลือกเพลง"
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ZONE 2: Dedicated Opaque Search, Category Tabs & Tag Bar (Cleanly Separated Above Track List) */}
        <div className="px-4 sm:px-5 py-3 bg-[#FFFDFD] border-b border-[#EED5DC] shadow-[0_2px_10px_rgba(27,67,50,0.06)] space-y-2.5 shrink-0 z-10">
          {/* Search Input + Saved Bookmark Filter */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#6B8578] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={musicSearch}
                onChange={(e) => setMusicSearch(e.target.value)}
                placeholder="ค้นหาชื่อเพลง หรือศิลปิน (เช่น โบกี้ไลอ้อน, Three Man Down, chill)..."
                className="w-full min-h-[42px] pl-10 pr-9 rounded-full bg-white border border-[#E6CCD2] text-sm text-[#1B4332] placeholder:text-[#7E968B] focus:outline-none focus:border-[#D4AF37]"
              />
              {musicSearch && (
                <button
                  type="button"
                  onClick={() => setMusicSearch('')}
                  aria-label="ล้างคำค้นหาเพลง"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-[#FDF2F4] flex items-center justify-center text-[#6B8578] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowSavedOnly((prev) => !prev)}
              aria-pressed={showSavedOnly}
              aria-label={showSavedOnly ? 'แสดงเพลงทั้งหมด' : 'ดูเพลงที่บันทึกไว้'}
              title={
                showSavedOnly
                  ? 'กำลังดูเพลงที่บันทึกไว้ (แตะเพื่อดูทั้งหมด)'
                  : `เพลงที่บันทึกไว้ (${savedTrackIds.length})`
              }
              className={`relative w-10 h-10 rounded-full border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                showSavedOnly
                  ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37] shadow-xs'
                  : 'bg-white text-[#1B4332] border-[#E6CCD2] hover:bg-[#FFF7F8]'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${showSavedOnly ? 'fill-current' : ''}`} />
              {savedTrackIds.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#D4AF37] text-[#143326] text-[9px] font-extrabold flex items-center justify-center">
                  {savedTrackIds.length}
                </span>
              )}
            </button>
          </div>

          {/* Discovery + Category Tabs + Compact Non-Copyright Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 touch-scroll-x">
            <button
              type="button"
              onClick={() => {
                setDiscoveryQuickTab('for-you');
                setShowSavedOnly(false);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap border inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${
                discoveryQuickTab === 'for-you' && !showSavedOnly
                  ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37] shadow-xs'
                  : 'bg-white text-[#1B4332] border-[#E6CCD2] hover:bg-[#FFF7F8]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>สำหรับคุณ</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDiscoveryQuickTab('trending');
                setShowSavedOnly(false);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap border inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${
                discoveryQuickTab === 'trending' && !showSavedOnly
                  ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37] shadow-xs'
                  : 'bg-white text-[#1B4332] border-[#E6CCD2] hover:bg-[#FFF7F8]'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>มาแรง</span>
            </button>
            <span className="w-px h-4 bg-[#E6CCD2] shrink-0 mx-0.5" aria-hidden="true" />
            <div
              role="tablist"
              aria-label="หมวดหมู่คลังเพลง"
              className="flex items-center gap-1.5 shrink-0"
            >
              {MUSIC_CATEGORY_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={musicCategoryTab === tab.id}
                  onClick={() => {
                    setMusicCategoryTab(tab.id);
                    setShowSavedOnly(false);
                    if (tab.id === 'royalty-free') {
                      setOnlyCopyrightFree(false);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap border cursor-pointer transition-colors shrink-0 ${
                    musicCategoryTab === tab.id
                      ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37] shadow-xs'
                      : 'bg-white text-[#1B4332] border-[#E6CCD2] hover:bg-[#FFF7F8]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {musicCategoryTab !== 'royalty-free' && (
              <button
                type="button"
                role="switch"
                aria-checked={onlyCopyrightFree}
                onClick={() => setOnlyCopyrightFree((prev) => !prev)}
                className={`px-3 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap border inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${
                  onlyCopyrightFree
                    ? 'bg-emerald-700 text-white border-emerald-800'
                    : 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>เฉพาะไม่ติดลิขสิทธิ์</span>
              </button>
            )}
          </div>

          {/* Sub-Filter for Royalty-Free Tab OR Quick Genre Search Chips */}
          {musicCategoryTab === 'royalty-free' ? (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 touch-scroll-x">
              {(
                [
                  { id: 'all', label: 'ทุกสัญญาไม่ติดลิขสิทธิ์ (CC)' },
                  { id: 'cc0', label: 'CC0 สาธารณสมบัติ 100%' },
                  { id: 'cc-by', label: 'CC BY ฟรีสำหรับครีเอเตอร์' },
                ] as const
              ).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setMusicLicenseFilter(sub.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap border cursor-pointer shrink-0 ${
                    musicLicenseFilter === sub.id
                      ? 'bg-emerald-700 text-white border-emerald-800'
                      : 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 touch-scroll-x">
              {QUICK_MUSIC_SEARCH_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => {
                    setMusicSearch(chip.query);
                    if (chip.suggestedTab === 'thai' && musicCategoryTab === 'international') {
                      setMusicCategoryTab('thai');
                    } else if (
                      chip.suggestedTab === 'international' &&
                      musicCategoryTab === 'thai'
                    ) {
                      setMusicCategoryTab('international');
                    }
                  }}
                  className="px-2.5 py-1 rounded-full bg-white hover:bg-[#FFF7F8] border border-[#EED5DC] text-[11px] font-bold text-[#4C6B5D] hover:text-[#1B4332] whitespace-nowrap cursor-pointer shrink-0"
                >
                  #{chip.label}
                </button>
              ))}
            </div>
          )}

          {/* Selected Current Music Strip (Compact, Only When Already Attached) */}
          {selectedTrack && (
            <div className="rounded-xl bg-rose-50/90 border border-rose-200 overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold text-[#1B4332] truncate">
                    เพลงปัจจุบัน: {selectedTrack.title}
                  </p>
                  <p className="text-[10px] text-[#5A7569] truncate">
                    {selectedTrack.artist} • {selectedTrack.durationLabel} • เสียงเพลง{' '}
                    {normalizedMix.musicVolumePct}%
                    {hasVideoTrack && normalizedMix.muteOriginal ? ' • ปิดเสียงคลิปเดิม' : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {onAudioMixChange && (
                    <button
                      type="button"
                      onClick={() => setShowMixerDrawer((prev) => !prev)}
                      className={`px-2.5 py-1 rounded-xl border text-[11px] font-extrabold cursor-pointer transition-colors ${
                        showMixerDrawer
                          ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37]'
                          : 'bg-white hover:bg-[#FFF7F8] text-[#1B4332] border-[#E6CCD2]'
                      }`}
                    >
                      {showMixerDrawer ? 'ซ่อนมิกซ์' : 'ปรับเสียง'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRemoveCurrentTrack}
                    className="px-2.5 py-1 rounded-xl bg-white hover:bg-rose-100 border border-rose-200 text-[11px] font-extrabold text-rose-700 inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>นำออก</span>
                  </button>
                </div>
              </div>

              {showMixerDrawer && onAudioMixChange && (
                <div className="px-2.5 pb-2.5 pt-1 border-t border-rose-200/70 bg-white/85">
                  <AudioMixControlPanel
                    value={normalizedMix}
                    onChange={onAudioMixChange}
                    hasVideoTrack={hasVideoTrack}
                    musicTrack={selectedTrack}
                    videoDurationSec={videoDurationSec}
                    compact
                    onStartOffsetChangeLive={(sec) => {
                      if (audioState.trackId === selectedTrack.id) {
                        storyAudioEngine.setStartAtSec(sec, true);
                      } else {
                        void storyAudioEngine.playTrack(selectedTrack, {
                          loop: true,
                          startMuted: false,
                          volume: Math.max(0.08, normalizedMix.musicVolumePct / 100),
                          startAtSec: sec,
                        });
                      }
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* ZONE 3: Spacious Full-Height Dedicated Scrollable Track List */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#FDF2F4] px-4 sm:px-5 py-3.5 pb-safe space-y-2.5">
          {globalMusicLoading && (
            <div className="py-4 flex items-center justify-center gap-2 text-xs font-bold text-[#1B4332]">
              <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
              <span>กำลังค้นหาเพลงไทยและเพลงสากลทั่วโลก...</span>
            </div>
          )}

          {globalMusicError && (
            <p className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900">
              {globalMusicError}
            </p>
          )}

          {visibleTracks.map((track) => {
            const isCurrent = selectedTrack?.id === track.id;
            const isSaved = savedTrackIds.includes(track.id);
            const isTrackPlaying = audioState.trackId === track.id && audioState.isPlaying;
            const isTrackLoading = audioState.trackId === track.id && audioState.isLoading;
            const isNonCopyright =
              track.isCopyrightFree === true ||
              track.licenseType === 'royalty-free' ||
              track.licenseType === 'creator-free';

            return (
              <div
                key={track.id}
                role="button"
                tabIndex={0}
                onClick={() => handlePickTrack(track)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handlePickTrack(track);
                  }
                }}
                className={`p-3 sm:p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  isCurrent
                    ? 'bg-[#1B4332] text-white border-[#D4AF37] shadow-sm'
                    : 'bg-white text-[#1B4332] border-[#EED5DC] hover:border-[#D4AF37]/80 hover:bg-[#FFFDFD]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleTogglePreview(track);
                    }}
                    aria-label={
                      isTrackPlaying ? `หยุดฟัง ${track.title}` : `ฟังตัวอย่าง ${track.title}`
                    }
                    className={`relative w-12 h-12 rounded-xl overflow-hidden flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 ${
                      isTrackPlaying
                        ? 'ring-2 ring-[#D4AF37] bg-[#D4AF37] text-white'
                        : isCurrent
                          ? 'bg-white/15 text-[#F6DE92] hover:bg-white/25'
                          : 'bg-[#FDF2F4] text-[#1B4332] hover:bg-[#F5E1E6]'
                    }`}
                  >
                    {track.artworkUrl && (
                      <img
                        src={track.artworkUrl}
                        alt=""
                        draggable={false}
                        className="absolute inset-0 w-full h-full object-cover opacity-85"
                      />
                    )}
                    <span
                      className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center ${
                        track.artworkUrl ? 'bg-black/55 text-white' : ''
                      }`}
                    >
                      {isTrackLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isTrackPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      )}
                    </span>
                  </button>

                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-extrabold truncate">{track.title}</p>
                    <p
                      className={`text-[11px] sm:text-xs truncate ${
                        isCurrent ? 'text-[#EFE6CE]' : 'text-[#5A7569]'
                      }`}
                    >
                      {track.artist} • {track.durationLabel}
                      {track.provider ? ` • ${track.provider}` : ''}
                    </p>
                    <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                      {track.region && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-extrabold ${
                            track.region === 'thai'
                              ? isCurrent
                                ? 'bg-rose-400/25 text-rose-100'
                                : 'bg-[#FDF2F4] text-[#9D2B4C] border border-[#F0C9D4]'
                              : isCurrent
                                ? 'bg-white/15 text-white/90'
                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {track.region === 'thai' ? 'เพลงไทย' : 'สากล'}
                        </span>
                      )}

                      {isNonCopyright ? (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-extrabold ${
                            track.licenseType === 'royalty-free'
                              ? isCurrent
                                ? 'bg-emerald-500/25 text-[#D8F3DC]'
                                : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : isCurrent
                                ? 'bg-[#D4AF37]/30 text-[#F6DE92]'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
                          <span>
                            {track.licenseCode || 'CC Verified'} • ไม่ติดลิขสิทธิ์
                          </span>
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-extrabold ${
                            isCurrent
                              ? 'bg-sky-400/25 text-sky-100'
                              : 'bg-sky-50 text-sky-800 border border-sky-200'
                          }`}
                        >
                          <Music className="w-2.5 h-2.5 shrink-0" />
                          <span>ลิขสิทธิ์ค่ายเพลง • พรีวิว 60 วิ</span>
                        </span>
                      )}

                      {isTrackPlaying && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-[#D4AF37]">
                          <Volume2 className="w-3 h-3" />
                          <span>กำลังเล่น</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSavedTrackId(track.id);
                    }}
                    aria-label={isSaved ? `ยกเลิกบันทึกเพลง ${track.title}` : `บันทึกเพลง ${track.title}`}
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                      isSaved
                        ? 'bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]'
                        : isCurrent
                          ? 'bg-white/10 text-white/80 border-white/20 hover:bg-white/20'
                          : 'bg-[#FDF2F4] text-[#5A7569] border-[#EED5DC] hover:text-[#1B4332]'
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePickTrack(track);
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0 cursor-pointer transition-colors ${
                      isCurrent
                        ? 'bg-[#D4AF37] text-white'
                        : 'bg-[#1B4332] hover:bg-[#143527] text-[#F6DE92]'
                    }`}
                  >
                    {isCurrent ? 'ใช้อยู่' : 'เลือกเพลงนี้'}
                  </button>
                </div>
              </div>
            );
          })}

          {!globalMusicLoading && visibleTracks.length === 0 && (
            <p className="py-12 text-center text-xs sm:text-sm font-bold text-[#6B8578]">
              {showSavedOnly
                ? 'ยังไม่มีเพลงที่บันทึกไว้ในหมวดนี้ แตะไอคอนบุ๊กมาร์กข้างเพลงที่ชอบเพื่อเก็บไว้ใช้ซ้ำได้ทันที'
                : 'ไม่พบเพลงที่ตรงกับคำค้นหา ลองสลับแท็บหมวดหมู่หรือแตะแท็กแนวเพลงด้านบน'}
            </p>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
