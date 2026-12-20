/**
 * PinkTikkyBioSense.ts
 * Zero-PII Behavioral Bio-Sense Diagnostics Engine for Pink Tikky
 * Copyright © 2026 Ms. Ramida Moonchai — All Rights Reserved.
 */

export type DetectedMood = 'calm' | 'rushed_or_stressed' | 'tired_or_hesitant' | 'happy';

export type AiHealthStatus = 'healthy' | 'hungry_low_battery' | 'fever_overloaded';

export interface SelfHealthReport {
  status: AiHealthStatus;
  batteryPercent: number;
  errorCount: number;
  humanAnalogy: string;
  autoHealAction: string;
  recommendedPowerMode: 'normal' | 'solar_saver';
}

const SCROLL_THROTTLE_MS = 250;
const SCROLL_WINDOW_MS = 3000;
const RUSHED_SCROLL_THRESHOLD = 8;
const HESITATION_IDLE_MS = 45000;
const LOW_BATTERY_THRESHOLD = 20;
const ERROR_RESET_THRESHOLD = 3;

export class PinkTikkyBioSense {
  private scrollTimestamps: number[] = [];
  private lastTouchTime: number = Date.now();
  private lastScrollRecorded: number = 0;
  private lastMood: DetectedMood = 'calm';
  private errorCount: number = 0;

  /**
   * Tracks scroll velocity with a strict 250ms throttle so high-frequency 60fps
   * scroll events do not trigger false stress spikes or degrade UI smoothness.
   */
  public recordScrollBehavior(): DetectedMood {
    const now = Date.now();
    if (now - this.lastScrollRecorded < SCROLL_THROTTLE_MS) {
      return this.lastMood;
    }

    this.lastScrollRecorded = now;
    this.lastTouchTime = now;
    this.scrollTimestamps.push(now);
    this.scrollTimestamps = this.scrollTimestamps.filter(
      (timestamp) => now - timestamp <= SCROLL_WINDOW_MS
    );

    if (this.scrollTimestamps.length >= RUSHED_SCROLL_THRESHOLD) {
      this.lastMood = 'rushed_or_stressed';
    } else {
      this.lastMood = 'calm';
    }

    return this.lastMood;
  }

  public recordTouchInteraction(): void {
    this.lastTouchTime = Date.now();
  }

  public checkHesitationOrFatigue(): DetectedMood {
    const idleMs = Date.now() - this.lastTouchTime;
    if (idleMs > HESITATION_IDLE_MS) {
      this.lastMood = 'tired_or_hesitant';
      return 'tired_or_hesitant';
    }
    if (this.lastMood === 'tired_or_hesitant') {
      this.lastMood = 'calm';
    }
    return this.lastMood === 'rushed_or_stressed' ? 'rushed_or_stressed' : 'calm';
  }

  public getLastDetectedMood(): DetectedMood {
    return this.lastMood;
  }

  public reportInternalError(): void {
    this.errorCount += 1;
    if (this.errorCount >= ERROR_RESET_THRESHOLD) {
      this.performSelfHealing();
    }
  }

  public getErrorCount(): number {
    return this.errorCount;
  }

  public checkSelfHealth(batteryPercent: number = 100): SelfHealthReport {
    const safeBattery = Number.isFinite(batteryPercent)
      ? Math.min(100, Math.max(0, Math.round(batteryPercent)))
      : 100;

    if (safeBattery <= LOW_BATTERY_THRESHOLD) {
      return {
        status: 'hungry_low_battery',
        batteryPercent: safeBattery,
        errorCount: this.errorCount,
        humanAnalogy: 'โหมดประหยัดพลังงาน (solar_saver) พร้อมทำงาน',
        autoHealAction: 'สลับเข้าสู่โหมด solar_saver เพื่อถนอมแบตเตอรี่',
        recommendedPowerMode: 'solar_saver',
      };
    }

    return {
      status: 'healthy',
      batteryPercent: safeBattery,
      errorCount: this.errorCount,
      humanAnalogy: 'พร้อมดูแลและสนทนาอย่างเต็มประสิทธิภาพค่ะ',
      autoHealAction: 'ไม่มี',
      recommendedPowerMode: 'normal',
    };
  }

  public performSelfHealing(): void {
    this.scrollTimestamps = [];
    this.errorCount = 0;
    this.lastTouchTime = Date.now();
    this.lastScrollRecorded = 0;
    this.lastMood = 'calm';
  }
}

export default PinkTikkyBioSense;
