/**
 * Modul NLP lokal (0 biaya, tanpa API eksternal) untuk ulasan coffee shop.
 * - Lexicon Bahasa Indonesia + Inggris khusus domain coffee shop
 * - Normalisasi slang (gak → tidak, bgt → banget, kenceng/kencang, dst.)
 * - Penanganan negasi ("tidak enak", "kurang ramah") & intensifier ("enak banget")
 * - Skor akhir = kombinasi rating bintang + skor teks
 * - Ekstraksi kata kunci (topik + sifat, mis. "parkir sempit") & pemetaan ke 5 aspek utama
 */
import type { AspectKey, AspectResult, KeywordHit, Sentiment, SentimentResult } from './types';

type LexEntry = { weight: number; category: Sentiment };

// ---------------------------------------------------------------------------
// 1. Lexicon
// ---------------------------------------------------------------------------
const POSITIVE: Array<[string, number]> = [
  ['enak', 2], ['enak banget', 2.6], ['lezat', 2.5], ['nikmat', 2], ['mantap', 2.5], ['nyaman', 2], ['ramah', 2],
  ['kenceng', 1.5], ['wifi kenceng', 2], ['estetik', 1.5], ['pas', 1], ['cozy', 2], ['nongkrong', 1],
  ['rekomendasi', 2.5], ['asik', 2], ['asyik', 2], ['keren', 2], ['bagus', 2], ['worth', 2], ['worth it', 2.5],
  ['murah', 1.5], ['terjangkau', 1.5], ['ramah kantong', 2], ['harga bersahabat', 2], ['harga terjangkau', 2],
  ['bersih', 1.5], ['adem', 1.5], ['sejuk', 1.5], ['luas', 1.5], ['cepat', 1.5], ['sigap', 1.5], ['gercep', 1.5],
  ['sopan', 1.5], ['top', 2], ['juara', 2.5], ['favorit', 2], ['suka', 1.5], ['betah', 2], ['puas', 2],
  ['strategis', 1.5], ['mudah dicari', 1.5], ['gampang dicari', 1.5], ['parkir luas', 1.8], ['cocok', 1.5],
  ['tenang', 1.5], ['santai', 1.5], ['chill', 1.5], ['instagramable', 1.5], ['wangi', 1], ['creamy', 1.2],
  ['kekinian', 1], ['hits', 1], ['banyak pilihan', 1.5], ['variatif', 1.5], ['responsif', 1.5], ['stabil', 1],
  ['banyak colokan', 1.8], ['colokan banyak', 1.8], ['tempat nugas', 1.2], ['buka sampai malam', 1.2],
  ['buka sampai pagi', 1.2], ['recommended', 2.5], ['love', 2], ['great', 2], ['good', 1.5], ['nice', 1.5],
  ['delicious', 2.5], ['tasty', 2], ['friendly', 2], ['comfortable', 2], ['best', 2.5], ['amazing', 2.5],
  ['cheap', 1], ['clean', 1.5], ['fast', 1.5], ['perfect', 2.5], ['oke', 1], ['ok', 0.8], ['the best', 2.5],
  ['seger', 1.5], ['segar', 1.5], ['berkesan', 2], ['memuaskan', 2.2], ['istimewa', 2.2], ['sempurna', 2.5],
  ['wenak', 2.2], ['bintang lima', 2], ['ramah banget', 2.6],
];

const NEGATIVE: Array<[string, number]> = [
  ['sempit', -1.5], ['lama', -1.5], ['antre', -1.2], ['mahal', -1.5], ['kemahalan', -2], ['panas', -1.5],
  ['gerah', -1.5], ['berisik', -1.5], ['kurang dingin', -1.5], ['hambar', -2], ['jutek', -2.5], ['judes', -2.5],
  ['ketus', -2], ['cuek', -1.8], ['susah parkir', -2], ['parkir sempit', -1.8], ['parkiran sempit', -1.8],
  ['lambat', -1.5], ['lemot', -1.8], ['wifi lemot', -2], ['wifi mati', -1.5], ['kotor', -2], ['bau', -1.5],
  ['pengap', -1.8], ['sumpek', -1.8], ['ac mati', -1.5], ['mengecewakan', -2.5], ['kecewa', -2.5],
  ['kapok', -3], ['buruk', -2.5], ['jelek', -2], ['zonk', -2], ['encer', -1.5], ['basi', -3],
  ['terlalu manis', -1], ['kemanisan', -1.2], ['salah pesanan', -2], ['pesanan salah', -2],
  ['nunggu lama', -2], ['menunggu lama', -2], ['ribet', -1.2], ['susah dicari', -1.5], ['nyamuk', -1.2],
  ['banyak nyamuk', -1.5], ['asap rokok', -1.5], ['tidak ada colokan', -1.5], ['colokan sedikit', -1.2],
  ['sinyal susah', -1.2], ['macet', -1], ['bad', -2], ['slow', -1.5], ['expensive', -1.5], ['rude', -2.5],
  ['dirty', -2], ['noisy', -1.5], ['disappointing', -2.5], ['disappointed', -2.5], ['overpriced', -2],
  ['worst', -3], ['parah', -1.5], ['lalat', -1.5], ['pahit banget', -1], ['tidak worth', -2], ['mengganggu', -1.5],
  ['sesak', -1.5], ['gelap', -0.8], ['bocor', -1.5], ['licin', -0.6], ['lelet', -1.8], ['kecil banget', -1],
];

