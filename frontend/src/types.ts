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

export type RangeKey = '7d' | '30d' | '90d' | '180d' | '365d' | 'all';

export type UserRole = 'admin' | 'user';

export interface AccountUser {
  id: number;
  username: string;
  display_name: string;
  role: UserRole;
  created_at: string;
}

export type NavTab =
  | 'overview'
  | 'ulasan'
  | 'sentimen'
  | 'kata_kunci'
  | 'aspek'
  | 'poster_qr'
  | 'pengaturan';

export interface AspectResult {
  sentiment: Sentiment;
  score: number;
  terms: string[];
}

export interface KeywordHit {
  term: string;
  sentiment: Sentiment;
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

export interface BusinessInfo {
  name: string;
  address: string;
  shortLocation: string;
  instagram: string;
  hoursLabel: string;
  openHour: number;
  closeHour: number;
  closedDay: number;
  mapsUrl?: string;
  cid?: string;
}

export interface TrendPoint {
  label: string;
  start: string;
  count: number;
  avgRating: number | null;
  positif: number;
  netral: number;
  negatif: number;
}

export interface AspectSummary {
  key: AspectKey;
  name: string;
  mentions: number;
  score: number | null;
  positif: number;
  netral: number;
  negatif: number;
  positivePct: number;
  neutralPct: number;
  negativePct: number;
  dominant: Sentiment;
  topTerms: Array<{ term: string; count: number }>;
}

export interface KeywordSummary {
  term: string;
  sentiment: Sentiment;
  count: number;
}

export interface RatingDistItem {
  star: number;
  count: number;
  pct: number;
}

export interface Analytics {
  generatedAt: string;
  range: RangeKey;
  business: BusinessInfo;
  profile: {
    name: string;
    address: string;
    rating: number | null;
    totalReviews: number | null;
    updatedAt: string | null;
  };
  dataSource: 'live' | 'seed' | 'simulasi' | 'kosong';
  sourceCounts: {
    live: number;
    seed: number;
    simulasi: number;
  };
  kpi: {
    overallRating: number | null;
    totalReviewsProfile: number | null;
    trackedInRange: number;
    trackedAll: number;
    avgRatingInRange: number | null;
    newInPeriod: number;
    previousPeriod: number;
    growthPct: number;
    positivePct: number;
    neutralPct: number;
    negativePct: number;
    avgSentimentScore: number;
  };
  sentimentCounts: Record<Sentiment, number>;
  sentimentByRating: Array<{
    star: string;
    positif: number;
    netral: number;
    negatif: number;
  }>;
  ratingDistribution: RatingDistItem[];
  officialRatingDistribution: RatingDistItem[] | null;
  trend: {
    granularity: 'day' | 'week' | 'month' | 'quarter';
    points: TrendPoint[];
  };
  aspects: AspectSummary[];
  keywords: {
    positif: KeywordSummary[];
    netral: KeywordSummary[];
    negatif: KeywordSummary[];
  };
  peakHours: {
    source: 'google' | 'estimasi';
    data: Array<{ hour: number; label: string; value: number }>;
  };
  qrStats: QrStats;
  lastSync: ScrapeLog | null;
}

export interface SettingsPayload {
  cid: string;
  qrUrl: string;
  intervalMinutes: number;
  mapsUrl: string;
  qrTargetUrl: string;
  apifyConfigured?: boolean;
  apifyTokenMasked?: string;
  apifyActorId?: string;
  apifyAutoSync?: boolean;
  lanIp?: string | null;
  publicBaseUrl?: string;
  business: BusinessInfo;
}

export interface SyncState {
  isScraping: boolean;
  intervalMinutes: number;
  nextRunAt: string | null;
  cid: string;
  lastLog: ScrapeLog | null;
}

export interface GoogleAuthStatus {
  hasProfile: boolean;
  loginWindowOpen: boolean;
  browserName: string;
  channel: 'chrome' | 'msedge' | 'chromium';
  profileDir: string;
}

export interface DashboardPayload {
  analytics: Analytics;
  reviews: Review[];
  settings: SettingsPayload;
  syncState: SyncState;
  authStatus?: GoogleAuthStatus;
  logs: ScrapeLog[];
  users?: AccountUser[];
}
