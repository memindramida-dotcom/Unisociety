import React, { useMemo, useRef, useState } from 'react';
import {
  Loader2,
  Music2,
  Pause,
  Play,
  Scissors,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  formatSecondsMmSs,
  type StoryMusicTrack,
} from './storiesAndClipsData';
import {
  STANDARD_MUSIC_PREVIEW_DURATION_SEC,
  normalizeAudioMix,
  parseDurationLabelSec,
  resolveEffectiveMusicDurationSec,
  storyAudioEngine,
  type AudioMixSettings,
  type StoryAudioState,
} from '../../utils/storyMusicEngine';

interface TranslucentMusicSegmentOverlayProps {
  musicTrack: StoryMusicTrack;
  audioMix: AudioMixSettings;
  audioState: StoryAudioState;
  hasVideoTrack?: boolean;
  videoDurationSec?: number;
  onAudioMixChange: (next: AudioMixSettings) => void;
  onOpenMusicPicker: () => void;
  onUploadMp3Click?: () => void;
  isUploadingMp3?: boolean;
  onRemoveMusic?: () => void;
  compact?: boolean;
}

const WAVEFORM_BAR_COUNT = 34;

/**
 * Generates deterministic organic waveform bar heights seeded from the track ID
 * so every song displays a crisp visual rhythm timeline without flickering.
 */
const buildTrackWaveformHeights = (trackId: string): number[] => {
  let seed = 2166136261;
  for (let i = 0; i < trackId.length; i += 1) {
    seed ^= trackId.charCodeAt(i);
    seed = Math.imul(seed, 16777619) >>> 0;
  }
  const bars: number[] = [];
  for (let i = 0; i < WAVEFORM_BAR_COUNT; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const wave = Math.sin((i / WAVEFORM_BAR_COUNT) * Math.PI * 3.5) * 0.25 + 0.5;
    const rand = (seed % 1000) / 1000;
    const pct = Math.round(28 + (wave * 0.55 + rand * 0.45) * 70);
    bars.push(Math.max(24, Math.min(100, pct)));
  }
  return bars;
};

/**
 * Facebook-style translucent glassmorphism floating music overlay with real-time
 * interactive waveform scrubbing and draggable Start / End segment selection.
 * Keeps the underlying photo/video clearly visible at all times.
 */
