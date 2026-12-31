import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { AdminPanel } from './components/AdminPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  AppStoreRow,
  DiscoverPostCard,
  GameSearchCard,
  PinnedCard99,
} from './components/ProductCard';
import { ProductDetailSheet } from './components/ProductDetailSheet';
import {
  BrandLogo,
  CategorySolidIcon,
  SolidAppsIcon,
  SolidBackIcon,
  SolidCloseIcon,
  SolidCompassIcon,
  SolidGameIcon,
  SolidPlusSquareIcon,
  SolidSearchIcon,
  SolidTodayIcon,
  SolidTrophyIcon,
} from './components/SolidIcons';
import { SubmitView } from './components/SubmitView';
import {
  fetchCategories,
  fetchCategoriesCached,
  fetchProducts,
  fetchProductsCached,
  recordUniqueLike,
  recordUniqueVisit,
} from './lib/dataService';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  ADMIN_EMAIL,
  CategoryDoc,
  formatTodayLabel,
  isGamesCategory,
  isProductActivelyPinned,
  NavTab,
  ProductDoc,
} from './types';

const LIKED_IDS_STORAGE_KEY = 'aistore_liked_ids';
const CATALOG_LAST_SYNC_KEY = 'aistore_catalog_last_sync';
const CATALOG_REFRESH_TTL_MS = 2 * 60 * 1000;

