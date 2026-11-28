// SAMPLE DATA for the hackathon demo. Place names, centres, roads and contacts
// are made up. In a real deployment, evacuation centres (PPS) come from JKM's
// public list and flood-prone roads from the local council.

/** Product name in one place. Change here if the team picks another name. */
export const BRAND = 'AWAS';

export type Level = 'SAFE' | 'WATCH' | 'EVACUATE';
export type Hazard = 'flood' | 'fire';
export type Lang = 'ms' | 'en' | 'zh' | 'ta';

export const LEVELS: Level[] = ['SAFE', 'WATCH', 'EVACUATE'];

/** Headline per level, readable across a room (matches the device screen). */
export const HEADLINE: Record<Level, Record<Lang, string>> = {
  SAFE: { en: 'ALL CLEAR', ms: 'SELAMAT', zh: '安全', ta: 'பாதுகாப்பு' },
  WATCH: { en: 'GET READY', ms: 'BERSEDIA', zh: '做好准备', ta: 'தயாராகுங்கள்' },
  EVACUATE: { en: 'LEAVE NOW', ms: 'PINDAH SEKARANG', zh: '立即撤离', ta: 'உடனே வெளியேறுங்கள்' },
};
export const FIRE_HEADLINE: Record<Lang, string> = { en: 'GET OUT NOW', ms: 'KELUAR SEKARANG', zh: '立即离开', ta: 'உடனே வெளியேறுங்கள்' };

/** Steps in the chosen language; Mandarin and Tamil fall back to English text (spoken warnings cover them). */
export function floodSteps(level: Level, lang: Lang): string[] {
  return lang === 'ms' ? FLOOD_STEPS_MS[level] : FLOOD_STEPS[level];
}
export function fireSteps(lang: Lang): string[] {
  return lang === 'ms' ? FIRE_STEPS_MS : FIRE.steps;
}
/** Short UI labels per language. */
export const UI: Record<Lang, { flood: string; fire: string; stairs: string; goTo: string; water: string; evacIn: (m: number) => string; nearest: string; nearby: string; allCut: string; noAction: string }> = {
  en: { flood: 'FLOOD', fire: 'FIRE', stairs: 'Use the stairs, not the lift', goTo: 'Go to', water: 'Water', evacIn: (m) => `Evacuate in ~${m} min`, nearest: 'Nearest safe evacuation centre', nearby: 'Nearby areas', allCut: 'All routes cut off. Go to the highest floor and call 999.', noAction: 'No action needed now.' },
  ms: { flood: 'BANJIR', fire: 'KEBAKARAN', stairs: 'Guna tangga, jangan guna lif', goTo: 'Pergi ke', water: 'Air', evacIn: (m) => `Pindah dalam ~${m} minit`, nearest: 'Pusat pemindahan selamat terdekat', nearby: 'Kawasan berdekatan', allCut: 'Semua laluan terputus. Naik ke tingkat paling atas dan hubungi 999.', noAction: 'Tiada tindakan diperlukan sekarang.' },
  zh: { flood: '水灾', fire: '火灾', stairs: '走楼梯，不要搭电梯', goTo: '前往', water: '水位', evacIn: (m) => `约${m}分钟后撤离`, nearest: '最近的安全疏散中心', nearby: '附近地区', allCut: '所有路线已中断。请到最高楼层并拨打999。', noAction: '目前无需采取行动。' },
  ta: { flood: 'வெள்ளம்', fire: 'தீ', stairs: 'படிக்கட்டை பயன்படுத்துங்கள், லிஃப்ட் வேண்டாம்', goTo: 'செல்லுங்கள்', water: 'நீர்', evacIn: (m) => `சுமார் ${m} நிமிடங்களில் வெளியேறுங்கள்`, nearest: 'அருகிலுள்ள பாதுகாப்பான மையம்', nearby: 'அருகிலுள்ள பகுதிகள்', allCut: 'எல்லா வழிகளும் அடைக்கப்பட்டுள்ளன. மேல் தளத்திற்குச் சென்று 999 ஐ அழைக்கவும்.', noAction: 'இப்போது எந்த நடவடிக்கையும் தேவையில்லை.' },
};