const NEUTRAL: Array<[string, number]> = [
  ['lumayan', 0.3], ['standar', 0], ['biasa', -0.1], ['biasa aja', -0.2], ['harga standar', 0], ['agak ramai', -0.1],
  ['ramai', 0], ['cukup', 0.2], ['not bad', 0.5], ['average', 0], ['okelah', 0.3], ['so so', 0], ['sedang', 0],
  ['agak lama', -0.4], ['harga menyesuaikan', 0], ['ramai pengunjung', 0], ['sepi', -0.1], ['lumayan enak', 0.6],
];

const LEXICON = new Map<string, LexEntry>();
for (const [t, w] of POSITIVE) LEXICON.set(t, { weight: w, category: 'positif' });
for (const [t, w] of NEGATIVE) LEXICON.set(t, { weight: w, category: 'negatif' });
for (const [t, w] of NEUTRAL) LEXICON.set(t, { weight: w, category: 'netral' });

/** Topik (kata benda) domain coffee shop yang dipasangkan dengan sifat untuk kata kunci gabungan. */
const TOPICS = [
  'kopi', 'kopi susu', 'kopi susu gula aren', 'gula aren', 'americano', 'latte', 'cappuccino', 'espresso',
  'matcha', 'coklat', 'red velvet', 'croissant', 'roti bakar', 'kentang goreng', 'mie', 'indomie', 'nasi goreng',
  'menu', 'harga', 'minuman', 'makanan', 'snack', 'cemilan', 'tempat', 'suasana', 'interior', 'musik',
  'live music', 'outdoor', 'indoor', 'pelayanan', 'staff', 'barista', 'kasir', 'karyawan', 'wifi', 'colokan',
  'ac', 'toilet', 'mushola', 'parkir', 'lokasi', 'akses', 'tempat nugas', 'vibes', 'pelayan', 'coffee', 'place',
];
const TOPIC_SET = new Set(TOPICS);

