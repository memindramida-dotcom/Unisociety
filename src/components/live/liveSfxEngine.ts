/**
 * Real-Time Web Audio API Sound Effects Synthesizer for PopLive Arena.
 * Zero external audio assets required — works reliably offline and inside iframes.
 */

export type LiveSfxId =
  | 'applause'
  | 'laugh'
  | 'drumroll'
  | 'fanfare'
  | 'firework'
  | 'loveChime'
  | 'pkHorn'
  | 'boing'
  | 'sparkle'
  | 'bell'
  | 'giftPop'
  | 'megaGift'
  | 'heartTap';

export interface LiveSfxPad {
  id: LiveSfxId;
  icon: string;
  label: string;
  accent: string;
}

export const LIVE_SFX_PADS: LiveSfxPad[] = [
  { id: 'applause', icon: '👏', label: 'ปรบมือ', accent: 'from-amber-400 to-yellow-500' },
  { id: 'laugh', icon: '😂', label: 'ฮาสนั่น', accent: 'from-pink-400 to-rose-500' },
  { id: 'drumroll', icon: '🥁', label: 'รัวกลอง', accent: 'from-emerald-500 to-teal-600' },
  { id: 'fanfare', icon: '🎺', label: 'แตรชัยชนะ', accent: 'from-yellow-400 to-amber-600' },
  { id: 'firework', icon: '🎉', label: 'พลุฉลอง', accent: 'from-fuchsia-400 to-pink-600' },
  { id: 'loveChime', icon: '💖', label: 'ปิ๊งป่องรัก', accent: 'from-rose-400 to-pink-500' },
  { id: 'pkHorn', icon: '🚨', label: 'ไซเรน PK', accent: 'from-red-500 to-orange-500' },
  { id: 'boing', icon: '🤪', label: 'เสียงตลก', accent: 'from-violet-400 to-purple-600' },
  { id: 'sparkle', icon: '✨', label: 'วิ้งวับ', accent: 'from-amber-300 to-yellow-400' },
  { id: 'bell', icon: '🔔', label: 'กระดิ่ง', accent: 'from-teal-400 to-emerald-600' },
];

class LiveSfxEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private playTone(
    ctx: AudioContext,
    freq: number,
    startOffset: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.16,
    endFreq?: number
  ) {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.025, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoiseBurst(
    ctx: AudioContext,
    startOffset: number,
    duration: number,
    bandFreq: number,
    q: number,
    volume: number
  ) {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(bandFreq, ctx.currentTime + startOffset);
    filter.Q.setValueAtTime(q, ctx.currentTime + startOffset);

    const gain = ctx.createGain();
    const now = ctx.currentTime + startOffset;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public play(id: LiveSfxId) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    switch (id) {
      case 'applause': {
        for (let i = 0; i < 14; i++) {
          const offset = i * 0.075 + Math.random() * 0.03;
          this.playNoiseBurst(ctx, offset, 0.09, 1200 + Math.random() * 1400, 1.8, 0.14);
        }
        break;
      }
      case 'laugh': {
        const notes = [620, 510, 660, 520, 690, 500];
        notes.forEach((n, idx) => {
          this.playTone(ctx, n, idx * 0.11, 0.09, 'triangle', 0.16, n * 0.82);
        });
        break;
      }
      case 'drumroll': {
        for (let i = 0; i < 16; i++) {
          this.playNoiseBurst(ctx, i * 0.055, 0.045, 360 + i * 25, 2.2, 0.16);
        }
        this.playNoiseBurst(ctx, 0.9, 0.35, 2600, 0.8, 0.2);
        this.playTone(ctx, 130, 0.9, 0.3, 'triangle', 0.22, 65);
        break;
      }
      case 'fanfare': {
        const seq = [
          { f: 523.25, t: 0, d: 0.14 },
          { f: 659.25, t: 0.14, d: 0.14 },
          { f: 783.99, t: 0.28, d: 0.14 },
          { f: 1046.5, t: 0.44, d: 0.52 },
        ];
        seq.forEach((s) => this.playTone(ctx, s.f, s.t, s.d, 'sawtooth', 0.11));
        this.playTone(ctx, 783.99, 0.44, 0.52, 'triangle', 0.12);
        this.playTone(ctx, 659.25, 0.44, 0.52, 'triangle', 0.1);
        break;
      }
      case 'firework': {
        this.playTone(ctx, 320, 0, 0.28, 'sine', 0.12, 1480);
        this.playNoiseBurst(ctx, 0.28, 0.35, 2200, 0.9, 0.22);
        for (let i = 0; i < 6; i++) {
          this.playTone(ctx, 900 + i * 180, 0.32 + i * 0.045, 0.12, 'sine', 0.08);
        }
        break;
      }
      case 'loveChime': {
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
          this.playTone(ctx, f, i * 0.075, 0.32, 'sine', 0.14);
        });
        break;
      }
      case 'pkHorn': {
        this.playTone(ctx, 440, 0, 0.28, 'sawtooth', 0.14, 587);
        this.playTone(ctx, 587, 0.3, 0.42, 'sawtooth', 0.15, 440);
        break;
      }
      case 'boing': {
        this.playTone(ctx, 210, 0, 0.36, 'sine', 0.2, 680);
        this.playTone(ctx, 680, 0.18, 0.22, 'triangle', 0.15, 260);
        break;
      }
      case 'sparkle': {
        [1046, 1318, 1568, 2093, 2637].forEach((f, i) => {
          this.playTone(ctx, f, i * 0.055, 0.22, 'sine', 0.1);
        });
        break;
      }
      case 'bell': {
        this.playTone(ctx, 1174.66, 0, 0.65, 'sine', 0.18);
        this.playTone(ctx, 2349.32, 0, 0.4, 'sine', 0.08);
        break;
      }
      case 'giftPop': {
        this.playTone(ctx, 660, 0, 0.11, 'sine', 0.15, 990);
        this.playTone(ctx, 990, 0.08, 0.18, 'triangle', 0.14, 1320);
        break;
      }
      case 'megaGift': {
        const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
        chord.forEach((f, i) => {
          this.playTone(ctx, f, i * 0.07, 0.55, 'triangle', 0.14);
        });
        this.playNoiseBurst(ctx, 0.4, 0.35, 3200, 1.1, 0.14);
        break;
      }
      case 'heartTap': {
        this.playTone(ctx, 760 + Math.random() * 240, 0, 0.07, 'sine', 0.07, 1180);
        break;
      }
    }
  }
}

export const liveSfxEngine = new LiveSfxEngine();