export const TranslucentMusicSegmentOverlay: React.FC<TranslucentMusicSegmentOverlayProps> = ({
  musicTrack,
  audioMix,
  audioState,
  hasVideoTrack = false,
  videoDurationSec,
  onAudioMixChange,
  onOpenMusicPicker,
  onUploadMp3Click,
  isUploadingMp3 = false,
  onRemoveMusic,
  compact = false,
}) => {
  const [segmentEditorOpen, setSegmentEditorOpen] = useState(false);
  const waveformTrackRef = useRef<HTMLDivElement | null>(null);
  const draggingWaveRef = useRef(false);

  const normalizedMix = normalizeAudioMix(audioMix);
  const isActiveTrack = audioState.trackId === musicTrack.id;
  const isPlaying = isActiveTrack && audioState.isPlaying;
  const isLoading = isActiveTrack && audioState.isLoading;

  const totalDurationSec = useMemo(() => {
    if (isActiveTrack && audioState.durationSec > 1) {
      return Math.max(5, Math.round(audioState.durationSec));
    }
    return Math.max(
      10,
      musicTrack.durationSec ??
        parseDurationLabelSec(musicTrack.durationLabel) ??
        STANDARD_MUSIC_PREVIEW_DURATION_SEC
    );
  }, [isActiveTrack, audioState.durationSec, musicTrack.durationSec, musicTrack.durationLabel]);

  const safeVideoDurationSec =
    typeof videoDurationSec === 'number' && Number.isFinite(videoDurationSec) && videoDurationSec > 0.5
      ? Math.max(1, Math.floor(videoDurationSec))
      : null;
  const maxWindowDurationSec =
    hasVideoTrack && safeVideoDurationSec !== null
      ? musicTrack.isUserUploaded
        ? safeVideoDurationSec
        : Math.min(STANDARD_MUSIC_PREVIEW_DURATION_SEC, safeVideoDurationSec)
      : musicTrack.isUserUploaded
        ? totalDurationSec
        : Math.min(STANDARD_MUSIC_PREVIEW_DURATION_SEC, totalDurationSec);
  const minWindowSec = Math.min(5, Math.max(1, maxWindowDurationSec));

  const effectiveMode =
    normalizedMix.musicDurationMode ??
    (hasVideoTrack ? 'auto-video' : musicTrack.isUserUploaded ? 'full' : 'manual');
  const startSec = Math.max(
    0,
    Math.min(Math.max(0, totalDurationSec - minWindowSec), normalizedMix.musicStartSec)
  );
  const maxEndForStartSec = Math.min(totalDurationSec, startSec + maxWindowDurationSec);
  const manualClipLen =
    effectiveMode === 'manual' && normalizedMix.musicClipDurationSec
      ? Math.min(maxWindowDurationSec, normalizedMix.musicClipDurationSec)
      : hasVideoTrack && safeVideoDurationSec !== null
        ? maxWindowDurationSec
        : null;
  const endSec = manualClipLen
    ? Math.min(maxEndForStartSec, startSec + manualClipLen)
    : maxEndForStartSec;

  const currentSec = isActiveTrack
    ? Math.max(0, Math.min(totalDurationSec, audioState.currentTimeSec))
    : startSec;

  const waveformBars = useMemo(() => buildTrackWaveformHeights(musicTrack.id), [musicTrack.id]);

  const startPct = (startSec / totalDurationSec) * 100;
  const endPct = (endSec / totalDurationSec) * 100;
  const playheadPct = (currentSec / totalDurationSec) * 100;

  const ensureTrackPlayingAt = (targetStartSec: number, nextMix: AudioMixSettings) => {
    const maxPlayDurationSec = resolveEffectiveMusicDurationSec(nextMix, {
      hasVideo: hasVideoTrack,
      videoDurationSec: safeVideoDurationSec,
      isUserUploaded: Boolean(musicTrack.isUserUploaded),
    });
    if (isActiveTrack) {
      storyAudioEngine.setMaxPlayDurationSec(maxPlayDurationSec);
      storyAudioEngine.setStartAtSec(targetStartSec, true);
      if (!audioState.isPlaying && !audioState.isLoading) {
        void storyAudioEngine.resume();
      }
    } else {
      void storyAudioEngine.playTrack(musicTrack, {
        loop: true,
        startMuted: audioState.isMuted,
        volume: Math.max(0.1, nextMix.musicVolumePct / 100),
        startAtSec: targetStartSec,
        maxPlayDurationSec,
      });
    }
  };

  const handleTogglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isPlaying) {
      storyAudioEngine.pause();
      return;
    }
    if (isActiveTrack && !isLoading) {
      storyAudioEngine.setVolume(normalizedMix.musicVolumePct / 100);
      void storyAudioEngine.resume();
      return;
    }
    const maxPlayDurationSec = resolveEffectiveMusicDurationSec(normalizedMix, {
      hasVideo: hasVideoTrack,
      videoDurationSec: safeVideoDurationSec,
      isUserUploaded: Boolean(musicTrack.isUserUploaded),
    });
    void storyAudioEngine.playTrack(musicTrack, {
      loop: true,
      startMuted: false,
      volume: Math.max(0.1, normalizedMix.musicVolumePct / 100),
      startAtSec: startSec,
      maxPlayDurationSec,
    });
  };

  const seekFromClientX = (clientX: number) => {
    const el = waveformTrackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const targetSec = Math.round(ratio * totalDurationSec);

    if (isActiveTrack) {
      storyAudioEngine.seekToSec(targetSec);
      // If user drags outside current start, keep start aligned smoothly when in segment mode
      if (segmentEditorOpen) {
        const clampedStart = Math.max(0, Math.min(Math.max(0, totalDurationSec - 5), targetSec));
        const nextMix: AudioMixSettings = {
          ...normalizedMix,
          musicStartSec: clampedStart,
        };
        onAudioMixChange(nextMix);
        storyAudioEngine.setStartAtSec(clampedStart, false);
      }
    } else {
      const clampedStart = Math.max(0, Math.min(Math.max(0, totalDurationSec - 5), targetSec));
      const nextMix: AudioMixSettings = { ...normalizedMix, musicStartSec: clampedStart };
      onAudioMixChange(nextMix);
      ensureTrackPlayingAt(clampedStart, nextMix);
    }
  };

  const handleStartSecChange = (nextStart: number) => {
    const safeStart = Math.max(0, Math.min(Math.max(0, totalDurationSec - 5), Math.round(nextStart)));
    let nextClipDur = normalizedMix.musicClipDurationSec;
    if (effectiveMode === 'manual') {
      const remaining = Math.max(5, totalDurationSec - safeStart);
      nextClipDur = Math.max(5, Math.min(remaining, nextClipDur ?? remaining));
    }
    const nextMix: AudioMixSettings = {
      ...normalizedMix,
      musicStartSec: safeStart,
      ...(effectiveMode === 'manual' ? { musicClipDurationSec: nextClipDur } : {}),
    };
    onAudioMixChange(nextMix);
    ensureTrackPlayingAt(safeStart, nextMix);
  };

  const handleEndSecChange = (nextEnd: number) => {
    const minEnd = Math.min(maxEndForStartSec, startSec + minWindowSec);
    const safeEnd = Math.max(minEnd, Math.min(maxEndForStartSec, Math.round(nextEnd)));
    const clipLen = Math.max(minWindowSec, Math.min(maxWindowDurationSec, safeEnd - startSec));
    const isFullToEnd = !hasVideoTrack && safeEnd >= totalDurationSec && startSec === 0 && Boolean(musicTrack.isUserUploaded);
    const nextMix: AudioMixSettings = isFullToEnd
      ? {
          ...normalizedMix,
          musicDurationMode: 'full',
          musicClipDurationSec: undefined,
        }
      : {
          ...normalizedMix,
          musicDurationMode: 'manual',
          musicClipDurationSec: clipLen,
        };
    onAudioMixChange(nextMix);
    const maxDur = resolveEffectiveMusicDurationSec(nextMix, {
      hasVideo: hasVideoTrack,
      videoDurationSec: safeVideoDurationSec,
      isUserUploaded: Boolean(musicTrack.isUserUploaded),
    });
    if (isActiveTrack) {
      storyAudioEngine.setMaxPlayDurationSec(maxDur);
    }
  };

  const applySegmentPreset = (preset: 'full' | number) => {
    if (preset === 'full') {
      const nextMix: AudioMixSettings = hasVideoTrack
        ? {
            ...normalizedMix,
            musicDurationMode: 'auto-video',
            musicClipDurationSec: undefined,
          }
        : {
            ...normalizedMix,
            musicDurationMode: 'full',
            musicClipDurationSec: undefined,
          };
      onAudioMixChange(nextMix);
      ensureTrackPlayingAt(startSec, nextMix);
      return;
    }
    const boundedDur = Math.min(
      preset,
      maxWindowDurationSec,
      Math.max(minWindowSec, totalDurationSec - startSec)
    );
    const nextMix: AudioMixSettings = {
      ...normalizedMix,
      musicDurationMode: 'manual',
      musicClipDurationSec: boundedDur,
    };
    onAudioMixChange(nextMix);
    ensureTrackPlayingAt(startSec, nextMix);
  };

  const segmentLabel =
    effectiveMode === 'manual' && manualClipLen
      ? `${formatSecondsMmSs(startSec)} – ${formatSecondsMmSs(endSec)}`
      : startSec > 0
        ? `เริ่ม ${formatSecondsMmSs(startSec)} – จบ`
        : musicTrack.isUserUploaded
          ? `MP3 เต็มเพลง (${formatSecondsMmSs(totalDurationSec)})`
          : `เต็มเพลง (${formatSecondsMmSs(totalDurationSec)})`;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className={`pointer-events-auto w-full rounded-2xl bg-black/26 backdrop-blur-md border border-white/25 text-white shadow-lg transition-all ${
        compact ? 'px-2.5 py-2 space-y-1.5' : 'px-3 py-2.5 space-y-2'
      }`}
    >
      {/* Top Row: Play/Artwork + Song Title/Segment + Action Controls */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={isPlaying ? 'หยุดเพลงชั่วคราว' : 'เล่นเพลงประกอบ'}
            className="relative w-8 h-8 rounded-full overflow-hidden bg-[#D4AF37]/90 text-[#143326] flex items-center justify-center shrink-0 cursor-pointer shadow-xs"
          >
            {musicTrack.artworkUrl ? (
              <>
                <img
                  src={musicTrack.artworkUrl}
                  alt={musicTrack.title}
                  className="w-full h-full object-cover opacity-85"
                />
                <span className="absolute inset-0 bg-black/32 flex items-center justify-center text-[#F8E7B5]">
                  {isLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  )}
                </span>
              </>
            ) : isLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenMusicPicker();
            }}
            className="min-w-0 text-left cursor-pointer"
            title="แตะเพื่อเปลี่ยนเพลง"
          >
            <div className="flex items-center gap-1 min-w-0">
              <Music2 className="w-3 h-3 text-[#F5DC8E] shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]" />
              <p className="text-[11.5px] font-extrabold text-white truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                {musicTrack.title}
              </p>
            </div>
            <p className="text-[10px] text-white/90 truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
              {musicTrack.artist} • <span className="text-[#F5DC8E] font-bold">{segmentLabel}</span>
            </p>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Toggle Start/End Segment Trimmer */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSegmentEditorOpen((prev) => !prev);
            }}
            aria-expanded={segmentEditorOpen}
            title="เลือกและขยับท่อนเพลง (เริ่ม-จบ)"
            className={`px-2 py-1 rounded-full text-[10px] font-extrabold border inline-flex items-center gap-1 cursor-pointer transition-colors ${
              segmentEditorOpen
                ? 'bg-[#D4AF37] text-[#143326] border-[#F6E098]'
                : 'bg-white/14 hover:bg-white/24 text-[#F8E7B5] border-white/22'
            }`}
          >
            <Scissors className="w-3 h-3 shrink-0" />
            <span>เลือกท่อน</span>
          </button>

          {onUploadMp3Click && (
            <button
              type="button"
              disabled={isUploadingMp3}
              onClick={(e) => {
                e.stopPropagation();
                onUploadMp3Click();
              }}
              aria-label="อัปโหลดไฟล์เสียงเต็มเพลง MP3"
              title="อัปโหลดไฟล์ MP3 เต็มเพลง"
              className="w-7 h-7 rounded-full bg-white/14 hover:bg-white/24 border border-white/22 text-[#F8E7B5] flex items-center justify-center cursor-pointer disabled:opacity-60"
            >
              {isUploadingMp3 ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              storyAudioEngine.setMuted(!audioState.isMuted);
            }}
            aria-label={audioState.isMuted ? 'เปิดเสียงเพลง' : 'ปิดเสียงเพลง'}
            className="w-7 h-7 rounded-full bg-white/14 hover:bg-white/24 border border-white/20 text-[#F8E7B5] flex items-center justify-center cursor-pointer"
          >
            {audioState.isMuted ? (
              <VolumeX className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
          </button>

          {onRemoveMusic && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRemoveMusic();
              }}
              aria-label="เอาเพลงออก"
              className="w-7 h-7 rounded-full bg-white/12 hover:bg-rose-500/65 border border-white/20 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive Draggable Waveform Seek Bar (Drag smoothly to scrub/pick exact moment) */}
      <div className="flex items-center gap-2">
        <span className="text-[10px] font-bold text-white/95 tabular-nums w-8 shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
          {formatSecondsMmSs(currentSec)}
        </span>

        <div
          ref={waveformTrackRef}
          role="slider"
          tabIndex={0}
          aria-label="ลากเลื่อนเลือกตำแหน่งเพลง"
          aria-valuemin={0}
          aria-valuemax={totalDurationSec}
          aria-valuenow={Math.round(currentSec)}
          onPointerDown={(e) => {
            e.stopPropagation();
            draggingWaveRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            seekFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!draggingWaveRef.current) return;
            e.stopPropagation();
            seekFromClientX(e.clientX);
          }}
          onPointerUp={(e) => {
            draggingWaveRef.current = false;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          }}
          onPointerCancel={() => {
            draggingWaveRef.current = false;
          }}
          className="relative flex-1 h-7 flex items-center gap-[2px] px-1 rounded-xl bg-white/10 border border-white/15 cursor-ew-resize select-none touch-none overflow-hidden"
        >
          {/* Highlighted Active Segment Window */}
          <div
            className="pointer-events-none absolute inset-y-0 bg-[#D4AF37]/24 border-x border-[#F6DE92]/80 transition-[left,width] duration-75"
            style={{
              left: `${startPct}%`,
              width: `${Math.max(4, endPct - startPct)}%`,
            }}
          />

          {/* Waveform Bars */}
          {waveformBars.map((heightPct, idx) => {
            const barPosPct = ((idx + 0.5) / WAVEFORM_BAR_COUNT) * 100;
            const insideWindow = barPosPct >= startPct && barPosPct <= endPct;
            const passedPlayhead = barPosPct <= playheadPct && insideWindow;
            return (
              <span
                key={idx}
                className={`relative z-10 flex-1 rounded-full transition-colors duration-75 ${
                  passedPlayhead
                    ? 'bg-[#F6DE92]'
                    : insideWindow
                      ? 'bg-white/85'
                      : 'bg-white/30'
                }`}
                style={{ height: `${heightPct}%` }}
              />
            );
          })}

          {/* Crisp Live Playhead Needle */}
          <span
            className="pointer-events-none absolute top-0.5 bottom-0.5 w-0.5 rounded-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.95)] z-20"
            style={{ left: `${playheadPct}%` }}
          />
        </div>

        <span className="text-[10px] font-bold text-white/90 tabular-nums w-8 text-right shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
          {formatSecondsMmSs(totalDurationSec)}
        </span>
      </div>

      {/* Expandable Start / End Segment Precision Controls (Translucent Drawer) */}
      {segmentEditorOpen && (
        <div className="pt-1.5 border-t border-white/18 space-y-2">
          {/* Quick Duration Presets (dynamically clamped to video.duration when video < 60s) */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => applySegmentPreset('full')}
              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border cursor-pointer transition-colors ${
                effectiveMode !== 'manual'
                  ? 'bg-[#D4AF37] text-[#143326] border-[#F6DE92]'
                  : 'bg-white/12 hover:bg-white/22 text-white border-white/20'
              }`}
            >
              {hasVideoTrack && safeVideoDurationSec !== null
                ? `พอดีคลิป (${formatSecondsMmSs(maxWindowDurationSec)})`
                : `เต็มเพลง (${formatSecondsMmSs(totalDurationSec)})`}
            </button>
            {[15, 30, 45, 60]
              .filter((sec) => sec <= Math.min(totalDurationSec, maxWindowDurationSec))
              .map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => applySegmentPreset(sec)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border cursor-pointer transition-colors ${
                    effectiveMode === 'manual' && manualClipLen === sec
                      ? 'bg-[#D4AF37] text-[#143326] border-[#F6DE92]'
                      : 'bg-white/12 hover:bg-white/22 text-white border-white/20'
                  }`}
                >
                  {sec === 60 ? 'ท่อน 60 วิ (มาตรฐาน)' : `ท่อน ${sec} วิ`}
                </button>
              ))}
          </div>

          {/* Start & End Precision Range Sliders */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[10px] font-bold text-white/90">
                <span>จุดเริ่มท่อน</span>
                <span className="text-[#F6DE92] tabular-nums">{formatSecondsMmSs(startSec)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, totalDurationSec - minWindowSec)}
                step={1}
                value={startSec}
                onChange={(e) => handleStartSecChange(Number(e.target.value))}
                aria-label="เลื่อนจุดเริ่มต้นท่อนเพลง"
                className="music-overlay-scrubber w-full h-4 cursor-pointer"
              />
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[10px] font-bold text-white/90">
                <span>จุดจบท่อน</span>
                <span className="text-[#F6DE92] tabular-nums">{formatSecondsMmSs(endSec)}</span>
              </div>
              <input
                type="range"
                min={Math.min(maxEndForStartSec, startSec + minWindowSec)}
                max={maxEndForStartSec}
                step={1}
                value={endSec}
                onChange={(e) => handleEndSecChange(Number(e.target.value))}
                aria-label="เลื่อนจุดจบท่อนเพลง"
                className="music-overlay-scrubber w-full h-4 cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