// ---------------------------------------------------------------------------
// 2. Aspek
// ---------------------------------------------------------------------------
export const ASPECTS: Record<AspectKey, { name: string; terms: string[] }> = {
  kopi_menu: {
    name: 'Kopi & Menu',
    terms: [
      'kopi', 'kopi susu', 'kopi susu gula aren', 'gula aren', 'americano', 'latte', 'cappuccino', 'espresso',
      'matcha', 'coklat', 'red velvet', 'croissant', 'roti bakar', 'kentang goreng', 'mie', 'indomie', 'nasi goreng',
      'menu', 'harga', 'minuman', 'makanan', 'snack', 'cemilan', 'rasa', 'enak', 'lezat', 'nikmat', 'hambar',
      'manis', 'pahit', 'terlalu manis', 'kemanisan', 'encer', 'basi', 'creamy', 'porsi', 'mahal', 'murah',
      'terjangkau', 'kemahalan', 'ramah kantong', 'harga standar', 'harga bersahabat', 'harga terjangkau',
      'coffee', 'drink', 'food', 'taste', 'price', 'delicious', 'tasty', 'overpriced', 'expensive', 'cheap',
      'non coffee', 'seger', 'segar', 'wenak', 'variatif', 'banyak pilihan', 'enak banget', 'lumayan enak',
    ],
  },
  suasana_tempat: {
    name: 'Suasana & Tempat',
    terms: [
      'tempat', 'suasana', 'nyaman', 'cozy', 'estetik', 'instagramable', 'interior', 'vibes', 'vibe', 'musik',
      'live music', 'nongkrong', 'tempat nugas', 'nugas', 'outdoor', 'indoor', 'sempit', 'luas', 'panas', 'adem',
      'sejuk', 'berisik', 'ramai', 'agak ramai', 'sepi', 'bersih', 'kotor', 'pengap', 'sumpek', 'gerah', 'tenang',
      'santai', 'chill', 'rokok', 'asap rokok', 'nyamuk', 'banyak nyamuk', 'lalat', 'betah', 'kekinian', 'place',
      'atmosphere', 'ambience', 'comfortable', 'noisy', 'dirty', 'clean', 'lampu', 'dekorasi', 'sesak', 'gelap',
    ],
  },
  pelayanan: {
    name: 'Pelayanan',
    terms: [
      'pelayanan', 'pelayan', 'barista', 'staff', 'staf', 'karyawan', 'kasir', 'ramah', 'ramah banget', 'jutek',
      'judes', 'ketus', 'cuek', 'sopan', 'sigap', 'gercep', 'cepat', 'lama', 'lambat', 'antre', 'nunggu lama',
      'menunggu lama', 'agak lama', 'salah pesanan', 'pesanan salah', 'service', 'friendly', 'rude', 'slow',
      'fast', 'owner', 'responsif', 'pesanan', 'waiter', 'servis',
    ],
  },
  fasilitas: {
    name: 'Fasilitas (WiFi & Colokan)',
    terms: [
      'wifi', 'wifi kenceng', 'wifi lemot', 'wifi mati', 'internet', 'kenceng', 'lemot', 'lelet', 'stabil',
      'colokan', 'banyak colokan', 'colokan banyak', 'colokan sedikit', 'tidak ada colokan', 'stopkontak',
      'charger', 'ac', 'ac mati', 'kurang dingin', 'toilet', 'mushola', 'musholla', 'kursi', 'meja', 'sofa',
      'fasilitas', 'socket', 'sinyal', 'sinyal susah', 'bocor',
    ],
  },
  parkir_akses: {
    name: 'Parkir & Akses',
    terms: [
      'parkir', 'susah parkir', 'parkir sempit', 'parkiran sempit', 'parkir luas', 'akses', 'lokasi', 'jalan',
      'gang', 'motor', 'mobil', 'strategis', 'mudah dicari', 'gampang dicari', 'susah dicari', 'maps', 'macet',
      'tukang parkir', 'parking', 'location', 'pinggir jalan',
    ],
  },
};

export const ASPECT_KEYS = Object.keys(ASPECTS) as AspectKey[];

// ---------------------------------------------------------------------------
// 3. Normalisasi & tokenisasi
// ---------------------------------------------------------------------------
const NORMALIZE: Record<string, string> = {
  bgt: 'banget', bngt: 'banget', bget: 'banget', bangett: 'banget', poll: 'pol',
  gak: 'tidak', ga: 'tidak', gk: 'tidak', nggak: 'tidak', ngga: 'tidak', enggak: 'tidak', engga: 'tidak',
  tdk: 'tidak', tak: 'tidak', gaada: 'tidak ada', gada: 'tidak ada', kagak: 'tidak',
  krg: 'kurang', kurg: 'kurang', yg: 'yang', dgn: 'dengan', utk: 'untuk', tp: 'tapi', tpi: 'tapi',
  mantul: 'mantap', mantab: 'mantap', mantep: 'mantap', mantab_jiwa: 'mantap',
  uenak: 'enak', enk: 'enak', enaak: 'enak',
  rekomen: 'rekomendasi', rekomended: 'rekomendasi', recomended: 'recommended', rekom: 'rekomendasi',
  recommend: 'recommended', recomend: 'recommended', direkomendasikan: 'rekomendasi',
  kencang: 'kenceng', ngebut: 'kenceng',
  antri: 'antre', ngantri: 'antre', ngantre: 'antre', antrian: 'antre', antrean: 'antre', antreannya: 'antre',
  aesthetic: 'estetik', estetic: 'estetik', aestetik: 'estetik', aesthetik: 'estetik',
  instagrammable: 'instagramable', instagramble: 'instagramable',
  bgs: 'bagus', lelet: 'lelet', rame: 'ramai', ramee: 'ramai', parkiran: 'parkiran',
  staf: 'staff', pegawai: 'karyawan', mas: 'mas', mba: 'mbak', mbaknya: 'mbak',
  coffe: 'coffee', kopinya: 'kopi', wifinya: 'wifi', wi: 'wi', colokannya: 'colokan', tempatnya: 'tempat',
  musholla: 'mushola', musola: 'mushola', 'aircon': 'ac', bersih2: 'bersih', asyikk: 'asyik', asikk: 'asik',
  sgt: 'sangat', bnyk: 'banyak', byk: 'banyak', jg: 'juga', aja: 'aja', doang: 'doang', mksh: 'makasih',
  cepet: 'cepat', lamaa: 'lama', lumayanlah: 'lumayan', not: 'not', no: 'no',
};