function readStoredLikes(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(LIKED_IDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function readLastCatalogSync(): number {
  try {
    const val = Number(window.localStorage.getItem(CATALOG_LAST_SYNC_KEY) ?? '0');
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

function writeLastCatalogSync(ts: number) {
  try {
    window.localStorage.setItem(CATALOG_LAST_SYNC_KEY, String(ts));
  } catch {
    // ignore storage quota errors
  }
}

function ShowcaseApp() {
  const [tab, setTab] = useState<NavTab>('home');
  const [categories, setCategories] = useState<CategoryDoc[]>([]);
  const [products, setProducts] = useState<ProductDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<'env' | 'schema' | 'permission' | 'generic' | null>(null);

  const [likedIds, setLikedIds] = useState<Record<string, boolean>>(() => readStoredLikes());
  const [searchQuery, setSearchQuery] = useState('');
  const [discoverSearch, setDiscoverSearch] = useState('');
  const [gameSearch, setGameSearch] = useState('');
  const [selectedAppCatId, setSelectedAppCatId] = useState<string | null>(null);
  const [selectedGameGenre, setSelectedGameGenre] = useState<string | null>(null);

  const [selectedProduct, setSelectedProduct] = useState<ProductDoc | null>(null);
  const [focusReviews, setFocusReviews] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [adminUnlockOpen, setAdminUnlockOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminEmailInput, setAdminEmailInput] = useState(ADMIN_EMAIL);
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const isAdmin = Boolean(
    user &&
      user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
      user.email_confirmed_at,
  );

  useEffect(() => {
    const sb = supabase;
    if (!sb) return;
    let active = true;
    sb.auth.getSession().then(({ data }) => {
      if (!active) return;
      const currentUser = data.session?.user ?? null;
      if (
        currentUser &&
        (currentUser.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase() ||
          !currentUser.email_confirmed_at)
      ) {
        void sb.auth.signOut();
        setUser(null);
      } else {
        setUser(currentUser);
      }
    });
    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user ?? null;
      if (
        currentUser &&
        (currentUser.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase() ||
          !currentUser.email_confirmed_at)
      ) {
        setAuthError('Tài khoản này không có quyền quản trị hoặc chưa xác nhận email.');
        void sb.auth.signOut();
        setUser(null);
        return;
      }
      setUser(currentUser);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const loadCatalog = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoadError('env');
      setLoading(false);
      return;
    }
    setLoadError(null);
    try {
      const [cats, prods] = await Promise.all([fetchCategories(), fetchProducts()]);
      setCategories(cats);
      setProducts(prods);
      writeLastCatalogSync(Date.now());
    } catch (err) {
      console.error('Failed to load catalog:', err);
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('42501')) {
        setLoadError('permission');
      } else if (msg.includes('supabase-schema.sql')) {
        setLoadError('schema');
      } else {
        setLoadError('generic');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    // Render local snapshot immediately on repeat visits; refresh from Supabase in background if empty or stale (>2 min)
    Promise.all([fetchCategoriesCached(), fetchProductsCached()]).then(
      ([cachedCats, cachedProds]) => {
        if (!active) return;
        const hasCache = cachedCats.length > 0 || cachedProds.length > 0;
        if (hasCache) {
          setCategories(cachedCats);
          setProducts(cachedProds);
          setLoading(false);
        }
        const isStale = Date.now() - readLastCatalogSync() >= CATALOG_REFRESH_TTL_MS;
        if (!hasCache || isStale) {
          void loadCatalog();
        }
      },
    );
    return () => {
      active = false;
    };
  }, [loadCatalog]);

  // Open shared deep link /?app=<productId> directly to the app's detail page
  useEffect(() => {
    if (loading || products.length === 0) return;
    const sharedId = new URLSearchParams(window.location.search).get('app');
    if (!sharedId) return;
    const target = products.find((p) => p.id === sharedId && !p.isDeleted);
    if (target) {
      setSelectedProduct(target);
      setFocusReviews(false);
    }
  }, [loading, products]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.id, c.name);
    return map;
  }, [categories]);

  const getCategoryName = useCallback(
    (categoryId: string) => categoryNameMap.get(categoryId) ?? 'Chưa phân loại',
    [categoryNameMap],
  );

  const visibleProducts = useMemo(
    () => products.filter((p) => !p.isDeleted),
    [products],
  );

  const pinnedProducts = useMemo(
    () => visibleProducts.filter((p) => isProductActivelyPinned(p)),
    [visibleProducts],
  );

  const rankedAll = useMemo(
    () => [...visibleProducts].sort((a, b) => b.visitCount - a.visitCount),
    [visibleProducts],
  );

  const rankMap = useMemo(() => {
    const map = new Map<string, number>();
    rankedAll.forEach((p, idx) => map.set(p.id, idx + 1));
    return map;
  }, [rankedAll]);

  // Top 10 most loved (strictly max 10 items, no visit count shown)
  const top10Products = useMemo(() => rankedAll.slice(0, 10), [rankedAll]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return rankedAll.filter((p) => {
      const catName = getCategoryName(p.categoryId).toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        (p.genre ?? '').toLowerCase().includes(q) ||
        catName.includes(q)
      );
    });
  }, [searchQuery, rankedAll, getCategoryName]);

  const discoverProducts = useMemo(
    () =>
      visibleProducts
        .filter((p) => p.isPublishedToFeed !== false)
        .sort(
          (a, b) =>
            (b.feedPublishedAt ?? b.createdAt ?? 0) -
            (a.feedPublishedAt ?? a.createdAt ?? 0),
        ),
    [visibleProducts],
  );

  const filteredDiscoverProducts = useMemo(() => {
    const q = discoverSearch.trim().toLowerCase();
    if (!q) return discoverProducts;
    return discoverProducts.filter((p) => {
      const catName = getCategoryName(p.categoryId).toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        (p.genre ?? '').toLowerCase().includes(q) ||
        catName.includes(q)
      );
    });
  }, [discoverProducts, discoverSearch, getCategoryName]);

  const appCategories = useMemo(() => categories.filter((c) => !isGamesCategory(c)), [categories]);
  const gameCategories = useMemo(() => categories.filter((c) => isGamesCategory(c)), [categories]);
  const gameCategoryIdSet = useMemo(
    () => new Set(gameCategories.map((c) => c.id)),
    [gameCategories],
  );
  const gameGenres = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const cat of gameCategories) {
      for (const raw of cat.genres ?? []) {
        const clean = raw.trim();
        const key = clean.toLowerCase();
        if (clean && !seen.has(key)) {
          seen.add(key);
          list.push(clean);
        }
      }
    }
    return list;
  }, [gameCategories]);
  const gameProducts = useMemo(
    () => visibleProducts.filter((p) => p.type === 'game' || gameCategoryIdSet.has(p.categoryId)),
    [visibleProducts, gameCategoryIdSet],
  );

  const selectedAppCategory = useMemo(
    () => appCategories.find((c) => c.id === selectedAppCatId) ?? null,
    [appCategories, selectedAppCatId],
  );

  const gameLeaderboard = useMemo(() => {
    const target = selectedGameGenre?.trim().toLowerCase();
    const base = target
      ? gameProducts.filter((p) => (p.genre ?? '').trim().toLowerCase() === target)
      : gameProducts;
    return [...base].sort((a, b) => b.visitCount - a.visitCount).slice(0, 100);
  }, [gameProducts, selectedGameGenre]);

  const filteredGameSearch = useMemo(() => {
    const q = gameSearch.trim().toLowerCase();
    if (!q) return [];
    const target = selectedGameGenre?.trim().toLowerCase();
    const base = target
      ? gameProducts.filter((p) => (p.genre ?? '').trim().toLowerCase() === target)
      : gameProducts;
    return base
      .filter((p) => {
        const catName = getCategoryName(p.categoryId).toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.authorName.toLowerCase().includes(q) ||
          (p.genre ?? '').toLowerCase().includes(q) ||
          catName.includes(q)
        );
      })
      .sort((a, b) => b.visitCount - a.visitCount);
  }, [gameSearch, gameProducts, selectedGameGenre, getCategoryName]);

  const relatedProducts = useMemo(() => {
    if (!selectedProduct) return [];
    const targetGenre = (selectedProduct.genre ?? '').trim().toLowerCase();
    return visibleProducts
      .filter((p) => {
        if (p.id === selectedProduct.id) return false;
        const sameCategory =
          Boolean(selectedProduct.categoryId) && p.categoryId === selectedProduct.categoryId;
        const sameGenre =
          Boolean(targetGenre) && (p.genre ?? '').trim().toLowerCase() === targetGenre;
        return sameCategory || sameGenre;
      })
      .sort((a, b) => b.visitCount - a.visitCount)
      .slice(0, 8);
  }, [selectedProduct, visibleProducts]);

  function openProductDetail(product: ProductDoc, jumpToReviews = false) {
    setFocusReviews(jumpToReviews);
    setSelectedProduct(product);
  }

  function handleTripleTapAdmin() {
    setAuthError(null);
    if (isAdmin) {
      setAdminOpen(true);
    } else {
      setAdminUnlockOpen(true);
    }
  }

  async function handleAdminSignIn(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    const sb = supabase;
    if (!sb) {
      setAuthError('Chưa cấu hình biến môi trường Supabase.');
      return;
    }
    const email = adminEmailInput.trim().toLowerCase();
    if (!email || !adminPasswordInput) {
      setAuthError('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }
    if (email !== ADMIN_EMAIL.toLowerCase()) {
      setAuthError('Email này không có quyền quản trị.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const { data, error } = await sb.auth.signInWithPassword({
        email,
        password: adminPasswordInput,
      });
      if (error) {
        if (error.message.toLowerCase().includes('invalid login credentials')) {
          setAuthError('Sai email hoặc mật khẩu quản trị.');
        } else if (error.message.toLowerCase().includes('email not confirmed')) {
          setAuthError('Tài khoản chưa được xác nhận email trên Supabase (hãy bật Auto Confirm User).');
        } else {
          setAuthError(error.message || 'Không thể đăng nhập lúc này.');
        }
        return;
      }
      if (
        data.user &&
        data.user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
        data.user.email_confirmed_at
      ) {
        setAdminPasswordInput('');
        setAdminUnlockOpen(false);
        setAdminOpen(true);
      } else {
        setAuthError('Tài khoản này chưa xác nhận email hoặc không có quyền quản trị.');
        await sb.auth.signOut();
      }
    } catch {
      setAuthError('Lỗi kết nối khi đăng nhập quản trị.');
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleAdminSignOut() {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setAdminOpen(false);
  }

  async function handleVisit(product: ProductDoc) {
    const counted = await recordUniqueVisit(product.id);
    if (counted) {
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, visitCount: p.visitCount + 1 } : p)),
      );
      setSelectedProduct((prev) =>
        prev && prev.id === product.id ? { ...prev, visitCount: prev.visitCount + 1 } : prev,
      );
    }
  }

  async function handleLike(product: ProductDoc) {
    if (likedIds[product.id]) return;
    setLikedIds((prev) => {
      const next = { ...prev, [product.id]: true };
      try {
        window.localStorage.setItem(LIKED_IDS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    const counted = await recordUniqueLike(product.id);
    if (counted) {
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, likeCount: p.likeCount + 1 } : p)),
      );
      setSelectedProduct((prev) =>
        prev && prev.id === product.id ? { ...prev, likeCount: prev.likeCount + 1 } : prev,
      );
    }
  }

  function handleReviewAdded(productId: string, rating: number) {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? { ...p, ratingSum: p.ratingSum + rating, ratingCount: p.ratingCount + 1 }
          : p,
      ),
    );
    setSelectedProduct((prev) =>
      prev && prev.id === productId
        ? { ...prev, ratingSum: prev.ratingSum + rating, ratingCount: prev.ratingCount + 1 }
        : prev,
    );
  }

  function handleSelectTab(next: NavTab) {
    setTab(next);
    if (next !== 'apps') setSelectedAppCatId(null);
    if (next !== 'games') setSelectedGameGenre(null);
  }

  const navItems = [
    { id: 'home' as NavTab, label: 'Hôm nay', Icon: SolidTodayIcon },
    { id: 'discover' as NavTab, label: 'Khám phá', Icon: SolidCompassIcon },
    { id: 'apps' as NavTab, label: 'Ứng dụng', Icon: SolidAppsIcon },
    { id: 'games' as NavTab, label: 'Trò chơi', Icon: SolidGameIcon },
    { id: 'submit' as NavTab, label: 'Đăng app', Icon: SolidPlusSquareIcon },
  ];

  const todayLabel = formatTodayLabel();

  return (
    <div className="min-h-screen bg-[#0B0D11] text-white flex flex-col">
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 z-30 h-[env(safe-area-inset-top,0px)] bg-[#0B0D11]/90 backdrop-blur-md pointer-events-none"
      />
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 pt-safe-4 pb-24">
        {/* TAB 1: HÔM NAY */}
        {tab === 'home' && (
          <div className="space-y-6">
            {/* Today & date header */}
            <header className="pt-1">
              <div className="text-[12px] font-semibold text-[#8E95A2]">{todayLabel}</div>
              <h1 className="text-[30px] font-extrabold tracking-tight text-white leading-tight">
                Hôm nay
              </h1>
            </header>

            {/* Instant dark skeleton while first-ever load fetches catalog */}
            {loading && products.length === 0 && (
              <div className="space-y-4 animate-pulse" aria-hidden="true">
                <div className="w-full aspect-square rounded-2xl bg-[#14161C]" />
                <div className="space-y-2.5">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="p-3 rounded-2xl bg-[#14161C] flex items-center gap-3"
                    >
                      <div className="w-12 h-12 rounded-xl bg-[#1C202B] shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 w-2/5 rounded-full bg-[#1C202B]" />
                        <div className="h-3 w-1/4 rounded-full bg-[#1C202B]" />
                      </div>
                      <div className="h-8 w-20 rounded-full bg-[#1C202B] shrink-0" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Friendly error / daily quota banner when no cached data is available */}
            {!loading && products.length === 0 && loadError && (
              <div className="p-6 rounded-3xl bg-[#14161C] text-center space-y-3">
                <div className="text-[16px] font-bold text-white">
                  {loadError === 'env'
                    ? 'Thiếu biến môi trường Supabase trên Vercel'
                    : loadError === 'permission'
                      ? 'Thiếu quyền đọc bảng trên Supabase'
                      : loadError === 'schema'
                        ? 'Chưa tạo bảng trên Supabase'
                        : 'Không thể tải dữ liệu lúc này'}
                </div>
                <p className="text-[13px] text-[#8E95A2] leading-relaxed">
                  {loadError === 'env'
                    ? 'Kiểm tra đã thêm VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY (chọn Production) trên Vercel rồi bấm Redeploy.'
                    : loadError === 'permission'
                      ? 'Hãy mở Supabase SQL Editor và chạy bổ sung đoạn GRANT quyền đọc bảng cho anon/authenticated.'
                      : loadError === 'schema'
                        ? 'Hãy chạy file supabase-schema.sql trong SQL Editor của Supabase.'
                        : 'Kết nối tạm thời gián đoạn, bạn thử tải lại sau ít phút nhé.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    void loadCatalog();
                  }}
                  className="inline-flex items-center justify-center min-h-[42px] px-6 rounded-full bg-[#2563EB] hover:bg-[#3B82F6] text-white text-[13px] font-semibold transition-colors active:scale-95"
                >
                  Thử lại
                </button>
              </div>
            )}

            {/* Full-width 1:1 square pinned card aligned with row buttons underneath */}
            {!loading && pinnedProducts.length > 0 && (
              <section aria-label="Ứng dụng nổi bật">
                <div className="flex gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory">
                  {pinnedProducts.map((product) => (
                    <div key={product.id} className="w-full shrink-0 snap-start">
                      <PinnedCard99
                        product={product}
                        categoryName={getCategoryName(product.categoryId)}
                        onOpen={(p) => openProductDetail(p)}
                        onVisit={(p) => void handleVisit(p)}
                      />
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Top 10 most loved — NO visit count shown */}
            {!loading && top10Products.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-[19px] font-bold tracking-tight text-white">
                  Được yêu thích nhất
                </h2>
                <div className="space-y-2.5">
                  {top10Products.map((product, index) => (
                    <AppStoreRow
                      key={product.id}
                      product={product}
                      categoryName={getCategoryName(product.categoryId)}
                      rank={index + 1}
                      showVisitCount={false}
                      onOpen={(p) => openProductDetail(p)}
                      onVisit={(p) => void handleVisit(p)}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB 2: KHÁM PHÁ (Search bar + Social Feed with images) */}
        {tab === 'discover' && (
          <div className="space-y-4">
            <div className="relative w-full">
              <SolidSearchIcon className="w-4 h-4 text-[#6B7280] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={discoverSearch}
                onChange={(e) => setDiscoverSearch(e.target.value)}
                placeholder="Tìm bài viết, ứng dụng..."
                className="w-full min-h-[46px] pl-11 pr-10 py-2.5 rounded-2xl bg-[#14161C] text-[14px] text-white placeholder:text-[#6B7280] focus:outline-none focus:bg-[#1B1E27] transition-colors"
              />
              {discoverSearch && (
                <button
                  type="button"
                  onClick={() => setDiscoverSearch('')}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-[#8E95A2] hover:text-white"
                >
                  <SolidCloseIcon className="w-4 h-4" />
                </button>
              )}
            </div>

            {!loading && filteredDiscoverProducts.length > 0 && (
              <div className="space-y-4 pt-0.5">
                {filteredDiscoverProducts.map((product, idx) => (
                  <DiscoverPostCard
                    key={product.id}
                    product={product}
                    categoryName={getCategoryName(product.categoryId)}
                    isFeatured={idx === 0 && !discoverSearch.trim()}
                    liked={Boolean(likedIds[product.id])}
                    onOpen={openProductDetail}
                    onVisit={(p) => void handleVisit(p)}
                    onLike={(p) => void handleLike(p)}
                    onPreviewImage={setPreviewImage}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ỨNG DỤNG (Search bar + simple topic buttons with emoji & counts) */}
        {tab === 'apps' && (
          <div className="space-y-4">
            {/* Search bar moved to Apps tab */}
            <div className="relative w-full">
              <SolidSearchIcon className="w-4 h-4 text-[#6B7280] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm ứng dụng, trò chơi..."
                className="w-full min-h-[46px] pl-11 pr-10 py-2.5 rounded-2xl bg-[#14161C] text-[14px] text-white placeholder:text-[#6B7280] focus:outline-none focus:bg-[#1B1E27] transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-[#8E95A2] hover:text-white"
                >
                  <SolidCloseIcon className="w-4 h-4" />
                </button>
              )}
            </div>

            {searchQuery.trim() ? (
              <div className="space-y-2.5">
                {searchResults.map((product) => (
                  <AppStoreRow
                    key={product.id}
                    product={product}
                    categoryName={getCategoryName(product.categoryId)}
                    showVisitCount={false}
                    onOpen={(p) => openProductDetail(p)}
                    onVisit={(p) => void handleVisit(p)}
                  />
                ))}
              </div>
            ) : selectedAppCategory ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedAppCatId(null)}
                    aria-label="Quay lại"
                    className="w-10 h-10 rounded-full bg-[#14161C] hover:bg-[#1E222B] flex items-center justify-center text-white shrink-0 transition-colors"
                  >
                    <SolidBackIcon className="w-5 h-5" />
                  </button>
                  <h1 className="text-xl font-bold text-white truncate">
                    {selectedAppCategory.iconEmoji ? `${selectedAppCategory.iconEmoji} ` : ''}
                    {selectedAppCategory.name}
                  </h1>
                </div>

                <div className="space-y-2.5">
                  {visibleProducts
                    .filter((p) => p.categoryId === selectedAppCategory.id)
                    .sort((a, b) => b.visitCount - a.visitCount)
                    .map((product, idx) => (
                      <AppStoreRow
                        key={product.id}
                        product={product}
                        categoryName={selectedAppCategory.name}
                        rank={idx + 1}
                        showVisitCount
                        onOpen={(p) => openProductDetail(p)}
                        onVisit={(p) => void handleVisit(p)}
                      />
                    ))}
                </div>
              </div>
            ) : (
              !loading &&
              appCategories.length > 0 && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {appCategories.map((cat) => {
                      const count = visibleProducts.filter((p) => p.categoryId === cat.id).length;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setSelectedAppCatId(cat.id)}
                          className="p-4 rounded-2xl bg-[#14161C] hover:bg-[#1C202B] flex flex-col items-start gap-2 text-left transition-colors active:scale-[0.98]"
                        >
                          <div className="w-10 h-10 rounded-xl bg-[#1E222E] flex items-center justify-center text-white">
                            {cat.iconEmoji ? (
                              <span className="text-xl leading-none select-none">
                                {cat.iconEmoji}
                              </span>
                            ) : (
                              <CategorySolidIcon name={cat.name} type="app" className="w-5 h-5" />
                            )}
                          </div>
                          <div className="min-w-0 w-full">
                            <div className="text-[15px] font-bold text-white truncate">
                              {cat.name}
                            </div>
                            <div className="text-[12px] text-[#8E95A2] font-mono tabular-nums mt-0.5">
                              {count} ứng dụng
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )
            )}
          </div>
        )}

        {/* TAB 4: TRÒ CHƠI (Game-only search + genre buttons + Top 100 leaderboard) */}
        {tab === 'games' && (
          <div className="space-y-4">
            {/* Game-only search bar */}
            <div className="relative w-full">
              <SolidSearchIcon className="w-4 h-4 text-[#6B7280] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={gameSearch}
                onChange={(e) => setGameSearch(e.target.value)}
                placeholder="Tìm trò chơi..."
                className="w-full min-h-[46px] pl-11 pr-10 py-2.5 rounded-2xl bg-[#14161C] text-[14px] text-white placeholder:text-[#6B7280] focus:outline-none focus:bg-[#1B1E27] transition-colors"
              />
              {gameSearch && (
                <button
                  type="button"
                  onClick={() => setGameSearch('')}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-[#8E95A2] hover:text-white"
                >
                  <SolidCloseIcon className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Genre filter buttons at top (thể loại inside Trò chơi category) */}
            {!loading && gameGenres.length > 0 && (
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap">
                {gameGenres.map((genre) => {
                  const active = selectedGameGenre === genre;
                  return (
                    <button
                      key={genre}
                      type="button"
                      onClick={() =>
                        setSelectedGameGenre((prev) => (prev === genre ? null : genre))
                      }
                      className={`shrink-0 min-h-[40px] px-4 rounded-xl flex items-center text-[13px] font-semibold transition-colors whitespace-nowrap active:scale-95 ${
                        active
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-[#14161C] text-[#D1D5DB] hover:bg-[#1C202B] hover:text-white'
                      }`}
                    >
                      <span>{genre}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {gameSearch.trim() ? (
              !loading && filteredGameSearch.length > 0 && (
                <div className="space-y-4">
                  {filteredGameSearch.map((game) => (
                    <GameSearchCard
                      key={game.id}
                      product={game}
                      categoryName={getCategoryName(game.categoryId)}
                      onOpen={(p) => openProductDetail(p)}
                      onVisit={(p) => void handleVisit(p)}
                      onPreviewImage={setPreviewImage}
                    />
                  ))}
                </div>
              )
            ) : (
              /* Top 100 Game Leaderboard */
              !loading &&
              gameLeaderboard.length > 0 && (
                <section className="space-y-3 pt-1">
                  <div className="flex items-center gap-2">
                    <SolidTrophyIcon className="w-5 h-5 text-[#FACC15]" />
                    <h2 className="text-[19px] font-bold tracking-tight text-white">
                      Top 100
                    </h2>
                  </div>
                  <div className="space-y-2.5">
                    {gameLeaderboard.map((game, idx) => (
                      <AppStoreRow
                        key={game.id}
                        product={game}
                        categoryName={getCategoryName(game.categoryId)}
                        rank={idx + 1}
                        showVisitCount
                        onOpen={(p) => openProductDetail(p)}
                        onVisit={(p) => void handleVisit(p)}
                      />
                    ))}
                  </div>
                </section>
              )
            )}
          </div>
        )}

        {/* TAB 5: ĐĂNG APP */}
        {tab === 'submit' && <SubmitView onTripleTapAdmin={handleTripleTapAdmin} />}
      </main>

      {/* Borderless dark bottom navigation bar with solid filled icons */}
      <nav
        aria-label="Menu chính"
        className="fixed bottom-0 left-0 right-0 z-40 bg-[#101218]/95 backdrop-blur-md pb-safe"
      >
        <div className="max-w-lg mx-auto grid grid-cols-5 h-16">
          {navItems.map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectTab(id)}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors focus-visible:outline-none ${
                  active ? 'text-[#3B82F6]' : 'text-[#6B7280] hover:text-white'
                }`}
              >
                <Icon className="w-[22px] h-[22px]" />
                <span className="text-[10px] leading-none font-semibold tracking-tight whitespace-nowrap">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Full-screen Apple App Store-style detail view (clean: no Pin/Edit/Delete buttons) */}
      <ProductDetailSheet
        product={selectedProduct}
        categoryName={selectedProduct ? getCategoryName(selectedProduct.categoryId) : ''}
        rank={selectedProduct ? rankMap.get(selectedProduct.id) ?? 1 : 1}
        isAdmin={isAdmin}
        focusReviews={focusReviews}
        onClose={() => {
          setSelectedProduct(null);
          setFocusReviews(false);
          if (new URLSearchParams(window.location.search).has('app')) {
            const url = new URL(window.location.href);
            url.searchParams.delete('app');
            window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
          }
        }}
        onVisit={(p) => void handleVisit(p)}
        onReviewAdded={handleReviewAdded}
        onPreviewImage={setPreviewImage}
        relatedProducts={relatedProducts}
        getCategoryName={getCategoryName}
        onSelectProduct={(p) => openProductDetail(p, false)}
      />

      {/* Full-screen 9:16 Image Lightbox */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center p-4 pt-safe pb-safe"
          onClick={() => setPreviewImage(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh"
        >
          <button
            type="button"
            onClick={() => setPreviewImage(null)}
            aria-label="Đóng ảnh"
            className="absolute top-safe-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <SolidCloseIcon className="w-5 h-5" />
          </button>
          <img
            src={previewImage}
            alt="Ảnh phóng to"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-full rounded-2xl object-contain"
          />
        </div>
      )}

      {/* Hidden Admin Verification Modal (Supabase Email/Password) */}
      {adminUnlockOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
          onClick={() => setAdminUnlockOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Xác minh quản trị"
        >
          <form
            className="w-full max-w-xs bg-[#14161C] rounded-3xl p-6 text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleAdminSignIn(e)}
          >
            <div className="flex justify-center">
              <BrandLogo className="w-12 h-12" />
            </div>
            <h2 className="text-base font-bold text-white">Quản trị</h2>
            <p className="text-xs text-[#8E95A2] leading-relaxed">
              Đăng nhập tài khoản admin trên Supabase để quản lý ứng dụng và số Zalo.
            </p>
            <div className="space-y-2.5 text-left">
              <input
                type="email"
                autoComplete="username"
                required
                value={adminEmailInput}
                onChange={(e) => setAdminEmailInput(e.target.value)}
                placeholder="Email quản trị"
                className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#1C202B] text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/50"
              />
              <input
                type="password"
                autoComplete="current-password"
                required
                value={adminPasswordInput}
                onChange={(e) => setAdminPasswordInput(e.target.value)}
                placeholder="Mật khẩu"
                className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#1C202B] text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/50"
              />
            </div>
            {authError && <p className="text-xs text-red-400 leading-relaxed">{authError}</p>}
            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full min-h-[46px] rounded-2xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-sm font-semibold disabled:opacity-50 transition-colors"
            >
              {authSubmitting ? 'Đang đăng nhập...' : 'Đăng nhập quản trị'}
            </button>
          </form>
        </div>
      )}

      {/* Rebuilt Minimal Full-screen Admin Panel */}
      {isAdmin && (
        <AdminPanel
          open={adminOpen}
          categories={categories}
          products={products}
          onClose={() => setAdminOpen(false)}
          onRefreshCatalog={loadCatalog}
          onSignOut={() => void handleAdminSignOut()}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ShowcaseApp />
    </ErrorBoundary>
  );
}
