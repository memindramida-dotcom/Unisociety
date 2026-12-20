import leadGridEnergyImg from '../assets/images/news_lead_grid_energy_1797002698068.jpg';
import economyCentralBankImg from '../assets/images/news_economy_central_bank_1797002696143.jpg';
import techSemiconductorImg from '../assets/images/news_tech_semiconductor_1797002698079.jpg';
import societyTransitParkImg from '../assets/images/news_society_transit_park_1797002699207.jpg';
import type {
  AddContextNoteInput,
  AppendRevisionInput,
  NewsArticle,
  NewsCategoryId,
  NewsRepository,
  NewsSource,
  NewsSourceDocumentType,
  PublishNewsArticleInput,
} from '../types/news';
import { createImmutableUuid, isValidSourceUrl, runLegalComplianceCheck } from './newsCompliance';

const NEWS_ARTICLES_STORAGE_KEY = 'popsocial_news_archive_v1';
const NEWS_READ_IDS_STORAGE_KEY = 'popsocial_news_daily_read_v1';

export const NEWS_CATEGORY_META: Record<
  NewsCategoryId,
  { label: string; shortLabel: string; englishLabel: string; description: string }
> = {
  'top-headlines': {
    label: 'พาดหัวข่าวสำคัญประจำวัน',
    shortLabel: 'พาดหัวสำคัญ',
    englishLabel: 'Top Headlines',
    description: 'ประเด็นสาธารณะและนโยบายสำคัญที่ผ่านการตรวจสอบข้อเท็จจริงและเอกสารต้นทาง',
  },
  economy: {
    label: 'เศรษฐกิจและการเงิน',
    shortLabel: 'เศรษฐกิจและการเงิน',
    englishLabel: 'Economy & Finance',
    description: 'การวิเคราะห์โครงสร้างเศรษฐกิจ การเงินครัวเรือน การค้า และเสถียรภาพระยะยาว',
  },
  technology: {
    label: 'เทคโนโลยีและนวัตกรรม',
    shortLabel: 'เทคโนโลยี',
    englishLabel: 'Technology & Innovation',
    description: 'โครงสร้างพื้นฐานดิจิทัล พลังงานสะอาด วิศวกรรม และนวัตกรรมที่ส่งผลต่อสังคม',
  },
  society: {
    label: 'สังคมและคุณภาพชีวิต',
    shortLabel: 'สังคมและคุณภาพชีวิต',
    englishLabel: 'Society & Quality of Life',
    description: 'ผังเมือง การเดินทาง สาธารณสุข การศึกษา และความเป็นอยู่ที่ดีอย่างยั่งยืน',
  },
};

export const SOURCE_DOCUMENT_TYPE_LABELS: Record<NewsSourceDocumentType, string> = {
  OFFICIAL_REPORT: 'รายงานหน่วยงานทางการ',
  ACADEMIC_PAPER: 'งานวิจัย / เอกสารวิชาการ',
  PUBLIC_FILING: 'เอกสารเปิดเผยสาธารณะ',
  PRIMARY_INTERVIEW: 'บทสัมภาษณ์ปฐมภูมิ',
  FIELD_DOCUMENT: 'บันทึกภาคสนามที่ตรวจสอบแล้ว',
};

const estimateReadMinutes = (paragraphs: string[]): number => {
  const totalChars = paragraphs.join(' ').trim().length;
  // Thai editorial calm reading pace ~ 650–750 chars/min
  return Math.max(2, Math.min(12, Math.round(totalChars / 680)));
};

