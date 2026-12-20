// ProFaceSculptConfig.ts — ค่าปรับโครงหน้า 3 มิติ 16 จุดละเอียด (แยกชาย/หญิงอิสระ)
export interface ProFaceSculptSettings {
  // 1. โซนโครงหน้า (Contour)
  jawReduction: number;     // ลดกรามล่าง (0 ถึง 100)
  cheekboneSlim: number;    // ลดโหนกแก้มด้านข้าง (-30 ถึง 100)
  chinLength: number;       // ความยาวคาง (-50 สั้น ถึง +50 ยาว)
  foreheadHeight: number;   // หน้าผาก (-50 แคบ ถึง +50 กว้าง)
  jawlineSharp: number;     // ความคมสันกราม (สำหรับผู้ชาย 0 - 100)

  // 2. โซนดวงตาและคิ้ว (Eyes & Brows)
  eyeSize: number;          // ขนาดดวงตา (-30 ถึง 50)
  eyeDistance: number;      // ระยะห่างตา (-30 ชิด ถึง +30 ห่าง)
  eyeTilt: number;          // มุมหางตา (-30 ตาตก ถึง +30 ตาเฉี่ยว)
  eyebrowArch: number;      // ทรงคิ้ว (-50 ถึง 50)

  // 3. โซนจมูกและปาก (Nose & Lips)
  noseBridge: number;       // สันจมูกโด่ง (0 ถึง 100)
  noseWing: number;         // ลดปีกจมูก (0 ถึง 100)
  mouthSmile: number;       // ยกมุมปากยิ้ม (-30 ถึง 50)
  lipTint: number;          // สีปากระเรื่อ (0 = สีปากจริง 100%)

  // 4. โซนผิวพรรณ (Skin Retouch)
  skinSmooth: number;       // ผิวเนียน (0 ถึง 100)
  underEyeErase: number;    // ลดถุงใต้ตาและร่องแก้ม (0 ถึง 100)
  matteOilControl: number;  // คุมความมันบนใบหน้า (0 ถึง 100)
}

// พรีเซ็ตโปรไฟล์หญิง vs ชาย (ครบ 16 พารามิเตอร์)
export const PRO_FACE_PRESETS: Record<'female' | 'male', ProFaceSculptSettings> = {
  female: {
    jawReduction: 30,
    cheekboneSlim: 25,
    chinLength: 8,
    foreheadHeight: 0,
    jawlineSharp: 10,
    eyeSize: 15,
    eyeDistance: 0,
    eyeTilt: 8,
    eyebrowArch: 5,
    noseBridge: 20,
    noseWing: 22,
    mouthSmile: 15,
    lipTint: 30,
    skinSmooth: 55,
    underEyeErase: 50,
    matteOilControl: 20,
  },
  male: {
    jawReduction: 8,        // ลดกรามนิดเดียวพอให้เข้ารูป ไม่หน้าแหลม
    cheekboneSlim: 0,       // คงโหนกแก้มผู้ชายให้ดูแมนสมจริง
    chinLength: 0,
    foreheadHeight: 0,
    jawlineSharp: 45,       // เน้นสันกรามคมเข้ม
    eyeSize: 0,
    eyeDistance: 0,
    eyeTilt: 0,
    eyebrowArch: 0,
    noseBridge: 12,
    noseWing: 8,
    mouthSmile: 5,
    lipTint: 0,             // ปิดสีปาก 100% คงสีปากธรรมชาติ
    skinSmooth: 25,
    underEyeErase: 45,
    matteOilControl: 65,    // ซับความมันให้หน้าหล่อเนียนแบบแมตต์
  },
};

// รายการเมนูสไลเดอร์แบ่งตามหมวดหมู่ (จัดวางเหมือน CapCut เป๊ะ)
export const SCULPT_MENU_CATEGORIES = [
  {
    category: 'โครงหน้า',
    items: [
      { key: 'jawReduction', label: 'ลดกราม', min: 0, max: 100 },
      { key: 'cheekboneSlim', label: 'ลดโหนกแก้ม', min: -30, max: 100 },
      { key: 'chinLength', label: 'คาง', min: -50, max: 50 },
      { key: 'foreheadHeight', label: 'หน้าผาก', min: -50, max: 50 },
      { key: 'jawlineSharp', label: 'สันกรามคม', min: 0, max: 100 },
    ],
  },
  {
    category: 'ตา & คิ้ว',
    items: [
      { key: 'eyeSize', label: 'ขนาดตา', min: -30, max: 50 },
      { key: 'eyeDistance', label: 'ระยะห่างตา', min: -30, max: 30 },
      { key: 'eyeTilt', label: 'มุมหางตา', min: -30, max: 30 },
      { key: 'eyebrowArch', label: 'ทรงคิ้ว', min: -50, max: 50 },
    ],
  },
  {
    category: 'จมูก & ปาก',
    items: [
      { key: 'noseBridge', label: 'สันจมูกโด่ง', min: 0, max: 100 },
      { key: 'noseWing', label: 'ปีกจมูกเรียว', min: 0, max: 100 },
      { key: 'mouthSmile', label: 'มุมปากยิ้ม', min: -30, max: 50 },
      { key: 'lipTint', label: 'สีปากระเรื่อ', min: 0, max: 100 },
    ],
  },
  {
    category: 'ผิวพรรณ',
    items: [
      { key: 'skinSmooth', label: 'ผิวเนียน', min: 0, max: 100 },
      { key: 'underEyeErase', label: 'ลดใต้ตา/ร่องแก้ม', min: 0, max: 100 },
      { key: 'matteOilControl', label: 'ซับความมัน', min: 0, max: 100 },
    ],
  },
] as const;
