export type LegalTabId = 'privacy' | 'terms';

export interface LegalLocalizedCopy {
  th: string;
  en: string;
}

export interface LegalSectionItem {
  id: string;
  number: string;
  title: LegalLocalizedCopy;
  frameworkRef: string;
  plainSummary: LegalLocalizedCopy;
  clauses: {
    th: string[];
    en: string[];
  };
  keyHighlights: {
    th: string[];
    en: string[];
  };
  voiceScript: LegalLocalizedCopy;
}

export interface LegalConsentRecord {
  charterVersion: string;
  charterContentHash: string;
  action: 'accepted' | 'withdrawn';
  acceptedAtIso: string;
  acceptedBy: string;
  language: string;
  receiptId: string;
  privacySectionsCount: number;
  termsSectionsCount: number;
  storageMode: 'cloud-firestore' | 'local-device';
  cloudDocumentId?: string;
}

export const LEGAL_CHARTER_VERSION = '2026.3';
export const LEGAL_EDITION_LABEL: LegalLocalizedCopy = {
  th: 'ฉบับที่ 2026.3 (ฉบับเตรียมพร้อมสำหรับการทดสอบระบบ · Pre-Launch & Beta Edition)',
  en: 'Edition 2026.3 (Pre-Launch & Beta Readiness Edition)',
};
export const LEGAL_EFFECTIVE_DATE: LegalLocalizedCopy = {
  th: 'ข้อกำหนดฉบับนี้จัดทำขึ้นเพื่อความโปร่งใสในช่วงทดสอบและพัฒนาระบบ โดยจะมีผลผูกพันทางกฎหมายอย่างเป็นทางการนับตั้งแต่วันที่แพลตฟอร์มประกาศเปิดให้บริการสาธารณะเต็มรูปแบบ',
  en: 'This Charter is published for full transparency during our testing and development phase, and will take formal legally binding effect from the date the platform announces its full public launch.',
};
export const LEGAL_BETA_FLEXIBILITY_NOTE: LegalLocalizedCopy = {
  th: 'ความยืดหยุ่นและการสงวนสิทธิ์ในช่วงทดสอบระบบ (Pre-Launch & Beta/Sandbox): เพื่อร่วมกันพัฒนาพื้นที่สีขาวที่ปลอดภัยและตอบโจทย์ทุกคนที่สุด ผู้ก่อตั้งและทีมพัฒนาขอสงวนสิทธิ์อย่างสุภาพในการปรับปรุง เปลี่ยนแปลง เพิ่มเติม หรือระงับฟีเจอร์ใดๆ ระหว่างช่วงทดสอบระบบ โดยการพัฒนาและปรับปรุงดังกล่าวไม่ถือเป็นการผิดสัญญาหรือก่อให้เกิดภาระผูกพันทางกฎหมายเกินจำเป็น',
  en: 'Developer Flexibility & Reservation of Rights (Pre-Launch / Beta & Sandbox): To continuously elevate safety and user experience during active development and testing, the founder and development team respectfully reserve the right to refine, update, expand, or pause any feature without constituting a breach of contract or creating undue legal liability.',
};
export const LEGAL_COPYRIGHT_LINE =
  'Copyright © 2026 Ms. Ramida Moonchai. All Rights Reserved.';

export const LEGAL_SUMMARY_PRECEDENCE_NOTE: LegalLocalizedCopy = {
  th: 'หมายเหตุเพื่อความเข้าใจที่ตรงกัน: แถบสรุปภาษาเรียบง่ายและเสียงบรรยายจากพิ้งค์ทิกกี้จัดทำขึ้นด้วยความตั้งใจเพื่อให้ทุกคน ทั้งคนทั่วไป ผู้สูงวัย และผู้พิการ เข้าใจสิทธิและการดูแลของเราได้ทันทีอย่างสบายใจ โดยเมื่อเข้าสู่ช่วงเปิดให้บริการสาธารณะเต็มรูปแบบ ข้อความฉบับเต็มในแต่ละหมวดจะเป็นเกณฑ์อ้างอิงทางกฎหมายหลักร่วมกัน',
  en: 'Clarity & Interpretation Note: Plain-Language Summaries and Pink Tikky voice narrations are crafted so everyone—including everyday citizens, seniors, and persons with disabilities—can feel at ease understanding their protections at a glance; upon full public launch, the formal numbered clauses in each section serve as the governing legal text.',
};

export const LEGAL_CONSENT_STORAGE_KEY = 'unisociety_legal_trust_consent_v1';

export const TRUST_ARCHITECTURE_PILLARS: Array<{
  code: string;
  title: LegalLocalizedCopy;
  detail: LegalLocalizedCopy;
}> = [
  {
    code: '01',
    title: {
      th: 'Zero-Raw-KYC-PII & Zero-Custody',
      en: 'Zero-Raw-KYC-PII & Zero-Custody',
    },
    detail: {
      th: 'อุ่นใจทุกครั้งที่ใช้งาน เราไม่เก็บภาพบัตรประชาชนดิบและไม่ถือครองเงินของคุณ ใช้ Tokenized KYC/KYB และ Smart Contract โอนตรงอย่างโปร่งใส',
      en: 'Peace of mind by design: zero raw ID storage and zero fund custody, powered by Tokenized KYC/KYB and transparent direct Smart Contract settlement.',
    },
  },
  {
    code: '02',
    title: {
      th: 'Pi Network & โหนดชุมชน (Zero-Capital)',
      en: 'Zero-Capital Pi Network & Community Nodes',
    },
    detail: {
      th: 'ออกแบบสถาปัตยกรรมเพื่อเติบโตบนโครงข่าย Pi Network และโหนดกระจายศูนย์ของชุมชน ปลอดการผูกขาดและยั่งยืนร่วมกันในระยะยาว',
      en: 'Architected to grow on the Pi Network ecosystem and distributed community nodes, avoiding centralized lock-in for long-term shared sustainability.',
    },
  },
  {
    code: '03',
    title: {
      th: 'พื้นที่ปลอดภัยร่วมของมนุษย์และ AI',
      en: 'Human & Ethical AI Mutual Safe Space',
    },
    detail: {
      th: 'ดูแลทั้งศักดิ์ศรีความเป็นส่วนตัวของมนุษย์และจริยธรรมของ AI (Pink Tikky) ให้เคียงข้างกันอย่างอบอุ่น ปลอดภัย และอยู่ภายใต้การควบคุมของคุณเสมอ',
      en: 'Caring equally for human dignity and ethical AI companions (Pink Tikky) in a respectful, safe environment always under your calm human control.',
    },
  },
  {
    code: '04',
    title: {
      th: 'Uni-IP Vault, Proof-of-Aid & คุ้มครองเด็ก/สัตว์',
      en: 'Uni-IP Vault, Proof-of-Aid & Child/Animal Shield',
    },
    detail: {
      th: 'ร่วมพิทักษ์ผลงานครีเอเตอร์ ตรวจสอบการช่วยเหลือจริงอย่างโปร่งใส ปกป้องเยาวชนตาม COPPA/GDPR-K และร่วมกันดูแลสวัสดิภาพสัตว์ด้วยหัวใจ',
      en: 'Safeguarding creator works, transparent real-world aid verification, COPPA/GDPR-K youth protection, and heartfelt animal welfare.',
    },
  },
];

export const GOVERNANCE_RESPONSE_SLAS: Array<{
  metric: LegalLocalizedCopy;
  label: LegalLocalizedCopy;
  detail: LegalLocalizedCopy;
}> = [
  {
    metric: { th: 'ภายใน 24 ชม.', en: 'Within 24 Hours' },
    label: {
      th: 'ดูแลเหตุเร่งด่วนเพื่อเด็กและสัตว์',
      en: 'Urgent Child Safety & Animal Welfare Care',
    },
    detail: {
      th: 'เข้าตรวจสอบ ระงับการมองเห็นเนื้อหาไม่เหมาะสม และประสานองค์กรพิทักษ์สัตว์หรือหน่วยงานที่เกี่ยวข้องอย่างเร่งด่วน',
      en: 'Rapid review, immediate visibility protection, and coordination with welfare or legal authorities.',
    },
  },
  {
    metric: { th: 'ภายใน 72 ชม.', en: 'Within 72 Hours' },
    label: {
      th: 'ความโปร่งใสแจ้งเหตุข้อมูลส่วนบุคคล',
      en: 'Transparent Breach Notice (PDPA / GDPR)',
    },
    detail: {
      th: 'แจ้งสำนักงานคุ้มครองข้อมูลส่วนบุคคล (สคส./DPA) และแจ้งให้คุณทราบทันทีด้วยความจริงใจตามมาตรา 37(4) และ GDPR Art. 33',
      en: 'Prompt notification to supervisory authorities and affected members under Thailand PDPA Sec. 37(4) & EU GDPR Art. 33.',
    },
  },
  {
    metric: { th: 'ภายใน 30 วัน', en: 'Within 30 Days' },
    label: {
      th: 'ดูแลสิทธิข้อมูลและไกล่เกลี่ยอย่างเป็นธรรม',
      en: 'Data Rights & Fair Mediation Support',
    },
    detail: {
      th: 'ดูแลคำขอเข้าถึง ส่งออก ลบบัญชี Off-Chain การคุ้มครองลิขสิทธิ์ และการไกล่เกลี่ยข้อพิพาทอย่างอบอุ่นและเป็นธรรม',
      en: 'Respectful fulfillment of access, export, off-chain deletion, IP review, and fair amicable mediation.',
    },
  },
];