const NEGATORS = new Set(['tidak', 'bukan', 'belum', 'kurang', 'not', 'no', 'never', 'tanpa', 'jangan']);
const INTENSIFIERS = new Set(['banget', 'sangat', 'sekali', 'pol', 'very', 'really', 'so', 'super', 'amat', 'bener', 'beneran', 'terlalu']);
const CONTRAST = new Set(['tapi', 'namun', 'tetapi', 'but', 'sayangnya', 'cuma', 'hanya', 'sayang', 'padahal']);
const NO_STRIP = new Set(['punya', 'hanya', 'tanya', 'bunya', 'karunya', 'lainnya', 'nya']);

export function normalizeTokens(text: string): string[] {
  let t = text.toLowerCase();
  t = t.replace(/wi[\s-]?fi/g, 'wifi').replace(/\bwi\s?fi\b/g, 'wifi');
  t = t.replace(/[^\p{L}\p{N}\s.,!?;:\-]/gu, ' ');
  const raw = t.split(/[\s]+/).filter(Boolean);
  const out: string[] = [];
  for (let tok of raw) {
    // pisahkan tanda baca menjadi token sendiri (untuk pemisahan klausa)
    const m = tok.match(/^([^.,!?;:]*)([.,!?;:]+)?$/);
    const word = m ? m[1] : tok;
    const punct = m && m[2] ? '.' : '';
    tok = word.replace(/-+/g, '');
    if (tok) {
      tok = tok.replace(/(.)\1{2,}/g, '$1'); // enakkkk -> enak
      if (tok.length > 5 && tok.endsWith('nya') && !NO_STRIP.has(tok)) tok = tok.slice(0, -3);
      const norm = NORMALIZE[tok] ?? tok;
      out.push(...norm.split(' '));
    }
    if (punct) out.push('.');
  }
  return out;
}

/** Pecah token menjadi klausa berdasarkan tanda baca & kata penghubung kontras. */
function splitClauses(tokens: string[]): Array<{ tokens: string[]; contrastAfter: boolean }> {
  const clauses: Array<{ tokens: string[]; contrastAfter: boolean }> = [];
  let cur: string[] = [];
  let afterContrast = false;
  for (const tok of tokens) {
    if (tok === '.' || CONTRAST.has(tok)) {
      if (cur.length) clauses.push({ tokens: cur, contrastAfter: afterContrast });
      cur = [];
      afterContrast = CONTRAST.has(tok) ? true : false;
      continue;
    }
    cur.push(tok);
  }
  if (cur.length) clauses.push({ tokens: cur, contrastAfter: afterContrast });
  return clauses;
}

interface Hit {
  term: string;
  weight: number;
  category: Sentiment;
  pos: number;
}

const MAX_N = 4;

function analyzeClause(tokens: string[]): { hits: Hit[]; topics: Array<{ term: string; pos: number }>; score: number } {
  const used = new Array(tokens.length).fill(false);
  const hits: Hit[] = [];
  // Cocokkan frasa lexicon terpanjang lebih dulu
  for (let i = 0; i < tokens.length; i++) {
    if (used[i]) continue;
    for (let n = Math.min(MAX_N, tokens.length - i); n >= 1; n--) {
      const phrase = tokens.slice(i, i + n).join(' ');
      const entry = LEXICON.get(phrase);
      if (!entry) continue;
      let weight = entry.weight;
      let category = entry.category;
      let term = phrase;
      // Negasi pada 1–2 token sebelumnya (kecuali frasa sudah mengandung negator)
      const negIdx = [i - 1, i - 2].find((k) => k >= 0 && NEGATORS.has(tokens[k]) && !used[k]);
      if (negIdx !== undefined && !NEGATORS.has(tokens[i])) {
        const neg = tokens[negIdx] === 'not' || tokens[negIdx] === 'no' ? tokens[negIdx] : tokens[negIdx];
        term = `${neg} ${phrase}`;
        if (category === 'positif') {
          weight = -Math.abs(weight) * 0.8;
          category = 'negatif';
        } else if (category === 'negatif') {
          weight = Math.abs(weight) * 0.5;
          category = 'positif';
        }
        used[negIdx] = true;
      }
      // Intensifier sebelum/sesudah
      if ((i + n < tokens.length && INTENSIFIERS.has(tokens[i + n])) || (i > 0 && INTENSIFIERS.has(tokens[i - 1]))) {
        weight *= 1.4;
      }
      for (let k = i; k < i + n; k++) used[k] = true;
      hits.push({ term, weight, category, pos: i });
      break;
    }
  }
  // Cari topik pada token yang belum terpakai
  const topics: Array<{ term: string; pos: number }> = [];
  for (let i = 0; i < tokens.length; i++) {
    if (used[i]) continue;
    for (let n = Math.min(MAX_N, tokens.length - i); n >= 1; n--) {
      const phrase = tokens.slice(i, i + n).join(' ');
      if (TOPIC_SET.has(phrase) && !tokens.slice(i, i + n).some((_, k) => used[i + k])) {
        topics.push({ term: phrase, pos: i });
        i += n - 1;
        break;
      }
    }
  }
  const score = hits.reduce((s, h) => s + h.weight, 0);
  return { hits, topics, score };
}

