/**
 * Data demo (seed) & generator ulasan simulasi untuk pengaman presentasi.
 * Seed HANYA dipakai jika database kosong dan scraping pertama gagal.
 */
import type { RawReview } from './types';
import { dateToRelative, pick, randInt } from './utils';

interface SeedTemplate {
  author: string;
  badge: string | null;
  rating: number;
  text: string;
  daysAgo: number;
}

const SEED: SeedTemplate[] = [
  { author: 'Bagas Pratama', badge: 'Local Guide · 54 ulasan', rating: 5, daysAgo: 2, text: 'Tempatnya asik banget buat nugas, kopi susunya pas gak kemanisan. WiFi kenceng & colokan banyak! Buka sampai jam 2 pagi jadi enak buat lembur.' },
  { author: 'Siti Rahmawati', badge: 'Local Guide · 12 ulasan', rating: 4, daysAgo: 4, text: 'Kopi dan croissant-nya enak, cuma kalau malam minggu ramai banget jadi antre agak lama. Overall nyaman.' },
  { author: 'Rian Hidayat', badge: '3 ulasan', rating: 3, daysAgo: 7, text: 'Rasa kopi & makanan oke, tapi parkir motor agak sempit pas jam sibuk.' },
  { author: 'Dewi Lestari', badge: 'Local Guide · 88 ulasan', rating: 5, daysAgo: 9, text: 'Kopi susu gula arennya juara! Baristanya ramah, suasananya cozy dan estetik. Rekomendasi buat nongkrong malam di Karang Tengah.' },
  { author: 'Andika Saputra', badge: null, rating: 5, daysAgo: 11, text: 'Mantap, harga ramah kantong buat mahasiswa. Tempat nyaman buat ngobrol sampai tengah malam.' },
  { author: 'Nadia Putri', badge: 'Local Guide · 31 ulasan', rating: 2, daysAgo: 13, text: 'Pesanan nunggu lama hampir 30 menit, ruangan indoor panas karena AC kurang dingin. Semoga diperbaiki.' },
  { author: 'Fajar Nugroho', badge: '7 ulasan', rating: 4, daysAgo: 16, text: 'Americano-nya enak, wifi stabil. Sayangnya colokan di area outdoor sedikit.' },
  { author: 'Melati Anggraini', badge: null, rating: 5, daysAgo: 19, text: 'Suasana malamnya enak banget, lampunya estetik, musiknya santai. Staff ramah dan sigap.' },
  { author: 'Yoga Permana', badge: 'Local Guide · 140 ulasan', rating: 4, daysAgo: 23, text: 'Tempat nongkrong yang pas di daerah Raden Saleh. Kopi lumayan enak, harga standar.' },
  { author: 'Intan Maharani', badge: '2 ulasan', rating: 1, daysAgo: 27, text: 'Kasirnya jutek, pesanan salah dan minumannya hambar. Kecewa.' },
  { author: 'Reza Firmansyah', badge: null, rating: 5, daysAgo: 31, text: 'Matcha latte-nya creamy dan gak terlalu manis. Tempatnya bersih, cocok buat nugas bareng teman.' },
  { author: 'Putri Ayu', badge: 'Local Guide · 22 ulasan', rating: 4, daysAgo: 36, text: 'Enak buat nongkrong malam, buka sampai jam 2. Parkir mobil agak susah karena di pinggir jalan.' },
  { author: 'Dimas Aditya', badge: '5 ulasan', rating: 5, daysAgo: 40, text: 'Worth it! Kopi susu enak, kentang goreng gurih, wifi kenceng. Bakal balik lagi.' },
  { author: 'Larasati Wulandari', badge: null, rating: 3, daysAgo: 45, text: 'Biasa aja sih, kopinya standar. Tempat agak ramai dan berisik kalau weekend.' },
  { author: 'Hendra Kurniawan', badge: 'Local Guide · 67 ulasan', rating: 5, daysAgo: 50, text: 'Pelayanan cepat dan ramah, menu banyak pilihan. Suasana cozy, recommended!' },
  { author: 'Citra Kirana', badge: '9 ulasan', rating: 4, daysAgo: 55, text: 'Tempatnya nyaman dan instagramable, cuma toiletnya perlu lebih bersih.' },
  { author: 'Galih Ramadhan', badge: null, rating: 2, daysAgo: 61, text: 'Susah parkir, tempat sempit kalau lagi ramai. Kopinya sih lumayan.' },
  { author: 'Ayu Kartika', badge: 'Local Guide · 18 ulasan', rating: 5, daysAgo: 66, text: 'Red velvet dan kopi susunya enak banget! Baristanya friendly, suka banget sama vibes-nya.' },
  { author: 'Bima Sakti', badge: '4 ulasan', rating: 4, daysAgo: 72, text: 'Cocok buat nugas, colokan banyak dan wifi kenceng. Harga terjangkau.' },
  { author: 'Rina Safitri', badge: null, rating: 5, daysAgo: 78, text: 'Favorit aku di Tangerang! Kopi enak, tempat adem di outdoor, pelayanan ramah.' },
  { author: 'Taufik Hidayat', badge: 'Local Guide · 210 ulasan', rating: 3, daysAgo: 84, text: 'Rasa kopi oke tapi harga agak mahal untuk porsinya. Tempat lumayan nyaman.' },
  { author: 'Sari Indah', badge: '6 ulasan', rating: 5, daysAgo: 90, text: 'Tempat nongkrong malam terbaik di Karang Tengah. Live music akustiknya asik!' },
  { author: 'Agus Salim', badge: null, rating: 4, daysAgo: 97, text: 'Kopinya mantap, suasana tenang. Akses masuk mudah dicari dari Jl. Raden Saleh.' },
  { author: 'Wulan Sari', badge: 'Local Guide · 40 ulasan', rating: 1, daysAgo: 104, text: 'Nunggu lama banget, staff cuek. Ruangan pengap dan banyak nyamuk.' },
  { author: 'Kevin Wijaya', badge: '11 ulasan', rating: 5, daysAgo: 112, text: 'Espresso based-nya enak, beans fresh. Tempatnya cozy, cocok buat kerja remote. WiFi stabil.' },
  { author: 'Maya Anjani', badge: null, rating: 4, daysAgo: 120, text: 'Kopi susu gula aren enak, harga bersahabat. Cuma parkiran sempit.' },
  { author: 'Ilham Maulana', badge: 'Local Guide · 25 ulasan', rating: 5, daysAgo: 128, text: 'Pelayanannya ramah banget, kopinya enak, tempatnya bersih dan nyaman. Mantap!' },
  { author: 'Oktaviani', badge: '3 ulasan', rating: 3, daysAgo: 137, text: 'Lumayan buat nongkrong, tapi kalau malam minggu antre lama di kasir.' },
  { author: 'Rudi Hartono', badge: null, rating: 5, daysAgo: 146, text: 'Tempat estetik, kopi enak, harga murah. Recommended buat anak muda Tangerang.' },
  { author: 'Shinta Dewi', badge: 'Local Guide · 73 ulasan', rating: 4, daysAgo: 155, text: 'Suasana nyaman, musik enak. AC di dalam kadang kurang dingin.' },
  { author: 'Arif Budiman', badge: '8 ulasan', rating: 5, daysAgo: 163, text: 'Kopinya nikmat, roti bakarnya enak. Staff sopan dan cepat.' },
  { author: 'Novi Andriani', badge: null, rating: 2, daysAgo: 171, text: 'Harga kemahalan, rasa kopi hambar. Tempat sih estetik.' },
  { author: 'Eko Prasetyo', badge: 'Local Guide · 95 ulasan', rating: 5, daysAgo: 178, text: 'Spot nongkrong favorit, buka sampai pagi. WiFi kenceng, colokan banyak, kopi mantap!' },
  { author: 'Lia Amelia', badge: '2 ulasan', rating: 4, daysAgo: 186, text: 'Enak buat ngobrol santai, menu variatif. Parkir motor cukup.' },
  { author: 'Yudi Setiawan', badge: null, rating: 5, daysAgo: 195, text: '' },
  { author: 'Tiara Puspita', badge: 'Local Guide · 15 ulasan', rating: 5, daysAgo: 204, text: 'Cozy banget! Kopi susunya creamy, pelayanan ramah. Pasti balik lagi.' },
  { author: 'Fikri Haikal', badge: '5 ulasan', rating: 4, daysAgo: 212, text: 'Kopi enak, tempat luas. Kadang berisik kalau ada rombongan.' },
  { author: 'Anisa Rahma', badge: null, rating: 3, daysAgo: 220, text: 'Standar coffee shop, harga standar, rasa lumayan.' },
];

