export type Sentiment = 'positif' | 'netral' | 'negatif';

export type AspectKey = 'kopi_menu' | 'suasana_tempat' | 'pelayanan' | 'fasilitas' | 'parkir_akses';

export type ReviewSource = 'live' | 'seed' | 'simulasi';

export type QrOrigin = 'qr_verified' | 'qr_time' | 'direct_gmaps';

export interface QrScan {
  id: number;
  cid: string;
  visitor_name: string | null;
  device_type: 'Android' | 'iPhone/iOS' | 'Desktop/Lainnya';
  user_agent: string;
  scanned_at: string;
  continued_at: string | null;
}

export interface QrStats {
  totalScans: number;
  todayScans: number;
  namedCheckins: number;
  continuedToMaps: number;
  matchedReviewsVerified: number;
  matchedReviewsTime: number;
  directReviews: number;
  recentScans: QrScan[];
}

export interface AspectResult {
  sentiment: Sentiment;
  /** Skor aspek skala 1–5 */
  score: number;
  terms: string[];
}

export interface KeywordHit {
  term: string;
  sentiment: Sentiment;
}

export interface SentimentResult {
  sentiment: Sentiment;
  /** Skor gabungan -1 .. 1 */
  score: number;
  textScore: number;
  aspects: Partial<Record<AspectKey, AspectResult>>;
  keywords: KeywordHit[];
  qr_origin?: QrOrigin;
  qr_matched_name?: string | null;
  qr_scanned_at?: string | null;
}

/** Data mentah hasil scraping / seed sebelum dianalisis. */
export interface RawReview {
  review_id?: string;
  author_name: string;
  author_badge: string | null;
  author_photo: string | null;
  rating: number;
  review_text: string;
  relative_time: string;
  owner_reply: string | null;
}

export interface Review {
  review_id: string;
  cid: string;
  author_name: string;
  author_badge: string | null;
  author_photo: string | null;
  rating: number;
  review_text: string;
  relative_time: string;
  published_at: string;
  scraped_at: string;
  owner_reply: string | null;
  source: ReviewSource;
  sentiment: Sentiment;
  sentiment_score: number;
  aspects: Partial<Record<AspectKey, AspectResult>>;
  keywords: KeywordHit[];
  qr_origin?: QrOrigin;
  qr_matched_name?: string | null;
  qr_scanned_at?: string | null;
}

export interface PopularHour {
  hour: number;
  value: number;
}

export type StarDistribution = Record<'1' | '2' | '3' | '4' | '5', number>;

export interface PlaceProfile {
  cid: string;
  name: string | null;
  address: string | null;
  rating: number | null;
  total_reviews: number | null;
  popular_times: PopularHour[] | null;
  star_distribution?: StarDistribution | null;
  place_url?: string | null;
  updated_at: string;
}

export interface ScrapeLog {
  id: number;
  cid: string;
  trigger: string;
  status: 'sukses' | 'gagal' | 'captcha' | 'simulasi' | 'seed';
  started_at: string;
  finished_at: string;
  duration_ms: number;
  found: number;
  inserted: number;
  message: string;
}

export type RangeKey = '7d' | '30d' | '90d' | '180d' | '365d' | 'all';

export type UserRole = 'admin' | 'user';

export interface AccountUser {
  id: number;
  username: string;
  display_name: string;
  role: UserRole;
  created_at: string;
}
