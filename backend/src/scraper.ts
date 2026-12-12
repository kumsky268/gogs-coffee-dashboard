/**
 * Scraper Google Maps gratis berbasis Playwright (tanpa API berbayar).
 * Alur: buka profil via CID → tangani consent → ambil ringkasan profil & jam ramai →
 * buka tab "Ulasan/Reviews" → "Urutkan/Sort" → "Terbaru/Newest" → scroll → ekstrak ulasan.
 */
import fs from 'fs';
import path from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { buildMapsUrl, config } from './config';
import type { PopularHour, RawReview, StarDistribution } from './types';
import { reviewHash, sleep } from './utils';

export interface ScrapedProfile {
  name: string | null;
  address: string | null;
  rating: number | null;
  total_reviews: number | null;
  popular_times: PopularHour[] | null;
  star_distribution: StarDistribution | null;
  limited_view?: boolean;
}

export interface ScrapeResult {
  ok: boolean;
  blocked: boolean;
  url: string;
  finalUrl: string;
  reviews: RawReview[];
  profile: ScrapedProfile | null;
  message: string;
  durationMs: number;
  steps: string[];
}

export interface ScrapeOptions {
  cid: string;
  limit: number;
  headless?: boolean;
  timeoutMs?: number;
  log?: (msg: string) => void;
}

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const TAB_REVIEW_RE = /^(ulasan|reviews)\b/i;
const SORT_RE = /urutkan|sort/i;
const NEWEST_RE = /^(terbaru|newest)$/i;

async function clickIfVisible(page: Page, selector: string, timeout = 2500): Promise<boolean> {
  try {
    const loc = page.locator(selector).first();
    await loc.waitFor({ state: 'visible', timeout });
    await loc.click({ timeout });
    return true;
  } catch {
    return false;
  }
}

/** Tangani halaman/dialog consent Google (umum di wilayah EU, jarang di Indonesia). */
async function handleConsent(page: Page, log: (m: string) => void): Promise<void> {
  const isConsent = page.url().includes('consent.google');
  const candidates = [
    'button:has-text("Terima semua")',
    'button:has-text("Setujui semua")',
    'button:has-text("Accept all")',
    'button:has-text("I agree")',
    'button:has-text("Saya setuju")',
    'form[action*="consent"] button',
  ];
  for (const sel of candidates) {
    if (await clickIfVisible(page, sel, isConsent ? 4000 : 800)) {
      log(`Dialog consent ditangani (${sel})`);
      await page.waitForLoadState('domcontentloaded').catch(() => undefined);
      await sleep(1500);
      return;
    }
  }
}

