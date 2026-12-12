import React from 'react';
import { Hash, X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Analytics, Review, SettingsPayload } from '../types';
import { ReviewCard } from './ReviewCard';

interface KeywordsViewProps {
  analytics: Analytics;
  reviews: Review[];
  settings: SettingsPayload;
  activeKeyword: string;
  onSelectKeyword: (kw: string) => void;
}

export const KeywordsView: React.FC<KeywordsViewProps> = ({
  analytics,
  reviews,
  settings,
  activeKeyword,
  onSelectKeyword,
}) => {
  const combinedTop = [
    ...analytics.keywords.positif,
    ...analytics.keywords.netral,
    ...analytics.keywords.negatif,
  ]
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  return (
    <div className="space-y-6">
      {/* Header & Grafik Frekuensi 12 Kata Kunci Teratas */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-card xl:col-span-5">
          <div className="flex items-center gap-2">
            <Hash className="h-4 w-4 text-maroon" />
            <h1 className="text-sm font-extrabold text-espresso">
              12 Kata Kunci &amp; Frasa Paling Sering Muncul
            </h1>
          </div>
          <p className="mt-0.5 text-[11.5px] text-espresso-muted">
            Hasil ekstraksi frasa topik + kata sifat dari ulasan Gogs Coffee
          </p>

          <div className="mt-4 h-80">
            {combinedTop.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-espresso-muted">
                Belum ada kata kunci terekstrak
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={combinedTop}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1E5D6" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#5C3D2E' }} />
                  <YAxis
                    type="category"
                    dataKey="term"
                    width={118}
                    tick={{ fontSize: 11.5, fill: '#24140E', fontWeight: 600 }}
                  />
                  <Tooltip
                    formatter={(val: unknown) => [`${val} kemunculan`, 'Frekuensi']}
                  />
                  <Bar
                    dataKey="count"
                    radius={[0, 6, 6, 0]}
                    onClick={(entry) => {
                      if (entry?.term) {
                        onSelectKeyword(activeKeyword === entry.term ? '' : String(entry.term));
                      }
                    }}
                    className="cursor-pointer"
                  >
                    {combinedTop.map((item, idx) => (
                      <Cell
                        key={idx}
                        fill={
                          item.sentiment === 'positif'
                            ? '#1F8A70'
                            : item.sentiment === 'negatif'
                              ? '#B91C1C'
                              : '#D99B26'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Cloud Kata Kunci per Kategori Sentimen */}
        <div className="space-y-4 xl:col-span-7">
          {(
            [
              {
                key: 'positif',
                title: 'Kata Kunci Positif (Kekuatan Gogs Coffee)',
                list: analytics.keywords.positif,
                pill: 'border-sentiment-pos/30 bg-sentiment-posBg text-sentiment-pos hover:border-sentiment-pos',
                activePill: 'border-sentiment-pos bg-sentiment-pos text-white',
              },
              {
                key: 'netral',
                title: 'Kata Kunci Netral (Persepsi Umum)',
                list: analytics.keywords.netral,
                pill: 'border-sentiment-neu/35 bg-sentiment-neuBg text-sentiment-neu hover:border-sentiment-neu',
                activePill: 'border-sentiment-neu bg-sentiment-neu text-white',
              },
              {
                key: 'negatif',
                title: 'Kata Kunci Negatif (Area Perbaikan Prioritas)',
                list: analytics.keywords.negatif,
                pill: 'border-sentiment-neg/30 bg-sentiment-negBg text-sentiment-neg hover:border-sentiment-neg',
                activePill: 'border-sentiment-neg bg-sentiment-neg text-white',
              },
            ] as const
          ).map((group) => (
            <div
              key={group.key}
              className="rounded-2xl border border-cream-border bg-white p-5 shadow-card"
            >
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-espresso">
                {group.title} ({group.list.length})
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {group.list.length === 0 ? (
                  <span className="text-xs text-espresso-muted">
                    Tidak ada kata kunci pada kategori ini.
                  </span>
                ) : (
                  group.list.map((kw) => {
                    const active = activeKeyword === kw.term;
                    return (
                      <button
                        key={kw.term}
                        type="button"
                        onClick={() => onSelectKeyword(active ? '' : kw.term)}
                        className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                          active ? group.activePill : group.pill
                        }`}
                      >
                        {kw.term} ({kw.count})
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Daftar Ulasan Terkait Kata Kunci Terpilih */}
      <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-espresso">
            {activeKeyword
              ? `Ulasan yang Memuat Kata Kunci "#${activeKeyword}" (${reviews.length})`
              : `Contoh Ulasan Terbaru (${Math.min(6, reviews.length)}) — Klik kata kunci di atas untuk memfilter`}
          </h2>
          {activeKeyword && (
            <button
              type="button"
              onClick={() => onSelectKeyword('')}
              className="inline-flex items-center gap-1 rounded-full bg-maroon px-3 py-1 text-xs font-bold text-white"
            >
              <span>Reset #{activeKeyword}</span>
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {reviews.slice(0, activeKeyword ? 12 : 6).map((r) => (
            <ReviewCard
              key={r.review_id}
              review={r}
              mapsUrl={settings.mapsUrl}
              onClickKeyword={(t) => onSelectKeyword(activeKeyword === t ? '' : t)}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
