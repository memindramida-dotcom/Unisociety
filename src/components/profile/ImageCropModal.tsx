import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Move, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

export type CropTargetMode = 'profile' | 'cover';

export interface ImageCropModalProps {
  target: CropTargetMode;
  imageUrl: string;
  fileName?: string;
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.1;

interface ClampResult {
  x: number;
  y: number;
  maxX: number;
  maxY: number;
  scale: number;
}

const computeClampedTransform = (
  frameW: number,
  frameH: number,
  naturalW: number,
  naturalH: number,
  zoom: number,
  offsetX: number,
  offsetY: number
): ClampResult => {
  if (frameW <= 0 || frameH <= 0 || naturalW <= 0 || naturalH <= 0) {
    return { x: 0, y: 0, maxX: 0, maxY: 0, scale: 1 };
  }
  const baseScale = Math.max(frameW / naturalW, frameH / naturalH);
  const scale = baseScale * zoom;
  const drawnW = naturalW * scale;
  const drawnH = naturalH * scale;
  const maxX = Math.max(0, (drawnW - frameW) / 2);
  const maxY = Math.max(0, (drawnH - frameH) / 2);
  const clampedX = Math.min(maxX, Math.max(-maxX, offsetX));
  const clampedY = Math.min(maxY, Math.max(-maxY, offsetY));
  return { x: clampedX, y: clampedY, maxX, maxY, scale };
};

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  target,
  imageUrl,
  fileName,
  onCancel,
  onConfirm,
}) => {
  const isProfile = target === 'profile';

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const miniPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);

  const [imageReady, setImageReady] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 });

  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Unified pointer tracking for smooth drag + 2-finger pinch zoom
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragAnchorRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originOffsetX: number;
    originOffsetY: number;
  } | null>(null);
  const pinchAnchorRef = useRef<{
    initialDistance: number;
    initialZoom: number;
  } | null>(null);

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  // Load source image
  useEffect(() => {
    let cancelled = false;
    setImageReady(false);
    setImageError(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });

    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      loadedImageRef.current = img;
      setNaturalSize({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
      });
      setImageReady(true);
    };
    img.onerror = () => {
      if (cancelled) return;
      setImageError('ไม่สามารถโหลดไฟล์รูปภาพนี้ได้ กรุณาลองเลือกรูปใหม่อีกครั้ง');
    };
    img.src = imageUrl;

    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  // Track responsive crop stage size via ResizeObserver
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setFrameSize({ width: rect.width, height: rect.height });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Re-clamp offset whenever zoom, frameSize, or naturalSize changes
  const applyZoom = useCallback(
    (nextZoomRaw: number) => {
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(nextZoomRaw.toFixed(3))));
      setZoom(nextZoom);
      setOffset((prev) => {
        const clamped = computeClampedTransform(
          frameSize.width,
          frameSize.height,
          naturalSize.width,
          naturalSize.height,
          nextZoom,
          prev.x,
          prev.y
        );
        return { x: clamped.x, y: clamped.y };
      });
    },
    [frameSize.width, frameSize.height, naturalSize.width, naturalSize.height]
  );

  // Render live WYSIWYG crop stage onto high-DPI <canvas>
  useEffect(() => {
    const canvas = canvasRef.current;
    const img = loadedImageRef.current;
    if (!canvas || !img || !imageReady || frameSize.width <= 0 || frameSize.height <= 0) {
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(frameSize.width);
    const h = Math.round(frameSize.height);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x: clampedX, y: clampedY, scale } = computeClampedTransform(
      w,
      h,
      naturalSize.width,
      naturalSize.height,
      zoom,
      offset.x,
      offset.y
    );

    const drawnW = naturalSize.width * scale;
    const drawnH = naturalSize.height * scale;
    const imgLeft = w / 2 + clampedX - drawnW / 2;
    const imgTop = h / 2 + clampedY - drawnH / 2;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Subtle dark emerald backdrop behind image
    ctx.fillStyle = '#0D241B';
    ctx.fillRect(0, 0, w, h);

    // Draw positioned & zoomed photo
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, imgLeft, imgTop, drawnW, drawnH);

    // Visual frame guide overlay
    if (isProfile) {
      const radius = Math.min(w, h) / 2 - 4;
      const cx = w / 2;
      const cy = h / 2;

      // Dimmed area outside circular avatar cutout
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.arc(cx, cy, radius, 0, Math.PI * 2, true);
      ctx.fillStyle = 'rgba(11, 29, 22, 0.62)';
      ctx.fill('evenodd');
      ctx.restore();

      // Subtle rule-of-thirds guides inside circle while dragging
      if (isDragging) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.clip();
        ctx.strokeStyle = 'rgba(245, 220, 142, 0.35)';
        ctx.lineWidth = 1;
        for (let i = 1; i <= 2; i++) {
          const gx = (w / 3) * i;
          const gy = (h / 3) * i;
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(w, gy);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Crisp Champagne Gold circular ring
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = '#D4AF37';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else {
      // Cover banner rectangular guide + subtle grid while dragging
      if (isDragging) {
        ctx.strokeStyle = 'rgba(245, 220, 142, 0.4)';
        ctx.lineWidth = 1;
        for (let i = 1; i <= 2; i++) {
          const gx = (w / 3) * i;
          const gy = (h / 3) * i;
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(w, gy);
          ctx.stroke();
        }
      }

      // Crisp inner gold border
      ctx.strokeStyle = '#D4AF37';
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
    }

    ctx.restore();

    // Update live mini circular avatar preview for Profile Photo mode
    if (isProfile && miniPreviewCanvasRef.current) {
      const mini = miniPreviewCanvasRef.current;
      const miniCssSize = 56;
      const miniTargetPx = Math.round(miniCssSize * dpr);
      if (mini.width !== miniTargetPx || mini.height !== miniTargetPx) {
        mini.width = miniTargetPx;
        mini.height = miniTargetPx;
      }
      const mctx = mini.getContext('2d');
      if (mctx) {
        const srcX = -imgLeft / scale;
        const srcY = -imgTop / scale;
        const srcW = w / scale;
        const srcH = h / scale;
        mctx.save();
        mctx.clearRect(0, 0, miniTargetPx, miniTargetPx);
        mctx.imageSmoothingEnabled = true;
        mctx.imageSmoothingQuality = 'high';
        mctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, miniTargetPx, miniTargetPx);
        mctx.restore();
      }
    }
  }, [imageReady, frameSize, naturalSize, zoom, offset, isProfile, isDragging]);

  // Pointer handlers (mouse drag, 1-finger touch drag, 2-finger pinch zoom)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imageReady) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 1) {
      setIsDragging(true);
      dragAnchorRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originOffsetX: offset.x,
        originOffsetY: offset.y,
      };
      pinchAnchorRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchAnchorRef.current = {
        initialDistance: Math.max(dist, 1),
        initialZoom: zoom,
      };
      dragAnchorRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchAnchorRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const ratio = dist / pinchAnchorRef.current.initialDistance;
      applyZoom(pinchAnchorRef.current.initialZoom * ratio);
      return;
    }

    if (dragAnchorRef.current && dragAnchorRef.current.pointerId === e.pointerId) {
      const dx = e.clientX - dragAnchorRef.current.startX;
      const dy = e.clientY - dragAnchorRef.current.startY;
      const nextX = dragAnchorRef.current.originOffsetX + dx;
      const nextY = dragAnchorRef.current.originOffsetY + dy;

      const clamped = computeClampedTransform(
        frameSize.width,
        frameSize.height,
        naturalSize.width,
        naturalSize.height,
        zoom,
        nextX,
        nextY
      );
      setOffset({ x: clamped.x, y: clamped.y });
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (pointersRef.current.size < 2) {
      pinchAnchorRef.current = null;
    }

    if (pointersRef.current.size === 1) {
      const [remainingId, pos] = Array.from(pointersRef.current.entries())[0];
      dragAnchorRef.current = {
        pointerId: remainingId,
        startX: pos.x,
        startY: pos.y,
        originOffsetX: offset.x,
        originOffsetY: offset.y,
      };
    } else if (pointersRef.current.size === 0) {
      dragAnchorRef.current = null;
      setIsDragging(false);
    }
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!imageReady) return;
    e.preventDefault();
    const delta = -e.deltaY * 0.0015;
    applyZoom(zoom + delta);
  };

  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleConfirmCrop = () => {
    const img = loadedImageRef.current;
    if (!img || !imageReady || frameSize.width <= 0 || frameSize.height <= 0) return;

    setIsSaving(true);
    try {
      const w = frameSize.width;
      const h = frameSize.height;
      const { x: clampedX, y: clampedY, scale } = computeClampedTransform(
        w,
        h,
        naturalSize.width,
        naturalSize.height,
        zoom,
        offset.x,
        offset.y
      );

      const drawnW = naturalSize.width * scale;
      const drawnH = naturalSize.height * scale;
      const imgLeft = w / 2 + clampedX - drawnW / 2;
      const imgTop = h / 2 + clampedY - drawnH / 2;

      const srcX = Math.max(0, -imgLeft / scale);
      const srcY = Math.max(0, -imgTop / scale);
      const srcW = Math.min(naturalSize.width - srcX, w / scale);
      const srcH = Math.min(naturalSize.height - srcY, h / scale);

      const outW = isProfile ? 640 : 1280;
      const outH = isProfile ? 640 : 480;

      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = outW;
      exportCanvas.height = outH;
      const ctx = exportCanvas.getContext('2d');
      if (!ctx) return;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, outW, outH);

      const dataUrl = exportCanvas.toDataURL('image/jpeg', isProfile ? 0.88 : 0.86);
      onConfirm(dataUrl);
    } finally {
      setIsSaving(false);
    }
  };

  const zoomPercent = Math.round(zoom * 100);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#091D15]/70 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={isProfile ? 'ปรับตำแหน่งและครอบตัดรูปโปรไฟล์' : 'ปรับตำแหน่งและครอบตัดภาพหน้าปก'}
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92dvh] flex flex-col rounded-[28px] bg-[#FFFDFD] border-2 border-[#D4AF37]/80 shadow-[0_24px_64px_-16px_rgba(11,34,25,0.55)] overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 px-5 py-4 bg-[#FDF2F4] border-b border-[#EED5DC] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-extrabold text-[#1B4332] leading-tight">
              {isProfile ? 'ปรับตำแหน่งรูปโปรไฟล์' : 'ปรับตำแหน่งภาพหน้าปก'}
            </h3>
            <p className="text-xs text-[#4C6B5D] mt-0.5 truncate">
              {fileName
                ? `ไฟล์: ${fileName}`
                : isProfile
                  ? 'ลากขึ้น-ลง ซ้าย-ขวา หรือซูมเพื่อจัดกรอบใบหน้าให้พอดี'
                  : 'ลากและซูมเพื่อจัดองค์ประกอบภาพหน้าปกให้สวยงาม'}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="ยกเลิกการปรับรูป"
            className="min-w-[38px] min-h-[38px] rounded-full bg-white hover:bg-[#F7E1E6] border border-[#EED5DC] flex items-center justify-center text-[#1B4332] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Crop Stage & Controls */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          {/* Helper instruction pill */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-[#FDF2F4] border border-[#EED5DC] text-xs font-semibold text-[#1B4332]">
            <span className="inline-flex items-center gap-1.5">
              <Move className="w-3.5 h-3.5 text-[#C49B33] shrink-0" />
              <span>ลากภาพได้อิสระทั้งแนวตั้งและแนวนอน</span>
            </span>
            <button
              type="button"
              onClick={handleReset}
              disabled={!imageReady}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white hover:bg-[#F8E2E7] border border-[#D4AF37]/45 text-[11px] font-bold text-[#1B4332] cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3 h-3 text-[#C49B33]" />
              <span>รีเซ็ตตำแหน่ง</span>
            </button>
          </div>

          {/* Interactive Live Preview Crop Viewport */}
          <div className="flex flex-col items-center justify-center">
            {imageError ? (
              <div className="w-full py-12 px-4 rounded-2xl bg-[#FDF2F4] border border-rose-200 text-center text-sm font-semibold text-rose-700">
                {imageError}
              </div>
            ) : (
              <div
                ref={stageRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUpOrCancel}
                onPointerCancel={handlePointerUpOrCancel}
                onWheel={handleWheelZoom}
                className={`relative select-none touch-none overflow-hidden rounded-2xl bg-[#0D241B] shadow-inner border border-[#D4AF37]/50 ${
                  isDragging ? 'cursor-grabbing' : 'cursor-grab'
                } ${
                  isProfile
                    ? 'w-full max-w-[290px] sm:max-w-[320px] aspect-square'
                    : 'w-full aspect-[16/6]'
                }`}
              >
                <canvas
                  ref={canvasRef}
                  className="w-full h-full block"
                  aria-label="พื้นที่ปรับตำแหน่งและครอบตัดรูปภาพ"
                />

                {!imageReady && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#0D241B]/75 text-xs font-bold text-[#F5DC8E]">
                    กำลังเตรียมรูปภาพ...
                  </div>
                )}
              </div>
            )}

            {/* Live Circular Avatar Thumbnail Preview (Profile Photo Mode) */}
            {isProfile && !imageError && (
              <div className="mt-3.5 w-full flex items-center justify-center gap-3 px-3.5 py-2.5 rounded-2xl bg-[#FDF2F4]/80 border border-[#EED5DC]">
                <div className="p-[2px] rounded-full bg-gradient-to-br from-[#F3D88B] via-[#D4AF37] to-[#9B7218] shrink-0">
                  <div className="p-[2px] rounded-full bg-white">
                    <canvas
                      ref={miniPreviewCanvasRef}
                      className="w-12 h-12 sm:w-14 sm:h-14 rounded-full block bg-[#0D241B]"
                      aria-label="ตัวอย่างรูปโปรไฟล์จริงแบบวงกลม"
                    />
                  </div>
                </div>
                <div className="text-left min-w-0">
                  <p className="text-xs font-extrabold text-[#1B4332]">ตัวอย่างรูปโปรไฟล์จริง</p>
                  <p className="text-[11px] text-[#4C6B5D] leading-snug">
                    รูปที่บันทึกจะตรงกับกรอบวงกลมด้านบนทุกพิกเซล
                  </p>
                </div>
              </div>
            )}

            {!isProfile && !imageError && (
              <p className="mt-2.5 text-[11px] font-medium text-[#4C6B5D] text-center">
                กรอบสี่เหลี่ยมผืนผ้าแนวนอน (16:6) แสดงตัวอย่างภาพหน้าปกจริงบนหัวโปรไฟล์
              </p>
            )}
          </div>

          {/* Zoom Controls */}
          <div className="rounded-2xl bg-[#FDF2F4] border border-[#EED5DC] px-4 py-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-[#1B4332]">
              <span>ปรับระยะซูมเข้า-ออก</span>
              <span className="px-2 py-0.5 rounded-lg bg-white border border-[#D4AF37]/45 text-[#1B4332] tabular-nums">
                {zoomPercent}%
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => applyZoom(zoom - ZOOM_STEP)}
                disabled={!imageReady || zoom <= MIN_ZOOM}
                aria-label="ซูมออก"
                className="min-w-[36px] min-h-[36px] rounded-xl bg-white hover:bg-[#F7E1E6] border border-[#D4AF37]/50 flex items-center justify-center text-[#1B4332] cursor-pointer disabled:opacity-40"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <input
                type="range"
                min={MIN_ZOOM}
                max={MAX_ZOOM}
                step={0.01}
                value={zoom}
                onChange={(e) => applyZoom(parseFloat(e.target.value))}
                disabled={!imageReady}
                aria-label="แถบเลื่อนซูมรูปภาพ"
                className="flex-1 h-2 rounded-full accent-[#1B4332] cursor-pointer"
              />
              <button
                type="button"
                onClick={() => applyZoom(zoom + ZOOM_STEP)}
                disabled={!imageReady || zoom >= MAX_ZOOM}
                aria-label="ซูมเข้า"
                className="min-w-[36px] min-h-[36px] rounded-xl bg-white hover:bg-[#F7E1E6] border border-[#D4AF37]/50 flex items-center justify-center text-[#1B4332] cursor-pointer disabled:opacity-40"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="shrink-0 px-5 py-3.5 bg-[#FFF7F8] border-t border-[#EED5DC] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[42px] px-4 rounded-xl bg-white hover:bg-[#FDF2F4] border border-[#DFC6CC] text-xs sm:text-sm font-bold text-[#1B4332] cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={handleConfirmCrop}
            disabled={!imageReady || !!imageError || isSaving}
            className="min-h-[42px] px-5 rounded-xl bg-[#D4AF37] hover:bg-[#C39B28] text-xs sm:text-sm font-extrabold text-white shadow-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Check className="w-4 h-4 stroke-[2.5]" />
            <span>{isSaving ? 'กำลังบันทึก...' : 'บันทึกและใช้งาน'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