async function extractProfile(page: Page): Promise<ScrapedProfile> {
  return page.evaluate(() => {
    const txt = (el: Element | null | undefined) => (el?.textContent || '').trim();
    const parseNum = (s: string) => {
      const digits = s.replace(/[^\d]/g, '');
      return digits ? parseInt(digits, 10) : null;
    };
    const name = txt(document.querySelector('h1.DUwDvf')) || txt(document.querySelector('h1')) || null;

    let rating: number | null = null;
    let total: number | null = null;
    const f7 = document.querySelector('div.F7nice');
    if (f7) {
      const rs = txt(f7.querySelector('span[aria-hidden="true"]'));
      const rv = parseFloat(rs.replace(',', '.'));
      if (!Number.isNaN(rv) && rv > 0 && rv <= 5) rating = rv;
      const totalEl = f7.querySelector('span[aria-label]');
      const label = totalEl?.getAttribute('aria-label') || txt(f7);
      const tm = label.match(/([\d.,]+)\s*(ulasan|reviews?)/i) || txt(f7).match(/\(([\d.,]+)\)/);
      if (tm) total = parseNum(tm[1]);
    }
    if (rating === null) {
      const rEl = Array.from(document.querySelectorAll('[role="img"][aria-label]')).find((e) =>
        /^[\d,.]+\s*(bintang|stars?)\s*$/i.test(e.getAttribute('aria-label') || '')
      );
      if (rEl) {
        const v = parseFloat((rEl.getAttribute('aria-label') || '').replace(',', '.'));
        if (!Number.isNaN(v)) rating = v;
      }
    }
    if (total === null) {
      const el = Array.from(document.querySelectorAll('[aria-label]')).find((e) =>
        /^[\d.,]+\s*(ulasan|reviews?)$/i.test((e.getAttribute('aria-label') || '').trim())
      );
      if (el) total = parseNum(el.getAttribute('aria-label') || '');
    }

    const addrBtn = document.querySelector('button[data-item-id="address"]');
    const address = addrBtn
      ? (addrBtn.getAttribute('aria-label') || txt(addrBtn)).replace(/^(alamat|address)\s*:\s*/i, '').trim()
      : null;

    // Jam ramai (Popular times): aria-label "Biasanya 45% sibuk pada pukul 19.00." / "45% busy at 7 PM."
    const buckets: Record<number, number[]> = {};
    for (const el of Array.from(document.querySelectorAll('[aria-label]'))) {
      const label = el.getAttribute('aria-label') || '';
      let m = label.match(/(\d+)\s*%\s*sibuk\s*pada\s*pukul\s*(\d{1,2})[.:](\d{2})/i);
      let hour: number | null = null;
      let pct: number | null = null;
      if (m) {
        pct = parseInt(m[1], 10);
        hour = parseInt(m[2], 10);
      } else {
        m = label.match(/(\d+)\s*%\s*busy\s*at\s*(\d{1,2})\s*(AM|PM)/i);
        if (m) {
          pct = parseInt(m[1], 10);
          hour = (parseInt(m[2], 10) % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0);
        }
      }
      if (hour !== null && pct !== null) (buckets[hour] ??= []).push(pct);
    }
    const hours = Object.keys(buckets).map(Number);
    const popular_times = hours.length
      ? hours
          .map((h) => ({
            hour: h,
            value: Math.round(buckets[h].reduce((a, b) => a + b, 0) / buckets[h].length),
          }))
          .sort((a, b) => a.hour - b.hour)
      : null;

    return { name, address, rating, total_reviews: total, popular_times, star_distribution: null };
  });
}

/** Ekstrak histogram distribusi bintang resmi (Bintang 5..1) & status tampilan terbatas di tab Ulasan. */
async function extractReviewSummaryFromTab(
  page: Page
): Promise<{ star_distribution: StarDistribution | null; limited_view: boolean }> {
  return page.evaluate(() => {
    const dist: Record<'1' | '2' | '3' | '4' | '5', number> = { '5': 0, '4': 0, '3': 0, '2': 0, '1': 0 };
    let matched = 0;
    const rows = Array.from(document.querySelectorAll('tr.BHOKXe[aria-label], tr[aria-label*="intang"], tr[aria-label*="star" i]'));
    for (const row of rows) {
      const label = row.getAttribute('aria-label') || '';
      // Contoh ID: "Bintang 5,128 ulasan" atau "Bintang 5, 1.234 ulasan"
      // Contoh EN: "5 stars, 128 reviews"
      const mId = label.match(/bintang\s*([1-5])\s*[,:]?\s*([\d.,]+)\s*ulasan/i);
      const mEn = label.match(/([1-5])\s*stars?\s*[,:]?\s*([\d.,]+)\s*reviews?/i);
      const m = mId || mEn;
      if (m) {
        const star = m[1] as '1' | '2' | '3' | '4' | '5';
        const cnt = parseInt(m[2].replace(/[^\d]/g, ''), 10);
        if (!Number.isNaN(cnt)) {
          dist[star] = cnt;
          matched++;
        }
      }
    }
    const bodyText = document.body?.innerText || '';
    const limited_view =
      /tampilan terbatas dari Google Maps|limited view of Google Maps/i.test(bodyText);
    return {
      star_distribution: matched >= 3 ? dist : null,
      limited_view,
    };
  });
}