export const LANG_NAMES: Record<Lang, string> = {
  ms: 'Bahasa Melayu',
  en: 'English',
  zh: 'Mandarin Chinese',
  ta: 'Tamil',
};

export interface Area {
  id: string;
  name: string;
  /** True for the taman this kiosk stands in (its level comes from the sensor). */
  home?: boolean;
}

export interface Centre {
  id: string;
  name: string;
  areaId: string;
  distanceKm: number;
  /** Areas the route passes through. A flooded area blocks the route. */
  via: string[];
  route: string;
  note: string;
}

export const KIOSK_LOCATION = 'Dewan Komuniti Taman Seri Aman';

export const AREAS: Area[] = [
  { id: 'seri-aman', name: 'Taman Seri Aman', home: true },
  { id: 'mutiara', name: 'Taman Mutiara' },
  { id: 'sungai-jernih', name: 'Taman Sungai Jernih' },
  { id: 'bukit-indah', name: 'Taman Bukit Permai' },
];

// Ordered by distance. The kiosk picks the nearest one whose route is clear.
export const CENTRES: Centre[] = [
  {
    id: 'sk-seri-aman',
    name: 'Dewan SK Seri Aman',
    areaId: 'seri-aman',
    distanceKm: 0.6,
    via: ['seri-aman'],
    route: 'Jalan Aman 3, then Jalan Aman 1 to the school gate',
    note: 'Low ground. Only usable while Taman Seri Aman is not at EVACUATE.',
  },
  {
    id: 'dewan-mutiara',
    name: 'Dewan Komuniti Taman Mutiara',
    areaId: 'mutiara',
    distanceKm: 1.4,
    via: ['mutiara'],
    route: 'Jalan Aman 1 north, cross the bridge on Jalan Mutiara 2, hall is on the left',
    note: 'Route crosses the river bridge in Taman Mutiara.',
  },
  {
    id: 'smk-bukit-permai',
    name: 'SMK Bukit Permai (hall, on high ground)',
    areaId: 'bukit-indah',
    distanceKm: 2.3,
    via: ['bukit-indah'],
    route: 'Jalan Aman 5 east, uphill on Jalan Bukit Permai 1. Avoid the Jalan Sungai underpass',
    note: 'Highest ground. Use when the nearer centres are cut off.',
  },
];

export const AVOID_ROADS = [
  'Jalan Sungai underpass (floods first)',
  'Riverside road along Taman Sungai Jernih',
];

export const VILLAGE_CONTACT = {
  name: 'Encik Rahman (JKKK chairman, sample)',
  phone: '012-000 0000 (sample)',
};

export const EMERGENCY_NUMBERS = '999 (all emergencies), 994 (Bomba)';

export const FLOOD_STEPS: Record<Level, string[]> = {
  SAFE: [
    'No action needed now.',
    'Know your nearest evacuation centre.',
    'Keep an emergency bag ready: IC, medicine, phone, power bank, documents in a plastic bag.',
  ],
  WATCH: [
    'Pack your emergency bag now.',
    'Move your car to higher ground now.',
    'Charge your phone and power bank.',
    'Check on elderly, OKU and neighbours living alone.',
  ],
  EVACUATE: [
    'Leave now for the evacuation centre.',
    'Help the elderly, OKU and children first.',
    'Switch off the main power at the DB box only if it is safe and dry.',
    'Never walk or drive through moving water.',
    'If the route is flooded, go upstairs and call 999.',
    'Register at the evacuation centre so rescuers know you are out.',
  ],
};

export const FLOOD_STEPS_MS: Record<Level, string[]> = {
  SAFE: [
    'Tiada tindakan diperlukan sekarang.',
    'Kenali pusat pemindahan terdekat anda.',
    'Sediakan beg kecemasan: IC, ubat, telefon, power bank, dokumen dalam beg plastik.',
  ],
  WATCH: [
    'Kemas beg kecemasan anda sekarang.',
    'Alihkan kereta ke tempat tinggi sekarang.',
    'Cas telefon dan power bank.',
    'Periksa warga emas, OKU dan jiran yang tinggal seorang.',
  ],
  EVACUATE: [
    'Berpindah sekarang ke pusat pemindahan.',
    'Bantu warga emas, OKU dan kanak-kanak dahulu.',
    'Matikan suis utama di kotak DB hanya jika selamat dan kering.',
    'Jangan redah air yang mengalir.',
    'Jika laluan banjir, naik ke tingkat atas dan hubungi 999.',
    'Daftar di pusat pemindahan supaya penyelamat tahu anda selamat.',
  ],
};

