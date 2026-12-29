import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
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
  productHasInlineHeavyMedia,
  ProductMediaDoc,
  ProductType,
  ReviewDoc,
  SCHEMA_LIMITS,
  SubmissionDoc,
  SubmissionStatus,
  URL_PATTERN,
  ZALO_PATTERN,
} from '../types';
import { db, getOrCreateDeviceId, handleFirestoreError, OperationType } from './firebase';

function toMillis(val: unknown): number | undefined {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return undefined;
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

function mapCategoryDoc(d: { id: string; data: () => Record<string, unknown> }): CategoryDoc {
  const data = d.data();
  return {
    id: d.id,
    name: String(data.name ?? ''),
    type: data.type === 'game' ? 'game' : 'app',
    order: Number(data.order ?? 0),
    iconEmoji: typeof data.iconEmoji === 'string' ? data.iconEmoji : '',
    bgImage: typeof data.bgImage === 'string' ? data.bgImage : '',
    genres: Array.isArray(data.genres)
      ? data.genres
          .filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
          .slice(0, SCHEMA_LIMITS.MAX_GENRES)
      : [],
    createdAt: toMillis(data.createdAt),
  };
}

function mapProductDoc(d: { id: string; data: () => Record<string, unknown> }): ProductDoc {
  const data = d.data();
  return {
    id: d.id,
    title: String(data.title ?? ''),
    description: String(data.description ?? ''),
    url: String(data.url ?? ''),
    type: data.type === 'game' ? 'game' : 'app',
    categoryId: String(data.categoryId ?? ''),
    genre: typeof data.genre === 'string' ? data.genre : '',
    platforms: normalizePlatforms(data.platforms),
    coverImage: String(data.coverImage ?? ''),
    screenshots: Array.isArray(data.screenshots)
      ? data.screenshots
          .filter((s): s is string => typeof s === 'string')
          .slice(0, SCHEMA_LIMITS.MAX_SCREENSHOTS)
      : [],
    hasMedia: Boolean(data.hasMedia),
    authorName: String(data.authorName ?? ''),
    isPinned: Boolean(data.isPinned),
    pinStartAt: typeof data.pinStartAt === 'number' ? data.pinStartAt : 0,
    pinEndAt: typeof data.pinEndAt === 'number' ? data.pinEndAt : 0,
    pinKeepAfterExpiry:
      typeof data.pinKeepAfterExpiry === 'boolean' ? data.pinKeepAfterExpiry : true,
    isDeleted: Boolean(data.isDeleted),
    isPublishedToFeed:
      typeof data.isPublishedToFeed === 'boolean' ? data.isPublishedToFeed : true,
    feedPublishedAt: toMillis(data.feedPublishedAt),
    visitCount: typeof data.visitCount === 'number' ? data.visitCount : 0,
    lastVisitorId: String(data.lastVisitorId ?? ''),
    likeCount: typeof data.likeCount === 'number' ? data.likeCount : 0,
    lastLikerId: String(data.lastLikerId ?? ''),
    ratingSum: typeof data.ratingSum === 'number' ? data.ratingSum : 0,
    ratingCount: typeof data.ratingCount === 'number' ? data.ratingCount : 0,
    lastReviewerId: String(data.lastReviewerId ?? ''),
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

export async function fetchCategoriesCached(): Promise<CategoryDoc[]> {
  try {
    const q = query(collection(db, 'categories'), orderBy('order', 'asc'), limit(100));
    const snap = await getDocsFromCache(q);
    return snap.docs.map(mapCategoryDoc);
  } catch {
    return [];
  }
}

export async function fetchProductsCached(): Promise<ProductDoc[]> {
  try {
    const q = query(collection(db, 'products'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocsFromCache(q);
    return snap.docs.map(mapProductDoc);
  } catch {
    return [];
  }
}

export async function fetchCategories(): Promise<CategoryDoc[]> {
  const path = 'categories';
  try {
    const q = query(collection(db, path), orderBy('order', 'asc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map(mapCategoryDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchProducts(): Promise<ProductDoc[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map(mapProductDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

const mediaMemoryCache = new Map<string, ProductMediaDoc>();
const mediaInFlight = new Map<string, Promise<ProductMediaDoc>>();

function parseProductMediaData(data: Record<string, unknown> | undefined): ProductMediaDoc {
  if (!data) return { coverImage: '', screenshots: [] };
  return {
    coverImage: typeof data.coverImage === 'string' ? data.coverImage : '',
    screenshots: Array.isArray(data.screenshots)
      ? data.screenshots
          .filter((s): s is string => typeof s === 'string')
          .slice(0, SCHEMA_LIMITS.MAX_SCREENSHOTS)
      : [],
    updatedAt: toMillis(data.updatedAt),
  };
}

export function getCachedProductMediaSync(productId: string): ProductMediaDoc | null {
  return mediaMemoryCache.get(productId) ?? null;
}

export async function fetchProductMedia(productId: string): Promise<ProductMediaDoc> {
  if (!ID_PATTERN.test(productId)) return { coverImage: '', screenshots: [] };
  const mem = mediaMemoryCache.get(productId);
  if (mem) return mem;

  const existing = mediaInFlight.get(productId);
  if (existing) return existing;

  const task = (async () => {
    const ref = doc(db, 'products', productId, 'media', 'gallery');
    try {
      // Prefer persistent IndexedDB cache first so repeat views cost 0 Firestore read units
      const cached = await getDocFromCache(ref).catch(() => null);
      if (cached && cached.exists()) {
        const parsed = parseProductMediaData(cached.data() as Record<string, unknown>);
        mediaMemoryCache.set(productId, parsed);
        return parsed;
      }
      const snap = await getDoc(ref);
      const parsed = snap.exists()
        ? parseProductMediaData(snap.data() as Record<string, unknown>)
        : { coverImage: '', screenshots: [] };
      mediaMemoryCache.set(productId, parsed);
      return parsed;
    } catch {
      return { coverImage: '', screenshots: [] };
    } finally {
      mediaInFlight.delete(productId);
    }
  })();

  mediaInFlight.set(productId, task);
  return task;
}

function splitProductMedia(coverImage: string, screenshots: string[]) {
  const isCoverHeavy = isBase64DataImage(coverImage);
  const inlineCoverImage = isCoverHeavy ? '' : coverImage;
  const mediaCoverImage = isCoverHeavy ? coverImage : '';
  const hasMedia = isCoverHeavy || screenshots.length > 0;
  return { inlineCoverImage, mediaCoverImage, hasMedia };
}

export async function recordUniqueVisit(productId: string): Promise<boolean> {
  if (!ID_PATTERN.test(productId) || productId.length > SCHEMA_LIMITS.ID_MAX) {
    return false;
  }
  const deviceId = getOrCreateDeviceId();

  try {
    const visitRef = doc(db, 'products', productId, 'visits', deviceId);
    const existingVisit = await getDoc(visitRef);
    if (existingVisit.exists()) {
      return false;
    }

    const productRef = doc(db, 'products', productId);
    const batch = writeBatch(db);
    batch.set(visitRef, {
      deviceId,
      createdAt: serverTimestamp(),
    });
    batch.update(productRef, {
      visitCount: increment(1),
      lastVisitorId: deviceId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return true;
  } catch (error) {
    console.warn('Visit tracking skipped:', error);
    return false;
  }
}

export async function hasDeviceLiked(productId: string): Promise<boolean> {
  if (!ID_PATTERN.test(productId)) return false;
  const deviceId = getOrCreateDeviceId();
  try {
    const snap = await getDoc(doc(db, 'products', productId, 'likes', deviceId));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function recordUniqueLike(productId: string): Promise<boolean> {
  if (!ID_PATTERN.test(productId) || productId.length > SCHEMA_LIMITS.ID_MAX) {
    return false;
  }
  const deviceId = getOrCreateDeviceId();
  try {
    const likeRef = doc(db, 'products', productId, 'likes', deviceId);
    const existingLike = await getDoc(likeRef);
    if (existingLike.exists()) {
      return false;
    }

    const productRef = doc(db, 'products', productId);
    const batch = writeBatch(db);
    batch.set(likeRef, {
      deviceId,
      createdAt: serverTimestamp(),
    });
    batch.update(productRef, {
      likeCount: increment(1),
      lastLikerId: deviceId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return true;
  } catch (error) {
    console.warn('Like skipped:', error);
    return false;
  }
}

export async function fetchReviews(productId: string): Promise<ReviewDoc[]> {
  if (!ID_PATTERN.test(productId)) return [];
  const path = `products/${productId}/reviews`;
  try {
    const q = query(collection(db, 'products', productId, 'reviews'), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        authorName: String(data.authorName ?? 'Ẩn danh'),
        rating: typeof data.rating === 'number' ? data.rating : 5,
        comment: String(data.comment ?? ''),
        deviceId: String(data.deviceId ?? ''),
        createdAt: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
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

  const deviceId = getOrCreateDeviceId();
  const reviewId = generateDocId('rev');
  const reviewRef = doc(db, 'products', productId, 'reviews', reviewId);
  const productRef = doc(db, 'products', productId);

  try {
    const batch = writeBatch(db);
    batch.set(reviewRef, {
      authorName,
      rating,
      comment,
      deviceId,
      createdAt: serverTimestamp(),
    });
    batch.update(productRef, {
      ratingSum: increment(rating),
      ratingCount: increment(1),
      lastReviewerId: reviewId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      id: reviewId,
      authorName,
      rating,
      comment,
      deviceId,
      createdAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `products/${productId}/reviews/${reviewId}`);
  }
}

export async function deleteReview(productId: string, reviewId: string): Promise<void> {
  const path = `products/${productId}/reviews/${reviewId}`;
  try {
    await deleteDoc(doc(db, 'products', productId, 'reviews', reviewId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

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

  const id = generateDocId('sub');
  const path = `submissions/${id}`;
  try {
    await setDoc(doc(db, 'submissions', id), {
      appUrl,
      zaloPhone,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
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

  const id = generateDocId('clm');
  const path = `submissions/${id}`;
  try {
    await setDoc(doc(db, 'submissions', id), {
      appUrl,
      zaloPhone: contact,
      kind: 'claim',
      productId,
      productTitle: safeTitle,
      note,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Admin-only operations ---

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
    throw new Error('Ảnh nền chủ đề không hợp lệ hoặc vượt quá dung lượng cho phép.');
  }

  const id = generateDocId(type === 'game' ? 'game' : 'app');
  const safeOrder = Math.max(0, Math.min(999, Math.round(order)));
  const path = `categories/${id}`;
  try {
    await setDoc(doc(db, 'categories', id), {
      name: cleanName,
      type,
      order: safeOrder,
      iconEmoji: cleanEmoji,
      bgImage: cleanBg,
      genres: [],
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function addGenreToCategory(
  categoryId: string,
  currentGenres: string[],
  rawGenre: string,
): Promise<string> {
  const cleanGenre = rawGenre.trim().slice(0, SCHEMA_LIMITS.GENRE_MAX);
  if (!cleanGenre) {
    throw new Error('Vui lòng nhập tên thể loại.');
  }
  const existing = currentGenres.find((g) => g.toLowerCase() === cleanGenre.toLowerCase());
  if (existing) return existing;
  if (currentGenres.length >= SCHEMA_LIMITS.MAX_GENRES) {
    throw new Error(`Tối đa ${SCHEMA_LIMITS.MAX_GENRES} thể loại trong mỗi danh mục.`);
  }
  const nextGenres = [...currentGenres, cleanGenre];
  const path = `categories/${categoryId}`;
  try {
    await updateDoc(doc(db, 'categories', categoryId), {
      genres: nextGenres,
    });
    return cleanGenre;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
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
  if (!isValidImageValue(cleanBg)) {
    throw new Error('Ảnh nền chủ đề không hợp lệ hoặc vượt quá dung lượng cho phép.');
  }

  const path = `categories/${categoryId}`;
  try {
    const payload: Record<string, unknown> = {
      name: cleanName,
      type,
      order: Math.max(0, Math.min(999, Math.round(order))),
      iconEmoji: cleanEmoji,
      bgImage: cleanBg,
    };
    if (genres) {
      payload.genres = genres.slice(0, SCHEMA_LIMITS.MAX_GENRES);
    }
    await updateDoc(doc(db, 'categories', categoryId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCategory(categoryId: string): Promise<void> {
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedStarterCategories(): Promise<void> {
  try {
    const existingSnap = await getDocs(query(collection(db, 'categories'), limit(100)));
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const batch = writeBatch(db);
    let added = 0;
    for (const cat of DEFAULT_CATEGORIES) {
      if (existingIds.has(cat.id)) continue;
      batch.set(doc(db, 'categories', cat.id), {
        name: cat.name,
        type: cat.type,
        order: cat.order,
        iconEmoji: cat.iconEmoji,
        bgImage: '',
        genres: [],
        createdAt: serverTimestamp(),
      });
      added += 1;
    }
    if (added > 0) {
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'categories');
  }
}

const ALLOWED_PLATFORMS: PlatformType[] = ['desktop', 'mobile', 'tablet'];

function normalizePlatforms(raw: unknown): PlatformType[] {
  if (!Array.isArray(raw)) return [...DEFAULT_PLATFORMS];
  const filtered = Array.from(
    new Set(raw.filter((p): p is PlatformType => ALLOWED_PLATFORMS.includes(p as PlatformType))),
  ).slice(0, 3);
  return filtered.length > 0 ? filtered : [...DEFAULT_PLATFORMS];
}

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
    .filter((s) => s && isValidImageValue(s, SCHEMA_LIMITS.SCREENSHOT_MAX))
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
  if (!isValidImageValue(coverImage)) {
    throw new Error('Ảnh bìa không hợp lệ hoặc vượt quá dung lượng cho phép.');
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
  const path = `products/${id}`;
  const publishNow = input.isPublishedToFeed !== false;
  const { inlineCoverImage, mediaCoverImage, hasMedia } = splitProductMedia(
    clean.coverImage,
    clean.screenshots,
  );
  try {
    await setDoc(doc(db, 'products', id), {
      ...clean,
      coverImage: inlineCoverImage,
      screenshots: [],
      hasMedia,
      pinStartAt: 0,
      pinEndAt: 0,
      pinKeepAfterExpiry: true,
      isDeleted: false,
      isPublishedToFeed: publishNow,
      ...(publishNow ? { feedPublishedAt: serverTimestamp() } : {}),
      visitCount: 0,
      lastVisitorId: '',
      likeCount: 0,
      lastLikerId: '',
      ratingSum: 0,
      ratingCount: 0,
      lastReviewerId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (hasMedia) {
      await setDoc(doc(db, 'products', id, 'media', 'gallery'), {
        coverImage: mediaCoverImage,
        screenshots: clean.screenshots,
        updatedAt: serverTimestamp(),
      });
      mediaMemoryCache.set(id, {
        coverImage: mediaCoverImage,
        screenshots: clean.screenshots,
        updatedAt: Date.now(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProduct(productId: string, input: ProductInput): Promise<void> {
  const clean = sanitizeProductInput(input);
  const path = `products/${productId}`;
  const { inlineCoverImage, mediaCoverImage, hasMedia } = splitProductMedia(
    clean.coverImage,
    clean.screenshots,
  );
  try {
    const payload: Record<string, unknown> = {
      ...clean,
      coverImage: inlineCoverImage,
      screenshots: [],
      hasMedia,
      updatedAt: serverTimestamp(),
    };
    if (typeof input.isPublishedToFeed === 'boolean') {
      payload.isPublishedToFeed = input.isPublishedToFeed;
    }
    await updateDoc(doc(db, 'products', productId), payload);

    const mediaRef = doc(db, 'products', productId, 'media', 'gallery');
    if (hasMedia) {
      await setDoc(mediaRef, {
        coverImage: mediaCoverImage,
        screenshots: clean.screenshots,
        updatedAt: serverTimestamp(),
      });
      mediaMemoryCache.set(productId, {
        coverImage: mediaCoverImage,
        screenshots: clean.screenshots,
        updatedAt: Date.now(),
      });
    } else {
      await deleteDoc(mediaRef).catch(() => undefined);
      mediaMemoryCache.delete(productId);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function publishProductToFeed(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await updateDoc(doc(db, 'products', productId), {
      isPublishedToFeed: true,
      feedPublishedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function moveProductToTrash(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await updateDoc(doc(db, 'products', productId), {
      isDeleted: true,
      isPinned: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function restoreProductFromTrash(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await updateDoc(doc(db, 'products', productId), {
      isDeleted: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function scheduleProductPin(
  productId: string,
  pinStartAt: number,
  pinEndAt: number,
  pinKeepAfterExpiry: boolean,
  unpinIds: string[] = [],
): Promise<void> {
  const path = `products/${productId}`;
  try {
    const batch = writeBatch(db);
    for (const oldId of unpinIds) {
      if (oldId === productId) continue;
      batch.update(doc(db, 'products', oldId), {
        isPinned: false,
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'products', productId), {
      isPinned: true,
      pinStartAt: Math.max(0, Math.round(pinStartAt)),
      pinEndAt: Math.max(0, Math.round(pinEndAt)),
      pinKeepAfterExpiry: Boolean(pinKeepAfterExpiry),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pinProductWithCover(
  productId: string,
  coverImage: string,
): Promise<void> {
  if (!isValidImageValue(coverImage)) {
    throw new Error('Ảnh 9:9 không hợp lệ hoặc quá nặng.');
  }
  const path = `products/${productId}`;
  const isHeavy = isBase64DataImage(coverImage);
  try {
    if (isHeavy) {
      const existing = await fetchProductMedia(productId);
      await setDoc(doc(db, 'products', productId, 'media', 'gallery'), {
        coverImage,
        screenshots: existing.screenshots,
        updatedAt: serverTimestamp(),
      });
      mediaMemoryCache.set(productId, {
        coverImage,
        screenshots: existing.screenshots,
        updatedAt: Date.now(),
      });
    }
    await updateDoc(doc(db, 'products', productId), {
      isPinned: true,
      coverImage: isHeavy ? '' : coverImage,
      ...(isHeavy ? { hasMedia: true } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleProductPin(productId: string, isPinned: boolean): Promise<void> {
  const path = `products/${productId}`;
  try {
    await updateDoc(doc(db, 'products', productId), {
      isPinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProduct(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId, 'media', 'gallery')).catch(() => undefined);
    mediaMemoryCache.delete(productId);
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * One-time admin migration: moves heavy base64 coverImage & screenshots from main
 * products/{id} documents into products/{id}/media/gallery so homepage reads drop ~100x.
 */
export async function migrateProductMediaToSubcollection(
  products: ProductDoc[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ migrated: number; skipped: number }> {
  const targets = products.filter((p) => productHasInlineHeavyMedia(p));
  let migrated = 0;
  for (let i = 0; i < targets.length; i += 1) {
    const p = targets[i];
    const { inlineCoverImage, mediaCoverImage, hasMedia } = splitProductMedia(
      p.coverImage,
      p.screenshots,
    );
    if (hasMedia) {
      await setDoc(doc(db, 'products', p.id, 'media', 'gallery'), {
        coverImage: mediaCoverImage,
        screenshots: p.screenshots,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'products', p.id), {
        coverImage: inlineCoverImage,
        screenshots: [],
        hasMedia: true,
        updatedAt: serverTimestamp(),
      });
      mediaMemoryCache.set(p.id, {
        coverImage: mediaCoverImage,
        screenshots: p.screenshots,
        updatedAt: Date.now(),
      });
      migrated += 1;
    }
    onProgress?.(i + 1, targets.length);
  }
  return { migrated, skipped: products.length - migrated };
}

export async function fetchSubmissions(): Promise<SubmissionDoc[]> {
  const path = 'submissions';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const rawStatus = data.status;
      const status: SubmissionStatus =
        rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';
      return {
        id: d.id,
        appUrl: String(data.appUrl ?? ''),
        zaloPhone: String(data.zaloPhone ?? ''),
        kind: data.kind === 'claim' ? 'claim' : 'submit',
        productId: data.productId ? String(data.productId) : undefined,
        productTitle: data.productTitle ? String(data.productTitle) : undefined,
        note: data.note ? String(data.note) : undefined,
        status,
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateSubmissionStatus(
  submissionId: string,
  status: SubmissionStatus,
): Promise<void> {
  const path = `submissions/${submissionId}`;
  try {
    await updateDoc(doc(db, 'submissions', submissionId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSubmission(submissionId: string): Promise<void> {
  const path = `submissions/${submissionId}`;
  try {
    await deleteDoc(doc(db, 'submissions', submissionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
