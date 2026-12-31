import {
  CategoryDoc,
  DEFAULT_CATEGORIES,
  DEFAULT_PLATFORMS,
  generateDocId,
  ID_PATTERN,
  isBase64DataImage,
  isValidImageValue,
  normalizeUrl,
  PlatformType,
  ProductDoc,
  ProductMediaDoc,
  ProductType,
  ReviewDoc,
  SCHEMA_LIMITS,
  SubmissionDoc,
  SubmissionStatus,
  URL_PATTERN,
  ZALO_PATTERN,
} from '../types';
import { LEGACY_CATEGORIES, LEGACY_PRODUCTS } from '../data/legacyRestoreData';
import { dataUrlToBlob } from './imageUtils';
import { getOrCreateDeviceId, requireSupabase, SUPABASE_MEDIA_BUCKET } from './supabase';

const CATS_CACHE_KEY = 'aistore_sb_cats_v1';
const PRODS_CACHE_KEY = 'aistore_sb_prods_v1';

function toMillis(val: unknown): number | undefined {
  if (!val) return undefined;
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const t = Date.parse(val);
    return Number.isFinite(t) ? t : undefined;
  }
  if (typeof val === 'object' && val !== null && 'toMillis' in val) {
    const fn = (val as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn.call(val);
  }
  return undefined;
}

