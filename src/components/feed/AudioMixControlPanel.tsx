import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Clock3,
  Mic,
  MicOff,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Sliders,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  DEFAULT_AUDIO_MIX,
  STANDARD_MUSIC_PREVIEW_DURATION_SEC,
  normalizeAudioMix,
  storyAudioEngine,
  type AudioMixSettings,
  type MusicDurationMode,
  type StoryAudioState,
} from '../../utils/storyMusicEngine';
import {
  formatSecondsMmSs,
  isInternalLibraryMusicTrack,
  parseDurationLabelToSec,
  type StoryMusicTrack,
} from './storiesAndClipsData';

interface AudioMixControlPanelProps {
  value?: Partial<AudioMixSettings>;
  onChange: (next: AudioMixSettings) => void;
  hasVideoTrack: boolean;
  musicTrack?: StoryMusicTrack;
  videoDurationSec?: number;
  compact?: boolean;
  showStartOffset?: boolean;
  onStartOffsetChangeLive?: (sec: number) => void;
}

const MANUAL_DURATION_PRESETS = [15, 30, 45, 60] as const;
const TRIMMER_WAVE_BARS = 32;

const buildWaveformHeights = (seedId: string): number[] => {
  let seed = 2166136261;
  for (let i = 0; i < seedId.length; i += 1) {
    seed ^= seedId.charCodeAt(i);
    seed = Math.imul(seed, 16777619) >>> 0;
  }
  const bars: number[] = [];
  for (let i = 0; i < TRIMMER_WAVE_BARS; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const wave = Math.sin((i / TRIMMER_WAVE_BARS) * Math.PI * 3.2) * 0.25 + 0.5;
    const rand = (seed % 1000) / 1000;
    bars.push(Math.max(24, Math.min(100, Math.round(28 + (wave * 0.55 + rand * 0.45) * 68))));
  }
  return bars;
};

