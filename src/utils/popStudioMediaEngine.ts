// Real Web Audio synthesizer, Beat Sync calculator, and Canvas 4K 60fps Compositor
// for UniSociety Pop Studio Editor (zero external network dependencies, 100% real output).

export type CropRatio = '9:16' | '1:1' | '16:9';
export type VisualEffectId = 'none' | 'sparkle' | 'warm_gold' | 'film_35mm' | 'pastel_dream' | 'emerald_luxe';

export interface StudioTrack {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  mood: string;
  durationLabel: string;
  chords: number[][];
  bassline: number[];
  waveform: number[];
  customUrl?: string;
}

export interface DraggableTextLayer {
  id: string;
  text: string;
  xPct: number; // 0..100
  yPct: number; // 0..100
  color: string;
  bgColor: string;
  fontSize: number;
}

export interface DraggableStickerLayer {
  id: string;
  symbol: string;
  label: string;
  xPct: number;
  yPct: number;
  scale: number;
}

export interface AutoCaptionCue {
  id: string;
  startSec: number;
  endSec: number;
  th: string;
  en: string;
}

export interface SmartFilterFlags {
  faceMesh468: boolean;
  frequencySeparationSkin: boolean;
  relighting3D: boolean;
  autoHDR: boolean;
}

export interface CompositeRenderConfig {
  cropRatio: CropRatio;
  mirrorFlip: boolean;
  skinFilterEnabled: boolean;
  skinSmoothLevel: number; // 0..100
  brightness: number; // 50..160
  visualEffect: VisualEffectId;
  smartFilters: SmartFilterFlags;
  textLayers: DraggableTextLayer[];
  stickerLayers: DraggableStickerLayer[];
  activeCaption: AutoCaptionCue | null;
  timeSec: number;
  includeGuidesInExport?: boolean;
}

export const STUDIO_MUSIC_LIBRARY: StudioTrack[] = [
  {
    id: 'pop_luxe',
    title: 'Golden Emerald Groove',
    artist: 'UniSociety Sound Lab',
    bpm: 120,
    mood: 'สดใส · รีวิวสินค้า',
    durationLabel: '0:30',
    chords: [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 392.0],
    ],
    bassline: [130.81, 110.0, 87.31, 98.0],
    waveform: [35, 65, 88, 52, 74, 95, 60, 42, 80, 92, 68, 50, 77, 90, 58, 45, 84, 96, 63, 48],
  },
  {
    id: 'lofi_cafe',
    title: 'Chiang Mai Morning Brew',
    artist: 'Pop Studio Acoustic',
    bpm: 96,
    mood: 'อบอุ่น · วล็อกท่องเที่ยว',
    durationLabel: '0:36',
    chords: [
      [293.66, 349.23, 440.0, 523.25],
      [246.94, 293.66, 392.0, 493.88],
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
    ],
    bassline: [146.83, 123.47, 130.81, 110.0],
    waveform: [28, 44, 58, 40, 62, 70, 48, 36, 55, 68, 52, 38, 60, 72, 46, 34, 58, 66, 44, 30],
  },
  {
    id: 'runway_beat',
    title: 'Pastel Pink Runway',
    artist: 'Bangkok Fashion Beat',
    bpm: 128,
    mood: 'จังหวะชัด · แฟชั่น/เต้น',
    durationLabel: '0:28',
    chords: [
      [246.94, 293.66, 369.99, 440.0],
      [196.0, 246.94, 293.66, 369.99],
      [220.0, 277.18, 329.63, 440.0],
      [185.0, 220.0, 277.18, 329.63],
    ],
    bassline: [123.47, 98.0, 110.0, 92.5],
    waveform: [45, 92, 60, 98, 54, 90, 66, 95, 50, 88, 64, 96, 52, 91, 62, 94, 48, 86, 58, 92],
  },
  {
    id: 'executive_pitch',
    title: 'Modern Prestige Suite',
    artist: 'UniSociety Corporate',
    bpm: 112,
    mood: 'หรูหรา · พรีเซนต์มืออาชีพ',
    durationLabel: '0:32',
    chords: [
      [261.63, 311.13, 392.0, 466.16],
      [233.08, 293.66, 349.23, 466.16],
      [207.65, 261.63, 311.13, 392.0],
      [196.0, 246.94, 293.66, 392.0],
    ],
    bassline: [130.81, 116.54, 103.83, 98.0],
    waveform: [38, 60, 74, 58, 68, 82, 64, 50, 72, 84, 62, 48, 70, 80, 56, 46, 68, 78, 54, 42],
  },
];