function readJsonCache<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeJsonCache<T>(key: string, data: T[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export interface LinkMetadata {
  url: string;
  title: string;
  description: string;
  image: string;
  icon: string;
  partial?: boolean;
}

export async function fetchLinkMetadata(rawUrl: string, force = false): Promise<LinkMetadata> {
  const normalized = normalizeUrl(rawUrl);
  const suffix = force ? '&force=1' : '';
  const res = await fetch(`/api/fetch-meta?url=${encodeURIComponent(normalized)}${suffix}`);
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const err = new Error(errData?.error || 'Không thể lấy thông tin từ link này.') as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return (await res.json()) as LinkMetadata;
}

const ALLOWED_PLATFORMS: PlatformType[] = ['desktop', 'mobile', 'tablet'];

function normalizePlatforms(raw: unknown): PlatformType[] {
  if (!Array.isArray(raw)) return [...DEFAULT_PLATFORMS];
  const filtered = Array.from(
    new Set(raw.filter((p): p is PlatformType => ALLOWED_PLATFORMS.includes(p as PlatformType))),
  ).slice(0, 3);
  return filtered.length > 0 ? filtered : [...DEFAULT_PLATFORMS];
}

function mapCategoryRow(row: Record<string, unknown>): CategoryDoc {
  return {
    id: String(row.id ?? ''),
    name: String(row.name ?? ''),
    type: row.type === 'game' ? 'game' : 'app',
    order: Number(row.sort_order ?? row.order ?? 0),
    iconEmoji: typeof row.icon_emoji === 'string' ? row.icon_emoji : String(row.iconEmoji ?? ''),
    bgImage: typeof row.bg_image === 'string' ? row.bg_image : String(row.bgImage ?? ''),
    genres: Array.isArray(row.genres)
      ? row.genres
          .filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
          .slice(0, SCHEMA_LIMITS.MAX_GENRES)
      : [],
    createdAt: toMillis(row.created_at ?? row.createdAt),
  };
}

function mapProductRow(row: Record<string, unknown>): ProductDoc {
  return {
    id: String(row.id ?? ''),
    title: String(row.title ?? ''),
    description: String(row.description ?? ''),
    url: String(row.url ?? ''),
    type: row.type === 'game' ? 'game' : 'app',
    categoryId: String(row.category_id ?? row.categoryId ?? ''),
    genre: typeof row.genre === 'string' ? row.genre : '',
    platforms: normalizePlatforms(row.platforms),
    coverImage: String(row.cover_image ?? row.coverImage ?? ''),
    screenshots: Array.isArray(row.screenshots)
      ? row.screenshots
          .filter((s): s is string => typeof s === 'string')
          .slice(0, SCHEMA_LIMITS.MAX_SCREENSHOTS)
      : [],
    hasMedia: false,
    authorName: String(row.author_name ?? row.authorName ?? ''),
    isPinned: Boolean(row.is_pinned ?? row.isPinned),
    pinStartAt: Number(row.pin_start_at ?? row.pinStartAt ?? 0),
    pinEndAt: Number(row.pin_end_at ?? row.pinEndAt ?? 0),
    pinKeepAfterExpiry:
      typeof row.pin_keep_after_expiry === 'boolean'
        ? row.pin_keep_after_expiry
        : typeof row.pinKeepAfterExpiry === 'boolean'
          ? row.pinKeepAfterExpiry
          : true,
    isDeleted: Boolean(row.is_deleted ?? row.isDeleted),
    isPublishedToFeed:
      typeof row.is_published_to_feed === 'boolean'
        ? row.is_published_to_feed
        : typeof row.isPublishedToFeed === 'boolean'
          ? row.isPublishedToFeed
          : true,
    feedPublishedAt: toMillis(row.feed_published_at ?? row.feedPublishedAt),
    visitCount: Number(row.visit_count ?? row.visitCount ?? 0),
    lastVisitorId: '',
    likeCount: Number(row.like_count ?? row.likeCount ?? 0),
    lastLikerId: '',
    ratingSum: Number(row.rating_sum ?? row.ratingSum ?? 0),
    ratingCount: Number(row.rating_count ?? row.ratingCount ?? 0),
    lastReviewerId: '',
    createdAt: toMillis(row.created_at ?? row.createdAt),
    updatedAt: toMillis(row.updated_at ?? row.updatedAt),
  };
}

function throwReadableError(error: { message?: string; code?: string }, fallback: string): never {
  const msg = error?.message || fallback;
  if (error?.code === 'PGRST205') {
    throw new Error('Chưa tạo bảng trên Supabase. Hãy chạy file supabase-schema.sql trong SQL Editor.');
  }
  if (error?.code === '42501') {
    throw new Error('Thiếu quyền đọc bảng trên Supabase (42501). Hãy chạy đoạn GRANT trong supabase-schema.sql.');
  }
  throw new Error(msg);
}

// --- Storage CDN Upload Helper ---

export async function uploadImageBlobToStorage(
  blob: Blob,
  folder = 'uploads',
  prefix = 'img',
): Promise<string> {
  const sb = requireSupabase();
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
  const rand = Math.random().toString(36).slice(2, 10);
  const safeFolder = folder.replace(/[^a-zA-Z0-9_-]/g, '') || 'uploads';
  const filePath = `${safeFolder}/${prefix}_${Date.now()}_${rand}.${ext}`;

  const { error } = await sb.storage.from(SUPABASE_MEDIA_BUCKET).upload(filePath, blob, {
    contentType: blob.type || 'image/jpeg',
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) {
    throwReadableError(error, 'Không thể tải ảnh lên Supabase Storage.');
  }

  const { data } = sb.storage.from(SUPABASE_MEDIA_BUCKET).getPublicUrl(filePath);
  return data.publicUrl;
}

async function ensureImageUrl(value: string, folder: string, prefix: string): Promise<string> {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (!isBase64DataImage(trimmed)) return trimmed;
  const blob = await dataUrlToBlob(trimmed);
  return uploadImageBlobToStorage(blob, folder, prefix);
}

// --- Fast Local Cache Reads ---

export async function fetchCategoriesCached(): Promise<CategoryDoc[]> {
  return readJsonCache<CategoryDoc>(CATS_CACHE_KEY);
}

export async function fetchProductsCached(): Promise<ProductDoc[]> {
  return readJsonCache<ProductDoc>(PRODS_CACHE_KEY);
}

// --- Public Catalog Reads ---

export async function fetchCategories(): Promise<CategoryDoc[]> {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('categories')
    .select('*')
    .order('sort_order', { ascending: true })
    .limit(100);
  if (error) throwReadableError(error, 'Không thể tải danh mục.');
  const mapped = (data ?? []).map((r) => mapCategoryRow(r as Record<string, unknown>));
  writeJsonCache(CATS_CACHE_KEY, mapped);
  return mapped;
}

export async function fetchProducts(): Promise<ProductDoc[]> {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('products')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throwReadableError(error, 'Không thể tải danh sách ứng dụng.');
  const mapped = (data ?? []).map((r) => mapProductRow(r as Record<string, unknown>));
  writeJsonCache(PRODS_CACHE_KEY, mapped);
  return mapped;
}

export async function fetchProductMedia(productId: string): Promise<ProductMediaDoc> {
  if (!ID_PATTERN.test(productId)) return { coverImage: '', screenshots: [] };
  const sb = requireSupabase();
  const { data } = await sb
    .from('products')
    .select('cover_image, screenshots')
    .eq('id', productId)
    .maybeSingle();
  if (!data) return { coverImage: '', screenshots: [] };
  return {
    coverImage: String(data.cover_image ?? ''),
    screenshots: Array.isArray(data.screenshots)
      ? data.screenshots.filter((s): s is string => typeof s === 'string')
      : [],
  };
}

// --- Public Atomic Engagement RPCs ---

export async function recordUniqueVisit(productId: string): Promise<boolean> {
  if (!ID_PATTERN.test(productId) || productId.length > SCHEMA_LIMITS.ID_MAX) return false;
  const sb = requireSupabase();
  const deviceId = getOrCreateDeviceId();
  try {
    const { data, error } = await sb.rpc('record_unique_visit', {
      p_product_id: productId,
      p_device_id: deviceId,
    });
    if (error) {
      console.warn('Visit tracking skipped:', error.message);
      return false;
    }
    return Boolean(data);
  } catch {
    return false;
  }
}

export async function recordUniqueLike(productId: string): Promise<boolean> {
  if (!ID_PATTERN.test(productId) || productId.length > SCHEMA_LIMITS.ID_MAX) return false;
  const sb = requireSupabase();
  const deviceId = getOrCreateDeviceId();
  try {
    const { data, error } = await sb.rpc('record_unique_like', {
      p_product_id: productId,
      p_device_id: deviceId,
    });
    if (error) {
      console.warn('Like skipped:', error.message);
      return false;
    }
    return Boolean(data);
  } catch {
    return false;
  }
}

export async function fetchReviews(productId: string): Promise<ReviewDoc[]> {
  if (!ID_PATTERN.test(productId)) return [];
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('reviews')
    .select('*')
    .eq('product_id', productId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throwReadableError(error, 'Không thể tải bình luận.');
  return (data ?? []).map((row) => ({
    id: String(row.id ?? ''),
    authorName: String(row.author_name ?? 'Ẩn danh'),
    rating: typeof row.rating === 'number' ? row.rating : 5,
    comment: String(row.comment ?? ''),
    deviceId: String(row.device_id ?? ''),
    createdAt: toMillis(row.created_at),
  }));
}

export async function submitReview(
  productId: string,
  rawAuthor: string,
  rawRating: number,
  rawComment: string,
): Promise<ReviewDoc> {
  const authorName = (rawAuthor.trim() || 'Người dùng').slice(0, SCHEMA_LIMITS.REVIEW_AUTHOR_MAX);
  const rating = Math.max(1, Math.min(5, Math.round(rawRating)));
  const comment = rawComment.trim().slice(0, SCHEMA_LIMITS.REVIEW_COMMENT_MAX);
  if (!comment) {
    throw new Error('Vui lòng nhập nội dung bình luận.');
  }
  const sb = requireSupabase();
  const deviceId = getOrCreateDeviceId();
  const reviewId = generateDocId('rev');

  const { data, error } = await sb.rpc('submit_product_review', {
    p_id: reviewId,
    p_product_id: productId,
    p_author_name: authorName,
    p_rating: rating,
    p_comment: comment,
    p_device_id: deviceId,
  });
  if (error) throwReadableError(error, 'Không thể gửi đánh giá.');
  const payload = (data ?? {}) as Record<string, unknown>;
  return {
    id: String(payload.id ?? reviewId),
    authorName: String(payload.authorName ?? authorName),
    rating: Number(payload.rating ?? rating),
    comment: String(payload.comment ?? comment),
    deviceId: String(payload.deviceId ?? deviceId),
    createdAt: Number(payload.createdAt ?? Date.now()),
  };
}

export async function deleteReview(_productId: string, reviewId: string): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb.from('reviews').delete().eq('id', reviewId);
  if (error) throwReadableError(error, 'Không thể xóa bình luận.');
}

// --- Public Write-Only Submissions & Owner Claims ---

export async function submitCommunityApp(rawUrl: string, rawZalo: string): Promise<string> {
  const appUrl = normalizeUrl(rawUrl);
  const zaloPhone = rawZalo.trim();
  if (
    appUrl.length < SCHEMA_LIMITS.URL_MIN ||
    appUrl.length > SCHEMA_LIMITS.URL_MAX ||
    !URL_PATTERN.test(appUrl)
  ) {
    throw new Error('Link ứng dụng không hợp lệ.');
  }
  if (
    zaloPhone.length < SCHEMA_LIMITS.ZALO_MIN ||
    zaloPhone.length > SCHEMA_LIMITS.ZALO_MAX ||
    !ZALO_PATTERN.test(zaloPhone)
  ) {
    throw new Error('Số Zalo không hợp lệ.');
  }

  const sb = requireSupabase();
  const id = generateDocId('sub');
  const { error } = await sb.from('submissions').insert({
    id,
    app_url: appUrl,
    zalo_phone: zaloPhone,
    kind: 'submit',
    status: 'pending',
  });
  if (error) throwReadableError(error, 'Không thể gửi yêu cầu lúc này.');
  return id;
}

export async function submitOwnerClaim(
  productId: string,
  productTitle: string,
  rawAppUrl: string,
  rawContact: string,
  rawNote = '',
): Promise<string> {
  const appUrl = normalizeUrl(rawAppUrl);
  const contact = rawContact.trim().slice(0, SCHEMA_LIMITS.CONTACT_MAX);
  const note = rawNote.trim().slice(0, SCHEMA_LIMITS.NOTE_MAX);
  const safeTitle = productTitle.trim().slice(0, SCHEMA_LIMITS.PRODUCT_TITLE_MAX);

  if (
    appUrl.length < SCHEMA_LIMITS.URL_MIN ||
    appUrl.length > SCHEMA_LIMITS.URL_MAX ||
    !URL_PATTERN.test(appUrl)
  ) {
    throw new Error('Link ứng dụng không hợp lệ.');
  }
  if (contact.length < SCHEMA_LIMITS.CONTACT_MIN) {
    throw new Error('Vui lòng nhập thông tin liên hệ (số Zalo, link...).');
  }
  if (!ID_PATTERN.test(productId) || productId.length > SCHEMA_LIMITS.ID_MAX) {
    throw new Error('Mã ứng dụng không hợp lệ.');
  }

  const sb = requireSupabase();
  const id = generateDocId('clm');
  const { error } = await sb.from('submissions').insert({
    id,
    app_url: appUrl,
    zalo_phone: contact,
    kind: 'claim',
    product_id: productId,
    product_title: safeTitle,
    note,
    status: 'pending',
  });
  if (error) throwReadableError(error, 'Không thể gửi yêu cầu lúc này.');
  return id;
}

// --- Admin-only Category Operations ---

export async function createCategory(
  name: string,
  type: ProductType,
  order: number,
  iconEmoji = '',
  bgImage = '',
): Promise<string> {
  const cleanName = name.trim();
  const cleanEmoji = iconEmoji.trim().slice(0, SCHEMA_LIMITS.EMOJI_MAX);
  const cleanBg = bgImage.trim();

  if (
    cleanName.length < SCHEMA_LIMITS.CATEGORY_NAME_MIN ||
    cleanName.length > SCHEMA_LIMITS.CATEGORY_NAME_MAX
  ) {
    throw new Error(`Tên chủ đề cần từ 1 đến ${SCHEMA_LIMITS.CATEGORY_NAME_MAX} ký tự.`);
  }
  if (!isValidImageValue(cleanBg)) {
    throw new Error('Ảnh nền chủ đề không hợp lệ.');
  }

  const sb = requireSupabase();
  const id = generateDocId(type === 'game' ? 'game' : 'app');
  const safeOrder = Math.max(0, Math.min(999, Math.round(order)));
  const uploadedBg = await ensureImageUrl(cleanBg, 'categories', id);

  const { error } = await sb.from('categories').insert({
    id,
    name: cleanName,
    type,
    sort_order: safeOrder,
    icon_emoji: cleanEmoji,
    bg_image: uploadedBg,
    genres: [],
  });
  if (error) throwReadableError(error, 'Không thể tạo danh mục.');
  return id;
}

export async function addGenreToCategory(
  categoryId: string,
  currentGenres: string[],
  rawGenre: string,
): Promise<string> {
  const cleanGenre = rawGenre.trim().slice(0, SCHEMA_LIMITS.GENRE_MAX);
  if (!cleanGenre) throw new Error('Vui lòng nhập tên thể loại.');
  const existing = currentGenres.find((g) => g.toLowerCase() === cleanGenre.toLowerCase());
  if (existing) return existing;
  if (currentGenres.length >= SCHEMA_LIMITS.MAX_GENRES) {
    throw new Error(`Tối đa ${SCHEMA_LIMITS.MAX_GENRES} thể loại trong mỗi danh mục.`);
  }
  const sb = requireSupabase();
  const nextGenres = [...currentGenres, cleanGenre];
  const { error } = await sb
    .from('categories')
    .update({ genres: nextGenres })
    .eq('id', categoryId);
  if (error) throwReadableError(error, 'Không thể thêm thể loại.');
  return cleanGenre;
}

export async function updateCategory(
  categoryId: string,
  name: string,
  type: ProductType,
  order: number,
  iconEmoji: string,
  bgImage: string,
  genres?: string[],
): Promise<void> {
  const cleanName = name.trim();
  const cleanEmoji = iconEmoji.trim().slice(0, SCHEMA_LIMITS.EMOJI_MAX);
  const cleanBg = bgImage.trim();

  if (
    cleanName.length < SCHEMA_LIMITS.CATEGORY_NAME_MIN ||
    cleanName.length > SCHEMA_LIMITS.CATEGORY_NAME_MAX
  ) {
    throw new Error(`Tên chủ đề cần từ 1 đến ${SCHEMA_LIMITS.CATEGORY_NAME_MAX} ký tự.`);
  }
  const sb = requireSupabase();
  const uploadedBg = await ensureImageUrl(cleanBg, 'categories', categoryId);
  const payload: Record<string, unknown> = {
    name: cleanName,
    type,
    sort_order: Math.max(0, Math.min(999, Math.round(order))),
    icon_emoji: cleanEmoji,
    bg_image: uploadedBg,
  };
  if (genres) {
    payload.genres = genres.slice(0, SCHEMA_LIMITS.MAX_GENRES);
  }
  const { error } = await sb.from('categories').update(payload).eq('id', categoryId);
  if (error) throwReadableError(error, 'Không thể cập nhật danh mục.');
}

export async function deleteCategory(categoryId: string): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb.from('categories').delete().eq('id', categoryId);
  if (error) throwReadableError(error, 'Không thể xóa danh mục.');
}

export async function seedStarterCategories(): Promise<void> {
  const sb = requireSupabase();
  const rows = DEFAULT_CATEGORIES.map((cat) => ({
    id: cat.id,
    name: cat.name,
    type: cat.type,
    sort_order: cat.order,
    icon_emoji: cat.iconEmoji,
    bg_image: '',
    genres: [],
  }));
  const { error } = await sb.from('categories').upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throwReadableError(error, 'Không thể khởi tạo danh mục mẫu.');
}

// --- Admin-only Product Operations ---

export interface ProductInput {
  title: string;
  description: string;
  url: string;
  type: ProductType;
  categoryId: string;
  genre?: string;
  platforms?: PlatformType[];
  coverImage: string;
  screenshots?: string[];
  authorName: string;
  isPinned: boolean;
  isPublishedToFeed?: boolean;
}

function sanitizeProductInput(input: ProductInput) {
  const title = input.title.trim().slice(0, SCHEMA_LIMITS.PRODUCT_TITLE_MAX);
  const description = input.description.trim().slice(0, SCHEMA_LIMITS.PRODUCT_DESC_MAX);
  const url = normalizeUrl(input.url);
  const coverImage = input.coverImage.trim();
  const screenshots = (input.screenshots ?? [])
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, SCHEMA_LIMITS.MAX_SCREENSHOTS);
  const authorName = input.authorName.trim().slice(0, SCHEMA_LIMITS.AUTHOR_MAX);
  const categoryId = input.categoryId.trim();
  const genre = (input.genre ?? '').trim().slice(0, SCHEMA_LIMITS.GENRE_MAX);
  const platforms = normalizePlatforms(input.platforms);

  if (
    title.length < SCHEMA_LIMITS.PRODUCT_TITLE_MIN ||
    title.length > SCHEMA_LIMITS.PRODUCT_TITLE_MAX
  ) {
    throw new Error(`Tên sản phẩm cần từ 1 đến ${SCHEMA_LIMITS.PRODUCT_TITLE_MAX} ký tự.`);
  }
  if (
    url.length < SCHEMA_LIMITS.URL_MIN ||
    url.length > SCHEMA_LIMITS.URL_MAX ||
    !URL_PATTERN.test(url)
  ) {
    throw new Error('Link sản phẩm không hợp lệ (cần bắt đầu bằng https:// hoặc http://).');
  }
  if (!ID_PATTERN.test(categoryId) || categoryId.length > SCHEMA_LIMITS.ID_MAX) {
    throw new Error('Vui lòng chọn danh mục phân loại hợp lệ.');
  }

  return {
    title,
    description,
    url,
    type: input.type,
    categoryId,
    genre,
    platforms,
    coverImage,
    screenshots,
    authorName,
    isPinned: Boolean(input.isPinned),
  };
}

export async function createProduct(input: ProductInput): Promise<string> {
  const clean = sanitizeProductInput(input);
  const id = generateDocId('prod');
  const publishNow = input.isPublishedToFeed !== false;
  const sb = requireSupabase();

  const coverUrl = await ensureImageUrl(clean.coverImage, `products_${id}`, 'cover');
  const shotUrls = await Promise.all(
    clean.screenshots.map((s, idx) => ensureImageUrl(s, `products_${id}`, `shot_${idx}`)),
  );

  const { error } = await sb.from('products').insert({
    id,
    title: clean.title,
    description: clean.description,
    url: clean.url,
    type: clean.type,
    category_id: clean.categoryId,
    genre: clean.genre,
    platforms: clean.platforms,
    cover_image: coverUrl,
    screenshots: shotUrls,
    author_name: clean.authorName,
    is_pinned: clean.isPinned,
    is_published_to_feed: publishNow,
    feed_published_at: publishNow ? new Date().toISOString() : null,
  });
  if (error) throwReadableError(error, 'Không thể đăng ứng dụng.');
  return id;
}

export async function updateProduct(productId: string, input: ProductInput): Promise<void> {
  const clean = sanitizeProductInput(input);
  const sb = requireSupabase();

  const coverUrl = await ensureImageUrl(clean.coverImage, `products_${productId}`, 'cover');
  const shotUrls = await Promise.all(
    clean.screenshots.map((s, idx) => ensureImageUrl(s, `products_${productId}`, `shot_${idx}`)),
  );

  const payload: Record<string, unknown> = {
    title: clean.title,
    description: clean.description,
    url: clean.url,
    type: clean.type,
    category_id: clean.categoryId,
    genre: clean.genre,
    platforms: clean.platforms,
    cover_image: coverUrl,
    screenshots: shotUrls,
    author_name: clean.authorName,
    is_pinned: clean.isPinned,
    updated_at: new Date().toISOString(),
  };
  if (typeof input.isPublishedToFeed === 'boolean') {
    payload.is_published_to_feed = input.isPublishedToFeed;
  }

  const { error } = await sb.from('products').update(payload).eq('id', productId);
  if (error) throwReadableError(error, 'Không thể lưu thay đổi.');
}

export async function publishProductToFeed(productId: string): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb
    .from('products')
    .update({
      is_published_to_feed: true,
      feed_published_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', productId);
  if (error) throwReadableError(error, 'Không thể đăng bài lên Khám phá.');
}

export async function moveProductToTrash(productId: string): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb
    .from('products')
    .update({
      is_deleted: true,
      is_pinned: false,
      updated_at: new Date().toISOString(),
    })
    .eq('id', productId);
  if (error) throwReadableError(error, 'Không thể chuyển vào thùng rác.');
}

export async function restoreProductFromTrash(productId: string): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb
    .from('products')
    .update({
      is_deleted: false,
      updated_at: new Date().toISOString(),
    })
    .eq('id', productId);
  if (error) throwReadableError(error, 'Không thể khôi phục ứng dụng.');
}