export const AudioMixControlPanel: React.FC<AudioMixControlPanelProps> = ({
  value,
  onChange,
  hasVideoTrack,
  musicTrack,
  videoDurationSec,
  compact = false,
  showStartOffset = true,
  onStartOffsetChangeLive,
}) => {
  const uid = useId();
  const mix = normalizeAudioMix(value);
  const [audioState, setAudioState] = useState<StoryAudioState>(() => storyAudioEngine.getState());
  const [liveAudioDurationSec, setLiveAudioDurationSec] = useState<number>(0);
  const waveTrackRef = useRef<HTMLDivElement | null>(null);
  const isDraggingWaveRef = useRef<boolean>(false);

  useEffect(() => {
    if (!musicTrack) {
      setLiveAudioDurationSec(0);
      return;
    }
    setLiveAudioDurationSec(0);
    return storyAudioEngine.subscribe((st) => {
      setAudioState(st);
      if (st.trackId === musicTrack.id && st.durationSec > 0) {
        setLiveAudioDurationSec(Math.round(st.durationSec));
      }
    });
  }, [musicTrack?.id]);

  const isInternalLibrary = isInternalLibraryMusicTrack(musicTrack);
  const isCommercialPreview = musicTrack?.licenseType === 'commercial-preview';
  const parsedDur = parseDurationLabelToSec(musicTrack?.durationLabel);
  const totalTrackDurationSec = Math.max(
    15,
    liveAudioDurationSec > 0
      ? liveAudioDurationSec
      : musicTrack?.durationSec && musicTrack.durationSec > 0
        ? Math.round(musicTrack.durationSec)
        : parsedDur && parsedDur > 0
          ? parsedDur
          : isCommercialPreview
            ? 30
            : 180
  );

  const safeVideoDurationSec =
    typeof videoDurationSec === 'number' && Number.isFinite(videoDurationSec) && videoDurationSec > 0.5
      ? Math.max(1, Math.floor(videoDurationSec))
      : null;

  // Dynamic Duration Clamp: if a video is shorter than 60s (e.g. 23s or 30s), cap the music
  // ceiling automatically to video.duration so music never exceeds the clip length.
  const maxAllowedWindowSec =
    hasVideoTrack && safeVideoDurationSec !== null
      ? isInternalLibrary
        ? Math.min(STANDARD_MUSIC_PREVIEW_DURATION_SEC, safeVideoDurationSec)
        : safeVideoDurationSec
      : isInternalLibrary
        ? STANDARD_MUSIC_PREVIEW_DURATION_SEC
        : totalTrackDurationSec;
  const minSegmentSec = Math.min(5, Math.max(1, maxAllowedWindowSec));

  // Internal library tracks default to the 60-second standard preview window (1 minute);
  // user-uploaded MP3s default to full length (or auto-video on clips).
  const defaultDurationMode: MusicDurationMode = hasVideoTrack
    ? 'auto-video'
    : isInternalLibrary
      ? 'manual'
      : 'full';
  const effectiveMode: MusicDurationMode = mix.musicDurationMode ?? defaultDurationMode;

  // Auto-clamp any existing manual duration that exceeds the real video duration
  useEffect(() => {
    if (!hasVideoTrack || safeVideoDurationSec === null) return;
    if (
      mix.musicDurationMode === 'manual' &&
      typeof mix.musicClipDurationSec === 'number' &&
      mix.musicClipDurationSec > maxAllowedWindowSec
    ) {
      onChange(
        normalizeAudioMix({
          ...mix,
          musicClipDurationSec: maxAllowedWindowSec,
        })
      );
    }
  }, [hasVideoTrack, safeVideoDurationSec, maxAllowedWindowSec, mix.musicDurationMode, mix.musicClipDurationSec]);

  const requestedWindowSec =
    effectiveMode === 'manual'
      ? Math.max(minSegmentSec, mix.musicClipDurationSec ?? maxAllowedWindowSec)
      : effectiveMode === 'auto-video' && hasVideoTrack && safeVideoDurationSec !== null
        ? maxAllowedWindowSec
        : isInternalLibrary
          ? maxAllowedWindowSec
          : totalTrackDurationSec;

  const cappedWindowSec = Math.min(maxAllowedWindowSec, requestedWindowSec);

  const playableSegmentLenSec = Math.min(totalTrackDurationSec, Math.max(minSegmentSec, cappedWindowSec));
  // Allow sliding the start point up to where a full segment fits (or up to total - minSegmentSec for shorter samples)
  const maxStartSec = Math.max(
    0,
    totalTrackDurationSec > playableSegmentLenSec
      ? totalTrackDurationSec - playableSegmentLenSec
      : Math.max(0, totalTrackDurationSec - minSegmentSec)
  );
  const safeStartSec = Math.min(mix.musicStartSec, maxStartSec);
  const remainingFromStartSec = Math.max(minSegmentSec, totalTrackDurationSec - safeStartSec);
  const maxManualForStartSec = Math.max(
    minSegmentSec,
    Math.min(maxAllowedWindowSec, remainingFromStartSec)
  );
  const manualClipDurationSec = Math.min(
    maxManualForStartSec,
    Math.max(minSegmentSec, mix.musicClipDurationSec ?? maxManualForStartSec)
  );

  const visualSegmentDurationSec =
    effectiveMode === 'manual'
      ? manualClipDurationSec
      : effectiveMode === 'auto-video' && hasVideoTrack && safeVideoDurationSec !== null
        ? Math.min(remainingFromStartSec, maxAllowedWindowSec)
        : Math.min(remainingFromStartSec, maxAllowedWindowSec);

  const segmentEndSec = Math.min(totalTrackDurationSec, safeStartSec + visualSegmentDurationSec);
  const rangeLeftPct = Math.max(0, Math.min(95, (safeStartSec / totalTrackDurationSec) * 100));
  const rangeWidthPct = Math.max(
    6,
    Math.min(100 - rangeLeftPct, (visualSegmentDurationSec / totalTrackDurationSec) * 100)
  );

  const isTrackAuditioning = Boolean(
    musicTrack && audioState.trackId === musicTrack.id && audioState.isPlaying
  );
  const playheadPct =
    musicTrack && audioState.trackId === musicTrack.id && totalTrackDurationSec > 0
      ? Math.max(0, Math.min(100, (audioState.currentTimeSec / totalTrackDurationSec) * 100))
      : rangeLeftPct;

  const waveformBars = useMemo(
    () => buildWaveformHeights(musicTrack?.id || 'default-track'),
    [musicTrack?.id]
  );

  const quickHookAnchors = useMemo(() => {
    if (maxStartSec <= 0) {
      return [{ label: 'ต้นเพลง (0:00)', sec: 0 }];
    }
    const hook1 = Math.min(maxStartSec, Math.max(5, Math.round(totalTrackDurationSec * 0.25)));
    const mid = Math.min(maxStartSec, Math.max(hook1 + 5, Math.round(totalTrackDurationSec * 0.5)));
    const anchors = [{ label: 'ต้นเพลง', sec: 0 }];
    if (hook1 > 0 && hook1 <= maxStartSec) {
      anchors.push({ label: `ท่อนฮุค (${formatSecondsMmSs(hook1)})`, sec: hook1 });
    }
    if (mid > hook1 && mid <= maxStartSec) {
      anchors.push({ label: `กลางเพลง (${formatSecondsMmSs(mid)})`, sec: mid });
    }
    return anchors;
  }, [maxStartSec, totalTrackDurationSec]);

  const updateMix = (patch: Partial<AudioMixSettings>) => {
    const next = normalizeAudioMix({ ...mix, ...patch });
    onChange(next);
    if (musicTrack && storyAudioEngine.getState().trackId === musicTrack.id) {
      const nextMode: MusicDurationMode = next.musicDurationMode ?? defaultDurationMode;
      if (nextMode === 'manual') {
        const req = next.musicClipDurationSec ?? STANDARD_MUSIC_PREVIEW_DURATION_SEC;
        const capped = isInternalLibrary ? Math.min(req, STANDARD_MUSIC_PREVIEW_DURATION_SEC) : req;
        storyAudioEngine.setMaxPlayDurationSec(
          hasVideoTrack && safeVideoDurationSec ? Math.min(capped, safeVideoDurationSec) : capped
        );
      } else if (nextMode === 'auto-video' && hasVideoTrack) {
        const base = isInternalLibrary ? STANDARD_MUSIC_PREVIEW_DURATION_SEC : null;
        storyAudioEngine.setMaxPlayDurationSec(
          safeVideoDurationSec
            ? base
              ? Math.min(base, safeVideoDurationSec)
              : safeVideoDurationSec
            : base
        );
      } else {
        storyAudioEngine.setMaxPlayDurationSec(
          isInternalLibrary ? STANDARD_MUSIC_PREVIEW_DURATION_SEC : null
        );
      }
    }
  };

  const handleSelectStartSec = (nextSec: number) => {
    const clamped = Math.max(0, Math.min(maxStartSec, Math.round(nextSec)));
    updateMix({
      musicStartSec: clamped,
      ...(isInternalLibrary && effectiveMode === 'manual'
        ? {
            musicClipDurationSec: Math.min(
              STANDARD_MUSIC_PREVIEW_DURATION_SEC,
              mix.musicClipDurationSec ?? STANDARD_MUSIC_PREVIEW_DURATION_SEC
            ),
          }
        : {}),
    });
    onStartOffsetChangeLive?.(clamped);
  };

  const handleWaveScrubClientX = (clientX: number) => {
    const el = waveTrackRef.current;
    if (!el || maxStartSec <= 0) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const targetStart = Math.round(ratio * totalTrackDurationSec);
    handleSelectStartSec(targetStart);
  };

  const handleToggleAudition = () => {
    if (!musicTrack) return;
    if (isTrackAuditioning) {
      storyAudioEngine.pause();
      return;
    }
    const targetMaxDur =
      effectiveMode === 'manual'
        ? manualClipDurationSec
        : hasVideoTrack && safeVideoDurationSec !== null
          ? maxAllowedWindowSec
          : isInternalLibrary
            ? STANDARD_MUSIC_PREVIEW_DURATION_SEC
            : null;
    void storyAudioEngine.playTrack(musicTrack, {
      loop: true,
      startMuted: false,
      volume: Math.max(0.08, mix.musicVolumePct / 100),
      startAtSec: safeStartSec,
      maxPlayDurationSec: targetMaxDur,
    });
  };

  const handleResetDefaults = () => {
    const resetMix: AudioMixSettings = {
      ...DEFAULT_AUDIO_MIX,
      musicDurationMode: defaultDurationMode,
      musicClipDurationSec:
        defaultDurationMode === 'manual' ? STANDARD_MUSIC_PREVIEW_DURATION_SEC : undefined,
    };
    onChange(resetMix);
    storyAudioEngine.setMaxPlayDurationSec(
      hasVideoTrack
        ? safeVideoDurationSec
          ? isInternalLibrary
            ? Math.min(STANDARD_MUSIC_PREVIEW_DURATION_SEC, safeVideoDurationSec)
            : safeVideoDurationSec
          : isInternalLibrary
            ? STANDARD_MUSIC_PREVIEW_DURATION_SEC
            : null
        : isInternalLibrary
          ? STANDARD_MUSIC_PREVIEW_DURATION_SEC
          : null
    );
    onStartOffsetChangeLive?.(0);
  };

  const isOriginalMuted = mix.muteOriginal || mix.originalVolumePct <= 0;

  return (
    <div
      className={`rounded-2xl border border-[#E7CFD6] bg-[#FFFDFD] ${
        compact ? 'p-3 space-y-2.5' : 'p-3.5 sm:p-4 space-y-3'
      }`}
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sliders className="w-3.5 h-3.5 text-[#1B4332] shrink-0" />
          <span className="text-xs font-extrabold text-[#1B4332] truncate">
            {hasVideoTrack && safeVideoDurationSec !== null && safeVideoDurationSec < STANDARD_MUSIC_PREVIEW_DURATION_SEC
              ? `ควบคุมเสียงและเลือกท่อนเพลง (สูงสุด ${maxAllowedWindowSec} วิ ตามคลิป)`
              : 'ควบคุมระดับเสียงและเลือกท่อนเพลง 60 วิ'}
          </span>
        </div>

        <button
          type="button"
          onClick={handleResetDefaults}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FDF2F4] hover:bg-[#F5E0E6] border border-[#E7CFD6] text-[10.5px] font-bold text-[#1B4332] cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3 h-3" />
          <span>รีเซ็ตเสียง</span>
        </button>
      </div>

      {/* Explicit Mute Original Toggle (for Video Clips) */}
      {hasVideoTrack && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FDF2F4]/85 border border-[#ECD6DC]">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold text-[#1B4332] inline-flex items-center gap-1.5">
              {isOriginalMuted ? (
                <MicOff className="w-3.5 h-3.5 text-rose-700 shrink-0" />
              ) : (
                <Mic className="w-3.5 h-3.5 text-[#1B4332] shrink-0" />
              )}
              <span>ปิดเสียงต้นฉบับ (Mute Original)</span>
            </p>
            <p className="text-[10px] text-[#567064] leading-snug mt-0.5">
              {isOriginalMuted
                ? musicTrack
                  ? 'ปิดเสียงคลิปเดิมแล้ว — เปิดเล่นเฉพาะเสียงเพลงที่เลือก'
                  : 'ปิดเสียงต้นฉบับของคลิปวิดีโอไว้ชั่วคราว'
                : musicTrack
                  ? 'เปิดเสียงต้นฉบับอยู่ — ปรับความดังเสียงคลิปและเสียงเพลงแยกกันได้อิสระ'
                  : 'เปิดเล่นเสียงต้นฉบับตามปกติ (หากไม่เลือกเพลงจะใช้เสียงคลิปเดิม)'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isOriginalMuted}
            onClick={() => {
              if (isOriginalMuted) {
                updateMix({
                  muteOriginal: false,
                  originalVolumePct: mix.originalVolumePct > 0 ? mix.originalVolumePct : 100,
                });
              } else {
                updateMix({ muteOriginal: true });
              }
            }}
            className={`px-3 py-1 rounded-full text-[11px] font-extrabold border cursor-pointer transition-colors shrink-0 ${
              isOriginalMuted
                ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37]'
                : 'bg-white text-[#1B4332] border-[#E6CCD2] hover:bg-[#FFF7F8]'
            }`}
          >
            {isOriginalMuted ? 'ปิดเสียงอยู่' : 'เปิดเสียง'}
          </button>
        </div>
      )}

      {/* Track 1: Original Video / Voice Volume (0-100%, manual user control) */}
      {hasVideoTrack && (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <label
              htmlFor={`${uid}-original-vol`}
              className="inline-flex items-center gap-1.5 font-bold text-[#1B4332]"
            >
              {isOriginalMuted ? (
                <MicOff className="w-3.5 h-3.5 text-rose-700 shrink-0" />
              ) : (
                <Mic className="w-3.5 h-3.5 text-[#1B4332] shrink-0" />
              )}
              <span>ระดับเสียงต้นฉบับ / เสียงคลิป</span>
            </label>
            <span
              className={`px-2 py-0.5 rounded-full font-extrabold tabular-nums ${
                isOriginalMuted
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : 'bg-[#1B4332]/10 text-[#1B4332]'
              }`}
            >
              {isOriginalMuted ? 'ปิดเสียง (0%)' : `${mix.originalVolumePct}%`}
            </span>
          </div>
          <input
            id={`${uid}-original-vol`}
            type="range"
            min={0}
            max={100}
            step={1}
            value={isOriginalMuted ? 0 : mix.originalVolumePct}
            onChange={(e) => {
              const nextVal = Number(e.target.value);
              updateMix({
                originalVolumePct: nextVal,
                muteOriginal: nextVal === 0,
              });
            }}
            aria-label="ระดับเสียงต้นฉบับหรือเสียงพูดในคลิป"
            className="w-full accent-[#1B4332] cursor-pointer"
          />
        </div>
      )}

      {/* Track 2: Selected Music Volume (0-100%, manual user control) */}
      {musicTrack && (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <label
              htmlFor={`${uid}-music-vol`}
              className="inline-flex items-center gap-1.5 font-bold text-[#1B4332]"
            >
              <Music2 className="w-3.5 h-3.5 text-[#C49B33] shrink-0" />
              <span>ระดับเสียงเพลงที่เลือก</span>
            </label>
            <span className="px-2 py-0.5 rounded-full bg-[#FDF2F4] border border-[#E7CFD6] text-[#1B4332] font-extrabold tabular-nums">
              {mix.musicVolumePct}%
            </span>
          </div>
          <input
            id={`${uid}-music-vol`}
            type="range"
            min={0}
            max={100}
            step={1}
            value={mix.musicVolumePct}
            onChange={(e) => updateMix({ musicVolumePct: Number(e.target.value) })}
            aria-label="ระดับเสียงเพลงที่เลือก"
            className="w-full accent-[#D4AF37] cursor-pointer"
          />
        </div>
      )}

      {/* 60-Second Hook & Segment Trimmer (Audio Trimmer / Segment Selector) */}
      {showStartOffset && musicTrack && (
        <div className="space-y-2.5 pt-2 border-t border-[#F3E1E6]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#1B4332]">
              <Scissors className="w-3.5 h-3.5 text-[#C49B33] shrink-0" />
              <span>
                {hasVideoTrack && safeVideoDurationSec !== null && safeVideoDurationSec < STANDARD_MUSIC_PREVIEW_DURATION_SEC
                  ? `เลือกท่อนฮุค / ช่วงเวลาเพลง (สูงสุด ${maxAllowedWindowSec} วิ)`
                  : 'เลือกท่อนฮุค / ช่วงเวลาเพลง (มาตรฐาน 60 วิ)'}
              </span>
            </span>

            <button
              type="button"
              onClick={handleToggleAudition}
              aria-label={isTrackAuditioning ? 'หยุดทดลองฟังท่อนเพลง' : 'ทดลองฟังท่อนที่เลือก'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1B4332] hover:bg-[#143326] text-[#F8E7B5] border border-[#D4AF37]/70 text-[10.5px] font-extrabold cursor-pointer transition-colors shrink-0"
            >
              {isTrackAuditioning ? (
                <>
                  <Pause className="w-3 h-3 fill-current" />
                  <span>หยุดฟัง</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 fill-current" />
                  <span>ฟังท่อนนี้</span>
                </>
              )}
            </button>
          </div>

          {/* Mode Selector Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {hasVideoTrack && (
              <button
                type="button"
                onClick={() => updateMix({ musicDurationMode: 'auto-video' })}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold border cursor-pointer transition-colors ${
                  effectiveMode === 'auto-video'
                    ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37]'
                    : 'bg-white text-[#1B4332] border-[#E6CCD2] hover:bg-[#FDF2F4]'
                }`}
              >
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>
                  {safeVideoDurationSec !== null
                    ? `พอดีคลิป (${formatSecondsMmSs(maxAllowedWindowSec)})`
                    : 'พอดีคลิป (สูงสุด 60 วิ)'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                updateMix({
                  musicDurationMode: 'manual',
                  musicClipDurationSec: maxManualForStartSec,
                })
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold border cursor-pointer transition-colors ${
                effectiveMode === 'manual'
                  ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37]'
                  : 'bg-white text-[#1B4332] border-[#E6CCD2] hover:bg-[#FDF2F4]'
              }`}
            >
              <Clock3 className="w-3 h-3 shrink-0" />
              <span>
                {hasVideoTrack && safeVideoDurationSec !== null && safeVideoDurationSec < STANDARD_MUSIC_PREVIEW_DURATION_SEC
                  ? `กำหนดท่อนเอง (สูงสุด ${maxAllowedWindowSec} วิ)`
                  : 'เลือกท่อน 60 วิ'}
              </span>
            </button>

            {!isInternalLibrary && (
              <button
                type="button"
                onClick={() =>
                  updateMix({
                    musicDurationMode: 'full',
                    musicClipDurationSec: undefined,
                  })
                }
                className={`px-2.5 py-1 rounded-full text-[10.5px] font-extrabold border cursor-pointer transition-colors ${
                  effectiveMode === 'full'
                    ? 'bg-[#1B4332] text-[#F6DE92] border-[#D4AF37]'
                    : 'bg-white text-[#1B4332] border-[#E6CCD2] hover:bg-[#FDF2F4]'
                }`}
              >
                MP3 เต็มเพลง
              </button>
            )}
          </div>

          {/* Interactive Waveform + Draggable 60s Hook Window */}
          <div className="space-y-2 rounded-xl bg-[#FDF7F8] border border-[#EFE0E5] px-2.5 py-2.5">
            <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold text-[#4C6B5D] tabular-nums">
              <span>เริ่ม {formatSecondsMmSs(safeStartSec)}</span>
              <span className="text-[#1B4332] font-extrabold">
                ช่วงที่เลือก {formatSecondsMmSs(safeStartSec)} – {formatSecondsMmSs(segmentEndSec)} (
                {Math.round(visualSegmentDurationSec)} วิ)
              </span>
              <span>ยาว {formatSecondsMmSs(totalTrackDurationSec)}</span>
            </div>

            {/* Draggable Visual Waveform Segment Window */}
            <div
              ref={waveTrackRef}
              role="slider"
              tabIndex={0}
              aria-label="ลากบนแถบคลื่นเสียงเพื่อเลือกท่อนฮุค 60 วินาที"
              aria-valuemin={0}
              aria-valuemax={maxStartSec}
              aria-valuenow={safeStartSec}
              onPointerDown={(e) => {
                e.stopPropagation();
                isDraggingWaveRef.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                handleWaveScrubClientX(e.clientX);
              }}
              onPointerMove={(e) => {
                if (!isDraggingWaveRef.current) return;
                e.stopPropagation();
                handleWaveScrubClientX(e.clientX);
              }}
              onPointerUp={(e) => {
                isDraggingWaveRef.current = false;
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              }}
              onPointerCancel={() => {
                isDraggingWaveRef.current = false;
              }}
              className="relative h-10 flex items-center gap-[2px] px-1.5 rounded-xl bg-[#F5E6EA] border border-[#E5CCD3] cursor-ew-resize select-none touch-none overflow-hidden"
            >
              {/* Highlighted 60-Second Window Frame */}
              <div
                style={{ left: `${rangeLeftPct}%`, width: `${rangeWidthPct}%` }}
                className="pointer-events-none absolute inset-y-0 bg-[#D4AF37]/25 border-x-2 border-[#1B4332] transition-[left,width] duration-75"
              />

              {waveformBars.map((heightPct, idx) => {
                const barPct = ((idx + 0.5) / TRIMMER_WAVE_BARS) * 100;
                const isInside = barPct >= rangeLeftPct && barPct <= rangeLeftPct + rangeWidthPct;
                return (
                  <span
                    key={idx}
                    style={{ height: `${heightPct}%` }}
                    className={`relative z-10 flex-1 rounded-full transition-colors ${
                      isInside ? 'bg-[#1B4332]' : 'bg-[#1B4332]/25'
                    }`}
                  />
                );
              })}

              {/* Playhead indicator */}
              {isTrackAuditioning && (
                <span
                  style={{ left: `${playheadPct}%` }}
                  className="pointer-events-none absolute top-0.5 bottom-0.5 w-0.5 rounded-full bg-[#B5891E] z-20"
                />
              )}
            </div>

            {/* Quick Hook Jump Shortcuts */}
            {quickHookAnchors.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {quickHookAnchors.map((anchor) => {
                  const isActiveAnchor = Math.abs(safeStartSec - anchor.sec) <= 2;
                  return (
                    <button
                      key={anchor.label}
                      type="button"
                      onClick={() => handleSelectStartSec(anchor.sec)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border cursor-pointer transition-colors ${
                        isActiveAnchor
                          ? 'bg-[#D4AF37] text-[#143326] border-[#C49B33]'
                          : 'bg-white text-[#1B4332] border-[#E6CCD2] hover:bg-[#FDF2F4]'
                      }`}
                    >
                      {anchor.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Precision Start-Point Slider */}
            <div className="space-y-1 pt-0.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <label
                  htmlFor={`${uid}-music-start`}
                  className="inline-flex items-center gap-1.5 font-bold text-[#1B4332]"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#1B4332] shrink-0" />
                  <span>เลื่อนจุดเริ่มท่อนเพลง (ลากเลือกท่อนฮุค)</span>
                </label>
                <span className="px-2 py-0.5 rounded-full bg-white border border-[#E7CFD6] text-[#1B4332] font-extrabold tabular-nums">
                  {formatSecondsMmSs(safeStartSec)}
                </span>
              </div>
              <input
                id={`${uid}-music-start`}
                type="range"
                min={0}
                max={Math.max(1, maxStartSec)}
                step={1}
                disabled={maxStartSec <= 0}
                value={safeStartSec}
                onChange={(e) => handleSelectStartSec(Number(e.target.value))}
                aria-label="เลื่อนเลือกจุดเริ่มต้นของท่อนเพลง"
                className="w-full accent-[#1B4332] cursor-pointer disabled:opacity-50"
              />
            </div>

            {/* Duration Presets (dynamically clamped to video.duration when video < 60s) */}
            {effectiveMode === 'manual' && (
              <div className="space-y-1.5 pt-1.5 border-t border-[#F0DFE5]">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <label
                    htmlFor={`${uid}-music-duration`}
                    className="font-bold text-[#1B4332]"
                  >
                    {hasVideoTrack && safeVideoDurationSec !== null
                      ? `ความยาวเสียงเพลง (สูงสุด ${maxAllowedWindowSec} วิ ตามคลิป)`
                      : 'ความยาวพรีวิวบนโพสต์'}
                  </label>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-[#E7CFD6] text-[#1B4332] font-extrabold tabular-nums">
                    {manualClipDurationSec} วินาที
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(() => {
                    const dynamicPresets: number[] = MANUAL_DURATION_PRESETS.filter(
                      (p) => p <= maxManualForStartSec
                    );
                    if (
                      hasVideoTrack &&
                      safeVideoDurationSec !== null &&
                      !dynamicPresets.includes(maxManualForStartSec)
                    ) {
                      dynamicPresets.push(maxManualForStartSec);
                    }
                    const finalPresets =
                      dynamicPresets.length > 0 ? dynamicPresets : [maxManualForStartSec];
                    return finalPresets.map((presetSec) => {
                      const isVideoCapPreset =
                        hasVideoTrack &&
                        safeVideoDurationSec !== null &&
                        presetSec === maxManualForStartSec &&
                        presetSec < STANDARD_MUSIC_PREVIEW_DURATION_SEC;
                      const isActivePreset = Math.abs(manualClipDurationSec - presetSec) <= 1;
                      return (
                        <button
                          key={presetSec}
                          type="button"
                          onClick={() =>
                            updateMix({
                              musicDurationMode: 'manual',
                              musicClipDurationSec: presetSec,
                            })
                          }
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border cursor-pointer transition-colors ${
                            isActivePreset
                              ? 'bg-[#D4AF37] text-[#143326] border-[#C49B33]'
                              : 'bg-white text-[#1B4332] border-[#E6CCD2] hover:bg-[#FDF2F4]'
                          }`}
                        >
                          {isVideoCapPreset
                            ? `เต็มคลิป (${presetSec} วิ)`
                            : presetSec === STANDARD_MUSIC_PREVIEW_DURATION_SEC
                              ? '60 วิ (มาตรฐาน)'
                              : `${presetSec} วิ`}
                        </button>
                      );
                    });
                  })()}
                </div>

                <input
                  id={`${uid}-music-duration`}
                  type="range"
                  min={minSegmentSec}
                  max={maxManualForStartSec}
                  step={1}
                  value={manualClipDurationSec}
                  onChange={(e) =>
                    updateMix({
                      musicDurationMode: 'manual',
                      musicClipDurationSec: Math.min(maxManualForStartSec, Number(e.target.value)),
                    })
                  }
                  aria-label="เลือกความยาวช่วงเพลงที่ต้องการฟัง"
                  className="w-full accent-[#D4AF37] cursor-pointer"
                />
              </div>
            )}

            {/* Honest technical note for 30s iTunes preview streams */}
            {isCommercialPreview && totalTrackDurationSec <= 32 && (
              <p className="text-[10px] text-[#5C766A] leading-snug">
                หมายเหตุ: ไฟล์ตัวอย่างจากแคตตาล็อก iTunes มีความยาวต้นฉบับ 30 วิ ระบบจะวนเล่นต่อเนื่องให้ครบช่วงพรีวิว 60 วิบนโพสต์ และสามารถกด “ฟังเพลง” เพื่อฟังเต็มเพลงในกล่อง YouTube ได้ทันที
              </p>
            )}

            {hasVideoTrack && (
              <p className="text-[10px] text-[#5C766A] leading-snug">
                {effectiveMode === 'auto-video'
                  ? 'โหมดพอดีคลิป: ระบบซิงค์ความยาวเพลงให้พอดีกับคลิปวิดีโอ (สูงสุด 60 วิ) และหยุดพร้อมคลิปทันทีเมื่อจบ'
                  : 'หมายเหตุ: สำหรับคลิปวิดีโอ เสียงเพลงจะหยุด/วนซิงค์ตามความยาวคลิปเสมอเพื่อไม่ให้เพลงค้างหลังจบคลิป'}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