const buildSeedArticles = (): NewsArticle[] => [
  {
    id: '9a8b4f12-2d4e-4b31-a81c-7e51d0b2c101',
    editionCode: 'PSN-2026-0418-01',
    authorId: 'journalist-nattapong',
    authorName: 'ณัฐพงศ์ วรเมธากุล',
    authorTitle: 'ผู้สื่อข่าวอาวุโสสายพลังงานและโครงสร้างพื้นฐาน',
    journalistBadge: 'VERIFIED_JOURNALIST',
    category: 'top-headlines',
    isDailyEdition: true,
    isLeadStory: true,
    headline:
      'แผนยกระดับโครงข่ายไฟฟ้าอัจฉริยะลุ่มเจ้าพระยา: จุดเปลี่ยนต้นทุนพลังงานครัวเรือนในทศวรรษหน้า',
    deck: 'รายงานเชิงลึกจากแผนพัฒนากำลังผลิตไฟฟ้าฉบับปรับปรุง ชี้การเชื่อมระบบกักเก็บพลังงานชุมชนและสายส่งอัจฉริยะช่วยลดความผันผวนของค่าไฟในระยะยาว',
    summary:
      'หน่วยงานกำกับดูแลด้านพลังงานเปิดรับฟังความคิดเห็นต่อกรอบลงทุนโครงข่ายไฟฟ้าอัจฉริยะ (Smart Grid) ระยะ 10 ปี เน้นการเชื่อมต่อพลังงานแสงอาทิตย์ภาคครัวเรือนเข้าสู่ระบบสายส่งหลักอย่างโปร่งใส พร้อมกลไกตรวจสอบต้นทุนแบบเปิดเผยต่อสาธารณะ',
    fullBody: [
      'คณะทำงานร่วมด้านโครงสร้างพื้นฐานพลังงานได้เผยแพร่เอกสารสรุปกรอบการพัฒนาโครงข่ายไฟฟ้าอัจฉริยะในพื้นที่ลุ่มแม่น้ำเจ้าพระยาและเขตเศรษฐกิจหลัก โดยกำหนดเป้าหมายสำคัญคือการลดการสูญเสียพลังงานในระบบสายส่ง และเปิดทางให้ครัวเรือนกับสถานประกอบการขนาดกลางสามารถเชื่อมต่อระบบผลิตไฟฟ้าพลังงานแสงอาทิตย์ร่วมกับแบตเตอรี่กักเก็บพลังงานได้อย่างเป็นธรรม',
      'สาระสำคัญของเอกสารสาธารณะระบุว่า การบริหารจัดการความต้องการใช้ไฟฟ้าในช่วงเวลาเร่งด่วน (Peak Demand) ด้วยมิเตอร์ดิจิทัลและระบบพยากรณ์อากาศเชิงพื้นที่ จะช่วยลดความจำเป็นในการเดินเครื่องโรงไฟฟ้าต้นทุนสูงซึ่งเป็นสาเหตุหลักของความผันผวนในค่าไฟฟ้าผันแปร (Ft) ตลอดหลายปีที่ผ่านมา',
      'นักวิชาการด้านเศรษฐศาสตร์พลังงานที่ร่วมให้ข้อมูลในการรับฟังความคิดเห็นระบุว่า ความสำเร็จของโครงการไม่ได้ขึ้นอยู่กับงบประมาณลงทุนเพียงอย่างเดียว แต่ขึ้นอยู่กับความโปร่งใสของสูตรคำนวณค่าบริการสายส่งและการเปิดเผยข้อมูลปริมาณไฟฟ้าสำรองให้ประชาชนและภาคธุรกิจตรวจสอบได้แบบรายไตรมาส',
      'ทั้งนี้ กองบรรณาธิการได้ตรวจสอบเอกสารประกอบการรับฟังความคิดเห็นฉบับเต็มและยืนยันว่าขั้นตอนต่อไปจะเข้าสู่การพิจารณาปรับปรุงเกณฑ์รับซื้อไฟฟ้าส่วนเกินจากภาคครัวเรือนภายในไตรมาสถัดไป โดยเปิดให้ประชาชนส่งข้อเสนอแนะผ่านช่องทางสาธารณะได้อย่างเป็นทางการ',
    ],
    pullQuote:
      'ความมั่นคงทางพลังงานในทศวรรษหน้าไม่ได้วัดจากกำลังผลิตสำรองที่สูงเกินความจำเป็น แต่วัดจากความยืดหยุ่นของโครงข่ายและความโปร่งใสของต้นทุนที่ประชาชนตรวจสอบได้',
    coverImageUrl: leadGridEnergyImg,
    coverImageCaption:
      'ภาพถ่ายภาคสนาม: สถานีไฟฟ้าย่อยระบบโครงข่ายอัจฉริยะและแผงพลังงานแสงอาทิตย์ริมแม่น้ำเจ้าพระยา ในช่วงเช้าก่อนเวลาใช้ไฟสูงสุด',
    coverImageCredit: 'ภาพถ่ายโดย กองบรรณาธิการภาพ PopSocial News (ใบอนุญาตเผยแพร่ภายใน)',
    readTimeMinutes: 4,
    sources: [
      {
        id: 'src-101-a',
        title: 'เอกสารรับฟังความคิดเห็น กรอบแผนพัฒนาโครงข่ายไฟฟ้าอัจฉริยะระยะ 10 ปี (สำนักงานนโยบายและแผนพลังงาน)',
        url: 'https://www.eppo.go.th/index.php/th/',
        documentType: 'OFFICIAL_REPORT',
        publisher: 'สำนักงานนโยบายและแผนพลังงาน (สนพ.)',
        verifiedAt: '2026-04-18T06:15:00.000Z',
      },
      {
        id: 'src-101-b',
        title: 'รายงานการศึกษาต้นทุนระบบกักเก็บพลังงานและสายส่งเปิด (สถาบันวิจัยพลังงาน)',
        url: 'https://www.erc.or.th/th',
        documentType: 'PUBLIC_FILING',
        publisher: 'สำนักงานคณะกรรมการกำกับกิจการพลังงาน',
        verifiedAt: '2026-04-18T06:20:00.000Z',
      },
    ],
    relatedVideoClip: {
      title: 'คลิปภาคสนาม: สำรวจระบบควบคุมแรงดันสถานีไฟฟ้าย่อยอัจฉริยะ (ความยาว 2:15 นาที)',
      durationLabel: '02:15',
      locationLabel: 'เขตบางพลัด กรุงเทพมหานคร',
      recordedAt: '2026-04-17T08:30:00.000Z',
      caption: 'บันทึกภาพภาคสนามพร้อมคำอธิบายเชิงเทคนิคจากวิศวกรประจำสถานี (รองรับการเล่นร่วมกับระบบเสียงข่าวในเฟส 2)',
    },
    publishedAt: '2026-04-18T06:30:00.000Z',
    lastRevisedAt: '2026-04-18T08:10:00.000Z',
    revisionHistory: [
      {
        id: 'rev-101-1',
        editedAt: '2026-04-18T08:10:00.000Z',
        previousText:
          'หน่วยงานกำกับดูแลด้านพลังงานได้อนุมัติแผนลงทุนโครงข่ายไฟฟ้าอัจฉริยะระยะ 10 ปีแล้ว โดยจะเริ่มปรับสูตรค่าไฟฟ้าทันทีในเดือนหน้า',
        updatedText:
          'หน่วยงานกำกับดูแลด้านพลังงานเปิดรับฟังความคิดเห็นต่อกรอบลงทุนโครงข่ายไฟฟ้าอัจฉริยะ (Smart Grid) ระยะ 10 ปี เน้นการเชื่อมต่อพลังงานแสงอาทิตย์ภาคครัวเรือนเข้าสู่ระบบสายส่งหลักอย่างโปร่งใส พร้อมกลไกตรวจสอบต้นทุนแบบเปิดเผยต่อสาธารณะ',
        reason:
          'แก้ไขข้อเท็จจริงให้ตรงตามสถานะเอกสารทางการล่าสุด: โครงการอยู่ในขั้นตอน "เปิดรับฟังความคิดเห็นสาธารณะ" ยังไม่ใช่การอนุมัติขั้นสุดท้าย',
        editorName: 'สุภาวดี ศิริวัฒน์ (บรรณาธิการโต๊ะข่าว)',
        editorBadge: 'EDITORIAL_DESK',
      },
    ],
    factCheckStatus: 'VERIFIED_SOURCE',
    contextNotes: [
      {
        id: 'ctx-101-1',
        authorName: 'รศ.ดร.ปราโมทย์ เชี่ยวชาญ (ผู้ตรวจสอบร่วมสายพลังงาน)',
        authorRole: 'นักวิชาการอิสระด้านวิศวกรรมไฟฟ้า',
        note: 'บริบทเพิ่มเติม: การเชื่อมต่อมิเตอร์สองทิศทาง (Net Billing) ในปัจจุบันยังมีข้อจำกัดเรื่องพิกัดหม้อแปลงรายชุมชน ซึ่งจำเป็นต้องอ่านคู่กับแผนปรับปรุงหม้อแปลงของการไฟฟ้านครหลวงและการไฟฟ้าส่วนภูมิภาค',
        sourceUrl: 'https://www.eppo.go.th/index.php/th/',
        addedAt: '2026-04-18T09:05:00.000Z',
      },
    ],
    legalComplianceCheck: {
      checkedAt: '2026-04-18T06:25:00.000Z',
      passed: true,
      hasWarnings: false,
      checks: [
        {
          code: 'SOURCE_REQUIRED',
          severity: 'pass',
          title: 'ผ่านการตรวจแหล่งอ้างอิง (2 แหล่ง)',
          detail: 'มีเอกสารทางการจากหน่วยงานกำกับดูแลครบถ้วน',
        },
        {
          code: 'PII_EXPOSURE',
          severity: 'pass',
          title: 'ผ่านการตรวจคุ้มครองข้อมูลส่วนบุคคล (PDPA)',
          detail: 'ไม่พบข้อมูลส่วนบุคคลอ่อนไหว',
        },
        {
          code: 'DEFAMATION_RISK',
          severity: 'pass',
          title: 'ผ่านการตรวจจริยธรรมภาษา',
          detail: 'ภาษาที่เป็นกลางและอ้างอิงข้อเท็จจริงจากเอกสารสาธารณะ',
        },
      ],
    },
  },
  {
    id: '4c2d8a35-9f61-4d8e-9b14-1a38e9c7f202',
    editionCode: 'PSN-2026-0418-02',
    authorId: 'desk-economy',
    authorName: 'โต๊ะข่าวเศรษฐกิจและการเงิน',
    authorTitle: 'กองบรรณาธิการ PopSocial News',
    journalistBadge: 'EDITORIAL_DESK',
    category: 'economy',
    isDailyEdition: true,
    headline:
      'อ่านโครงสร้างหนี้ครัวเรือนไทยอย่างรอบด้าน: เหตุใดการปรับโครงสร้างรายได้จึงสำคัญไม่แพ้ดอกเบี้ย',
    deck: 'ข้อมูลสถิติการเงินไตรมาสล่าสุดสะท้อนภาพการชะลอตัวของสินเชื่อใหม่ควบคู่กับภาระผ่อนชำระที่ยังสูงในกลุ่มผู้ประกอบอาชีพอิสระ',
    summary:
      'รายงานเสถียรภาพระบบการเงินชี้ว่าแม้สัดส่วนหนี้ครัวเรือนต่อจีดีพีจะเริ่มทรงตัว แต่แรงกดดันด้านสภาพคล่องในกลุ่มรายได้ระดับกลาง-ล่างยังต้องการแนวทางปรับโครงสร้างหนี้ระยะยาวควบคู่กับการเพิ่มทักษะอาชีพ',
    fullBody: [
      'ข้อมูลจากรายงานเสถียรภาพระบบการเงินและภาวะสังคมไทยฉบับล่าสุดระบุตรงกันว่า สัดส่วนหนี้ครัวเรือนต่อผลิตภัณฑ์มวลรวมในประเทศ (GDP) เริ่มมีสัญญาณชะลอความร้อนแรงลงจากการปล่อยสินเชื่ออย่างรับผิดชอบของสถาบันการเงิน อย่างไรก็ตาม คุณภาพหนี้ในกลุ่มสินเชื่อเช่าซื้อและสินเชื่อส่วนบุคคลยังคงต้องติดตามอย่างใกล้ชิด',
      'นักเศรษฐศาสตร์จากศูนย์วิจัยเศรษฐกิจชี้ให้เห็นว่า การถกเถียงเรื่องอัตราดอกเบี้ยนโยบายเพียงมิติเดียวไม่สามารถคลี่คลายปัญหาเชิงโครงสร้างได้ทั้งหมด เนื่องจากครัวเรือนจำนวนมากเผชิญกับภาวะรายได้ที่เติบโตช้ากว่าค่าครองชีพ โดยเฉพาะผู้ประกอบอาชีพอิสระและธุรกิจขนาดย่อมที่ขาดหลักประกันในการเข้าถึงสินเชื่อในระบบ',
      'แนวทางที่หลายหน่วยงานเสนอร่วมกันคือการจัดทำระบบข้อมูลเครดิตทางเลือกที่โปร่งใส (Open Data for Lending) เพื่อให้ลูกหนี้ที่มีวินัยการชำระค่าสาธารณูปโภคและธุรกรรมดิจิทัลสามารถเข้าถึงต้นทุนการเงินที่เป็นธรรมมากขึ้น แทนการพึ่งพาแหล่งเงินกู้นอกระบบ',
    ],
    coverImageUrl: economyCentralBankImg,
    coverImageCaption:
      'ย่านธุรกิจและการเงินสาทร กรุงเทพมหานคร ในช่วงเช้าวันทำการ ท่ามกลางการติดตามทิศทางเสถียรภาพการเงินภาคครัวเรือน',
    coverImageCredit: 'ภาพถ่ายโดย ฝ่ายภาพข่าวเศรษฐกิจ PopSocial News',
    readTimeMinutes: 3,
    sources: [
      {
        id: 'src-202-a',
        title: 'รายงานเสถียรภาพระบบการเงินและสถิติหนี้ครัวเรือน (ธนาคารแห่งประเทศไทย)',
        url: 'https://www.bot.or.th/th/home.html',
        documentType: 'OFFICIAL_REPORT',
        publisher: 'ธนาคารแห่งประเทศไทย',
        verifiedAt: '2026-04-18T05:50:00.000Z',
      },
      {
        id: 'src-202-b',
        title: 'รายงานภาวะสังคมไทยและโครงสร้างรายได้ครัวเรือน (สภาพัฒนาการเศรษฐกิจและสังคมแห่งชาติ)',
        url: 'https://www.nesdc.go.th/',
        documentType: 'OFFICIAL_REPORT',
        publisher: 'สำนักงานสภาพัฒนาการเศรษฐกิจและสังคมแห่งชาติ',
        verifiedAt: '2026-04-18T05:55:00.000Z',
      },
    ],
    publishedAt: '2026-04-18T06:45:00.000Z',
    revisionHistory: [],
    factCheckStatus: 'CONTEXT_ADDED',
    contextNotes: [
      {
        id: 'ctx-202-1',
        authorName: 'พิมพ์ชนก รัตนากร (บรรณาธิการตรวจสอบข้อมูล)',
        authorRole: 'ฝ่ายตรวจสอบตัวเลขเศรษฐกิจ PopSocial News',
        note: 'ข้อสังเกตเชิงสถิติ: ตัวเลขหนี้ครัวเรือนในระบบที่รายงานโดยธนาคารแห่งประเทศไทยยังไม่รวมหนี้นอกระบบ ซึ่งต้องพิจารณาประกอบกับผลสำรวจภาวะเศรษฐกิจและสังคมของครัวเรือนจากสำนักงานสถิติแห่งชาติ',
        sourceUrl: 'https://www.bot.or.th/th/home.html',
        addedAt: '2026-04-18T07:30:00.000Z',
      },
    ],
    legalComplianceCheck: {
      checkedAt: '2026-04-18T06:40:00.000Z',
      passed: true,
      hasWarnings: false,
      checks: [
        {
          code: 'SOURCE_REQUIRED',
          severity: 'pass',
          title: 'ผ่านการตรวจแหล่งอ้างอิง (2 แหล่ง)',
          detail: 'อ้างอิงรายงานทางการจากธนาคารแห่งประเทศไทยและสภาพัฒน์ฯ',
        },
      ],
    },
  },
  {
    id: '7e5f2c90-18ab-4e21-8c65-5f24b8a1d303',
    editionCode: 'PSN-2026-0418-03',
    authorId: 'journalist-kannika',
    authorName: 'กรรณิการ์ เอกสิทธิ์',
    authorTitle: 'ผู้สื่อข่าวสายวิทยาศาสตร์และเทคโนโลยีอุตสาหกรรม',
    journalistBadge: 'VERIFIED_JOURNALIST',
    category: 'technology',
    isDailyEdition: true,
    headline:
      'ห้องปฏิบัติการทดสอบเซมิคอนดักเตอร์และศูนย์ข้อมูลสีเขียว: โจทย์ใหญ่การสร้างวิศวกรรุ่นใหม่ของไทย',
    deck: 'ความร่วมมือระหว่างมหาวิทยาลัยและภาคอุตสาหกรรมเริ่มขยายศูนย์ทดสอบชิปพลังงานต่ำ แต่ยังคงเผชิญช่องว่างด้านบุคลากรเฉพาะทางระดับออกแบบวงจร',
    summary:
      'เครือข่ายสถาบันอุดมศึกษาด้านวิศวกรรมร่วมกับภาคเอกชนเปิดตัวโครงการพัฒนาหลักสูตรทดสอบบรรจุภัณฑ์เซมิคอนดักเตอร์ (OSAT) และมาตรฐานศูนย์ข้อมูลประหยัดพลังงาน เพื่อรองรับห่วงโซ่อุปทานอิเล็กทรอนิกส์ในเอเชียตะวันออกเฉียงใต้',
    fullBody: [
      'การขยายตัวของศูนย์ข้อมูลและอุปกรณ์อิเล็กทรอนิกส์กำลัง (Power Electronics) ในภูมิภาคอาเซียนกำลังผลักดันให้ประเทศไทยต้องเร่งปรับบทบาทจากการรับจ้างประกอบชิ้นส่วนพื้นฐานไปสู่ขั้นตอนการทดสอบความแม่นยำสูงและการออกแบบระบบจัดการพลังงานในชิป',
      'ข้อมูลจากรายงานกรอบกำลังคนด้านเซมิคอนดักเตอร์ระบุว่า ภายใน 5 ปีข้างหน้า ภาคอุตสาหกรรมไทยจะมีความต้องการวิศวกรด้านการทดสอบแผ่นเวเฟอร์ การควบคุมคุณภาพในห้องปลอดฝุ่น และการบริหารพลังงานในศูนย์ข้อมูลเพิ่มขึ้นหลายหมื่นตำแหน่ง ขณะที่จำนวนบัณฑิตเฉพาะทางที่สำเร็จการศึกษาในแต่ละปียังไม่เพียงพอต่อความต้องการจริง',
      'จุดเด่นของแนวทางใหม่ที่เริ่มทดลองใช้ในปีนี้ คือการเปิดห้องปฏิบัติการร่วมระหว่างคณะวิศวกรรมศาสตร์กับโรงงานทดสอบจริง เพื่อให้นักศึกษาได้ฝึกวิเคราะห์คลื่นสัญญาณและมาตรฐานการใช้พลังงานสีเขียวตั้งแต่ชั้นปีที่ 3 ซึ่งช่วยลดระยะเวลาฝึกงานหลังเข้าสู่ตลาดแรงงานลงได้เกือบครึ่งหนึ่ง',
    ],
    coverImageUrl: techSemiconductorImg,
    coverImageCaption:
      'วิศวกรตรวจสอบแผ่นเวเฟอร์และแผงวงจรควบคุมพลังงานภายในห้องปฏิบัติการทดสอบมาตรฐานอุตสาหกรรม',
    coverImageCredit: 'ภาพถ่ายโดย กรรณิการ์ เอกสิทธิ์ / PopSocial News',
    readTimeMinutes: 3,
    sources: [
      {
        id: 'src-303-a',
        title: 'รายงานทิศทางการลงทุนอุตสาหกรรมเซมิคอนดักเตอร์และอิเล็กทรอนิกส์ขั้นสูง (สำนักงานคณะกรรมการส่งเสริมการลงทุน)',
        url: 'https://www.boi.go.th/index.php?page=index&language=th',
        documentType: 'OFFICIAL_REPORT',
        publisher: 'สำนักงานคณะกรรมการส่งเสริมการลงทุน (BOI)',
        verifiedAt: '2026-04-18T06:00:00.000Z',
      },
      {
        id: 'src-303-b',
        title: 'แผนพัฒนากำลังคนด้านเทคโนโลยีขั้นสูง (กระทรวงการอุดมศึกษา วิทยาศาสตร์ วิจัยและนวัตกรรม)',
        url: 'https://www.mhesi.go.th/',
        documentType: 'PUBLIC_FILING',
        publisher: 'กระทรวง อว.',
        verifiedAt: '2026-04-18T06:05:00.000Z',
      },
    ],
    publishedAt: '2026-04-18T07:00:00.000Z',
    lastRevisedAt: '2026-04-18T09:20:00.000Z',
    revisionHistory: [
      {
        id: 'rev-303-1',
        editedAt: '2026-04-18T09:20:00.000Z',
        previousText:
          'โครงการตั้งเป้าผลิตชิปประมวลผลขั้นสูงขนาด 3 นาโนเมตรภายในประเทศไทยทั้งหมดภายใน 5 ปี',
        updatedText:
          'เครือข่ายสถาบันอุดมศึกษาด้านวิศวกรรมร่วมกับภาคเอกชนเปิดตัวโครงการพัฒนาหลักสูตรทดสอบบรรจุภัณฑ์เซมิคอนดักเตอร์ (OSAT) และมาตรฐานศูนย์ข้อมูลประหยัดพลังงาน เพื่อรองรับห่วงโซ่อุปทานอิเล็กทรอนิกส์ในเอเชียตะวันออกเฉียงใต้',
        reason:
          'แก้ไขคำอธิบายทางเทคนิคให้แม่นยำตามขอบเขตจริงของอุตสาหกรรมในไทย (เน้นขั้นตอนประกอบและทดสอบขั้นสูง OSAT และอิเล็กทรอนิกส์กำลัง ไม่ใช่โรงหล่อเวเฟอร์ระดับ 3 นาโนเมตร)',
        editorName: 'กรรณิการ์ เอกสิทธิ์',
        editorBadge: 'VERIFIED_JOURNALIST',
      },
    ],
    factCheckStatus: 'VERIFIED_SOURCE',
    contextNotes: [],
    legalComplianceCheck: {
      checkedAt: '2026-04-18T06:55:00.000Z',
      passed: true,
      hasWarnings: false,
      checks: [
        {
          code: 'SOURCE_REQUIRED',
          severity: 'pass',
          title: 'ผ่านการตรวจแหล่งอ้างอิง (2 แหล่ง)',
          detail: 'ตรวจสอบกับเอกสาร BOI และกระทรวง อว. เรียบร้อยแล้ว',
        },
      ],
    },
  },
  {
    id: '2f9c7e41-5b13-4a92-b077-8d43c6e9a404',
    editionCode: 'PSN-2026-0418-04',
    authorId: 'journalist-arisa',
    authorName: 'อริสา เจริญพงศ์',
    authorTitle: 'ผู้สื่อข่าวสายเมือง สิ่งแวดล้อม และคุณภาพชีวิต',
    journalistBadge: 'VERIFIED_JOURNALIST',
    category: 'society',
    isDailyEdition: true,
    headline:
      'โครงข่ายทางเดินสีเขียวเชื่อมรถไฟฟ้า: บทเรียนผังเมืองที่ช่วยลดอุณหภูมิผิวถนนและค่าใช้จ่ายการเดินทาง',
    deck: 'ผลสำรวจการใช้พื้นที่สาธารณะในย่านเชื่อมต่อขนส่งมวลชนพบว่าทางเดินที่มีร่มเงาไม้ยืนต้นและเข้าถึงได้สำหรับรถเข็นช่วยเพิ่มการเดินเท้าอย่างมีนัยสำคัญ',
    summary:
      'งานวิจัยด้านผังเมืองและสุขภาพสาธารณะชี้ว่าการพัฒนาทางเดินเท้าและทางเดินยกระดับที่ผสานพื้นที่สีเขียวรอบสถานีขนส่งระบบราง ช่วยลดภาระการเดินทางต่อรถระยะสั้นและลดความร้อนสะสมในเขตเมืองหนาแน่นได้เฉลี่ย 2–3 องศาเซลเซียส',
    fullBody: [
      'ตลอดช่วงปีที่ผ่านมา การออกแบบพื้นที่เชื่อมต่อระหว่างสถานีรถไฟฟ้ากับย่านที่อยู่อาศัยและสวนสาธารณะเริ่มเปลี่ยนแนวคิดจากการสร้างเพียงสะพานลอยคอนกรีต มาเป็นโครงข่ายทางเดินสีเขียวที่คำนึงถึงร่มเงาธรรมชาติ ทางลาดสำหรับผู้ใช้วีลแชร์ และจุดพักคอยสำหรับผู้สูงอายุ',
      'ผลเก็บข้อมูลภาคสนามจากศูนย์ออกแบบและพัฒนาเมืองแสดงให้เห็นว่า เมื่อระยะทางเดิน 400–800 เมตรรอบสถานีมีพื้นผิวที่เรียบ ปลอดภัย มีแสงสว่างเพียงพอ และมีเรือนยอดไม้ช่วยกรองความร้อน ประชาชนมีแนวโน้มเลือกเดินเท้าแทนการใช้บริการรับส่งระยะสั้นเพิ่มขึ้นอย่างต่อเนื่อง ซึ่งช่วยประหยัดค่าเดินทางเฉลี่ยหลายร้อยบาทต่อเดือน',
      'ผู้เชี่ยวชาญด้านเวชศาสตร์ชุมชนเสริมว่า การทำให้การเดินเป็นส่วนหนึ่งของกิจวัตรประจำวันโดยไม่ต้องเผชิญความเสี่ยงจากฝุ่นควันและอุณหภูมิที่รุนแรง คือมาตรการสาธารณสุขเชิงป้องกันที่คุ้มค่าที่สุดในระยะยาวสำหรับสังคมผู้สูงอายุ',
    ],
    coverImageUrl: societyTransitParkImg,
    coverImageCaption:
      'ทางเดินยกระดับผสานแนวต้นไม้และสวนสาธารณะเชื่อมต่อสถานีรถไฟฟ้าในยามเช้า ออกแบบเพื่อรองรับการเดินเท้าของคนทุกวัย',
    coverImageCredit: 'ภาพถ่ายโดย อริสา เจริญพงศ์ / PopSocial News',
    readTimeMinutes: 3,
    sources: [
      {
        id: 'src-404-a',
        title: 'รายงานดัชนีความสามารถในการเดินและโครงข่ายพื้นที่สีเขียวเขตเมือง (ศูนย์ออกแบบและพัฒนาเมือง)',
        url: 'https://www.uddc.net/',
        documentType: 'ACADEMIC_PAPER',
        publisher: 'ศูนย์ออกแบบและพัฒนาเมือง (UddC)',
        verifiedAt: '2026-04-18T06:10:00.000Z',
      },
      {
        id: 'src-404-b',
        title: 'แนวทางการพัฒนาเมืองสุขภาวะและลดปรากฏการณ์เกาะความร้อน (องค์การอนามัยโลก)',
        url: 'https://www.who.int/health-topics/urban-health',
        documentType: 'OFFICIAL_REPORT',
        publisher: 'World Health Organization (WHO)',
        verifiedAt: '2026-04-18T06:12:00.000Z',
      },
    ],
    publishedAt: '2026-04-18T07:15:00.000Z',
    revisionHistory: [],
    factCheckStatus: 'VERIFIED_SOURCE',
    contextNotes: [],
    legalComplianceCheck: {
      checkedAt: '2026-04-18T07:10:00.000Z',
      passed: true,
      hasWarnings: false,
      checks: [
        {
          code: 'SOURCE_REQUIRED',
          severity: 'pass',
          title: 'ผ่านการตรวจแหล่งอ้างอิง (2 แหล่ง)',
          detail: 'ตรวจสอบเอกสารวิชาการและรายงาน WHO เรียบร้อยแล้ว',
        },
      ],
    },
  },
  {
    id: '5d1a6b78-3c09-4f54-9e22-3b71a4d0e505',
    editionCode: 'PSN-2026-0418-05',
    authorId: 'desk-policy',
    authorName: 'โต๊ะข่าวสาธารณะและกฎหมายดิจิทัล',
    authorTitle: 'กองบรรณาธิการ PopSocial News',
    journalistBadge: 'EDITORIAL_DESK',
    category: 'top-headlines',
    isDailyEdition: true,
    headline:
      'ยกระดับมาตรฐานคุ้มครองข้อมูลส่วนบุคคล (PDPA) ในบริการดิจิทัล: สิทธิพื้นฐานที่ผู้ใช้งานควรรู้',
    deck: 'แนวปฏิบัติใหม่เน้นความโปร่งใสในการขอความยินยอม การแจ้งเหตุข้อมูลรั่วไหลภายใน 72 ชั่วโมง และสิทธิในการขอลบข้อมูลที่ไม่จำเป็น',
    summary:
      'สำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคลเผยแพร่คู่มือมาตรฐานความโปร่งใสสำหรับแพลตฟอร์มดิจิทัล เพื่อให้ผู้ใช้งานเข้าใจวัตถุประสงค์การเก็บข้อมูลอย่างตรงไปตรงมา ลดการเก็บข้อมูลเกินความจำเป็น',
    fullBody: [
      'ในยุคที่บริการสาธารณะและการทำธุรกรรมเกือบทั้งหมดเชื่อมต่อผ่านแอปพลิเคชัน คณะกรรมการคุ้มครองข้อมูลส่วนบุคคลได้เน้นย้ำหลักการเก็บข้อมูลเท่าที่จำเป็น (Data Minimization) โดยกำหนดให้ผู้ให้บริการต้องอธิบายวัตถุประสงค์การใช้ข้อมูลด้วยภาษาที่ประชาชนทั่วไปเข้าใจได้ง่าย ไม่ซ่อนเงื่อนไขสำคัญไว้ในเอกสารที่ยาวและซับซ้อน',
      'ประเด็นที่ได้รับความสนใจเป็นพิเศษคือกรอบเวลาการแจ้งเตือนเมื่อเกิดเหตุละเมิดข้อมูลส่วนบุคคลภายใน 72 ชั่วโมง เพื่อให้ประชาชนสามารถระงับความเสี่ยงด้านบัญชีการเงินหรือการแอบอ้างตัวตนได้อย่างทันท่วงที รวมถึงสิทธิในการตรวจสอบและถอนความยินยอมได้ตลอดเวลาโดยไม่ถูกกีดกันการใช้งานพื้นฐาน',
      'ผู้เชี่ยวชาญด้านกฎหมายเทคโนโลยีชี้ว่า ความเชื่อมั่นระยะยาวของระบบเศรษฐกิจดิจิทัลไม่ได้เกิดจากการเก็บข้อมูลผู้ใช้ให้ได้มากที่สุด แต่เกิดจากการออกแบบสถาปัตยกรรมที่เคารพสิทธิความเป็นส่วนตัวตั้งแต่ต้นทาง (Privacy by Design)',
    ],
    readTimeMinutes: 3,
    sources: [
      {
        id: 'src-505-a',
        title: 'แนวปฏิบัติตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (สำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคล)',
        url: 'https://www.pdpc.or.th/',
        documentType: 'OFFICIAL_REPORT',
        publisher: 'สำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคล (สคส.)',
        verifiedAt: '2026-04-18T06:22:00.000Z',
      },
      {
        id: 'src-505-b',
        title: 'มาตรฐานความน่าเชื่อถือและความปลอดภัยธุรกรรมอิเล็กทรอนิกส์ (ETDA)',
        url: 'https://www.etda.or.th/th/',
        documentType: 'PUBLIC_FILING',
        publisher: 'สำนักงานพัฒนาธุรกรรมทางอิเล็กทรอนิกส์',
        verifiedAt: '2026-04-18T06:24:00.000Z',
      },
    ],
    publishedAt: '2026-04-18T07:30:00.000Z',
    revisionHistory: [],
    factCheckStatus: 'VERIFIED_SOURCE',
    contextNotes: [],
    legalComplianceCheck: {
      checkedAt: '2026-04-18T07:25:00.000Z',
      passed: true,
      hasWarnings: false,
      checks: [
        {
          code: 'SOURCE_REQUIRED',
          severity: 'pass',
          title: 'ผ่านการตรวจแหล่งอ้างอิง (2 แหล่ง)',
          detail: 'อ้างอิงคู่มือ สคส. และ ETDA เรียบร้อยแล้ว',
        },
      ],
    },
  },
  {
    id: '8b3e9d24-6a42-4c18-a903-9c12f5e7b606',
    editionCode: 'PSN-2026-0418-06',
    authorId: 'journalist-somchai',
    authorName: 'สมชาย วัฒนากูล',
    authorTitle: 'ผู้สื่อข่าวสายเกษตรและเศรษฐกิจภูมิภาค',
    journalistBadge: 'VERIFIED_JOURNALIST',
    category: 'economy',
    isDailyEdition: true,
    headline:
      'ระบบห่วงโซ่ความเย็นและเกษตรแม่นยำในภูมิภาค: ทางรอดเกษตรกรไทยรับมือฤดูกาลที่ผันผวน',
    deck: 'สหกรณ์การเกษตรต้นแบบหลายจังหวัดลดอัตราสูญเสียผลผลิตหลังเก็บเกี่ยวได้กว่า 25% ด้วยห้องเย็นพลังงานแสงอาทิตย์และข้อมูลตลาดตรง',
    summary:
      'การลงทุนระบบห่วงโซ่ความเย็นระดับชุมชนควบคู่กับข้อมูลพยากรณ์อากาศเชิงพื้นที่ ช่วยให้เกษตรกรสามารถรักษาคุณภาพผลผลิตสดและต่อรองราคาส่งออกได้มั่นคงขึ้น แม้เผชิญความแปรปรวนของอุณหภูมิ',
    fullBody: [
      'ปัญหาความสูญเสียหลังการเก็บเกี่ยว (Post-Harvest Loss) เป็นหนึ่งในต้นทุนแฝงที่กดทับรายได้เกษตรกรมาอย่างยาวนาน โดยเฉพาะในกลุ่มผลไม้และพืชผักสดที่ไวต่ออุณหภูมิ ล่าสุดรายงานประเมินผลจากเครือข่ายสหกรณ์เกษตรสมัยใหม่ในภาคเหนือและภาคตะวันออกระบุว่า การนำห้องเย็นขนาดกลางที่ใช้พลังงานแสงอาทิตย์เข้ามาตั้งใกล้จุดรวบรวมผลผลิตสามารถยืดอายุการเก็บรักษาและลดความเสียหายระหว่างขนส่งได้อย่างชัดเจน',
      'นอกจากโครงสร้างพื้นฐานด้านความเย็นแล้ว การเชื่อมโยงข้อมูลความต้องการรับซื้อจากตลาดปลายทางและมาตรฐานตรวจสอบย้อนกลับ (Traceability) ยังช่วยให้เกษตรกรวางแผนรอบการเก็บเกี่ยวได้อย่างแม่นยำ ลดภาวะผลผลิตล้นตลาดในช่วงเวลาเดียวกัน',
      'นักวิเคราะห์ด้านเศรษฐกิจเกษตรเห็นตรงกันว่า หากภาครัฐและสถาบันการเงินสนับสนุนสินเชื่อสีเขียวสำหรับโครงสร้างพื้นฐานระดับชุมชนอย่างต่อเนื่อง จะช่วยเปลี่ยนภาคเกษตรจากการพึ่งพาราคาสินค้าโภคภัณฑ์ไปสู่สินค้าอาหารมูลค่าสูงที่มีเสถียรภาพมากขึ้น',
    ],
    readTimeMinutes: 3,
    sources: [
      {
        id: 'src-606-a',
        title: 'รายงานภาวะเศรษฐกิจการเกษตรและแนวทางการจัดการหลังเก็บเกี่ยว (สำนักงานเศรษฐกิจการเกษตร)',
        url: 'https://www.oae.go.th/',
        documentType: 'OFFICIAL_REPORT',
        publisher: 'สำนักงานเศรษฐกิจการเกษตร (สศก.)',
        verifiedAt: '2026-04-18T06:40:00.000Z',
      },
      {
        id: 'src-606-b',
        title: 'รายงานความมั่นคงอาหารและลดการสูญเสียผลผลิตในเอเชีย (FAO)',
        url: 'https://www.fao.org/home/en',
        documentType: 'ACADEMIC_PAPER',
        publisher: 'Food and Agriculture Organization (FAO)',
        verifiedAt: '2026-04-18T06:42:00.000Z',
      },
    ],
    publishedAt: '2026-04-18T07:45:00.000Z',
    revisionHistory: [],
    factCheckStatus: 'CONTEXT_ADDED',
    contextNotes: [
      {
        id: 'ctx-606-1',
        authorName: 'วิชัย พงษ์พานิช (ผู้แทนสหกรณ์เกษตรต้นแบบ)',
        authorRole: 'ผู้มีส่วนได้ส่วนเสียภาคสนาม',
        note: 'ข้อเท็จจริงเพิ่มเติมจากพื้นที่: ต้นทุนสำคัญของห้องเย็นชุมชนคือค่าบำรุงรักษาชุดแบตเตอรี่หลังปีที่ 5 จึงควรวางแผนกองทุนซ่อมบำรุงร่วมกันของสมาชิกสหกรณ์ตั้งแต่ปีแรก',
        addedAt: '2026-04-18T08:40:00.000Z',
      },
    ],
    legalComplianceCheck: {
      checkedAt: '2026-04-18T07:40:00.000Z',
      passed: true,
      hasWarnings: false,
      checks: [
        {
          code: 'SOURCE_REQUIRED',
          severity: 'pass',
          title: 'ผ่านการตรวจแหล่งอ้างอิง (2 แหล่ง)',
          detail: 'ตรวจสอบเอกสารสำนักงานเศรษฐกิจการเกษตรและ FAO เรียบร้อยแล้ว',
        },
      ],
    },
  },
];

