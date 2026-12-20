import type {
  LegalComplianceItem,
  LegalComplianceReport,
  NewsSourceDocumentType,
} from '../types/news';
import type { NewsLocale } from './newsLocalization';

export interface ComplianceCheckDraft {
  headline: string;
  deck?: string;
  summary: string;
  fullBodyText: string;
  coverImageUrl?: string;
  coverImageCredit?: string;
  sources: Array<{
    title: string;
    url: string;
    documentType?: NewsSourceDocumentType;
    publisher?: string;
  }>;
}

/**
 * Generates an immutable UUIDv4 identifier for archival news records,
 * revision entries, and verified source citations.
 */
export function createImmutableUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Standards-compliant RFC4122 v4 fallback
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function isValidSourceUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.hostname.includes('.');
  } catch {
    return false;
  }
}

// Patterns for personal data (PDPA compliance): Thai 13-digit citizen ID, raw phone numbers, private emails
const THAI_ID_REGEX = /\b\d[- ]?\d{4}[- ]?\d{5}[- ]?\d{2}[- ]?\d\b|\b\d{13}\b/;
const THAI_MOBILE_REGEX = /\b0[689]\d[- ]?\d{3}[- ]?\d{4}\b/;
const PRIVATE_EMAIL_REGEX = /\b[a-zA-Z0-9._%+-]+@(gmail|hotmail|outlook|yahoo|icloud)\.[a-z]{2,}\b/i;

// Unattributed defamatory / absolute accusation terms violating calm journalism ethics
const SENSATIONAL_DEFAMATION_TERMS = [
  'โกงชาติแน่นอน',
  'คนร้ายตัวจริง',
  'หลอกลวง 100%',
  'โจรในคราบ',
  'เลวทราม',
  'confirmed scammer',
  'guilty criminal',
];

const ATTRIBUTION_SAFEGUARDS = [
  'ตามรายงาน',
  'อ้างอิง',
  'เอกสารระบุ',
  'ผู้ถูกกล่าวหา',
  'แถลงการณ์',
  'ผลการตรวจสอบ',
  'according to',
  'allegedly',
];

const COPYRIGHT_MARKERS = ['all rights reserved', 'สงวนลิขสิทธิ์ห้ามคัดลอก', '© '];

/**
 * Deterministic Pre-Publish Legal, PDPA, Copyright & Journalism Ethics Verification.
 * Returns structured pass/warning/block results used both for live composer feedback
 * and strict repository publish gating.
 */