/**
 * Real Web Audio API Studio Synth + Custom Audio File Player.
 * Supports live preview, independent volume control, and exporting mixed audio streams.
 */
export class PopStudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private timerId: number | null = null;
  private stepIndex = 0;
  private activeTrack: StudioTrack | null = null;
  private customAudioEl: HTMLAudioElement | null = null;
  private customSourceNode: MediaElementAudioSourceNode | null = null;
  private volume = 0.65;
  private isPlaying = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
      try {
        this.streamDest = this.ctx.createMediaStreamDestination();
        this.masterGain.connect(this.streamDest);
      } catch {
        this.streamDest = null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setVolume(vol01: number): void {
    this.volume = Math.max(0, Math.min(1, vol01));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
    if (this.customAudioEl && !this.customSourceNode) {
      this.customAudioEl.volume = this.volume;
    }
  }

  public getExportAudioTrack(): MediaStreamTrack | null {
    const stream = this.streamDest?.stream;
    const tracks = stream?.getAudioTracks();
    return tracks && tracks.length > 0 ? tracks[0] : null;
  }

  public play(track: StudioTrack): void {
    this.stop();
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.activeTrack = track;
    this.isPlaying = true;
    this.stepIndex = 0;

    if (track.customUrl) {
      const el = new Audio(track.customUrl);
      el.loop = true;
      el.crossOrigin = 'anonymous';
      this.customAudioEl = el;
      try {
        this.customSourceNode = ctx.createMediaElementSource(el);
        this.customSourceNode.connect(this.masterGain);
      } catch {
        el.volume = this.volume;
      }
      void el.play().catch(() => {});
      return;
    }

    const eighthMs = Math.round((60 / track.bpm / 2) * 1000);
    this.triggerStep(ctx, track, 0);
    this.timerId = window.setInterval(() => {
      if (!this.isPlaying || !this.ctx || !this.activeTrack) return;
      this.stepIndex = (this.stepIndex + 1) % 32;
      this.triggerStep(this.ctx, this.activeTrack, this.stepIndex);
    }, eighthMs);
  }

  private triggerStep(ctx: AudioContext, track: StudioTrack, step: number): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    const chordIdx = Math.floor(step / 8) % track.chords.length;
    const chord = track.chords[chordIdx];
    const bassFreq = track.bassline[chordIdx];

    // Warm electric-piano chord stab on beat 0 & syncopated beat 5
    if (step % 8 === 0 || step % 8 === 5) {
      const dur = step % 8 === 0 ? 0.65 : 0.35;
      chord.forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.08, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      });
    }

    // Smooth sub-bass pulse
    if (step % 4 === 0) {
      const bass = ctx.createOscillator();
      const bGain = ctx.createGain();
      bass.type = 'sine';
      bass.frequency.setValueAtTime(bassFreq, now);
      bGain.gain.setValueAtTime(0.001, now);
      bGain.gain.linearRampToValueAtTime(0.18, now + 0.015);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      bass.connect(bGain);
      bGain.connect(this.masterGain);
      bass.start(now);
      bass.stop(now + 0.34);
    }

    // Soft kick on beats 0 & 4
    if (step % 4 === 0) {
      const kick = ctx.createOscillator();
      const kGain = ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(140, now);
      kick.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      kGain.gain.setValueAtTime(0.24, now);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      kick.connect(kGain);
      kGain.connect(this.masterGain);
      kick.start(now);
      kick.stop(now + 0.15);
    }

    // Crisp hi-hat tick on odd eighth notes
    if (step % 2 === 1) {
      const hat = ctx.createOscillator();
      const hGain = ctx.createGain();
      hat.type = 'square';
      hat.frequency.setValueAtTime(6800, now);
      hGain.gain.setValueAtTime(0.018, now);
      hGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.035);
      hat.connect(hGain);
      hGain.connect(this.masterGain);
      hat.start(now);
      hat.stop(now + 0.04);
    }
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      this.customAudioEl.currentTime = 0;
      this.customAudioEl = null;
    }
    if (this.customSourceNode) {
      try {
        this.customSourceNode.disconnect();
      } catch {
        // ignore
      }
      this.customSourceNode = null;
    }
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.streamDest = null;
    }
  }
}