/** Tutup popup ajakan login Google Maps jika muncul saat sesi anonim (tanpa melewati autentikasi). */
async function dismissLoginPromptIfOpen(page: Page, log: (m: string) => void): Promise<boolean> {
  const hasLoginDialog = await page
    .evaluate(() => {
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"]'));
      return dialogs.some((d) => /login untuk menikmati|sign in to enjoy/i.test(d.textContent || ''));
    })
    .catch(() => false);

  if (!hasLoginDialog) return false;

  const closeSelectors = [
    '[role="dialog"] button:has-text("Tutup")',
    '[role="dialog"] button:has-text("Close")',
    '[role="dialog"] button[aria-label*="Tutup" i]',
    '[role="dialog"] button[aria-label*="Close" i]',
  ];
  for (const sel of closeSelectors) {
    if (await clickIfVisible(page, sel, 1200)) {
      log('Dialog ajakan login ditutup (sesi publik/anonim).');
      await sleep(400);
      return true;
    }
  }
  await page.keyboard.press('Escape').catch(() => undefined);
  await sleep(400);
  return true;
}

async function openReviewsTab(page: Page, log: (m: string) => void): Promise<boolean> {
  // Tunggu sebentar bila tab bar masih dirender pada jaringan lambat
  await page.waitForSelector('[role="tab"]', { timeout: 6000 }).catch(() => undefined);

  // 1) Elemen berperan "tab" dengan teks/label Ulasan / Reviews
  const tabs = page.locator('[role="tab"]');
  const count = await tabs.count().catch(() => 0);
  for (let i = 0; i < count; i++) {
    const tab = tabs.nth(i);
    const label = ((await tab.getAttribute('aria-label').catch(() => '')) || '').trim();
    const text = ((await tab.innerText().catch(() => '')) || '').trim();
    if (TAB_REVIEW_RE.test(text) || /^(ulasan|reviews)\b/i.test(label) || /ulasan untuk|reviews for/i.test(label)) {
      await tab.click().catch(() => undefined);
      log(`Tab ulasan diklik ("${text || label}")`);
      return true;
    }
  }
  // 2) Fallback aman: HANYA tombol ringkasan jumlah ulasan (JANGAN klik "Tulis ulasan" / "Write a review"!)
  const fallbacks = [
    'button[jsaction*="reviewChart.moreReviews"]',
    'div.F7nice span[aria-label*="ulasan" i]',
    'div.F7nice span[aria-label*="reviews" i]',
  ];
  for (const sel of fallbacks) {
    if (await clickIfVisible(page, sel, 1500)) {
      log(`Tab ulasan dibuka via fallback (${sel})`);
      return true;
    }
  }
  return false;
}

async function sortByNewest(page: Page, log: (m: string) => void): Promise<boolean> {
  const sortSelectors = [
    'button[aria-label*="Urutkan" i]',
    'button[aria-label*="Sort" i]',
    'button[data-value="Urutkan"]',
    'button[data-value="Sort"]',
  ];
  let opened = false;
  for (const sel of sortSelectors) {
    if (await clickIfVisible(page, sel, 3000)) {
      opened = true;
      break;
    }
  }
  if (!opened) {
    const btn = page.getByRole('button', { name: SORT_RE }).first();
    opened = await btn
      .click({ timeout: 3000 })
      .then(() => true)
      .catch(() => false);
  }
  if (!opened) {
    log('Tombol Urutkan/Sort tidak ditemukan — memakai urutan default (Paling relevan).');
    return false;
  }
  await sleep(800);
  const items = page.locator('[role="menuitemradio"], [role="menuitem"], div.fxNQSd');
  const n = await items.count().catch(() => 0);
  for (let i = 0; i < n; i++) {
    const it = items.nth(i);
    const t = ((await it.innerText().catch(() => '')) || '').trim();
    if (NEWEST_RE.test(t)) {
      await it.click().catch(() => undefined);
      log(`Urutan diubah ke "${t}"`);
      await sleep(2000);
      return true;
    }
  }
  log('Opsi Terbaru/Newest tidak tersedia (mode tampilan terbatas tanpa login Google).');
  const closed = await dismissLoginPromptIfOpen(page, log);
  if (!closed) await page.keyboard.press('Escape').catch(() => undefined);
  return false;
}