function containsTerm(tokens: string[], term: string): boolean {
  const parts = term.split(' ');
  for (let i = 0; i <= tokens.length - parts.length; i++) {
    let ok = true;
    for (let k = 0; k < parts.length; k++) {
      if (tokens[i + k] !== parts[k]) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

function classify(score: number, pos = 0.2): Sentiment {
  if (score > pos) return 'positif';
  if (score < -pos) return 'negatif';
  return 'netral';
}

const round = (n: number, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

/**
 * Analisis sentimen + aspek + kata kunci untuk 1 ulasan.
 * Skor gabungan = 0.55 × skor rating (-1..1) + 0.45 × skor teks (-1..1). Tanpa teks → 100% rating.
 */
export function analyzeReview(text: string, rating: number): SentimentResult {
  const r = Math.min(5, Math.max(1, Math.round(rating || 3)));
  const ratingScore = (r - 3) / 2;
  const tokens = normalizeTokens(text || '');
  const clauses = splitClauses(tokens);

  let textRaw = 0;
  let hitCount = 0;
  const keywordHits: KeywordHit[] = [];
  const aspectAcc: Partial<Record<AspectKey, { sum: number; hasText: boolean; terms: Set<string> }>> = {};

  for (const clause of clauses) {
    const { hits, topics, score } = analyzeClause(clause.tokens);
    const weightFactor = clause.contrastAfter ? 1.2 : 1;
    textRaw += score * weightFactor;
    hitCount += hits.length;

    // Kata kunci: pasangkan topik terdekat dengan kata sifat/sentimen → "parkir sempit"
    for (const h of hits) {
      let label = h.term;
      if (topics.length) {
        const nearest = topics.reduce((a, b) => (Math.abs(b.pos - h.pos) < Math.abs(a.pos - h.pos) ? b : a));
        if (Math.abs(nearest.pos - h.pos) <= 4 && !h.term.includes(nearest.term)) {
          label = nearest.pos < h.pos ? `${nearest.term} ${h.term}` : `${nearest.term} ${h.term}`;
        }
      }
      keywordHits.push({ term: label, sentiment: h.category });
    }
    if (!hits.length) {
      for (const t of topics) keywordHits.push({ term: t.term, sentiment: classify(ratingScore, 0.3) });
    }

    // Aspek
    for (const key of ASPECT_KEYS) {
      const matched = ASPECTS[key].terms.filter((term) => containsTerm(clause.tokens, term));
      if (!matched.length) continue;
      const acc = (aspectAcc[key] ??= { sum: 0, hasText: false, terms: new Set<string>() });
      acc.sum += score;
      if (hits.length) acc.hasText = true;
      matched.forEach((m) => acc.terms.add(m));
    }
  }

  const textScore = hitCount ? Math.tanh(textRaw / Math.sqrt(hitCount + 1)) : 0;
  const combined = hitCount ? 0.55 * ratingScore + 0.45 * textScore : ratingScore;
  const sentiment = classify(combined);

  const aspects: Partial<Record<AspectKey, AspectResult>> = {};
  for (const key of ASPECT_KEYS) {
    const acc = aspectAcc[key];
    if (!acc) continue;
    let aScore: number; // -1..1
    if (acc.hasText && Math.abs(acc.sum) > 0.3) {
      aScore = 0.65 * Math.tanh(acc.sum / 2) + 0.35 * ratingScore;
    } else {
      aScore = ratingScore * 0.8;
    }
    aspects[key] = {
      sentiment: classify(aScore, 0.25),
      score: round(3 + 2 * aScore, 2),
      terms: Array.from(acc.terms).slice(0, 8),
    };
  }

  // Dedup kata kunci per ulasan
  const seen = new Set<string>();
  const keywords = keywordHits.filter((k) => {
    const id = `${k.term}|${k.sentiment}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });

  return { sentiment, score: round(combined), textScore: round(textScore), aspects, keywords };
}
