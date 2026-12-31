export type ProductType = 'app' | 'game';
export type PlatformType = 'desktop' | 'mobile' | 'tablet';
export type SubmissionStatus = 'pending' | 'approved' | 'rejected';
export type SubmissionKind = 'submit' | 'claim';
export type NavTab = 'home' | 'discover' | 'apps' | 'games' | 'submit';

export const FACEBOOK_GROUP_URL = 'https://www.facebook.com/groups/2340575896850714';

export const PLATFORM_OPTIONS: Array<{ id: PlatformType; label: string }> = [
  { id: 'desktop', label: 'Máy tính' },
  { id: 'mobile', label: 'Điện thoại' },
  { id: 'tablet', label: 'Máy tính bảng' },
];

export const DEFAULT_PLATFORMS: PlatformType[] = ['mobile', 'desktop'];

export const ADMIN_EMAIL = 'lavandung13062007@gmail.com';

// Synchronized verbatim with firebase-blueprint.json
export const SCHEMA_LIMITS = {
  CATEGORY_NAME_MIN: 1,
  CATEGORY_NAME_MAX: 50,
  GENRE_MAX: 40,
  MAX_GENRES: 30,
  EMOJI_MAX: 16,
  IMAGE_MAX: 200_000,
  SCREENSHOT_MAX: 75_000,
  MAX_SCREENSHOTS: 10,
  PRODUCT_TITLE_MIN: 1,
  PRODUCT_TITLE_MAX: 80,
  PRODUCT_DESC_MAX: 1000,
  URL_MIN: 8,
  URL_MAX: 500,
  AUTHOR_MAX: 60,
  REVIEW_AUTHOR_MAX: 40,
  REVIEW_COMMENT_MAX: 300,
  ID_MAX: 64,
  ZALO_MIN: 8,
  ZALO_MAX: 20,
  CONTACT_MIN: 3,
  CONTACT_MAX: 300,
  NOTE_MAX: 500,
} as const;

export const URL_PATTERN = /^https?:\/\/.+/;
export const DATA_IMAGE_PATTERN = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const ZALO_PATTERN = /^[0-9+\s-]{8,20}$/;

export function isValidImageValue(val: string, maxLen: number = SCHEMA_LIMITS.IMAGE_MAX): boolean {
  if (val === '') return true;
  if (val.length > maxLen) return false;
  return (
    val.startsWith('/src/assets/images/') ||
    val.startsWith('/legacy-media/') ||
    URL_PATTERN.test(val) ||
    DATA_IMAGE_PATTERN.test(val)
  );
}

export interface CategoryDoc {
  id: string;
  name: string;
  type: ProductType;
  order: number;
  iconEmoji: string;
  bgImage: string;
  genres: string[];
  createdAt?: number;
}

export interface ProductDoc {
  id: string;
  title: string;
  description: string;
  url: string;
  type: ProductType;
  categoryId: string;
  genre: string;
  platforms: PlatformType[];
  coverImage: string;
  screenshots: string[];
  hasMedia?: boolean;
  authorName: string;
  isPinned: boolean;
  pinStartAt: number;
  pinEndAt: number;
  pinKeepAfterExpiry: boolean;
  isDeleted: boolean;
  isPublishedToFeed: boolean;
  feedPublishedAt?: number;
  visitCount: number;
  lastVisitorId: string;
  likeCount: number;
  lastLikerId: string;
  ratingSum: number;
  ratingCount: number;
  lastReviewerId: string;
  createdAt?: number;
  updatedAt?: number;
}

export interface ProductMediaDoc {
  coverImage: string;
  screenshots: string[];
  updatedAt?: number;
}

export interface ReviewDoc {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  deviceId: string;
  createdAt?: number;
}

export interface SubmissionDoc {
  id: string;
  appUrl: string;
  zaloPhone: string;
  kind?: SubmissionKind;
  productId?: string;
  productTitle?: string;
  note?: string;
  status: SubmissionStatus;
  createdAt?: number;
  updatedAt?: number;
}

export interface CoverPreset {
  id: string;
  label: string;
  src: string;
}

export const COVER_PRESETS: CoverPreset[] = [
  {
    id: 'minimal-tool',
    label: 'Công cụ tối giản',
    src: '/src/assets/images/cover_minimal_tool_1798109529636.jpg',
  },
  {
    id: 'editorial-app',
    label: 'Sáng tạo & Thiết kế',
    src: '/src/assets/images/cover_editorial_app_1798109529682.jpg',
  },
  {
    id: 'puzzle-game',
    label: 'Giải đố & Chiến thuật',
    src: '/src/assets/images/cover_puzzle_game_1798109530040.jpg',
  },
  {
    id: 'arcade-game',
    label: 'Arcade & Hành động',
    src: '/src/assets/images/cover_arcade_game_1798109530766.jpg',
  },
];

