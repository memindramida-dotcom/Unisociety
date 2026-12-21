import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface SectionErrorBoundaryProps {
  sectionName?: string;
  compact?: boolean;
  children: React.ReactNode;
}

interface SectionErrorBoundaryState {
  hasError: boolean;
}

/**
 * Scoped Error Boundary that prevents a single card, link preview, or page
 * section from blanking out the entire UniSociety shell. Renders zero extra
 * wrapper DOM nodes when healthy so existing layout/CSS stays 100% identical.
 */
export class SectionErrorBoundary extends React.Component<
  SectionErrorBoundaryProps,
  SectionErrorBoundaryState
> {
  constructor(props: SectionErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): SectionErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    const label = this.props.sectionName || 'Section';
    console.error(`[SectionErrorBoundary:${label}]`, error, info);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false });
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const label = this.props.sectionName || 'ส่วนนี้';

    if (this.props.compact) {
      return (
        <div
          role="alert"
          className="mt-2 flex items-center justify-between gap-2 rounded-2xl border border-[#D4AF37]/50 bg-[#FDF2F4] px-3.5 py-2.5 text-xs text-[#1B4332]"
        >
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <ShieldAlert className="h-4 w-4 shrink-0 text-[#9C761C]" />
            <span>ไม่สามารถแสดง{label}ได้ชั่วคราว</span>
          </span>
          <button
            type="button"
            onClick={this.handleRetry}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-[#D4AF37]/60 bg-white px-2.5 py-1 text-[11px] font-bold text-[#1B4332] hover:bg-[#FFF9E8]"
          >
            <RefreshCw className="h-3 w-3" />
            <span>ลองใหม่</span>
          </button>
        </div>
      );
    }

    return (
      <div
        role="alert"
        className="flex min-h-[260px] w-full items-center justify-center p-5 text-[#1B4332]"
      >
        <div className="w-full max-w-md space-y-3.5 rounded-3xl border-2 border-[#D4AF37]/60 bg-white p-6 text-center shadow-lg">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1B4332] text-[#F6DE92]">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <h2 className="text-base font-extrabold text-[#1B4332]">
            ไม่สามารถแสดง{label}ได้ชั่วคราว
          </h2>
          <p className="text-xs leading-relaxed text-[#4A6459]">
            เมนูอื่นของ UniSociety ยังใช้งานได้ตามปกติ กรุณากดลองใหม่เพื่อโหลดส่วนนี้อีกครั้ง
          </p>
          <button
            type="button"
            onClick={this.handleRetry}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-[#D4AF37]/70 bg-[#1B4332] px-4 py-2 text-xs font-extrabold text-[#F6DE92] hover:bg-[#143326]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>ลองใหม่</span>
          </button>
        </div>
      </div>
    );
  }
}
