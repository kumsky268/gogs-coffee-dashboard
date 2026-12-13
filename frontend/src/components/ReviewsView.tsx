import React from 'react';
import { Filter, Globe, MessageSquareQuote, QrCode, RotateCcw, Sparkles, Star } from 'lucide-react';
import { ASPECT_LABELS } from '../api';
import type { AspectKey, QrStats, Review, Sentiment, SettingsPayload } from '../types';
import { ReviewCard } from './ReviewCard';

interface ReviewsViewProps {
  reviews: Review[];
  totalInRange: number;
  settings: SettingsPayload;
  highlightedIds: Set<string>;
  activeSentiment: Sentiment | null;
  onSelectSentiment: (s: Sentiment | null) => void;
  activeAspect: AspectKey | null;
  onSelectAspect: (a: AspectKey | null) => void;
  activeRating: number | null;
  onSelectRating: (r: number | null) => void;
  activeOrigin: 'qr' | 'direct' | null;
  onSelectOrigin: (o: 'qr' | 'direct' | null) => void;
  qrStats?: QrStats;
  activeKeyword: string;
  onSelectKeyword: (kw: string) => void;
  sortBy: 'terbaru' | 'terlama' | 'rating_tinggi' | 'rating_rendah';
  onSortChange: (s: 'terbaru' | 'terlama' | 'rating_tinggi' | 'rating_rendah') => void;
  onResetFilters: () => void;
  onQuickSimulate: () => void;
  isAdmin?: boolean;
}

