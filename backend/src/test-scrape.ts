/**
 * Tes scraping langsung ke CID Google Maps (tanpa menyimpan ke database).
 * Jalankan: npm run scrape:test   (opsional: npm run scrape:test -- 30  → jumlah ulasan)
 */
import { buildMapsUrl, getSettings } from './config';
import { scrapeGoogleMaps } from './scraper';
import { analyzeReview } from './sentiment';

async function main() {
  const { cid } = getSettings();
  const limit = parseInt(process.argv[2] ?? '20', 10) || 20;
  const headless = process.argv.includes('--headed') ? false : undefined;
  console.log(`\n[TES SCRAPER] CID ${cid}\nURL: ${buildMapsUrl(cid)}\nTarget: ${limit} ulasan terbaru\n`);
  const res = await scrapeGoogleMaps({ cid, limit, headless, log: (m) => console.log('  •', m) });
  console.log(`\nStatus : ${res.ok ? 'BERHASIL' : 'GAGAL'}${res.blocked ? ' (CAPTCHA)' : ''}`);
  console.log(`Pesan  : ${res.message}`);
  console.log(`Durasi : ${(res.durationMs / 1000).toFixed(1)} detik`);
  console.log(`URL akhir: ${res.finalUrl}`);
  if (res.profile) console.log('Profil :', JSON.stringify(res.profile));
  console.log('');
  res.reviews.slice(0, 50).forEach((r, i) => {
    const s = analyzeReview(r.review_text, r.rating);
    console.log(
      `${String(i + 1).padStart(2, '0')}. [${r.rating}★] ${r.author_name}${r.author_badge ? ` (${r.author_badge})` : ''} — ${r.relative_time} — ${s.sentiment.toUpperCase()} (${s.score})`
    );
    if (r.review_text) console.log(`    "${r.review_text.slice(0, 160)}${r.review_text.length > 160 ? '…' : ''}"`);
    if (s.keywords.length) console.log(`    kata kunci: ${s.keywords.map((k) => `${k.term}(${k.sentiment[0]})`).join(', ')}`);
  });
  process.exit(res.ok ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