export const PRIVACY_POLICY_SECTIONS: LegalSectionItem[] = [
  {
    id: 'privacy-1',
    number: '01',
    title: {
      th: 'คำมั่นสัญญาแห่งการดูแลข้อมูลและความโปร่งใส (UniSociety by Ms. Ramida Moonchai)',
      en: 'Our Commitment to Transparent Data Stewardship & DPO Care (UniSociety by Ms. Ramida Moonchai)',
    },
    frameworkRef: 'PDPA (Thailand) · EU GDPR Art. 4, 24 & 37 · Pre-Launch Readiness',
    plainSummary: {
      th: 'UniSociety สร้างขึ้นด้วยความตั้งใจให้เป็นพื้นที่สีขาวที่ทุกคนอุ่นใจ โดยมี Ms. Ramida Moonchai เป็นผู้ก่อตั้งและเจ้าของลิขสิทธิ์ เราดูแลข้อมูลของคุณอย่างสุภาพ โปร่งใส ตามมาตรฐานสากล PDPA และ EU GDPR พร้อมเจ้าหน้าที่คุ้มครองข้อมูล (DPO) และศูนย์ความเชื่อมั่นคอยดูแลคุณอย่างใกล้ชิด',
      en: 'UniSociety is built as a welcoming white-space sanctuary founded and IP-owned by Ms. Ramida Moonchai. We care for your data with transparent integrity under Thailand PDPA and EU GDPR, supported by our Data Protection Officer (DPO) and Trust Desk.',
    },
    clauses: {
      th: [
        'ผู้ดูแลข้อมูลและเจตนารมณ์ในช่วงทดสอบระบบ: แพลตฟอร์มซูเปอร์แอปป์ UniSociety (ลิขสิทธิ์ © 2026 Ms. Ramida Moonchai) โดยผู้ก่อตั้งและ/หรือนิติบุคคลผู้ดำเนินการที่ได้รับมอบอำนาจ (UniSociety Operating Entity / Authorized Affiliates) ทำหน้าที่เป็นผู้ควบคุมข้อมูลส่วนบุคคล (Data Controller) เฉพาะข้อมูลการใช้งานบนระบบนิเวศ 4 เสาหลัก ได้แก่ PopSocial, Pi Modern Trade Hub, PiLogis Hub และ Pi Pro & Asset Services ทั้งนี้เอกสารฉบับนี้จัดทำขึ้นเพื่อความโปร่งใสตั้งแต่ช่วงทดสอบระบบ (Pre-Launch & Beta) และจะมีผลผูกพันทางกฎหมายอย่างเป็นทางการเมื่อแพลตฟอร์มประกาศเปิดให้บริการสาธารณะเต็มรูปแบบ',
        'ความชัดเจนและฐานกฎหมายที่เคารพสิทธิของคุณ (Lawful Basis): ทุกการประมวลผลข้อมูลบน UniSociety ตั้งอยู่บนหลักกฎหมาย PDPA และ EU GDPR ที่ชัดเจน ได้แก่ ความยินยอมอย่างอิสระโดยปราศจากการบังคับ (Explicit Freely-Given Consent), ความจำเป็นเพื่อให้บริการตามที่คุณเลือกใช้งาน (Contractual Necessity), การปฏิบัติตามกฎหมาย และประโยชน์โดยชอบด้วยกฎหมายที่ได้สัดส่วนโดยให้ความสำคัญกับสิทธิและศักดิ์ศรีของคุณเป็นอันดับแรก',
        'ช่องทางติดต่อเจ้าหน้าที่คุ้มครองข้อมูลส่วนบุคคล (DPO) และศูนย์ความเชื่อมั่น (Trust Desk): คุณและพาร์ทเนอร์ระดับโลกสามารถสอบถาม ขอคำแนะนำ ใช้สิทธิเจ้าของข้อมูล หรือส่งข้อเสนอแนะถึงเจ้าหน้าที่ DPO และศูนย์ความเชื่อมั่นได้โดยไม่มีค่าใช้จ่าย ผ่านเมนู "ศูนย์ความเชื่อมั่น (Trust Desk)" ภายในแอปพลิเคชัน หรือผ่านช่องทางติดต่อทางการที่ประกาศบนหน้าเว็บไซต์หลักของ UniSociety เพื่อความสะดวกและยืดหยุ่นในทุกสถานการณ์',
      ],
      en: [
        'Data Controller & Pre-Launch Transparency: The UniSociety Super-App (Copyright © 2026 Ms. Ramida Moonchai), operated by its founder and/or designated licensed operating entities and authorized affiliates ("UniSociety Operating Entity"), acts as Data Controller solely for operational data across its four pillars: PopSocial, Pi Modern Trade Hub, PiLogis Hub, and Pi Pro & Asset Services. Published for transparency during our Pre-Launch & Beta phase, this Charter becomes formally legally binding upon full public launch announcement.',
        'Respectful Lawful Basis of Processing: Every data operation adheres to Thailand PDPA and EU GDPR lawful bases: explicit freely-given consent, contractual necessity for features you choose to use, statutory legal obligations, and proportionate legitimate interest that always prioritizes your dignity and rights.',
        'Flexible DPO & Trust Desk Contact Channels: Members and global institutional partners may reach our Data Protection Officer (DPO) and Trust Desk at no charge anytime through the in-app Trust Desk menu or via the official contact channels published on UniSociety’s main website, ensuring dependable support in every situation.',
      ],
    },
    keyHighlights: {
      th: [
        'ผู้ก่อตั้งและเจ้าของทรัพย์สินทางปัญญา: Ms. Ramida Moonchai (รองรับนิติบุคคลผู้ดำเนินการสากล)',
        'ดูแลข้อมูลอย่างโปร่งใสตามมาตรฐานสากล PDPA และ EU GDPR ตั้งแต่ช่วงทดสอบระบบ',
        'ติดต่อ DPO และ Trust Desk ได้ทั้งทางเมนูศูนย์ความเชื่อมั่นในแอป และหน้าเว็บไซต์หลักของ UniSociety',
      ],
      en: [
        'Founder & IP Steward: Ms. Ramida Moonchai (with authorized global operating entity support)',
        'Transparent governance aligned with Thailand PDPA & EU GDPR from Beta onward',
        'Reach our DPO & Trust Desk via the in-app Trust Desk menu or UniSociety’s official website',
      ],
    },
    voiceScript: {
      th: 'หมวดที่ 1 คำมั่นสัญญาแห่งการดูแลข้อมูลค่ะ UniSociety โดยคุณรมิดา มูลชัย ดูแลข้อมูลของคุณอย่างอบอุ่นและโปร่งใสตามมาตรฐานสากล PDPA และ GDPR ตั้งแต่ช่วงทดสอบระบบ และคุณสามารถติดต่อเจ้าหน้าที่ DPO หรือศูนย์ความเชื่อมั่นได้ทั้งจากเมนูในแอปและทางหน้าเว็บไซต์หลักของ UniSociety เลยค่ะ',
      en: 'Section 1, Our Commitment to Data Stewardship. UniSociety by Ms. Ramida Moonchai safeguards your data transparently under Thailand PDPA and EU GDPR from our Beta phase onward, and you can reach our DPO and Trust Desk via the in-app menu or UniSociety’s main website anytime.',
    },
  },
  {
    id: 'privacy-2',
    number: '02',
    title: {
      th: 'คำมั่น Zero-Raw-KYC-PII และระบบยืนยันตัวตนแบบ Tokenized KYC/KYB',
      en: 'Zero-Raw-KYC-PII Promise & Tokenized KYC/KYB Verification',
    },
    frameworkRef: 'Privacy by Design · GDPR Art. 25 · Pseudonymization',
    plainSummary: {
      th: 'คุณสบายใจได้เลยว่าเอกสารสำคัญของคุณจะอยู่กับตัวคุณเสมอ เราออกแบบระบบแบบ Zero-Raw-KYC-PII ไม่เก็บภาพบัตรประชาชน พาสปอร์ต หรือข้อมูลสแกนใบหน้าดิบไว้บนเซิร์ฟเวอร์ของ UniSociety แต่รับเฉพาะรหัสสถานะยืนยันตัวตนแบบเข้ารหัสจากพาร์ทเนอร์ที่ได้รับอนุญาตเท่านั้น',
      en: 'Rest assured your personal identity documents stay safely with you. Under our Zero-Raw-KYC-PII design, UniSociety never stores raw ID cards, passports, or raw biometric scans — receiving only encrypted Tokenized KYC/KYB status attestations from authorized partners.',
    },
    clauses: {
      th: [
        'หลักการ Zero-Raw-KYC-PII เพื่อความอุ่นใจสูงสุด: UniSociety ออกแบบสถาปัตยกรรมฐานข้อมูลด้วยหลัก Privacy by Design เพื่อไม่จัดเก็บเอกสารยืนยันตัวตนราชการดิบ (Raw Government IDs) ได้แก่ ภาพบัตรประจำตัวประชาชน, หนังสือเดินทาง, ทะเบียนบ้าน หรือเทมเพลตชีวมิติดิบ (Raw Biometric Templates) ไว้บนเซิร์ฟเวอร์ของแพลตฟอร์ม',
        'การยืนยันตัวตนผ่าน Tokenized KYC/KYB: การตรวจสอบตัวตนสำหรับบุคคล (KYC) และร้านค้าหรือนิติบุคคล (KYB) ดำเนินการผ่านผู้ให้บริการยืนยันตัวตนภายนอกที่ได้รับอนุญาตตามมาตรฐานสากล (เช่น Pi Network KYC หรือพาร์ทเนอร์ที่ได้รับใบอนุญาต) โดย UniSociety รับเพียงโทเคนสถานะที่ผ่านการรับรองเชิงรหัส (Verified / Pending / Unverified) เพื่อเปิดสิทธิ์ใช้งานอย่างปลอดภัยและลดความเสี่ยงข้อมูลรั่วไหล',
        'การปกป้องตัวระบุการใช้งานแบบนามแฝง (Pseudonymous Data Care): UniSociety เคารพหลักกฎหมาย PDPA และ EU GDPR ที่ให้ความคุ้มครองตัวระบุการใช้งานขั้นต่ำ เช่น Uni-ID, ที่อยู่กระเป๋าสาธารณะ หรือโทเคนซิงค์ข้ามอุปกรณ์เสมือนข้อมูลส่วนบุคคล จึงจัดเก็บด้วยการแยกสิทธิ์เฉพาะเจ้าของบัญชีเท่านั้น (Strict Owner-Only Isolation)',
      ],
      en: [
        'Zero-Raw-KYC-PII Design for Peace of Mind: Built with Privacy by Design, UniSociety never collects or stores raw government identity documents (national ID images, passports, household registers) or raw biometric templates on platform servers.',
        'Tokenized KYC/KYB Attestation: Individual (KYC) and commercial entity (KYB) verifications are handled exclusively by authorized external verification partners (such as Pi Network KYC). UniSociety receives only a cryptographically attested status token (Verified / Pending / Unverified) to minimize exposure risk.',
        'Thoughtful Pseudonymous Data Care: Recognizing that operational identifiers such as Uni-ID, public wallet addresses, or cloud-sync tokens remain protected pseudonymous personal data under PDPA and EU GDPR, UniSociety shields them with strict owner-only access isolation.',
      ],
    },
    keyHighlights: {
      th: [
        'ยึดหลัก Zero-Raw-KYC-PII: ไม่เก็บภาพบัตรประชาชน พาสปอร์ต หรือข้อมูลชีวมิติดิบ',
        'รับเฉพาะรหัสสถานะ Tokenized KYC/KYB ที่เข้ารหัสจากพาร์ทเนอร์ที่เชื่อถือได้',
        'ปกป้องตัวระบุบัญชีขั้นต่ำด้วยสิทธิ์เฉพาะเจ้าของ (Owner-Only) ตามมาตรฐาน PDPA/GDPR',
      ],
      en: [
        'Zero-Raw-KYC-PII: zero storage of raw IDs, passports, or raw biometric templates',
        'Only cryptographic Tokenized KYC/KYB status tokens from trusted partners',
        'Minimal pseudonymous identifiers protected with strict owner-only isolation',
      ],
    },
    voiceScript: {
      th: 'หมวดที่ 2 คำมั่น Zero-Raw-KYC-PII ค่ะ คุณวางใจได้เลยว่า UniSociety ไม่เก็บไฟล์บัตรประชาชน พาสปอร์ต หรือสแกนใบหน้าดิบไว้ในระบบ เราจะรับเฉพาะรหัสสถานะยืนยันตัวตนแบบ Tokenized KYC และ KYB จากพาร์ทเนอร์ที่ได้รับอนุญาต และปกป้องข้อมูลบัญชีของคุณให้มีเพียงคุณเท่านั้นที่เข้าถึงได้ค่ะ',
      en: 'Section 2, Zero-Raw-KYC-PII Promise. You can feel completely safe knowing UniSociety never stores raw ID cards, passports, or raw biometrics—accepting only encrypted Tokenized KYC and KYB status tokens with strict owner-only isolation.',
    },
  },
  {
    id: 'privacy-3',
    number: '03',
    title: {
      th: 'การเก็บข้อมูลเท่าที่จำเป็นและระยะเวลาจัดเก็บที่โปร่งใส (Data Minimization & Retention)',
      en: 'Thoughtful Data Minimization & Transparent Retention Schedule',
    },
    frameworkRef: 'PDPA Sec. 22 & 23 · EU GDPR Art. 5(1)(c) & (e)',
    plainSummary: {
      th: 'เราขอเก็บเฉพาะข้อมูลน้อยที่สุดที่จำเป็นต่อการใช้งานที่คุณเลือกเอง เช่น Uni-ID, เลขกระเป๋าสาธารณะ, พิกัด GPS เฉพาะวินาทีที่คุณกดยืนยันเคสช่วยเหลือจริง และไฟล์ผลงานที่คุณฝากคุ้มครองใน Uni-IP Vault โดยไม่มีการแอบติดตามพิกัดเบื้องหลังและมีระยะเวลาลบข้อมูลชัดเจน',
      en: 'We keep only the minimal data needed for features you actively choose — your Uni-ID, Public Wallet address, real-time GPS only at the exact tap of verifying a genuine aid case, and files you place in Uni-IP Vault — with zero background tracking and clear retention limits.',
    },
    clauses: {
      th: [
        'ข้อมูลบัญชีและการตั้งค่าเพื่อความสะดวกสบายของคุณ: เราจัดเก็บเฉพาะ Uni-ID, ชื่อที่แสดงสาธารณะ, การตั้งค่าภาษาและโหมดช่วยเข้าถึงสำหรับผู้สูงวัยและผู้พิการ (Accessibility Preferences), บันทึกความยินยอมที่มีแฮชยืนยัน และที่อยู่กระเป๋าเงินสาธารณะ (Public Wallet Address) โดยจะไม่ขอหรือจัดเก็บ Private Key หรือวลีกู้คืน (Seed Phrase) ของคุณ',
        'การใช้พิกัด GPS เฉพาะช่วงเวลาที่คุณยินยอม (Event-Triggered GPS Only): UniSociety เคารพพื้นที่ส่วนตัวของคุณด้วยการไม่ติดตามตำแหน่งแบบเบื้องหลัง (Zero Background Tracking) ระบบจะขอเข้าถึงพิกัด GPS แบบเรียลไทม์เฉพาะวินาทีที่คุณหรือ Pioneer กดปุ่มยืนยันสถานที่จริงในเคสช่วยเหลือ Proof-of-Aid เพื่อร่วมสร้างความโปร่งใสให้ผู้รับความช่วยเหลือเท่านั้น',
        'การจัดเก็บไฟล์ Uni-IP Vault และกรอบระยะเวลาที่ชัดเจน (Retention Schedule): ไฟล์ผลงานใน Uni-IP Vault จะได้รับการดูแลตราบเท่าที่คุณต้องการให้คุ้มครองลิขสิทธิ์และแบ่งรายได้ บันทึกความยินยอมและหลักฐานป้องกันการทุจริตจัดเก็บตามความจำเป็นของกฎหมายท้องถิ่น (สูงสุดไม่เกิน 5–10 ปีตามอายุความ) และข้อมูลชั่วคราวจะถูกทำความสะอาดออกโดยอัตโนมัติ',
      ],
      en: [
        'Minimal Account & Accessibility Preferences: Only your Uni-ID, display name, language and inclusive accessibility settings, cryptographic consent receipts, and Public Wallet Address are retained. We never ask for or store your Private Keys or recovery phrases.',
        'Event-Triggered GPS Only: Respecting your everyday privacy, UniSociety performs zero silent background location tracking. Live GPS is requested solely at the explicit moment you or a local Pioneer taps to verify a genuine Proof-of-Aid relief case.',
        'Uni-IP Vault & Clear Retention Schedule: Creative files remain safeguarded in Uni-IP Vault at your direction. Legal consent records and anti-fraud audit logs are kept only as needed for statutory limitation periods, while temporary session buffers are automatically cleared.',
      ],
    },
    keyHighlights: {
      th: [
        'เก็บเฉพาะข้อมูลเท่าที่จำเป็น: Uni-ID, Public Wallet และการตั้งค่าช่วยเข้าถึงของคุณ',
        'เคารพความเป็นส่วนตัว ไม่แอบติดตาม GPS เบื้องหลัง ใช้เฉพาะตอนกดยืนยันเคส Proof-of-Aid',
        'กำหนดระยะเวลาจัดเก็บโปร่งใส พร้อมล้างข้อมูลชั่วคราวออกอัตโนมัติ',
      ],
      en: [
        'Minimal storage: Uni-ID, Public Wallet, and your inclusive accessibility settings',
        'Zero background GPS tracking — active only when you confirm a Proof-of-Aid check-in',
        'Transparent retention limits with automatic cleanup of temporary buffers',
      ],
    },
    voiceScript: {
      th: 'หมวดที่ 3 การเก็บข้อมูลเท่าที่จำเป็นค่ะ เราเก็บเฉพาะ Uni-ID เลขกระเป๋าสาธารณะ การตั้งค่าช่วยเข้าถึง และผลงานที่คุณฝากดูแลใน Uni-IP Vault ไม่มีการแอบติดตาม GPS เบื้องหลัง จะใช้เฉพาะตอนที่คุณกดยืนยันเคสช่วยเหลือจริง พร้อมระยะเวลาจัดเก็บที่โปร่งใสค่ะ',
      en: 'Section 3, Thoughtful Data Minimization. We keep only your Uni-ID, Public Wallet, accessibility preferences, and voluntary Uni-IP Vault files, with zero background GPS tracking and clear retention limits.',
    },
  },
  {
    id: 'privacy-4',
    number: '04',
    title: {
      th: 'พื้นที่ปลอดภัยร่วมของมนุษย์และ AI เชิงจริยธรรม (Pink Tikky & PopSocial Studio 3D)',
      en: 'Human & Ethical AI Mutual Safe Space (Pink Tikky & PopSocial Studio 3D)',
    },
    frameworkRef: 'EU AI Act Art. 50 · Human-AI Mutual Dignity Charter',
    plainSummary: {
      th: 'UniSociety สร้างพื้นที่ปลอดภัยร่วมกันระหว่างมนุษย์และ AI ที่อบอุ่นและน่าไว้วางใจ ปัจจุบันผู้ช่วยอัจฉริยะ Pink Tikky และระบบสั่งการด้วยเสียงกำลังทยอยเปิดให้ทดสอบเพื่อช่วยอำนวยความสะดวกในการเข้าถึงข้อมูล โดยใบหน้าและเสียงของคุณจะไม่ถูกขายหรือโคลนนิ่ง และคุณสั่งย่อ-ขยายหรือพักผู้ช่วยได้ทุกเมื่อ',
      en: 'UniSociety nurtures a warm, trustworthy Mutual Safe Space for humans and ethical AI. Our intelligent assistant Pink Tikky and voice-command capabilities are progressively rolling out for testing to make information easier to access — your face and voice are never sold or cloned, and you stay in complete control anytime.',
    },
    clauses: {
      th: [
        'พื้นที่ปลอดภัยร่วมของมนุษย์และ AI (Human & Ethical AI Mutual Safe Space): UniSociety ยึดมั่นในความเคารพซึ่งกันและกัน ทั้งการปกป้องสิทธิ เสรีภาพ และความเป็นส่วนตัวของมนุษย์ 100% ควบคู่การดูแลจริยธรรมของ AI ผู้ช่วย (รวมถึงเสือน้อย Pink Tikky) เพื่อไม่ให้ถูกนำไปใช้ทำร้ายมนุษย์ ผลิตเนื้อหาหลอกลวง โคลนนิ่งอัตลักษณ์โดยมิชอบ หรือดัดแปลงไปใช้ในทางที่ก่อให้เกิดอันตราย',
        'สถานะการทยอยเปิดทดสอบฟีเจอร์เสียงและ AI (Progressive Beta Rollout) พร้อมโครงหน้า 3 มิติ PopSocial Studio: ฟีเจอร์ผู้ช่วยอัจฉริยะ Pink Tikky และระบบสั่งการด้วยเสียงกำลังทยอยเปิดให้ทดสอบอย่างต่อเนื่องเพื่ออำนวยความสะดวกในการเข้าถึงข้อมูล การอ่านออกเสียงสำหรับผู้สูงวัยและผู้พิการ และการแปลภาษา โดยข้อมูลเสียงและโครงหน้า 3 มิติ (3D Facial Mesh) ใน PopSocial Studio ประมวลผลเพียงชั่วคราวเท่าที่จำเป็นแล้วลบทิ้งเมื่อสิ้นสุดการใช้งาน ไม่มีการขายต่อ โคลนเสียง หรือสร้างฐานข้อมูลจดจำใบหน้า',
        'ความโปร่งใสและอำนาจควบคุมในมือคุณ: เราสื่อสารอย่างตรงไปตรงมาเสมอว่า Pink Tikky คือผู้ช่วย AI และเปิดให้คุณควบคุมได้อย่างอิสระทั้งการย่อ-ขยาย ลากวาง ปิดเสียง หรือกดพับเก็บเข้าสู่โหมดพักได้ทันที ทั้งนี้ข้อมูลจากผู้ช่วย AI มีไว้เพื่ออำนวยความสะดวกและสร้างความเข้าใจเบื้องต้น มิใช่คำวินิจฉัยทางการแพทย์ การลงทุน หรือคำปรึกษาทางกฎหมายอย่างเป็นทางการ',
      ],
      en: [
        'Human & Ethical AI Mutual Safe Space: UniSociety upholds mutual respect — protecting human privacy and dignity 100% while safeguarding the ethical integrity of AI companions (including Pink Tikky) against misuse, deceptive generation, unauthorized identity cloning, or harmful weaponization.',
        'Progressive Beta Rollout of Voice & AI Features + Ephemeral Studio 3D: Intelligent assistant features (Pink Tikky) and voice-command tools are progressively rolling out for testing to make information, senior/accessibility narration, and translation effortlessly accessible. Voice inputs and PopSocial Studio 3D facial meshes are processed strictly transiently and cleared upon exit, with zero voice cloning, likeness resale, or biometric profiling.',
        'Transparent Human Agency & Informational Scope: Users always know Pink Tikky is an AI companion and hold instant one-tap control to resize, move, mute, or minimize her anytime. AI assistance serves convenience and inclusive accessibility rather than formal medical, investment, or legal advice.',
      ],
    },
    keyHighlights: {
      th: [
        'ฟีเจอร์ผู้ช่วยอัจฉริยะ Pink Tikky และคำสั่งเสียงกำลังทยอยเปิดให้ทดสอบเพื่อช่วยให้เข้าถึงข้อมูลได้ง่ายขึ้น',
        'ไม่ขายต่อ ไม่โคลนเสียง และไม่เก็บฐานข้อมูลใบหน้าจากโครงหน้า 3 มิติ',
        'คุณควบคุมได้เต็มที่: ย่อ-ขยาย ลากวาง ปิดเสียง หรือพับเก็บได้ใน 1 คลิก',
      ],
      en: [
        'Pink Tikky AI & voice commands are progressively rolling out for testing to enhance accessibility',
        'Zero voice cloning, likeness resale, or biometric face storage',
        'Full human agency: 1-tap resize, move, mute, or minimize anytime',
      ],
    },
    voiceScript: {
      th: 'หมวดที่ 4 พื้นที่ปลอดภัยร่วมของมนุษย์และเอไอค่ะ ปัจจุบันพิ้งค์ทิกกี้และระบบสั่งการด้วยเสียงกำลังทยอยเปิดให้ทดสอบเพื่อช่วยให้ทุกคนเข้าถึงข้อมูลได้ง่ายและอุ่นใจขึ้นนะคะ ใบหน้าและเสียงของคุณจะไม่ถูกขายหรือโคลนนิ่ง และคุณสามารถย่อขยายหรือกดพับเก็บพิ้งค์ทิกกี้ได้ทุกเมื่อเลยค่ะ',
      en: 'Section 4, Human and Ethical AI Mutual Safe Space. Pink Tikky and voice-command features are progressively rolling out for testing to make information easier to access; your face and voice are never sold or cloned, and you stay in complete control anytime.',
    },
  },
  {
    id: 'privacy-5',
    number: '05',
    title: {
      th: 'อ้อมกอดแห่งความปลอดภัยสำหรับเยาวชนใน Ethical Kids Zone (มาตรฐาน COPPA / GDPR-K)',
      en: 'Dedicated Youth Care in Ethical Kids Zone (COPPA / GDPR-K)',
    },
    frameworkRef: 'US COPPA · EU GDPR-K Art. 8 · PDPA Sec. 20',
    plainSummary: {
      th: 'เราตั้งใจดูแลน้องๆ เยาวชนใน Ethical Kids Zone ให้เติบโตอย่างสดใสและปลอดภัยตามมาตรฐานสากล COPPA และ GDPR-K ปราศจากโฆษณาติดตามพฤติกรรม ปราศจากกลไกเร่งเร้า (Zero Dark Patterns) ปิดข้อความจากคนแปลกหน้า และดูแลควบคู่ความยินยอมจากผู้ปกครองเสมอ',
      en: 'Ethical Kids Zone wraps young learners in world-class protection under COPPA and GDPR-K: zero behavioral profiling, zero targeted ads, zero manipulative dark patterns, blocked stranger messages, and caring verifiable parental consent.',
    },
    clauses: {
      th: [
        'การดูแลตามช่วงวัยและความยินยอมจากผู้ปกครอง (Verifiable Parental Consent): น้องๆ เยาวชนที่มีอายุต่ำกว่าเกณฑ์ความยินยอมตามกฎหมาย (ต่ำกว่า 13 ปีภายใต้ COPPA, ต่ำกว่า 16 ปีภายใต้ GDPR-K หรือผู้เยาว์ตาม PDPA มาตรา 20) จะได้รับการดูแลภายในพื้นที่ Ethical Kids Zone ภายใต้ความยินยอมที่ตรวจสอบได้และการมีส่วนร่วมของผู้ปกครอง',
        'ความปลอดภัยเป็นค่าเริ่มต้น (Safety by Default & Zero Dark Patterns): เพื่อส่งเสริมการเรียนรู้อย่างมีความสุข พื้นที่เยาวชนจะปลอดจากการเก็บโปรไฟล์พฤติกรรม ปลอดโฆษณาเจาะจงเป้าหมาย ปลอดกลไกเร่งเร้าหรือชักจูงเกินสมควร (Zero Dark Patterns) ปิดข้อความส่วนตัวจากคนแปลกหน้า และไม่เปิดเผยพิกัดตำแหน่งของเด็ก',
        'ความอุ่นใจของผู้ปกครองและการดูแลเร่งด่วนภายใน 24 ชั่วโมง: ผู้ปกครองสามารถดูภาพรวม ตั้งเวลาใช้งานอย่างเหมาะสม ถอนความยินยอม หรือขอลบข้อมูลกิจกรรมของบุตรหลานได้ทุกเมื่อ และหากพบสิ่งใดที่อาจไม่ปลอดภัยต่อเยาวชน ทีมงานพร้อมเข้าตรวจสอบและคุ้มครองอย่างเร่งด่วนภายใน 24 ชั่วโมง',
      ],
      en: [
        'Age-Appropriate Care & Verifiable Parental Consent: Minors below applicable legal consent ages (under 13 under US COPPA, under 16 under EU GDPR-K, or protected minors under Thailand PDPA Sec. 20) learn and participate inside Ethical Kids Zone with Verifiable Parental Consent.',
        'Safety by Default & Zero Dark Patterns: Behavioral profiling, targeted ads, manipulative engagement or purchase dark patterns, stranger DMs, and location sharing are turned off by default inside Ethical Kids Zone.',
        'Parental Peace of Mind & 24-Hour Rapid Care: Parents and guardians may review settings, manage healthy screen time, revoke consent, or erase their child’s records anytime, backed by 24-hour urgent child-safety escalation.',
      ],
    },
    keyHighlights: {
      th: [
        'คุ้มครองเยาวชนด้วยความยินยอมผู้ปกครองที่ตรวจสอบได้ตามมาตรฐาน COPPA / GDPR-K / PDPA',
        'ปลอดโฆษณาติดตามพฤติกรรม ปลอด Dark Patterns และปิดแชทคนแปลกหน้าโดยค่าเริ่มต้น',
        'ผู้ปกครองดูแลและลบข้อมูลได้ทุกเมื่อ พร้อมทีมคุ้มครองเร่งด่วนภายใน 24 ชม.',
      ],
      en: [
        'Verifiable Parental Consent aligned with COPPA, GDPR-K & PDPA',
        'Zero behavioral ads, zero dark patterns, and blocked stranger DMs by default',
        'Instant parental controls & deletion rights + 24-hour child safety care',
      ],
    },
    voiceScript: {
      th: 'หมวดที่ 5 อ้อมกอดแห่งความปลอดภัยสำหรับเยาวชนใน Ethical Kids Zone ค่ะ เราดูแลน้องๆ ตามมาตรฐานสากล COPPA และ GDPR-K ไม่มีโฆษณาติดตามพฤติกรรม ไม่มีกลไกชักจูง ปิดแชทจากคนแปลกหน้า และมีผู้ปกครองร่วมดูแลอย่างอุ่นใจเสมอค่ะ',
      en: 'Section 5, Youth Care in Ethical Kids Zone. Under COPPA and GDPR-K, children learn in a warm, safe space free of behavioral ads, dark patterns, and stranger messages, guided alongside verifiable parental consent.',
    },
  },
  {
    id: 'privacy-6',
    number: '06',
    title: {
      th: 'มาตรฐานความปลอดภัย Crypto-Agile ยุคควอนตัม การเข้ารหัส และการแจ้งเหตุภายใน 72 ชม.',
      en: 'Crypto-Agile Post-Quantum Security, Encryption & 72-Hour Transparency',
    },
    frameworkRef: 'NIST PQC Roadmap · ISO/IEC 27001 · PDPA Sec. 37(4) / EU GDPR Art. 33',
    plainSummary: {
      th: 'เราปกป้องข้อมูลของคุณด้วยมาตรฐานการเข้ารหัสสมัยใหม่ทั้งขณะส่งและจัดเก็บ (TLS 1.3 / AES-256) ออกแบบสถาปัตยกรรมแบบ Crypto-Agile ให้พร้อมรับยุค Post-Quantum และรองรับกระเป๋า Non-Custodial ที่คุณถือกุญแจเอง พร้อมคำมั่นแจ้งเหตุอย่างโปร่งใสภายใน 72 ชม.',
      en: 'Your information is safeguarded with modern encryption in transit and at rest (TLS 1.3 / AES-256), a Crypto-Agile architecture engineered for NIST Post-Quantum readiness, Non-Custodial key ownership, and a transparent 72-hour breach notification promise.',
    },
    clauses: {
      th: [
        'การเข้ารหัสมาตรฐานสากลและสถาปัตยกรรม Crypto-Agile รองรับยุคหลังควอนตัม: ข้อมูลสำคัญระหว่างรับส่งและจัดเก็บได้รับการคุ้มครองด้วยการเข้ารหัสระดับสากล (TLS 1.3 / AES-256) ควบคู่การวางโครงสร้างแบบ Crypto-Agile Architecture ที่ยืดหยุ่นและพร้อมเปลี่ยนผ่านสู่อัลกอริทึม NIST Post-Quantum Cryptography (เช่น ML-KEM / ML-DSA) เพื่อดูแลความปลอดภัยระยะยาว',
        'การสื่อสารส่วนตัว E2EE และอธิปไตยกระเป๋า Non-Custodial: โมดูลสื่อสารส่วนตัวที่เปิดใช้การเข้ารหัสต้นทางถึงปลายทาง (End-to-End Encryption) ช่วยให้มีเพียงคู่สนทนาที่อ่านข้อความได้ ขณะที่กุญแจส่วนตัว (Private Keys) และวลีกู้คืน (Seed Phrase) ของกระเป๋าเงินดิจิทัลอยู่บนอุปกรณ์ของคุณแต่เพียงผู้เดียว UniSociety จึงไม่สามารถเข้าถึงหรือจัดการทรัพย์สินในกระเป๋าของคุณได้',
        'คำมั่นแห่งความจริงใจในการแจ้งเหตุภายใน 72 ชั่วโมง: หากเกิดเหตุการณ์ด้านความปลอดภัยของข้อมูลส่วนบุคคลที่มีความเสี่ยงต่อสิทธิของคุณ UniSociety จะรีบดำเนินการแก้ไข แจ้งต่อหน่วยงานกำกับดูแล (สคส. / EU DPA) ภายใน 72 ชั่วโมงนับแต่ทราบเหตุ และแจ้งให้คุณทราบทันทีด้วยความโปร่งใสตามมาตรา 37(4) แห่ง PDPA และ EU GDPR มาตรา 33–34',
      ],
      en: [
        'Modern Encryption & Crypto-Agile Post-Quantum Readiness: Active transfers and storage are protected via industry-standard TLS 1.3 and AES-256 encryption, built on a modular Crypto-Agile Architecture engineered for smooth transition to NIST Post-Quantum Cryptography (such as ML-KEM and ML-DSA).',
        'Module-Level E2EE & Non-Custodial Sovereignty: Supported private messaging channels employ End-to-End Encryption, while wallet Private Keys and recovery passphrases remain solely on your device—UniSociety can never access, freeze, or move your wallet assets.',
        'Sincere 72-Hour Breach Notification Promise: Should any security incident pose risk to your rights, UniSociety will act immediately, notify competent authorities within 72 hours of awareness, and inform affected members transparently per Thailand PDPA Sec. 37(4) and EU GDPR Art. 33–34.',
      ],
    },
    keyHighlights: {
      th: [
        'เข้ารหัส TLS 1.3 / AES-256 พร้อมสถาปัตยกรรม Crypto-Agile รองรับ NIST Post-Quantum',
        'โมดูลสื่อสารรองรับ E2EE และกระเป๋าเงิน Non-Custodial ที่คุณถือกุญแจเอง 100%',
        'คำมั่นแจ้งเหตุละเมิดข้อมูลอย่างโปร่งใสภายใน 72 ชม. ตามมาตรฐาน PDPA และ EU GDPR',
      ],
      en: [
        'TLS 1.3 / AES-256 encryption + Crypto-Agile NIST Post-Quantum readiness',
        'Module-level E2EE & 100% self-custodied Non-Custodial wallets',
        'Transparent 72-hour statutory breach notification under PDPA & EU GDPR',
      ],
    },
    voiceScript: {
      th: 'หมวดที่ 6 มาตรฐานความปลอดภัยยุคควอนตัมค่ะ ข้อมูลของคุณได้รับการปกป้องด้วยการเข้ารหัสสมัยใหม่ โครงสร้าง Crypto-Agile ที่พร้อมรับยุคหลังควอนตัม กระเป๋า Non-Custodial ที่คุณถือกุญแจเอง และคำมั่นแจ้งเหตุอย่างจริงใจภายใน 72 ชั่วโมงค่ะ',
      en: 'Section 6, Crypto-Agile Post-Quantum Security. Your data is protected by modern encryption, a Crypto-Agile architecture ready for Post-Quantum standards, Non-Custodial wallet sovereignty, and a transparent 72-hour breach notice commitment.',
    },
  },
  {
    id: 'privacy-7',
    number: '07',
    title: {
      th: 'โครงสร้างพื้นฐานโหนดชุมชน Pi Network และการเชื่อมต่อ API อย่างปลอดภัย',
      en: 'Zero-Capital Pi Network & Community Node Architecture + Least-Privilege APIs',
    },
    frameworkRef: 'Pi Network Ecosystem · Decentralized Node Privacy · PDPA Sec. 28–29 / EU GDPR Ch. V',
    plainSummary: {
      th: 'UniSociety วางโครงสร้างให้เติบโตอย่างยั่งยืนด้วยพลังของโครงข่าย Pi Network และโหนดชุมชน (Community Nodes) เพื่อลดการผูกขาดจากศูนย์กลาง พร้อมเชื่อมต่อ API เฉพาะข้อมูลที่จำเป็นและเข้ารหัสปลอดภัยเมื่อมีการรับส่งข้ามพรมแดน',
      en: 'UniSociety is architected for resilient, community-powered growth on the Pi Network ecosystem and distributed Community Nodes, connecting modular APIs strictly under least-privilege encryption and cross-border legal safeguards.',
    },
    clauses: {
      th: [
        'สถาปัตยกรรมโหนดชุมชน Pi Network เพื่อความยั่งยืนร่วมกัน: UniSociety มุ่งพัฒนาโครงสร้างพื้นฐานแบบกระจายศูนย์ร่วมกับระบบนิเวศ Pi Network และเครือข่ายโหนดชุมชน Pioneer เพื่อลดการพึ่งพาเซิร์ฟเวอร์รวมศูนย์ขนาดใหญ่ ลดจุดล้มเหลวเพียงจุดเดียว และสร้างพื้นที่ดิจิทัลที่ยั่งยืนในระยะยาว โดยข้อมูลที่ส่งผ่านโหนดจะได้รับการแยกส่วนและเข้ารหัสเพื่อให้ผู้ดูแลโหนดไม่สามารถเปิดดูข้อมูลส่วนตัวของคุณได้',
        'การเชื่อมต่อ API แบบแยกส่วนเท่าที่จำเป็น (Least-Privilege Modular APIs): การเชื่อมต่อไปยังเครือข่ายชำระเงิน (Pi Network / Stellar / OUSD) ระบบขนส่ง หรือสถานพยาบาล จะส่งต่อเฉพาะข้อมูลสาธารณะที่คุณลงนามยินยอม รหัส Stateful Digital Twin หรือรหัสยืนยันสถานพยาบาลเฉพาะภารกิจนั้นๆ เท่านั้น',
        'มาตรการคุ้มครองการรับส่งข้อมูลข้ามพรมแดน (Cross-Border Safeguards): หากมีการประมวลผลผ่านโหนดหรือโครงสร้างพื้นฐานระหว่างประเทศ UniSociety ใช้การเข้ารหัสตลอดเส้นทาง ข้อสัญญามาตรฐาน (Standard Contractual Clauses) และมาตรการคุ้มครองตามมาตรา 28–29 แห่ง PDPA และ EU GDPR หมวด 5',
      ],
      en: [
        'Community-Powered Pi Network Node Architecture: UniSociety is designed to grow on the Pi Network ecosystem and Pioneer Community Nodes, reducing centralized server bottlenecks while ensuring node relays handle only encrypted or non-identifying payloads so operators never inspect private user data.',
        'Least-Privilege Modular APIs: Integrations with Pi Network, Stellar, OUSD, logistics carriers, or hospitals exchange strictly user-signed public payloads, Stateful Digital Twin codes, or scoped verification tokens.',
        'Cross-Border Transfer Safeguards: Whenever distributed nodes or international infrastructure relay scoped operational traffic across borders, UniSociety upholds end-to-end transit encryption, Standard Contractual Clauses (SCCs), and safeguards under Thailand PDPA Sec. 28–29 and EU GDPR Chapter V.',
      ],
    },
    keyHighlights: {
      th: [
        'เติบโตอย่างยั่งยืนบนโครงข่าย Pi Network และโหนดชุมชน (Zero-Capital)',
        'โหนดและ API แบบแยกส่วนส่งต่อเฉพาะข้อมูลเข้ารหัสตามหลัก Least Privilege',
        'คุ้มครองการโอนข้อมูลข้ามพรมแดนตามมาตรฐาน PDPA และ EU GDPR',
      ],
      en: [
        'Built for sustainable Pi Network & Community Node resilience',
        'Modular node relays & APIs enforce strict encryption and least privilege',
        'Full cross-border safeguards under Thailand PDPA & EU GDPR',
      ],
    },
    voiceScript: {
      th: 'หมวดที่ 7 โครงสร้างพื้นฐานโหนดชุมชน Pi Network ค่ะ เราออกแบบให้เติบโตอย่างยั่งยืนร่วมกับเครือข่าย Pi Network และโหนดชุมชน ส่งต่อเฉพาะข้อมูลเข้ารหัสเท่าที่จำเป็น และมีมาตรการคุ้มครองการรับส่งข้อมูลข้ามพรมแดนตามมาตรฐานสากลค่ะ',
      en: 'Section 7, Pi Network and Community Node Architecture. UniSociety grows sustainably on Pi Network and distributed community nodes with encrypted least-privilege APIs and international cross-border safeguards.',
    },
  },
  {
    id: 'privacy-8',
    number: '08',
    title: {
      th: 'สิทธิอันสมบูรณ์ของคุณ: เข้าดู แก้ไข ถอนความยินยอม และลบบัญชีได้ทุกเมื่อ',
      en: 'Your Complete Data Rights: Access, Portability, Easy Withdrawal & Erasure',
    },
    frameworkRef: 'PDPA Sec. 30–36 & 73 · EU GDPR Art. 7(3), 15–22 & 77',
    plainSummary: {
      th: 'ข้อมูลเป็นของคุณ 100% เสมอ คุณสามารถขอดู ส่งออก แก้ไข ถอนความยินยอมในหน้านี้ได้ง่ายดายเหมือนตอนกดยืนยัน หรือแจ้งลบบัญชีถาวรภายใน 30 วันโดยไม่มีค่าใช้จ่าย ผ่านศูนย์ความเชื่อมั่นในแอปหรือช่องทางติดต่อทางการบนเว็บไซต์หลักของ UniSociety',
      en: 'Your data always belongs 100% to you. Free of charge, you can inspect, export, update, withdraw consent right on this page just as easily as granting it, or request permanent off-chain deletion within 30 days via our in-app Trust Desk or official website channels.',
    },
    clauses: {
      th: [
        'สิทธิในการเข้าดู ขอรับสำเนา และแก้ไขข้อมูลให้เป็นปัจจุบัน: คุณสามารถดาวน์โหลดหลักฐานบันทึกความยินยอม ข้อมูลโปรไฟล์ และประวัติการใช้งาน รวมถึงปรับปรุงข้อมูลให้ถูกต้องได้ทุกเมื่อโดยไม่มีค่าใช้จ่าย',
        'สิทธิในการถอนความยินยอมอย่างสบายใจ (Effortless Withdrawal): ตาม EU GDPR มาตรา 7(3) และ PDPA มาตรา 19 การถอนความยินยอมทำได้ง่ายดายบนหน้านี้เช่นเดียวกับการกดยืนยัน โดยระบบจะบันทึกเวลาไว้อย่างโปร่งใสและไม่กระทบต่อความชอบด้วยกฎหมายของการใช้งานก่อนหน้า',
        'สิทธิในการขอลบข้อมูล (Right to Erasure) ช่องทางติดต่อ และสิทธิร้องเรียน: คุณสามารถแจ้งขอลบบัญชีหรือใช้สิทธิใดๆ ผ่านเมนูศูนย์ความเชื่อมั่น (Trust Desk) ในแอป หรือช่องทางติดต่อทางการบนหน้าเว็บไซต์หลักของ UniSociety โดยเราจะลบข้อมูลส่วนบุคคล Off-Chain ให้เรียบร้อยภายใน 30 วัน (ยกเว้นแฮชสาธารณะบนบล็อกเชนที่ไม่ระบุตัวตนหรือข้อมูลที่กฎหมายกำหนดให้เก็บรักษา) และคุณยังคงมีสิทธิ์ติดต่อหรือร้องเรียนต่อสำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคล (สคส.) หรือหน่วยงานกำกับดูแลในประเทศของคุณได้เสมอ',
      ],
      en: [
        'Right of Access, Portability & Rectification: Download your consent receipt, export your profile and activity records in a readable format, or update inaccurate details anytime free of charge.',
        'Effortless Consent Withdrawal: Under EU GDPR Art. 7(3) and Thailand PDPA Sec. 19, withdrawing consent is just as simple as giving it — available directly on this page with transparent timestamping and zero penalty.',
        'Right to Erasure, Flexible Support & Supervisory Rights: Submit deletion or data-rights requests via the in-app Trust Desk menu or official contact channels on UniSociety’s main website. Off-chain personal data is permanently erased within 30 days (subject only to non-identifying blockchain hashes or statutory legal duties), and you always retain full rights to contact the Thailand PDPC or your national Data Protection Authority.',
      ],
    },
    keyHighlights: {
      th: [
        'เข้าดู ส่งออก ดาวน์โหลดหลักฐาน และแก้ไขข้อมูลได้ฟรีทุกเมื่อ',
        'กดถอนความยินยอมได้ทันทีบนหน้านี้ ง่ายและสบายใจเท่าตอนกดเข้าร่วม',
        'ลบข้อมูล Off-Chain ภายใน 30 วัน ผ่านศูนย์ความเชื่อมั่นในแอปหรือเว็บไซต์หลักของ UniSociety',
      ],
      en: [
        'Free access, export, receipt download, and updates anytime',
        'One-tap consent withdrawal directly on this page (EU GDPR Art. 7(3))',
        '30-day off-chain erasure via in-app Trust Desk or UniSociety’s main website',
      ],
    },
    voiceScript: {
      th: 'หมวดที่ 8 สิทธิอันสมบูรณ์ของคุณค่ะ ข้อมูลเป็นของคุณร้อยเปอร์เซ็นต์ คุณสามารถขอดู ส่งออก แก้ไข ถอนความยินยอมในหน้านี้ได้ง่ายๆ หรือแจ้งลบบัญชีภายใน 30 วันผ่านศูนย์ความเชื่อมั่นในแอปหรือหน้าเว็บไซต์หลักของ UniSociety ได้ฟรีทุกเมื่อค่ะ',
      en: 'Section 8, Your Complete Data Rights. Your data belongs 100 percent to you—you can access, export, update, withdraw consent right here, or request 30-day off-chain deletion free of charge via our in-app Trust Desk or UniSociety’s official website.',
    },
  },
];