export async function scheduleProductPin(
  productId: string,
  pinStartAt: number,
  pinEndAt: number,
  pinKeepAfterExpiry: boolean,
  unpinIds: string[] = [],
): Promise<void> {
  const sb = requireSupabase();
  const toUnpin = unpinIds.filter((oldId) => oldId !== productId);
  if (toUnpin.length > 0) {
    await sb
      .from('products')
      .update({ is_pinned: false, updated_at: new Date().toISOString() })
      .in('id', toUnpin);
  }
  const { error } = await sb
    .from('products')
    .update({
      is_pinned: true,
      pin_start_at: Math.max(0, Math.round(pinStartAt)),
      pin_end_at: Math.max(0, Math.round(pinEndAt)),
      pin_keep_after_expiry: Boolean(pinKeepAfterExpiry),
      updated_at: new Date().toISOString(),
    })
    .eq('id', productId);
  if (error) throwReadableError(error, 'Không thể gim ứng dụng.');
}

export async function toggleProductPin(productId: string, isPinned: boolean): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb
    .from('products')
    .update({ is_pinned: isPinned, updated_at: new Date().toISOString() })
    .eq('id', productId);
  if (error) throwReadableError(error, 'Không thể cập nhật trạng thái gim.');
}

export async function deleteProduct(productId: string): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb.from('products').delete().eq('id', productId);
  if (error) throwReadableError(error, 'Không thể xóa vĩnh viễn ứng dụng.');
}

