/**
 * Independent Content Translation & Multi-Language Video Audio Engine for UniSociety.
 *
 * Capabilities:
 * - Two completely independent target language preferences persisted in localStorage:
 *   1) textTargetLang  — target language for translating post/clip text captions
 *   2) audioTargetLang — target language for translated video/clip audio listening
 * - Automatically defaults to the user's current app language on first use, while
 *   allowing free selection of ANY supported language regardless of UI language.
 * - Built-in instant multi-language dictionary for seed posts/clips + live MyMemory
 *   translation with timeout, persistent cache, and graceful safe fallback.
 * - Single-active Web Speech API dubbing controller with real voice availability
 *   detection, zero overlap with original video audio, and safe fallback signaling.
 */

export type ContentLanguageCode =
  | 'th'
  | 'en'
  | 'ja'
  | 'ko'
  | 'zh'
  | 'es'
  | 'fr'
  | 'de'
  | 'vi'
  | 'id';

export interface ContentLanguageOption {
  code: ContentLanguageCode;
  nativeName: string;
  thaiName: string;
  shortLabel: string;
  speechLocale: string;
}

export const SUPPORTED_CONTENT_LANGUAGES: readonly ContentLanguageOption[] = [
  { code: 'th', nativeName: 'ไทย', thaiName: 'ภาษาไทย', shortLabel: 'ไทย', speechLocale: 'th-TH' },
  { code: 'en', nativeName: 'English', thaiName: 'อังกฤษ', shortLabel: 'EN', speechLocale: 'en-US' },
  { code: 'ja', nativeName: '日本語', thaiName: 'ญี่ปุ่น', shortLabel: '日本語', speechLocale: 'ja-JP' },
  { code: 'ko', nativeName: '한국어', thaiName: 'เกาหลี', shortLabel: '한국어', speechLocale: 'ko-KR' },
  { code: 'zh', nativeName: '中文', thaiName: 'จีน', shortLabel: '中文', speechLocale: 'zh-CN' },
  { code: 'es', nativeName: 'Español', thaiName: 'สเปน', shortLabel: 'ES', speechLocale: 'es-ES' },
  { code: 'fr', nativeName: 'Français', thaiName: 'ฝรั่งเศส', shortLabel: 'FR', speechLocale: 'fr-FR' },
  { code: 'de', nativeName: 'Deutsch', thaiName: 'เยอรมัน', shortLabel: 'DE', speechLocale: 'de-DE' },
  { code: 'vi', nativeName: 'Tiếng Việt', thaiName: 'เวียดนาม', shortLabel: 'VI', speechLocale: 'vi-VN' },
  { code: 'id', nativeName: 'Bahasa Indonesia', thaiName: 'อินโดนีเซีย', shortLabel: 'ID', speechLocale: 'id-ID' },
] as const;

export const getContentLanguageOption = (code: ContentLanguageCode): ContentLanguageOption =>
  SUPPORTED_CONTENT_LANGUAGES.find((item) => item.code === code) ?? SUPPORTED_CONTENT_LANGUAGES[0];

const TEXT_LANG_STORAGE_KEY = 'unisociety_text_target_lang_v1';
const AUDIO_LANG_STORAGE_KEY = 'unisociety_audio_target_lang_v1';
const TRANSLATION_CACHE_KEY = 'unisociety_translation_cache_v1';

const isValidContentLanguageCode = (val: unknown): val is ContentLanguageCode =>
  typeof val === 'string' && SUPPORTED_CONTENT_LANGUAGES.some((item) => item.code === val);

export interface TranslationPreferencesState {
  textTargetLang: ContentLanguageCode;
  audioTargetLang: ContentLanguageCode;
  hasCustomTextLang: boolean;
  hasCustomAudioLang: boolean;
}

const readStoredLang = (key: string): ContentLanguageCode | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    return isValidContentLanguageCode(raw) ? raw : null;
  } catch {
    return null;
  }
};

const writeStoredLang = (key: string, lang: ContentLanguageCode): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, lang);
  } catch {
    // Ignore storage quota errors safely
  }
};

let defaultAppLang: ContentLanguageCode = 'th';

const initialStoredText = readStoredLang(TEXT_LANG_STORAGE_KEY);
const initialStoredAudio = readStoredLang(AUDIO_LANG_STORAGE_KEY);

let preferencesState: TranslationPreferencesState = {
  textTargetLang: initialStoredText ?? defaultAppLang,
  audioTargetLang: initialStoredAudio ?? defaultAppLang,
  hasCustomTextLang: initialStoredText !== null,
  hasCustomAudioLang: initialStoredAudio !== null,
};

const prefListeners = new Set<(state: TranslationPreferencesState) => void>();

const emitPreferences = (): void => {
  const snapshot: TranslationPreferencesState = { ...preferencesState };
  prefListeners.forEach((listener) => listener(snapshot));
};

export const getTranslationPreferences = (): TranslationPreferencesState => ({
  ...preferencesState,
});

export const subscribeTranslationPreferences = (
  listener: (state: TranslationPreferencesState) => void
): (() => void) => {
  prefListeners.add(listener);
  return () => {
    prefListeners.delete(listener);
  };
};

/**
 * Syncs default target languages to the user's app UI language ONLY for whichever
 * preference the user hasn't explicitly customized yet.
 */