export function runLegalComplianceCheck(
  draft: ComplianceCheckDraft,
  locale: NewsLocale = 'th'
): LegalComplianceReport {
  const isEn = locale === 'en';
  const checks: LegalComplianceItem[] = [];
  const headline = draft.headline.trim();
  const summary = draft.summary.trim();
  const body = draft.fullBodyText.trim();
  const combinedText = [headline, draft.deck?.trim() ?? '', summary, body].join('\n');

  // 1. Mandatory Source Verification (Hard Block if missing or invalid)
  const nonEmptySources = draft.sources.filter((s) => s.title.trim().length > 0 || s.url.trim().length > 0);
  const validSources = nonEmptySources.filter(
    (s) => s.title.trim().length >= 3 && isValidSourceUrl(s.url)
  );

  if (nonEmptySources.length === 0) {
    checks.push({
      code: 'SOURCE_REQUIRED',
      severity: 'block',
      title: isEn
        ? 'At least 1 verified source is required'
        : 'ต้องระบุแหล่งข้อมูลอ้างอิงอย่างน้อย 1 แหล่ง',
      detail: isEn
        ? 'PopSocial News editorial standards prohibit publishing stories without a verifiable primary source URL or official document.'
        : 'กฎเหล็กกองบรรณาธิการ PopSocial News ไม่อนุญาตให้เผยแพร่ข่าวโดยไม่มีลิงก์หรือเอกสารอ้างอิงที่ตรวจสอบได้',
    });
  } else if (validSources.length === 0 || validSources.length < nonEmptySources.length) {
    checks.push({
      code: 'SOURCE_URL_INVALID',
      severity: 'block',
      title: isEn
        ? 'Source document title or URL is incomplete'
        : 'ลิงก์หรือชื่อเอกสารอ้างอิงไม่สมบูรณ์',
      detail: isEn
        ? 'Please enter a source title (at least 3 characters) and a valid https:// or http:// URL for every source.'
        : 'กรุณาระบุชื่อแหล่งข้อมูล (อย่างน้อย 3 ตัวอักษร) และลิงก์ URL ที่ขึ้นต้นด้วย https:// หรือ http:// ให้ครบทุกแหล่ง',
    });
  } else {
    checks.push({
      code: 'SOURCE_REQUIRED',
      severity: 'pass',
      title: isEn
        ? `Source verification passed (${validSources.length} source${validSources.length > 1 ? 's' : ''})`
        : `ผ่านการตรวจแหล่งอ้างอิง (${validSources.length} แหล่ง)`,
      detail: isEn
        ? 'Primary reference links and documents are complete and ready for reader inspection.'
        : 'มีเอกสาร/ลิงก์อ้างอิงต้นทางครบถ้วนและพร้อมแสดงให้ผู้อ่านตรวจสอบย้อนหลังได้',
    });
  }

  // 2. Editorial Completeness Check
  if (headline.length < 12 || summary.length < 24 || body.length < 80) {
    checks.push({
      code: 'CONTENT_COMPLETENESS',
      severity: 'block',
      title: isEn
        ? 'Editorial story structure is incomplete'
        : 'โครงสร้างเนื้อหาข่าวยังไม่ครบถ้วน',
      detail: isEn
        ? 'Headline must be at least 12 characters, summary at least 24 characters, and full article body at least 80 characters.'
        : 'พาดหัวต้องยาวอย่างน้อย 12 ตัวอักษร, บทสรุปอย่างน้อย 24 ตัวอักษร และเนื้อหาข่าวอย่างน้อย 80 ตัวอักษร',
    });
  } else {
    checks.push({
      code: 'CONTENT_COMPLETENESS',
      severity: 'pass',
      title: isEn
        ? 'Headline, summary, and full body complete'
        : 'โครงสร้างพาดหัว บทสรุป และเนื้อหาครบถ้วน',
      detail: isEn
        ? 'Meets standard editorial length requirements for long-term archival storage.'
        : 'ผ่านเกณฑ์ความยาวมาตรฐานสำหรับการจัดเก็บในคลังข่าวระยะยาว',
    });
  }

  // 3. PDPA & Personal Data Exposure Check (Hard Block on raw citizen ID / phone / personal email)
  const piiHits: string[] = [];
  if (THAI_ID_REGEX.test(combinedText)) {
    piiHits.push(isEn ? '13-digit national ID number' : 'เลขประจำตัวประชาชน 13 หลัก');
  }
  if (THAI_MOBILE_REGEX.test(combinedText)) {
    piiHits.push(isEn ? 'personal mobile phone number' : 'หมายเลขโทรศัพท์มือถือส่วนบุคคล');
  }
  if (PRIVATE_EMAIL_REGEX.test(combinedText)) {
    piiHits.push(isEn ? 'personal email address' : 'อีเมลส่วนบุคคล');
  }

  if (piiHits.length > 0) {
    checks.push({
      code: 'PII_EXPOSURE',
      severity: 'block',
      title: isEn
        ? 'Sensitive personal data detected (PDPA)'
        : 'ตรวจพบข้อมูลส่วนบุคคลอ่อนไหว (PDPA)',
      detail: isEn
        ? `Detected ${piiHits.join(', ')} in the story text. Please redact or remove personal data before publishing.`
        : `พบการระบุ ${piiHits.join(', ')} ในเนื้อหาข่าว กรุณาปกปิดหรือลบข้อมูลส่วนบุคคลก่อนเผยแพร่`,
    });
  } else {
    checks.push({
      code: 'PII_EXPOSURE',
      severity: 'pass',
      title: isEn
        ? 'Personal data protection (PDPA) check passed'
        : 'ผ่านการตรวจคุ้มครองข้อมูลส่วนบุคคล (PDPA)',
      detail: isEn
        ? 'No unnecessary national ID numbers, personal phone numbers, or private email addresses detected.'
        : 'ไม่พบเลขบัตรประชาชน เบอร์โทรศัพท์ หรืออีเมลส่วนบุคคลที่เปิดเผยเกินความจำเป็น',
    });
  }

  // 4. Defamation & Calm Editorial Ethics Check
  const lowerCombined = combinedText.toLowerCase();
  const matchedDefamation = SENSATIONAL_DEFAMATION_TERMS.filter((term) =>
    lowerCombined.includes(term.toLowerCase())
  );
  const hasAttributionSafeguard = ATTRIBUTION_SAFEGUARDS.some((phrase) =>
    lowerCombined.includes(phrase.toLowerCase())
  );

  if (matchedDefamation.length > 0) {
    checks.push({
      code: 'DEFAMATION_RISK',
      severity: hasAttributionSafeguard ? 'warning' : 'block',
      title: hasAttributionSafeguard
        ? isEn
          ? 'Review potentially defamatory phrasing'
          : 'ควรทบทวนถ้อยคำที่มีความเสี่ยงหมิ่นประมาท'
        : isEn
          ? 'Unattributed accusatory phrasing detected'
          : 'ตรวจพบถ้อยคำกล่าวหาเชิงตัดสินโดยไม่ระบุแหล่งอ้างอิงในเนื้อความ',
      detail: isEn
        ? `Found phrase "${matchedDefamation.join('", "')}" — please use neutral language and attribute claims to verified sources.`
        : `ตรวจพบถ้อยคำ "${matchedDefamation.join('", "')}" — กรุณาใช้ภาษาที่เป็นกลางและระบุแหล่งที่มาของข้อเท็จจริงตามจริยธรรมสื่อ`,
    });
  } else {
    checks.push({
      code: 'DEFAMATION_RISK',
      severity: 'pass',
      title: isEn
        ? 'Neutral ethics & defamation check passed'
        : 'ผ่านการตรวจจริยธรรมภาษาและความเสี่ยงหมิ่นประมาท',
      detail: isEn
        ? 'No sensationalist accusations or alarmist clickbait phrasing detected.'
        : 'ไม่พบถ้อยคำตัดสินกล่าวหาเชิงปลุกปั่นหรือพาดหัวสร้างความตื่นตระหนก',
    });
  }

  // 5. Copyright & Image Attribution Check
  const hasCopyrightMarker = COPYRIGHT_MARKERS.some((marker) =>
    lowerCombined.includes(marker.toLowerCase())
  );
  const hasExternalImageWithoutCredit =
    Boolean(draft.coverImageUrl?.trim()) && !draft.coverImageCredit?.trim();

  if (hasCopyrightMarker) {
    checks.push({
      code: 'COPYRIGHT_ATTRIBUTION',
      severity: 'warning',
      title: isEn
        ? 'Copyright marker found in article body'
        : 'ตรวจพบเครื่องหมายลิขสิทธิ์ในเนื้อหาข่าว',
      detail: isEn
        ? 'Please confirm the copy is original reporting or properly attributed under Fair Use.'
        : 'โปรดตรวจสอบว่าข้อความเป็นการเรียบเรียงใหม่หรืออ้างอิงภายใต้หลัก Fair Use พร้อมเครดิตต้นทาง',
    });
  } else if (hasExternalImageWithoutCredit) {
    checks.push({
      code: 'COPYRIGHT_ATTRIBUTION',
      severity: 'warning',
      title: isEn
        ? 'Cover photo copyright credit recommended'
        : 'แนะนำให้ระบุเครดิตภาพประกอบข่าว',
      detail: isEn
        ? 'A cover photo URL is attached without a photographer or copyright holder credit.'
        : 'มีการแนบภาพประกอบโดยยังไม่ได้กรอกชื่อช่างภาพหรือหน่วยงานเจ้าของลิขสิทธิ์ภาพ',
    });
  } else {
    checks.push({
      code: 'COPYRIGHT_ATTRIBUTION',
      severity: 'pass',
      title: isEn
        ? 'Copyright & media attribution check passed'
        : 'ผ่านการตรวจเครดิตและลิขสิทธิ์เนื้อหา',
      detail: isEn
        ? 'No restricted copyright notices detected and media credits are properly supplied.'
        : 'ไม่มีข้อความติดลิขสิทธิ์ห้ามทำซ้ำ และมีการระบุเครดิตอย่างเหมาะสม',
    });
  }

  const hasBlock = checks.some((item) => item.severity === 'block');
  const hasWarnings = checks.some((item) => item.severity === 'warning');

  return {
    checkedAt: new Date().toISOString(),
    passed: !hasBlock,
    hasWarnings,
    checks,
  };
}