export const DEFAULT_CATEGORIES: Array<{
  id: string;
  name: string;
  type: ProductType;
  order: number;
  iconEmoji: string;
}> = [
  { id: 'app-cong-cu', name: 'Công cụ', type: 'app', order: 1, iconEmoji: '🛠️' },
  { id: 'app-nang-suat', name: 'Năng suất', type: 'app', order: 2, iconEmoji: '⚡' },
  { id: 'app-hoc-tap', name: 'Học tập', type: 'app', order: 3, iconEmoji: '📚' },
  { id: 'app-thiet-ke', name: 'Thiết kế', type: 'app', order: 4, iconEmoji: '🎨' },
  { id: 'app-ai', name: 'Tự động hóa & AI', type: 'app', order: 5, iconEmoji: '🤖' },
  { id: 'game-giai-do', name: 'Giải đố', type: 'game', order: 1, iconEmoji: '🧩' },
  { id: 'game-arcade', name: 'Arcade', type: 'game', order: 2, iconEmoji: '🕹️' },
  { id: 'game-chien-thuat', name: 'Chiến thuật', type: 'game', order: 3, iconEmoji: '♟️' },
  { id: 'game-thu-gian', name: 'Thư giãn', type: 'game', order: 4, iconEmoji: '☕' },
];

export function formatRelativeDate(timestampMs?: number): string {
  if (!timestampMs) return 'Vừa đăng';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 60) return 'Vừa xong';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;
  const diffDays = Math.floor(diffSec / 86400);
  if (diffDays < 30) return `${diffDays} ngày trước`;
  return new Date(timestampMs).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/**
 * Formats timestamp per Discover feed specification:
 * - Same day: HH:mm
 * - Same month: Ngày DD
 * - Same year: DD/MM
 * - Previous year: DD/MM/YYYY
 */
export function formatSmartTimestamp(timestampMs?: number): string {
  if (!timestampMs) return '';
  const date = new Date(timestampMs);
  const now = new Date();
  const sameYear = date.getFullYear() === now.getFullYear();
  const sameMonth = sameYear && date.getMonth() === now.getMonth();
  const sameDay = sameMonth && date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  }
  if (sameMonth) {
    return `Ngày ${date.getDate()}`;
  }
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  if (sameYear) {
    return `${dd}/${mm}`;
  }
  return `${dd}/${mm}/${date.getFullYear()}`;
}

export function getAverageRating(product: ProductDoc): number {
  if (!product.ratingCount || product.ratingCount <= 0) return 0;
  return product.ratingSum / product.ratingCount;
}

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export function getWebsiteFaviconUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsed.hostname)}&sz=128`;
  } catch {
    return null;
  }
}

export function getRankTextColor(rank: number): string {
  if (rank === 1) return 'text-[#FACC15]'; // Gold
  if (rank === 2) return 'text-[#CBD5E1]'; // Silver
  if (rank === 3) return 'text-[#D97706]'; // Bronze
  return 'text-[#64748B]'; // Uniform color for #4+
}

/** Whether a pinned product should actively appear on the Hôm nay spotlight right now */
export function isProductActivelyPinned(p: ProductDoc, now: number = Date.now()): boolean {
  if (!p.isPinned || p.isDeleted) return false;
  if (p.pinStartAt > 0 && now < p.pinStartAt) return false;
  if (p.pinEndAt > 0 && now > p.pinEndAt && !p.pinKeepAfterExpiry) return false;
  return true;
}

/** Human-readable Vietnamese remaining time string for pin schedule reminders */
export function formatPinRemaining(p: ProductDoc, now: number = Date.now()): string {
  if (!p.pinEndAt || p.pinEndAt <= 0) {
    return 'không giới hạn thời gian';
  }
  const diffMs = p.pinEndAt - now;
  if (diffMs <= 0) {
    return p.pinKeepAfterExpiry ? 'đã quá hạn (vẫn giữ gim)' : 'đã hết hạn';
  }
  const totalMinutes = Math.ceil(diffMs / 60_000);
  if (totalMinutes < 60) {
    return `còn ${totalMinutes} phút`;
  }
  const totalHours = Math.floor(totalMinutes / 60);
  const remMin = totalMinutes % 60;
  if (totalHours < 24) {
    return remMin > 0 ? `còn ${totalHours} giờ ${remMin} phút` : `còn ${totalHours} giờ`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `còn ${days} ngày ${remHours} giờ` : `còn ${days} ngày`;
}

export function formatTodayLabel(date: Date = new Date()): string {
  const day = date.getDate();
  const month = date.getMonth() + 1;
  return `Ngày ${day} tháng ${month}`;
}

export function isGamesCategory(cat: Pick<CategoryDoc, 'name' | 'type'>): boolean {
  const lower = cat.name.trim().toLowerCase();
  return cat.type === 'game' || lower === 'trò chơi' || lower === 'tro choi';
}

/** Builds a store-internal deep link to a product's detail sheet for marketing shares */
export function getProductShareUrl(productId: string): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('app', productId);
  return url.toString();
}

export function isBase64DataImage(val: string): boolean {
  return val.startsWith('data:image/');
}

/** True when a product still stores heavy base64 images inline on its main Firestore doc */
export function productHasInlineHeavyMedia(p: Pick<ProductDoc, 'coverImage' | 'screenshots'>): boolean {
  return isBase64DataImage(p.coverImage) || p.screenshots.length > 0;
}

/** Detects Firestore daily quota / HTTP 429 exhaustion errors */
export function isQuotaExceededError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : String(err ?? '');
  return /quota (limit )?exceeded|resource[_-]exhausted|429/i.test(msg);
}