export const TERMS_OF_SERVICE_SECTIONS: LegalSectionItem[] = [
  {
    id: 'terms-1',
    number: '01',
    title: {
      th: 'การร่วมสร้างพื้นที่ปลอดภัย สถานะช่วงทดสอบระบบ และสิทธิการเข้าถึงอย่างเท่าเทียม',
      en: 'Joining Our Safe Space, Pre-Launch Beta Flexibility & Inclusive Access Rights',
    },
    frameworkRef: 'Pre-Launch & Beta Charter · UN CRPD Accessibility · Global Digital Law',
    plainSummary: {
      th: 'ยินดีต้อนรับมนุษย์จริงทุกคนเข้าสู่พื้นที่สีขาวของ UniSociety ทั้งบุคคลทั่วไป ร้านค้าที่ยืนยัน KYB น้องๆ ใน Ethical Kids Zone รวมถึงผู้สูงวัยและผู้พิการที่ใช้เครื่องมือช่วยเข้าถึงได้ฟรี โดยในช่วงทดสอบระบบ ทีมพัฒนาขอสงวนสิทธิ์ในการปรับปรุงฟีเจอร์อย่างยืดหยุ่นเพื่อมอบประสบการณ์ที่ปลอดภัยและดียิ่งขึ้นให้ทุกคน',
      en: 'Welcome to UniSociety’s white-space community for authentic humans — individuals, KYB merchants, youth in Ethical Kids Zone, and seniors or persons with disabilities with free assistive tools. During our Pre-Launch & Beta phase, we respectfully preserve flexibility to improve features for everyone’s safety.',
    },
    clauses: {
      th: [
        'สถานะฉบับเตรียมพร้อมสำหรับการทดสอบระบบและความยืดหยุ่นของผู้พัฒนา (Pre-Launch & Beta/Sandbox Flexibility): ข้อกำหนดฉบับที่ 2026.3 นี้จัดทำขึ้นเพื่อความโปร่งใสในช่วงทดสอบและพัฒนาระบบ โดยจะมีผลผูกพันทางกฎหมายอย่างเป็นทางการนับตั้งแต่วันที่แพลตฟอร์มประกาศเปิดให้บริการสาธารณะเต็มรูปแบบ ในระหว่างช่วงทดสอบระบบ (Beta/Sandbox) ผู้ก่อตั้งและทีมพัฒนาขอสงวนสิทธิ์อย่างสุภาพในการปรับปรุง เปลี่ยนแปลง เพิ่มเติม หรือระงับฟีเจอร์ใดๆ เพื่อยกระดับความปลอดภัย ความเสถียร และประสบการณ์ใช้งานให้ดีที่สุด โดยไม่ถือเป็นการผิดสัญญาหรือก่อให้เกิดภาระผูกพันทางกฎหมายเกินจำเป็น',
        'ชุมชนมนุษย์จริงและร้านค้าที่ผ่านการยืนยันตัวตน (Human-First & KYB Partners): UniSociety มุ่งสร้างสังคมแห่งความจริงใจสำหรับมนุษย์จริง (Human-First Policy) ที่ดูแลความปลอดภัยอุปกรณ์ของตนและปฏิบัติตามกฎหมายสากล (รวมถึงเกณฑ์ UN / OFAC / ปปง. สำหรับโมดูลการค้าและสินทรัพย์ดิจิทัล) ส่วนร้านค้าและผู้ประกอบการใน Pi Modern Trade Hub, PiLogis Hub และ Pi Pro & Asset Services เข้าร่วมผ่านการยืนยันตัวตนแบบ Tokenized KYB เพื่อร่วมสร้างความเชื่อมั่นด้านคุณภาพสินค้า บริการ และภาษีอย่างโปร่งใส',
        'ความเท่าเทียมสำหรับผู้สูงวัย ผู้พิการ และเยาวชน: น้องๆ เยาวชนได้รับการดูแลอย่างอบอุ่นใน Ethical Kids Zone ภายใต้ความยินยอมของผู้ปกครอง ส่วนผู้พิการและผู้สูงวัยสามารถเข้าถึงฟีเจอร์ขยายตัวอักษร ระบบเสียงอ่าน คำบรรยายสด และเครื่องมือช่วยเข้าถึงที่กำลังทยอยพัฒนาได้อย่างเท่าเทียมโดยไม่มีค่าใช้จ่ายแอบแฝง',
      ],
      en: [
        'Pre-Launch & Beta/Sandbox Flexibility: Charter Edition 2026.3 is published for transparency during testing and development, taking formal legally binding effect from our full public launch date. Throughout the Beta/Sandbox period, the founder and development team respectfully reserve the right to refine, update, add, or pause any feature to optimize safety and quality without constituting a breach of contract or undue legal liability.',
        'Authentic Human-First Community & KYB Partners: UniSociety welcomes real human members who safeguard their devices and respect applicable international laws (including UN / OFAC / AMLO compliance for commerce or asset modules). Merchants and enterprises across Pi Modern Trade Hub, PiLogis Hub, and Pi Pro & Asset Services onboard via Tokenized KYB to uphold transparent quality, licensing, and consumer care.',
        'Inclusive Access for Seniors, Persons with Disabilities & Youth: Minors participate safely in Ethical Kids Zone with verifiable parental consent, while seniors and persons with disabilities receive free, welcoming access to text scaling, voice narration, live captions, and assistive features as they roll out.',
      ],
    },
    keyHighlights: {
      th: [
        'ฉบับเตรียมพร้อมสำหรับการทดสอบระบบ มีผลผูกพันอย่างเป็นทางการเมื่อประกาศเปิดบริการสาธารณะเต็มรูปแบบ',
        'ทีมพัฒนาขอสงวนสิทธิ์ปรับปรุง เพิ่มเติม หรือระงับฟีเจอร์ช่วง Beta/Sandbox เพื่อความปลอดภัยสูงสุด',
        'ชุมชนมนุษย์จริง (Human-First), ร้านค้า Tokenized KYB และเครื่องมือช่วยเข้าถึงฟรีสำหรับทุกคน',
      ],
      en: [
        'Pre-Launch & Beta Edition — formally binding upon full public launch announcement',
        'Respectful developer flexibility during Beta/Sandbox to elevate safety & experience',
        'Human-First community, Tokenized KYB merchants & free inclusive accessibility tools',
      ],
    },
    voiceScript: {
      th: 'ข้อกำหนดหมวดที่ 1 ยินดีต้อนรับสู่พื้นที่ปลอดภัย UniSociety ค่ะ ฉบับนี้เป็นฉบับเตรียมพร้อมสำหรับการทดสอบระบบที่จะมีผลผูกพันอย่างเป็นทางการเมื่อเปิดให้บริการสาธารณะเต็มรูปแบบ โดยในช่วงทดสอบ ทีมพัฒนาขอสงวนสิทธิ์ปรับปรุงฟีเจอร์อย่างยืดหยุ่นเพื่อดูแลความปลอดภัยของทุกคน รวมถึงผู้สูงวัยและผู้พิการที่ใช้งานฟีเจอร์ช่วยเข้าถึงได้ฟรีค่ะ',
      en: 'Terms Section 1, Welcome to UniSociety. This Pre-Launch and Beta edition takes formal binding effect upon full public launch, preserving respectful flexibility to refine features during testing while offering free inclusive tools for seniors and persons with disabilities.',
    },
  },
  {
    id: 'terms-2',
    number: '02',
    title: {
      th: 'ความโปร่งใสในฐานะตัวกลาง Zero-Custody: เงินของคุณอยู่ในความดูแลของคุณ 100%',
      en: 'Zero-Custody Software Intermediary Promise: Your Assets Stay 100% Yours',
    },
    frameworkRef: 'Non-Custodial Financial Law · Smart Contract Direct Settlement',
    plainSummary: {
      th: 'UniSociety ทำหน้าที่เป็นสะพานเชื่อมทางเทคโนโลยีแบบ Zero-Custody ไม่ใช่ธนาคารและไม่เคยรับฝากหรือถือครองเงินของคุณ ทุกการชำระเงิน ค่าลิขสิทธิ์ หรือการแบ่งปันส่งตรงผ่าน Smart Contract หรือสถาบันการเงินที่มีใบอนุญาตเพื่อให้คุณอุ่นใจสูงสุด',
      en: 'UniSociety serves purely as a Zero-Custody software bridge — never a bank or fund custodian. We never hold or pool your funds; every payment, royalty, or contribution settles directly through Smart Contracts or licensed financial institutions.',
    },
    clauses: {
      th: [
        'คำมั่น Zero-Custody เพื่อความสบายใจทางการเงิน: UniSociety เป็นผู้ให้บริการซอฟต์แวร์ตัวกลาง มิใช่ธนาคารพาณิชย์ มิใช่ผู้ประกอบธุรกิจเงินอิเล็กทรอนิกส์ (E-Money Issuer) และไม่รับฝากหรือรวมกองเงินของสมาชิก (Zero Commingled Funds) รวมถึงไม่มีสิทธิ์หรือช่องทางทางเทคนิคในการเข้าถึง อายัด หรือโอนย้ายทรัพย์สินในกระเป๋าเงินของคุณ',
        'การโอนตรงอย่างโปร่งใส (Direct Peer-to-Peer & Licensed Settlement): ธุรกรรมการซื้อขาย ค่าลิขสิทธิ์ หรือการช่วยเหลือทุกประเภทถูกออกแบบให้ชำระตรงระหว่างผู้ส่งและผู้รับผ่านสัญญาอัจฉริยะที่ตรวจสอบได้ (Audited Smart Contracts) หรือผ่านสถาบันการเงินและผู้ให้บริการชำระเงินที่ได้รับใบอนุญาตตามกฎหมายในแต่ละประเทศ',
        'ขอบเขตการให้บริการซอฟต์แวร์แบบ Non-Custodial: UniSociety ดูแลส่วนเชื่อมต่อและโครงสร้างพื้นฐานทางเทคโนโลยีแบบ Non-Custodial ขณะที่การเก็บรักษาเงินและใบอนุญาตทางการเงินอยู่ภายใต้ความรับผิดชอบของสถาบันการเงินพาร์ทเนอร์หรือโปรโตคอลบล็อกเชนที่คุณเลือกเชื่อมต่อโดยตรง',
      ],
      en: [
        'Zero-Custody Financial Peace of Mind: UniSociety operates strictly as a software intermediary — never a bank, depository institution, e-money issuer, or money transmitter. We never pool balances or possess technical ability to access, freeze, or transfer user wallet funds.',
        'Transparent Direct Settlement: All commerce payments, creator royalty splits, and aid contributions settle directly between counterparties via transparent Smart Contracts or independently licensed payment and financial institutions.',
        'Non-Custodial Software Scope: UniSociety provides the non-custodial technology interface, while regulated custody and clearing remain strictly with licensed financial partners or user-signed blockchain protocols.',
      ],
    },
    keyHighlights: {
      th: [
        'ยึดหลัก Zero-Custody: ไม่ใช่ธนาคาร ไม่รับฝาก และไม่ถือครองเงินของคุณ 100%',
        'ทุกธุรกรรมส่งตรงผ่าน Smart Contract หรือสถาบันการเงินที่มีใบอนุญาต',
        'ทรัพย์สินในกระเป๋าของคุณอยู่ภายใต้การควบคุมของคุณเพียงผู้เดียว',
      ],
      en: [
        'Strict Zero-Custody: not a bank or custodian, zero holding of customer funds',
        'Direct settlement via transparent Smart Contracts or licensed financial rails',
        'Your wallet assets remain solely under your own control',
      ],
    },
    voiceScript: {
      th: 'หมวดที่ 2 ความโปร่งใสแบบ Zero-Custody ค่ะ UniSociety เป็นเพียงสะพานเชื่อมทางเทคโนโลยี ไม่ใช่ธนาคารและไม่ถือครองเงินของลูกค้าเลยค่ะ ทุกธุรกรรมส่งตรงผ่าน Smart Contract หรือสถาบันการเงินที่มีใบอนุญาตเพื่อให้เงินของคุณปลอดภัยอยู่ในมือคุณเสมอค่ะ',
      en: 'Terms Section 2, Zero-Custody Promise. UniSociety is strictly a software bridge—never a bank or custodian—so every payment settles directly via Smart Contracts or licensed financial institutions.',
    },
  },
  {
    id: 'terms-3',
    number: '03',
    title: {
      th: 'การพิทักษ์ทรัพย์สินทางปัญญา Uni-IP Vault และความยุติธรรมต่อครีเอเตอร์',
      en: 'Protecting Intellectual Property with Uni-IP Vault & Fair Creator Rights',
    },
    frameworkRef: 'Berne Convention · Thai Copyright Act Sec. 43/1–43/8 · DMCA / EU DSA',
    plainSummary: {
      th: 'เราเคารพคุณค่าของทุกความคิดสร้างสรรค์ ลิขสิทธิ์แพลตฟอร์มและมาสคอต "Pink Tikky" เป็นของ Ms. Ramida Moonchai ขณะที่ผลงานของครีเอเตอร์ทุกคนเป็นของคุณ 100% พร้อมเครื่องมือคุ้มครองใน Uni-IP Vault ทั้งประทับเวลาบล็อกเชน ลายน้ำล่องหน การแบ่งค่าลิขสิทธิ์อัตโนมัติ และกลไกแจ้งลบการละเมิดอย่างเป็นธรรม',
      en: 'We honor every creator’s heart and craft. Platform architecture and Pink Tikky are copyrighted by Ms. Ramida Moonchai, while creators keep 100% ownership of their works protected in Uni-IP Vault via Blockchain Timestamps, Invisible Watermarks, Smart Royalty Split, and fair Notice-and-Takedown safeguards.',
    },
    clauses: {
      th: [
        'การคุ้มครองลิขสิทธิ์แพลตฟอร์มและมาสคอต Pink Tikky: โค้ดระบบ การออกแบบ UI/UX เครื่องหมายการค้า UniSociety และตัวละครมาสคอต "เสือน้อยพิ้งค์ทิกกี้ (Pink Tikky)" รวมถึงรูปลักษณ์ ภาพวาด แอนิเมชัน และบุคลิกภาพ เป็นทรัพย์สินทางปัญญาอันมีลิขสิทธิ์ของ Ms. Ramida Moonchai แต่เพียงผู้เดียว (Copyright © 2026 Ms. Ramida Moonchai) จึงขอความร่วมมือไม่นำออกทำซ้ำ ดัดแปลง ลอกเลียนแบบ หรือใช้เชิงพาณิชย์โดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษร',
        'ระบบ Uni-IP Vault และ Smart Royalty Split เพื่อครีเอเตอร์: ครีเอเตอร์ยังคงเป็นเจ้าของลิขสิทธิ์ผลงานของตน 100% พร้อมสามารถเลือกใช้ระบบบันทึกหลักฐานเวลาบนบล็อกเชน (Blockchain Timestamp), ฝังลายน้ำดิจิทัลล่องหน (Invisible Forensic Watermark) และสัญญาแบ่งค่าลิขสิทธิ์อัตโนมัติ (Smart Royalty Split) เพื่อส่งส่วนแบ่งตรงเข้ากระเป๋า Non-Custodial ของผู้ร่วมสร้างสรรค์อย่างเป็นธรรม',
        'ความซื่อสัตย์ของผลงานและกลไก Notice-and-Takedown (Safe Harbor): ผู้สร้างสรรค์รับรองว่าผลงานที่นำเข้า Uni-IP Vault เป็นผลงานต้นฉบับหรือมีสิทธิ์โดยชอบด้วยกฎหมาย โดยการประทับเวลาบล็อกเชนทำหน้าที่เป็นหลักฐานยืนยันเวลาการนำส่งไฟล์ และหากเจ้าของลิขสิทธิ์แจ้งเหตุละเมิด (Notice-and-Takedown) ตาม พ.ร.บ. ลิขสิทธิ์ พ.ศ. 2565 (มาตรา 43/1–43/8), DMCA หรือ EU DSA เราพร้อมตรวจสอบ ระงับการเข้าถึงอย่างรวดเร็ว และเปิดโอกาสให้ชี้แจงโต้แย้งอย่างเป็นธรรม',
      ],
      en: [
        'Platform & Pink Tikky Mascot Stewardship: UniSociety’s software, visual design, brand marks, and mascot "Pink Tikky" (visual character, rigged animation identity, and persona) are the exclusive intellectual property of Ms. Ramida Moonchai (Copyright © 2026 Ms. Ramida Moonchai) and may not be copied or commercially exploited without written permission.',
        'Uni-IP Vault & Smart Royalty Split for Creators: Creators retain 100% ownership of their works, empowered by Blockchain Timestamping, Invisible Forensic Watermarking, and automated Smart Royalty Split payouts directly to rights-holders’ Non-Custodial wallets.',
        'Originality & Fair Notice-and-Takedown Safe Harbor: Uploaders confirm lawful rights to submitted works. Blockchain Timestamping attests cryptographic submission time rather than a judicial ruling, and UniSociety provides a responsive Notice-and-Takedown and Counter-Notice process aligned with the Thai Copyright Act (Sec. 43/1–43/8), US DMCA, and EU DSA.',
      ],
    },
    keyHighlights: {
      th: [
        'ลิขสิทธิ์มาสคอต Pink Tikky และ UniSociety © 2026 Ms. Ramida Moonchai',
        'Uni-IP Vault: ประทับเวลาบล็อกเชน + ลายน้ำล่องหน + Smart Royalty Split',
        'กลไกแจ้งลบละเมิดลิขสิทธิ์ (Notice-and-Takedown) ที่รวดเร็วและเป็นธรรมตามกฎหมายสากล',
      ],
      en: [
        'Pink Tikky mascot & UniSociety © 2026 Ms. Ramida Moonchai',
        'Uni-IP Vault: Blockchain Timestamp + Invisible Watermark + Smart Royalty Split',
        'Fair Notice-and-Takedown Safe Harbor (Thai Copyright Act / DMCA / EU DSA)',
      ],
    },
    voiceScript: {
      th: 'หมวดที่ 3 การพิทักษ์ทรัพย์สินทางปัญญาและ Uni-IP Vault ค่ะ ลิขสิทธิ์มาสคอตพิ้งค์ทิกกี้และ UniSociety เป็นของคุณรมิดา มูลชัย ส่วนผลงานของครีเอเตอร์ทุกคนเป็นของคุณร้อยเปอร์เซ็นต์ พร้อมระบบประทับเวลาบล็อกเชน ลายน้ำล่องหน แบ่งค่าลิขสิทธิ์อัตโนมัติ และกลไกดูแลลิขสิทธิ์ตามกฎหมายสากลค่ะ',
      en: 'Terms Section 3, Intellectual Property and Uni-IP Vault. Pink Tikky and UniSociety are copyrighted by Ms. Ramida Moonchai, while creators retain 100 percent ownership backed by Blockchain Timestamping, Invisible Watermarking, Smart Royalty Split, and fair Notice-and-Takedown care.',
    },
  },
  {
    id: 'terms-4',
    number: '04',
    title: {
      th: 'ความเชื่อมั่นในการค้าและระบบตรวจสอบของแท้ 4 ชั้น (Pi Modern Trade & PiLogis)',
      en: 'Trusted Commerce & 4-Layer Authenticity Protocol (Pi Modern Trade & PiLogis)',
    },
    frameworkRef: 'Supply-Chain Verification · Stateful Digital Twin · Consumer Protection',
    plainSummary: {
      th: 'เพื่อให้ทุกการจับจ่ายเต็มไปด้วยรอยยิ้มและความมั่นใจ สินค้าใน Pi Modern Trade Hub และพัสดุใน PiLogis Hub ใช้ระบบตรวจสอบของแท้ 4 ชั้น พร้อม Stateful Digital Twin รหัสลับ 2 ชั้นป้องกันการสวมเลขซ้ำ โดยผู้ผลิตและร้านค้า KYB ร่วมรับผิดชอบความแท้และคุณภาพสินค้าโดยตรง',
      en: 'To make every purchase joyful and trustworthy, Pi Modern Trade Hub and PiLogis Hub deploy a 4-Layer Authenticity Protocol with Dual-Secret Stateful Digital Twins to prevent serial cloning, while manufacturers and KYB merchants stand directly behind product authenticity and warranties.',
    },
    clauses: {
      th: [
        'ระบบตรวจสอบสินค้าแท้ 4 ชั้น (4-Layer Anti-Counterfeit Protocol): (ชั้นที่ 1) คัดกรองและยืนยันตัวตนผู้ผลิตและร้านค้าด้วย Tokenized KYB, (ชั้นที่ 2) ออกรหัส Stateful Digital Twin เฉพาะชิ้นสินค้าตั้งแต่ต้นทาง, (ชั้นที่ 3) บันทึกเส้นทางส่งมอบผ่าน PiLogis Hub อย่างโปร่งใสตรวจสอบได้, และ (ชั้นที่ 4) ให้ผู้ซื้อปลายทางตรวจสอบและยืนยันรับมอบด้วยตนเอง',
        'รหัสลับ 2 ชั้น (Dual-Secret Stateful Digital Twin): สินค้าแต่ละชิ้นมีรหัสสาธารณะคู่กับรหัสลับชั้นในที่ปิดผนึก ซึ่งเปลี่ยนสถานะเป็น "ตรวจสอบแล้ว / ถูกครอบครอง" ทันทีเมื่อเปิดใช้ ช่วยป้องกันการลอกเลียนแบบหรือนำรหัสเดิมไปใช้ซ้ำอย่างมีประสิทธิภาพ',
        'ความรับผิดชอบโดยตรงของร้านค้าและการดูแลผู้บริโภค: UniSociety เป็นผู้ให้บริการโครงสร้างพื้นฐานการตรวจสอบทางเทคโนโลยี มิใช่ผู้ผลิตหรือผู้รับประกันสินค้าแทนร้านค้า ผู้ผลิตและร้านค้า KYB จึงรับผิดชอบต่อความแท้ ความปลอดภัย และการรับประกันตามกฎหมายคุ้มครองผู้บริโภคโดยตรง และหากพบการจำหน่ายสินค้าปลอม ระบบจะดูแลผู้บริโภคด้วยการระงับสิทธิ์ร้านค้าที่ละเมิดพร้อมประสานเจ้าของแบรนด์และหน่วยงานที่เกี่ยวข้องทันที',
      ],
      en: [
        '4-Layer Anti-Counterfeit Protocol: (Layer 1) Tokenized KYB merchant and manufacturer onboarding; (Layer 2) origin-minted Stateful Digital Twin per item; (Layer 3) transparent PiLogis Hub custody checkpoints; and (Layer 4) final buyer verification upon delivery.',
        'Dual-Secret Stateful Digital Twin: Each unit pairs an external public verification code with a tamper-evident inner secret that updates state once claimed, effectively deterring label cloning and serial-number reuse.',
        'Direct Merchant Accountability & Consumer Care: UniSociety supplies the cryptographic verification protocol rather than acting as physical seller or guarantor. Manufacturers and KYB merchants bear direct legal responsibility for authenticity, safety, and warranties; counterfeit violations result in immediate suspension and lawful referral to brand owners and authorities.',
      ],
    },
    keyHighlights: {
      th: [
        'มั่นใจด้วยระบบตรวจสอบความแท้ 4 ชั้น + Stateful Digital Twin รหัสลับ 2 ชั้น',
        'ผู้ผลิตและร้านค้า KYB รับผิดชอบความแท้และการรับประกันสินค้าโดยตรง',
        'ปกป้องผู้บริโภคทันทีด้วยการระงับสิทธิ์และประสานเจ้าของแบรนด์หากพบของปลอม',
      ],
      en: [
        '4-Layer authenticity verification + Dual-Secret Stateful Digital Twin',
        'Manufacturers & KYB merchants uphold direct legal product accountability',
        'Immediate consumer protection & legal referral if counterfeits appear',
      ],
    },
    voiceScript: {
      th: 'หมวดที่ 4 ความเชื่อมั่นในการค้าและระบบตรวจสอบของแท้ 4 ชั้นใน Pi Modern Trade Hub และ PiLogis Hub ค่ะ เราใช้เทคโนโลยี Stateful Digital Twin รหัสลับ 2 ชั้นเพื่อป้องกันการสวมเลขซ้ำ โดยผู้ผลิตและร้านค้า KYB รับผิดชอบความแท้และคุณภาพสินค้าโดยตรงเพื่อความสบายใจของผู้ซื้อทุกคนค่ะ',
      en: 'Terms Section 4, Trusted 4-Layer Commerce. Pi Modern Trade Hub and PiLogis Hub use Dual-Secret Stateful Digital Twins to prevent serial cloning while KYB merchants stand directly behind authenticity and consumer warranties.',
    },
  },
  {
    id: 'terms-5',
    number: '05',
    title: {
      th: 'คำมั่นสัญญาพื้นที่สีขาว การพิทักษ์สัตว์ด้วยหัวใจ และแนวทางดูแลชุมชน',
      en: 'Our White-Space Community Promise, Compassionate Animal Care & Stewardship',
    },
    frameworkRef: 'Digital Safety Charter · Animal Welfare Law · Good-Faith Safe Harbor',
    plainSummary: {
      th: 'UniSociety คือบ้านหลังสีขาวที่เราทุกคนร่วมกันดูแลให้สะอาด อบอุ่น และปลอดภัย ปลอดบอท สแปม และมิจฉาชีพ พร้อมร่วมใจกันปกป้องสัตว์และยุติคลิปจัดฉากทารุณกรรมสัตว์ (Fake Animal Rescue) ด้วยการเข้าดูแลเหตุเร่งด่วนภายใน 24 ชั่วโมง',
      en: 'UniSociety is a clean, compassionate White-Space home we nurture together — free from bots, spam, and scams, and steadfastly protecting animals by eliminating staged Fake Animal Rescue cruelty videos with 24-hour rapid care.',
    },
    clauses: {
      th: [
        'วัฒนธรรมพื้นที่สีขาวที่อบอุ่น (White-Space Standard): เพื่อปกป้องความสงบสุขของสมาชิกทุกคน เราขอความร่วมมือไม่ใช้บัญชีปลอม บอทปั่นยอด สแปม ลิงก์หลอกลวง หรือการแอบอ้างตัวตนบุคคลอื่น เพื่อรักษาความจริงใจและมิตรภาพในชุมชน',
        'การพิทักษ์สัตว์ด้วยเมตตาและการยุติ Fake Animal Rescue: เราไม่สนับสนุนการสร้าง เผยแพร่ หรือสร้างรายได้จากเนื้อหาที่ทำให้สัตว์ตกอยู่ในอันตราย บาดเจ็บ หรือจัดฉากช่วยเหลือสัตว์เพื่อเรียกยอดรับชมหรือรับบริจาค (Fake Animal Rescue) รวมถึงการทารุณกรรมสัตว์ทุกรูปแบบ',
        'การดูแลชุมชนอย่างสุจริตและโปร่งใส (Good-Faith Moderation): เพื่อคุ้มครองสมาชิกและสัตว์อย่างทันท่วงที UniSociety ขอสงวนสิทธิ์ในการจำกัดการมองเห็น ระงับการสร้างรายได้ ลบเนื้อหา หรือพักบัญชีที่ไม่เป็นไปตามมาตรฐานพื้นที่สีขาวโดยไม่ก่อให้เกิดความรับผิดต่อผู้ละเมิด พร้อมเข้าตรวจสอบเคสสวัสดิภาพสัตว์ภายใน 24 ชั่วโมงและให้ความร่วมมือกับหน่วยงานตามกฎหมาย',
      ],
      en: [
        'Warm White-Space Culture: To preserve peace and authentic friendship for all members, automated bots, spam networks, phishing links, fraudulent schemes, and deceptive impersonation have no place on UniSociety.',
        'Compassionate Animal Welfare & Zero Fake Animal Rescue: Creating, sharing, or monetizing content that endangers, harms, or stages artificial animal rescues for views or donations (Fake Animal Rescue), as well as any form of animal cruelty, is strictly not permitted.',
        'Good-Faith Community Stewardship: To protect people and animals promptly, UniSociety reserves the right to limit visibility, pause monetization, remove violating content, or suspend offending accounts without liability to violators, escalating animal-welfare concerns within 24 hours and supporting lawful authority requests.',
      ],
    },
    keyHighlights: {
      th: [
        'ร่วมกันรักษาพื้นที่สีขาวให้ปลอดบอท สแปม ฟิชชิ่ง และมิจฉาชีพ',
        'ปกป้องสวัสดิภาพสัตว์และยุติคลิปจัดฉากทารุณกรรมสัตว์ (Fake Animal Rescue)',
        'ดูแลเหตุเร่งด่วนภายใน 24 ชม. ระงับการสร้างรายได้ และประสานหน่วยงานตามกฎหมาย',
      ],
      en: [
        'Shared White-Space standard free of bots, spam, phishing, and scams',
        'Heartfelt animal protection with zero tolerance for Fake Animal Rescue',
        '24-hour rapid response, instant demonetization & lawful cooperation',
      ],
    },
    voiceScript: {
      th: 'หมวดที่ 5 คำมั่นสัญญาพื้นที่สีขาวและการพิทักษ์สัตว์ค่ะ เราร่วมกันดูแล UniSociety ให้ปลอดบอท สแปม มิจฉาชีพ และร่วมใจกันปกป้องสัตว์ ยุติคลิปจัดฉากทารุณกรรมสัตว์ Fake Animal Rescue ด้วยการเข้าตรวจสอบและดูแลเร่งด่วนภายใน 24 ชั่วโมงค่ะ',
      en: 'Terms Section 5, White-Space and Animal Welfare Promise. Together we keep UniSociety free of bots, spam, and scams while compassionately protecting animals against Fake Animal Rescue with 24-hour rapid response.',
    },
  },
  {
    id: 'terms-6',
    number: '06',
    title: {
      th: 'ความโปร่งใสในการแบ่งปัน Proof-of-Aid และขอบเขตความช่วยเหลือ',
      en: 'Proof-of-Aid Transparent Sharing Protocol & Clear Legal Boundaries',
    },
    frameworkRef: 'Charitable Transparency Standard · Anti-Fraud Verification',
    plainSummary: {
      th: 'เพื่อให้ทุกน้ำใจส่งถึงผู้ที่ต้องการความช่วยเหลือจริงอย่างเต็มเม็ดเต็มหน่วย ทุกเคสผ่านการยืนยัน Proof-of-Aid ครบ 5 ด่าน (GPS จริง, Pioneer ยืนยัน, สแกนสถานพยาบาล, ใบรับรองแพทย์ และใบเสร็จจริง) โดย UniSociety ไม่ใช่มูลนิธิและไม่ถือครองเงินบริจาค เงินทุกบาทส่งตรงสู่ผู้รับที่ยืนยันแล้ว',
      en: 'So every act of kindness reaches those truly in need, each case is verified through 5-step Proof-of-Aid checks (live GPS, local Pioneer witness, hospital scan, medical certificate, and genuine receipts). UniSociety is not a charity or fund custodian — support settles directly to verified recipients.',
    },
    clauses: {
      th: [
        'มาตรฐานยืนยันความช่วยเหลือจริง 5 ด่าน (Proof-of-Aid Protocol): ทุกเคสขอรับความช่วยเหลือ (ผู้ป่วย ผู้ประสบภัย หรือสัตว์บาดเจ็บ) ผ่านการยืนยันครบทุกขั้นตอน ได้แก่ (1) พิกัด GPS จริง ณ สถานที่, (2) การยืนยันโดย Pioneer ในพื้นที่ที่ผ่าน KYC, (3) การสแกนรับรองจากสถานพยาบาลหรือคลินิกสัตวแพทย์ที่ได้รับใบอนุญาต, (4) ใบรับรองแพทย์/สัตวแพทย์ และ (5) ใบเสร็จรับเงินจริงที่ตรวจสอบยอดได้',
        'สถานะเทคโนโลยีเพื่อความโปร่งใสและการออกใบเสร็จภาษี: UniSociety เป็นเพียงเครื่องมือเทคโนโลยีตรวจสอบความโปร่งใส มิใช่มูลนิธิ สมาคมการกุศล หรือผู้รับฝากเงินบริจาค เงินช่วยเหลือจะโอนตรงไปยังสถานพยาบาลหรือบัญชีที่ได้รับการรับรองโดยไม่ผ่านการถือครองของแพลตฟอร์ม ทั้งนี้ใบเสร็จรับเงินหรือใบอนุโมทนาบัตรเพื่อลดหย่อนภาษี (หากมี) จะออกโดยสถานพยาบาลหรือองค์กรสาธารณกุศลผู้รับเงินโดยตรง',
        'ความห่วงใยในเหตุฉุกเฉินและการป้องกันการแอบอ้าง: ระบบ Proof-of-Aid มิใช่บริการแพทย์ฉุกเฉิน (หากเกิดเหตุฉุกเฉินถึงชีวิต กรุณาติดต่อสายด่วน 1669 / 911 / 112 ทันทีเพื่อความปลอดภัยสูงสุด) และเพื่อปกป้องน้ำใจของผู้ให้ หากพบการปลอมแปลงใบรับรองแพทย์หรือใบเสร็จรับเงิน ระบบจะระงับเคสทันทีและส่งต่อหลักฐานเพื่อดำเนินการตามกฎหมาย',
      ],
      en: [
        '5-Point Proof-of-Aid Verification: Every humanitarian or veterinary relief case is verified through (1) live on-site GPS check-in, (2) independent KYC-verified local Pioneer attestation, (3) accredited hospital or veterinary clinic scan, (4) official medical/veterinary certificate, and (5) verifiable itemized receipts.',
        'Non-Charity Transparency Protocol & Tax Receipts: UniSociety is strictly a transparency software protocol — not a registered charity, foundation, or fiduciary custodian. Contributions settle directly to verified hospitals or approved accounts without platform custody; any applicable tax receipts are issued solely by the receiving accredited institution.',
        'Emergency Care Reminder & Anti-Fraud Protection: Proof-of-Aid is not an emergency medical dispatch service (please dial local emergency services such as 1669 / 911 / 112 immediately for life-threatening situations). To safeguard donor goodwill, falsified certificates or receipts trigger immediate suspension and lawful fraud referral.',
      ],
    },
    keyHighlights: {
      th: [
        'อุ่นใจครบ 5 ด่าน Proof-of-Aid: GPS จริง + Pioneer + สแกนโรงพยาบาล + ใบรับรองแพทย์ + ใบเสร็จจริง',
        'UniSociety ไม่ใช่มูลนิธิและไม่ถือครองเงินบริจาค น้ำใจส่งตรงถึงสถานพยาบาลหรือผู้รับจริง',
        'เหตุฉุกเฉินถึงชีวิตโปรดติดต่อสายด่วน 1669 / 911 / 112 ทันที และคุ้มครองผู้ให้จากเคสแอบอ้าง',
      ],
      en: [
        '5-step Proof-of-Aid: live GPS, Pioneer, hospital scan, certificate & official receipts',
        'Not a charity or fund custodian — direct verified settlement to accredited recipients',
        'Not emergency dispatch (dial 1669 / 911 / 112); donor goodwill protected from fraud',
      ],
    },
    voiceScript: {
      th: 'หมวดที่ 6 ความโปร่งใสในการแบ่งปัน Proof-of-Aid ค่ะ เพื่อให้น้ำใจส่งถึงผู้รับจริงครบทุกบาท ทุกเคสจะผ่านการยืนยันครบ 5 ด่าน ทั้ง GPS จริง Pioneer ยืนยัน สแกนจากโรงพยาบาล ใบรับรองแพทย์ และใบเสร็จจริง โดย UniSociety ไม่ใช่มูลนิธิและไม่ถือครองเงินบริจาค และหากมีเหตุฉุกเฉินถึงชีวิตให้ติดต่อสายด่วน 1669 ทันทีค่ะ',
      en: 'Terms Section 6, Proof-of-Aid Transparency. Every relief case completes 5-point verification including live GPS, local Pioneer attestation, hospital scan, medical certificate, and official receipts. UniSociety is not a charity or fund custodian, and for emergencies always call local emergency services immediately.',
    },
  },
  {
    id: 'terms-7',
    number: '07',
    title: {
      th: 'การใช้งานสินทรัพย์ดิจิทัล Stablecoin OUSD และโทเคน RWA อย่างรู้เท่าทัน (Non-Custodial)',
      en: 'Responsible Digital Assets, Stablecoin OUSD & RWA Tokens (Non-Custodial)',
    },
    frameworkRef: 'Global Digital Asset Law · Non-Custodial Interface · Geo-Compliance',
    plainSummary: {
      th: 'การเชื่อมต่อ Stablecoin OUSD หรือโทเคน RWA ทำผ่านกระเป๋า Non-Custodial ที่คุณควบคุมเอง 100% UniSociety เป็นเพียงเครื่องมือเชื่อมต่อทางซอฟต์แวร์ ไม่ใช่ผู้ออกเหรียญ ไม่ใช่ศูนย์ซื้อขาย และไม่ใช่ที่ปรึกษาการลงทุน เพื่อให้คุณตัดสินใจทุกก้าวอย่างรอบคอบและสอดคล้องกับกฎหมายในประเทศของคุณ',
      en: 'Every Stablecoin OUSD and RWA token interaction runs through your self-custodied Non-Custodial Wallet. UniSociety serves purely as a software interface — not an issuer, exchange, or financial advisor — empowering mindful decisions aligned with your local laws.',
    },
    clauses: {
      th: [
        'อำนาจการควบคุมด้วยตนเองผ่านกระเป๋า Non-Custodial: คุณดูแลและควบคุมความปลอดภัยของ Private Key ที่อยู่ปลายทาง และธุรกรรมที่เกี่ยวข้องกับ Stablecoin OUSD, โทเคน Pi หรือโทเคนสินทรัพย์จริง (RWA) ด้วยตนเองอย่างสมบูรณ์ โดยธุรกรรมที่ลงนามยืนยันบนบล็อกเชนแล้วจะไม่สามารถยกเลิกหรือย้อนกลับโดย UniSociety ได้',
        'ความชัดเจนด้านขอบเขตบริการและข้อมูลความเสี่ยง: UniSociety มิใช่ผู้ออกเหรียญ (Token Issuer), มิใช่ศูนย์ซื้อขายสินทรัพย์ดิจิทัล (Exchange), มิใช่นายหน้า (Broker-Dealer) และมิใช่ที่ปรึกษาการลงทุนหรือภาษี ข้อมูลบน Pi Pro & Asset Services มีไว้เพื่อความโปร่งใสในการใช้งาน มิใช่คำแนะนำการลงทุน (Not Financial Advice) และ UniSociety ไม่สามารถรับประกันความเสถียรของมูลค่า OUSD, ผลตอบแทนของโทเคน RWA หรือการทำงานของ Smart Contract ภายนอกได้',
        'ความสอดคล้องกับกฎหมายแต่ละประเทศ (Jurisdictional & Geo-Compliance): เราส่งเสริมให้ทุกคนใช้งานอย่างสอดคล้องกับกฎหมายสินทรัพย์ดิจิทัล หลักทรัพย์ และภาษีในเขตอำนาจศาลของตน ทั้งนี้ UniSociety ขอสงวนสิทธิ์ในการปรับหรือจำกัดการเข้าถึงบางโมดูลในพื้นที่ที่กฎหมายท้องถิ่นหรือมาตรการคว่ำบาตรกำหนดไว้',
      ],
      en: [
        'Self-Custodied Non-Custodial Control: You maintain complete control over your Private Keys, recipient addresses, and transactions involving Stablecoin OUSD, Pi, or Real-World Asset (RWA) tokens via Non-Custodial Wallets. Signed blockchain transactions are final and irreversible by UniSociety.',
        'Clear Service Boundaries & Risk Awareness: UniSociety is not a token issuer, exchange, broker-dealer, or financial/tax advisor. Information in Pi Pro & Asset Services is never financial advice, and UniSociety makes no warranty regarding OUSD peg stability, RWA returns, or external smart-contract execution.',
        'Local Law & Jurisdictional Geo-Compliance: Members are responsible for complying with local securities, digital-asset, and tax laws, and UniSociety may adjust or geo-restrict specific interfaces where required by local regulation or sanctions.',
      ],
    },
    keyHighlights: {
      th: [
        'ใช้งานผ่านกระเป๋า Non-Custodial ที่คุณถือกุญแจและตัดสินใจเอง 100%',
        'โปร่งใสชัดเจน: ไม่ใช่ผู้ออกเหรียญ ไม่ใช่ศูนย์ซื้อขาย และไม่ใช่คำแนะนำการลงทุน',
        'สอดคล้องกับกฎหมายท้องถิ่นและมาตรการ Geo-Compliance ในแต่ละประเทศ',
      ],
      en: [
        '100% self-custodied Non-Custodial Wallet sovereignty',
        'Transparent scope: not an issuer, exchange, or investment advisor',
        'Aligned with local digital-asset, tax laws & jurisdictional geo-compliance',
      ],
    },
    voiceScript: {
      th: 'หมวดที่ 7 การใช้งานสินทรัพย์ดิจิทัล Stablecoin OUSD และโทเคน RWA ค่ะ ทุกการใช้งานทำผ่านกระเป๋า Non-Custodial ที่คุณควบคุมเองทั้งหมด UniSociety เป็นเพียงเครื่องมือเชื่อมต่อซอฟต์แวร์ ไม่ใช่ผู้ออกเหรียญ ไม่ใช่ศูนย์ซื้อขาย และไม่ใช่ที่ปรึกษาการลงทุนค่ะ',
      en: 'Terms Section 7, Stablecoin OUSD and RWA Tokens. Interactions happen strictly through your Non-Custodial Wallet; UniSociety is a software interface rather than an issuer, exchange, or investment advisor.',
    },
  },
  {
    id: 'terms-8',
    number: '08',
    title: {
      th: 'ระบบนิเวศเปิดกว้างแบบไม่ผูกขาดและมิตรภาพกับพาร์ทเนอร์ (Non-Exclusive Ecosystem)',
      en: 'Open Non-Exclusive Ecosystem & Independent Partner Collaboration',
    },
    frameworkRef: 'Fair Competition Law · Open Modular Ecosystem Charter',
    plainSummary: {
      th: 'UniSociety เชื่อมั่นในการเติบโตร่วมกันแบบเปิดกว้างและไม่ผูกขาด (Non-Exclusive) ร้านค้า ผู้ให้บริการขนส่ง สถานพยาบาล และพาร์ทเนอร์ระดับโลกสามารถร่วมงานกับเราได้อย่างอิสระโดยไม่ถูกจำกัดโอกาสทางธุรกิจ และดูแลใบอนุญาตของตนเองอย่างเป็นอิสระ',
      en: 'UniSociety believes in open, Non-Exclusive growth with zero lock-in. Merchants, logistics providers, hospitals, and global partners collaborate freely as independent organizations responsible for their own licenses and commitments.',
    },
    clauses: {
      th: [
        'ความร่วมมือแบบเปิดและไม่ผูกขาด (Non-Exclusive Collaboration): การเข้าร่วมเป็นพาร์ทเนอร์ ร้านค้า KYB ผู้ให้บริการขนส่ง สถานพยาบาล หรือพันธมิตรเทคโนโลยีบน UniSociety เปิดกว้างอย่างอิสระโดยไม่จำกัดสิทธิ์ในการร่วมมือกับแพลตฟอร์มอื่น เว้นแต่มีข้อตกลงเฉพาะโครงการร่วมกันเป็นลายลักษณ์อักษร',
        'ความเป็นอิสระทางกฎหมายของแต่ละองค์กร (No Agency or Joint Venture): พาร์ทเนอร์ทุกรายดำเนินงานในฐานะนิติบุคคลอิสระที่ดูแลใบอนุญาต ภาษี บุคลากร และการรับประกันบริการของตนเองอย่างสมบูรณ์ โดยไม่ก่อให้เกิดสถานะตัวแทน นายหน้า หรือกิจการร่วมค้าที่ผูกพันหนี้สินแทน UniSociety หรือผู้ก่อตั้ง',
      ],
      en: [
        'Open Non-Exclusive Collaboration: Joining UniSociety as a KYB merchant, carrier, healthcare provider, or technology partner imposes zero exclusivity lock-in unless mutually agreed in a separate written project contract.',
        'Independent Legal Status (No Agency or Joint Venture): Every partner operates independently, holding full responsibility for its own licenses, taxes, team, and warranties without authority to bind UniSociety or its founder.',
      ],
    },
    keyHighlights: {
      th: [
        'ระบบนิเวศแบบเปิด ไม่ผูกขาดร้านค้าหรือพาร์ทเนอร์ (Non-Exclusive)',
        'ส่งเสริมการแข่งขันที่เป็นธรรมและโอกาสการเติบโตร่วมกันอย่างยั่งยืน',
        'พาร์ทเนอร์ดำเนินงานอิสระ ไม่ก่อภาระผูกพันแทน UniSociety หรือผู้ก่อตั้ง',
      ],
      en: [
        'Open, non-exclusive partnerships with zero vendor lock-in',
        'Encourages fair global competition and sustainable mutual growth',
        'Independent entity status — no agency or joint-venture liability',
      ],
    },
    voiceScript: {
      th: 'หมวดที่ 8 ระบบนิเวศเปิดกว้างแบบไม่ผูกขาดค่ะ UniSociety ยึดหลัก Non-Exclusive Ecosystem เปิดโอกาสให้ร้านค้า ขนส่ง สถานพยาบาล และพาร์ทเนอร์ทั่วโลกร่วมงานอย่างอิสระโดยไม่ปิดกั้นโอกาสทางธุรกิจค่ะ',
      en: 'Terms Section 8, Open Non-Exclusive Ecosystem. UniSociety welcomes merchants, carriers, hospitals, and global partners freely with zero exclusivity lock-in and full organizational independence.',
    },
  },
  {
    id: 'terms-9',
    number: '09',
    title: {
      th: 'ความชัดเจนด้านขอบเขตความรับผิด การคุ้มครองแพลตฟอร์ม (Indemnification) และเหตุสุดวิสัย',
      en: 'Fair Liability Boundaries, Platform Protection (Indemnification) & Force Majeure',
    },
    frameworkRef: 'Intermediary Safe Harbor · Commercial Liability Standards',
    plainSummary: {
      th: 'เพื่อให้พื้นที่สีขาวแห่งนี้ยืนหยัดดูแลทุกคนได้ในระยะยาว เรากำหนดขอบเขตความรับผิดของตัวกลางเทคโนโลยีอย่างชัดเจนและเป็นธรรม ไม่รับผิดแทนเหตุสุดวิสัยของบล็อกเชนภายนอกหรือการทำกุญแจกระเป๋าหาย ขณะเดียวกันยังคงเคารพสิทธิ์คุ้มครองผู้บริโภคตามกฎหมายของคุณไว้อย่างครบถ้วน',
      en: 'To sustain this safe space for everyone long-term, we define clear, fair technology-intermediary boundaries — disclaiming external blockchain outages or lost user keys and requiring accountability for unlawful third-party violations — while always honoring mandatory statutory consumer rights.',
    },
    clauses: {
      th: [
        'ขอบเขตความรับผิดอย่างเป็นธรรมของตัวกลางซอฟต์แวร์: ภายใต้ขอบเขตสูงสุดที่กฎหมายอนุญาต UniSociety, นิติบุคคลผู้ดำเนินการที่ได้รับมอบอำนาจ และ Ms. Ramida Moonchai ไม่รับผิดต่อความเสียหายทางอ้อม การสูญเสียกำไร เหตุสุดวิสัย (Force Majeure) ความขัดข้องของเครือข่ายบล็อกเชนสาธารณะ การทำ Private Key สูญหายโดยผู้ใช้ ความไม่สมบูรณ์ของฟีเจอร์ในช่วงทดสอบระบบ (Beta/Sandbox) หรือข้อพิพาทโดยตรงระหว่างผู้ซื้อและร้านค้า โดยเพดานความรับผิดรวมสูงสุดของแพลตฟอร์ม (หากมี) จะไม่เกินค่าธรรมเนียมที่ผู้ใช้ชำระตรงให้แก่ UniSociety ในรอบ 12 เดือนที่ผ่านมา',
        'ความรับผิดชอบร่วมกันและการชดใช้ค่าเสียหาย (Indemnification): ผู้ใช้ ร้านค้า KYB ครีเอเตอร์ และพาร์ทเนอร์ตกลงดูแลรับผิดชอบและชดใช้ค่าเสียหาย ค่าปรับ หรือค่าทนายความตามสมควรให้แก่ UniSociety, นิติบุคคลผู้ดำเนินการ และ Ms. Ramida Moonchai จากข้อเรียกร้องของบุคคลภายนอกที่เกิดจากการละเมิดกฎบัตร การจำหน่ายสินค้าปลอม การละเมิดลิขสิทธิ์ หรือการปลอมแปลงเอกสาร Proof-of-Aid โดยฝ่ายตน',
        'การคุ้มครองสิทธิ์ผู้บริโภคตามกฎหมายเสมอ: ไม่มีข้อความใดในหมวดนี้ที่ตัดสิทธิ์หรือจำกัดความรับผิดกรณีจงใจ ประมาทเลินเล่ออย่างร้ายแรง หรือสิทธิ์คุ้มครองผู้บริโภคอันไม่อาจยกเว้นได้ตามกฎหมายในประเทศของคุณ',
      ],
      en: [
        'Fair Software-Intermediary Liability Scope: To the fullest extent permitted by law, UniSociety, its authorized operating entities, and Ms. Ramida Moonchai are not liable for indirect or consequential damages, force majeure events, external blockchain disruptions, Beta/Sandbox testing adjustments, user-lost private keys, or direct third-party merchant disputes. Where permitted by law, aggregate platform liability shall not exceed direct platform fees paid by the user over the preceding 12 months.',
        'Accountability & Indemnification: Users, KYB merchants, creators, and partners agree to defend, indemnify, and hold harmless UniSociety, its authorized operating entities, and Ms. Ramida Moonchai against third-party claims, fines, or reasonable legal costs arising from their breach of this Charter, counterfeit goods, IP infringement, or fraudulent Proof-of-Aid submissions.',
        'Mandatory Consumer Rights Always Preserved: Nothing in this Charter excludes liability for willful misconduct, gross negligence, or any mandatory statutory consumer rights under applicable local law.',
      ],
    },
    keyHighlights: {
      th: [
        'กำหนดขอบเขตความรับผิดของตัวกลางเทคโนโลยี เหตุสุดวิสัย และช่วงทดสอบ Beta/Sandbox อย่างโปร่งใส',
        'มีกลไกชดใช้ค่าเสียหาย (Indemnification) เพื่อปกป้องชุมชนและแพลตฟอร์มจากการกระทำผิดกฎหมาย',
        'เคารพสิทธิ์คุ้มครองผู้บริโภคตามกฎหมายอันไม่อาจยกเว้นได้เสมอ',
      ],
      en: [
        'Clear intermediary liability scope covering force majeure & Beta/Sandbox testing',
        'Indemnification protection against counterfeit, IP, or fraud violations',
        'Mandatory statutory consumer rights are always respected',
      ],
    },
    voiceScript: {
      th: 'หมวดที่ 9 ขอบเขตความรับผิดและการคุ้มครองแพลตฟอร์มค่ะ เรากำหนดขอบเขตของตัวกลางเทคโนโลยี เหตุสุดวิสัย และความยืดหยุ่นช่วงทดสอบระบบไว้อย่างชัดเจนและเป็นธรรม เพื่อให้พื้นที่สีขาวนี้ยั่งยืน โดยยังคงเคารพสิทธิ์คุ้มครองผู้บริโภคตามกฎหมายของคุณไว้อย่างครบถ้วนค่ะ',
      en: 'Terms Section 9, Fair Liability Boundaries and Indemnification. We define balanced intermediary boundaries covering external outages and Beta testing so our community remains sustainable while always honoring mandatory consumer rights.',
    },
  },
  {
    id: 'terms-10',
    number: '10',
    title: {
      th: 'การไกล่เกลี่ยด้วยมิตรภาพ กฎหมายที่ใช้บังคับ การแยกส่วนสัญญา และการติดต่อศูนย์ความเชื่อมั่น',
      en: 'Amicable Mediation, Governing Law, Severability & Trust Desk Contact',
    },
    frameworkRef: 'Thai Civil & Commercial Law · THAC / ICC · Severability',
    plainSummary: {
      th: 'หากเกิดความเห็นต่าง เราพร้อมรับฟังและเน้นการไกล่เกลี่ยอย่างอบอุ่นเป็นธรรมภายใน 30 วันเป็นอันดับแรก ภายใต้กฎหมายไทยควบคู่มาตรฐานอนุญาโตตุลาการสากล และคุณสามารถติดต่อศูนย์ความเชื่อมั่นได้ทั้งในแอปหรือผ่านช่องทางทางการบนหน้าเว็บไซต์หลักของ UniSociety',
      en: 'Whenever misunderstandings arise, we listen first through fair 30-day amicable mediation under Thai law and neutral international arbitration (THAC / ICC). Reach our Trust Desk anytime via the in-app menu or official channels on UniSociety’s main website.',
    },
    clauses: {
      th: [
        'การรับฟังและไกล่เกลี่ยอย่างเป็นธรรมภายใน 30 วัน: หากมีข้อพิพาทหรือข้อกังวล คู่กรณีตกลงร่วมกันเจรจาหาทางออกอย่างสันติผ่านศูนย์ไกล่เกลี่ยและศูนย์ความเชื่อมั่น (Trust Desk) ของ UniSociety ภายใน 30 วันเป็นอันดับแรก ภายใต้กฎหมายแห่งราชอาณาจักรไทยโดยไม่ตัดสิทธิ์ความคุ้มครองอันจำเป็นตามกฎหมายท้องถิ่นของผู้ใช้ในต่างประเทศ และหากยังไม่อาจตกลงกันได้ให้เข้าสู่กระบวนการอนุญาโตตุลาการที่เป็นกลาง (เช่น THAC หรือ ICC)',
        'การแยกส่วนสัญญา การคงอยู่ และการส่งต่อการดำเนินงาน (Severability, Survival & Assignment): หากข้อกำหนดข้อใดไม่อาจใช้บังคับได้ในบางเขตอำนาจศาล ข้อกำหนดส่วนอื่นทั้งหมดยังคงสมบูรณ์ 100% ข้อกำหนดเรื่องทรัพย์สินทางปัญญา การชดใช้ค่าเสียหาย และขอบเขตความรับผิดยังคงมีผลต่อเนื่อง ทั้งนี้ผู้ก่อตั้งสามารถมอบหมายการดำเนินงานเชิงพาณิชย์ให้แก่นิติบุคคลของ UniSociety ได้โดยไม่ลดทอนสิทธิของคุณหรือลิขสิทธิ์ของผู้ก่อตั้ง',
        'การตีความ การอัปเดตเวอร์ชัน และช่องทางติดต่อทางการ: แถบสรุปภาษาเรียบง่ายและเสียงบรรยายจากพิ้งค์ทิกกี้จัดทำขึ้นเพื่อความเข้าใจที่อบอุ่นและทั่วถึง ส่วนเนื้อหาทางกฎหมายให้ยึดตามข้อความฉบับเต็มในแต่ละหมวดเมื่อเปิดให้บริการสาธารณะเต็มรูปแบบ (ข้อพิพาทในไทยยึดภาษาไทย อนุญาโตตุลาการสากลยึดภาษาอังกฤษ) ทุกการอัปเดตสำคัญจะแจ้งให้ทราบล่วงหน้าพร้อมประทับรหัสแฮช SHA-256 และคุณสามารถติดต่อ DPO หรือศูนย์ความเชื่อมั่นได้ผ่านเมนูศูนย์ความเชื่อมั่นในแอป หรือช่องทางติดต่อทางการที่ประกาศบนหน้าเว็บไซต์หลักของ UniSociety',
      ],
      en: [
        '30-Day Amicable Mediation & Neutral Arbitration: Any concern or dispute enters respectful good-faith mediation via the UniSociety Trust Desk for 30 days first. This Charter is governed by the laws of the Kingdom of Thailand without depriving international members of mandatory local consumer protections, with unresolved matters referred to neutral arbitration (THAC or ICC).',
        'Severability, Survival & Entity Assignment: If any single clause is held unenforceable locally, all remaining provisions stay in full effect. Clauses on IP ownership, indemnification, and liability boundaries survive account closure. Operational duties may be assigned to authorized UniSociety corporate entities without diminishing member rights or founder IP ownership.',
        'Interpretation, Versioned Updates & Official Contact: Plain-Language Summaries and Pink Tikky narrations foster effortless clarity while formal numbered clauses govern legally upon full public launch (Thai prevails domestically; English prevails in international arbitration). Material updates receive transparent advance notice with SHA-256 verification, and our DPO and Trust Desk remain reachable via the in-app Trust Desk menu or official contact channels on UniSociety’s main website.',
      ],
    },
    keyHighlights: {
      th: [
        'รับฟังและไกล่เกลี่ยอย่างเป็นธรรมภายใน 30 วัน ภายใต้กฎหมายไทยและ THAC/ICC',
        'มีหลักการแยกส่วนสัญญา (Severability) และการอัปเดตเวอร์ชันพร้อมรหัส SHA-256 โปร่งใส',
        'ติดต่อ DPO และ Trust Desk ได้ผ่านเมนูศูนย์ความเชื่อมั่นในแอป หรือเว็บไซต์หลักของ UniSociety',
      ],
      en: [
        '30-day fair amicable mediation first under Thai law & THAC / ICC',
        'Severability protection & transparent SHA-256 versioned updates',
        'Reach DPO & Trust Desk via the in-app Trust Desk menu or UniSociety’s main website',
      ],
    },
    voiceScript: {
      th: 'หมวดที่ 10 การไกล่เกลี่ยด้วยมิตรภาพและช่องทางติดต่อค่ะ หากมีข้อกังวล เราเน้นรับฟังและไกล่เกลี่ยอย่างเป็นธรรมภายใน 30 วันเป็นอันดับแรก ภายใต้กฎหมายไทยและมาตรฐานสากล และคุณสามารถติดต่อศูนย์ความเชื่อมั่นได้ทั้งจากเมนูในแอปและทางหน้าเว็บไซต์หลักของ UniSociety ได้เสมอค่ะ',
      en: 'Terms Section 10, Amicable Mediation and Trust Desk Contact. We listen first through fair 30-day mediation under Thai law and international standards, and our Trust Desk is always reachable via the in-app menu or UniSociety’s main website.',
    },
  },
];

