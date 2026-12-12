import React from 'react';
import { BarChart3, CheckCircle2, AlertTriangle, Sparkles } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Analytics, AspectKey, NavTab } from '../types';

interface AspectsViewProps {
  analytics: Analytics;
  onSelectAspectFilter: (aspect: AspectKey) => void;
  onNavigateTab: (tab: NavTab) => void;
}

const RECOMMENDATIONS: Record<
  AspectKey,
  { good: string; improve: string }
> = {
  kopi_menu: {
    good: 'Pertahankan konsistensi resep signature (Kopi Susu Gula Aren & cemilan pendamping) serta harga ramah mahasiswa.',
    improve: 'Evaluasi takaran rasa manis/konsistensi ekstraksi espresso serta kecepatan penyajian menu makanan saat jam ramai.',
  },
  suasana_tempat: {
    good: 'Vibes malam, pencahayaan hangat, dan area nongkrong mendapat apresiasi tinggi dari pelanggan.',
    improve: 'Perhatikan sirkulasi udara/pendingin ruangan indoor dan kenyamanan kebisingan ketika akhir pekan.',
  },
  pelayanan: {
    good: 'Keramahan staf & barista menjadi salah satu pendorong utama ulasan bintang 5 Gogs Coffee.',
    improve: 'Optimalkan alur antrean kasir pada puncak keramaian (20.00–22.00 WIB) agar waktu tunggu pesanan tetap singkat.',
  },
  fasilitas: {
    good: 'Ketersediaan WiFi stabil & colokan mendukung segmen mahasiswa yang mengerjakan tugas malam.',
    improve: 'Tambahkan titik stopkontak di area outdoor dan cek berkala performa AC serta kebersihan toilet.',
  },
  parkir_akses: {
    good: 'Lokasi strategis di tepi Jl. Raden Saleh Karang Tengah mudah ditemukan dari Google Maps.',
    improve: 'Tata ulang penataan parkir motor pada jam sibuk malam minggu dan beri panduan parkir mobil alternatif.',
  },
};

export const AspectsView: React.FC<AspectsViewProps> = ({
  analytics,
  onSelectAspectFilter,
  onNavigateTab,
}) => {
  const radarData = analytics.aspects.map((a) => ({
    subject: a.name.replace(' (WiFi & Colokan)', ''),
    skor: a.score ?? 0,
    fullMark: 5,
  }));

  return (
    <div className="space-y-6">
      {/* Grafik Perbandingan 5 Aspek Utama */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Radar Skor Aspek */}
        <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-card xl:col-span-5">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-maroon" />
            <h1 className="text-sm font-extrabold text-espresso">
              Peta Kekuatan 5 Aspek Utama Gogs Coffee
            </h1>
          </div>
          <p className="mt-0.5 text-[11.5px] text-espresso-muted">
            Skor rata-rata per aspek (skala 1.0 – 5.0)
          </p>

          <div className="mt-3 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="#EADAC7" />
                <PolarAngleAxis dataKey="subject" tick={{ fontSize: 11.5, fill: '#24140E', fontWeight: 600 }} />
                <PolarRadiusAxis angle={90} domain={[0, 5]} tick={{ fontSize: 10, fill: '#5C3D2E' }} />
                <Radar
                  name="Skor Aspek"
                  dataKey="skor"
                  stroke="#7A1C1C"
                  fill="#C87D55"
                  fillOpacity={0.45}
                />
                <Tooltip formatter={(val: unknown) => [`${val} / 5.0`, 'Skor Aspek']} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Stacked Bar Distribusi Sentimen per Aspek */}
        <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-card xl:col-span-7">
          <h2 className="text-sm font-extrabold text-espresso">
            Rincian Sentimen Pelanggan pada 5 Aspek Coffee Shop
          </h2>
          <p className="text-[11.5px] text-espresso-muted">
            Jumlah penyebutan Positif, Netral, dan Negatif di setiap aspek layanan
          </p>

          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.aspects}
                layout="vertical"
                margin={{ top: 6, right: 18, left: 16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#F1E5D6" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#5C3D2E' }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={150}
                  tick={{ fontSize: 11.5, fill: '#24140E', fontWeight: 600 }}
                />
                <Tooltip />
                <Legend />
                <Bar dataKey="positif" name="Positif" stackId="a" fill="#1F8A70" />
                <Bar dataKey="netral" name="Netral" stackId="a" fill="#D99B26" />
                <Bar dataKey="negatif" name="Negatif" stackId="a" fill="#B91C1C" radius={[0, 5, 5, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 5 Kartu Detail & Rekomendasi Manajerial Otomatis */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {analytics.aspects.map((asp) => {
          const needsAttention = asp.negativePct >= 30 || (asp.score !== null && asp.score < 3.8);
          const rec = RECOMMENDATIONS[asp.key];

          return (
            <div
              key={asp.key}
              className="flex flex-col justify-between rounded-2xl border border-cream-border bg-white p-5 shadow-card"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-espresso">{asp.name}</h3>
                    <span className="text-[11.5px] font-medium text-espresso-muted">
                      Disebut dalam {asp.mentions} ulasan
                    </span>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-extrabold text-espresso">
                      {asp.score !== null ? `${asp.score.toFixed(1)}★` : '—'}
                    </div>
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                        needsAttention
                          ? 'bg-sentiment-negBg text-sentiment-neg'
                          : 'bg-sentiment-posBg text-sentiment-pos'
                      }`}
                    >
                      {asp.mentions === 0
                        ? 'Belum ada data'
                        : needsAttention
                          ? `${Math.round(asp.negativePct)}% Keluhan`
                          : `${Math.round(asp.positivePct)}% Positif`}
                    </span>
                  </div>
                </div>

                {/* Kata pemicu teratas */}
                {asp.topTerms.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {asp.topTerms.map((t) => (
                      <span
                        key={t.term}
                        className="rounded-lg border border-cream-border bg-cream px-2 py-0.5 text-[11px] font-semibold text-espresso-muted"
                      >
                        {t.term} ({t.count})
                      </span>
                    ))}
                  </div>
                )}

                {/* Rekomendasi */}
                <div className="mt-4 rounded-xl bg-cream/70 p-3 text-xs leading-relaxed text-espresso-muted">
                  <div className="flex items-center gap-1.5 font-bold text-espresso">
                    {needsAttention ? (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5 text-sentiment-neg" />
                        <span>Rekomendasi Perbaikan:</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-sentiment-pos" />
                        <span>Insight Manajerial:</span>
                      </>
                    )}
                  </div>
                  <p className="mt-1">{needsAttention ? rec.improve : rec.good}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onSelectAspectFilter(asp.key);
                  onNavigateTab('ulasan');
                }}
                className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl border border-cream-border bg-cream px-3 py-2 text-xs font-bold text-espresso transition hover:border-caramel hover:bg-cream-muted"
              >
                <Sparkles className="h-3.5 w-3.5 text-caramel" />
                <span>Lihat Ulasan Aspek {asp.name}</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