const SIM_AUTHORS = [
  'Raka Mahendra', 'Salsabila Zahra', 'Fadli Ramadhan', 'Keisha Aurelia', 'Gilang Saputra', 'Nabila Husna',
  'Rizky Febrian', 'Aulia Rahman', 'Bayu Anggara', 'Clarissa Tan', 'Daffa Pratama', 'Elsa Novitasari',
  'Hafiz Akbar', 'Indira Paramitha', 'Jovan Alexander', 'Kinanti Ayu', 'Luthfi Hakim', 'Mutiara Sari',
];

const SIM_TEXTS: Array<{ rating: number; text: string }> = [
  { rating: 5, text: 'Baru pertama kali ke Gogs Coffee dan langsung suka! Kopi susu gula arennya enak banget, tempatnya cozy.' },
  { rating: 5, text: 'Nongkrong malam di sini selalu asik. WiFi kenceng, colokan banyak, baristanya ramah. Mantap!' },
  { rating: 4, text: 'Kopinya enak dan harga terjangkau. Cuma malam minggu agak ramai, antre sebentar di kasir.' },
  { rating: 5, text: 'Suasana estetik, lampunya hangat, musiknya santai. Rekomendasi buat nugas sampai larut malam.' },
  { rating: 3, text: 'Rasa kopi lumayan, tapi parkir motor agak sempit pas jam ramai.' },
  { rating: 2, text: 'Pesanan nunggu lama dan ruangan indoor panas, AC kurang dingin.' },
  { rating: 5, text: 'Pelayanan cepat dan ramah, matcha latte-nya creamy. Tempat bersih dan nyaman.' },
  { rating: 4, text: 'Tempat nongkrong yang pas buat anak muda Karang Tengah, kopi mantap, harga ramah kantong.' },
  { rating: 1, text: 'Kasirnya jutek dan minumannya hambar. Kecewa banget malam ini.' },
  { rating: 5, text: 'Buka sampai jam 2 pagi, cocok buat lembur tugas. Kopi enak, wifi stabil!' },
  { rating: 4, text: 'Croissant dan americano-nya enak. Sayangnya susah parkir mobil.' },
  { rating: 3, text: 'Biasa aja sih, harga standar, tempat agak berisik kalau weekend.' },
  { rating: 5, text: 'Staff ramah banget, suasana chill, live music akustiknya asik. Worth it!' },
];

export function getSeedReviews(now = new Date()): Array<RawReview & { published_at: string }> {
  return SEED.map((s, i) => {
    const date = new Date(now.getTime() - s.daysAgo * 86_400_000 - randInt(0, 6) * 3_600_000);
    return {
      review_id: `seed_${String(i + 1).padStart(3, '0')}`,
      author_name: s.author,
      author_badge: s.badge,
      author_photo: null,
      rating: s.rating,
      review_text: s.text,
      relative_time: dateToRelative(date, now),
      owner_reply: null,
      published_at: date.toISOString(),
    };
  });
}

export function generateSimulatedReview(): RawReview {
  const t = pick(SIM_TEXTS);
  const guide = Math.random() < 0.4;
  return {
    review_id: `sim_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    author_name: pick(SIM_AUTHORS),
    author_badge: guide ? `Local Guide · ${randInt(5, 120)} ulasan` : `${randInt(1, 9)} ulasan`,
    author_photo: null,
    rating: t.rating,
    review_text: t.text,
    relative_time: 'Baru saja',
    owner_reply: null,
  };
}