// --- Admin-only Submissions Operations ---

export async function fetchSubmissions(): Promise<SubmissionDoc[]> {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('submissions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throwReadableError(error, 'Không thể tải danh sách yêu cầu.');
  return (data ?? []).map((row) => {
    const rawStatus = row.status;
    const status: SubmissionStatus =
      rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';
    return {
      id: String(row.id ?? ''),
      appUrl: String(row.app_url ?? ''),
      zaloPhone: String(row.zalo_phone ?? ''),
      kind: row.kind === 'claim' ? 'claim' : 'submit',
      productId: row.product_id ? String(row.product_id) : undefined,
      productTitle: row.product_title ? String(row.product_title) : undefined,
      note: row.note ? String(row.note) : undefined,
      status,
      createdAt: toMillis(row.created_at),
      updatedAt: toMillis(row.updated_at),
    };
  });
}

export async function updateSubmissionStatus(
  submissionId: string,
  status: SubmissionStatus,
): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb
    .from('submissions')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', submissionId);
  if (error) throwReadableError(error, 'Không thể cập nhật yêu cầu.');
}

export async function deleteSubmission(submissionId: string): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb.from('submissions').delete().eq('id', submissionId);
  if (error) throwReadableError(error, 'Không thể xóa yêu cầu.');
}

