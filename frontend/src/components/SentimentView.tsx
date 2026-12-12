import React from 'react';
import { BookOpen, PieChart as PieIcon, Smile, Frown, Meh } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Analytics, Review, SettingsPayload } from '../types';
import { ReviewCard } from './ReviewCard';

interface SentimentViewProps {
  analytics: Analytics;
  reviews: Review[];
  settings: SettingsPayload;
}

export const SentimentView: React.FC<SentimentViewProps> = ({
  analytics,
  reviews,
  settings,
}) => {
  const { kpi, sentimentCounts } = analytics;

  const pieData = [
    { name: 'Positif', value: sentimentCounts.positif, color: '#1F8A70' },
    { name: 'Netral', value: sentimentCounts.netral, color: '#D99B26' },
    { name: 'Negatif', value: sentimentCounts.negatif, color: '#B91C1C' },
  ];

  const topPositive = reviews.filter((r) => r.sentiment === 'positif').slice(0, 2);
  const topNegative = reviews.filter((r) => r.sentiment === 'negatif').slice(0, 2);

  return (
    <div className="space-y-6">
      {/* Ringkasan 3 Kartu Kutub Sentimen */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-sentiment-pos/25 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-sentiment-pos">Sentimen Positif</span>
            <Smile className="h-5 w-5 text-sentiment-pos" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-espresso">
            {kpi.positivePct.toFixed(1)}%
          </div>
          <p className="mt-1 text-xs font-medium text-espresso-muted">
            {sentimentCounts.positif} ulasan memuji rasa kopi, suasana nyaman, atau keramahan staf
          </p>
        </div>

        <div className="rounded-2xl border border-sentiment-neu/30 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-sentiment-neu">Sentimen Netral</span>
            <Meh className="h-5 w-5 text-sentiment-neu" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-espresso">
            {kpi.neutralPct.toFixed(1)}%
          </div>
          <p className="mt-1 text-xs font-medium text-espresso-muted">
            {sentimentCounts.netral} ulasan bernada seimbang (pujian disertai catatan perbaikan kecil)
          </p>
        </div>

        <div className="rounded-2xl border border-sentiment-neg/25 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-sentiment-neg">Sentimen Negatif</span>
            <Frown className="h-5 w-5 text-sentiment-neg" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-espresso">
            {kpi.negativePct.toFixed(1)}%
          </div>
          <p className="mt-1 text-xs font-medium text-espresso-muted">
            {sentimentCounts.negatif} ulasan memerlukan tindak lanjut (antrean, parkir, suhu AC, dll.)
          </p>
        </div>
      </div>

      {/* Grafik Proporsi & Tren Sentimen + Distribusi Sentimen per Bintang */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Donut Proporsi Sentimen */}
        <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-card xl:col-span-4">
          <div className="flex items-center gap-2">
            <PieIcon className="h-4 w-4 text-maroon" />
            <h2 className="text-sm font-extrabold text-espresso">Proporsi Sentimen Keseluruhan</h2>
          </div>
          <div className="mt-3 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData.some((d) => d.value > 0) ? pieData : [{ name: 'Kosong', value: 1, color: '#EFE2D3' }]}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={55}
                  outerRadius={88}
                  paddingAngle={3}
                >
                  {(pieData.some((d) => d.value > 0) ? pieData : [{ name: 'Kosong', value: 1, color: '#EFE2D3' }]).map(
                    (entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    )
                  )}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-center text-xs font-semibold text-espresso-muted">
            Skor Sentimen Rata-rata:{' '}
            <strong className="text-espresso">{kpi.avgSentimentScore.toFixed(2)}</strong> (skala -1.00 s/d +1.00)
          </div>
        </div>

        {/* Stacked Bar Tren Sentimen dari Waktu ke Waktu */}
        <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-card xl:col-span-5">
          <h2 className="text-sm font-extrabold text-espresso">
            Tren Sentimen Pelanggan per Periode
          </h2>
          <p className="text-[11.5px] text-espresso-muted">
            Perubahan komposisi ulasan Positif, Netral, dan Negatif
          </p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.trend.points} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1E5D6" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5C3D2E' }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5C3D2E' }} tickLine={false} axisLine={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="positif" name="Positif" stackId="a" fill="#1F8A70" />
                <Bar dataKey="netral" name="Netral" stackId="a" fill="#D99B26" />
                <Bar dataKey="negatif" name="Negatif" stackId="a" fill="#B91C1C" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Korelasi Rating Bintang vs Klasifikasi NLP */}
        <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-card xl:col-span-3">
          <h2 className="text-sm font-extrabold text-espresso">
            Korelasi Bintang vs Teks NLP
          </h2>
          <p className="text-[11.5px] text-espresso-muted">
            Deteksi ulasan 4★ yang tetap menyisipkan keluhan teks
          </p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.sentimentByRating}
                layout="vertical"
                margin={{ top: 4, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#F1E5D6" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#5C3D2E' }} />
                <YAxis type="category" dataKey="star" tick={{ fontSize: 11, fill: '#24140E', fontWeight: 700 }} />
                <Tooltip />
                <Bar dataKey="positif" name="Positif" stackId="s" fill="#1F8A70" />
                <Bar dataKey="netral" name="Netral" stackId="s" fill="#D99B26" />
                <Bar dataKey="negatif" name="Negatif" stackId="s" fill="#B91C1C" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Penjelasan Metodologi NLP Lokal (Untuk Sidang / Presentasi Kuliah) */}
      <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-card">
        <div className="flex items-center gap-2 text-sm font-extrabold text-espresso">
          <BookOpen className="h-4 w-4 text-caramel" />
          <span>Metodologi Hybrid Lexicon NLP Lokal (Biaya Rp 0 — Tanpa API Eksternal)</span>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 text-xs leading-relaxed text-espresso-muted md:grid-cols-3">
          <div className="rounded-xl bg-cream/70 p-3.5">
            <strong className="text-espresso">1. Normalisasi Slang &amp; Negasi:</strong> Kata tidak baku (<em>gak, bgt, mantul, kencang, estetic</em>) dinormalisasi, lalu operator negasi (<em>tidak enak, kurang dingin</em>) membalik polaritas kata sifat secara otomatis.
          </div>
          <div className="rounded-xl bg-cream/70 p-3.5">
            <strong className="text-espresso">2. Hybrid Skor Bintang + Teks:</strong> Skor akhir dihitung dari <code>0.55 × RatingScore + 0.45 × TextLexiconScore</code> (atau 100% skor rating bila pelanggan tidak menulis teks).
          </div>
          <div className="rounded-xl bg-cream/70 p-3.5">
            <strong className="text-espresso">3. Pemisahan Klausa Kontras:</strong> Kalimat bercabang dengan kata hubung (<em>"kopinya enak, <u>tapi</u> parkir sempit"</em>) dipecah per klausa sehingga aspek Kopi tetap Positif dan aspek Parkir terdeteksi Negatif.
          </div>
        </div>
      </div>

      {/* Contoh Ulasan Positif & Negatif */}
      {(topPositive.length > 0 || topNegative.length > 0) && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {topPositive.map((r) => (
            <ReviewCard key={r.review_id} review={r} mapsUrl={settings.mapsUrl} />
          ))}
          {topNegative.map((r) => (
            <ReviewCard key={r.review_id} review={r} mapsUrl={settings.mapsUrl} />
          ))}
        </div>
      )}
    </div>
  );
};
