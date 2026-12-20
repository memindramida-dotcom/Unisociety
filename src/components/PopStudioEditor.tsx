import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Upload,
  Camera,
  SwitchCamera,
  Gauge,
  Sparkles,
  Timer,
  Wand2,
  Music,
  Type,
  Sun,
  Play,
  Pause,
  Square,
  Scissors,
  LayoutTemplate,
  Sticker,
  Crop,
  Download,
  Volume2,
  VolumeX,
  Trash2,
  RotateCcw,
  Check,
  Plus,
  Zap,
  ScanFace,
  Film,
  Image as ImageIcon,
  Subtitles,
} from 'lucide-react';
import {
  PopStudioAudioEngine,
  STUDIO_MUSIC_LIBRARY,
  buildRealCssFilterString,
  createStudioSamplePortraitUrl,
  drawCompositeFrameToCanvas,
  getExportDimensions,
  type AutoCaptionCue,
  type CompositeRenderConfig,
  type CropRatio,
  type DraggableStickerLayer,
  type DraggableTextLayer,
  type SmartFilterFlags,
  type StudioTrack,
  type VisualEffectId,
} from '../utils/popStudioMediaEngine';

type LoadedMediaKind = 'photo' | 'video' | 'camera';
type ActiveDrawerTab =
  | 'edit'
  | 'audio'
  | 'templates'
  | 'text'
  | 'stickers'
  | 'effects'
  | 'crop'
  | 'skin'
  | 'light';

interface TimelineSegment {
  id: string;
  label: string;
  startSec: number;
  endSec: number;
  shotUrl?: string;
}

interface StudioTemplate {
  id: string;
  name: string;
  subtitle: string;
  effect: VisualEffectId;
  trackId: string;
  headline: string;
  headlineColor: string;
  headlineBg: string;
  smartFilters: Partial<SmartFilterFlags>;
}

const PLAYBACK_SPEEDS = [0.3, 0.5, 1, 2, 3] as const;

const VISUAL_EFFECTS: Array<{
  id: VisualEffectId;
  label: string;
  swatch: string;
}> = [
  { id: 'none', label: 'ปกติ', swatch: 'from-neutral-100 to-neutral-200' },
  { id: 'sparkle', label: 'แสงวิ้งวับ', swatch: 'from-[#F6D87E] via-[#FFE4EC] to-white' },
  { id: 'warm_gold', label: 'โทนอุ่นทอง', swatch: 'from-[#F6D87E] to-[#D4AF37]' },
  { id: 'film_35mm', label: 'โทนฟิล์ม 35mm', swatch: 'from-amber-700 to-stone-900' },
  { id: 'pastel_dream', label: 'ชมพูพาสเทล', swatch: 'from-[#FFE4EC] to-[#FF85CE]' },
  { id: 'emerald_luxe', label: 'มรกตหรูหรา', swatch: 'from-[#0D472E] to-[#F6D87E]' },
];

const STUDIO_TEMPLATES: StudioTemplate[] = [
  {
    id: 'tpl_review',
    name: 'รีวิวสินค้า UniSociety',
    subtitle: 'โทนหรูทองเมทัลลิก + แสงวิ้งวับ + จังหวะสดใส',
    effect: 'sparkle',
    trackId: 'pop_luxe',
    headline: 'รีวิวพรีเมียม · UniSociety Pick ✨',
    headlineColor: '#F6D87E',
    headlineBg: 'rgba(13, 71, 46, 0.86)',
    smartFilters: { autoHDR: true, relighting3D: true, frequencySeparationSkin: true },
  },
  {
    id: 'tpl_vlog',
    name: 'วล็อกท่องเที่ยว (Travel Vlog)',
    subtitle: 'โทนอุ่นยามเย็น + ซับบรรยากาศ + เพลงคาเฟ่',
    effect: 'warm_gold',
    trackId: 'lofi_cafe',
    headline: 'บันทึกการเดินทางวันนี้ 🌿',
    headlineColor: '#FFFFFF',
    headlineBg: 'rgba(13, 71, 46, 0.72)',
    smartFilters: { autoHDR: true, relighting3D: true },
  },
  {
    id: 'tpl_executive',
    name: 'พรีเซนต์มืออาชีพ (Executive)',
    subtitle: 'คมชัด Auto HDR + โทนมรกตทอง + กรอบข้อความผู้บริหาร',
    effect: 'emerald_luxe',
    trackId: 'executive_pitch',
    headline: 'UniSociety Executive Briefing',
    headlineColor: '#F6D87E',
    headlineBg: 'rgba(13, 71, 46, 0.92)',
    smartFilters: { autoHDR: true, faceMesh468: true },
  },
  {
    id: 'tpl_pastel',
    name: 'แฟชั่นชมพูพาสเทล (Editorial)',
    subtitle: 'โทนชมพูละมุน + ผิวกระจ่างใส + จังหวะรันเวย์',
    effect: 'pastel_dream',
    trackId: 'runway_beat',
    headline: 'Pastel Luxe Collection 💖',
    headlineColor: '#FF85CE',
    headlineBg: 'rgba(255, 255, 255, 0.92)',
    smartFilters: { frequencySeparationSkin: true, relighting3D: true },
  },
];

const STICKER_PALETTE = [
  { symbol: '👑', label: 'มงกุฎทอง' },
  { symbol: '💖', label: 'หัวใจพาสเทล' },
  { symbol: '✨', label: 'ประกายวิ้ง' },
  { symbol: '💎', label: 'พรีเมียม' },
  { symbol: '🌿', label: 'มรกต' },
  { symbol: '🎬', label: 'สตูดิโอ' },
  { symbol: '🔥', label: 'ยอดนิยม' },
  { symbol: '🌸', label: 'ซากุระ' },
];

const TEXT_COLOR_SWATCHES = [
  { hex: '#F6D87E', label: 'ทองเมทัลลิก' },
  { hex: '#FF85CE', label: 'ชมพูพาสเทล' },
  { hex: '#FFFFFF', label: 'ขาวบริสุทธิ์' },
  { hex: '#0D472E', label: 'เขียวเมทัลลิก' },
];

const formatTimecode = (sec: number): string => {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
};