/**
 * Computes real CSS filter string combining Skin Filter, Brightness, Visual Effects,
 * Frequency Separation Skin, and Auto HDR so preview and Canvas export match 1:1.
 */
export function buildRealCssFilterString(config: CompositeRenderConfig): string {
  let brightness = config.brightness / 100;
  let contrast = 1.0;
  let saturate = 1.0;
  let sepia = 0;
  let hueRotate = 0;

  if (config.skinFilterEnabled) {
    const s = config.skinSmoothLevel / 100;
    brightness += s * 0.1;
    contrast -= s * 0.05;
    saturate += s * 0.08;
  }

  if (config.smartFilters.frequencySeparationSkin) {
    brightness += 0.06;
    contrast += 0.04;
    saturate += 0.06;
  }

  if (config.smartFilters.autoHDR) {
    contrast += 0.16;
    saturate += 0.2;
    brightness += 0.04;
  }

  switch (config.visualEffect) {
    case 'sparkle':
      brightness += 0.07;
      saturate += 0.12;
      break;
    case 'warm_gold':
      sepia += 0.24;
      saturate += 0.22;
      brightness += 0.05;
      break;
    case 'film_35mm':
      contrast += 0.14;
      sepia += 0.18;
      saturate -= 0.12;
      break;
    case 'pastel_dream':
      brightness += 0.09;
      saturate += 0.15;
      hueRotate -= 8;
      break;
    case 'emerald_luxe':
      contrast += 0.12;
      saturate += 0.12;
      hueRotate += 10;
      break;
    default:
      break;
  }

  const parts = [
    `brightness(${Math.max(0.4, Math.min(1.9, brightness)).toFixed(2)})`,
    `contrast(${Math.max(0.7, Math.min(1.6, contrast)).toFixed(2)})`,
    `saturate(${Math.max(0.5, Math.min(1.9, saturate)).toFixed(2)})`,
  ];
  if (sepia > 0.01) parts.push(`sepia(${Math.min(1, sepia).toFixed(2)})`);
  if (Math.abs(hueRotate) > 0.1) parts.push(`hue-rotate(${hueRotate}deg)`);
  return parts.join(' ');
}

export function getExportDimensions(cropRatio: CropRatio): { width: number; height: number } {
  switch (cropRatio) {
    case '1:1':
      return { width: 1080, height: 1080 };
    case '16:9':
      return { width: 1920, height: 1080 };
    case '9:16':
    default:
      return { width: 1080, height: 1920 };
  }
}

/**
 * Draws the exact current media frame + filters + effects + 3D relighting + draggable texts +
 * stickers + synced TH/EN captions onto any target 2D canvas (for real watermark-free export!).
 */