/** Scroll panel ulasan sampai jumlah ulasan memenuhi target atau seluruh ulasan tempat telah termuat. */
async function scrollReviews(page: Page, limit: number, log: (m: string) => void): Promise<number> {
  let last = 0;
  let stagnant = 0;
  let lastLoggedMilestone = 0;
  const maxSteps = Math.max(90, Math.ceil(limit / 2));

  for (let i = 0; i < maxSteps; i++) {
    const nudge = stagnant >= 2;
    const count = await page.evaluate((doNudge: boolean) => {
      const cards = Array.from(document.querySelectorAll<HTMLElement>('div[data-review-id]'));
      const ids = new Set(cards.map((e) => e.getAttribute('data-review-id')).filter(Boolean));
      const first = cards[0];
      let el: HTMLElement | null = (first?.parentElement as HTMLElement) || null;
      while (el) {
        const st = getComputedStyle(el);
        if (el.scrollHeight > el.clientHeight + 20 && /(auto|scroll)/.test(st.overflowY)) break;
        el = el.parentElement;
      }
      const scroller =
        el || (document.querySelector('div.m6QErb.DxyBCb.kA9KIf.dS8AEf') as HTMLElement | null);
      if (scroller) {
        if (doNudge) {
          scroller.scrollTop = Math.max(0, scroller.scrollHeight - 650);
        }
        scroller.scrollTop = scroller.scrollHeight;
      }
      const lastCard = cards[cards.length - 1];
      lastCard?.scrollIntoView({ block: 'end' });
      return ids.size;
    }, nudge);

    if (count - lastLoggedMilestone >= 25) {
      lastLoggedMilestone = count;
      log(`Memuat ulasan... (${count} ulasan terbaca)`);
    }

    if (count >= limit) {
      last = count;
      break;
    }
    if (count === last) {
      stagnant++;
      if (stagnant >= 7) break;
    } else {
      stagnant = 0;
    }
    last = count;
    await sleep(1100 + Math.random() * 450);
  }
  log(`Scroll selesai, ${last} ulasan termuat di panel.`);
  return last;
}

async function expandAll(page: Page): Promise<void> {
  await page
    .evaluate(() => {
      const btns = Array.from(
        document.querySelectorAll<HTMLButtonElement>(
          'button.w8nwRe, button[aria-label="Lihat lainnya"], button[aria-label="See more"], button[aria-expanded="false"][jsaction*="review.expandReview"]'
        )
      );
      btns.forEach((b) => {
        try {
          b.click();
        } catch {
          /* abaikan */
        }
      });
    })
    .catch(() => undefined);
  await sleep(600);
}

interface ExtractedReview {
  id: string | null;
  author: string;
  badge: string | null;
  photo: string | null;
  rating: number;
  text: string;
  time: string;
  reply: string | null;
}