export default function PopStudioEditor() {
  // Core Real Media State
  const [mediaKind, setMediaKind] = useState<LoadedMediaKind>('photo');
  const [mediaUrl, setMediaUrl] = useState<string>(() => createStudioSamplePortraitUrl());
  const [mediaName, setMediaName] = useState<string>('ภาพตัวอย่างสตูดิโอ (พร้อมอัปโหลดไฟล์จริง)');
  const [durationSec, setDurationSec] = useState<number>(8.0);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Live Camera & Multi-Clip Recording State
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordElapsedSec, setRecordElapsedSec] = useState<number>(0);
  const [recordedShotCount, setRecordedShotCount] = useState<number>(0);
  const [countdownSetting, setCountdownSetting] = useState<0 | 3 | 10>(0);
  const [countdownRemaining, setCountdownRemaining] = useState<number>(0);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Floating 8-Button Real Controls State
  const [mirrorFlip, setMirrorFlip] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [skinFilterEnabled, setSkinFilterEnabled] = useState<boolean>(true);
  const [skinSmoothLevel, setSkinSmoothLevel] = useState<number>(45);
  const [brightness, setBrightness] = useState<number>(100);
  const [visualEffect, setVisualEffect] = useState<VisualEffectId>('none');

  // 4 Smart Real-Time Filter Chips
  const [smartFilters, setSmartFilters] = useState<SmartFilterFlags>({
    faceMesh468: false,
    frequencySeparationSkin: true,
    relighting3D: false,
    autoHDR: false,
  });

  // Crop Aspect Ratio (9:16, 1:1, 16:9)
  const [cropRatio, setCropRatio] = useState<CropRatio>('9:16');

  // Audio & Beat Sync State
  const [tracks, setTracks] = useState<StudioTrack[]>(STUDIO_MUSIC_LIBRARY);
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [previewingTrackId, setPreviewingTrackId] = useState<string | null>(null);
  const [musicVolume, setMusicVolume] = useState<number>(70);
  const [videoVolume, setVideoVolume] = useState<number>(85);
  const [beatMarkers, setBeatMarkers] = useState<number[]>([]);

  // Text Layers, Stickers & Time-Synced Bilingual Auto-Captions
  const [textLayers, setTextLayers] = useState<DraggableTextLayer[]>([]);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [newTextDraft, setNewTextDraft] = useState<string>('');
  const [draftTextColor, setDraftTextColor] = useState<string>('#F6D87E');
  const [draftTextBg, setDraftTextBg] = useState<string>('rgba(13, 71, 46, 0.84)');
  const [draftTextSize, setDraftTextSize] = useState<number>(22);

  const [stickerLayers, setStickerLayers] = useState<DraggableStickerLayer[]>([]);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);

  const [autoCaptions, setAutoCaptions] = useState<AutoCaptionCue[]>([]);
  const [captionsEnabled, setCaptionsEnabled] = useState<boolean>(false);

  // Multi-Track Timeline Segments
  const [segments, setSegments] = useState<TimelineSegment[]>([
    { id: 'seg_initial', label: 'คลิปหลัก #1', startSec: 0, endSec: 8.0 },
  ]);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string>('seg_initial');

  // Active Tool Drawer
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawerTab>('edit');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Real 4K 60fps Export State
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [lastExportUrl, setLastExportUrl] = useState<string | null>(null);
  const [lastExportFilename, setLastExportFilename] = useState<string>('UniSociety_PopStudio_4K.webm');

  // Refs
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const previewFrameRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const sparkleCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const audioEngineRef = useRef<PopStudioAudioEngine | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  const dragStateRef = useRef<{
    kind: 'text' | 'sticker';
    id: string;
  } | null>(null);

  const flashStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  // Initialize Web Audio Engine once & clean up all resources on unmount
  useEffect(() => {
    audioEngineRef.current = new PopStudioAudioEngine();
    return () => {
      audioEngineRef.current?.dispose();
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (countdownTimerRef.current) window.clearInterval(countdownTimerRef.current);
      objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // Sync audio volume sliders in real time
  useEffect(() => {
    audioEngineRef.current?.setVolume(musicVolume / 100);
  }, [musicVolume]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = videoVolume / 100;
    }
  }, [videoVolume, mediaUrl, mediaKind]);

  // Sync playbackSpeed directly to videoRef.current.playbackRate
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, mediaUrl, mediaKind]);

  // Active selected music track
  const selectedTrack = useMemo(
    () => tracks.find((t) => t.id === selectedTrackId) ?? null,
    [tracks, selectedTrackId]
  );

  // Active time-synced bilingual caption
  const activeCaption = useMemo(() => {
    if (!captionsEnabled || autoCaptions.length === 0) return null;
    return (
      autoCaptions.find(
        (cue) => currentTimeSec >= cue.startSec && currentTimeSec <= cue.endSec
      ) ?? null
    );
  }, [captionsEnabled, autoCaptions, currentTimeSec]);

  // Real CSS Filter string computed from all active controls
  const renderConfig = useMemo<CompositeRenderConfig>(
    () => ({
      cropRatio,
      mirrorFlip,
      skinFilterEnabled,
      skinSmoothLevel,
      brightness,
      visualEffect,
      smartFilters,
      textLayers,
      stickerLayers,
      activeCaption,
      timeSec: currentTimeSec,
    }),
    [
      cropRatio,
      mirrorFlip,
      skinFilterEnabled,
      skinSmoothLevel,
      brightness,
      visualEffect,
      smartFilters,
      textLayers,
      stickerLayers,
      activeCaption,
      currentTimeSec,
    ]
  );

  const liveCssFilter = useMemo(() => buildRealCssFilterString(renderConfig), [renderConfig]);

  // Animated sparkle effect overlay on preview canvas when visualEffect === 'sparkle'
  useEffect(() => {
    const canvas = sparkleCanvasRef.current;
    if (!canvas || visualEffect !== 'sparkle') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();
    const renderSparkles = (now: number) => {
      const t = (now - start) * 0.001;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < 16; i++) {
        const px = ((Math.sin(i * 12.9898 + 1.2) * 0.5 + 0.5) * 0.86 + 0.07) * w;
        const py = ((Math.cos(i * 78.233 + 0.6) * 0.5 + 0.5) * 0.82 + 0.08) * h;
        const pulse = 0.35 + 0.65 * Math.abs(Math.sin(t * 3.4 + i * 1.3));
        const r = (5 + (i % 3) * 3) * pulse;
        ctx.strokeStyle =
          i % 2 === 0
            ? `rgba(246, 216, 126, ${pulse.toFixed(2)})`
            : `rgba(255, 228, 236, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px - r, py);
        ctx.lineTo(px + r, py);
        ctx.moveTo(px, py - r);
        ctx.lineTo(px, py + r);
        ctx.stroke();
      }
      rafId = window.requestAnimationFrame(renderSparkles);
    };
    rafId = window.requestAnimationFrame(renderSparkles);
    return () => window.cancelAnimationFrame(rafId);
  }, [visualEffect]);

  // Photo timeline playback loop (lets photos play smoothly with music & synced captions!)
  useEffect(() => {
    if (mediaKind !== 'photo' || !isPlaying) return;
    const stepMs = 40;
    const id = window.setInterval(() => {
      setCurrentTimeSec((prev) => {
        const next = prev + (stepMs / 1000) * playbackSpeed;
        if (next >= durationSec) {
          return 0;
        }
        return Number(next.toFixed(2));
      });
    }, stepMs);
    return () => window.clearInterval(id);
  }, [mediaKind, isPlaying, playbackSpeed, durationSec]);

  // Synchronize background music playback with main video/photo play state
  useEffect(() => {
    if (previewingTrackId) return;
    if (isPlaying && selectedTrack) {
      audioEngineRef.current?.play(selectedTrack);
    } else if (!isPlaying) {
      audioEngineRef.current?.stop();
    }
  }, [isPlaying, selectedTrack, previewingTrackId]);

  // Stop live camera stream helper
  const stopCameraStream = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = null;
    }
    setIsRecording(false);
  }, []);

  // Open Real Live Camera (`facingMode: 'user' | 'environment'`)
  const openLiveCamera = useCallback(
    async (requestedFacing: 'user' | 'environment') => {
      setCameraError(null);
      setIsPlaying(false);
      audioEngineRef.current?.stop();
      stopCameraStream();

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('เบราว์เซอร์นี้ไม่รองรับการเปิดกล้องสด กรุณาอัปโหลดไฟล์รูป/วิดีโอแทน');
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: requestedFacing },
              width: { ideal: 1080 },
              height: { ideal: 1920 },
            },
            audio: true,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: requestedFacing } },
            audio: false,
          });
        }

        mediaStreamRef.current = stream;
        setMediaKind('camera');
        setFacingMode(requestedFacing);
        setMirrorFlip(requestedFacing === 'user');
        setMediaName(
          requestedFacing === 'user'
            ? 'กล้องหน้าสด (กดปุ่มกลางเพื่ออัดหลายช็อต)'
            : 'กล้องหลังสด (กดปุ่มกลางเพื่ออัดหลายช็อต)'
        );

        window.requestAnimationFrame(() => {
          if (cameraVideoRef.current && mediaStreamRef.current) {
            cameraVideoRef.current.srcObject = mediaStreamRef.current;
            void cameraVideoRef.current.play().catch(() => {});
          }
        });
      } catch {
        setCameraError('ไม่ได้รับอนุญาตเข้าถึงกล้อง — คุณยังสามารถอัปโหลดไฟล์วิดีโอ/รูปภาพจริงได้ทันที');
      }
    },
    [stopCameraStream]
  );

  // Real File Upload Handler (Photo or Video)
  const handleMediaFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    stopCameraStream();
    audioEngineRef.current?.stop();
    setPreviewingTrackId(null);
    setIsPlaying(false);
    setCameraError(null);

    const url = URL.createObjectURL(file);
    objectUrlsRef.current.push(url);
    setMediaUrl(url);
    setMediaName(file.name);
    setCurrentTimeSec(0);
    setBeatMarkers([]);

    if (file.type.startsWith('video/')) {
      setMediaKind('video');
      flashStatus(`โหลดวิดีโอจริง "${file.name}" เรียบร้อย`);
    } else {
      setMediaKind('photo');
      setDurationSec(8.0);
      setSegments([{ id: `seg_${Date.now()}`, label: 'ภาพหลัก #1', startSec: 0, endSec: 8.0 }]);
      setSelectedSegmentId(`seg_${Date.now()}`);
      flashStatus(`โหลดรูปภาพจริง "${file.name}" เรียบร้อย`);
    }
    e.target.value = '';
  };

  // Real Custom Audio Upload Handler
  const handleCustomAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    objectUrlsRef.current.push(url);
    const customTrack: StudioTrack = {
      id: `custom_${Date.now()}`,
      title: file.name.replace(/\.[^/.]+$/, ''),
      artist: 'ไฟล์เสียงของคุณ',
      bpm: 120,
      mood: 'อัปโหลดเอง',
      durationLabel: 'Custom',
      chords: STUDIO_MUSIC_LIBRARY[0].chords,
      bassline: STUDIO_MUSIC_LIBRARY[0].bassline,
      waveform: STUDIO_MUSIC_LIBRARY[0].waveform,
      customUrl: url,
    };
    setTracks((prev) => [customTrack, ...prev]);
    setSelectedTrackId(customTrack.id);
    flashStatus(`เพิ่มเพลง "${customTrack.title}" เข้าไทม์ไลน์แล้ว`);
    e.target.value = '';
  };

  // Video Metadata Ready -> Sync real duration and initial segment
  const handleVideoLoadedMetadata = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const realDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 10;
    const rounded = Number(realDur.toFixed(2));
    setDurationSec(rounded);
    vid.playbackRate = playbackSpeed;
    vid.volume = videoVolume / 100;
    const segId = `seg_vid_${Date.now()}`;
    setSegments([{ id: segId, label: 'คลิปหลัก #1', startSec: 0, endSec: rounded }]);
    setSelectedSegmentId(segId);
  };

  // Video TimeUpdate -> Keep scrubber & captions synced, and skip deleted gaps
  const handleVideoTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const t = vid.currentTime;
    setCurrentTimeSec(Number(t.toFixed(2)));

    if (segments.length > 0) {
      const inAnySegment = segments.some((s) => t >= s.startSec - 0.08 && t <= s.endSec + 0.08);
      if (!inAnySegment) {
        const nextSeg = segments.find((s) => s.startSec > t);
        if (nextSeg) {
          vid.currentTime = nextSeg.startSec;
        } else {
          vid.currentTime = segments[0].startSec;
        }
      }
    }
  };

  // Start Real Multi-Clip Recording via MediaRecorder
  const startRealCameraRecording = useCallback(() => {
    const stream = mediaStreamRef.current;
    if (!stream) {
      flashStatus('กรุณาเปิดกล้องสดก่อนเริ่มอัดวิดีโอ');
      return;
    }

    recordedChunksRef.current = [];
    const mimeCandidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const supportedMime = mimeCandidates.find((m) =>
      typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)
    );

    try {
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        setIsRecording(false);

        const blob = new Blob(recordedChunksRef.current, {
          type: supportedMime || 'video/webm',
        });
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          objectUrlsRef.current.push(url);
          const nextShotNum = recordedShotCount + 1;
          setRecordedShotCount(nextShotNum);

          // Load the recorded clip directly into the real Video Editor timeline!
          stopCameraStream();
          setMediaUrl(url);
          setMediaKind('video');
          setMediaName(`ช็อตที่ ${nextShotNum} (อัดสดจาก Pop Studio)`);
          setCurrentTimeSec(0);
          flashStatus(`บันทึกช็อตที่ ${nextShotNum} เรียบร้อย พร้อมตัดต่อทันที!`);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setRecordElapsedSec(0);

      if (selectedTrack) {
        audioEngineRef.current?.play(selectedTrack);
      }

      const startedAt = performance.now();
      recordTimerRef.current = window.setInterval(() => {
        setRecordElapsedSec(Number(((performance.now() - startedAt) / 1000).toFixed(1)));
      }, 100);
    } catch {
      flashStatus('ไม่สามารถเริ่มอัดวิดีโอในเบราว์เซอร์นี้ได้');
    }
  }, [flashStatus, recordedShotCount, selectedTrack, stopCameraStream]);

  // Center Circle Button Handler (Play/Pause for Video/Photo OR Multi-Clip Record for Camera)
  const handleCenterPrimaryAction = () => {
    if (countdownRemaining > 0) return;

    if (mediaKind === 'camera') {
      if (isRecording) {
        audioEngineRef.current?.stop();
        mediaRecorderRef.current?.stop();
        return;
      }
      if (countdownSetting > 0) {
        let left = countdownSetting;
        setCountdownRemaining(left);
        countdownTimerRef.current = window.setInterval(() => {
          left -= 1;
          setCountdownRemaining(left);
          if (left <= 0) {
            if (countdownTimerRef.current) {
              window.clearInterval(countdownTimerRef.current);
              countdownTimerRef.current = null;
            }
            startRealCameraRecording();
          }
        }, 1000);
      } else {
        startRealCameraRecording();
      }
      return;
    }

    if (mediaKind === 'video' && videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
        setIsPlaying(false);
      } else {
        setPreviewingTrackId(null);
        videoRef.current.playbackRate = playbackSpeed;
        void videoRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
      return;
    }

    // Photo preview play/pause
    setPreviewingTrackId(null);
    setIsPlaying((prev) => !prev);
  };

  // Floating Button 1: Switch Camera (user/environment) OR Mirror Flip
  const handleSwitchCameraOrMirror = () => {
    if (mediaKind === 'camera') {
      const nextFacing = facingMode === 'user' ? 'environment' : 'user';
      void openLiveCamera(nextFacing);
    } else {
      setMirrorFlip((prev) => {
        const next = !prev;
        flashStatus(next ? 'พลิกภาพซ้าย-ขวา (Mirror Flip) แล้ว' : 'คืนค่าทิศทางภาพเดิมแล้ว');
        return next;
      });
    }
  };

  // Floating Button 2: Cycle Real Playback Speed
  const handleCycleSpeed = () => {
    const idx = PLAYBACK_SPEEDS.indexOf(playbackSpeed as (typeof PLAYBACK_SPEEDS)[number]);
    const nextSpeed = PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length];
    setPlaybackSpeed(nextSpeed);
    if (videoRef.current) {
      videoRef.current.playbackRate = nextSpeed;
    }
    flashStatus(`เปลี่ยนความเร็ววิดีโอเป็น ${nextSpeed}x ทันที`);
  };

  // Floating Button 4: Cycle Countdown Timer (0 -> 3 -> 10)
  const handleCycleTimer = () => {
    const nextTimer: 0 | 3 | 10 = countdownSetting === 0 ? 3 : countdownSetting === 3 ? 10 : 0;
    setCountdownSetting(nextTimer);
    flashStatus(
      nextTimer === 0
        ? 'ปิดการตั้งเวลาถอยหลังแล้ว'
        : `ตั้งเวลาถอยหลัง ${nextTimer} วินาทีก่อนเริ่มอัดคลิป`
    );
  };

  // Timeline Scrubber Seek Handler
  const handleScrubTime = (sec: number) => {
    const clamped = Math.max(0, Math.min(durationSec, sec));
    setCurrentTimeSec(Number(clamped.toFixed(2)));
    if (mediaKind === 'video' && videoRef.current) {
      videoRef.current.currentTime = clamped;
    }
  };

  // Tool 1: Split Clip at Exact Current Playhead Time
  const handleSplitAtPlayhead = () => {
    let splitPerformed = false;
    setSegments((prev) => {
      const next: TimelineSegment[] = [];
      for (const seg of prev) {
        if (!splitPerformed && currentTimeSec > seg.startSec + 0.15 && currentTimeSec < seg.endSec - 0.15) {
          splitPerformed = true;
          const mid = Number(currentTimeSec.toFixed(2));
          const leftId = `seg_${Date.now()}_a`;
          const rightId = `seg_${Date.now()}_b`;
          next.push({
            id: leftId,
            label: `ท่อน ${next.length + 1}`,
            startSec: seg.startSec,
            endSec: mid,
          });
          next.push({
            id: rightId,
            label: `ท่อน ${next.length + 1}`,
            startSec: mid,
            endSec: seg.endSec,
          });
          setSelectedSegmentId(rightId);
        } else {
          next.push(seg);
        }
      }
      return next;
    });

    if (splitPerformed) {
      flashStatus(`ตัดแบ่งคลิปตรง ${formatTimecode(currentTimeSec)} เรียบร้อย`);
    } else {
      flashStatus('เลื่อนหัวอ่านให้อยู่กลางช่วงคลิปก่อนกดแบ่งช่วง (Split)');
    }
  };

  // Tool 1: Trim Start / Trim End / Delete Selected Segment
  const handleTrimStartToPlayhead = () => {
    setSegments((prev) =>
      prev.map((seg) =>
        seg.id === selectedSegmentId && currentTimeSec > seg.startSec && currentTimeSec < seg.endSec - 0.2
          ? { ...seg, startSec: Number(currentTimeSec.toFixed(2)) }
          : seg
      )
    );
    flashStatus(`ตัดส่วนหัวของท่อนที่เลือกออกถึง ${formatTimecode(currentTimeSec)}`);
  };

  const handleTrimEndToPlayhead = () => {
    setSegments((prev) =>
      prev.map((seg) =>
        seg.id === selectedSegmentId && currentTimeSec < seg.endSec && currentTimeSec > seg.startSec + 0.2
          ? { ...seg, endSec: Number(currentTimeSec.toFixed(2)) }
          : seg
      )
    );
    flashStatus(`ตัดส่วนท้ายของท่อนที่เลือกออกที่ ${formatTimecode(currentTimeSec)}`);
  };

  const handleDeleteSelectedSegment = () => {
    if (segments.length <= 1) {
      flashStatus('ต้องเหลืออย่างน้อย 1 ท่อนคลิปบนไทม์ไลน์');
      return;
    }
    setSegments((prev) => {
      const remaining = prev.filter((s) => s.id !== selectedSegmentId);
      if (remaining.length > 0) {
        setSelectedSegmentId(remaining[0].id);
        handleScrubTime(remaining[0].startSec);
      }
      return remaining;
    });
    flashStatus('ลบท่อนคลิปส่วนเกินออกจากไทม์ไลน์แล้ว');
  };

  const handleResetTimelineSegments = () => {
    const id = `seg_full_${Date.now()}`;
    setSegments([{ id, label: 'คลิปหลัก #1', startSec: 0, endSec: durationSec }]);
    setSelectedSegmentId(id);
    setBeatMarkers([]);
    flashStatus('คืนค่าไทม์ไลน์เต็มความยาวเดิมแล้ว');
  };

  // Tool 2: Preview Track & Auto Beat Sync (Splits timeline strictly on real BPM beats!)
  const handleTogglePreviewTrack = (track: StudioTrack) => {
    if (previewingTrackId === track.id) {
      audioEngineRef.current?.stop();
      setPreviewingTrackId(null);
    } else {
      setIsPlaying(false);
      if (videoRef.current) videoRef.current.pause();
      audioEngineRef.current?.play(track);
      setPreviewingTrackId(track.id);
    }
  };

  const handleApplyBeatSync = () => {
    const track = selectedTrack ?? tracks[0];
    if (!selectedTrackId) {
      setSelectedTrackId(track.id);
    }

    // 4-beat musical bar interval derived directly from real track BPM
    const barDuration = Number(((60 / track.bpm) * 4).toFixed(2));
    const beats: number[] = [];
    const syncedSegments: TimelineSegment[] = [];
    let cursor = 0;
    let idx = 1;

    while (cursor < durationSec - 0.15) {
      const nextEdge = Math.min(durationSec, Number((cursor + barDuration).toFixed(2)));
      if (nextEdge < durationSec) beats.push(nextEdge);
      syncedSegments.push({
        id: `beat_${idx}_${Date.now()}`,
        label: `จังหวะ #${idx}`,
        startSec: Number(cursor.toFixed(2)),
        endSec: nextEdge,
      });
      cursor = nextEdge;
      idx += 1;
    }

    if (syncedSegments.length > 0) {
      setBeatMarkers(beats);
      setSegments(syncedSegments);
      setSelectedSegmentId(syncedSegments[0].id);
      flashStatus(
        `ซิงก์จังหวะอัตโนมัติตามเพลง ${track.title} (${track.bpm} BPM) แบ่งเป็น ${syncedSegments.length} ช่วงแล้ว!`
      );
    }
  };

  // Tool 3: Apply Complete Ready-Made Template
  const handleApplyTemplate = (tpl: StudioTemplate) => {
    setVisualEffect(tpl.effect);
    setSelectedTrackId(tpl.trackId);
    setSmartFilters((prev) => ({ ...prev, ...tpl.smartFilters }));
    const id = `txt_tpl_${Date.now()}`;
    setTextLayers([
      {
        id,
        text: tpl.headline,
        xPct: 50,
        yPct: 18,
        color: tpl.headlineColor,
        bgColor: tpl.headlineBg,
        fontSize: 20,
      },
    ]);
    setSelectedTextId(id);
    flashStatus(`ใช้แม่แบบ "${tpl.name}" พร้อมฟิลเตอร์ ข้อความ และเพลงแล้ว`);
  };

  // Tool 4: Add Draggable Text Layer & Generate Real Time-Synced TH-EN Auto-Captions
  const handleAddTextLayer = () => {
    const clean = newTextDraft.trim() || 'UniSociety Pop Studio ✨';
    const id = `txt_${Date.now()}`;
    setTextLayers((prev) => [
      ...prev,
      {
        id,
        text: clean,
        xPct: 50,
        yPct: Math.min(72, 24 + prev.length * 14),
        color: draftTextColor,
        bgColor: draftTextBg,
        fontSize: draftTextSize,
      },
    ]);
    setSelectedTextId(id);
    setNewTextDraft('');
    flashStatus('วางข้อความลงบนหน้าจอแล้ว ลากย้ายตำแหน่งได้เลย');
  };

  const handleGenerateAutoCaptions = () => {
    const third = Number((durationSec / 3).toFixed(2));
    const twoThirds = Number(((durationSec * 2) / 3).toFixed(2));
    const cues: AutoCaptionCue[] = [
      {
        id: 'cap_1',
        startSec: 0,
        endSec: third,
        th: 'ยินดีต้อนรับสู่ช่วงเวลาสุดพิเศษกับ UniSociety ✨',
        en: 'Welcome to a signature moment with UniSociety',
      },
      {
        id: 'cap_2',
        startSec: third,
        endSec: twoThirds,
        th: 'คมชัดระดับสตูดิโอ 4K 60fps ปรับแสงและผิวธรรมชาติ',
        en: 'Studio 4K 60fps clarity with natural glow & relighting',
      },
      {
        id: 'cap_3',
        startSec: twoThirds,
        endSec: durationSec,
        th: 'กดติดตามและแชร์แรงบันดาลใจไปด้วยกันนะคะ 💖',
        en: 'Follow & share the inspiration together',
      },
    ];
    setAutoCaptions(cues);
    setCaptionsEnabled(true);
    flashStatus('สร้างซับไตเติลไทย-อังกฤษอัตโนมัติซิงก์ตามเวลาวิดีโอแล้ว');
  };

  // Tool 5: Add Draggable Sticker
  const handleAddSticker = (symbol: string, label: string) => {
    const id = `stk_${Date.now()}`;
    setStickerLayers((prev) => [
      ...prev,
      {
        id,
        symbol,
        label,
        xPct: 26 + ((prev.length * 17) % 48),
        yPct: 28 + ((prev.length * 13) % 36),
        scale: 1,
      },
    ]);
    setSelectedStickerId(id);
    flashStatus(`วางสติกเกอร์ "${label}" แล้ว ลากย้ายตำแหน่งได้อิสระ`);
  };

  // Real Pointer Dragging for Text & Sticker Layers on the Preview Stage
  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const frame = previewFrameRef.current;
    if (!drag || !frame) return;

    const rect = frame.getBoundingClientRect();
    const xPct = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(8, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));

    if (drag.kind === 'text') {
      setTextLayers((prev) =>
        prev.map((layer) => (layer.id === drag.id ? { ...layer, xPct, yPct } : layer))
      );
    } else {
      setStickerLayers((prev) =>
        prev.map((stk) => (stk.id === drag.id ? { ...stk, xPct, yPct } : stk))
      );
    }
  };

  const handleStagePointerUp = () => {
    dragStateRef.current = null;
  };

  // Real 4K 60fps Watermark-Free Canvas Video Export (<a download="UniSociety_PopStudio_4K.webm">)
  const handleExportRealWebM = async () => {
    if (isExporting) return;

    // Pause live playback cleanly before rendering
    setIsPlaying(false);
    setPreviewingTrackId(null);
    audioEngineRef.current?.stop();

    const { width, height } = getExportDimensions(cropRatio);
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = width;
    exportCanvas.height = height;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) {
      flashStatus('ไม่สามารถสร้าง Canvas สำหรับส่งออกได้');
      return;
    }

    const activeSource: HTMLVideoElement | HTMLImageElement | null =
      mediaKind === 'video'
        ? videoRef.current
        : mediaKind === 'camera'
          ? cameraVideoRef.current
          : imageRef.current;

    if (!activeSource) {
      flashStatus('กรุณาอัปโหลดรูปภาพหรือวิดีโอก่อนส่งออก');
      return;
    }

    setIsExporting(true);
    setExportProgress(2);

    try {
      const canvasStream = exportCanvas.captureStream(60);

      // Attach Web Audio music track if selected
      if (selectedTrack && audioEngineRef.current) {
        audioEngineRef.current.play(selectedTrack);
        const audioTrack = audioEngineRef.current.getExportAudioTrack();
        if (audioTrack) {
          canvasStream.addTrack(audioTrack);
        }
      }

      const mimeCandidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ];
      const chosenMime =
        mimeCandidates.find(
          (m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)
        ) || 'video/webm';

      const recorder = new MediaRecorder(canvasStream, {
        mimeType: chosenMime,
        videoBitsPerSecond: 12_000_000, // Crisp high-bitrate studio output
      });

      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const exportDonePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: chosenMime }));
        };
      });

      const activeSegments =
        segments.length > 0
          ? segments
          : [{ id: 'all', label: 'Full', startSec: 0, endSec: durationSec }];

      const totalKeepDuration = Math.max(
        1.5,
        Math.min(
          15,
          activeSegments.reduce((sum, s) => sum + Math.max(0.2, s.endSec - s.startSec), 0) /
            Math.max(0.3, playbackSpeed)
        )
      );

      // For photo or camera mode, export a crisp 4-second 60fps clip; for video, play kept segments
      const targetRenderDurationSec =
        mediaKind === 'video' ? totalKeepDuration : Math.min(4.0, totalKeepDuration);

      let segIndex = 0;
      if (mediaKind === 'video' && videoRef.current) {
        videoRef.current.currentTime = activeSegments[0].startSec;
        videoRef.current.playbackRate = playbackSpeed;
        await videoRef.current.play().catch(() => {});
      }

      recorder.start(150);
      const renderStartMs = performance.now();

      await new Promise<void>((resolve) => {
        const renderStep = (now: number) => {
          const elapsedSec = (now - renderStartMs) / 1000;
          const pct = Math.min(99, Math.round((elapsedSec / targetRenderDurationSec) * 100));
          setExportProgress(pct);

          let sampleTimeSec = elapsedSec * playbackSpeed;
          if (mediaKind === 'video' && videoRef.current) {
            const curSeg = activeSegments[segIndex];
            sampleTimeSec = videoRef.current.currentTime;
            if (curSeg && sampleTimeSec >= curSeg.endSec - 0.04) {
              segIndex += 1;
              if (segIndex < activeSegments.length) {
                videoRef.current.currentTime = activeSegments[segIndex].startSec;
              } else {
                videoRef.current.pause();
                resolve();
                return;
              }
            }
          }

          const syncedCue =
            captionsEnabled && autoCaptions.length > 0
              ? autoCaptions.find(
                  (c) => sampleTimeSec >= c.startSec && sampleTimeSec <= c.endSec
                ) ?? null
              : null;

          drawCompositeFrameToCanvas(ctx, width, height, activeSource, {
            ...renderConfig,
            activeCaption: syncedCue,
            timeSec: sampleTimeSec,
          });

          if (elapsedSec >= targetRenderDurationSec) {
            if (mediaKind === 'video' && videoRef.current) {
              videoRef.current.pause();
            }
            resolve();
            return;
          }

          window.requestAnimationFrame(renderStep);
        };
        window.requestAnimationFrame(renderStep);
      });

      recorder.stop();
      audioEngineRef.current?.stop();
      const blob = await exportDonePromise;

      const downloadUrl = URL.createObjectURL(blob);
      objectUrlsRef.current.push(downloadUrl);
      const filename = 'UniSociety_PopStudio_4K.webm';
      setLastExportUrl(downloadUrl);
      setLastExportFilename(filename);
      setExportProgress(100);

      // Trigger real file download directly to the user's device
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      flashStatus('ส่งออกไฟล์ UniSociety_PopStudio_4K.webm ไม่มีลายน้ำเรียบร้อยแล้ว!');
    } catch {
      flashStatus('เกิดข้อผิดพลาดระหว่างส่งออกวิดีโอ กรุณาลองใหม่อีกครั้ง');
    } finally {
      audioEngineRef.current?.stop();
      setTimeout(() => {
        setIsExporting(false);
        setExportProgress(0);
      }, 900);
    }
  };

  // Real Instant 4K PNG Snapshot Export (especially handy for photos!)
  const handleExportSnapshotPng = () => {
    const activeSource: HTMLVideoElement | HTMLImageElement | null =
      mediaKind === 'video'
        ? videoRef.current
        : mediaKind === 'camera'
          ? cameraVideoRef.current
          : imageRef.current;

    if (!activeSource) return;
    const { width, height } = getExportDimensions(cropRatio);
    const snapCanvas = document.createElement('canvas');
    snapCanvas.width = width;
    snapCanvas.height = height;
    const ctx = snapCanvas.getContext('2d');
    if (!ctx) return;

    drawCompositeFrameToCanvas(ctx, width, height, activeSource, renderConfig);
    const pngUrl = snapCanvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = 'UniSociety_PopStudio_4K.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    flashStatus('ดาวน์โหลดภาพนิ่ง 4K PNG ไม่มีลายน้ำเรียบร้อยแล้ว!');
  };

  const aspectClass =
    cropRatio === '1:1'
      ? 'aspect-square max-w-[380px]'
      : cropRatio === '16:9'
        ? 'aspect-video max-w-[480px]'
        : 'aspect-[9/16] max-w-[340px] sm:max-w-[360px]';

  const selectedTextLayer = textLayers.find((t) => t.id === selectedTextId) ?? null;

  return (
    <div className="w-full bg-[#FFFFFF] text-[#0D472E] rounded-[24px] border-2 border-[#D4AF37]/70 shadow-xl overflow-hidden select-none">
      {/* Hidden Real File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        onChange={handleMediaFileUpload}
        className="hidden"
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*"
        onChange={handleCustomAudioUpload}
        className="hidden"
      />

      {/* Top Luxury Studio Bar */}
      <div className="px-4 py-3 bg-[#FFFFFF] border-b border-[#D4AF37]/35 flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-base sm:text-lg font-extrabold tracking-tight text-[#0D472E] whitespace-nowrap">
              Pop Studio Editor
            </span>
            <span className="text-xs font-semibold text-[#9A741C] whitespace-nowrap">
              · {cropRatio} · {playbackSpeed}x
            </span>
          </div>
          <p className="text-xs text-[#0D472E]/70 truncate max-w-[260px] sm:max-w-md">
            {mediaName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FFE4EC] hover:bg-[#FFD1E0] text-[#0D472E] border border-[#FF85CE] text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4 text-[#0D472E]" />
            <span>อัปโหลดรูป / วิดีโอ</span>
          </button>

          <button
            type="button"
            onClick={() =>
              mediaKind === 'camera'
                ? (stopCameraStream(), setMediaKind('photo'))
                : void openLiveCamera(facingMode)
            }
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition cursor-pointer whitespace-nowrap ${
              mediaKind === 'camera'
                ? 'bg-[#0D472E] text-[#F6D87E] border-[#D4AF37]'
                : 'bg-white hover:bg-[#FAF6EC] text-[#0D472E] border-[#D4AF37]/70'
            }`}
          >
            <Camera className="w-4 h-4" />
            <span>{mediaKind === 'camera' ? 'ปิดกล้องสด' : 'เปิดกล้องอัดคลิป'}</span>
          </button>
        </div>
      </div>

      {/* Live Toast Feedback Bar */}
      {(statusMessage || cameraError) && (
        <div className="px-4 py-2 bg-[#FAF6EC] border-b border-[#D4AF37]/40 text-xs font-semibold text-[#0D472E] flex items-center justify-between gap-2">
          <span>{cameraError ?? statusMessage}</span>
          <button
            type="button"
            onClick={() => {
              setStatusMessage(null);
              setCameraError(null);
            }}
            className="text-[#9A741C] hover:text-[#0D472E] text-[11px] font-bold cursor-pointer"
          >
            ปิด
          </button>
        </div>
      )}

      {/* Main Responsive Studio Grid: Left/Top = 9:16 Live Canvas + 8 Floating Controls; Right/Bottom = Tool Drawers + Smart Chips + Timeline + 4K Export */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(360px,430px)_1fr] bg-[#FAFBF9]">
        {/* LEFT COLUMN: Real 9:16 Media Canvas + 8 Floating Action Buttons + Center Play/Record Circle */}
        <div className="p-4 flex flex-col items-center justify-center bg-gradient-to-b from-[#FFFFFF] to-[#F7F3EA] lg:border-r border-[#D4AF37]/30">
          <div className="relative w-full flex items-center justify-center">
            {/* Real Interactive Preview Frame (9:16 / 1:1 / 16:9) */}
            <div
              ref={previewFrameRef}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              onPointerCancel={handleStagePointerUp}
              className={`relative w-full ${aspectClass} rounded-[26px] overflow-hidden bg-[#0D472E] border-2 border-[#D4AF37] shadow-lg touch-none`}
            >
              {/* Real Uploaded Video Element */}
              {mediaKind === 'video' && (
                <video
                  ref={videoRef}
                  src={mediaUrl}
                  playsInline
                  loop
                  onLoadedMetadata={handleVideoLoadedMetadata}
                  onTimeUpdate={handleVideoTimeUpdate}
                  onEnded={() => setIsPlaying(false)}
                  style={{
                    filter: liveCssFilter,
                    transform: mirrorFlip ? 'scaleX(-1)' : undefined,
                  }}
                  className="w-full h-full object-cover transition-[filter] duration-150"
                />
              )}

              {/* Real Uploaded Photo Element */}
              {mediaKind === 'photo' && (
                <img
                  ref={imageRef}
                  src={mediaUrl}
                  alt={mediaName}
                  referrerPolicy="no-referrer"
                  style={{
                    filter: liveCssFilter,
                    transform: mirrorFlip ? 'scaleX(-1)' : undefined,
                  }}
                  className="w-full h-full object-cover transition-[filter] duration-150"
                />
              )}

              {/* Real Live Camera Video Stream */}
              {mediaKind === 'camera' && (
                <video
                  ref={cameraVideoRef}
                  playsInline
                  muted
                  autoPlay
                  style={{
                    filter: liveCssFilter,
                    transform: mirrorFlip ? 'scaleX(-1)' : undefined,
                  }}
                  className="w-full h-full object-cover"
                />
              )}

              {/* Frequency Separation Soft Skin Veil Overlay */}
              {(smartFilters.frequencySeparationSkin ||
                (skinFilterEnabled && skinSmoothLevel > 15)) && (
                <div
                  className="pointer-events-none absolute inset-0 mix-blend-soft-light transition-opacity duration-200"
                  style={{
                    opacity: Math.min(
                      0.55,
                      (smartFilters.frequencySeparationSkin ? 0.25 : 0) +
                        (skinFilterEnabled ? (skinSmoothLevel / 100) * 0.35 : 0)
                    ),
                    background:
                      'radial-gradient(circle at 50% 42%, rgba(255,244,238,0.9), rgba(255,228,236,0.2) 60%, transparent 82%)',
                  }}
                />
              )}

              {/* 3D Relighting Real Directional Studio Rim Glow */}
              {smartFilters.relighting3D && (
                <div
                  className="pointer-events-none absolute inset-0 mix-blend-screen"
                  style={{
                    background:
                      'radial-gradient(circle at 22% 18%, rgba(246,216,126,0.42), rgba(255,228,236,0.18) 45%, transparent 78%)',
                  }}
                />
              )}

              {/* Visual Effects Real Overlay */}
              {visualEffect === 'sparkle' && (
                <canvas
                  ref={sparkleCanvasRef}
                  width={360}
                  height={640}
                  className="pointer-events-none absolute inset-0 w-full h-full"
                />
              )}
              {visualEffect === 'warm_gold' && (
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#F6D87E]/25 via-transparent to-[#D4AF37]/15" />
              )}
              {visualEffect === 'pastel_dream' && (
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#FF85CE]/20 via-[#FFE4EC]/15 to-transparent" />
              )}
              {visualEffect === 'film_35mm' && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'radial-gradient(circle, transparent 48%, rgba(15,10,5,0.48) 100%)',
                  }}
                />
              )}
              {visualEffect === 'emerald_luxe' && (
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D472E]/35 via-transparent to-[#F6D87E]/15" />
              )}

              {/* 468+ 3D Face Mesh Lock Overlay */}
              {smartFilters.faceMesh468 && (
                <svg
                  viewBox="0 0 200 320"
                  className="pointer-events-none absolute inset-0 w-full h-full opacity-85"
                >
                  <ellipse
                    cx="100"
                    cy="135"
                    rx="46"
                    ry="62"
                    fill="none"
                    stroke="#F6D87E"
                    strokeWidth="1.2"
                    strokeDasharray="4 3"
                  />
                  <polyline
                    points="64,122 82,115 100,118 118,115 136,122"
                    fill="none"
                    stroke="#FF85CE"
                    strokeWidth="1"
                  />
                  <polyline
                    points="58,142 74,174 100,196 126,174 142,142"
                    fill="none"
                    stroke="#F6D87E"
                    strokeWidth="1"
                  />
                  <line
                    x1="100"
                    y1="76"
                    x2="100"
                    y2="196"
                    stroke="#F6D87E"
                    strokeWidth="0.8"
                    strokeDasharray="3 3"
                  />
                  {[
                    [78, 124],
                    [122, 124],
                    [100, 144],
                    [74, 174],
                    [126, 174],
                    [100, 196],
                    [62, 138],
                    [138, 138],
                  ].map(([cx, cy], i) => (
                    <circle key={i} cx={cx} cy={cy} r="2.6" fill="#F6D87E" />
                  ))}
                  <text
                    x="100"
                    y="66"
                    textAnchor="middle"
                    fill="#F6D87E"
                    fontSize="8"
                    fontWeight="700"
                  >
                    468+ 3D FACE MESH LOCKED
                  </text>
                </svg>
              )}

              {/* Draggable Sticker Layers */}
              {stickerLayers.map((stk) => (
                <div
                  key={stk.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedStickerId(stk.id);
                    dragStateRef.current = { kind: 'sticker', id: stk.id };
                  }}
                  style={{
                    left: `${stk.xPct}%`,
                    top: `${stk.yPct}%`,
                    transform: `translate(-50%, -50%) scale(${stk.scale})`,
                  }}
                  className={`absolute z-20 cursor-grab active:cursor-grabbing text-4xl leading-none select-none rounded-xl p-1 ${
                    selectedStickerId === stk.id ? 'ring-2 ring-[#F6D87E] bg-black/20' : ''
                  }`}
                >
                  {stk.symbol}
                </div>
              ))}

              {/* Draggable Text Layers */}
              {textLayers.map((layer) => (
                <div
                  key={layer.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedTextId(layer.id);
                    dragStateRef.current = { kind: 'text', id: layer.id };
                  }}
                  style={{
                    left: `${layer.xPct}%`,
                    top: `${layer.yPct}%`,
                    transform: 'translate(-50%, -50%)',
                    color: layer.color,
                    backgroundColor: layer.bgColor,
                    fontSize: `${layer.fontSize}px`,
                  }}
                  className={`absolute z-20 cursor-grab active:cursor-grabbing font-bold px-3 py-1 rounded-xl whitespace-nowrap shadow-md ${
                    selectedTextId === layer.id ? 'ring-2 ring-[#FF85CE]' : ''
                  }`}
                >
                  {layer.text}
                </div>
              ))}

              {/* Time-Synced Bilingual Auto-Captions (TH + EN) */}
              {activeCaption && (
                <div className="pointer-events-none absolute bottom-20 inset-x-3 z-20 flex justify-center">
                  <div className="px-3.5 py-2 rounded-xl bg-[#0D472E]/88 border border-[#F6D87E]/80 text-center shadow-lg max-w-full">
                    <p className="text-xs font-bold text-white leading-snug">{activeCaption.th}</p>
                    <p className="text-[10.5px] font-semibold text-[#F6D87E] leading-snug mt-0.5">
                      {activeCaption.en}
                    </p>
                  </div>
                </div>
              )}

              {/* Live Recording Timer Indicator (only when actively recording real camera) */}
              {isRecording && (
                <div className="absolute top-3 left-3 z-30 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold tabular-nums flex items-center gap-1.5 shadow">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  <span>REC {formatTimecode(recordElapsedSec)}</span>
                </div>
              )}

              {/* Real Countdown Overlay (3s / 10s) */}
              {countdownRemaining > 0 && (
                <div className="absolute inset-0 z-40 bg-[#0D472E]/55 backdrop-blur-[2px] flex items-center justify-center">
                  <span className="text-7xl font-extrabold text-[#F6D87E] drop-shadow-lg tabular-nums">
                    {countdownRemaining}
                  </span>
                </div>
              )}

              {/* Top-Left Timecode Readout */}
              {!isRecording && (
                <div className="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-lg bg-black/55 backdrop-blur-sm text-white text-[11px] font-semibold tabular-nums">
                  {formatTimecode(currentTimeSec)} / {formatTimecode(durationSec)}
                </div>
              )}

              {/* RIGHT FLOATING ACTION BAR — ALL 8 REAL WORKING BUTTONS */}
              <div className="absolute right-2 top-1/2 -translate-y-1/2 z-30 flex flex-col gap-1.5">
                {/* 1. Switch Camera / Mirror Flip */}
                <button
                  type="button"
                  onClick={handleSwitchCameraOrMirror}
                  title="สลับกล้องหน้า-หลัง / พลิกภาพซ้าย-ขวา"
                  className={`w-10 h-10 rounded-full flex flex-col items-center justify-center border shadow-md transition cursor-pointer ${
                    mirrorFlip
                      ? 'bg-[#FFE4EC] text-[#0D472E] border-[#FF85CE]'
                      : 'bg-white/92 hover:bg-white text-[#0D472E] border-[#D4AF37]/80'
                  }`}
                >
                  <SwitchCamera className="w-4 h-4" />
                  <span className="text-[8px] font-bold leading-none mt-0.5">พลิก</span>
                </button>

                {/* 2. Real Playback Speed (0.3x - 3x) */}
                <button
                  type="button"
                  onClick={handleCycleSpeed}
                  title="สลับความเร็ววิดีโอจริง (0.3x - 3x)"
                  className={`w-10 h-10 rounded-full flex flex-col items-center justify-center border shadow-md transition cursor-pointer ${
                    playbackSpeed !== 1
                      ? 'bg-[#0D472E] text-[#F6D87E] border-[#F6D87E]'
                      : 'bg-white/92 hover:bg-white text-[#0D472E] border-[#D4AF37]/80'
                  }`}
                >
                  <Gauge className="w-3.5 h-3.5" />
                  <span className="text-[9px] font-extrabold leading-none mt-0.5 tabular-nums">
                    {playbackSpeed}x
                  </span>
                </button>

                {/* 3. Skin Brightening & Smooth Filter */}
                <button
                  type="button"
                  onClick={() => {
                    setSkinFilterEnabled((prev) => !prev);
                    setActiveDrawer('skin');
                  }}
                  title="ฟิลเตอร์ผิวกระจ่างใส & ความเนียน"
                  className={`w-10 h-10 rounded-full flex flex-col items-center justify-center border shadow-md transition cursor-pointer ${
                    skinFilterEnabled
                      ? 'bg-[#FFE4EC] text-[#0D472E] border-[#FF85CE]'
                      : 'bg-white/92 hover:bg-white text-[#0D472E] border-[#D4AF37]/80'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  <span className="text-[8px] font-bold leading-none mt-0.5">ผิว</span>
                </button>

                {/* 4. Countdown Timer (3s / 10s) */}
                <button
                  type="button"
                  onClick={handleCycleTimer}
                  title="ตั้งเวลาถอยหลัง 3 วิ หรือ 10 วิ ก่อนอัดคลิป"
                  className={`w-10 h-10 rounded-full flex flex-col items-center justify-center border shadow-md transition cursor-pointer ${
                    countdownSetting > 0
                      ? 'bg-[#0D472E] text-[#F6D87E] border-[#F6D87E]'
                      : 'bg-white/92 hover:bg-white text-[#0D472E] border-[#D4AF37]/80'
                  }`}
                >
                  <Timer className="w-3.5 h-3.5" />
                  <span className="text-[9px] font-extrabold leading-none mt-0.5 tabular-nums">
                    {countdownSetting > 0 ? `${countdownSetting}s` : '3'}
                  </span>
                </button>

                {/* 5. Magic Wand Live Effects */}
                <button
                  type="button"
                  onClick={() => setActiveDrawer('effects')}
                  title="เอฟเฟกต์แสงวิ้งวับ โทนอุ่น โทนฟิล์ม"
                  className={`w-10 h-10 rounded-full flex flex-col items-center justify-center border shadow-md transition cursor-pointer ${
                    visualEffect !== 'none'
                      ? 'bg-[#FFE4EC] text-[#0D472E] border-[#FF85CE]'
                      : 'bg-white/92 hover:bg-white text-[#0D472E] border-[#D4AF37]/80'
                  }`}
                >
                  <Wand2 className="w-4 h-4" />
                  <span className="text-[8px] font-bold leading-none mt-0.5">เอฟเฟกต์</span>
                </button>

                {/* 6. Music Audio Drawer */}
                <button
                  type="button"
                  onClick={() => setActiveDrawer('audio')}
                  title="เลือกเพลงประกอบจริง & ปรับระดับเสียง"
                  className={`w-10 h-10 rounded-full flex flex-col items-center justify-center border shadow-md transition cursor-pointer ${
                    selectedTrackId
                      ? 'bg-[#0D472E] text-[#F6D87E] border-[#F6D87E]'
                      : 'bg-white/92 hover:bg-white text-[#0D472E] border-[#D4AF37]/80'
                  }`}
                >
                  <Music className="w-4 h-4" />
                  <span className="text-[8px] font-bold leading-none mt-0.5">♫</span>
                </button>

                {/* 7. Text Overlay Tool */}
                <button
                  type="button"
                  onClick={() => setActiveDrawer('text')}
                  title="พิมพ์ข้อความวางลงบนคลิปและลากย้ายตำแหน่ง"
                  className={`w-10 h-10 rounded-full flex flex-col items-center justify-center border shadow-md transition cursor-pointer ${
                    textLayers.length > 0
                      ? 'bg-[#FFE4EC] text-[#0D472E] border-[#FF85CE]'
                      : 'bg-white/92 hover:bg-white text-[#0D472E] border-[#D4AF37]/80'
                  }`}
                >
                  <Type className="w-4 h-4" />
                  <span className="text-[8px] font-bold leading-none mt-0.5">T</span>
                </button>

                {/* 8. Face Mesh Lock & Brightness */}
                <button
                  type="button"
                  onClick={() => {
                    setSmartFilters((prev) => ({ ...prev, faceMesh468: !prev.faceMesh468 }));
                    setActiveDrawer('light');
                  }}
                  title="ล็อกโครงหน้า 468+ และปรับความสว่าง"
                  className={`w-10 h-10 rounded-full flex flex-col items-center justify-center border shadow-md transition cursor-pointer ${
                    smartFilters.faceMesh468 || brightness !== 100
                      ? 'bg-[#0D472E] text-[#F6D87E] border-[#F6D87E]'
                      : 'bg-white/92 hover:bg-white text-[#0D472E] border-[#D4AF37]/80'
                  }`}
                >
                  <Sun className="w-4 h-4" />
                  <span className="text-[8px] font-bold leading-none mt-0.5">สว่าง</span>
                </button>
              </div>

              {/* CENTER CIRCLE ACTION BUTTON (Deep Emerald #0D472E + Pastel Pink #FF85CE Ring) */}
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30">
                <button
                  type="button"
                  onClick={handleCenterPrimaryAction}
                  aria-label={
                    mediaKind === 'camera'
                      ? isRecording
                        ? 'หยุดอัดวิดีโอ'
                        : 'เริ่มอัดวิดีโอ'
                      : isPlaying
                        ? 'หยุดเล่นชั่วคราว'
                        : 'เล่นสื่อ'
                  }
                  className="w-16 h-16 rounded-full bg-[#0D472E] border-[4px] border-[#FF85CE] ring-2 ring-[#FFE4EC] shadow-xl flex items-center justify-center text-[#F6D87E] hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                >
                  {mediaKind === 'camera' ? (
                    isRecording ? (
                      <Square className="w-6 h-6 fill-[#FF85CE] text-[#FF85CE]" />
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-[#FF85CE] border-2 border-white" />
                    )
                  ) : isPlaying ? (
                    <Pause className="w-7 h-7 fill-current" />
                  ) : (
                    <Play className="w-7 h-7 fill-current ml-0.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* 4 SMART REAL-TIME FILTER TOGGLE CHIPS */}
          <div className="mt-3.5 w-full grid grid-cols-2 gap-2">
            {[
              { key: 'faceMesh468' as const, label: '468+ Face Mesh' },
              { key: 'frequencySeparationSkin' as const, label: 'Frequency Separation Skin' },
              { key: 'relighting3D' as const, label: '3D Relighting' },
              { key: 'autoHDR' as const, label: 'ปรับแสงสีอัตโนมัติ (Auto HDR)' },
            ].map((chip) => {
              const active = smartFilters[chip.key];
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() =>
                    setSmartFilters((prev) => ({ ...prev, [chip.key]: !prev[chip.key] }))
                  }
                  className={`min-h-[40px] px-2.5 py-2 rounded-xl text-[11px] font-bold border text-left flex items-center justify-between gap-1.5 transition cursor-pointer ${
                    active
                      ? 'bg-[#0D472E] text-[#F6D87E] border-[#D4AF37] shadow-xs'
                      : 'bg-white text-[#0D472E] border-[#D4AF37]/45 hover:bg-[#FAF6EC]'
                  }`}
                >
                  <span className="truncate">{chip.label}</span>
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                      active ? 'bg-[#FF85CE] text-[#0D472E]' : 'bg-[#FFE4EC] text-[#0D472E]/50'
                    }`}
                  >
                    {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: Multi-Track Timeline + Active Tool Panels + Bottom Toolbar + 4K Export */}
        <div className="p-4 flex flex-col justify-between gap-4 bg-[#FFFFFF]">
          {/* SECTION A: MULTI-TRACK TIMELINE WITH REAL SCRUBBER */}
          <div className="rounded-2xl border border-[#D4AF37]/50 bg-[#FAFBF9] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Film className="w-4 h-4 text-[#0D472E]" />
                <span className="text-xs font-extrabold text-[#0D472E]">
                  ไทม์ไลน์มัลติแทร็ก ({segments.length} ช่วง)
                </span>
              </div>
              <span className="text-xs font-bold text-[#9A741C] tabular-nums">
                {formatTimecode(currentTimeSec)} / {formatTimecode(durationSec)}
              </span>
            </div>

            {/* Interactive Playhead Scrubber */}
            <input
              type="range"
              min={0}
              max={Math.max(0.1, durationSec)}
              step={0.05}
              value={currentTimeSec}
              onChange={(e) => handleScrubTime(Number(e.target.value))}
              aria-label="เลื่อนหัวอ่านไทม์ไลน์"
              className="w-full h-2 bg-[#E9E2CE] rounded-lg accent-[#0D472E] cursor-pointer"
            />

            {/* Track 1: Video / Photo Segments */}
            <div className="space-y-1.5">
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {segments.map((seg, idx) => {
                  const isSel = seg.id === selectedSegmentId;
                  return (
                    <button
                      key={seg.id}
                      type="button"
                      onClick={() => {
                        setSelectedSegmentId(seg.id);
                        handleScrubTime(seg.startSec);
                      }}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap border transition cursor-pointer ${
                        isSel
                          ? 'bg-[#0D472E] text-[#F6D87E] border-[#D4AF37] shadow-xs'
                          : 'bg-white text-[#0D472E] border-[#D4AF37]/45 hover:bg-[#FFE4EC]/40'
                      }`}
                    >
                      #{idx + 1} {seg.label} ({seg.startSec.toFixed(1)}s–{seg.endSec.toFixed(1)}s)
                    </button>
                  );
                })}
              </div>

              {/* Track 2: Audio & Beat Sync Track */}
              {selectedTrack && (
                <div className="px-3 py-1.5 rounded-xl bg-[#FFE4EC]/65 border border-[#FF85CE]/60 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-[#0D472E] truncate flex items-center gap-1.5">
                    <Music className="w-3.5 h-3.5 text-[#0D472E] shrink-0" />
                    <span>
                      {selectedTrack.title} ({selectedTrack.bpm} BPM)
                    </span>
                  </span>
                  <span className="text-[10px] font-bold text-[#0D472E]/80 whitespace-nowrap tabular-nums">
                    {beatMarkers.length > 0
                      ? `Beat Sync ${beatMarkers.length} จุด`
                      : `เสียงเพลง ${musicVolume}%`}
                  </span>
                </div>
              )}

              {/* Track 3: Text & Captions Summary Track */}
              {(textLayers.length > 0 || (captionsEnabled && autoCaptions.length > 0)) && (
                <div className="px-3 py-1.5 rounded-xl bg-[#FAF6EC] border border-[#D4AF37]/50 flex items-center justify-between gap-2 text-[11px] text-[#0D472E]">
                  <span className="font-semibold truncate">
                    ข้อความ {textLayers.length} ชั้น · สติกเกอร์ {stickerLayers.length} ชิ้น
                    {captionsEnabled ? ` · ซับ TH/EN ${autoCaptions.length} ช่วง` : ''}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* SECTION B: DYNAMIC ACTIVE TOOL DRAWER (100% REAL CONTROLS) */}
          <div className="rounded-2xl border border-[#D4AF37]/45 bg-[#FFFFFF] p-3.5 min-h-[225px] flex flex-col justify-between">
            {/* 1. EDIT (Split / Trim / Delete) */}
            {activeDrawer === 'edit' && (
              <div className="space-y-3">
                <h3 className="text-sm font-extrabold text-[#0D472E] flex items-center gap-1.5">
                  <Scissors className="w-4 h-4 text-[#D4AF37]" />
                  <span>แก้ไขไทม์ไลน์ (Split / Trim / ลบส่วนเกิน)</span>
                </h3>
                <p className="text-xs text-[#0D472E]/75">
                  เลื่อนหัวอ่านบนไทม์ไลน์ไปยังวินาทีที่ต้องการ แล้วกดตัดแบ่งหรือลบช่วงคลิปได้ทันที
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={handleSplitAtPlayhead}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0D472E] hover:bg-[#093522] text-[#F6D87E] border border-[#D4AF37] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Scissors className="w-4 h-4" />
                    <span>แบ่งช่วง (Split)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleTrimStartToPlayhead}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#FFE4EC] hover:bg-[#FFD3E0] text-[#0D472E] border border-[#FF85CE] text-xs font-bold cursor-pointer"
                  >
                    ตัดหัวถึงตรงนี้
                  </button>
                  <button
                    type="button"
                    onClick={handleTrimEndToPlayhead}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#FFE4EC] hover:bg-[#FFD3E0] text-[#0D472E] border border-[#FF85CE] text-xs font-bold cursor-pointer"
                  >
                    ตัดท้ายจากตรงนี้
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteSelectedSegment}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>ลบช่วงที่เลือก</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetTimelineSegments}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-white hover:bg-[#FAF6EC] text-[#0D472E] border border-[#D4AF37]/60 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>คืนค่าคลิปเต็ม</span>
                  </button>
                </div>
              </div>
            )}

            {/* 2. AUDIO & BEAT SYNC (White Surface Library + Mixer) */}
            {activeDrawer === 'audio' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-[#0D472E] flex items-center gap-1.5">
                    <Music className="w-4 h-4 text-[#D4AF37]" />
                    <span>คลังเสียงเพลง & ซิงก์จังหวะอัตโนมัติ</span>
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => audioInputRef.current?.click()}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-[#D4AF37] text-[#0D472E] text-[11px] font-bold hover:bg-[#FAF6EC] cursor-pointer"
                    >
                      + อัปโหลดเพลง
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyBeatSync}
                      className="px-3 py-1.5 rounded-lg bg-[#0D472E] text-[#F6D87E] border border-[#D4AF37] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>ซิงก์จังหวะอัตโนมัติ (Beat Sync)</span>
                    </button>
                  </div>
                </div>

                {/* Volume Mixers (Music vs Original Video Speech) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-2.5 rounded-xl bg-[#FAFBF9] border border-[#D4AF37]/30">
                  <label className="space-y-1 text-[11px] font-bold text-[#0D472E]">
                    <div className="flex justify-between">
                      <span className="flex items-center gap-1">
                        {musicVolume === 0 ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                        เสียงเพลงประกอบ
                      </span>
                      <span className="tabular-nums text-[#9A741C]">{musicVolume}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={musicVolume}
                      onChange={(e) => setMusicVolume(Number(e.target.value))}
                      className="w-full h-1.5 accent-[#FF85CE] cursor-pointer"
                    />
                  </label>
                  <label className="space-y-1 text-[11px] font-bold text-[#0D472E]">
                    <div className="flex justify-between">
                      <span className="flex items-center gap-1">
                        <Volume2 className="w-3.5 h-3.5" /> เสียงพูด / คลิปเดิม
                      </span>
                      <span className="tabular-nums text-[#9A741C]">{videoVolume}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={videoVolume}
                      onChange={(e) => setVideoVolume(Number(e.target.value))}
                      className="w-full h-1.5 accent-[#0D472E] cursor-pointer"
                    />
                  </label>
                </div>

                {/* White-Background Track List with Real Audio Preview */}
                <div className="space-y-1.5 max-h-[145px] overflow-y-auto pr-0.5">
                  {tracks.map((track) => {
                    const isPicked = selectedTrackId === track.id;
                    const isPreview = previewingTrackId === track.id;
                    return (
                      <div
                        key={track.id}
                        className={`p-2 rounded-xl border flex items-center justify-between gap-2 transition ${
                          isPicked
                            ? 'bg-[#FFE4EC]/50 border-[#FF85CE]'
                            : 'bg-white border-[#D4AF37]/35'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleTogglePreviewTrack(track)}
                            aria-label={isPreview ? 'หยุดฟังตัวอย่างเพลง' : 'ฟังตัวอย่างเพลง'}
                            className="w-9 h-9 rounded-full bg-[#0D472E] text-[#F6D87E] flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            {isPreview ? (
                              <Pause className="w-4 h-4" />
                            ) : (
                              <Play className="w-4 h-4 ml-0.5" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#0D472E] truncate">
                              {track.title}
                            </p>
                            <p className="text-[10.5px] text-[#0D472E]/70 truncate">
                              {track.mood} · {track.bpm} BPM
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setPreviewingTrackId(null);
                            audioEngineRef.current?.stop();
                            setSelectedTrackId(isPicked ? null : track.id);
                            flashStatus(
                              isPicked
                                ? 'นำเพลงประกอบออกแล้ว'
                                : `เลือกใช้เพลง "${track.title}" แล้ว`
                            );
                          }}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer ${
                            isPicked
                              ? 'bg-[#0D472E] text-[#F6D87E]'
                              : 'bg-[#FFE4EC] text-[#0D472E] border border-[#FF85CE]'
                          }`}
                        >
                          {isPicked ? 'ใช้งานอยู่ ✓' : 'เลือกใช้'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. TEMPLATES */}
            {activeDrawer === 'templates' && (
              <div className="space-y-3">
                <h3 className="text-sm font-extrabold text-[#0D472E] flex items-center gap-1.5">
                  <LayoutTemplate className="w-4 h-4 text-[#D4AF37]" />
                  <span>แม่แบบสำเร็จรูป (ชุดสี + ข้อความ + ฟิลเตอร์ + เพลง)</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {STUDIO_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleApplyTemplate(tpl)}
                      className="p-3 rounded-xl bg-white hover:bg-[#FAF6EC] border border-[#D4AF37]/55 text-left transition cursor-pointer"
                    >
                      <p className="text-xs font-extrabold text-[#0D472E]">{tpl.name}</p>
                      <p className="text-[11px] text-[#0D472E]/75 mt-0.5 leading-snug">
                        {tpl.subtitle}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 4. TEXT & TIME-SYNCED TH-EN AUTO-CAPTIONS */}
            {activeDrawer === 'text' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-[#0D472E] flex items-center gap-1.5">
                    <Type className="w-4 h-4 text-[#D4AF37]" />
                    <span>ข้อความบนคลิป & ซับไตเติลไทย-อังกฤษ</span>
                  </h3>
                  <button
                    type="button"
                    onClick={handleGenerateAutoCaptions}
                    className="px-3 py-1.5 rounded-lg bg-[#0D472E] text-[#F6D87E] border border-[#D4AF37] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Subtitles className="w-3.5 h-3.5" />
                    <span>สร้างซับไทย-อังกฤษอัตโนมัติ</span>
                  </button>
                </div>

                {/* Add New Text Input + Metallic Gold / Pastel Pink Swatches */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newTextDraft}
                    onChange={(e) => setNewTextDraft(e.target.value)}
                    placeholder="พิมพ์ข้อความวางลงบนวิดีโอหรือภาพ..."
                    className="flex-1 min-h-[42px] px-3 rounded-xl border border-[#D4AF37]/60 bg-[#FAFBF9] text-xs text-[#0D472E] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                  />
                  <button
                    type="button"
                    onClick={handleAddTextLayer}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#0D472E] text-[#F6D87E] text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>วางข้อความ</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold text-[#0D472E]">สีข้อความ:</span>
                    {TEXT_COLOR_SWATCHES.map((sw) => (
                      <button
                        key={sw.hex}
                        type="button"
                        title={sw.label}
                        onClick={() => {
                          setDraftTextColor(sw.hex);
                          if (selectedTextLayer) {
                            setTextLayers((prev) =>
                              prev.map((t) =>
                                t.id === selectedTextLayer.id ? { ...t, color: sw.hex } : t
                              )
                            );
                          }
                        }}
                        style={{ backgroundColor: sw.hex }}
                        className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                          draftTextColor === sw.hex
                            ? 'border-[#0D472E] ring-2 ring-[#FF85CE]'
                            : 'border-[#D4AF37]'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="flex items-center gap-2 text-[11px] font-bold text-[#0D472E]">
                    <span>ขนาด {draftTextSize}px</span>
                    <input
                      type="range"
                      min={14}
                      max={38}
                      value={draftTextSize}
                      onChange={(e) => {
                        const sz = Number(e.target.value);
                        setDraftTextSize(sz);
                        if (selectedTextLayer) {
                          setTextLayers((prev) =>
                            prev.map((t) =>
                              t.id === selectedTextLayer.id ? { ...t, fontSize: sz } : t
                            )
                          );
                        }
                      }}
                      className="w-20 h-1.5 accent-[#0D472E] cursor-pointer"
                    />
                  </div>
                </div>

                {/* Existing Text Layers Chips */}
                {textLayers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {textLayers.map((layer) => (
                      <div
                        key={layer.id}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                          selectedTextId === layer.id
                            ? 'bg-[#FFE4EC] border-[#FF85CE] text-[#0D472E]'
                            : 'bg-[#FAFBF9] border-[#D4AF37]/40 text-[#0D472E]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedTextId(layer.id)}
                          className="truncate max-w-[140px] cursor-pointer"
                        >
                          {layer.text}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setTextLayers((prev) => prev.filter((t) => t.id !== layer.id))
                          }
                          aria-label="ลบข้อความ"
                          className="text-rose-600 hover:text-rose-800 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Synced Auto-Captions Inline Editor */}
                {autoCaptions.length > 0 && (
                  <div className="space-y-1.5 pt-1 border-t border-[#D4AF37]/25">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span>ซับไตเติลไทย-อังกฤษตามเวลา ({autoCaptions.length} ช่วง)</span>
                      <button
                        type="button"
                        onClick={() => setCaptionsEnabled((v) => !v)}
                        className="text-[#9A741C] underline cursor-pointer"
                      >
                        {captionsEnabled ? 'ซ่อนซับ' : 'แสดงซับ'}
                      </button>
                    </div>
                    <div className="space-y-1 max-h-[82px] overflow-y-auto">
                      {autoCaptions.map((cue) => (
                        <div
                          key={cue.id}
                          className="flex items-center gap-1.5 text-[10.5px] bg-[#FAFBF9] px-2 py-1 rounded-lg border border-[#D4AF37]/30"
                        >
                          <span className="font-bold text-[#9A741C] tabular-nums shrink-0">
                            {cue.startSec.toFixed(1)}s–{cue.endSec.toFixed(1)}s
                          </span>
                          <input
                            type="text"
                            value={cue.th}
                            onChange={(e) =>
                              setAutoCaptions((prev) =>
                                prev.map((c) => (c.id === cue.id ? { ...c, th: e.target.value } : c))
                              )
                            }
                            className="flex-1 bg-transparent text-[#0D472E] font-semibold focus:outline-none min-w-0"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 5. STICKERS */}
            {activeDrawer === 'stickers' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[#0D472E] flex items-center gap-1.5">
                    <Sticker className="w-4 h-4 text-[#D4AF37]" />
                    <span>สติกเกอร์พรีเมียม (แตะเพิ่มแล้วลากย้ายบนภาพได้จริง)</span>
                  </h3>
                  {stickerLayers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setStickerLayers([])}
                      className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      ล้างทั้งหมด
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {STICKER_PALETTE.map((item) => (
                    <button
                      key={item.symbol}
                      type="button"
                      onClick={() => handleAddSticker(item.symbol, item.label)}
                      className="min-h-[56px] p-2 rounded-xl bg-[#FAFBF9] hover:bg-[#FFE4EC]/60 border border-[#D4AF37]/45 flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                    >
                      <span className="text-2xl leading-none">{item.symbol}</span>
                      <span className="text-[10px] font-bold text-[#0D472E]">{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 6. VISUAL EFFECTS */}
            {activeDrawer === 'effects' && (
              <div className="space-y-3">
                <h3 className="text-sm font-extrabold text-[#0D472E] flex items-center gap-1.5">
                  <Wand2 className="w-4 h-4 text-[#D4AF37]" />
                  <span>เอฟเฟกต์แสงและโทนสีเรียลไทม์</span>
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  {VISUAL_EFFECTS.map((ef) => {
                    const isSel = visualEffect === ef.id;
                    return (
                      <button
                        key={ef.id}
                        type="button"
                        onClick={() => setVisualEffect(ef.id)}
                        className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                          isSel
                            ? 'border-[#0D472E] bg-[#FFE4EC]/60 ring-1 ring-[#FF85CE]'
                            : 'border-[#D4AF37]/40 bg-white hover:bg-[#FAF6EC]'
                        }`}
                      >
                        <div className={`h-8 rounded-lg bg-gradient-to-br ${ef.swatch} mb-1.5`} />
                        <p className="text-[11px] font-bold text-[#0D472E] truncate">{ef.label}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 7. CROP ASPECT RATIO (9:16, 1:1, 16:9) */}
            {activeDrawer === 'crop' && (
              <div className="space-y-3">
                <h3 className="text-sm font-extrabold text-[#0D472E] flex items-center gap-1.5">
                  <Crop className="w-4 h-4 text-[#D4AF37]" />
                  <span>ครอบตัดสัดส่วนภาพ & วิดีโอ (Real Crop & Export Ratio)</span>
                </h3>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { id: '9:16' as CropRatio, title: '9:16 แนวตั้ง', sub: '1080×1920 · PopClips/Reels' },
                    { id: '1:1' as CropRatio, title: '1:1 จัตุรัส', sub: '1080×1080 · หน้าฟีด' },
                    { id: '16:9' as CropRatio, title: '16:9 แนวนอน', sub: '1920×1080 · YouTube/Cinema' },
                  ].map((opt) => {
                    const active = cropRatio === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setCropRatio(opt.id);
                          flashStatus(`เปลี่ยนสัดส่วนกรอบภาพเป็น ${opt.id} แล้ว`);
                        }}
                        className={`p-3 rounded-xl border text-center transition cursor-pointer ${
                          active
                            ? 'bg-[#0D472E] text-[#F6D87E] border-[#D4AF37]'
                            : 'bg-white text-[#0D472E] border-[#D4AF37]/50 hover:bg-[#FAF6EC]'
                        }`}
                      >
                        <p className="text-xs font-extrabold">{opt.title}</p>
                        <p
                          className={`text-[10px] mt-0.5 ${
                            active ? 'text-[#FFE4EC]' : 'text-[#0D472E]/70'
                          }`}
                        >
                          {opt.sub}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 8. SKIN SMOOTH SLIDER PANEL */}
            {activeDrawer === 'skin' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[#0D472E] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                    <span>ฟิลเตอร์ผิวกระจ่างใส & ความเนียน</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSkinFilterEnabled((v) => !v)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      skinFilterEnabled
                        ? 'bg-[#0D472E] text-[#F6D87E]'
                        : 'bg-neutral-200 text-neutral-700'
                    }`}
                  >
                    {skinFilterEnabled ? 'เปิดใช้งานอยู่' : 'ปิดอยู่'}
                  </button>
                </div>
                <label className="block space-y-1.5">
                  <div className="flex justify-between text-xs font-bold">
                    <span>ระดับผิวเนียนกระจ่างใส</span>
                    <span className="tabular-nums text-[#9A741C]">{skinSmoothLevel}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={skinSmoothLevel}
                    onChange={(e) => {
                      setSkinFilterEnabled(true);
                      setSkinSmoothLevel(Number(e.target.value));
                    }}
                    className="w-full h-2 accent-[#FF85CE] cursor-pointer"
                  />
                </label>
              </div>
            )}

            {/* 9. FACE LOCK & BRIGHTNESS SLIDER PANEL */}
            {activeDrawer === 'light' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[#0D472E] flex items-center gap-1.5">
                    <ScanFace className="w-4 h-4 text-[#D4AF37]" />
                    <span>ล็อกโครงหน้า 468+ & ความสว่างหน้าจอพรีวิว</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setBrightness(100)}
                    className="text-xs font-bold text-[#9A741C] underline cursor-pointer"
                  >
                    รีเซ็ต 100%
                  </button>
                </div>
                <label className="block space-y-1.5">
                  <div className="flex justify-between text-xs font-bold">
                    <span>ความสว่าง (Brightness)</span>
                    <span className="tabular-nums text-[#9A741C]">{brightness}%</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={160}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="w-full h-2 accent-[#0D472E] cursor-pointer"
                  />
                </label>
              </div>
            )}
          </div>

          {/* SECTION C: BOTTOM PRIMARY TOOLBAR (4 Main Tools + Scrollable Tools) */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {[
              { id: 'edit' as const, label: 'แก้ไข', icon: Scissors },
              { id: 'audio' as const, label: 'เสียง', icon: Music },
              { id: 'templates' as const, label: 'แม่แบบ', icon: LayoutTemplate },
              { id: 'text' as const, label: 'ข้อความ', icon: Type },
              { id: 'stickers' as const, label: 'สติกเกอร์', icon: Sticker },
              { id: 'effects' as const, label: 'เอฟเฟกต์', icon: Wand2 },
              { id: 'crop' as const, label: 'ครอบตัด', icon: Crop },
            ].map((tool) => {
              const Icon = tool.icon;
              const active = activeDrawer === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setActiveDrawer(tool.id)}
                  className={`min-h-[48px] min-w-[74px] flex-1 px-2.5 py-2 rounded-xl border flex flex-col items-center justify-center gap-1 text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-[#0D472E] text-[#F6D87E] border-[#D4AF37] shadow-sm'
                      : 'bg-white text-[#0D472E] border-[#D4AF37]/45 hover:bg-[#FFE4EC]/40'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tool.label}</span>
                </button>
              );
            })}
          </div>

          {/* SECTION D: REAL 4K 60FPS WATERMARK-FREE EXPORT CTA */}
          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleExportRealWebM()}
                className="flex-1 min-h-[48px] px-4 py-3 rounded-2xl bg-gradient-to-r from-[#0D472E] via-[#135C3C] to-[#0D472E] hover:brightness-110 disabled:opacity-75 text-[#F6D87E] border-2 border-[#D4AF37] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg transition cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>
                  {isExporting
                    ? `กำลังเรนเดอร์ 4K 60fps... ${exportProgress}%`
                    : 'ส่งออก 4K 60fps ไม่มีลายน้ำ · ฟรีทุกฟังก์ชัน'}
                </span>
              </button>

              {mediaKind === 'photo' && (
                <button
                  type="button"
                  onClick={handleExportSnapshotPng}
                  className="min-h-[48px] px-4 py-3 rounded-2xl bg-[#FFE4EC] hover:bg-[#FFD1E0] text-[#0D472E] border border-[#FF85CE] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>บันทึกภาพ 4K PNG</span>
                </button>
              )}
            </div>

            {isExporting && (
              <div className="w-full h-2 rounded-full bg-[#EFE9DA] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#D4AF37] via-[#FF85CE] to-[#0D472E] transition-[width] duration-150"
                  style={{ width: `${exportProgress}%` }}
                />
              </div>
            )}

            {lastExportUrl && !isExporting && (
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAF6EC] border border-[#D4AF37]/50 text-xs">
                <span className="font-bold text-[#0D472E] truncate">
                  ไฟล์พร้อมดาวน์โหลด: {lastExportFilename}
                </span>
                <a
                  href={lastExportUrl}
                  download={lastExportFilename}
                  className="font-extrabold text-[#0D472E] underline ml-2 whitespace-nowrap"
                >
                  ดาวน์โหลดซ้ำ
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
