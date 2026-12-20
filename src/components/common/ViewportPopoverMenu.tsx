import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface ViewportPopoverMenuProps {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  preferredAlign?: 'left' | 'right';
  preferredDirection?: 'down' | 'up';
  widthPx?: number;
  maxHeightPx?: number;
  ariaLabel: string;
  className?: string;
  children: React.ReactNode;
}

const VIEWPORT_PADDING = 10;
const GAP = 6;

/**
 * Portal-based popover menu that dynamically clamps itself inside the active
 * mobile or desktop viewport (left/right/top/bottom) and scrolls smoothly,
 * preventing any language menu from clipping inside overflow-hidden cards or
 * spilling off screen edges.
 */
export const ViewportPopoverMenu: React.FC<ViewportPopoverMenuProps> = ({
  open,
  anchorRef,
  onClose,
  preferredAlign = 'left',
  preferredDirection = 'down',
  widthPx = 224,
  maxHeightPx = 280,
  ariaLabel,
  className = '',
  children,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
    ready: boolean;
  }>({
    top: 0,
    left: 0,
    width: widthPx,
    maxHeight: maxHeightPx,
    ready: false,
  });

  useLayoutEffect(() => {
    if (!open || typeof window === 'undefined') return;

    const updatePosition = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      const clampedWidth = Math.min(widthPx, Math.max(168, vw - VIEWPORT_PADDING * 2));

      // Horizontal alignment clamped strictly inside [VIEWPORT_PADDING, vw - clampedWidth - VIEWPORT_PADDING]
      let left = preferredAlign === 'right' ? rect.right - clampedWidth : rect.left;
      left = Math.max(VIEWPORT_PADDING, Math.min(left, vw - clampedWidth - VIEWPORT_PADDING));

      const spaceBelow = Math.max(0, vh - rect.bottom - GAP - VIEWPORT_PADDING);
      const spaceAbove = Math.max(0, rect.top - GAP - VIEWPORT_PADDING);

      // Decide vertical direction cleanly based on available space
      let openUp = preferredDirection === 'up';
      if (openUp && spaceAbove < 140 && spaceBelow > spaceAbove) {
        openUp = false;
      } else if (!openUp && spaceBelow < 160 && spaceAbove > spaceBelow) {
        openUp = true;
      }

      const viewportMaxH = Math.min(maxHeightPx, Math.floor(vh * 0.58));
      const availableVertical = openUp ? spaceAbove : spaceBelow;
      const finalMaxHeight = Math.max(120, Math.min(viewportMaxH, availableVertical));

      const actualMenuHeight = Math.min(
        menuRef.current?.scrollHeight ?? finalMaxHeight,
        finalMaxHeight
      );

      let top = openUp ? rect.top - GAP - actualMenuHeight : rect.bottom + GAP;
      top = Math.max(VIEWPORT_PADDING, Math.min(top, vh - actualMenuHeight - VIEWPORT_PADDING));

      setCoords({
        top,
        left,
        width: clampedWidth,
        maxHeight: finalMaxHeight,
        ready: true,
      });
    };

    updatePosition();
    const raf = window.requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, anchorRef, preferredAlign, preferredDirection, widthPx, maxHeightPx]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (ev: PointerEvent) => {
      const target = ev.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, anchorRef, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={ariaLabel}
      data-no-stage-swipe="true"
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: `${coords.width}px`,
        maxHeight: `${coords.maxHeight}px`,
        opacity: coords.ready ? 1 : 0,
      }}
      className={`z-[320] pointer-events-auto overflow-y-auto overscroll-contain rounded-2xl p-1.5 shadow-2xl ${className}`}
    >
      {children}
    </div>,
    document.body
  );
};