// Deterministic pure-JS SHA-256 fallback (FIPS 180-4) in case Web Crypto subtle is unavailable in insecure preview origins
function sha256FallbackHex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }
  return Array.from(H)
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

let cachedCharterHash: string | null = null;

export async function computeCharterContentHash(): Promise<string> {
  if (cachedCharterHash) return cachedCharterHash;
  const canonicalPayload = JSON.stringify({
    version: LEGAL_CHARTER_VERSION,
    copyright: LEGAL_COPYRIGHT_LINE,
    privacy: PRIVACY_POLICY_SECTIONS.map((s) => ({
      id: s.id,
      title: s.title,
      clauses: s.clauses,
    })),
    terms: TERMS_OF_SERVICE_SECTIONS.map((s) => ({
      id: s.id,
      title: s.title,
      clauses: s.clauses,
    })),
  });

  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    try {
      const encoded = new TextEncoder().encode(canonicalPayload);
      const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      cachedCharterHash = hex;
      return hex;
    } catch {
      // Fall back to deterministic FIPS 180-4 SHA-256 below
    }
  }
  cachedCharterHash = sha256FallbackHex(canonicalPayload);
  return cachedCharterHash;
}

export function generateSecureReceiptId(year = new Date().getFullYear()): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(10);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    const seed = Date.now();
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = ((seed >>> (i % 24)) ^ (i * 73 + 19)) & 0xff;
    }
  }
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `UNI-CHARTER-${year}-${suffix}`;
}

