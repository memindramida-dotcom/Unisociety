import React, { useState } from 'react';
import { X } from 'lucide-react';
import { QUICK_TOOLS } from '../../config/popsocialData';
import type { PopSocialRouteId, QuickToolItem } from '../../types/popsocial';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAppLanguage } from '../../context/AppLanguageContext';
import AutoBeautyProfileEngine from '../AutoBeautyProfileEngine';

interface QuickToolsBarProps {
  onNavigate: (route: PopSocialRouteId, toolContext?: string) => void;
  onOpenPagesAndGroups?: () => void;
}

export const QuickToolsBar: React.FC<QuickToolsBarProps> = ({
  onNavigate,
  onOpenPagesAndGroups,
}) => {
  const { setSettingsModalOpen, announce } = useAccessibility();
  const { t } = useAppLanguage();
  const [beautyModalOpen, setBeautyModalOpen] = useState(false);

  const handleToolClick = (tool: QuickToolItem) => {
    const loc = t.quickTools[tool.id];
    if (tool.actionType === 'accessibility') {
      announce(t.settingsTitle);
      setSettingsModalOpen(true);
      return;
    }
    if (tool.targetRoute) {
      announce(loc.label);
      onNavigate(tool.targetRoute, tool.id);
    }
  };

  return (
    <>
      <section
        aria-label={t.quickToolsHeading}
        className="glass-pearl rounded-[22px] p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-sm sm:text-base font-bold text-[#0E4D34] tracking-tight">
            {t.quickToolsHeading}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenPagesAndGroups && (
              <button
                type="button"
                onClick={() => {
                  announce('เปิดหน้าเพจและคอมมูนิตี้ PopSocial');
                  onOpenPagesAndGroups();
                }}
                className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#FF85CE] via-[#F6D87E] to-[#D4AF37] hover:brightness-105 text-[#102E21] border border-[#D4AF37] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer"
              >
                <span>📄 เพจ & คอมมูนิตี้ (Pages & Groups)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setBeautyModalOpen(true);
                announce('เปิดหน้าตั้งค่าฟิลเตอร์ประจำตัว Auto-Beauty ID');
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#134632] hover:bg-[#0c2d20] text-[#f6d87e] border border-[#D4AF37]/70 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <span>✨ ตั้งค่าฟิลเตอร์ประจำตัว (Auto-Beauty ID)</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
          {QUICK_TOOLS.map((tool) => {
            const loc = t.quickTools[tool.id];
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => handleToolClick(tool)}
                className="min-h-[46px] px-3 py-2.5 rounded-xl btn-champagne-soft text-xs sm:text-[13.5px] font-semibold text-[#153A2B] flex items-center justify-center text-center transition-all duration-150 hover:shadow-sm active:scale-[0.98] cursor-pointer whitespace-nowrap"
              >
                <span className="truncate">{loc.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {beautyModalOpen && (
        <div
          className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs overflow-y-auto flex items-start sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="ตั้งค่าฟิลเตอร์ประจำตัว (Auto-Beauty ID)"
          onClick={() => setBeautyModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md mx-auto sm:rounded-3xl overflow-hidden shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setBeautyModalOpen(false)}
              aria-label="ปิดหน้าต่างตั้งค่าฟิลเตอร์ประจำตัว"
              className="fixed sm:absolute top-3 right-3 z-30 w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 text-[#f6d87e] border border-[#f6d87e]/50 flex items-center justify-center shadow-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <AutoBeautyProfileEngine />
          </div>
        </div>
      )}
    </>
  );
};
