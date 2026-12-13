import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  Filter,
  MapPin,
  Radio,
  Sparkles,
  Star,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatRelativeSync, getOperationalStatusWIB } from '../api';
import type { Analytics, NavTab, Review, Sentiment, SettingsPayload, SyncState } from '../types';
import { HeaderWaveAccent } from './BrandDecor';
import { ReviewCard } from './ReviewCard';

interface OverviewViewProps {
  analytics: Analytics;
  reviews: Review[];
  settings: SettingsPayload;
  syncState: SyncState | null;
  highlightedIds: Set<string>;
  activeKeyword: string;
  onSelectKeyword: (kw: string) => void;
  activeSentiment: Sentiment | null;
  onSelectSentiment: (s: Sentiment | null) => void;
  onNavigateTab: (tab: NavTab) => void;
  onQuickSimulate: () => void;
  isAdmin?: boolean;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  analytics,
  reviews,
  settings,
  syncState,
  highlightedIds,
  activeKeyword,
  onSelectKeyword,
  activeSentiment,
  onSelectSentiment,
  onNavigateTab,
  onQuickSimulate,
  isAdmin = true,
}) => {
  const { kpi, sourceCounts, dataSource, officialRatingDistribution, ratingDistribution } = analytics;
  const [showOfficialStars, setShowOfficialStars] = useState(true);

  const activeStarDist =
    showOfficialStars && officialRatingDistribution ? officialRatingDistribution : ratingDistribution;

  const opStatus = getOperationalStatusWIB();

  const donutData = [
    { name: 'Positif', value: Math.max(0, analytics.sentimentCounts.positif), color: '#1F8A70' },
    { name: 'Netral', value: Math.max(0, analytics.sentimentCounts.netral), color: '#D99B26' },
    { name: 'Negatif', value: Math.max(0, analytics.sentimentCounts.negatif), color: '#B91C1C' },
  ];
  const hasSentimentData = donutData.some((d) => d.value > 0);

  const overallRating = kpi.overallRating ?? 0;
  const totalReviewsDisplay = kpi.totalReviewsProfile ?? kpi.trackedAll;

  // Sparkline 7 titik terakhir dari tren
  const sparkPoints = analytics.trend.points.slice(-7);

  return (
    <div className="space-y-6">
      {/* Header Judul + Badge Sumber Data (Live Scraper vs Demo Seed) */}
      <section className="relative overflow-hidden rounded-2xl border border-cream-border bg-white p-5 shadow-card">
        <div className="pointer-events-none absolute right-0 top-0">
          <HeaderWaveAccent />
        </div>

        <div className="relative flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-espresso sm:text-2xl">
              Dashboard Review Google Maps — Gogs Coffee
            </h1>
            <p className="mt-1 text-xs font-medium text-espresso-muted sm:text-[13px]">
              Analisis Ulasan & Sentimen Pelanggan Real-Time • Proyek Kuliah Sistem Informasi (Biaya Operasional Rp 0)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Badge Indikator Sumber Data (Wajib sesuai spesifikasi) */}
            {dataSource === 'live' ? (
              <span
                className="inline-flex items-center gap-1.5 rounded-full border border-sentiment-pos/30 bg-sentiment-posBg px-3 py-1 text-xs font-bold text-sentiment-pos"
                title={`Data ditarik langsung dari Google Maps CID ${settings.cid} oleh Playwright Scraper`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Sumber: Live Scraper ({sourceCounts.live} ulasan Maps{sourceCounts.simulasi > 0 ? ` + ${sourceCounts.simulasi} simulasi` : ''})</span>
              </span>
            ) : dataSource === 'seed' ? (
              <span
                className="inline-flex items-center gap-1.5 rounded-full border border-caramel/40 bg-caramel-light px-3 py-1 text-xs font-bold text-maroon"
                title="Database menggunakan data awal (Demo Seed) karena scraping pertama belum berhasil"
              >
                <Database className="h-3.5 w-3.5" />
                <span>Sumber: Demo Seed ({sourceCounts.seed} ulasan)</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-maroon/25 bg-maroon-soft px-3 py-1 text-xs font-bold text-maroon">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Sumber: Mode Simulasi ({sourceCounts.simulasi} ulasan)</span>
              </span>
            )}

            <span className="inline-flex items-center gap-1.5 rounded-full border border-cream-border bg-cream px-3 py-1 text-xs font-semibold text-espresso-muted">
              <Radio className="h-3.5 w-3.5 text-caramel" />
              <span>
                CID {settings.cid} • Polling {settings.intervalMinutes} mnt
                {settings.apifyConfigured
                  ? settings.apifyAutoSync
                    ? ' • Apify Auto: ON'
                    : ' • Apify Auto: OFF (Manual)'
                  : ''}
              </span>
            </span>

            {isAdmin &&
              kpi.totalReviewsProfile &&
              sourceCounts.live < Math.floor(kpi.totalReviewsProfile * 0.6) && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('pengaturan')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-maroon px-3 py-1 text-xs font-bold text-white shadow-sm transition hover:bg-maroon-dark"
                  title="Google Maps tanpa login membatasi 5 ulasan publik. Klik untuk menghubungkan sesi Google atau import seluruh 155 ulasan."
                >
                  <Sparkles className="h-3.5 w-3.5 text-caramel-gold" />
                  <span>Tarik Semua {kpi.totalReviewsProfile} Ulasan →</span>
                </button>
              )}
          </div>
        </div>
      </section>

      {/* ==================== 4 KPI CARDS ==================== */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* KPI 1: Rating Keseluruhan */}
        <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-espresso-muted">Rating Keseluruhan</span>
            <span className="rounded-lg bg-cream px-2 py-0.5 text-[11px] font-semibold text-caramel">
              Google Maps
            </span>
          </div>

          <div className="mt-2.5 flex items-baseline gap-1.5">
            <span className="text-3xl font-extrabold text-espresso">
              {overallRating ? overallRating.toFixed(1) : '—'}
            </span>
            <span className="text-sm font-semibold text-espresso-muted">/ 5.0</span>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-0.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`h-3.5 w-3.5 ${
                      i < Math.round(overallRating)
                        ? 'fill-caramel-gold text-caramel-gold'
                        : 'fill-gray-200 text-gray-200'
                    }`}
                  />
                ))}
              </div>
              <span className="text-[11.5px] font-medium text-espresso-muted">
                ({totalReviewsDisplay.toLocaleString('id-ID')} Ulasan)
              </span>
            </div>

            {kpi.avgRatingInRange !== null && (
              <span className="rounded-full bg-sentiment-posBg px-2 py-0.5 text-[10.5px] font-bold text-sentiment-pos">
                Sampel {kpi.avgRatingInRange.toFixed(2)}★
              </span>
            )}
          </div>
        </div>

        {/* KPI 2: Total Ulasan & Pertumbuhan */}
        <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-espresso-muted">Total Ulasan Profil</span>
            <TrendingUp className="h-4 w-4 text-caramel" />
          </div>

          <div className="mt-2 flex items-end justify-between gap-3">
            <div>
              <div className="text-3xl font-extrabold text-espresso">
                {totalReviewsDisplay.toLocaleString('id-ID')}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11.5px]">
                <span className="font-semibold text-espresso-muted">
                  +{kpi.newInPeriod} periode ini
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                    kpi.growthPct >= 0
                      ? 'bg-sentiment-posBg text-sentiment-pos'
                      : 'bg-sentiment-negBg text-sentiment-neg'
                  }`}
                >
                  {kpi.growthPct >= 0 ? '+' : ''}
                  {kpi.growthPct}%
                </span>
              </div>
            </div>

            {/* Mini bar sparkline */}
            <div className="flex h-12 items-end gap-1">
              {(sparkPoints.length ? sparkPoints : [{ count: 1 }, { count: 2 }, { count: 3 }]).map(
                (pt, idx) => {
                  const max = Math.max(...sparkPoints.map((p) => p.count), 1);
                  const h = Math.max(18, Math.round((pt.count / max) * 44));
                  return (
                    <div
                      key={idx}
                      style={{ height: `${h}px` }}
                      className={`w-2 rounded-t ${
                        idx === sparkPoints.length - 1 ? 'bg-caramel' : 'bg-caramel/40'
                      }`}
                    />
                  );
                }
              )}
            </div>
          </div>
        </div>

        {/* KPI 3: Sentimen Positif + Mini Donut */}
        <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-card">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-espresso-muted">Sentimen Positif</span>
              <div className="mt-2 text-3xl font-extrabold text-espresso">
                {kpi.positivePct.toFixed(1)}%
              </div>
              <div className="mt-2.5 text-[11px] font-semibold text-espresso-muted">
                <span className="text-sentiment-pos">{kpi.positivePct}% Pos</span>
                {' · '}
                <span className="text-sentiment-neu">{kpi.neutralPct}% Net</span>
                {' · '}
                <span className="text-sentiment-neg">{kpi.negativePct}% Neg</span>
              </div>
            </div>

            <div className="h-16 w-16 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={
                      hasSentimentData
                        ? donutData
                        : [{ name: 'Kosong', value: 1, color: '#EFE2D3' }]
                    }
                    dataKey="value"
                    innerRadius={19}
                    outerRadius={29}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {(hasSentimentData
                      ? donutData
                      : [{ name: 'Kosong', value: 1, color: '#EFE2D3' }]
                    ).map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* KPI 4: Status Sinkronisasi / Ulasan Terpantau */}
        <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-espresso-muted">Ulasan Terpantau (SQLite)</span>
            <Activity className="h-4 w-4 text-maroon" />
          </div>

          <div className="mt-2.5 flex flex-wrap items-baseline gap-2">
            <span className="text-3xl font-extrabold text-espresso">{kpi.trackedInRange}</span>
            <span className="text-xs font-semibold text-espresso-muted">
              ulasan dianalisis
            </span>
            {isAdmin &&
              kpi.totalReviewsProfile !== null &&
              kpi.totalReviewsProfile > sourceCounts.live && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('pengaturan')}
                  className="rounded-full bg-sentiment-neuBg px-2 py-0.5 text-[10.5px] font-bold text-sentiment-neu hover:underline"
                  title="Playwright mendeteksi penambahan total ulasan di profil Google Maps, namun teks ulasan terbaru dikunci oleh Tampilan Terbatas Google Maps (hanya menampilkan 5 ulasan Paling Relevan tanpa login). Klik untuk menarik teksnya via Import Browser."
                >
                  +{kpi.totalReviewsProfile - sourceCounts.live} baru di Maps →
                </button>
              )}
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-espresso-muted">
            <span>
              Sync: <strong className="text-espresso">{formatRelativeSync(syncState?.lastLog?.finished_at)}</strong>
            </span>
            {isAdmin && (
              <button
                type="button"
                onClick={onQuickSimulate}
                className="inline-flex items-center gap-1 rounded-lg bg-maroon-soft px-2 py-1 text-[10.5px] font-bold text-maroon transition hover:bg-maroon hover:text-white"
                title="Suntikkan 1 ulasan simulasi via SSE untuk demo real-time"
              >
                <Sparkles className="h-3 w-3" />
                <span>+ Simulasi SSE</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ==================== BARIS TENGAH: TREN + DISTRIBUSI/ASPEK + LOKASI/PEAK HOURS ==================== */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Kolom 1 (5/12): Grafik Tren Volume Ulasan & Rating Rata-rata */}
        <div className="flex flex-col rounded-2xl border border-cream-border bg-white p-5 shadow-card xl:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-espresso">
                Tren Volume Ulasan & Rating Rata-rata
              </h2>
              <p className="text-[11.5px] text-espresso-muted">
                Perbandingan jumlah ulasan masuk (bar) & skor bintang rata-rata (garis)
              </p>
            </div>
          </div>

          <div className="mt-4 h-72 w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={analytics.trend.points}
                margin={{ top: 10, right: 8, left: -18, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#F1E5D6" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#5C3D2E' }}
                  axisLine={{ stroke: '#EFE2D3' }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#5C3D2E' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[1, 5]}
                  ticks={[1, 2, 3, 4, 5]}
                  tick={{ fontSize: 11, fill: '#7A1C1C' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#EFE2D3',
                    borderRadius: '12px',
                    fontSize: '12px',
                    boxShadow: '0 8px 20px -4px rgba(36,20,14,0.12)',
                  }}
                  formatter={(value: unknown, name: string) => {
                    if (name === 'Volume Ulasan') return [`${value} ulasan`, name];
                    return [value ? `${value} ★` : '—', name];
                  }}
                />
                <Bar
                  yAxisId="left"
                  dataKey="count"
                  name="Volume Ulasan"
                  fill="#DFC0A0"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={32}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="avgRating"
                  name="Rating Rata-rata"
                  stroke="#C87D55"
                  strokeWidth={2.6}
                  connectNulls
                  dot={{ r: 3.5, fill: '#7A1C1C', strokeWidth: 1.5, stroke: '#FFFFFF' }}
                  activeDot={{ r: 5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex items-center justify-center gap-5 text-[11.5px] font-semibold text-espresso-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#DFC0A0]" />
              Volume Ulasan
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-caramel" />
              Rating Rata-rata (1–5★)
            </span>
          </div>
        </div>

        {/* Kolom 2 (4/12): Distribusi Rating & Analisis Aspek */}
        <div className="flex flex-col justify-between rounded-2xl border border-cream-border bg-white p-5 shadow-card xl:col-span-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-espresso">
                Distribusi Rating & Analisis Aspek
              </h2>
              {officialRatingDistribution && (
                <button
                  type="button"
                  onClick={() => setShowOfficialStars((v) => !v)}
                  className="rounded-lg border border-cream-border bg-cream px-2 py-0.5 text-[10.5px] font-bold text-espresso-muted hover:border-caramel hover:text-espresso"
                  title="Ganti tampilan antara histogram resmi Google Maps (semua ulasan) atau sampel ulasan terpantau"
                >
                  {showOfficialStars ? 'Profil Maps' : 'Sampel DB'}
                </button>
              )}
            </div>

            {/* Progress Bar Bintang 5..1 */}
            <div className="mt-3 space-y-2">
              {activeStarDist.map((item) => (
                <div key={item.star} className="flex items-center gap-2.5 text-xs">
                  <span className="flex w-8 shrink-0 items-center gap-0.5 font-bold text-espresso">
                    {item.star}
                    <Star className="h-3 w-3 fill-caramel-gold text-caramel-gold" />
                  </span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-cream-muted">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(item.count > 0 ? 3 : 0, item.pct)}%`,
                        backgroundColor:
                          item.star >= 4
                            ? '#D99B52'
                            : item.star === 3
                              ? '#D99B26'
                              : '#B91C1C',
                      }}
                    />
                  </div>
                  <span className="w-16 shrink-0 text-right text-[11px] font-semibold text-espresso-muted">
                    {Math.round(item.pct)}% ({item.count})
                  </span>
                </div>
              ))}
            </div>

            {/* Breakdown Sentimen 5 Aspek */}
            <div className="mt-5 border-t border-cream-border pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-espresso">Sentimen per Aspek</h3>
                <button
                  type="button"
                  onClick={() => onNavigateTab('aspek')}
                  className="text-[11px] font-bold text-maroon hover:underline"
                >
                  Detail 5 Aspek →
                </button>
              </div>

              <div className="mt-3 space-y-2.5">
                {analytics.aspects.map((asp) => {
                  const isNeg = asp.dominant === 'negatif';
                  const isNeu = asp.dominant === 'netral';
                  const barPct =
                    asp.mentions === 0
                      ? 0
                      : isNeg
                        ? Math.max(15, asp.negativePct)
                        : Math.max(15, asp.positivePct);
                  const barColor =
                    asp.mentions === 0
                      ? '#DFCBB5'
                      : isNeg
                        ? '#B91C1C'
                        : isNeu
                          ? '#D99B26'
                          : '#1F8A70';

                  return (
                    <div key={asp.key} className="grid grid-cols-12 items-center gap-2 text-xs">
                      <div className="col-span-5 flex items-center gap-1.5 truncate font-semibold text-espresso">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: barColor }}
                        />
                        <span className="truncate" title={asp.name}>
                          {asp.name}
                        </span>
                      </div>

                      <div className="col-span-2 text-right text-[11px] font-bold text-espresso">
                        {asp.score !== null ? `${asp.score.toFixed(1)}★` : '—'}
                      </div>

                      <div className="col-span-3 h-2 overflow-hidden rounded-full bg-cream-muted">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${barPct}%`, backgroundColor: barColor }}
                        />
                      </div>

                      <div
                        className="col-span-2 text-right text-[10.5px] font-bold"
                        style={{ color: barColor }}
                      >
                        {asp.mentions === 0
                          ? '0 data'
                          : isNeg
                            ? `${Math.round(asp.negativePct)}% Neg`
                            : `${Math.round(asp.positivePct)}% Pos`}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Kolom 3 (3/12): Panel Info Lokasi & Peak Hours (17.00 - 02.00 WIB) */}
        <div className="flex flex-col justify-between rounded-2xl border border-cream-border bg-white p-5 shadow-card xl:col-span-3">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-espresso">Info Lokasi & Peak Hours</h2>
              <a
                href={settings.mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-maroon hover:underline"
              >
                <span>Buka Maps</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            {/* Mini Visual Peta & Pin Karang Tengah */}
            <div className="relative mt-3 overflow-hidden rounded-xl border border-cream-border bg-[#F4ECE1] p-3.5">
              {/* Garis jalan dekoratif bergaya peta */}
              <svg
                viewBox="0 0 280 90"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-45"
                aria-hidden="true"
              >
                <path d="M0 68 L280 22" stroke="#FFFFFF" strokeWidth="9" fill="none" />
                <path d="M62 0 L132 90" stroke="#FFFFFF" strokeWidth="7" fill="none" />
                <path d="M196 0 L164 90" stroke="#FFFFFF" strokeWidth="6" fill="none" />
                <path d="M0 68 L280 22" stroke="#D9C3A9" strokeWidth="1.2" fill="none" />
              </svg>

              <div className="relative flex items-start gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-maroon text-white shadow">
                  <MapPin className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-espresso">
                    {analytics.business.name} ({analytics.business.instagram})
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-espresso-muted">
                    {analytics.business.address}
                  </p>
                </div>
              </div>

              <div className="relative mt-2.5 flex flex-wrap items-center justify-between gap-1.5 rounded-lg bg-white/90 px-2.5 py-1.5 text-[11px]">
                <span className="flex items-center gap-1 font-semibold text-espresso">
                  <Clock className="h-3 w-3 text-caramel" />
                  Sel–Min: 17.00 – 02.00 WIB
                </span>
                <span className="rounded bg-maroon-soft px-1.5 py-0.5 text-[10px] font-bold text-maroon">
                  Senin Tutup
                </span>
              </div>
            </div>

            {/* Grafik Waktu Kunjungan Ramai (Sore 17.00 hingga Dini Hari 02.00 WIB) */}
            <div className="mt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-espresso">
                  Waktu Kunjungan Ramai (WIB)
                </h3>
                <span className="text-[10.5px] font-semibold text-espresso-muted">
                  17.00 – 02.00 ({opStatus.label})
                </span>
              </div>

              <div className="mt-2 h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.peakHours.data}
                    margin={{ top: 6, right: 2, left: -28, bottom: 0 }}
                  >
                    <XAxis
                      dataKey="label"
                      interval={1}
                      tick={{ fontSize: 10, fill: '#5C3D2E' }}
                      axisLine={{ stroke: '#EFE2D3' }}
                      tickLine={false}
                    />
                    <YAxis hide domain={[0, 110]} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#EFE2D3',
                        borderRadius: '10px',
                        fontSize: '11.5px',
                      }}
                      formatter={(val: unknown) => [`${val}% tingkat keramaian`, 'Jam Operasional']}
                    />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                      {analytics.peakHours.data.map((entry) => (
                        <Cell
                          key={entry.hour}
                          fill={entry.value >= 80 ? '#7A1C1C' : entry.value >= 55 ? '#C87D55' : '#E3C7A8'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-1 text-[10.5px] text-espresso-muted">
                Puncak keramaian sore–tengah malam (20.00–22.00 WIB).
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== BARIS BAWAH: KATA KUNCI POPULER & LIVE FEED ULASAN ==================== */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Kolom Kiri (4/12): Kata Kunci & Topik Populer */}
        <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-card xl:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-espresso">
                Kata Kunci & Topik Populer
              </h2>
              <p className="text-[11.5px] text-espresso-muted">
                Klik badge kata kunci untuk memfilter daftar ulasan
              </p>
            </div>
            {activeKeyword && (
              <button
                type="button"
                onClick={() => onSelectKeyword('')}
                className="inline-flex items-center gap-1 rounded-full bg-maroon px-2.5 py-1 text-[11px] font-bold text-white"
              >
                <span>#{activeKeyword}</span>
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="mt-4 space-y-4">
            {/* Positif */}
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-sentiment-pos">
                Positif
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {analytics.keywords.positif.length === 0 ? (
                  <span className="text-xs text-espresso-muted">Belum ada kata kunci positif</span>
                ) : (
                  analytics.keywords.positif.slice(0, 10).map((kw) => {
                    const selected = activeKeyword === kw.term;
                    return (
                      <button
                        key={kw.term}
                        type="button"
                        onClick={() => onSelectKeyword(selected ? '' : kw.term)}
                        className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                          selected
                            ? 'border-sentiment-pos bg-sentiment-pos text-white shadow-sm'
                            : 'border-sentiment-pos/30 bg-sentiment-posBg text-sentiment-pos hover:border-sentiment-pos'
                        }`}
                      >
                        {kw.term} ({kw.count})
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Netral */}
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-sentiment-neu">
                Netral
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {analytics.keywords.netral.length === 0 ? (
                  <span className="text-xs text-espresso-muted">Belum ada kata kunci netral</span>
                ) : (
                  analytics.keywords.netral.slice(0, 6).map((kw) => {
                    const selected = activeKeyword === kw.term;
                    return (
                      <button
                        key={kw.term}
                        type="button"
                        onClick={() => onSelectKeyword(selected ? '' : kw.term)}
                        className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                          selected
                            ? 'border-sentiment-neu bg-sentiment-neu text-white shadow-sm'
                            : 'border-sentiment-neu/35 bg-sentiment-neuBg text-sentiment-neu hover:border-sentiment-neu'
                        }`}
                      >
                        {kw.term} ({kw.count})
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Negatif */}
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-sentiment-neg">
                Negatif
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {analytics.keywords.negatif.length === 0 ? (
                  <span className="text-xs text-espresso-muted">Tidak ada keluhan negatif terdeteksi</span>
                ) : (
                  analytics.keywords.negatif.slice(0, 8).map((kw) => {
                    const selected = activeKeyword === kw.term;
                    return (
                      <button
                        key={kw.term}
                        type="button"
                        onClick={() => onSelectKeyword(selected ? '' : kw.term)}
                        className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                          selected
                            ? 'border-sentiment-neg bg-sentiment-neg text-white shadow-sm'
                            : 'border-sentiment-neg/30 bg-sentiment-negBg text-sentiment-neg hover:border-sentiment-neg'
                        }`}
                      >
                        {kw.term} ({kw.count})
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Kolom Kanan (8/12): Ulasan Google Maps Terbaru (Live Feed) */}
        <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-card xl:col-span-8">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold text-espresso">
                  Ulasan Google Maps Terbaru (Live Feed)
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-sentiment-posBg px-2 py-0.5 text-[10.5px] font-bold text-sentiment-pos">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sentiment-pos" />
                  SSE Aktif
                </span>
              </div>
              <p className="text-[11.5px] text-espresso-muted">
                Otomatis bertambah di posisi teratas tanpa refresh saat ulasan baru terdeteksi
              </p>
            </div>

            {/* Tab Filter Sentimen */}
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-cream-border bg-cream p-1 text-xs font-semibold">
              {(
                [
                  { key: null, label: `Semua (${kpi.trackedInRange})` },
                  { key: 'positif', label: `Positif (${analytics.sentimentCounts.positif})` },
                  { key: 'netral', label: `Netral (${analytics.sentimentCounts.netral})` },
                  { key: 'negatif', label: `Negatif (${analytics.sentimentCounts.negatif})` },
                ] as Array<{ key: Sentiment | null; label: string }>
              ).map((tab) => {
                const active = activeSentiment === tab.key;
                return (
                  <button
                    key={String(tab.key)}
                    type="button"
                    onClick={() => onSelectSentiment(tab.key)}
                    className={`rounded-lg px-2.5 py-1 transition ${
                      active
                        ? 'bg-white font-bold text-espresso shadow-sm'
                        : 'text-espresso-muted hover:text-espresso'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Indikator Filter Kata Kunci Aktif */}
          {activeKeyword && (
            <div className="mt-3 flex items-center justify-between rounded-xl border border-caramel/35 bg-cream px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-espresso">
                <Filter className="h-3.5 w-3.5 text-maroon" />
                Menampilkan ulasan dengan kata kunci: <strong className="text-maroon">#{activeKeyword}</strong> ({reviews.length} ulasan)
              </span>
              <button
                type="button"
                onClick={() => onSelectKeyword('')}
                className="font-bold text-maroon hover:underline"
              >
                Reset Filter
              </button>
            </div>
          )}

          {/* Grid Kartu Ulasan */}
          {reviews.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-cream-border bg-cream/50 p-8 text-center">
              <p className="text-sm font-bold text-espresso">
                Tidak ada ulasan yang cocok dengan filter saat ini
              </p>
              <p className="mt-1 text-xs text-espresso-muted">
                Coba ubah kata kunci pencarian, tab sentimen, atau tekan tombol Simulasi SSE untuk menguji aliran data real-time.
              </p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {reviews.slice(0, 8).map((rev) => (
                <ReviewCard
                  key={rev.review_id}
                  review={rev}
                  isHighlighted={highlightedIds.has(rev.review_id)}
                  mapsUrl={settings.mapsUrl}
                  onClickKeyword={(term) =>
                    onSelectKeyword(activeKeyword === term ? '' : term)
                  }
                />
              ))}
            </div>
          )}

          {reviews.length > 8 && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => onNavigateTab('ulasan')}
                className="rounded-xl border border-cream-border bg-cream px-4 py-2 text-xs font-bold text-espresso transition hover:border-caramel hover:bg-cream-muted"
              >
                Lihat Seluruh {reviews.length} Ulasan di Halaman Ulasan Google Maps →
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