async function extractReviews(page: Page): Promise<ExtractedReview[]> {
  return page.evaluate(() => {
    const txt = (el: Element | null | undefined) => (el?.textContent || '').replace(/\s+/g, ' ').trim();
    const all = Array.from(document.querySelectorAll<HTMLElement>('div[data-review-id]'));
    // Ambil elemen terluar untuk tiap review-id (elemen anak juga punya atribut yang sama)
    const outer = all.filter((el) => {
      const id = el.getAttribute('data-review-id');
      const parent = el.parentElement?.closest(`div[data-review-id="${id}"]`);
      return !parent;
    });
    const seen = new Set<string>();
    const out: ExtractedReview[] = [];
    for (const n of outer) {
      const id = n.getAttribute('data-review-id');
      if (id && seen.has(id)) continue;
      if (id) seen.add(id);

      const author =
        txt(n.querySelector('.d4r55')) ||
        (n.getAttribute('aria-label') || '').trim() ||
        txt(n.querySelector('button[data-href*="contrib"] div')) ||
        'Pengguna Google';
      const badge = txt(n.querySelector('.RfnDt')) || null;
      const img = n.querySelector<HTMLImageElement>('img.NBa7we, button[data-href*="contrib"] img');
      const photo = img?.src || null;

      let rating = 0;
      const starEl =
        n.querySelector('span.kvMYJc[role="img"]') ||
        n.querySelector('span[role="img"][aria-label*="bintang" i]') ||
        n.querySelector('span[role="img"][aria-label*="star" i]');
      const starLabel = starEl?.getAttribute('aria-label') || '';
      const sm = starLabel.match(/(\d)/);
      if (sm) rating = parseInt(sm[1], 10);
      if (!rating) {
        const alt = txt(n.querySelector('.fzvQIb')); // format "4/5"
        const am = alt.match(/(\d)\s*\/\s*5/);
        if (am) rating = parseInt(am[1], 10);
      }
      if (!rating && starEl) rating = starEl.querySelectorAll('.hCCjke.NhBTye, .elGi1d').length;

      const replyEl = n.querySelector('.CDe7pd');
      const textEls = Array.from(n.querySelectorAll('.MyEned span.wiI7pd, span.wiI7pd')).filter(
        (e) => !replyEl || !replyEl.contains(e)
      );
      const text = txt(textEls[0]);
      const reply = replyEl ? txt(replyEl.querySelector('.wiI7pd')) || null : null;
      const time = txt(n.querySelector('span.rsqaWe')) || txt(n.querySelector('.xRkPPb')).replace(/\s*(di|on)\s+Google.*$/i, '');

      out.push({ id, author, badge, photo, rating, text, time, reply });
    }
    return out;
  });
}

async function saveDebug(page: Page | null, name: string): Promise<void> {
  if (!page) return;
  try {
    fs.mkdirSync(config.debugDir, { recursive: true });
    await page.screenshot({ path: path.join(config.debugDir, name), fullPage: false });
  } catch {
    /* abaikan */
  }
}