export const ReviewsView: React.FC<ReviewsViewProps> = ({
  reviews,
  totalInRange,
  settings,
  highlightedIds,
  activeSentiment,
  onSelectSentiment,
  activeAspect,
  onSelectAspect,
  activeRating,
  onSelectRating,
  activeOrigin,
  onSelectOrigin,
  qrStats,
  activeKeyword,
  onSelectKeyword,
  sortBy,
  onSortChange,
  onResetFilters,
  onQuickSimulate,
  isAdmin = true,
}) => {
  const hasActiveFilter =
    Boolean(activeSentiment) ||
    Boolean(activeAspect) ||
    Boolean(activeRating) ||
    Boolean(activeOrigin) ||
    Boolean(activeKeyword);

  const qrMatchedTotal = qrStats
    ? qrStats.matchedReviewsVerified + qrStats.matchedReviewsTime
    : 0;

  return (
    <div className="space-y-5">
      {/* Header & Filter Lengkap */}
      <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-card">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cream text-maroon">
              <MessageSquareQuote className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-espresso">
                Ulasan Google Maps — Gogs Coffee ({reviews.length} dari {totalInRange} ulasan)
              </h1>
              <p className="text-xs text-espresso-muted">
                Telusuri seluruh ulasan berdasarkan sentimen, rating bintang, aspek coffee shop, atau kata kunci populer
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={onQuickSimulate}
                className="inline-flex items-center gap-1.5 rounded-xl bg-maroon-soft px-3 py-1.5 text-xs font-bold text-maroon transition hover:bg-maroon hover:text-white"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Simulasi Ulasan Baru</span>
              </button>
            )}

            {hasActiveFilter && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cream-border bg-cream px-3 py-1.5 text-xs font-bold text-espresso hover:border-caramel"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Filter</span>
              </button>
            )}
          </div>
        </div>

        {/* Baris Kontrol Filter */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-cream-border pt-4">
          <span className="inline-flex items-center gap-1 text-xs font-bold text-espresso-muted">
            <Filter className="h-3.5 w-3.5" />
            Filter:
          </span>

          {/* Sentimen */}
          <div className="flex items-center gap-1 rounded-xl border border-cream-border bg-cream p-1 text-xs font-semibold">
            {(
              [
                { k: null, l: 'Semua' },
                { k: 'positif', l: 'Positif' },
                { k: 'netral', l: 'Netral' },
                { k: 'negatif', l: 'Negatif' },
              ] as Array<{ k: Sentiment | null; l: string }>
            ).map((item) => (
              <button
                key={String(item.k)}
                type="button"
                onClick={() => onSelectSentiment(item.k)}
                className={`rounded-lg px-2.5 py-1 transition ${
                  activeSentiment === item.k
                    ? 'bg-white font-bold text-espresso shadow-sm'
                    : 'text-espresso-muted hover:text-espresso'
                }`}
              >
                {item.l}
              </button>
            ))}
          </div>

          {/* Filter Asal Pengunjung (Scan QR vs Langsung GMaps) */}
          <div className="flex items-center gap-1 rounded-xl border border-cream-border bg-cream p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onSelectOrigin(null)}
              className={`rounded-lg px-2.5 py-1 transition ${
                activeOrigin === null
                  ? 'bg-white font-bold text-espresso shadow-sm'
                  : 'text-espresso-muted hover:text-espresso'
              }`}
            >
              Semua Asal
            </button>
            <button
              type="button"
              onClick={() => onSelectOrigin(activeOrigin === 'qr' ? null : 'qr')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                activeOrigin === 'qr'
                  ? 'bg-sentiment-pos font-bold text-white shadow-sm'
                  : 'text-espresso-muted hover:text-espresso'
              }`}
            >
              <QrCode className="h-3 w-3" />
              <span>Scan QR ({qrMatchedTotal})</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectOrigin(activeOrigin === 'direct' ? null : 'direct')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                activeOrigin === 'direct'
                  ? 'bg-espresso font-bold text-white shadow-sm'
                  : 'text-espresso-muted hover:text-espresso'
              }`}
            >
              <Globe className="h-3 w-3" />
              <span>Langsung GMaps ({qrStats?.directReviews ?? totalInRange})</span>
            </button>
          </div>

          {/* Bintang */}
          <div className="flex items-center gap-1 rounded-xl border border-cream-border bg-cream p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onSelectRating(null)}
              className={`rounded-lg px-2 py-1 ${
                activeRating === null ? 'bg-white font-bold text-espresso shadow-sm' : 'text-espresso-muted'
              }`}
            >
              Semua ★
            </button>
            {[5, 4, 3, 2, 1].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => onSelectRating(activeRating === st ? null : st)}
                className={`inline-flex items-center gap-0.5 rounded-lg px-2 py-1 ${
                  activeRating === st
                    ? 'bg-caramel font-bold text-white shadow-sm'
                    : 'text-espresso-muted hover:text-espresso'
                }`}
              >
                <span>{st}</span>
                <Star className="h-3 w-3 fill-current" />
              </button>
            ))}
          </div>

          {/* Aspek */}
          <select
            value={activeAspect ?? ''}
            onChange={(e) =>
              onSelectAspect((e.target.value || null) as AspectKey | null)
            }
            aria-label="Filter berdasarkan aspek"
            className="rounded-xl border border-cream-border bg-white px-3 py-1.5 text-xs font-semibold text-espresso focus:border-caramel focus:outline-none"
          >
            <option value="">Semua Aspek (5 Aspek)</option>
            {(Object.keys(ASPECT_LABELS) as AspectKey[]).map((key) => (
              <option key={key} value={key}>
                {ASPECT_LABELS[key]}
              </option>
            ))}
          </select>

          {/* Urutan */}
          <select
            value={sortBy}
            onChange={(e) =>
              onSortChange(
                e.target.value as 'terbaru' | 'terlama' | 'rating_tinggi' | 'rating_rendah'
              )
            }
            aria-label="Urutkan ulasan"
            className="ml-auto rounded-xl border border-cream-border bg-white px-3 py-1.5 text-xs font-semibold text-espresso focus:border-caramel focus:outline-none"
          >
            <option value="terbaru">Urutkan: Terbaru</option>
            <option value="terlama">Urutkan: Terlama</option>
            <option value="rating_tinggi">Rating: Tertinggi (5★ → 1★)</option>
            <option value="rating_rendah">Rating: Terendah (1★ → 5★)</option>
          </select>
        </div>

        {activeKeyword && (
          <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-maroon px-3 py-1 text-xs font-bold text-white">
            <span>Filter Kata Kunci: #{activeKeyword}</span>
            <button type="button" onClick={() => onSelectKeyword('')} className="underline">
              Hapus
            </button>
          </div>
        )}
      </div>

      {/* Daftar Kartu Ulasan */}
      {reviews.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-cream-border bg-white p-10 text-center">
          <p className="text-sm font-bold text-espresso">
            Tidak ditemukan ulasan yang sesuai filter
          </p>
          <p className="mt-1 text-xs text-espresso-muted">
            Klik Reset Filter untuk kembali menampilkan seluruh ulasan Gogs Coffee.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {reviews.map((rev) => (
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
    </div>
  );
};