export const syncAppLanguageDefault = (appLanguage: ContentLanguageCode | 'TH' | 'EN'): void => {
  const mapped: ContentLanguageCode =
    appLanguage === 'EN'
      ? 'en'
      : appLanguage === 'TH'
        ? 'th'
        : isValidContentLanguageCode(appLanguage)
          ? appLanguage
          : 'th';
  defaultAppLang = mapped;
  let changed = false;
  if (!preferencesState.hasCustomTextLang && preferencesState.textTargetLang !== mapped) {
    preferencesState = { ...preferencesState, textTargetLang: mapped };
    changed = true;
  }
  if (!preferencesState.hasCustomAudioLang && preferencesState.audioTargetLang !== mapped) {
    preferencesState = { ...preferencesState, audioTargetLang: mapped };
    changed = true;
  }
  if (changed) {
    emitPreferences();
  }
};

export const setTextTargetLanguage = (lang: ContentLanguageCode): void => {
  if (!isValidContentLanguageCode(lang)) return;
  preferencesState = {
    ...preferencesState,
    textTargetLang: lang,
    hasCustomTextLang: true,
  };
  writeStoredLang(TEXT_LANG_STORAGE_KEY, lang);
  emitPreferences();
};

export const setAudioTargetLanguage = (lang: ContentLanguageCode): void => {
  if (!isValidContentLanguageCode(lang)) return;
  preferencesState = {
    ...preferencesState,
    audioTargetLang: lang,
    hasCustomAudioLang: true,
  };
  writeStoredLang(AUDIO_LANG_STORAGE_KEY, lang);
  emitPreferences();
};

/**
 * Lightweight client-side script/language detector for routing translation pairs cleanly.
 */
export const detectTextLanguage = (text: string): ContentLanguageCode => {
  const sample = text.trim();
  if (!sample) return 'th';
  if (/[\u0E00-\u0E7F]/.test(sample)) return 'th';
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(sample)) return 'ja';
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(sample)) return 'ko';
  if (/[\u4E00-\u9FFF]/.test(sample)) return 'zh';
  if (/[ăâđêôơưĂÂĐÊÔƠƯàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/.test(sample)) {
    return 'vi';
  }
  if (/[¿¡ñÑ]/.test(sample)) return 'es';
  if (/[ßäöüÄÖÜ]/.test(sample)) return 'de';
  if (/[çÇœŒéèêëàùîô]/.test(sample)) return 'fr';
  return 'en';
};

