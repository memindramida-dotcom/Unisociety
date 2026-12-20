import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface FirebaseErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class FirebaseErrorBoundary extends React.Component<
  { children: React.ReactNode },
  FirebaseErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): FirebaseErrorBoundaryState {
    let readable = 'เกิดข้อผิดพลาดชั่วคราวในการซิงก์ข้อมูล กรุณาลองโหลดใหม่อีกครั้ง';
    if (error?.message) {
      if (error.message.includes('Quota exceeded')) {
        readable = 'โควต้าการใช้งานฐานข้อมูลคลาวด์วันนี้เต็มแล้ว กรุณาลองใหม่ในวันถัดไป';
      } else if (error.message.includes('permission-denied') || error.message.includes('Missing or insufficient permissions')) {
        readable = 'สิทธิ์การเข้าถึงข้อมูลบัญชีไม่ตรงกัน กรุณาเข้าสู่ระบบใหม่อีกครั้ง';
      }
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('App ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] bg-[#FDF2F4] text-[#1B4332] flex items-center justify-center p-5">
          <div className="w-full max-w-md rounded-3xl bg-white border-2 border-[#D4AF37]/70 shadow-xl p-6 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#1B4332] text-[#F6DE92] flex items-center justify-center">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-extrabold text-[#1B4332]">
              ไม่สามารถแสดงหน้านี้ได้ชั่วคราว
            </h1>
            <p className="text-sm text-[#4A6459] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-[#F6DE92] border border-[#D4AF37]/70 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>โหลดหน้าใหม่</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
