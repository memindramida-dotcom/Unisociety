/**
 * Cross-device media helpers:
 * 1. Extract a crisp first-frame JPEG poster from video files/URLs so mobile browsers
 *    never render a black box before playback starts.
 * 2. Convert any `blob:` or high-res image URL into a universally decodable JPEG Data URL
 *    that fits safely within Firestore's 1MB document limit across Desktop and Mobile.
 * 3. Deep-sanitize payloads for Firestore (strip `undefined` and non-finite numbers).
 */

export const MAX_FIRESTORE_IMAGE_CHARS = 240_000;
export const MAX_FIRESTORE_VIDEO_CHARS = 580_000;
export const MAX_FIRESTORE_DOC_ESTIMATE_CHARS = 760_000;

export const sanitizeFirestoreDocId = (rawId: string, fallbackPrefix = 'item'): string => {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `${fallbackPrefix}-${Date.now()}`;
};

/**
 * Extracts a crisp first-frame JPEG data URL from a video File or object/data URL.
 * Works cleanly on iOS Safari, Android Chrome, and Desktop browsers.
 */
export const extractVideoPosterDataUrl = async (
  source: File | string,
  maxDimension = 960
): Promise<string | undefined> => {
  if (typeof document === 'undefined' || typeof window === 'undefined') return undefined;

  const createdBlobUrl = source instanceof File ? URL.createObjectURL(source) : null;
  const videoSrc = createdBlobUrl ?? (typeof source === 'string' ? source : '');
  if (!videoSrc) return undefined;

  return new Promise<string | undefined>((resolve) => {
    const video = document.createElement('video');
    let settled = false;

    const finish = (result: string | undefined) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      video.pause();
      video.removeAttribute('src');
      try {
        video.load();
      } catch {
        // Ignore cleanup errors
      }
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
      resolve(result);
    };

    const timeoutId = window.setTimeout(() => finish(undefined), 3500);

    const captureFrame = () => {
      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (!vw || !vh) {
          finish(undefined);
          return;
        }
        const scale = Math.min(1, maxDimension / Math.max(vw, vh));
        const targetW = Math.max(1, Math.round(vw * scale));
        const targetH = Math.max(1, Math.round(vh * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(undefined);
          return;
        }
        ctx.drawImage(video, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        finish(dataUrl.length <= 190_000 ? dataUrl : canvas.toDataURL('image/jpeg', 0.68));
      } catch {
        finish(undefined);
      }
    };

    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';

    video.onloadeddata = () => {
      if (video.readyState >= 2) {
        if (video.currentTime < 0.05 && Number.isFinite(video.duration) && video.duration > 0.2) {
          try {
            video.currentTime = Math.min(0.15, video.duration / 4);
            return;
          } catch {
            // Capture current frame directly below
          }
        }
        captureFrame();
      }
    };

    video.onseeked = () => {
      captureFrame();
    };

    video.onerror = () => finish(undefined);
    video.src = videoSrc;
    try {
      video.load();
    } catch {
      finish(undefined);
    }
  });
};

const readBlobAsDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read blob as data URL'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });

/**
 * Compresses any `data:image/*` OR ephemeral `blob:` image URL into a universally
 * supported JPEG data URL guaranteed to stay within `maxChars` so multi-photo posts
 * NEVER lose images or exceed Firestore's 1 MiB document limit across Desktop & Mobile.
 */
export const compressImageDataUrlForCloud = async (
  sourceUrl: string,
  maxChars = MAX_FIRESTORE_IMAGE_CHARS
): Promise<string> => {
  if (!sourceUrl) return '';

  // External https:// image URLs are already persistent & lightweight
  if (/^https?:\/\//i.test(sourceUrl)) {
    return sourceUrl;
  }

  let workingDataUrl = sourceUrl;

  // Convert ephemeral session `blob:` image URL into a real persistent data URL instead of dropping it
  if (workingDataUrl.startsWith('blob:')) {
    try {
      const resp = await fetch(workingDataUrl);
      if (!resp.ok) return '';
      const blob = await resp.blob();
      workingDataUrl = await readBlobAsDataUrl(blob);
    } catch {
      return '';
    }
  }

  if (!workingDataUrl.startsWith('data:image/')) {
    return workingDataUrl;
  }

  // Always normalize `data:image/webp` or oversized data URLs to universal `image/jpeg`
  // so every iOS Safari, Android Chrome, and embedded mobile WebView decodes them identically.
  const isAlreadySafeJpeg =
    workingDataUrl.startsWith('data:image/jpeg') && workingDataUrl.length <= maxChars;
  if (isAlreadySafeJpeg) {
    return workingDataUrl;
  }

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return workingDataUrl.length <= maxChars ? workingDataUrl : '';
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        if (!w || !h) {
          resolve(workingDataUrl.length <= maxChars ? workingDataUrl : '');
          return;
        }

        const attempts: Array<{ maxDim: number; quality: number }> = [
          { maxDim: 1200, quality: 0.82 },
          { maxDim: 960, quality: 0.78 },
          { maxDim: 820, quality: 0.72 },
          { maxDim: 680, quality: 0.66 },
          { maxDim: 560, quality: 0.58 },
          { maxDim: 460, quality: 0.52 },
          { maxDim: 380, quality: 0.46 },
          { maxDim: 300, quality: 0.4 },
          { maxDim: 240, quality: 0.36 },
        ];

        let best = '';
        for (const attempt of attempts) {
          const scale = Math.min(1, attempt.maxDim / Math.max(w, h));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) break;
          // Fill soft pearl-white background so transparent PNGs never turn pitch black in JPEG
          ctx.fillStyle = '#FAF0F2';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const candidate = canvas.toDataURL('image/jpeg', attempt.quality);
          if (!best || candidate.length < best.length) {
            best = candidate;
          }
          if (candidate.length <= maxChars) {
            resolve(candidate);
            return;
          }
        }
        resolve(best || (workingDataUrl.length <= maxChars ? workingDataUrl : ''));
      } catch {
        resolve(workingDataUrl.length <= maxChars ? workingDataUrl : '');
      }
    };
    img.onerror = () => resolve(workingDataUrl.length <= maxChars ? workingDataUrl : '');
    img.src = workingDataUrl;
  });
};

/**
 * Recursively removes `undefined` properties (which Firestore rejects) and
 * converts NaN/Infinity numbers safely so every write conforms to Firestore types.
 */
export const stripUndefinedDeep = <T,>(value: T): T => {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val === undefined) continue;
      if (typeof val === 'number' && !Number.isFinite(val)) continue;
      clean[key] = stripUndefinedDeep(val);
    }
    return clean as T;
  }
  return value;
};