// High-accuracy instant multi-language translations for built-in seed posts & PopClips
const CURATED_TRANSLATIONS: Record<string, Partial<Record<ContentLanguageCode, string>>> = {
  'กาแฟใหม่ย่านอารีย์อร่อยมากกก ✨ ลาเต้หอมมาก\nบรรยากาศชิลสุด ๆ ใครมาแนะนำเลยค่า': {
    en: 'The new coffee shop in Ari is so delicious ✨ The latte smells amazing!\nSuper chill atmosphere—highly recommend visiting!',
    ja: 'アーリー地区の新しいカフェがとても美味しいです ✨ ラテの香りが最高！\n雰囲気もすごくリラックスできるので、ぜひおすすめです。',
    ko: '아리 지역의 새로운 카페가 정말 맛있어요 ✨ 라떼 향이 너무 좋아요!\n분위기도 아주 여유로워서 꼭 추천해요.',
    zh: '阿里区新开的咖啡馆太好喝了 ✨ 拿铁香气十足！\n氛围非常惬意，强烈推荐大家来打卡。',
    es: 'La nueva cafetería en Ari está deliciosa ✨ ¡El latte huele increíble!\nAmbiente súper relajado, totalmente recomendada.',
    fr: 'Le nouveau café du quartier Ari est délicieux ✨ Le latte sent merveilleusement bon !\nAmbiance super détendue, je recommande vivement.',
    de: 'Das neue Café in Ari ist unglaublich lecker ✨ Der Latte duftet fantastisch!\nSuper entspannte Atmosphäre – absolut empfehlenswert.',
    vi: 'Quán cà phê mới ở khu Ari ngon tuyệt ✨ Latte cực kỳ thơm!\nKhông gian siêu thư giãn, rất đáng để ghé thử nhé.',
    id: 'Kafe baru di kawasan Ari enak banget ✨ Lattenya wangi sekali!\nSuasananya super santai, sangat direkomendasikan.',
  },
  'พามาเดินรับลมหนาวและชมหมอกยามเช้าที่เชียงใหม่ครับ 🌿 ลองตัดต่อและใส่คำบรรยายใน Pop Studio ลื่นมาก เปิดเสียงฟังเสียงธรรมชาติได้เลย': {
    en: 'Taking you for a cool breeze walk and morning mist view in Chiang Mai 🌿 Edited and captioned smoothly in Pop Studio—turn on sound to enjoy nature!',
    ja: 'チェンマイの涼しい風と朝霧の中をお散歩しています 🌿 Pop Studioでの編集と字幕付けがとてもスムーズでした。音をオンにして自然の音を楽しんでください！',
    ko: '치앙마이의 시원한 바람과 아침 안개를 함께 산책해 봐요 🌿 Pop Studio에서 편집과 자막 작업이 정말 매끄러웠어요. 소리를 켜고 자연의 소리를 들어보세요!',
    zh: '带大家感受清迈的清凉微风与清晨薄雾 🌿 在 Pop Studio 剪辑和加字幕超级流畅，打开声音一起聆听大自然吧！',
    es: 'Paseando entre la brisa fresca y la niebla matutina en Chiang Mai 🌿 Editado y subtitulado súper fluido en Pop Studio. ¡Activa el sonido para escuchar la naturaleza!',
    fr: 'Balade dans la brise fraîche et la brume matinale à Chiang Mai 🌿 Monté et sous-titré avec fluidité dans Pop Studio. Activez le son pour profiter de la nature !',
    de: 'Ein Spaziergang durch die kühle Brise und den Morgennebel in Chiang Mai 🌿 Flüssig in Pop Studio geschnitten und untertitelt – schalte den Ton für Naturklänge ein!',
    vi: 'Cùng đi dạo đón gió mát và ngắm sương sớm tại Chiang Mai nhé 🌿 Dựng clip và thêm phụ đề trong Pop Studio cực mượt, bật âm thanh nghe tiếng thiên nhiên nào!',
    id: 'Jalan santai menikmati angin sejuk dan kabut pagi di Chiang Mai 🌿 Diedit dan diberi teks dengan mulus di Pop Studio—nyalakan suara untuk dengar alamnya!',
  },
  'ทดลองสร้างภาพแนวคิดเรือนกระจกพฤกษศาสตร์โทนเขียวเข้ม-ทองแชมเปญท่ามกลางสวนกุหลาบพาสเทล เป็นไอเดียฉากไลฟ์สตรีมใหม่ค่ะ ✨': {
    en: 'Experimenting with a botanical conservatory concept in deep emerald green and champagne gold amidst a pastel rose garden—a fresh idea for a new livestream backdrop ✨',
    ja: 'パステルローズガーデンの中に佇む深緑とシャンパンゴールドの植物園温室コンセプトを試作しました。新しいライブ配信背景のアイデアです ✨',
    ko: '파스텔 장미 정원 속 딥 그린과 샴페인 골드 톤의 식물원 온실 콘셉트를 시도해 봤어요. 새로운 라이브 방송 배경 아이디어예요 ✨',
    zh: '尝试创作了粉彩玫瑰花园中的深绿与香槟金植物温室概念图，作为全新直播间背景的灵感 ✨',
    es: 'Probando un concepto de invernadero botánico en verde esmeralda y dorado champán en medio de un jardín de rosas pastel. ¡Nueva idea de fondo para transmisiones en vivo! ✨',
    fr: 'Essai d’un concept de serre botanique vert émeraude et or champagne au cœur d’un jardin de roses pastel—une nouvelle idée de décor pour les lives ✨',
    de: 'Ich teste ein botanisches Gewächshaus-Konzept in Dunkelgrün und Champagnergold inmitten eines Pastell-Rosengartens – eine neue Idee für Livestream-Kulissen ✨',
    vi: 'Thử nghiệm ý tưởng nhà kính thực vật tông xanh ngọc lục bảo và vàng champagne giữa vườn hồng pastel cho phông nền livestream mới ✨',
    id: 'Mencoba konsep rumah kaca botani bernuansa hijau zamrud dan emas sampanye di tengah taman mawar pastel sebagai ide latar livestream baru ✨',
  },
  'ขอบคุณเพื่อนๆ ในห้อง PopMeet วันนี้ที่มาร่วมแชร์เรื่องราวดีๆ กันนะคะ พื้นที่โซเชียลที่อบอุ่นและเข้าถึงได้สำหรับทุกคนมีความหมายมากจริงๆ 💛': {
    en: 'Thank you to all friends in today’s PopMeet room for sharing such wonderful stories. A warm, accessible social space for everyone truly means so much 💛',
    ja: '今日のPopMeetルームで素敵な話をシェアしてくれた皆さん、ありがとうございます。誰もが安心して参加できる温かいソーシャル空間は本当に大切です 💛',
    ko: '오늘 PopMeet 방에서 따뜻한 이야기를 나눠 준 친구들 모두 고마워요. 모두가 편하게 함께할 수 있는 따뜻한 소셜 공간이 정말 큰 의미가 있어요 💛',
    zh: '感谢今天在 PopMeet 房间里分享美好故事的朋友们，一个温暖且人人都能轻松融入的社交空间真的意义非凡 💛',
    es: 'Gracias a todos los amigos en la sala de PopMeet hoy por compartir historias tan bonitas. Un espacio social cálido y accesible para todos significa muchísimo 💛',
    fr: 'Merci à tous les amis présents dans la salle PopMeet aujourd’hui pour ces beaux partages. Un espace social chaleureux et accessible à tous compte énormément 💛',
    de: 'Danke an alle Freunde im heutigen PopMeet-Raum für eure wunderbaren Geschichten. Ein warmer, zugänglicher sozialer Raum für alle bedeutet wirklich viel 💛',
    vi: 'Cảm ơn các bạn trong phòng PopMeet hôm nay đã cùng chia sẻ những câu chuyện thật đẹp. Một không gian mạng xã hội ấm áp và thân thiện với mọi người thật sự rất ý nghĩa 💛',
    id: 'Terima kasih teman-teman di ruang PopMeet hari ini yang sudah berbagi cerita indah. Ruang sosial yang hangat dan ramah untuk semua orang sungguh sangat berarti 💛',
  },
  'ทริคปรับสีคลิปโทนชมพู-เขียวมรกต': {
    en: 'Tips for Color Grading Clips in Pastel Rose & Emerald Green',
    ja: 'ピンク＆エメラルドグリーン調のカラーグレーディング術',
    ko: '핑크-에메랄드 그린 톤 영상 색보정 꿀팁',
    zh: '粉彩与祖母绿电影感调色技巧',
    es: 'Trucos para editar color en tonos rosa y verde esmeralda',
    fr: 'Astuces d’étalonnage rose pastel et vert émeraude',
    de: 'Tipps für Color Grading in Rosa und Smaragdgrün',
    vi: 'Mẹo chỉnh màu clip tông hồng pastel và xanh ngọc lục bảo',
    id: 'Trik Color Grading Klip Nuansa Pink & Hijau Zamrud',
  },
  'แชร์ 3 สเต็ปง่าย ๆ ให้คลิปสั้นดูละมุนพรีเมียมเหมือนถ่ายด้วยกล้องฟิล์ม 🎬': {
    en: 'Sharing 3 easy steps to give your short clips a soft, premium film-camera look 🎬',
    ja: 'ショート動画がフィルムカメラで撮ったような上品な仕上がりになる簡単3ステップを紹介 🎬',
    ko: '짧은 영상을 필름 카메라로 찍은 듯 부드럽고 고급스럽게 만드는 쉬운 3단계 공유 🎬',
    zh: '分享 3 个简单步骤，让短视频拥有胶片相机般的柔和高级质感 🎬',
    es: 'Comparto 3 pasos sencillos para que tus clips luzcan suaves y premium como cámara analógica 🎬',
    fr: '3 étapes simples pour donner à vos clips un rendu doux et premium façon pellicule 🎬',
    de: '3 einfache Schritte für einen weichen, hochwertigen Filmkamera-Look in kurzen Clips 🎬',
    vi: 'Chia sẻ 3 bước đơn giản giúp clip ngắn mượt mà và sang trọng như quay bằng máy phim 🎬',
    id: 'Berbagi 3 langkah mudah agar klip pendek terlihat lembut dan premium seperti kamera film 🎬',
  },
  'เดินถ่ายไฟเมืองกรุงยามค่ำคืน': {
    en: 'Night Photography Walk Through Bangkok City Lights',
    ja: '夜のバンコクの街明かりを撮り歩く',
    ko: '방콕의 밤 도시 불빛 스냅 산책',
    zh: '夜游曼谷街头拍摄璀璨灯火',
    es: 'Paseo fotográfico nocturno por las luces de Bangkok',
    fr: 'Balade photo nocturne sous les lumières de Bangkok',
    de: 'Nächtlicher Fotospaziergang durch Bangkoks Lichter',
    vi: 'Dạo phố chụp ảnh ánh đèn đêm Bangkok',
    id: 'Jalan Malam Memotret Gemerlap Lampu Kota Bangkok',
  },
  'รวมมุมลับถ่ายรูปแสงไฟสวย ๆ ย่านทรงวาด-เยาวราช เดินชิลได้ทั้งคืน 📸✨': {
    en: 'Hidden photo spots with gorgeous night lights around Song Wat & Yaowarat—chill walk all night 📸✨',
    ja: 'ソンワット〜ヤワラート周辺の美しい夜景スポットまとめ。夜通しゆったり散歩できます 📸✨',
    ko: '송왓-야오와랏 일대의 숨은 야경 포토 스팟 모음, 밤새 여유롭게 걷기 좋아요 📸✨',
    zh: '嵩越路与耀华力路私藏夜景打卡点合集，整晚漫步超惬意 📸✨',
    es: 'Rincones secretos con luces hermosas por Song Wat y Yaowarat para pasear toda la noche 📸✨',
    fr: 'Les meilleurs spots photo nocturnes secrets entre Song Wat et Yaowarat 📸✨',
    de: 'Geheime Fotospots mit traumhaften Lichtern rund um Song Wat & Yaowarat 📸✨',
    vi: 'Tổng hợp góc chụp ảnh ánh đèn cực đẹp quanh khu Song Wat - Yaowarat đi dạo cả đêm 📸✨',
    id: 'Kumpulan spot foto lampu malam tersembunyi di sekitar Song Wat & Yaowarat, asyik jalan santai semalaman 📸✨',
  },
  'เบื้องหลังจัดแสงเรือนกระจกสีทอง': {
    en: 'Behind the Scenes: Golden Conservatory Lighting Setup',
    ja: '舞台裏：黄金色の温室ライティング演出',
    ko: '비하인드: 황금빛 온실 조명 세팅',
    zh: '幕后花絮：金色植物温室布光技巧',
    es: 'Detrás de cámaras: Iluminación en invernadero dorado',
    fr: 'Coulisses : Éclairage doré en serre botanique',
    de: 'Hinter den Kulissen: Goldene Gewächshaus-Beleuchtung',
    vi: 'Hậu trường sắp đặt ánh sáng nhà kính ánh vàng',
    id: 'Di Balik Layar: Penataan Cahaya Rumah Kaca Emas',
  },
  'เปลี่ยนมุมสวนธรรมดาให้กลายเป็นฉากถ่ายคอนเทนต์สุดละมุนด้วยแสงธรรมชาติ 🌿💛': {
    en: 'Turning an ordinary garden corner into a dreamy content studio with natural light 🌿💛',
    ja: '自然光だけで普通の庭の一角を幻想的な撮影セットに変えるコツ 🌿💛',
    ko: '자연광만으로 평범한 정원 한쪽을 감성 가득한 촬영 세트로 바꾸는 방법 🌿💛',
    zh: '用自然光把普通花园角落变成梦幻内容拍摄场景 🌿💛',
    es: 'Convierte un rincón común del jardín en un set soñado usando luz natural 🌿💛',
    fr: 'Transformer un simple coin de jardin en décor de tournage lumineux grâce à la lumière naturelle 🌿💛',
    de: 'Eine gewöhnliche Gartenecke mit natürlichem Licht in ein traumhaftes Filmset verwandeln 🌿💛',
    vi: 'Biến góc vườn bình thường thành bối cảnh quay nội dung lung linh bằng ánh sáng tự nhiên 🌿💛',
    id: 'Mengubah sudut taman biasa menjadi latar konten estetik dengan cahaya alami 🌿💛',
  },
  'เล่นกีตาร์อะคูสติกสั้น ๆ ก่อนนอน': {
    en: 'Short Acoustic Guitar Session Before Bed',
    ja: 'おやすみ前の短いアコースティックギター演奏',
    ko: '자기 전 짧은 어쿠스틱 기타 연주',
    zh: '睡前轻柔原声吉他弹奏',
    es: 'Breve sesión de guitarra acústica antes de dormir',
    fr: 'Courte session de guitare acoustique avant de dormir',
    de: 'Kurze Akustikgitarren-Session vor dem Schlafen',
    vi: 'Khúc guitar acoustic nhẹ nhàng trước khi ngủ',
    id: 'Sesi Singkat Gitar Akustik Sebelum Tidur',
  },
  'ทำนองเบา ๆ ให้ทุกคนพักสายตาและผ่อนคลายหลังเลิกงานนะคะ 🎸🌙': {
    en: 'A gentle melody to rest your eyes and unwind after a long day at work 🎸🌙',
    ja: '仕事終わりに目を休めてリラックスできる穏やかなメロディをお届けします 🎸🌙',
    ko: '퇴근 후 눈을 쉬게 하고 편안하게 쉴 수 있는 잔잔한 멜로디예요 🎸🌙',
    zh: '一段舒缓轻柔的旋律，愿大家下班后放松身心、好好休息 🎸🌙',
    es: 'Una melodía suave para descansar la vista y relajarte después del trabajo 🎸🌙',
    fr: 'Une douce mélodie pour reposer vos yeux et vous détendre après le travail 🎸🌙',
    de: 'Eine sanfte Melodie zum Entspannen und Abschalten nach der Arbeit 🎸🌙',
    vi: 'Giai điệu dịu êm giúp mọi người thư giãn và nghỉ ngơi sau giờ làm việc nhé 🎸🌙',
    id: 'Melodi lembut untuk mengistirahatkan mata dan bersantai setelah bekerja 🎸🌙',
  },
  'แสงเย็นสีชมพูทองริมแม่น้ำ': {
    en: 'Pink-Gold Evening Light by the River',
    ja: '川辺のピンクゴールドの夕焼け',
    ko: '강변의 핑크 골드 노을빛',
    zh: '河畔粉金色日落晚霞',
    es: 'Atardecer rosa y dorado junto al río',
    fr: 'Lumière du soir rose doré au bord de la rivière',
    de: 'Rosa-goldenes Abendlicht am Fluss',
    vi: 'Ánh hoàng hôn hồng vàng bên bờ sông',
    id: 'Cahaya Senja Merah Muda Keemasan di Tepi Sungai',
  },
  'บันทึกความสวยงาม 20 วินาทีของท้องฟ้าเย็นนี้ ฝากกำลังใจให้ทุกคนในชุมชนนะคะ 🌸': {
    en: 'Capturing 20 seconds of tonight’s gorgeous sky—sending warm encouragement to everyone in our community 🌸',
    ja: '今夜の美しい空の20秒間を記録しました。コミュニティの皆さんにエールを送ります 🌸',
    ko: '오늘 저녁 아름다운 하늘의 20초를 담았어요. 커뮤니티 모든 분들께 응원을 보냅니다 🌸',
    zh: '记录今晚最美的 20 秒晚霞，把温暖与鼓励送给社区里的每一位朋友 🌸',
    es: 'Capturando 20 segundos del hermoso cielo de esta tarde—enviando ánimo a toda la comunidad 🌸',
    fr: '20 secondes capturées du magnifique ciel de ce soir—plein de courage à toute la communauté 🌸',
    de: '20 Sekunden dieses wunderschönen Abendhimmels – liebe Grüße und Ermutigung an die ganze Community 🌸',
    vi: 'Ghi lại 20 giây tuyệt đẹp của bầu trời chiều nay, gửi lời động viên ấm áp tới cả cộng đồng nhé 🌸',
    id: 'Merekam keindahan langit sore ini selama 20 detik, kirim semangat hangat untuk semua di komunitas 🌸',
  },
  'เทลาเต้อาร์ตรูปหัวใจแบบสโลว์โมชัน': {
    en: 'Slow-Motion Heart Latte Art Pour',
    ja: 'スローモーションで注ぐハートラテアート',
    ko: '슬로우 모션 하트 라떼아트 붓기',
    zh: '慢动作心形拿铁拉花',
    es: 'Arte latte de corazón en cámara lenta',
    fr: 'Latte art en cœur au ralenti',
    de: 'Herz-Latte-Art in Zeitlupe gegossen',
    vi: 'Rót latte art hình trái tim quay chậm',
    id: 'Menuang Latte Art Bentuk Hati Gerak Lambat',
  },
  'ฟองนมนุ่มมาก เททีไรใจฟูทุกที ใครสายกาแฟห้ามพลาดคลิปนี้เลยค่า ☕💛': {
    en: 'Silky smooth milk foam—every pour warms my heart! Coffee lovers can’t miss this clip ☕💛',
    ja: 'ミルクフォームがとってもなめらかで注ぐたび癒されます。コーヒー好き必見のクリップです ☕💛',
    ko: '우유 거품이 정말 부드러워서 따를 때마다 기분이 좋아져요. 커피 좋아하시면 꼭 보세요 ☕💛',
    zh: '奶泡超级丝滑细腻，每次拉花都治愈满满，咖啡爱好者千万别错过 ☕💛',
    es: 'Espuma de leche súper sedosa, ¡cada vertido alegra el corazón! Imperdible para amantes del café ☕💛',
    fr: 'Une mousse de lait tellement soyeuse ! Un clip incontournable pour les amateurs de café ☕💛',
    de: 'So samtiger Milchschaum – ein Muss für alle Kaffeeliebhaber ☕💛',
    vi: 'Lớp bọt sữa siêu mịn, rót lần nào cũng thấy ấm lòng. Tín đồ cà phê đừng bỏ lỡ clip này nhé ☕💛',
    id: 'Busa susunya lembut banget, setiap tuangan bikin senang! Pecinta kopi wajib tonton klip ini ☕💛',
  },
};