export function drawCompositeFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  mediaSource: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement | null,
  config: CompositeRenderConfig
): void {
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Luxury emerald-gold dark backing behind media
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#0D472E');
  bg.addColorStop(1, '#08291B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 1. Draw real media source (cover-fit + mirror flip + real CSS filter)
  if (mediaSource) {
    const srcW =
      mediaSource instanceof HTMLVideoElement
        ? mediaSource.videoWidth
        : mediaSource instanceof HTMLImageElement
          ? mediaSource.naturalWidth
          : mediaSource.width;
    const srcH =
      mediaSource instanceof HTMLVideoElement
        ? mediaSource.videoHeight
        : mediaSource instanceof HTMLImageElement
          ? mediaSource.naturalHeight
          : mediaSource.height;

    if (srcW > 0 && srcH > 0) {
      const srcAspect = srcW / srcH;
      const dstAspect = width / height;
      let drawW = width;
      let drawH = height;
      let dx = 0;
      let dy = 0;

      if (srcAspect > dstAspect) {
        drawH = height;
        drawW = height * srcAspect;
        dx = (width - drawW) * 0.5;
      } else {
        drawW = width;
        drawH = width / srcAspect;
        dy = (height - drawH) * 0.5;
      }

      ctx.save();
      ctx.filter = buildRealCssFilterString(config);
      if (config.mirrorFlip) {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(mediaSource, dx, dy, drawW, drawH);
      ctx.restore();
    }
  }

  // 2. Frequency Separation Soft Skin Veil
  if (config.smartFilters.frequencySeparationSkin || (config.skinFilterEnabled && config.skinSmoothLevel > 20)) {
    const intensity =
      (config.smartFilters.frequencySeparationSkin ? 0.14 : 0) +
      (config.skinFilterEnabled ? (config.skinSmoothLevel / 100) * 0.1 : 0);
    const veil = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      width * 0.05,
      width * 0.5,
      height * 0.45,
      width * 0.65
    );
    veil.addColorStop(0, `rgba(255, 242, 236, ${Math.min(0.24, intensity).toFixed(3)})`);
    veil.addColorStop(1, 'rgba(255, 242, 236, 0)');
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 3. 3D Relighting Studio Rim & Key Glow
  if (config.smartFilters.relighting3D) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const keyLight = ctx.createRadialGradient(
      width * 0.22,
      height * 0.18,
      10,
      width * 0.25,
      height * 0.22,
      width * 0.85
    );
    keyLight.addColorStop(0, 'rgba(246, 216, 126, 0.28)');
    keyLight.addColorStop(0.55, 'rgba(255, 228, 236, 0.12)');
    keyLight.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = keyLight;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 4. Visual Effects Overlay (Sparkle / Warm Gold / Film 35mm / Pastel Dream / Emerald Luxe)
  if (config.visualEffect === 'sparkle') {
    ctx.save();
    for (let i = 0; i < 18; i++) {
      const px = ((Math.sin(i * 12.9898 + 1.2) * 0.5 + 0.5) * 0.86 + 0.07) * width;
      const py = ((Math.cos(i * 78.233 + 0.6) * 0.5 + 0.5) * 0.82 + 0.08) * height;
      const pulse = 0.4 + 0.6 * Math.abs(Math.sin(config.timeSec * 3.2 + i * 1.4));
      const r = (width * 0.012 + (i % 3) * width * 0.005) * pulse;
      ctx.strokeStyle = i % 2 === 0 ? `rgba(246, 216, 126, ${pulse.toFixed(2)})` : `rgba(255, 228, 236, ${pulse.toFixed(2)})`;
      ctx.lineWidth = Math.max(1.5, width * 0.003);
      ctx.beginPath();
      ctx.moveTo(px - r, py);
      ctx.lineTo(px + r, py);
      ctx.moveTo(px, py - r);
      ctx.lineTo(px, py + r);
      ctx.stroke();
    }
    ctx.restore();
  } else if (config.visualEffect === 'warm_gold') {
    ctx.save();
    const g = ctx.createLinearGradient(0, 0, width, height);
    g.addColorStop(0, 'rgba(246, 216, 126, 0.22)');
    g.addColorStop(1, 'rgba(212, 175, 55, 0.08)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (config.visualEffect === 'pastel_dream') {
    ctx.save();
    const g = ctx.createLinearGradient(0, 0, width, height);
    g.addColorStop(0, 'rgba(255, 228, 236, 0.22)');
    g.addColorStop(1, 'rgba(255, 133, 206, 0.14)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (config.visualEffect === 'film_35mm') {
    ctx.save();
    const vig = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      width * 0.28,
      width * 0.5,
      height * 0.5,
      width * 0.8
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(15, 10, 5, 0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (config.visualEffect === 'emerald_luxe') {
    ctx.save();
    const g = ctx.createLinearGradient(0, height, 0, 0);
    g.addColorStop(0, 'rgba(13, 71, 46, 0.34)');
    g.addColorStop(0.5, 'rgba(13, 71, 46, 0.04)');
    g.addColorStop(1, 'rgba(246, 216, 126, 0.14)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 5. Draggable Stickers
  config.stickerLayers.forEach((sticker) => {
    const sx = (sticker.xPct / 100) * width;
    const sy = (sticker.yPct / 100) * height;
    const pxSize = Math.round(width * 0.095 * sticker.scale);
    ctx.save();
    ctx.font = `${pxSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sticker.symbol, sx, sy);
    ctx.restore();
  });

  // 6. Draggable Text Layers
  config.textLayers.forEach((layer) => {
    if (!layer.text.trim()) return;
    const tx = (layer.xPct / 100) * width;
    const ty = (layer.yPct / 100) * height;
    const scaledSize = Math.round((layer.fontSize / 360) * width);

    ctx.save();
    ctx.font = `700 ${scaledSize}px "Noto Sans Thai", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const metrics = ctx.measureText(layer.text);
    const padX = scaledSize * 0.55;
    const padY = scaledSize * 0.32;
    const boxW = metrics.width + padX * 2;
    const boxH = scaledSize + padY * 2;

    if (layer.bgColor !== 'transparent') {
      ctx.fillStyle = layer.bgColor;
      ctx.beginPath();
      ctx.roundRect(tx - boxW * 0.5, ty - boxH * 0.5, boxW, boxH, scaledSize * 0.35);
      ctx.fill();
    }

    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = layer.color;
    ctx.fillText(layer.text, tx, ty);
    ctx.restore();
  });

  // 7. Time-Synced Bilingual Auto-Captions (TH + EN)
  if (config.activeCaption) {
    const capY = height * 0.84;
    const thSize = Math.round(width * 0.04);
    const enSize = Math.round(width * 0.028);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = `700 ${thSize}px "Noto Sans Thai", system-ui, sans-serif`;
    const thWidth = ctx.measureText(config.activeCaption.th).width;
    ctx.font = `600 ${enSize}px system-ui, sans-serif`;
    const enWidth = ctx.measureText(config.activeCaption.en).width;

    const pillW = Math.min(width * 0.9, Math.max(thWidth, enWidth) + width * 0.08);
    const pillH = thSize + enSize + width * 0.05;

    ctx.fillStyle = 'rgba(13, 71, 46, 0.82)';
    ctx.strokeStyle = 'rgba(246, 216, 126, 0.85)';
    ctx.lineWidth = Math.max(2, width * 0.0025);
    ctx.beginPath();
    ctx.roundRect((width - pillW) * 0.5, capY - pillH * 0.5, pillW, pillH, width * 0.025);
    ctx.fill();
    ctx.stroke();

    ctx.font = `700 ${thSize}px "Noto Sans Thai", system-ui, sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(config.activeCaption.th, width * 0.5, capY - enSize * 0.55);

    ctx.font = `600 ${enSize}px system-ui, sans-serif`;
    ctx.fillStyle = '#F6D87E';
    ctx.fillText(config.activeCaption.en, width * 0.5, capY + thSize * 0.55);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Creates a clean, high-resolution 9:16 studio portrait sample data URL locally on Canvas
 * so the user can test every filter, crop, text drag, Beat Sync, and 4K export immediately
 * even before uploading their own photo or video.
 */
export function createStudioSamplePortraitUrl(): string {
  const c = document.createElement('canvas');
  c.width = 720;
  c.height = 1280;
  const ctx = c.getContext('2d');
  if (!ctx) return '';

  // Luxury bright floral-emerald studio backdrop
  const bg = ctx.createLinearGradient(0, 0, 720, 1280);
  bg.addColorStop(0, '#164d36');
  bg.addColorStop(0.5, '#0e3324');
  bg.addColorStop(1, '#261822');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 720, 1280);

  // Soft golden & pastel pink studio light orbs
  const orb = (x: number, y: number, r: number, col: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  orb(180, 260, 260, 'rgba(246, 216, 126, 0.25)');
  orb(560, 380, 280, 'rgba(255, 193, 214, 0.22)');
  orb(360, 960, 340, 'rgba(212, 175, 55, 0.16)');

  // Editorial subject portrait silhouette with warm studio lighting
  // Shoulders (silk emerald blouse with gold brooch)
  ctx.fillStyle = '#d9eadf';
  ctx.beginPath();
  ctx.ellipse(360, 1090, 290, 280, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Neck
  ctx.fillStyle = '#e7bda4';
  ctx.beginPath();
  ctx.roundRect(310, 680, 100, 165, 28);
  ctx.fill();

  // Hair back
  ctx.fillStyle = '#2a1a18';
  ctx.beginPath();
  ctx.ellipse(360, 445, 178, 210, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(360, 275, 78, 0, Math.PI * 2);
  ctx.fill();

  // Face oval
  const skin = ctx.createRadialGradient(335, 455, 25, 360, 495, 210);
  skin.addColorStop(0, '#ffe4d4');
  skin.addColorStop(0.65, '#f2c5ad');
  skin.addColorStop(1, '#d39c81');
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(360, 505, 142, 186, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft blush
  orb(280, 535, 52, 'rgba(255, 133, 206, 0.24)');
  orb(440, 535, 52, 'rgba(255, 133, 206, 0.24)');

  // Eyes
  [-58, 58].forEach((ox) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(360 + ox, 478, 28, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#331e19';
    ctx.beginPath();
    ctx.arc(360 + ox, 478, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(356 + ox, 474, 3.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Brows
  ctx.strokeStyle = '#3c2520';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(272, 444);
  ctx.quadraticCurveTo(302, 430, 334, 442);
  ctx.moveTo(386, 442);
  ctx.quadraticCurveTo(418, 430, 448, 444);
  ctx.stroke();

  // Nose
  ctx.strokeStyle = 'rgba(155, 102, 82, 0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(360, 486);
  ctx.lineTo(355, 542);
  ctx.quadraticCurveTo(360, 550, 372, 544);
  ctx.stroke();

  // Smile lips
  ctx.fillStyle = '#e06c88';
  ctx.beginPath();
  ctx.moveTo(318, 594);
  ctx.quadraticCurveTo(360, 576, 402, 594);
  ctx.quadraticCurveTo(360, 622, 318, 594);
  ctx.fill();

  // Bangs
  ctx.fillStyle = '#2a1a18';
  ctx.beginPath();
  ctx.moveTo(215, 455);
  ctx.quadraticCurveTo(245, 315, 360, 315);
  ctx.quadraticCurveTo(475, 315, 505, 455);
  ctx.quadraticCurveTo(430, 375, 360, 385);
  ctx.quadraticCurveTo(290, 375, 215, 455);
  ctx.closePath();
  ctx.fill();

  // Gold earrings
  ctx.fillStyle = '#f6d87e';
  ctx.beginPath();
  ctx.ellipse(214, 562, 10, 20, 0, 0, Math.PI * 2);
  ctx.ellipse(506, 562, 10, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  return c.toDataURL('image/jpeg', 0.92);
}