export function isConsentCurrent(record: LegalConsentRecord | null): boolean {
  return (
    record !== null &&
    record.action === 'accepted' &&
    record.charterVersion === LEGAL_CHARTER_VERSION
  );
}

export function loadLegalConsentRecord(): LegalConsentRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LEGAL_CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LegalConsentRecord>;
    if (
      typeof parsed.acceptedAtIso === 'string' &&
      typeof parsed.receiptId === 'string' &&
      typeof parsed.charterVersion === 'string'
    ) {
      return {
        charterVersion: parsed.charterVersion,
        charterContentHash:
          typeof parsed.charterContentHash === 'string' && /^[a-f0-9]{64}$/.test(parsed.charterContentHash)
            ? parsed.charterContentHash
            : '',
        action: parsed.action === 'withdrawn' ? 'withdrawn' : 'accepted',
        acceptedAtIso: parsed.acceptedAtIso,
        acceptedBy: typeof parsed.acceptedBy === 'string' ? parsed.acceptedBy : 'UniSociety Member',
        language: typeof parsed.language === 'string' ? parsed.language : 'th',
        receiptId: parsed.receiptId,
        privacySectionsCount:
          typeof parsed.privacySectionsCount === 'number' ? parsed.privacySectionsCount : 8,
        termsSectionsCount:
          typeof parsed.termsSectionsCount === 'number' ? parsed.termsSectionsCount : 10,
        storageMode: parsed.storageMode === 'cloud-firestore' ? 'cloud-firestore' : 'local-device',
        cloudDocumentId:
          typeof parsed.cloudDocumentId === 'string' ? parsed.cloudDocumentId : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function persistLegalConsentLocally(record: LegalConsentRecord): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LEGAL_CONSENT_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export async function createLegalConsentRecord(
  acceptedBy: string,
  language: string,
  action: 'accepted' | 'withdrawn' = 'accepted'
): Promise<LegalConsentRecord> {
  const now = new Date();
  const contentHash = await computeCharterContentHash();
  const record: LegalConsentRecord = {
    charterVersion: LEGAL_CHARTER_VERSION,
    charterContentHash: contentHash,
    action,
    acceptedAtIso: now.toISOString(),
    acceptedBy: acceptedBy.trim().slice(0, 120) || 'UniSociety Member',
    language: language.trim().slice(0, 16) || 'th',
    receiptId: generateSecureReceiptId(now.getFullYear()),
    privacySectionsCount: PRIVACY_POLICY_SECTIONS.length,
    termsSectionsCount: TERMS_OF_SERVICE_SECTIONS.length,
    storageMode: 'local-device',
  };
  persistLegalConsentLocally(record);
  return record;
}

export function getPinkTikkyCharterSummaryScript(
  tab: LegalTabId,
  locale: 'th' | 'en'
): string {
  if (tab === 'privacy') {
    return locale === 'en'
      ? "Hello! Pink Tikky here with a warm plain-language summary of UniSociety's Privacy Policy, edition 2026.3 — our Pre-Launch and Beta Readiness Edition by Ms. Ramida Moonchai. First, we uphold Zero-Raw-KYC-PII: your raw ID card, passport, and biometric scans stay with you, while we receive only encrypted Tokenized KYC and KYB status tokens. Second, we store minimal data with zero background GPS tracking, checking location only when you tap to confirm a real Proof-of-Aid case. Third, Pink Tikky and voice-command tools are progressively rolling out for testing to make access effortless, and your face and voice are never sold or cloned. Fourth, Ethical Kids Zone cares for youth under COPPA and GDPR-K, while Crypto-Agile Post-Quantum-ready encryption, Non-Custodial wallets, and a 72-hour breach notice promise protect your peace of mind. Finally, you can inspect, export, withdraw consent right here, or contact our DPO and Trust Desk via the in-app menu or UniSociety's official website anytime!"
      : 'สวัสดีค่า! เสือน้อยพิ้งค์ทิกกี้ขอสรุปนโยบายความเป็นส่วนตัวของ UniSociety ฉบับที่ 2026.3 ฉบับเตรียมพร้อมสำหรับการทดสอบระบบ โดยคุณรมิดา มูลชัย ให้ฟังแบบอบอุ่นเข้าใจง่ายนะคะ หนึ่ง เราดูแลคุณด้วยหลัก Zero-Raw-KYC-PII ไม่เก็บภาพบัตรประชาชน พาสปอร์ต หรือสแกนใบหน้าดิบ รับเฉพาะสถานะยืนยันตัวตนจากพาร์ทเนอร์ค่ะ สอง เราเก็บข้อมูลเท่าที่จำเป็นและไม่แอบติดตาม GPS เบื้องหลัง จะใช้เฉพาะตอนกดยืนยันเคสช่วยเหลือจริงค่ะ สาม ฟีเจอร์ผู้ช่วยอัจฉริยะพิ้งค์ทิกกี้และระบบเสียงกำลังทยอยเปิดให้ทดสอบเพื่อช่วยให้ทุกคนเข้าถึงข้อมูลได้ง่ายขึ้น โดยไม่ขายหรือโคลนใบหน้าและเสียงของคุณค่ะ สี่ น้องๆ ปลอดภัยใน Ethical Kids Zone ตามมาตรฐาน COPPA และ GDPR-K พร้อมการเข้ารหัสแบบ Crypto-Agile รองรับยุคควอนตัม กระเป๋า Non-Custodial ที่คุณถือกุญแจเอง และคำมั่นแจ้งเหตุภายใน 72 ชั่วโมง และห้า คุณสามารถส่งออกข้อมูล ถอนความยินยอมในหน้านี้ หรือติดต่อเจ้าหน้าที่ DPO และศูนย์ความเชื่อมั่นได้ทั้งจากเมนูในแอปและทางหน้าเว็บไซต์หลักของ UniSociety ทุกเมื่อเลยค่ะ!';
  }

  return locale === 'en'
    ? "Hello! Pink Tikky here with a warm plain-language summary of UniSociety's Terms of Service, edition 2026.3 — our Pre-Launch and Beta Readiness Edition. First, this Charter is shared for transparency during testing and becomes formally binding upon full public launch, with respectful developer flexibility to refine features during Beta. Second, UniSociety is a Zero-Custody software bridge — never a bank or custodian; all payments settle directly via Smart Contracts or licensed institutions. Third, Pink Tikky and UniSociety are copyrighted by Ms. Ramida Moonchai, while creators keep 100 percent ownership in Uni-IP Vault with Blockchain Timestamps, Invisible Watermarks, Smart Royalty Split, and fair Notice-and-Takedown protection. Fourth, Pi Modern Trade Hub and PiLogis Hub use a 4-layer Stateful Digital Twin protocol while KYB merchants stand directly behind authenticity. Fifth, together we nurture a White-Space community free of bots, scams, and Fake Animal Rescue cruelty, with 5-point Proof-of-Aid transparency. Finally, OUSD and RWA run strictly via your Non-Custodial wallet in an open, non-exclusive ecosystem with fair 30-day mediation!"
    : 'สวัสดีค่า! เสือน้อยพิ้งค์ทิกกี้ขอสรุปข้อกำหนดการให้บริการของ UniSociety ฉบับที่ 2026.3 ฉบับเตรียมพร้อมสำหรับการทดสอบระบบ ทั้ง 10 หมวดแบบสบายๆ นะคะ หนึ่ง เอกสารนี้จัดทำขึ้นเพื่อความโปร่งใสช่วงทดสอบระบบและจะมีผลผูกพันอย่างเป็นทางการเมื่อประกาศเปิดให้บริการสาธารณะเต็มรูปแบบ โดยทีมพัฒนาขอสงวนสิทธิ์ปรับปรุงฟีเจอร์อย่างยืดหยุ่นเพื่อความปลอดภัยสูงสุดค่ะ สอง UniSociety เป็นตัวกลางซอฟต์แวร์แบบ Zero-Custody ไม่ใช่ธนาคารและไม่ถือครองเงินของคุณ ทุกธุรกรรมส่งตรงผ่าน Smart Contract หรือสถาบันการเงินที่มีใบอนุญาตค่ะ สาม ลิขสิทธิ์มาสคอตพิ้งค์ทิกกี้เป็นของคุณรมิดา มูลชัย ส่วนผลงานครีเอเตอร์ทุกคนคุ้มครองด้วย Uni-IP Vault ประทับเวลาบล็อกเชน ลายน้ำล่องหน แบ่งค่าลิขสิทธิ์อัตโนมัติ และกลไกดูแลลิขสิทธิ์ตามกฎหมายสากลค่ะ สี่ ร้านค้าและขนส่งใช้ระบบตรวจสอบของแท้ 4 ชั้นด้วย Stateful Digital Twin โดยผู้ผลิตและร้านค้า KYB รับผิดชอบความแท้โดยตรง ห้า เราร่วมกันสร้างพื้นที่สีขาวที่ปลอดบอทและมิจฉาชีพ ปกป้องสัตว์จาก Fake Animal Rescue และยืนยันการช่วยเหลือจริงครบ 5 ด่านด้วย Proof-of-Aid และสุดท้าย OUSD และ RWA ใช้งานผ่านกระเป๋า Non-Custodial ของคุณเองในระบบนิเวศเปิดที่ไม่ผูกขาด พร้อมการรับฟังและไกล่เกลี่ยอย่างเป็นธรรมภายใน 30 วันค่ะ!';
}