async function runScrape(opts: ScrapeOptions, steps: string[]): Promise<Omit<ScrapeResult, 'durationMs' | 'steps'>> {
  const log = (m: string) => {
    steps.push(m);
    opts.log?.(m);
  };
  const url = buildMapsUrl(opts.cid);
  let browser: Browser | null = null;
  let page: Page | null = null;
  try {
    log(`Membuka ${url}`);
    browser = await chromium.launch({
      headless: opts.headless ?? config.headless,
      args: ['--lang=id-ID', '--no-first-run', '--no-default-browser-check'],
    });
    const context = await browser.newContext({
      locale: 'id-ID',
      timezoneId: 'Asia/Jakarta',
      userAgent: USER_AGENT,
      viewport: { width: 1366, height: 900 },
      extraHTTPHeaders: { 'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.7,en;q=0.6' },
    });

    // Shim helper "__name" yang disisipkan esbuild/tsx ke fungsi di dalam page.evaluate saat mode dev.
    await context.addInitScript({ content: 'globalThis.__name = globalThis.__name || ((fn) => fn);' });
    page = await context.newPage();

    // Navigasi tahan jaringan lambat (timeout 90 detik + 1x retry otomatis jika koneksi sempat putus)
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90_000 });
    } catch (navErr) {
      log(`Navigasi pertama lambat (${(navErr as Error).message.split('\n')[0]}), mencoba ulang...`);
      await page.goto(url, { waitUntil: 'commit', timeout: 90_000 });
      await sleep(4000);
    }
    await handleConsent(page, log);

    if (/\/sorry\/|recaptcha/i.test(page.url())) {
      await saveDebug(page, 'debug-captcha.png');
      return { ok: false, blocked: true, url, finalUrl: page.url(), reviews: [], profile: null, message: 'Google menampilkan CAPTCHA / halaman "unusual traffic". Coba lagi nanti atau gunakan Simulasi Ulasan.' };
    }

    await page.waitForSelector('h1', { timeout: 30_000 });
    await sleep(2500);
    const profile = await extractProfile(page);
    log(
      `Profil: ${profile.name ?? '-'} • rating ${profile.rating ?? '-'} • ${profile.total_reviews ?? '-'} ulasan • jam ramai: ${profile.popular_times?.length ?? 0} titik`
    );

    const tabOk = await openReviewsTab(page, log);
    if (!tabOk) log('Tab Ulasan tidak ditemukan, mencoba membaca ulasan yang tampil di halaman.');
    await page.waitForSelector('div[data-review-id]', { timeout: 20_000 }).catch(() => undefined);
    await sleep(1500);

    const tabSummary = await extractReviewSummaryFromTab(page);
    if (tabSummary.star_distribution) {
      profile.star_distribution = tabSummary.star_distribution;
      log(`Distribusi bintang resmi: 5★=${tabSummary.star_distribution['5']}, 4★=${tabSummary.star_distribution['4']}, 3★=${tabSummary.star_distribution['3']}, 2★=${tabSummary.star_distribution['2']}, 1★=${tabSummary.star_distribution['1']}`);
    }
    profile.limited_view = tabSummary.limited_view;

    await sortByNewest(page, log);
    await dismissLoginPromptIfOpen(page, log);
    await page.waitForSelector('div[data-review-id]', { timeout: 15_000 }).catch(() => undefined);

    await scrollReviews(page, opts.limit, log);
    await expandAll(page);
    const extracted = await extractReviews(page);
    log(`Ekstraksi DOM: ${extracted.length} elemen ulasan.`);

    const reviews: RawReview[] = extracted
      .filter((e) => e.rating >= 1 && e.rating <= 5)
      .slice(0, opts.limit)
      .map((e) => ({
        review_id: e.id ? `gm_${e.id}` : reviewHash(e.author, e.rating, e.text),
        author_name: e.author,
        author_badge: e.badge,
        author_photo: e.photo,
        rating: e.rating,
        review_text: e.text,
        relative_time: e.time || 'Baru saja',
        owner_reply: e.reply,
      }));

    if (!reviews.length) {
      await saveDebug(page, 'debug-last-scrape.png');
      return {
        ok: false,
        blocked: false,
        url,
        finalUrl: page.url(),
        reviews,
        profile,
        message: 'Halaman terbuka tetapi tidak ada ulasan yang terbaca (kemungkinan selector berubah / tampilan terbatas). Screenshot disimpan di backend/data/debug-last-scrape.png',
      };
    }
    const limitedNote = profile.limited_view
      ? ' (tampilan publik terbatas Google Maps tanpa login)'
      : '';
    return {
      ok: true,
      blocked: false,
      url,
      finalUrl: page.url(),
      reviews,
      profile,
      message: `${reviews.length} ulasan publik berhasil ditarik${limitedNote}.`,
    };
  } catch (err) {
    await saveDebug(page, 'debug-last-scrape.png');
    return {
      ok: false,
      blocked: false,
      url,
      finalUrl: page?.url() ?? url,
      reviews: [],
      profile: null,
      message: `Scraping gagal: ${(err as Error).message.split('\n')[0]}`,
    };
  } finally {
    await browser?.close().catch(() => undefined);
  }
}

export async function scrapeGoogleMaps(opts: ScrapeOptions): Promise<ScrapeResult> {
  const started = Date.now();
  const steps: string[] = [];
  const timeoutMs = opts.timeoutMs ?? (opts.limit > 60 ? 240_000 : 150_000);
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<Omit<ScrapeResult, 'durationMs' | 'steps'>>((resolve) => {
    timer = setTimeout(
      () =>
        resolve({
          ok: false,
          blocked: false,
          url: buildMapsUrl(opts.cid),
          finalUrl: '',
          reviews: [],
          profile: null,
          message: `Scraping melebihi batas waktu ${Math.round(timeoutMs / 1000)} detik.`,
        }),
      timeoutMs
    );
  });
  const result = await Promise.race([runScrape(opts, steps), timeout]);
  if (timer) clearTimeout(timer);
  return { ...result, durationMs: Date.now() - started, steps };
}
