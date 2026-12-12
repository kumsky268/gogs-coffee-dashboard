/**
 * Skrip CLI untuk login akun Google satu kali ke profil browser scraper,
 * lalu otomatis langsung menjalankan Full Scrape seluruh ulasan Gogs Coffee.
 * Jalankan: npm.cmd run scrape:login
 */
import { getGoogleAuthStatus, openGoogleLoginWindow } from './browser-auth';
import { getSettings } from './config';
import { countReviews } from './db';
import { runSync } from './scheduler';

const { cid } = getSettings();
console.log('\n============================================================');
console.log('  Gogs Coffee — Setup Sesi Login Google untuk Full Scraper');
console.log('============================================================');
console.log('1. Jendela browser akan terbuka ke halaman Login Google.');
console.log('2. Silakan login dengan akun Google Anda.');
console.log('3. Setelah diarahkan ke Google Maps Gogs Coffee, TUTUP jendela browser tersebut.');
console.log('4. Scraper akan otomatis menarik seluruh 155+ ulasan ke SQLite!\n');

const res = openGoogleLoginWindow(cid, async () => {
  console.log('\n[LOGIN SELESAI] Jendela browser ditutup. Memulai Full Sync seluruh ulasan...');
  const syncRes = await runSync('manual', true);
  console.log(`\nStatus : ${syncRes.log.status.toUpperCase()}`);
  console.log(`Pesan  : ${syncRes.log.message}`);
  console.log(`Total ulasan di SQLite sekarang: ${countReviews(cid)} ulasan.`);
  process.exit(0);
});

console.log(res.message);
if (!res.ok) {
  console.error('Status profil:', getGoogleAuthStatus());
  process.exit(1);
}
