import React from 'react';
import { Award, ExternalLink, Globe, MessageCircleReply, QrCode, ShieldCheck, Sparkles, Star } from 'lucide-react';
import { ASPECT_LABELS } from '../api';
import type { AspectKey, Review, Sentiment } from '../types';

interface ReviewCardProps {
  review: Review;
  isHighlighted?: boolean;
  mapsUrl?: string;
  onClickKeyword?: (term: string) => void;
  compact?: boolean;
}

const SENTIMENT_STYLE: Record<
  Sentiment,
  { label: string; badgeClass: string }
> = {
  positif: {
    label: 'Positif',
    badgeClass: 'bg-sentiment-posBg text-sentiment-pos border border-sentiment-pos/25',
  },
  netral: {
    label: 'Netral',
    badgeClass: 'bg-sentiment-neuBg text-sentiment-neu border border-sentiment-neu/30',
  },
  negatif: {
    label: 'Negatif',
    badgeClass: 'bg-sentiment-negBg text-sentiment-neg border border-sentiment-neg/25',
  },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() || '').join('') || 'GC';
}

export const ReviewCard: React.FC<ReviewCardProps> = ({
  review,
  isHighlighted = false,
  mapsUrl,
  onClickKeyword,
  compact = false,
}) => {
  const sStyle = SENTIMENT_STYLE[review.sentiment];
  const aspectEntries = Object.entries(review.aspects) as Array<
    [AspectKey, NonNullable<Review['aspects'][AspectKey]>]
  >;

  return (
    <article
      className={`relative flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-card transition-all hover:border-caramel/60 ${
        isHighlighted
          ? 'animate-review-arrival border-caramel'
          : 'border-cream-border'
      }`}
    >
      {isHighlighted && (
        <span className="absolute -top-2.5 right-4 inline-flex items-center gap-1 rounded-full bg-maroon px-2.5 py-0.5 text-[10.5px] font-bold text-white shadow">
          <Sparkles className="h-3 w-3 text-caramel-gold" />
          Baru Masuk (Real-Time)
        </span>
      )}

      <div>
        {/* Header Pengulas */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {review.author_photo ? (
              <img
                src={review.author_photo}
                alt={review.author_name}
                referrerPolicy="no-referrer"
                className="h-9 w-9 shrink-0 rounded-full border border-cream-border object-cover"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-maroon to-caramel text-xs font-bold text-white">
                {getInitials(review.author_name)}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h4 className="truncate text-[13.5px] font-bold text-espresso">
                  {review.author_name}
                </h4>
                {review.author_badge?.toLowerCase().includes('local guide') && (
                  <span className="inline-flex items-center gap-0.5 rounded-md bg-caramel-light px-1.5 py-0.5 text-[10px] font-semibold text-maroon">
                    <Award className="h-2.5 w-2.5" />
                    Local Guide
                  </span>
                )}
              </div>

              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-espresso-muted">
                <span className="inline-flex items-center gap-0.5 font-bold text-caramel-gold">
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <Star
                      key={idx}
                      className={`h-3 w-3 ${
                        idx < review.rating
                          ? 'fill-caramel-gold text-caramel-gold'
                          : 'fill-gray-200 text-gray-200'
                      }`}
                    />
                  ))}
                </span>
                <span>•</span>
                <span>{review.relative_time}</span>
              </div>
            </div>
          </div>

          {/* Sumber data kecil */}
          <span
            className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
              review.source === 'live'
                ? 'bg-cream text-espresso-muted border border-cream-border'
                : review.source === 'simulasi'
                  ? 'bg-maroon-soft text-maroon border border-maroon/20'
                  : 'bg-caramel-light text-espresso-muted'
            }`}
            title={
              review.source === 'live'
                ? 'Ditarik langsung oleh Playwright Scraper dari Google Maps'
                : review.source === 'simulasi'
                  ? 'Disuntikkan melalui fitur Simulasi Ulasan Baru (SSE)'
                  : 'Data awal (Demo Seed)'
            }
          >
            {review.source === 'live' ? 'Maps Live' : review.source === 'simulasi' ? 'Simulasi SSE' : 'Demo Seed'}
          </span>
        </div>

        {/* Isi Ulasan */}
        <p className="mt-3 text-[13px] leading-relaxed text-espresso/90">
          {review.review_text ? (
            review.review_text
          ) : (
            <span className="italic text-espresso-muted">
              (Pelanggan memberikan rating {review.rating} bintang tanpa teks ulasan)
            </span>
          )}
        </p>

        {/* Aspek & Kata Kunci (pada tampilan non-compact atau jika tersedia) */}
        {!compact && (aspectEntries.length > 0 || review.keywords.length > 0) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {aspectEntries.map(([key, val]) => (
              <span
                key={key}
                className="inline-flex items-center gap-1 rounded-lg border border-cream-border bg-cream/80 px-2 py-0.5 text-[10.5px] font-semibold text-espresso-muted"
              >
                <span>{ASPECT_LABELS[key]}</span>
                <span className="text-caramel">({val.score.toFixed(1)})</span>
              </span>
            ))}

            {review.keywords.slice(0, 5).map((kw) => (
              <button
                key={`${kw.term}-${kw.sentiment}`}
                type="button"
                onClick={() => onClickKeyword?.(kw.term)}
                className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold transition hover:opacity-80 ${
                  kw.sentiment === 'positif'
                    ? 'bg-sentiment-posBg text-sentiment-pos'
                    : kw.sentiment === 'negatif'
                      ? 'bg-sentiment-negBg text-sentiment-neg'
                      : 'bg-sentiment-neuBg text-sentiment-neu'
                }`}
              >
                #{kw.term}
              </button>
            ))}
          </div>
        )}

        {/* Balasan Pemilik jika ada di Google Maps */}
        {review.owner_reply && (
          <div className="mt-3 rounded-xl border border-cream-border bg-cream/70 p-2.5 text-xs text-espresso-muted">
            <div className="flex items-center gap-1.5 font-bold text-espresso">
              <MessageCircleReply className="h-3.5 w-3.5 text-maroon" />
              <span>Balasan Gogs Coffee</span>
            </div>
            <p className="mt-1 leading-relaxed">{review.owner_reply}</p>
          </div>
        )}
      </div>

      {/* Footer Kartu: Badge Sentimen + Badge Asal Pengunjung (QR vs GMaps) + Aksi Buka di Maps */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-cream-border/70 pt-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${sStyle.badgeClass}`}>
            {sStyle.label}
          </span>

          {review.qr_origin === 'qr_verified' ? (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-sentiment-pos/35 bg-sentiment-posBg px-2.5 py-0.5 text-[10.5px] font-bold text-sentiment-pos"
              title={`Nama pengulas cocok dengan check-in Halaman Sapaan QR (${review.qr_matched_name || review.author_name})`}
            >
              <ShieldCheck className="h-3 w-3" />
              <span>Scan QR (Terverifikasi)</span>
            </span>
          ) : review.qr_origin === 'qr_time' ? (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-caramel/40 bg-caramel-light px-2.5 py-0.5 text-[10.5px] font-bold text-maroon"
              title="Ulasan masuk dalam rentang 60 menit setelah pengunjung memindai Poster QR Gogs Coffee"
            >
              <QrCode className="h-3 w-3 text-maroon" />
              <span>Scan QR (Waktu Cocok)</span>
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-cream-border bg-cream/70 px-2 py-0.5 text-[10.5px] font-semibold text-espresso-muted"
              title="Ulasan ditulis langsung melalui Google Maps tanpa catatan scan QR yang berdekatan"
            >
              <Globe className="h-2.5 w-2.5" />
              <span>Langsung GMaps</span>
            </span>
          )}
        </div>

        {mapsUrl && (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-cream-border bg-cream/60 px-2.5 py-1 text-[11px] font-semibold text-espresso transition hover:border-caramel hover:bg-cream"
          >
            <span>Lihat di Maps</span>
            <ExternalLink className="h-3 w-3 text-caramel" />
          </a>
        )}
      </div>
    </article>
  );
};