const readStoredArticles = (): NewsArticle[] => {
  if (typeof window === 'undefined') return buildSeedArticles();
  try {
    const raw = window.localStorage.getItem(NEWS_ARTICLES_STORAGE_KEY);
    if (!raw) {
      const seeds = buildSeedArticles();
      window.localStorage.setItem(NEWS_ARTICLES_STORAGE_KEY, JSON.stringify(seeds));
      return seeds;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as NewsArticle[];
    }
  } catch {
    // Fall back to curated seed articles cleanly
  }
  return buildSeedArticles();
};

const persistArticles = (articles: NewsArticle[]): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NEWS_ARTICLES_STORAGE_KEY, JSON.stringify(articles));
  } catch {
    // Ignore storage quota errors gracefully
  }
};

const readStoredReadIds = (): string[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(NEWS_READ_IDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
};

const persistReadIds = (ids: string[]): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NEWS_READ_IDS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage write errors gracefully
  }
};

const generateEditionCode = (existingCount: number): string => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const seq = String(existingCount + 1).padStart(2, '0');
  return `PSN-${yyyy}-${mm}${dd}-${seq}`;
};

export const newsRepository: NewsRepository = {
  listArticles(): NewsArticle[] {
    return readStoredArticles().sort(
      (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    );
  },

  getArticleById(articleId: string): NewsArticle | undefined {
    return readStoredArticles().find((article) => article.id === articleId);
  },

  publishArticle(input: PublishNewsArticleInput) {
    const compliance = runLegalComplianceCheck({
      headline: input.headline,
      deck: input.deck,
      summary: input.summary,
      fullBodyText: input.fullBodyText,
      coverImageUrl: input.coverImageUrl,
      coverImageCredit: input.coverImageCredit,
      sources: input.sources,
    });

    if (!compliance.passed) {
      return {
        ok: false,
        error: 'ไม่สามารถเผยแพร่ข่าวได้ เนื่องจากยังไม่ผ่านเกณฑ์แหล่งอ้างอิงหรือความปลอดภัยทางกฎหมาย',
        compliance,
      };
    }

    const nowIso = new Date().toISOString();
    const validSources: NewsSource[] = input.sources
      .filter((s) => s.title.trim().length >= 3 && isValidSourceUrl(s.url))
      .map((s) => ({
        id: createImmutableUuid(),
        title: s.title.trim(),
        url: s.url.trim(),
        documentType: s.documentType,
        publisher: s.publisher?.trim() || undefined,
        verifiedAt: nowIso,
      }));

    if (validSources.length === 0) {
      return {
        ok: false,
        error: 'ต้องแนบแหล่งข้อมูลอ้างอิงที่ถูกต้องอย่างน้อย 1 แหล่งก่อนเผยแพร่',
        compliance,
      };
    }

    const paragraphs = input.fullBodyText
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);

    const existing = readStoredArticles();
    const newArticle: NewsArticle = {
      id: createImmutableUuid(),
      editionCode: generateEditionCode(existing.length),
      authorId: input.authorId,
      authorName: input.authorName.trim(),
      authorTitle: input.authorTitle.trim(),
      journalistBadge: input.journalistBadge,
      category: input.category,
      isDailyEdition: input.includeInDailyEdition ?? true,
      isLeadStory: false,
      headline: input.headline.trim(),
      deck: input.deck.trim() || input.summary.trim(),
      summary: input.summary.trim(),
      fullBody: paragraphs,
      pullQuote: input.pullQuote?.trim() || undefined,
      coverImageUrl: input.coverImageUrl?.trim() || undefined,
      coverImageCaption: input.coverImageCaption?.trim() || undefined,
      coverImageCredit: input.coverImageCredit?.trim() || undefined,
      readTimeMinutes: estimateReadMinutes(paragraphs),
      sources: validSources,
      relatedVideoClip: input.relatedVideoClip?.title?.trim()
        ? {
            title: input.relatedVideoClip.title.trim(),
            clipUrl: input.relatedVideoClip.clipUrl?.trim() || undefined,
            durationLabel: input.relatedVideoClip.durationLabel?.trim() || undefined,
            locationLabel: input.relatedVideoClip.locationLabel?.trim() || undefined,
            caption: input.relatedVideoClip.caption?.trim() || undefined,
            recordedAt: nowIso,
          }
        : undefined,
      publishedAt: nowIso, // IMMUTABLE timestamp
      revisionHistory: [],
      factCheckStatus: 'VERIFIED_SOURCE',
      contextNotes: [],
      legalComplianceCheck: compliance,
    };

    const next = [newArticle, ...existing];
    persistArticles(next);

    return {
      ok: true,
      article: newArticle,
      compliance,
    };
  },

  appendRevision(input: AppendRevisionInput) {
    const reason = input.reason.trim();
    const updatedBodyText = input.updatedBodyText.trim();
    if (reason.length < 8) {
      return {
        ok: false,
        error: 'กรุณาระบุเหตุผลการแก้ไขข่าว (Errata) อย่างน้อย 8 ตัวอักษรเพื่อความโปร่งใสต่อผู้อ่าน',
      };
    }
    if (updatedBodyText.length < 40) {
      return {
        ok: false,
        error: 'เนื้อหาข่าวฉบับปรับปรุงต้องมีความยาวอย่างน้อย 40 ตัวอักษร',
      };
    }

    const articles = readStoredArticles();
    const targetIndex = articles.findIndex((item) => item.id === input.articleId);
    if (targetIndex < 0) {
      return { ok: false, error: 'ไม่พบบทความข่าวในคลังข้อมูล' };
    }

    const target = articles[targetIndex];
    const previousText = target.fullBody.join('\n\n');
    const updatedParagraphs = updatedBodyText
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
    const normalizedUpdatedText = updatedParagraphs.join('\n\n');
    const nextHeadline = input.updatedHeadline?.trim() || target.headline;

    if (previousText === normalizedUpdatedText && nextHeadline === target.headline) {
      return {
        ok: false,
        error: 'ยังไม่มีการเปลี่ยนแปลงข้อความหรือพาดหัวข่าวจากฉบับเดิม',
      };
    }

    const editedAt = new Date().toISOString();
    const revisionEntry = {
      id: createImmutableUuid(),
      editedAt,
      previousHeadline: nextHeadline !== target.headline ? target.headline : undefined,
      updatedHeadline: nextHeadline !== target.headline ? nextHeadline : undefined,
      previousText,
      updatedText: normalizedUpdatedText,
      reason,
      editorName: input.editorName.trim(),
      editorBadge: input.editorBadge,
    };

    // CRITICAL IMMUTABILITY RULE: Never overwrite target.publishedAt or erase prior revisionHistory
    const updatedArticle: NewsArticle = {
      ...target,
      headline: nextHeadline,
      fullBody: updatedParagraphs,
      readTimeMinutes: estimateReadMinutes(updatedParagraphs),
      publishedAt: target.publishedAt,
      lastRevisedAt: editedAt,
      revisionHistory: [revisionEntry, ...target.revisionHistory],
    };

    const nextArticles = [...articles];
    nextArticles[targetIndex] = updatedArticle;
    persistArticles(nextArticles);

    return { ok: true, article: updatedArticle };
  },

  addContextNote(input: AddContextNoteInput) {
    const note = input.note.trim();
    if (note.length < 15) {
      return {
        ok: false,
        error: 'กรุณาระบุข้อมูลบริบทเพิ่มเติมอย่างน้อย 15 ตัวอักษร',
      };
    }
    if (input.sourceUrl?.trim() && !isValidSourceUrl(input.sourceUrl)) {
      return {
        ok: false,
        error: 'ลิงก์อ้างอิงของบริบทเพิ่มเติมต้องขึ้นต้นด้วย https:// หรือ http://',
      };
    }

    const articles = readStoredArticles();
    const targetIndex = articles.findIndex((item) => item.id === input.articleId);
    if (targetIndex < 0) {
      return { ok: false, error: 'ไม่พบบทความข่าวในคลังข้อมูล' };
    }

    const target = articles[targetIndex];
    const newNote = {
      id: createImmutableUuid(),
      authorName: input.authorName.trim() || 'ผู้อ่านร่วมตรวจสอบข้อเท็จจริง',
      authorRole: input.authorRole.trim() || 'บันทึกบริบทชุมชน (Community Context)',
      note,
      sourceUrl: input.sourceUrl?.trim() || undefined,
      addedAt: new Date().toISOString(),
    };

    const updatedArticle: NewsArticle = {
      ...target,
      factCheckStatus: 'CONTEXT_ADDED',
      contextNotes: [newNote, ...target.contextNotes],
    };

    const nextArticles = [...articles];
    nextArticles[targetIndex] = updatedArticle;
    persistArticles(nextArticles);

    return { ok: true, article: updatedArticle };
  },

  getReadArticleIds(): string[] {
    return readStoredReadIds();
  },

  markArticleRead(articleId: string): string[] {
    const current = readStoredReadIds();
    if (current.includes(articleId)) return current;
    const next = [...current, articleId];
    persistReadIds(next);
    return next;
  },

  unmarkArticleRead(articleId: string): string[] {
    const current = readStoredReadIds();
    const next = current.filter((id) => id !== articleId);
    persistReadIds(next);
    return next;
  },

  resetDailyReadProgress(): string[] {
    persistReadIds([]);
    return [];
  },
};

export function formatThaiEditorialDate(isoString: string, includeTime = true): string {
  try {
    const date = new Date(isoString);
    const datePart = new Intl.DateTimeFormat('th-TH', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
    if (!includeTime) return datePart;
    const timePart = new Intl.DateTimeFormat('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
    return `${datePart} เวลา ${timePart} น.`;
  } catch {
    return isoString;
  }
}
