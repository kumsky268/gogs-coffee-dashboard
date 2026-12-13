import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Printer,
  QrCode,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { buildSmartQrEntryUrl, formatRelativeSync } from '../api';
import type { QrStats, SettingsPayload } from '../types';
import { BotanicalSprig, GogsBadgeLogo } from './BrandDecor';

interface PosterQrViewProps {
  settings: SettingsPayload;
  qrStats: QrStats;
  onUpdateQrUrl: (qrUrl: string) => Promise<void>;
  onClearQrScans: () => Promise<void>;
  isAdmin?: boolean;
}

export const PosterQrView: React.FC<PosterQrViewProps> = ({
  settings,
  qrStats,
  onUpdateQrUrl,
  onClearQrScans,
  isAdmin = true,
}) => {
  const qrCanvasWrapRef = useRef<HTMLDivElement>(null);
  const [qrInput, setQrInput] = useState(settings.qrUrl);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [clearing, setClearing] = useState(false);

  // 1 Jenis QR Terpadu: mengarah ke Halaman Sapaan (/qr) yang otomatis mencatat scan & langsung membuka form Tulis Ulasan (writereview?placeid=...)
  const smartQrEntryUrl = buildSmartQrEntryUrl(settings);
  const finalMapsDestination = qrInput.trim() || settings.qrTargetUrl;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(smartQrEntryUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClearScans = async () => {
    setClearing(true);
    try {
      await onClearQrScans();
    } finally {
      setClearing(false);
    }
  };

  const handleSaveUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateQrUrl(qrInput.trim());
    } finally {
      setSaving(false);
    }
  };

  /**
   * Render Poster QR Gogs Coffee beresolusi tinggi (1200x1700 px) ke PNG menggunakan HTML5 Canvas
   * + QRCodeCanvas dari qrcode.react (100% lokal, bebas error CORS font eksternal, siap cetak tajam).
   */
  const handleDownloadPng = () => {
    setDownloading(true);
    try {
      const W = 1200;
      const H = 1700;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // 1. Latar Warm Cream + Grid halus khas poster
      ctx.fillStyle = '#FCEEE2';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(217, 155, 82, 0.18)';
      ctx.lineWidth = 2;
      const step = 150;
      for (let x = 90; x < W; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      for (let y = 90; y < H; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }

      // 2. Ornamen Wave Maroon di 4 Sudut + Garis Aksen Caramel
      ctx.fillStyle = '#7A1C1C';
      // Kiri atas
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(430, 0);
      ctx.bezierCurveTo(445, 115, 315, 160, 230, 95);
      ctx.bezierCurveTo(145, 35, 85, 165, 0, 195);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#C88A5B';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 225);
      ctx.bezierCurveTo(115, 175, 165, 55, 260, 125);
      ctx.bezierCurveTo(350, 190, 470, 125, 480, 0);
      ctx.stroke();

      // Kanan atas
      ctx.fillStyle = '#7A1C1C';
      ctx.beginPath();
      ctx.moveTo(W, 0);
      ctx.lineTo(W - 430, 0);
      ctx.bezierCurveTo(W - 445, 115, W - 315, 160, W - 230, 95);
      ctx.bezierCurveTo(W - 145, 35, W - 85, 165, W, 195);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(W, 225);
      ctx.bezierCurveTo(W - 115, 175, W - 165, 55, W - 260, 125);
      ctx.bezierCurveTo(W - 350, 190, W - 470, 125, W - 480, 0);
      ctx.stroke();

      // Kiri bawah
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, H - 360);
      ctx.bezierCurveTo(65, H - 340, 45, H - 175, 130, H - 185);
      ctx.bezierCurveTo(225, H - 195, 225, H - 90, 345, H - 70);
      ctx.bezierCurveTo(420, H - 55, 465, H - 20, 485, H);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#E5B98C';
      ctx.beginPath();
      ctx.moveTo(0, H - 135);
      ctx.bezierCurveTo(135, H - 130, 160, H - 240, 235, H - 210);
      ctx.bezierCurveTo(300, H - 180, 265, H - 55, 395, H);
      ctx.stroke();

      // Kanan bawah
      ctx.fillStyle = '#7A1C1C';
      ctx.beginPath();
      ctx.moveTo(W, H);
      ctx.lineTo(W, H - 360);
      ctx.bezierCurveTo(W - 65, H - 340, W - 45, H - 175, W - 130, H - 185);
      ctx.bezierCurveTo(W - 225, H - 195, W - 225, H - 90, W - 345, H - 70);
      ctx.bezierCurveTo(W - 420, H - 55, W - 465, H - 20, W - 485, H);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(W, H - 135);
      ctx.bezierCurveTo(W - 135, H - 130, W - 160, H - 240, W - 235, H - 210);
      ctx.bezierCurveTo(W - 300, H - 180, W - 265, H - 55, W - 395, H);
      ctx.stroke();

      // Titik-titik organik terracotta di bawah
      ctx.fillStyle = '#C87D55';
      const dotClusters = [
        [340, H - 110], [368, H - 132], [396, H - 115], [422, H - 142], [450, H - 118],
        [380, H - 86], [412, H - 94], [444, H - 82], [472, H - 102],
        [W - 340, H - 110], [W - 368, H - 132], [W - 396, H - 115], [W - 422, H - 142], [W - 450, H - 118],
        [W - 380, H - 86], [W - 412, H - 94], [W - 444, H - 82], [W - 472, H - 102],
      ];
      for (const [dx, dy] of dotClusters) {
        ctx.beginPath();
        ctx.ellipse(dx, dy, 6, 9, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Daun Botanical Kiri & Kanan
      const drawSprig = (ox: number, oy: number, dir: 1 | -1) => {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.scale(dir, 1);
        ctx.strokeStyle = '#7A1C1C';
        ctx.fillStyle = '#7A1C1C';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 260);
        ctx.quadraticCurveTo(45, 150, 82, 10);
        ctx.stroke();

        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(15, 225);
        ctx.quadraticCurveTo(90, 190, 155, 130);
        ctx.stroke();

        const leaves: Array<[number, number, number]> = [
          [80, 6, 0.2], [54, 48, -0.6], [94, 62, 0.7], [40, 96, -0.6], [80, 110, 0.7],
          [26, 145, -0.6], [64, 156, 0.7], [156, 126, 0.9], [116, 146, 0.2], [132, 174, 1.3],
          [86, 172, 0.2], [104, 200, 1.3],
        ];
        for (const [lx, ly, rot] of leaves) {
          ctx.beginPath();
          ctx.ellipse(lx, ly, 10, 23, rot, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      };
      drawSprig(0, 790, 1);
      drawSprig(W, 790, -1);

      // 4. Badge Vintage Hitam GOGS COFFEE di Atas
      const bx = W / 2;
      const by = 148;
      ctx.fillStyle = '#12100E';
      ctx.beginPath();
      ctx.arc(bx, by, 92, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#F5EDE3';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(bx, by, 84, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#12100E';
      ctx.fillRect(bx - 150, by - 48, 300, 96);
      ctx.strokeStyle = '#F5EDE3';
      ctx.strokeRect(bx - 142, by - 41, 284, 82);

      ctx.fillStyle = '#F5EDE3';
      ctx.textAlign = 'center';
      ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('PREMIUM QUALITY', bx, by - 56);
      ctx.fillText('FRESH ROASTED', bx, by + 66);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 34px Georgia, serif';
      ctx.fillText('GOGS COFFEE', bx, by + 11);

      // 5. Judul & Subjudul Poster
      ctx.fillStyle = '#7A1C1C';
      ctx.font = '800 54px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Suka Dengan Suasana & Kopi Kami?', W / 2, 338);

      ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Bantu kami menjaga kualitas pelayanan dengan', W / 2, 412);
      ctx.fillText('memberikan ulasan singkat di Google Maps!', W / 2, 456);

      // 6. Kartu Putih Tengah + Bracket Sudut Maroon + QR Code
      const cardSize = 710;
      const cx = (W - cardSize) / 2;
      const cy = 510;
      const r = 56;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(cx, cy, cardSize, cardSize, r);
      ctx.fill();

      // 4 Bracket L Maroon
      ctx.strokeStyle = '#7A1C1C';
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const pad = 62;
      const arm = 185;
      // kiri-atas
      ctx.beginPath();
      ctx.moveTo(cx + pad, cy + pad + arm);
      ctx.lineTo(cx + pad, cy + pad);
      ctx.lineTo(cx + pad + arm, cy + pad);
      ctx.stroke();
      // kanan-atas
      ctx.beginPath();
      ctx.moveTo(cx + cardSize - pad - arm, cy + pad);
      ctx.lineTo(cx + cardSize - pad, cy + pad);
      ctx.lineTo(cx + cardSize - pad, cy + pad + arm);
      ctx.stroke();
      // kiri-bawah
      ctx.beginPath();
      ctx.moveTo(cx + pad, cy + cardSize - pad - arm);
      ctx.lineTo(cx + pad, cy + cardSize - pad);
      ctx.lineTo(cx + pad + arm, cy + cardSize - pad);
      ctx.stroke();
      // kanan-bawah
      ctx.beginPath();
      ctx.moveTo(cx + cardSize - pad - arm, cy + cardSize - pad);
      ctx.lineTo(cx + cardSize - pad, cy + cardSize - pad);
      ctx.lineTo(cx + cardSize - pad, cy + cardSize - pad - arm);
      ctx.stroke();

      // Salin QR Code dari QRCodeCanvas tersembunyi
      const qrCanvas = qrCanvasWrapRef.current?.querySelector('canvas');
      if (qrCanvas) {
        const qrDrawSize = 530;
        ctx.drawImage(
          qrCanvas,
          cx + (cardSize - qrDrawSize) / 2,
          cy + (cardSize - qrDrawSize) / 2,
          qrDrawSize,
          qrDrawSize
        );
      }

      // 7. Footer CTA & @gogs.coffee
      ctx.fillStyle = '#7A1C1C';
      ctx.font = '800 46px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Satu Ulasan', W / 2, 1318);
      ctx.fillText('Sangat Berarti Bagi Kami', W / 2, 1384);

      ctx.font = '500 44px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(settings.business.instagram || '@gogs.coffee', W / 2, 1482);

      // Trigger unduhan file PNG
      const link = document.createElement('a');
      link.download = 'poster-qr-ulasan-gogs-coffee.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Canvas QR tersembunyi beresolusi tinggi untuk ekspor PNG */}
      <div ref={qrCanvasWrapRef} className="hidden" aria-hidden="true">
        <QRCodeCanvas value={smartQrEntryUrl} size={800} level="M" marginSize={1} />
      </div>

      {/* Kolom Kiri (7/12): Preview Poster QR Gogs Coffee (Siap Cetak) */}
      <div className="print-poster-wrapper flex flex-col items-center xl:col-span-7">
        <div
          className="print-poster-card poster-grid-bg relative flex w-full max-w-[460px] flex-col items-center justify-between overflow-hidden rounded-[28px] border border-cream-border px-7 py-8 text-center shadow-poster"
          style={{ aspectRatio: '1 / 1.414' }}
        >
          {/* Ornamen Wave Maroon Sudut Kiri & Kanan Atas */}
          <svg
            viewBox="0 0 460 110"
            className="pointer-events-none absolute inset-x-0 top-0 w-full"
            aria-hidden="true"
          >
            <path
              d="M0 0 H165 C172 45, 120 62, 88 38 C55 14, 34 62, 0 74 Z"
              fill="#7A1C1C"
            />
            <path
              d="M0 86 C44 68, 62 22, 98 48 C134 74, 180 48, 184 0"
              fill="none"
              stroke="#C88A5B"
              strokeWidth="1.6"
            />
            <path
              d="M460 0 H295 C288 45, 340 62, 372 38 C405 14, 426 62, 460 74 Z"
              fill="#7A1C1C"
            />
            <path
              d="M460 86 C416 68, 398 22, 362 48 C326 74, 280 48, 276 0"
              fill="none"
              stroke="#C88A5B"
              strokeWidth="1.6"
            />
          </svg>

          {/* Ornamen Botanical Kiri & Kanan */}
          <div className="pointer-events-none absolute -left-2 top-[47%] w-16 opacity-95">
            <BotanicalSprig className="h-auto w-full" />
          </div>
          <div className="pointer-events-none absolute -right-2 top-[47%] w-16 opacity-95">
            <BotanicalSprig flip className="h-auto w-full" />
          </div>

          {/* Ornamen Wave Maroon + Titik Organik di Bawah */}
          <svg
            viewBox="0 0 460 140"
            className="pointer-events-none absolute inset-x-0 bottom-0 w-full"
            aria-hidden="true"
          >
            <path
              d="M0 140 V12 C25 20, 18 76, 50 72 C86 68, 86 106, 132 114 C160 120, 178 132, 186 140 Z"
              fill="#7A1C1C"
            />
            <path
              d="M0 90 C52 92, 62 52, 90 62 C116 74, 102 120, 152 140"
              fill="none"
              stroke="#E5B98C"
              strokeWidth="1.5"
            />
            <path
              d="M460 140 V12 C435 20, 442 76, 410 72 C374 68, 374 106, 328 114 C300 120, 282 132, 274 140 Z"
              fill="#7A1C1C"
            />
            <path
              d="M460 90 C408 92, 398 52, 370 62 C344 74, 358 120, 308 140"
              fill="none"
              stroke="#E5B98C"
              strokeWidth="1.5"
            />
            {/* Cluster titik terracotta */}
            {[
              [132, 100], [143, 92], [154, 98], [164, 88], [174, 98], [148, 110], [160, 106], [172, 112],
              [328, 100], [317, 92], [306, 98], [296, 88], [286, 98], [312, 110], [300, 106], [288, 112],
            ].map(([cx, cy], idx) => (
              <ellipse
                key={idx}
                cx={cx}
                cy={cy}
                rx="2.3"
                ry="3.5"
                transform={`rotate(18 ${cx} ${cy})`}
                fill="#C87D55"
              />
            ))}
          </svg>

          {/* Bagian Atas: Badge Logo Vintage Gogs Coffee */}
          <div className="relative z-10 mt-1 flex flex-col items-center">
            <GogsBadgeLogo className="w-28 sm:w-32" />

            <h2 className="mt-3 text-[19px] font-extrabold leading-tight text-maroon sm:text-[21px]">
              Suka Dengan Suasana &amp; Kopi Kami?
            </h2>
            <p className="mt-2 max-w-[350px] text-[12px] font-bold leading-snug text-maroon/95 sm:text-[13px]">
              Bantu kami menjaga kualitas pelayanan dengan memberikan ulasan singkat di Google Maps!
            </p>
          </div>

          {/* Bagian Tengah: Kartu Putih + Bracket Sudut Maroon + QR Code Dinamis */}
          <div className="relative z-10 my-3 flex items-center justify-center rounded-3xl bg-white p-5 shadow-md">
            {/* 4 Bracket Sudut Maroon */}
            <div className="relative p-3.5">
              <span className="pointer-events-none absolute left-0 top-0 h-14 w-14 rounded-tl-xl border-l-[7px] border-t-[7px] border-maroon" />
              <span className="pointer-events-none absolute right-0 top-0 h-14 w-14 rounded-tr-xl border-r-[7px] border-t-[7px] border-maroon" />
              <span className="pointer-events-none absolute bottom-0 left-0 h-14 w-14 rounded-bl-xl border-b-[7px] border-l-[7px] border-maroon" />
              <span className="pointer-events-none absolute bottom-0 right-0 h-14 w-14 rounded-br-xl border-b-[7px] border-r-[7px] border-maroon" />

              <QRCodeSVG
                value={smartQrEntryUrl}
                size={196}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#000000"
              />
            </div>
          </div>

          {/* Bagian Bawah: CTA & Instagram */}
          <div className="relative z-10 mb-2 flex flex-col items-center">
            <div className="text-[17px] font-extrabold leading-snug text-maroon sm:text-[18.5px]">
              <div>Satu Ulasan</div>
              <div>Sangat Berarti Bagi Kami</div>
            </div>
            <div className="mt-2.5 text-[16px] font-normal tracking-wide text-maroon">
              {settings.business.instagram || '@gogs.coffee'}
            </div>
          </div>
        </div>
      </div>

      {/* Kolom Kanan (5/12): Kontrol Poster, Download PNG, Cetak, & Link Target QR */}
      <div className="no-print space-y-5 xl:col-span-5">
        <div className="rounded-2xl border border-cream-border bg-white p-6 shadow-card">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-maroon-soft text-maroon">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-espresso">
                Poster QR Review Meja Kasir
              </h1>
              <p className="text-xs text-espresso-muted">
                Siap diunduh (PNG 1200×1700 px) atau dicetak langsung untuk meja kasir & meja pelanggan
              </p>
            </div>
          </div>

          {/* Tombol Aksi Utama: Download PNG & Print */}
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-maroon px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-maroon-dark disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              <span>{downloading ? 'Membuat PNG...' : 'Download Poster QR (PNG)'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-cream-border bg-cream px-4 py-2.5 text-xs font-bold text-espresso transition hover:border-caramel hover:bg-cream-muted"
            >
              <Printer className="h-4 w-4 text-caramel" />
              <span>Cetak / Print Poster</span>
            </button>
          </div>

          {/* Info Link Smart QR Terpadu (/qr) */}
          <div className="mt-5 rounded-xl border border-sentiment-pos/30 bg-sentiment-posBg/50 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-sentiment-pos">
                <ShieldCheck className="h-4 w-4" />
                <span>Smart QR Pelacak Pengunjung Aktif (1 Jenis QR)</span>
              </span>
            </div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-espresso-muted">
              QR Code pada poster mengarah ke <strong>Halaman Sapaan Gogs Coffee</strong> untuk mencatat perangkat &amp; nama opsional pengunjung sebelum membuka Google Maps:
            </p>
            <div className="mt-2 break-all rounded-lg border border-cream-border bg-white px-2.5 py-1.5 font-mono text-[11px] font-semibold text-maroon">
              {smartQrEntryUrl}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cream-border bg-white px-3 py-1.5 text-xs font-semibold text-espresso hover:border-caramel"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-sentiment-pos" />
                    <span className="text-sentiment-pos">Link QR Tersalin!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-caramel" />
                    <span>Salin Link QR</span>
                  </>
                )}
              </button>

              <a
                href="/qr"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-espresso px-3 py-1.5 text-xs font-bold text-white hover:bg-espresso-light"
              >
                <span>Uji Buka Halaman Sapaan (/qr)</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* Form URL Target Akhir Google Maps (Khusus Admin) */}
          {isAdmin && (
            <form onSubmit={handleSaveUrl} className="mt-5 border-t border-cream-border pt-5">
              <label className="block text-xs font-bold text-espresso">
                Link Tujuan Akhir Google Maps (<code className="text-maroon">GOOGLE_REVIEW_QR_URL</code>)
              </label>
              <p className="mt-1 text-[11.5px] text-espresso-muted">
                Tujuan setelah pengunjung menekan tombol lanjut di Halaman Sapaan. Jika dikosongkan, sistem otomatis membuka <strong>form Tulis Ulasan langsung</strong> (<code className="rounded bg-cream px-1">writereview?placeid=ChIJ...</code>) untuk Gogs Coffee.
              </p>

              <input
                type="url"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder={`Otomatis: ${settings.qrTargetUrl}`}
                className="mt-2.5 w-full rounded-xl border border-cream-border bg-cream/60 px-3.5 py-2 text-xs font-medium text-espresso focus:border-caramel focus:bg-white focus:outline-none"
              />

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-maroon px-3.5 py-2 text-xs font-bold text-white transition hover:bg-maroon-dark disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{saving ? 'Menyimpan...' : 'Simpan Tujuan Maps'}</span>
                </button>

                <a
                  href={finalMapsDestination}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cream-border bg-white px-3 py-2 text-xs font-semibold text-maroon hover:border-caramel"
                >
                  <span>Cek Form Tulis Ulasan</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </form>
          )}
        </div>

        {/* Kartu Statistik & Riwayat Scan QR Pengunjung Asli vs Langsung GMaps */}
        <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-espresso">
              <Smartphone className="h-4 w-4 text-maroon" />
              <span>Statistik Pengunjung Scan QR vs Langsung GMaps</span>
            </div>
            {isAdmin && qrStats.totalScans > 0 && (
              <button
                type="button"
                disabled={clearing}
                onClick={handleClearScans}
                className="inline-flex items-center gap-1 rounded-lg border border-cream-border bg-cream px-2 py-1 text-[10.5px] font-semibold text-espresso-muted hover:border-maroon hover:text-maroon"
                title="Hapus riwayat uji coba scan QR"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Tes</span>
              </button>
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-cream-border bg-cream/60 p-2.5">
              <div className="text-[10.5px] font-semibold text-espresso-muted">Total Scan QR</div>
              <div className="mt-0.5 text-lg font-extrabold text-espresso">{qrStats.totalScans}</div>
              <div className="text-[10px] font-semibold text-sentiment-pos">+{qrStats.todayScans} hari ini</div>
            </div>
            <div className="rounded-xl border border-cream-border bg-cream/60 p-2.5">
              <div className="text-[10.5px] font-semibold text-espresso-muted">Check-in Nama</div>
              <div className="mt-0.5 text-lg font-extrabold text-maroon">{qrStats.namedCheckins}</div>
              <div className="text-[10px] text-espresso-muted">{qrStats.continuedToMaps} lanjut Maps</div>
            </div>
            <div className="rounded-xl border border-sentiment-pos/30 bg-sentiment-posBg/60 p-2.5">
              <div className="text-[10.5px] font-semibold text-sentiment-pos">Ulasan Scan QR</div>
              <div className="mt-0.5 text-lg font-extrabold text-sentiment-pos">
                {qrStats.matchedReviewsVerified + qrStats.matchedReviewsTime}
              </div>
              <div className="text-[10px] text-sentiment-pos">
                {qrStats.matchedReviewsVerified} nama • {qrStats.matchedReviewsTime} waktu
              </div>
            </div>
            <div className="rounded-xl border border-cream-border bg-cream/60 p-2.5">
              <div className="text-[10.5px] font-semibold text-espresso-muted">Langsung GMaps</div>
              <div className="mt-0.5 text-lg font-extrabold text-espresso">{qrStats.directReviews}</div>
              <div className="text-[10px] text-espresso-muted">tanpa scan QR</div>
            </div>
          </div>

          {/* 5 Aktivitas Scan QR Terakhir */}
          <div className="mt-4 border-t border-cream-border pt-3">
            <div className="text-[11px] font-bold text-espresso">Riwayat Scan QR Terbaru</div>
            {qrStats.recentScans.length === 0 ? (
              <p className="mt-1.5 text-[11.5px] text-espresso-muted">
                Belum ada scan QR tercatat. Klik tombol <strong>Uji Buka Halaman Sapaan (/qr)</strong> di atas atau scan poster dengan kamera HP di Wi-Fi yang sama untuk melihat pelacakan <em>real-time</em>.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {qrStats.recentScans.slice(0, 5).map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-cream-border bg-cream/40 px-3 py-2 text-[11.5px]"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-bold text-espresso">
                        {s.visitor_name ? s.visitor_name : 'Pengunjung (Tanpa Isi Nama)'}
                      </div>
                      <div className="text-[10.5px] text-espresso-muted">
                        {s.device_type} • {formatRelativeSync(s.scanned_at)}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        s.visitor_name
                          ? 'bg-sentiment-posBg text-sentiment-pos'
                          : s.continued_at
                            ? 'bg-caramel-light text-maroon'
                            : 'bg-cream text-espresso-muted'
                      }`}
                    >
                      {s.visitor_name ? 'Check-in Nama' : s.continued_at ? 'Lanjut Maps' : 'Baru Scan'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Penjelasan Alur Integrasi QR → Real-Time Dashboard */}
        <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-card">
          <div className="flex items-center gap-2 text-xs font-extrabold text-espresso">
            <Sparkles className="h-4 w-4 text-caramel" />
            <span>Alur Integrasi End-to-End (Scan QR → Dashboard Real-Time)</span>
          </div>
          <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-espresso-muted">
            <li>
              <strong className="text-espresso">1. Scan di Kasir / Meja:</strong> Pelanggan memindai Poster QR Gogs Coffee dan menulis ulasan di Google Maps.
            </li>
            <li>
              <strong className="text-espresso">2. Background Scraper Gratis:</strong> Playwright membaca profil CID <code className="rounded bg-cream px-1">{settings.cid}</code> setiap {settings.intervalMinutes} menit (atau seketika saat tombol <em>Sync Sekarang</em> ditekan).
            </li>
            <li>
              <strong className="text-espresso">3. Deduplikasi &amp; NLP Lokal:</strong> Ulasan baru disimpan ke SQLite, dianalisis sentimen &amp; 5 aspeknya menggunakan lexicon Bahasa Indonesia/Inggris tanpa biaya API.
            </li>
            <li>
              <strong className="text-espresso">4. Push Real-Time SSE:</strong> Server memancarkan event melalui <code className="rounded bg-cream px-1">/api/stream</code> sehingga kartu ulasan langsung muncul di posisi paling atas dengan notifikasi toast.
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
};