export interface ContentTranslationResult {
  translatedText: string;
  sourceLang: ContentLanguageCode;
  targetLang: ContentLanguageCode;
  isSameLanguage: boolean;
  unavailable?: boolean;
  fallbackMessage?: string;
}

const memoryTranslationCache = new Map<string, string>();

const loadPersistentCache = (): Record<string, string> => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(TRANSLATION_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const savePersistentCacheEntry = (cacheKey: string, value: string): void => {
  memoryTranslationCache.set(cacheKey, value);
  if (typeof window === 'undefined') return;
  try {
    const existing = loadPersistentCache();
    const keys = Object.keys(existing);
    // Keep cache bounded (~80 entries max) so localStorage stays lightweight
    if (keys.length > 80) {
      delete existing[keys[0]];
    }
    existing[cacheKey] = value;
    window.localStorage.setItem(TRANSLATION_CACHE_KEY, JSON.stringify(existing));
  } catch {
    // Ignore quota errors
  }
};

const getCachedTranslation = (cacheKey: string): string | null => {
  const inMem = memoryTranslationCache.get(cacheKey);
  if (inMem) return inMem;
  const persisted = loadPersistentCache();
  if (typeof persisted[cacheKey] === 'string' && persisted[cacheKey].length > 0) {
    memoryTranslationCache.set(cacheKey, persisted[cacheKey]);
    return persisted[cacheKey];
  }
  return null;
};

const toMyMemoryLangPair = (code: ContentLanguageCode): string => {
  if (code === 'zh') return 'zh-CN';
  return code;
};

const translateSingleSegmentViaApi = async (
  segment: string,
  sourceLang: ContentLanguageCode,
  targetLang: ContentLanguageCode
): Promise<string | null> => {
  const trimmed = segment.trim();
  if (!trimmed) return segment;
  if (typeof fetch !== 'function') return null;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 5000);
  try {
    const langPair = `${toMyMemoryLangPair(sourceLang)}|${toMyMemoryLangPair(targetLang)}`;
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(trimmed.slice(0, 480))}&langpair=${encodeURIComponent(langPair)}`;
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      responseStatus?: number;
      responseData?: { translatedText?: string };
    };
    const translated = data?.responseData?.translatedText?.trim();
    if (
      !translated ||
      data.responseStatus === 403 ||
      translated.toUpperCase().includes('MYMEMORY WARNING') ||
      translated.toUpperCase().includes('PLEASE SELECT TWO DISTINCT LANGUAGES')
    ) {
      return null;
    }
    return translated;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
};

/**
 * Translates post text, shared clip text, or video narration captions into ANY target language.
 * Uses instant curated lookup -> local cache -> live translation API -> graceful safe fallback.
 */
export const translateContentText = async (
  rawText: string,
  targetLang: ContentLanguageCode
): Promise<ContentTranslationResult> => {
  const cleaned = rawText.trim();
  const sourceLang = detectTextLanguage(cleaned);

  if (!cleaned) {
    return {
      translatedText: '',
      sourceLang,
      targetLang,
      isSameLanguage: true,
    };
  }

  if (sourceLang === targetLang) {
    return {
      translatedText: cleaned,
      sourceLang,
      targetLang,
      isSameLanguage: true,
    };
  }

  // 1. Instant curated lookup for built-in seed posts/clips (works even offline!)
  const curatedMatch = CURATED_TRANSLATIONS[cleaned]?.[targetLang];
  if (curatedMatch) {
    return {
      translatedText: curatedMatch,
      sourceLang,
      targetLang,
      isSameLanguage: false,
    };
  }

  // Also support multi-line combinations (e.g. PopClip "title\ncaption" or shared clip prefix + original caption)
  if (cleaned.includes('\n')) {
    const lines = cleaned.split('\n');
    const allLinesCurated = lines.every(
      (line) => !line.trim() || Boolean(CURATED_TRANSLATIONS[line.trim()]?.[targetLang])
    );
    if (allLinesCurated) {
      const joined = lines
        .map((line) => (line.trim() ? (CURATED_TRANSLATIONS[line.trim()]?.[targetLang] ?? line) : ''))
        .join('\n');
      return {
        translatedText: joined,
        sourceLang,
        targetLang,
        isSameLanguage: false,
      };
    }
  }

  // 2. Local persistent/memory cache lookup
  const cacheKey = `${sourceLang}->${targetLang}::${cleaned}`;
  const cached = getCachedTranslation(cacheKey);
  if (cached) {
    return {
      translatedText: cached,
      sourceLang,
      targetLang,
      isSameLanguage: false,
    };
  }

  // 3. Live translation API (handles arbitrary user-created posts & shared clips)
  const lines = cleaned.split('\n');
  const translatedLines: string[] = [];
  let apiSucceeded = true;

  for (const line of lines) {
    if (!line.trim()) {
      translatedLines.push('');
      continue;
    }
    const curatedLine = CURATED_TRANSLATIONS[line.trim()]?.[targetLang];
    if (curatedLine) {
      translatedLines.push(curatedLine);
      continue;
    }
    const res = await translateSingleSegmentViaApi(line, sourceLang, targetLang);
    if (!res) {
      apiSucceeded = false;
      break;
    }
    translatedLines.push(res);
  }

  if (apiSucceeded) {
    const finalText = translatedLines.join('\n').trim();
    if (finalText) {
      savePersistentCacheEntry(cacheKey, finalText);
      return {
        translatedText: finalText,
        sourceLang,
        targetLang,
        isSameLanguage: false,
      };
    }
  }

  // 4. Safe fallback (never crashes or leaves UI stuck)
  const langMeta = getContentLanguageOption(targetLang);
  return {
    translatedText: '',
    sourceLang,
    targetLang,
    isSameLanguage: false,
    unavailable: true,
    fallbackMessage: `ไม่สามารถแปลเป็น${langMeta.thaiName}ได้ในขณะนี้ กำลังแสดงข้อความต้นฉบับ`,
  };
};

// ============================================================================
// Video Translated Audio / Dubbing Coordinator (Zero Overlap + Safe Fallback)
// ============================================================================

export type VideoDubState =
  | 'idle'
  | 'loading'
  | 'speaking'
  | 'paused'
  | 'fallback-no-voice'
  | 'fallback-no-translation';

export interface VideoDubSnapshot {
  ownerId: string | null;
  targetLang: ContentLanguageCode | null;
  state: VideoDubState;
  spokenText: string;
  notice?: string;
}

const stripHashtagsAndEmojiForSpeech = (text: string): string =>
  text
    .replace(/#[^\s#]+/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

class VideoAudioDubEngine {
  private ownerId: string | null = null;
  private targetLang: ContentLanguageCode | null = null;
  private state: VideoDubState = 'idle';
  private spokenText = '';
  private notice: string | undefined;
  private loopEnabled = true;
  private loopTimer: number | null = null;
  private utteranceToken = 0;
  private listeners = new Set<(snapshot: VideoDubSnapshot) => void>();

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      // Prime browser voice list early (Chrome/Safari load voices asynchronously)
      try {
        window.speechSynthesis.getVoices();
        window.speechSynthesis.addEventListener?.('voiceschanged', () => {
          window.speechSynthesis.getVoices();
        });
      } catch {
        // Ignore browsers with restricted speechSynthesis
      }
    }
  }

  private emit(): void {
    const snap: VideoDubSnapshot = {
      ownerId: this.ownerId,
      targetLang: this.targetLang,
      state: this.state,
      spokenText: this.spokenText,
      notice: this.notice,
    };
    this.listeners.forEach((fn) => fn(snap));
  }

  public getSnapshot(): VideoDubSnapshot {
    return {
      ownerId: this.ownerId,
      targetLang: this.targetLang,
      state: this.state,
      spokenText: this.spokenText,
      notice: this.notice,
    };
  }

  public subscribe(listener: (snapshot: VideoDubSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public isDubbingActive(): boolean {
    return this.state === 'speaking' || this.state === 'loading';
  }

  public findBestVoice(lang: ContentLanguageCode): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    try {
      const voices = window.speechSynthesis.getVoices();
      if (!voices || voices.length === 0) return null;
      const option = getContentLanguageOption(lang);
      const exactLocale = option.speechLocale.toLowerCase();
      const prefix = lang.toLowerCase();

      const exact = voices.find((v) => v.lang.toLowerCase() === exactLocale);
      if (exact) return exact;

      const prefixMatch = voices.find(
        (v) =>
          v.lang.toLowerCase().startsWith(`${prefix}-`) ||
          v.lang.toLowerCase().startsWith(`${prefix}_`) ||
          v.lang.toLowerCase() === prefix
      );
      return prefixMatch ?? null;
    } catch {
      return null;
    }
  }

  public hasVoiceAvailable(lang: ContentLanguageCode): boolean {
    return this.findBestVoice(lang) !== null;
  }

  private clearLoopTimer(): void {
    if (this.loopTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }
  }

  public stop(onlyIfOwnerId?: string): void {
    if (onlyIfOwnerId && this.ownerId !== onlyIfOwnerId) return;
    this.utteranceToken += 1;
    this.clearLoopTimer();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
    this.ownerId = null;
    this.targetLang = null;
    this.state = 'idle';
    this.spokenText = '';
    this.notice = undefined;
    this.emit();
  }

  public pause(ownerId: string): void {
    if (this.ownerId !== ownerId) return;
    this.clearLoopTimer();
    if (this.state === 'speaking') {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }
      this.state = 'paused';
      this.emit();
    }
  }

  public resume(ownerId: string): void {
    if (this.ownerId !== ownerId || !this.targetLang || !this.spokenText) return;
    if (this.state === 'paused') {
      this.speakCurrent(ownerId, this.spokenText, this.targetLang);
    }
  }

  private speakCurrent(
    ownerId: string,
    textToSpeak: string,
    lang: ContentLanguageCode
  ): boolean {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.ownerId = ownerId;
      this.targetLang = lang;
      this.spokenText = textToSpeak;
      this.state = 'fallback-no-voice';
      const meta = getContentLanguageOption(lang);
      this.notice = `เบราว์เซอร์นี้ไม่รองรับเสียงพากย์${meta.thaiName} • กำลังเล่นเสียงต้นฉบับพร้อมคำแปล`;
      this.emit();
      return false;
    }

    const voice = this.findBestVoice(lang);
    const meta = getContentLanguageOption(lang);

    // If voices are already loaded and no voice supports this language, fall back safely
    // to original audio + translated subtitles instead of speaking in the wrong accent/failing!
    const allVoices = window.speechSynthesis.getVoices();
    if (allVoices.length > 0 && !voice) {
      this.ownerId = ownerId;
      this.targetLang = lang;
      this.spokenText = textToSpeak;
      this.state = 'fallback-no-voice';
      this.notice = `อุปกรณ์นี้ยังไม่มีเสียงพากย์${meta.thaiName} • กำลังเล่นเสียงต้นฉบับพร้อมคำแปล`;
      this.emit();
      return false;
    }

    const token = ++this.utteranceToken;
    this.clearLoopTimer();

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      utterance.lang = voice?.lang || meta.speechLocale;
      if (voice) {
        utterance.voice = voice;
      }
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.volume = 1.0;

      this.ownerId = ownerId;
      this.targetLang = lang;
      this.spokenText = textToSpeak;
      this.state = 'speaking';
      this.notice = undefined;
      this.emit();

      utterance.onend = () => {
        if (token !== this.utteranceToken || this.ownerId !== ownerId || this.state !== 'speaking') {
          return;
        }
        if (this.loopEnabled) {
          this.loopTimer = window.setTimeout(() => {
            if (token === this.utteranceToken && this.ownerId === ownerId && this.state === 'speaking') {
              this.speakCurrent(ownerId, textToSpeak, lang);
            }
          }, 1400);
        }
      };

      utterance.onerror = (ev) => {
        if (token !== this.utteranceToken || this.ownerId !== ownerId) return;
        const errCode = (ev as SpeechSynthesisErrorEvent | undefined)?.error;
        if (errCode === 'canceled' || errCode === 'interrupted') return;
        this.state = 'fallback-no-voice';
        this.notice = `ไม่สามารถเล่นเสียงพากย์${meta.thaiName}ได้ • กำลังเล่นเสียงต้นฉบับพร้อมคำแปล`;
        this.emit();
      };

      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      this.ownerId = ownerId;
      this.targetLang = lang;
      this.spokenText = textToSpeak;
      this.state = 'fallback-no-voice';
      this.notice = `ไม่สามารถเล่นเสียงพากย์${meta.thaiName}ได้ • กำลังเล่นเสียงต้นฉบับพร้อมคำแปล`;
      this.emit();
      return false;
    }
  }

  /**
   * Translates the clip's caption/narration into `targetLang` and begins non-overlapping
   * translated speech audio (or transitions cleanly to safe fallback if unavailable).
   */
  public async startTranslatedAudio(params: {
    ownerId: string;
    scriptText: string;
    targetLang: ContentLanguageCode;
    loop?: boolean;
    startPaused?: boolean;
  }): Promise<VideoDubSnapshot> {
    const { ownerId, scriptText, targetLang, loop = true, startPaused = false } = params;
    const token = ++this.utteranceToken;
    this.clearLoopTimer();
    this.loopEnabled = loop;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }

    const cleanedInput = stripHashtagsAndEmojiForSpeech(scriptText);
    const meta = getContentLanguageOption(targetLang);

    if (!cleanedInput) {
      this.ownerId = ownerId;
      this.targetLang = targetLang;
      this.spokenText = '';
      this.state = 'fallback-no-translation';
      this.notice = `คลิปนี้ไม่มีบทพูด/คำบรรยายสำหรับแปลเสียงเป็น${meta.thaiName} • กำลังเล่นเสียงต้นฉบับ`;
      this.emit();
      return this.getSnapshot();
    }

    this.ownerId = ownerId;
    this.targetLang = targetLang;
    this.state = 'loading';
    this.spokenText = '';
    this.notice = undefined;
    this.emit();

    const translation = await translateContentText(cleanedInput, targetLang);
    // Abort if another request superseded this one or user closed/switched back to original
    if (token !== this.utteranceToken || this.ownerId !== ownerId) {
      return this.getSnapshot();
    }

    const finalScript = stripHashtagsAndEmojiForSpeech(
      translation.translatedText || (translation.isSameLanguage ? cleanedInput : '')
    );

    if (!finalScript || translation.unavailable) {
      this.state = 'fallback-no-translation';
      this.spokenText = cleanedInput;
      this.notice = `ยังไม่มีเสียงแปล${meta.thaiName}ในขณะนี้ • กำลังเล่นเสียงต้นฉบับ`;
      this.emit();
      return this.getSnapshot();
    }

    if (startPaused) {
      this.spokenText = finalScript;
      this.state = 'paused';
      this.notice = undefined;
      this.emit();
      return this.getSnapshot();
    }

    this.speakCurrent(ownerId, finalScript, targetLang);
    return this.getSnapshot();
  }
}

export const videoAudioDubEngine = new VideoAudioDubEngine();