export const FIRE_STEPS_MS = [
  'Keluar sekarang. Jangan patah balik ambil barang.',
  'Guna tangga. Jangan guna lif.',
  'Tunduk rendah di bawah asap.',
  'Sentuh pintu dengan belakang tangan. Jika panas, guna jalan lain.',
  'Pergi ke tempat berkumpul dan daftar kehadiran.',
  'Jika terperangkap: tutup pintu, sumbat celah dengan kain basah, beri isyarat dari tingkap, hubungi 999 atau 994.',
];

export const EMERGENCY_BAG = [
  { en: 'IC and documents in a plastic bag', ms: 'IC dan dokumen dalam beg plastik' },
  { en: 'Medicine for 3 days', ms: 'Ubat untuk 3 hari' },
  { en: 'Phone, charger and power bank', ms: 'Telefon, pengecas dan power bank' },
  { en: 'Drinking water and dry food', ms: 'Air minuman dan makanan kering' },
  { en: 'Torch and whistle', ms: 'Lampu suluh dan wisel' },
  { en: 'Cash', ms: 'Wang tunai' },
  { en: 'Baby or elderly needs', ms: 'Keperluan bayi atau warga emas' },
];

export const FIRE = {
  building: 'Dewan Komuniti Taman Seri Aman (2 floors)',
  exits: 'Staircase A is on your left (east side). Staircase B is behind the stage (west side).',
  assembly: 'The open car park opposite the main entrance',
  warden: 'Puan Lim (fire warden, sample)',
  steps: [
    'Leave now. Do not go back for belongings.',
    'Use the stairs. Never use the lift.',
    'Stay low under smoke.',
    'Touch doors with the back of your hand. If hot, use another way.',
    'Go to the assembly point and get counted.',
    'If trapped: close the door, seal the gap with a wet cloth, signal from a window, call 999 or 994.',
  ],
};

// Spoken warnings. Kept short: the Agora say() call accepts up to 512 bytes.
export function floodWarning(
  lang: Lang,
  level: Level,
  centre: string,
  etaMin: number | null,
): string {
  const eta = etaMin !== null ? Math.max(1, Math.round(etaMin)) : null;
  const t: Record<Lang, Record<Level, string>> = {
    ms: {
      SAFE: 'Paras air kembali selamat. Terima kasih.',
      WATCH: `Amaran. Paras air sedang naik.${eta ? ` Pada kadar ini, anda mungkin perlu berpindah dalam ${eta} minit.` : ''} Kemas beg kecemasan dan alihkan kereta ke tempat tinggi sekarang.`,
      EVACUATE: `Bahaya. Sila berpindah sekarang ke ${centre}. Bantu warga emas dan OKU dahulu. Jangan redah air yang mengalir.`,
    },
    en: {
      SAFE: 'Water level is back to safe. Thank you.',
      WATCH: `Warning. The water is rising.${eta ? ` At this rate you may need to evacuate in about ${eta} minutes.` : ''} Pack your emergency bag and move your car to higher ground now.`,
      EVACUATE: `Danger. Evacuate now to ${centre}. Help the elderly and OKU first. Do not walk or drive through moving water.`,
    },
    zh: {
      SAFE: '水位已恢复安全。谢谢。',
      WATCH: `警告，水位正在上涨。${eta ? `按这个速度，大约${eta}分钟后可能需要撤离。` : ''}请立即收拾紧急包，把车移到高处。`,
      EVACUATE: `危险。请立即撤离到${centre}。先帮助老人和残障人士。不要涉水或开车经过流动的水。`,
    },
    ta: {
      SAFE: 'நீர் மட்டம் பாதுகாப்பாக உள்ளது. நன்றி.',
      WATCH: `எச்சரிக்கை. நீர் மட்டம் உயர்கிறது.${eta ? ` இந்த வேகத்தில் சுமார் ${eta} நிமிடங்களில் வெளியேற வேண்டியிருக்கலாம்.` : ''} அவசர பையை தயார் செய்து, காரை உயரமான இடத்திற்கு நகர்த்துங்கள்.`,
      EVACUATE: `ஆபத்து. உடனே ${centre} க்கு வெளியேறுங்கள். முதியோர் மற்றும் மாற்றுத்திறனாளிகளுக்கு முதலில் உதவுங்கள். ஓடும் நீரில் நடக்கவோ வாகனம் ஓட்டவோ வேண்டாம்.`,
    },
  };
  return t[lang][level];
}

