import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Coffee, MapPin, ShieldCheck, Star, UserCheck } from 'lucide-react';
import { fetchQrWelcomeInfo, recordQrScanApi, submitQrCheckinApi } from '../api';
import { BotanicalSprig, GogsBadgeLogo } from './BrandDecor';

const SESSION_SCAN_KEY = 'gogs_coffee_qr_scan_session';

export const QrWelcomePage: React.FC = () => {
  const [scanId, setScanId] = useState<number | null>(null);
  const [visitorName, setVisitorName] = useState('');
  const [targetMapsUrl, setTargetMapsUrl] = useState(
    'https://search.google.com/local/writereview?placeid=ChIJrXvqvbb5aS4RRqgkjfBURc0'
  );
  const [businessName, setBusinessName] = useState('Gogs Coffee');
  const [instagram, setInstagram] = useState('@gogs.coffee');
  const [shortLocation, setShortLocation] = useState('Karang Tengah, Kota Tangerang');
  const [overallRating, setOverallRating] = useState<number>(4.7);
  const [totalReviews, setTotalReviews] = useState<number>(156);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const info = await fetchQrWelcomeInfo();
        if (!active) return;
        setTargetMapsUrl(info.targetMapsUrl);
        setBusinessName(info.business.name);
        setInstagram(info.business.instagram || '@gogs.coffee');
        setShortLocation(info.business.shortLocation || 'Karang Tengah, Kota Tangerang');
        if (info.overallRating) setOverallRating(info.overallRating);
        if (info.totalReviews) setTotalReviews(info.totalReviews);
      } catch {
        /* fallback default tetap jalan */
      }

      // Cegah pencatatan scan ganda jika pengunjung me-refresh halaman dalam rentang 10 menit
      try {
        const cachedRaw = sessionStorage.getItem(SESSION_SCAN_KEY);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw) as { id: number; ts: number };
          if (cached.id && Date.now() - cached.ts < 10 * 60_000) {
            if (active) setScanId(cached.id);
            return;
          }
        }
      } catch {
        /* abaikan */
      }

      try {
        const res = await recordQrScanApi();
        if (!active) return;
        setScanId(res.scan.id);
        if (res.targetMapsUrl) setTargetMapsUrl(res.targetMapsUrl);
        try {
          sessionStorage.setItem(
            SESSION_SCAN_KEY,
            JSON.stringify({ id: res.scan.id, ts: Date.now() })
          );
        } catch {
          /* abaikan */
        }
      } catch {
        /* tetap izinkan lanjut ke Google Maps meski offline sesaat */
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);

    let destination = targetMapsUrl;
    try {
      const res = await Promise.race([
        submitQrCheckinApi({
          scanId,
          visitorName: visitorName.trim() || null,
        }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200)),
      ]);
      if (res?.targetMapsUrl) destination = res.targetMapsUrl;
    } catch {
      /* tetap lanjut ke Google Maps */
    }

    window.location.href = destination;
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4 py-6 text-espresso">
      <div className="poster-grid-bg relative w-full max-w-[430px] overflow-hidden rounded-[28px] border border-cream-border bg-[#FCEEE2] px-6 py-8 shadow-poster">
        {/* Ornamen Wave Maroon Atas */}
        <svg
          viewBox="0 0 460 105"
          className="pointer-events-none absolute inset-x-0 top-0 w-full"
          aria-hidden="true"
        >
          <path d="M0 0 H165 C172 45, 120 62, 88 38 C55 14, 34 62, 0 74 Z" fill="#7A1C1C" />
          <path
            d="M0 86 C44 68, 62 22, 98 48 C134 74, 180 48, 184 0"
            fill="none"
            stroke="#C88A5B"
            strokeWidth="1.6"
          />
          <path d="M460 0 H295 C288 45, 340 62, 372 38 C405 14, 426 62, 460 74 Z" fill="#7A1C1C" />
          <path
            d="M460 86 C416 68, 398 22, 362 48 C326 74, 280 48, 276 0"
            fill="none"
            stroke="#C88A5B"
            strokeWidth="1.6"
          />
        </svg>

        {/* Ornamen Botanical */}
        <div className="pointer-events-none absolute -left-3 top-[46%] w-14 opacity-80">
          <BotanicalSprig className="h-auto w-full" />
        </div>
        <div className="pointer-events-none absolute -right-3 top-[46%] w-14 opacity-80">
          <BotanicalSprig flip className="h-auto w-full" />
        </div>

        {/* Konten Utama */}
        <div className="relative z-10 flex flex-col items-center text-center">
          <GogsBadgeLogo className="w-28" />

          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-cream-border bg-white/90 px-3 py-1 text-[11px] font-bold text-espresso shadow-sm">
            <Star className="h-3.5 w-3.5 fill-caramel-gold text-caramel-gold" />
            <span>{overallRating.toFixed(1)} / 5.0</span>
            <span className="text-espresso-muted">• {totalReviews} Ulasan</span>
            <span className="text-espresso-muted">•</span>
            <MapPin className="h-3 w-3 text-maroon" />
            <span className="truncate">{shortLocation}</span>
          </div>

          <h1 className="mt-4 text-xl font-extrabold leading-snug text-maroon">
            Terima Kasih Sudah Mampir ke {businessName}!
          </h1>
          <p className="mt-1.5 text-xs font-medium leading-relaxed text-espresso/85">
            Suka dengan suasana &amp; kopi kami? Satu ulasan singkat Anda di Google Maps sangat berarti untuk menjaga kualitas pelayanan kami.
          </p>

          {/* Kartu Form Check-in Singkat */}
          <form
            onSubmit={handleContinue}
            className="mt-5 w-full rounded-2xl border border-cream-border bg-white p-4 text-left shadow-md"
          >
            <div className="flex items-center justify-between">
              <label
                htmlFor="visitor-name"
                className="flex items-center gap-1.5 text-xs font-extrabold text-espresso"
              >
                <UserCheck className="h-4 w-4 text-maroon" />
                <span>Nama Akun Google Anda</span>
              </label>
              <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-espresso-muted">
                Opsional
              </span>
            </div>

            <input
              id="visitor-name"
              type="text"
              maxLength={80}
              value={visitorName}
              onChange={(e) => setVisitorName(e.target.value)}
              placeholder="Contoh: Budi Santoso (boleh dikosongkan)"
              className="mt-2 w-full rounded-xl border border-cream-border bg-cream/50 px-3.5 py-2.5 text-xs font-semibold text-espresso placeholder:font-normal placeholder:text-espresso-muted/75 focus:border-maroon focus:bg-white focus:outline-none"
            />

            <div className="mt-2 flex items-start gap-1.5 rounded-xl bg-sentiment-posBg/70 px-2.5 py-2 text-[11px] leading-snug text-sentiment-pos">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {visitorName.trim() ? (
                  <>
                    Ulasan atas nama <strong>{visitorName.trim()}</strong> akan otomatis ditandai sebagai{' '}
                    <strong>Pengunjung Terverifikasi QR</strong>.
                  </>
                ) : (
                  <>
                    Isi nama sesuai akun Google agar mendapat badge <strong>Pengunjung Terverifikasi</strong>, atau langsung tekan tombol di bawah.
                  </>
                )}
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-maroon px-4 py-3 text-xs font-extrabold text-white shadow-md transition hover:bg-maroon-dark active:scale-[0.99] disabled:opacity-70"
            >
              <span>{submitting ? 'Membuka Google Maps...' : 'Lanjut Tulis Ulasan di Google Maps'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Indikator Scan Tercatat */}
          <div className="mt-4 flex items-center gap-1.5 text-[11px] font-semibold text-maroon/90">
            <CheckCircle2 className="h-3.5 w-3.5 text-sentiment-pos" />
            <span>Kunjungan QR tercatat resmi • {instagram}</span>
          </div>

          <div className="mt-1 flex items-center gap-1 text-[10.5px] text-espresso-muted">
            <Coffee className="h-3 w-3 text-caramel" />
            <span>Selasa–Minggu • 17.00 – 02.00 WIB</span>
          </div>
        </div>
      </div>
    </div>
  );
};
