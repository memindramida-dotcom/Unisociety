const THAI_SHORT_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
] as const;

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const padTwoDigits = (n: number): string => String(n).padStart(2, '0');

/**
 * Formats a real epoch timestamp (ms) into Thai dynamic relative time:
 * - < 1 minute: "เมื่อสักครู่"
 * - 1 - 59 minutes: "X นาทีที่แล้ว"
 * - 1 - 23 hours: "X ชั่วโมงที่แล้ว"
 * - 1 - 6 days: "X วันที่แล้ว"
 * - >= 7 days: "8 ธ.ค. 2026 เวลา 20:15 น."
 */
export const formatThaiRelativeTime = (
  createdAt: number | string | undefined,
  nowMs: number,
  fallbackLabel?: string
): string => {
  const timestampMs =
    typeof createdAt === 'number'
      ? createdAt
      : typeof createdAt === 'string'
        ? Date.parse(createdAt)
        : NaN;

  if (!Number.isFinite(timestampMs) || timestampMs <= 0) {
    return fallbackLabel ?? 'เมื่อสักครู่';
  }

  const diffMs = Math.max(0, nowMs - timestampMs);

  if (diffMs < MINUTE_MS) {
    return 'เมื่อสักครู่';
  }

  const diffMinutes = Math.floor(diffMs / MINUTE_MS);
  if (diffMinutes < 60) {
    return `${diffMinutes} นาทีที่แล้ว`;
  }

  const diffHours = Math.floor(diffMs / HOUR_MS);
  if (diffHours < 24) {
    return `${diffHours} ชั่วโมงที่แล้ว`;
  }

  const diffDays = Math.floor(diffMs / DAY_MS);
  if (diffDays < 7) {
    return `${diffDays} วันที่แล้ว`;
  }

  const date = new Date(timestampMs);
  const day = date.getDate();
  const month = THAI_SHORT_MONTHS[date.getMonth()];
  const year = date.getFullYear();
  const hours = padTwoDigits(date.getHours());
  const minutes = padTwoDigits(date.getMinutes());

  return `${day} ${month} ${year} เวลา ${hours}:${minutes} น.`;
};

/**
 * Hydrates a real epoch timestamp for older persisted posts/comments whose
 * IDs already embed Date.now() (e.g. "post-1765...", "c-1765...-xxxx")
 * or parses legacy Thai relative strings as a safe fallback.
 */
export const inferLegacyCreatedAt = (
  id: string | undefined,
  fallbackTimeAgo: string | undefined,
  referenceNow = Date.now()
): number | undefined => {
  if (typeof id === 'string') {
    const match = id.match(/^(?:post|c)-(\d{12,14})(?:-|$)/);
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > 1_500_000_000_000) {
        return parsed;
      }
    }
  }

  if (typeof fallbackTimeAgo === 'string') {
    const trimmed = fallbackTimeAgo.trim();
    const minMatch = trimmed.match(/^(\d+)\s*นาที/);
    if (minMatch) return referenceNow - Number(minMatch[1]) * MINUTE_MS;

    const hourMatch = trimmed.match(/^(\d+)\s*(?:ชม\.|ชั่วโมง)/);
    if (hourMatch) return referenceNow - Number(hourMatch[1]) * HOUR_MS;

    const dayMatch = trimmed.match(/^(\d+)\s*วัน/);
    if (dayMatch) return referenceNow - Number(dayMatch[1]) * DAY_MS;
  }

  return undefined;
};