export function fireWarning(lang: Lang): string {
  const t: Record<Lang, string> = {
    ms: 'Kebakaran. Keluar sekarang. Guna tangga, jangan guna lif. Tangga A di sebelah kiri anda. Berkumpul di tempat letak kereta bertentangan pintu utama.',
    en: 'Fire. Leave now. Use the stairs, not the lift. Staircase A is on your left. Assemble at the car park opposite the main entrance.',
    zh: '火灾。请立即离开。走楼梯，不要搭电梯。A楼梯在您的左边。到正门对面的停车场集合。',
    ta: 'தீ விபத்து. உடனே வெளியேறுங்கள். படிக்கட்டை பயன்படுத்துங்கள், லிஃப்ட் வேண்டாம். படிக்கட்டு A உங்கள் இடது பக்கம். பிரதான நுழைவாயிலுக்கு எதிரே உள்ள கார் நிறுத்துமிடத்தில் கூடுங்கள்.',
  };
  return t[lang];
}

export function greeting(lang: Lang, level: Level, hazard: Hazard): string {
  if (hazard === 'fire') return fireWarning(lang);
  const t: Record<Lang, Record<Level, string>> = {
    ms: {
      SAFE: 'Selamat datang ke AWAS. Paras air sekarang selamat. Tanya saya tentang banjir atau pusat pemindahan.',
      WATCH: 'Selamat datang. Paras air sedang dipantau dan naik. Sila bersedia.',
      EVACUATE: 'Bahaya. Sila berpindah sekarang. Tanya saya ke mana perlu pergi.',
    },
    en: {
      SAFE: 'Welcome to AWAS. The water level is safe right now. Ask me about floods or evacuation centres.',
      WATCH: 'Welcome. The water is rising and being watched. Please get ready.',
      EVACUATE: 'Danger. Please evacuate now. Ask me where to go.',
    },
    zh: {
      SAFE: '欢迎。目前水位安全。可以问我关于水灾或疏散中心的问题。',
      WATCH: '欢迎。水位正在上涨，请做好准备。',
      EVACUATE: '危险。请立即撤离。可以问我该去哪里。',
    },
    ta: {
      SAFE: 'வரவேற்கிறோம். நீர் மட்டம் இப்போது பாதுகாப்பாக உள்ளது. வெள்ளம் அல்லது வெளியேற்ற மையம் பற்றி கேளுங்கள்.',
      WATCH: 'வரவேற்கிறோம். நீர் மட்டம் உயர்கிறது. தயாராக இருங்கள்.',
      EVACUATE: 'ஆபத்து. உடனே வெளியேறுங்கள். எங்கே செல்ல வேண்டும் என்று கேளுங்கள்.',
    },
  };
  return t[lang][level];
}

export function powerOutMessage(lang: Lang): string {
  const t: Record<Lang, string> = {
    ms: 'Bekalan elektrik terputus. Kiosk kini menggunakan bateri dan masih berfungsi.',
    en: 'The power is out. This kiosk is now running on battery and still working.',
    zh: '停电了。本服务亭正在使用电池，仍可正常使用。',
    ta: 'மின்சாரம் துண்டிக்கப்பட்டது. இந்த கியோஸ்க் பேட்டரியில் இயங்குகிறது.',
  };
  return t[lang];
}

export function languageConfirm(lang: Lang): string {
  const t: Record<Lang, string> = {
    ms: 'Baik, saya akan bercakap dalam Bahasa Melayu.',
    en: 'Okay, I will speak in English.',
    zh: '好的，我会用华语和您沟通。',
    ta: 'சரி, நான் தமிழில் பேசுகிறேன்.',
  };
  return t[lang];
}