// --- One-Tap Restore of Recovered Firebase Data (6 categories, 16 active + 3 trashed apps) ---

export async function restoreLegacyBackupToSupabase(): Promise<{
  categoriesCount: number;
  productsCount: number;
}> {
  const sb = requireSupabase();

  // 1. Upsert all 6 original categories (preserving exact IDs, emojis, and game genres)
  const { error: catErr } = await sb
    .from('categories')
    .upsert(LEGACY_CATEGORIES, { onConflict: 'id' });
  if (catErr) throwReadableError(catErr, 'Không thể khôi phục danh mục cũ.');

  // 2. Upsert all 19 recovered products (16 active + 3 trashed) with real /legacy-media/ images
  const { error: prodErr } = await sb
    .from('products')
    .upsert(LEGACY_PRODUCTS, { onConflict: 'id' });
  if (prodErr) throwReadableError(prodErr, 'Không thể khôi phục danh sách ứng dụng cũ.');

  // 3. Remove empty default placeholder starter categories so only real categories show up
  const starterIds = DEFAULT_CATEGORIES.map((c) => c.id);
  const { data: usedRows } = await sb
    .from('products')
    .select('category_id')
    .in('category_id', starterIds);
  const usedSet = new Set((usedRows ?? []).map((r) => String(r.category_id ?? '')));
  const unusedStarterIds = starterIds.filter((id) => !usedSet.has(id));
  if (unusedStarterIds.length > 0) {
    await sb.from('categories').delete().in('id', unusedStarterIds);
  }

  return {
    categoriesCount: LEGACY_CATEGORIES.length,
    productsCount: LEGACY_PRODUCTS.length,
  };
}
