import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addGenreToCategory,
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  deleteSubmission,
  fetchLinkMetadata,
  fetchSubmissions,
  moveProductToTrash,
  publishProductToFeed,
  restoreLegacyBackupToSupabase,
  restoreProductFromTrash,
  scheduleProductPin,
  seedStarterCategories,
  toggleProductPin,
  updateCategory,
  updateProduct,
  updateSubmissionStatus,
  uploadImageBlobToStorage,
} from '../lib/dataService';
import { compressImageToBlob } from '../lib/imageUtils';
import {
  CategoryDoc,
  DEFAULT_PLATFORMS,
  extractDomain,
  formatPinRemaining,
  formatRelativeDate,
  getWebsiteFaviconUrl,
  isGamesCategory,
  normalizeUrl,
  PLATFORM_OPTIONS,
  PlatformType,
  ProductDoc,
  ProductType,
  SCHEMA_LIMITS,
  SubmissionDoc,
} from '../types';
import {
  SolidAppsIcon,
  SolidBackIcon,
  SolidChevronRightIcon,
  SolidDesktopIcon,
  SolidInboxIcon,
  SolidMobileIcon,
  SolidPinIcon,
  SolidPlusSquareIcon,
  SolidRefreshIcon,
  SolidRestoreIcon,
  SolidSearchIcon,
  SolidSendIcon,
  SolidTabletIcon,
  SolidTrashIcon,
} from './SolidIcons';

type AdminView = 'menu' | 'add' | 'apps' | 'requests';
type AppsSubView = 'active' | 'unclassified' | 'trash';
type RequestFilter = 'pending' | 'approved' | 'rejected';

interface AdminPanelProps {
  open: boolean;
  categories: CategoryDoc[];
  products: ProductDoc[];
  onClose: () => void;
  onRefreshCatalog: () => Promise<void>;
  onSignOut: () => void;
}

function toDateTimeLocal(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

function parseDateTimeLocal(val: string): number {
  if (!val) return 0;
  const t = new Date(val).getTime();
  return Number.isFinite(t) && t > 0 ? t : 0;
}

function formatDateTimeShort(ms: number): string {
  if (!ms || ms <= 0) return 'Không giới hạn';
  return new Date(ms).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function parseError(err: unknown): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message);
      return parsed.error || err.message;
    } catch {
      return err.message;
    }
  }
  return 'Thao tác không thành công.';
}

export function AdminPanel({
  open,
  categories,
  products,
  onClose,
  onRefreshCatalog,
  onSignOut,
}: AdminPanelProps) {
  const [view, setView] = useState<AdminView>('menu');

  // --- ADD / EDIT APP STATE ---
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sourceSubmissionId, setSourceSubmissionId] = useState<string | null>(null);
  const [appUrl, setAppUrl] = useState('');
  const [fetchedTitle, setFetchedTitle] = useState('');
  const [fetchedIcon, setFetchedIcon] = useState('');
  const [fetchedCover, setFetchedCover] = useState('');
  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [platforms, setPlatforms] = useState<PlatformType[]>([...DEFAULT_PLATFORMS]);
  const [description, setDescription] = useState('');
  const [squareCover, setSquareCover] = useState('');
  const [coverCleared, setCoverCleared] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [screenshots, setScreenshots] = useState<string[]>([]);
  const [uploadingShots, setUploadingShots] = useState(false);
  const [selectedCatId, setSelectedCatId] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('');
  const [publishFirstPost, setPublishFirstPost] = useState(true);
  const shotsInputRef = useRef<HTMLInputElement>(null);

  // Inline create/delete category (Danh mục)
  const [creatingCat, setCreatingCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatEmoji, setNewCatEmoji] = useState('');
  const [confirmDeleteCat, setConfirmDeleteCat] = useState<CategoryDoc | null>(null);

  // Inline create new genre (Thể loại inside selected danh mục)
  const [creatingGenre, setCreatingGenre] = useState(false);
  const [newGenreName, setNewGenreName] = useState('');

  // --- APPS LIST & TRASH STATE ---
  const [appsSubView, setAppsSubView] = useState<AppsSubView>('active');
  const [appsSearch, setAppsSearch] = useState('');

  // --- PIN SCHEDULE MODAL STATE ---
  const [pinTarget, setPinTarget] = useState<ProductDoc | null>(null);
  const [pinStep, setPinStep] = useState<'config' | 'confirm'>('config');
  const [pinStartStr, setPinStartStr] = useState('');
  const [pinEndStr, setPinEndStr] = useState('');
  const [pinKeepAfterExpiry, setPinKeepAfterExpiry] = useState(true);

  // --- REQUESTS (YÊU CẦU) STATE ---
  const [submissions, setSubmissions] = useState<SubmissionDoc[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [reqFilter, setReqFilter] = useState<RequestFilter>('pending');
  const [reqSearch, setReqSearch] = useState('');

  // --- SHARED STATUS ---
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const lastAutoFetchedRef = useRef('');

  useEffect(() => {
    if (!open) return;
    setView('menu');
    setFeedback(null);
    let active = true;
    setLoadingSubs(true);
    fetchSubmissions()
      .then((list) => {
        if (active) setSubmissions(list);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingSubs(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  // Auto-fetch locked name & icon when pasting a URL into Add App form
  useEffect(() => {
    if (!open || view !== 'add' || editingId) return;
    const trimmed = appUrl.trim();
    if (!trimmed || !trimmed.includes('.')) return;
    const normalized = normalizeUrl(trimmed);
    if (normalized.toLowerCase() === lastAutoFetchedRef.current.toLowerCase()) return;

    const timer = window.setTimeout(() => {
      void runMetaFetch(normalized, false);
    }, 550);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appUrl, open, view, editingId]);

  const activeProducts = useMemo(
    () => products.filter((p) => !p.isDeleted),
    [products],
  );
  const categoryIdSet = useMemo(
    () => new Set(categories.map((c) => c.id)),
    [categories],
  );
  const unclassifiedProducts = useMemo(
    () =>
      activeProducts.filter(
        (p) =>
          !p.categoryId ||
          !categoryIdSet.has(p.categoryId) ||
          !(p.genre ?? '').trim(),
      ),
    [activeProducts, categoryIdSet],
  );
  const trashedProducts = useMemo(
    () => products.filter((p) => p.isDeleted),
    [products],
  );
  const currentlyPinned = useMemo(
    () => activeProducts.find((p) => p.isPinned) ?? null,
    [activeProducts],
  );
  const pendingReqCount = useMemo(
    () => submissions.filter((s) => s.status === 'pending').length,
    [submissions],
  );

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCatId) ?? null,
    [categories, selectedCatId],
  );

  const editingProduct = useMemo(
    () => (editingId ? products.find((p) => p.id === editingId) ?? null : null),
    [editingId, products],
  );

  const filteredApps = useMemo(() => {
    const base =
      appsSubView === 'trash'
        ? trashedProducts
        : appsSubView === 'unclassified'
          ? unclassifiedProducts
          : activeProducts;
    const q = appsSearch.trim().toLowerCase();
    const matched = q
      ? base.filter((p) => {
          const catName = categories.find((c) => c.id === p.categoryId)?.name ?? '';
          return (
            p.title.toLowerCase().includes(q) ||
            p.url.toLowerCase().includes(q) ||
            catName.toLowerCase().includes(q) ||
            (p.genre ?? '').toLowerCase().includes(q)
          );
        })
      : base;
    // Pinned app(s) always float to the very top
    return [...matched].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return (b.createdAt ?? 0) - (a.createdAt ?? 0);
    });
  }, [appsSubView, trashedProducts, unclassifiedProducts, activeProducts, appsSearch, categories]);

  const filteredSubmissions = useMemo(() => {
    const q = reqSearch.trim().toLowerCase();
    return submissions.filter((s) => {
      if (s.status !== reqFilter) return false;
      if (!q) return true;
      return (
        s.appUrl.toLowerCase().includes(q) ||
        s.zaloPhone.toLowerCase().includes(q)
      );
    });
  }, [submissions, reqFilter, reqSearch]);

  if (!open) return null;

  function resetAddForm() {
    setEditingId(null);
    setSourceSubmissionId(null);
    setAppUrl('');
    setFetchedTitle('');
    setFetchedIcon('');
    setFetchedCover('');
    setPlatforms([...DEFAULT_PLATFORMS]);
    setDescription('');
    setSquareCover('');
    setCoverCleared(false);
    setUploadingCover(false);
    setScreenshots([]);
    setSelectedCatId('');
    setSelectedGenre('');
    setPublishFirstPost(true);
    setCreatingCat(false);
    setNewCatName('');
    setNewCatEmoji('');
    setConfirmDeleteCat(null);
    setCreatingGenre(false);
    setNewGenreName('');
    lastAutoFetchedRef.current = '';
    setFeedback(null);
  }

  async function runMetaFetch(rawUrl: string, force: boolean) {
    const normalized = normalizeUrl(rawUrl);
    if (!normalized || !normalized.includes('.')) return;
    lastAutoFetchedRef.current = normalized;
    setFetchingMeta(true);
    try {
      const meta = await fetchLinkMetadata(normalized, force);
      setFetchedTitle((meta.title || extractDomain(normalized)).slice(0, SCHEMA_LIMITS.PRODUCT_TITLE_MAX));
      setFetchedIcon(meta.icon || getWebsiteFaviconUrl(normalized) || '');
      if (meta.image) setFetchedCover(meta.image);
      if (!description.trim() && meta.description) {
        setDescription(meta.description);
      }
    } catch {
      setFetchedTitle(extractDomain(normalized).slice(0, SCHEMA_LIMITS.PRODUCT_TITLE_MAX));
      setFetchedIcon(getWebsiteFaviconUrl(normalized) || '');
    } finally {
      setFetchingMeta(false);
    }
  }

  function handleBack() {
    setFeedback(null);
    if (view === 'menu') {
      onClose();
      return;
    }
    if (view === 'add' && editingId) {
      resetAddForm();
      setView('apps');
      return;
    }
    resetAddForm();
    setView('menu');
  }

  function openAddNew(prefillUrl?: string, fromSubmissionId?: string) {
    resetAddForm();
    if (prefillUrl) {
      setAppUrl(prefillUrl);
      if (fromSubmissionId) setSourceSubmissionId(fromSubmissionId);
      setView('add');
      void runMetaFetch(prefillUrl, false);
      return;
    }
    setView('add');
  }

  function openEditApp(p: ProductDoc) {
    resetAddForm();
    setEditingId(p.id);
    setAppUrl(p.url);
    lastAutoFetchedRef.current = normalizeUrl(p.url);
    setFetchedTitle(p.title);
    setFetchedIcon(getWebsiteFaviconUrl(p.url) || '');
    setFetchedCover(p.coverImage || '');
    setSquareCover(p.coverImage || '');
    setPlatforms(
      p.platforms && p.platforms.length > 0 ? [...p.platforms] : [...DEFAULT_PLATFORMS],
    );
    setDescription(p.description);
    setScreenshots(p.screenshots ?? []);
    setSelectedCatId(p.categoryId);
    setSelectedGenre(p.genre ?? '');
    setPublishFirstPost(p.isPublishedToFeed !== false);
    setView('add');
  }

  async function handleSeedStarterCategories() {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await seedStarterCategories();
      await onRefreshCatalog();
      setFeedback({
        kind: 'ok',
        text: 'Đã tạo sẵn 9 danh mục mẫu. Bạn có thể đăng app ngay!',
      });
    } catch (err) {
      setFeedback({ kind: 'err', text: parseError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handleRestoreLegacyBackup() {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await restoreLegacyBackupToSupabase();
      await onRefreshCatalog();
      setFeedback({
        kind: 'ok',
        text: `Đã khôi phục xong ${res.categoriesCount} danh mục và ${res.productsCount} app (16 đang hiển thị + 3 trong thùng rác) kèm đầy đủ ảnh!`,
      });
    } catch (err) {
      setFeedback({ kind: 'err', text: parseError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadSquareCover(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingCover(true);
    setFeedback(null);
    try {
      const blob = await compressImageToBlob(file, 720, 720, 0.84);
      const folder = editingId ? `products_${editingId}` : 'drafts';
      const url = await uploadImageBlobToStorage(blob, folder, 'cover');
      setSquareCover(url);
      setCoverCleared(false);
    } catch (err) {
      setFeedback({ kind: 'err', text: parseError(err) });
    } finally {
      setUploadingCover(false);
    }
  }

  async function handleUploadScreenshots(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    setUploadingShots(true);
    setFeedback(null);
    try {
      const remaining = SCHEMA_LIMITS.MAX_SCREENSHOTS - screenshots.length;
      const toProcess = files.slice(0, Math.max(0, remaining));
      const folder = editingId ? `products_${editingId}` : 'drafts';
      const added: string[] = [];
      for (let i = 0; i < toProcess.length; i += 1) {
        const blob = await compressImageToBlob(toProcess[i], 540, 960, 0.82);
        const url = await uploadImageBlobToStorage(blob, folder, `shot_${i}`);
        added.push(url);
      }
      if (added.length > 0) {
        setScreenshots((prev) => [...prev, ...added].slice(0, SCHEMA_LIMITS.MAX_SCREENSHOTS));
      }
    } catch (err) {
      setFeedback({ kind: 'err', text: parseError(err) });
    } finally {
      setUploadingShots(false);
    }
  }

  async function handleCreateCategoryInline() {
    const clean = newCatName.trim();
    if (!clean) return;
    setBusy(true);
    setFeedback(null);
    try {
      const inferredType: ProductType = isGamesCategory({ name: clean, type: 'app' })
        ? 'game'
        : 'app';
      const nextOrder = categories.filter((c) => c.type === inferredType).length + 1;
      const id = await createCategory(clean, inferredType, nextOrder, newCatEmoji.trim(), '');
      await onRefreshCatalog();
      setSelectedCatId(id);
      setSelectedGenre('');
      setCreatingCat(false);
      setNewCatName('');
      setNewCatEmoji('');
    } catch (err) {
      setFeedback({ kind: 'err', text: parseError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmDeleteCategory() {
    if (!confirmDeleteCat) return;
    setBusy(true);
    setFeedback(null);
    try {
      await deleteCategory(confirmDeleteCat.id);
      if (selectedCatId === confirmDeleteCat.id) {
        setSelectedCatId('');
        setSelectedGenre('');
      }
      setConfirmDeleteCat(null);
      await onRefreshCatalog();
      setFeedback({ kind: 'ok', text: `Đã xóa danh mục "${confirmDeleteCat.name}".` });
    } catch (err) {
      setFeedback({ kind: 'err', text: parseError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteGenre(genreToRemove: string) {
    if (!selectedCategory) return;
    setBusy(true);
    setFeedback(null);
    try {
      const nextGenres = (selectedCategory.genres ?? []).filter((g) => g !== genreToRemove);
      await updateCategory(
        selectedCategory.id,
        selectedCategory.name,
        selectedCategory.type,
        selectedCategory.order,
        selectedCategory.iconEmoji,
        selectedCategory.bgImage,
        nextGenres,
      );
      if (selectedGenre === genreToRemove) {
        setSelectedGenre('');
      }
      await onRefreshCatalog();
    } catch (err) {
      setFeedback({ kind: 'err', text: parseError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateGenreInline() {
    if (!selectedCategory || !newGenreName.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const added = await addGenreToCategory(
        selectedCategory.id,
        selectedCategory.genres ?? [],
        newGenreName.trim(),
      );
      await onRefreshCatalog();
      setSelectedGenre(added);
      setCreatingGenre(false);
      setNewGenreName('');
    } catch (err) {
      setFeedback({ kind: 'err', text: parseError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitApp(e: React.FormEvent) {
    e.preventDefault();
    const normalized = normalizeUrl(appUrl);
    if (!normalized || !normalized.includes('.')) {
      setFeedback({ kind: 'err', text: 'Vui lòng dán link ứng dụng hợp lệ.' });
      return;
    }
    if (!selectedCatId) {
      setFeedback({ kind: 'err', text: 'Vui lòng chọn danh mục phân loại.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      let titleToSave = fetchedTitle.trim();
      if (!titleToSave) {
        titleToSave = extractDomain(normalized);
      }
      const chosenCat = categories.find((c) => c.id === selectedCatId);
      const productType: ProductType = chosenCat && isGamesCategory(chosenCat) ? 'game' : 'app';
      const coverToSave = squareCover || (coverCleared ? '' : fetchedCover || screenshots[0] || '');

      if (editingId && editingProduct) {
        await updateProduct(editingId, {
          title: titleToSave,
          description,
          url: normalized,
          type: productType,
          categoryId: selectedCatId,
          genre: selectedGenre,
          platforms,
          coverImage: coverToSave,
          screenshots,
          authorName: editingProduct.authorName || '',
          isPinned: editingProduct.isPinned,
        });
        await onRefreshCatalog();
        setFeedback({ kind: 'ok', text: 'Đã lưu thay đổi ứng dụng.' });
      } else {
        await createProduct({
          title: titleToSave,
          description,
          url: normalized,
          type: productType,
          categoryId: selectedCatId,
          genre: selectedGenre,
          platforms,
          coverImage: coverToSave,
          screenshots,
          authorName: '',
          isPinned: false,
          isPublishedToFeed: publishFirstPost,
        });

        if (sourceSubmissionId) {
          await updateSubmissionStatus(sourceSubmissionId, 'approved').catch(() => undefined);
          setSubmissions((prev) =>
            prev.map((s) => (s.id === sourceSubmissionId ? { ...s, status: 'approved' } : s)),
          );
        }

        await onRefreshCatalog();
        const returnToRequests = Boolean(sourceSubmissionId);
        resetAddForm();
        if (returnToRequests) {
          setReqFilter('approved');
          setView('requests');
        } else {
          setFeedback({ kind: 'ok', text: 'Đã đăng ứng dụng lên store.' });
        }
      }
    } catch (err) {
      setFeedback({ kind: 'err', text: parseError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handlePublishFeedNow() {
    if (!editingId) return;
    setBusy(true);
    setFeedback(null);
    try {
      await publishProductToFeed(editingId);
      await onRefreshCatalog();
      setFeedback({ kind: 'ok', text: 'Đã đăng bài lên mục Khám phá.' });
    } catch (err) {
      setFeedback({ kind: 'err', text: parseError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handleSoftDelete(product: ProductDoc) {
    setBusy(true);
    setFeedback(null);
    try {
      await moveProductToTrash(product.id);
      await onRefreshCatalog();
      if (editingId === product.id) {
        resetAddForm();
        setView('apps');
      }
    } catch (err) {
      setFeedback({ kind: 'err', text: parseError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore(product: ProductDoc) {
    setBusy(true);
    setFeedback(null);
    try {
      await restoreProductFromTrash(product.id);
      await onRefreshCatalog();
    } catch (err) {
      setFeedback({ kind: 'err', text: parseError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handlePermanentDelete(product: ProductDoc) {
    setBusy(true);
    setFeedback(null);
    try {
      await deleteProduct(product.id);
      await onRefreshCatalog();
    } catch (err) {
      setFeedback({ kind: 'err', text: parseError(err) });
    } finally {
      setBusy(false);
    }
  }

  function openPinModal(product: ProductDoc) {
    const now = Date.now();
    const defaultEnd = now + 7 * 24 * 60 * 60 * 1000;
    setPinTarget(product);
    setPinStep('config');
    setPinStartStr(toDateTimeLocal(product.pinStartAt > 0 ? product.pinStartAt : now));
    setPinEndStr(toDateTimeLocal(product.pinEndAt > 0 ? product.pinEndAt : defaultEnd));
    setPinKeepAfterExpiry(product.isPinned ? product.pinKeepAfterExpiry : true);
  }

  async function handleConfirmPin() {
    if (!pinTarget) return;
    setBusy(true);
    setFeedback(null);
    try {
      const startMs = parseDateTimeLocal(pinStartStr);
      const endMs = parseDateTimeLocal(pinEndStr);
      const oldPinnedIds = activeProducts
        .filter((p) => p.isPinned && p.id !== pinTarget.id)
        .map((p) => p.id);
      await scheduleProductPin(pinTarget.id, startMs, endMs, pinKeepAfterExpiry, oldPinnedIds);
      await onRefreshCatalog();
      setPinTarget(null);
      setFeedback({ kind: 'ok', text: `Đã gim "${pinTarget.title}".` });
    } catch (err) {
      setFeedback({ kind: 'err', text: parseError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handleUnpinTarget() {
    if (!pinTarget) return;
    setBusy(true);
    try {
      await toggleProductPin(pinTarget.id, false);
      await onRefreshCatalog();
      setPinTarget(null);
    } catch (err) {
      setFeedback({ kind: 'err', text: parseError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestDelete(sub: SubmissionDoc) {
    setBusy(true);
    try {
      if (sub.status === 'rejected') {
        await deleteSubmission(sub.id);
        setSubmissions((prev) => prev.filter((s) => s.id !== sub.id));
      } else {
        await updateSubmissionStatus(sub.id, 'rejected');
        setSubmissions((prev) =>
          prev.map((s) => (s.id === sub.id ? { ...s, status: 'rejected' } : s)),
        );
      }
    } catch (err) {
      setFeedback({ kind: 'err', text: parseError(err) });
    } finally {
      setBusy(false);
    }
  }

  const displayIcon = fetchedIcon || (appUrl.includes('.') ? getWebsiteFaviconUrl(normalizeUrl(appUrl)) : null);
  const displayTitle = fetchedTitle || (appUrl.includes('.') ? extractDomain(normalizeUrl(appUrl)) : '');
  const otherPinnedForModal =
    pinTarget && currentlyPinned && currentlyPinned.id !== pinTarget.id
      ? currentlyPinned
      : currentlyPinned;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0D11] text-white flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
    >
      {/* Minimal Header: ONLY Back button */}
      <header className="shrink-0 pt-safe bg-[#0B0D11]/95 backdrop-blur-md">
        <div className="h-14 px-4 sm:px-6 flex items-center">
          <button
            type="button"
            onClick={handleBack}
            className="min-h-[38px] pr-3.5 pl-2.5 rounded-full bg-[#14161C] hover:bg-[#1E222B] text-white flex items-center gap-1.5 text-sm font-semibold transition-colors"
          >
            <SolidBackIcon className="w-4 h-4" />
            <span>Quay lại</span>
          </button>
        </div>
      </header>

      {/* Scrollable Workspace */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 pb-16">
        <div className="max-w-2xl mx-auto space-y-5 pt-1">
          {feedback && (
            <div
              className={`text-xs rounded-2xl px-4 py-3 ${
                feedback.kind === 'ok'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-red-500/15 text-red-300'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* MAIN MENU: 3 Large Borderless Buttons */}
          {view === 'menu' && (
            <div className="space-y-3.5 pt-2">
              <button
                type="button"
                onClick={() => openAddNew()}
                className="w-full p-6 rounded-3xl bg-[#14161C] hover:bg-[#1B1F29] flex items-center gap-4 text-left transition-colors active:scale-[0.99]"
              >
                <div className="w-14 h-14 rounded-2xl bg-[#2563EB] flex items-center justify-center text-white shrink-0">
                  <SolidPlusSquareIcon className="w-7 h-7" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[20px] font-bold text-white leading-tight">Thêm app</div>
                </div>
                <SolidChevronRightIcon className="w-5 h-5 text-[#6B7280] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setAppsSubView('active');
                  setAppsSearch('');
                  setView('apps');
                  setFeedback(null);
                }}
                className="w-full p-6 rounded-3xl bg-[#14161C] hover:bg-[#1B1F29] flex items-center gap-4 text-left transition-colors active:scale-[0.99]"
              >
                <div className="w-14 h-14 rounded-2xl bg-[#1E293B] flex items-center justify-center text-[#60A5FA] shrink-0">
                  <SolidAppsIcon className="w-7 h-7" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[20px] font-bold text-white leading-tight">Ứng dụng</div>
                  <div className="text-xs text-[#8E95A2] font-mono tabular-nums mt-1">
                    {activeProducts.length}
                  </div>
                </div>
                <SolidChevronRightIcon className="w-5 h-5 text-[#6B7280] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setReqFilter('pending');
                  setReqSearch('');
                  setView('requests');
                  setFeedback(null);
                }}
                className="w-full p-6 rounded-3xl bg-[#14161C] hover:bg-[#1B1F29] flex items-center gap-4 text-left transition-colors active:scale-[0.99]"
              >
                <div className="w-14 h-14 rounded-2xl bg-[#1E293B] flex items-center justify-center text-[#FACC15] shrink-0">
                  <SolidInboxIcon className="w-7 h-7" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[20px] font-bold text-white leading-tight">Yêu cầu</div>
                  <div className="text-xs text-[#8E95A2] font-mono tabular-nums mt-1">
                    {pendingReqCount} chờ duyệt
                  </div>
                </div>
                <SolidChevronRightIcon className="w-5 h-5 text-[#6B7280] shrink-0" />
              </button>

              {/* One-tap restore of recovered Firebase data (6 categories + 16 active apps + 3 trashed + 100 images) */}
              {activeProducts.length < 16 && (
                <div className="p-4 rounded-3xl bg-[#14161C] flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] font-bold text-white leading-tight">
                      Khôi phục 16 app cũ từ Firebase
                    </div>
                    <div className="text-xs text-[#8E95A2] mt-1">
                      Bấm 1 lần để nạp đủ 6 danh mục, 16 app đang hiện (+3 thùng rác), lượt xem, thích, ghim & 100 ảnh gốc.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRestoreLegacyBackup()}
                    disabled={busy}
                    className="shrink-0 min-h-[42px] px-4 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-xs font-semibold text-white disabled:opacity-40 transition-colors"
                  >
                    {busy ? 'Đang nạp...' : 'Khôi phục'}
                  </button>
                </div>
              )}

              {/* Quick starter category seeding when starting fresh with an empty Supabase DB */}
              {categories.length === 0 && (
                <div className="p-4 rounded-3xl bg-[#14161C] flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] font-bold text-white leading-tight">
                      Khởi tạo nhanh danh mục mẫu
                    </div>
                    <div className="text-xs text-[#8E95A2] mt-1">
                      Tạo sẵn 9 danh mục ứng dụng và trò chơi để bắt đầu đăng ngay.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSeedStarterCategories()}
                    disabled={busy}
                    className="shrink-0 min-h-[40px] px-4 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-xs font-semibold text-white disabled:opacity-40 transition-colors"
                  >
                    {busy ? 'Đang tạo...' : 'Tạo ngay'}
                  </button>
                </div>
              )}

              <div className="p-4 rounded-3xl bg-[#14161C] space-y-3">
                <img
                  src="/fb-group-cover.jpg?v=2"
                  alt="Ảnh bìa group Facebook A.i Store"
                  className="w-full aspect-video rounded-2xl object-cover bg-[#0B0D11]"
                />
                <a
                  href="/fb-group-cover.jpg?v=2"
                  download="ai-store-cover.jpg"
                  onClick={async (e) => {
                    try {
                      e.preventDefault();
                      const res = await fetch('/fb-group-cover.jpg?v=2');
                      const blob = await res.blob();
                      const blobUrl = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = blobUrl;
                      a.download = 'ai-store-cover.jpg';
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
                    } catch {
                      // allow default fallback
                    }
                  }}
                  className="w-full min-h-[46px] rounded-2xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-sm font-semibold flex items-center justify-center transition-colors active:scale-[0.99]"
                >
                  Tải ảnh bìa Facebook
                </a>
              </div>

              <button
                type="button"
                onClick={onSignOut}
                className="w-full min-h-[46px] rounded-2xl bg-[#14161C] hover:bg-red-500/15 text-[#9CA3AF] hover:text-red-300 text-sm font-semibold transition-colors"
              >
                Đăng xuất quản trị
              </button>
            </div>
          )}

          {/* VIEW 1: THÊM APP / CHI TIẾT SỬA APP */}
          {view === 'add' && (
            <form onSubmit={handleSubmitApp} className="space-y-5 pt-1">
              {/* 1. Link input */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="url"
                    required
                    maxLength={SCHEMA_LIMITS.URL_MAX}
                    value={appUrl}
                    onChange={(e) => setAppUrl(e.target.value)}
                    placeholder="Dán link app (https://...)"
                    className="flex-1 min-h-[52px] px-4 rounded-2xl bg-[#14161C] text-[15px] text-white placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/50"
                  />
                  <button
                    type="button"
                    onClick={() => void runMetaFetch(appUrl, true)}
                    disabled={fetchingMeta || !appUrl.trim()}
                    aria-label="Cập nhật tên và icon"
                    className="w-[52px] h-[52px] shrink-0 rounded-2xl bg-[#14161C] hover:bg-[#1E222B] text-[#9CA3AF] hover:text-white flex items-center justify-center disabled:opacity-40 transition-colors"
                  >
                    <SolidRefreshIcon className={`w-5 h-5 ${fetchingMeta ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                {/* Locked read-only auto-synced name & icon */}
                {(displayTitle || fetchingMeta) && (
                  <div className="p-3.5 rounded-2xl bg-[#14161C] flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-[#1E222E] overflow-hidden shrink-0 flex items-center justify-center p-1.5">
                      {displayIcon ? (
                        <img
                          src={displayIcon}
                          alt={displayTitle}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain rounded-md"
                        />
                      ) : (
                        <SolidAppsIcon className="w-5 h-5 text-[#6B7280]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px] font-bold text-white truncate">
                        {fetchingMeta ? 'Đang lấy thông tin...' : displayTitle}
                      </div>
                      <div className="text-[11px] text-[#8E95A2] truncate mt-0.5">
                        Tự đồng bộ từ link gốc
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Platform multi-select (3 buttons) */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#8E95A2]">Thiết bị phù hợp</div>
                <div className="grid grid-cols-3 gap-2">
                  {PLATFORM_OPTIONS.map((opt) => {
                    const active = platforms.includes(opt.id);
                    const Icon =
                      opt.id === 'desktop'
                        ? SolidDesktopIcon
                        : opt.id === 'tablet'
                          ? SolidTabletIcon
                          : SolidMobileIcon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setPlatforms((prev) => {
                            const has = prev.includes(opt.id);
                            if (has && prev.length <= 1) return prev;
                            return has ? prev.filter((p) => p !== opt.id) : [...prev, opt.id];
                          });
                        }}
                        className={`min-h-[48px] px-2 rounded-2xl flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-[#14161C] text-[#8E95A2] hover:text-white'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Description */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#8E95A2]">Mô tả</div>
                <textarea
                  rows={4}
                  maxLength={SCHEMA_LIMITS.PRODUCT_DESC_MAX}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Nhập mô tả ứng dụng..."
                  className="w-full px-4 py-3 rounded-2xl bg-[#14161C] text-[14px] text-white placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/50 resize-none"
                />
              </div>

              {/* 4. Dedicated 1:1 square cover image for pinned card */}
              <div className="space-y-2.5">
                <span className="text-xs font-semibold text-[#8E95A2]">
                  Ảnh vuông khi gim (1:1)
                </span>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleUploadSquareCover(e)}
                  className="hidden"
                />
                <div className="p-3.5 rounded-2xl bg-[#14161C] flex items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    disabled={uploadingCover}
                    className="relative w-24 h-24 shrink-0 aspect-square rounded-2xl overflow-hidden bg-[#1C202B] flex items-center justify-center text-[11px] font-semibold text-[#8E95A2] hover:text-white transition-colors"
                  >
                    {squareCover ? (
                      <img
                        src={squareCover}
                        alt="Ảnh vuông khi gim"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>1:1</span>
                    )}
                  </button>
                  <div className="min-w-0 flex-1 space-y-2">
                    <button
                      type="button"
                      onClick={() => coverInputRef.current?.click()}
                      disabled={uploadingCover}
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#1C202B] hover:bg-[#262B39] text-xs font-semibold text-white disabled:opacity-40 transition-colors"
                    >
                      {uploadingCover
                        ? 'Đang tải...'
                        : squareCover
                          ? 'Đổi ảnh vuông'
                          : 'Tải ảnh vuông từ máy'}
                    </button>
                    {squareCover && (
                      <button
                        type="button"
                        onClick={() => {
                          setSquareCover('');
                          setFetchedCover('');
                          setCoverCleared(true);
                        }}
                        className="w-full min-h-[36px] px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-xs font-semibold text-red-300 transition-colors"
                      >
                        Xóa ảnh vuông
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* 5. Upload up to 10 vertical 9:16 screenshots from phone */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#8E95A2]">
                    Ảnh 9:16 ({screenshots.length}/{SCHEMA_LIMITS.MAX_SCREENSHOTS})
                  </span>
                </div>

                <input
                  ref={shotsInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => void handleUploadScreenshots(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => shotsInputRef.current?.click()}
                  disabled={uploadingShots || screenshots.length >= SCHEMA_LIMITS.MAX_SCREENSHOTS}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-[#14161C] hover:bg-[#1E222B] text-sm font-semibold text-white disabled:opacity-40 transition-colors"
                >
                  {uploadingShots
                    ? 'Đang tải ảnh...'
                    : `Tải ảnh từ máy (${screenshots.length}/${SCHEMA_LIMITS.MAX_SCREENSHOTS})`}
                </button>

                {screenshots.length > 0 && (
                  <div className="flex gap-2.5 overflow-x-auto no-scrollbar pt-1">
                    {screenshots.map((src, idx) => (
                      <div
                        key={idx}
                        className="relative w-20 shrink-0 aspect-[9/16] rounded-xl overflow-hidden bg-[#14161C]"
                      >
                        <img
                          src={src}
                          alt={`Ảnh ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setScreenshots((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Xóa ảnh"
                          className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/80 text-white text-xs flex items-center justify-center"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 5. Two-level nested Classification */}
              <div className="space-y-3 p-4 rounded-3xl bg-[#14161C]">
                <div className="text-xs font-semibold text-[#8E95A2]">Thiết lập phân loại</div>

                {/* Level 1: Danh mục (Chủ đề / Trò chơi) */}
                <div className="flex flex-wrap gap-2">
                  {categories.map((cat) => {
                    const active = selectedCatId === cat.id;
                    return (
                      <div
                        key={cat.id}
                        className={`min-h-[40px] rounded-xl flex items-center overflow-hidden transition-colors ${
                          active
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-[#1C202B] text-[#D1D5DB]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCatId(cat.id);
                            setSelectedGenre('');
                            setCreatingGenre(false);
                            setConfirmDeleteCat(null);
                          }}
                          className="h-full pl-3.5 pr-2 py-2 text-[13px] font-semibold flex items-center gap-1.5 hover:text-white"
                        >
                          {cat.iconEmoji ? (
                            <span className="leading-none">{cat.iconEmoji}</span>
                          ) : null}
                          <span>{cat.name}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCat(cat)}
                          aria-label={`Xóa danh mục ${cat.name}`}
                          className={`h-full pr-2.5 pl-1 flex items-center justify-center text-xs transition-colors ${
                            active
                              ? 'text-white/75 hover:text-white'
                              : 'text-[#6B7280] hover:text-red-400'
                          }`}
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => {
                      setCreatingCat((prev) => !prev);
                      setConfirmDeleteCat(null);
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#1C202B] hover:bg-[#262B39] text-[13px] font-semibold text-[#60A5FA]"
                  >
                    + Tạo danh mục mới
                  </button>
                </div>

                {confirmDeleteCat && (
                  <div className="p-3 rounded-2xl bg-red-500/15 space-y-2.5">
                    <p className="text-xs text-red-200 leading-relaxed">
                      Xóa danh mục <strong>{confirmDeleteCat.name}</strong>? Các ứng dụng bên trong sẽ chuyển sang mục <strong>Chưa phân loại</strong>.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCat(null)}
                        className="flex-1 min-h-[36px] rounded-xl bg-[#1C202B] text-xs font-semibold text-[#D1D5DB]"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleConfirmDeleteCategory()}
                        disabled={busy}
                        className="flex-1 min-h-[36px] rounded-xl bg-red-500 text-xs font-bold text-white disabled:opacity-50"
                      >
                        Xóa danh mục
                      </button>
                    </div>
                  </div>
                )}

                {creatingCat && (
                  <div className="p-3 rounded-2xl bg-[#0F1117] space-y-2.5">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={SCHEMA_LIMITS.EMOJI_MAX}
                        value={newCatEmoji}
                        onChange={(e) => setNewCatEmoji(e.target.value)}
                        placeholder="Icon"
                        className="w-16 min-h-[42px] px-2 text-center rounded-xl bg-[#1C202B] text-base text-white placeholder:text-[#6B7280] focus:outline-none"
                      />
                      <input
                        type="text"
                        maxLength={SCHEMA_LIMITS.CATEGORY_NAME_MAX}
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        placeholder="Tên danh mục mới"
                        className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#1C202B] text-sm text-white placeholder:text-[#6B7280] focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCreateCategoryInline()}
                      disabled={busy || !newCatName.trim()}
                      className="w-full min-h-[40px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white disabled:opacity-40"
                    >
                      Tạo danh mục
                    </button>
                  </div>
                )}

                {/* Level 2: Thể loại inside selected Danh mục */}
                {selectedCategory && (
                  <div className="pt-3 space-y-2.5">
                    <div className="text-[11px] font-semibold text-[#8E95A2]">
                      Thể loại trong {selectedCategory.name}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(selectedCategory.genres ?? []).map((g) => {
                        const active = selectedGenre === g;
                        return (
                          <div
                            key={g}
                            className={`min-h-[36px] rounded-xl flex items-center overflow-hidden transition-colors ${
                              active
                                ? 'bg-[#2563EB] text-white'
                                : 'bg-[#1C202B] text-[#D1D5DB]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedGenre((prev) => (prev === g ? '' : g))
                              }
                              className="h-full pl-3 pr-1.5 py-1.5 text-xs font-semibold hover:text-white"
                            >
                              {g}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteGenre(g)}
                              disabled={busy}
                              aria-label={`Xóa thể loại ${g}`}
                              className={`h-full pr-2.5 pl-0.5 flex items-center justify-center text-xs ${
                                active
                                  ? 'text-white/75 hover:text-white'
                                  : 'text-[#6B7280] hover:text-red-400'
                              }`}
                            >
                              ×
                            </button>
                          </div>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => setCreatingGenre((prev) => !prev)}
                        className="min-h-[36px] px-3.5 rounded-xl bg-[#1C202B] hover:bg-[#262B39] text-xs font-semibold text-[#60A5FA]"
                      >
                        + Tạo mới
                      </button>
                    </div>

                    {creatingGenre && (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          maxLength={SCHEMA_LIMITS.GENRE_MAX}
                          value={newGenreName}
                          onChange={(e) => setNewGenreName(e.target.value)}
                          placeholder="Tên thể loại mới"
                          className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#0F1117] text-xs text-white placeholder:text-[#6B7280] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void handleCreateGenreInline()}
                          disabled={busy || !newGenreName.trim()}
                          className="px-4 min-h-[40px] rounded-xl bg-[#2563EB] text-xs font-semibold text-white disabled:opacity-40"
                        >
                          Thêm
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* First-time Discover post checkbox (Add mode) */}
              {!editingId && (
                <label className="p-4 rounded-2xl bg-[#14161C] flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={publishFirstPost}
                    onChange={(e) => setPublishFirstPost(e.target.checked)}
                    className="w-5 h-5 accent-[#2563EB] shrink-0"
                  />
                  <span className="text-sm font-medium text-white">
                    Đăng bài lên mục Khám phá ngay
                  </span>
                </label>
              )}

              {/* Primary Submit Button */}
              <button
                type="submit"
                disabled={busy || uploadingCover || uploadingShots}
                className="w-full min-h-[52px] rounded-2xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-[15px] font-bold disabled:opacity-50 transition-colors"
              >
                {uploadingCover || uploadingShots
                  ? 'Đang tải ảnh lên CDN...'
                  : busy
                    ? 'Đang lưu...'
                    : editingId
                      ? 'Lưu thay đổi'
                      : 'Đăng lên store'}
              </button>

              {/* Edit mode extras: Auto-post to Discover & Move to Trash */}
              {editingId && editingProduct && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handlePublishFeedNow()}
                    disabled={busy}
                    className="min-h-[46px] px-3 rounded-2xl bg-[#14161C] hover:bg-[#1E222B] text-[#60A5FA] text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <SolidSendIcon className="w-4 h-4" />
                    <span>
                      {editingProduct.isPublishedToFeed
                        ? 'Đăng lại bài'
                        : 'Đăng bài tự động'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSoftDelete(editingProduct)}
                    disabled={busy}
                    className="min-h-[46px] px-3 rounded-2xl bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <SolidTrashIcon className="w-4 h-4" />
                    <span>Xóa</span>
                  </button>
                </div>
              )}
            </form>
          )}

          {/* VIEW 2: ỨNG DỤNG (Search + Pinned on top + Pin schedule + Trash) */}
          {view === 'apps' && (
            <div className="space-y-4 pt-1">
              {/* All / Unclassified / Trash sub-tabs */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#14161C]">
                <button
                  type="button"
                  onClick={() => setAppsSubView('active')}
                  className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                    appsSubView === 'active'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#8E95A2] hover:text-white'
                  }`}
                >
                  Tất cả ({activeProducts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAppsSubView('unclassified')}
                  className={`min-h-[40px] px-1.5 rounded-xl text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    appsSubView === 'unclassified'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#8E95A2] hover:text-white'
                  }`}
                >
                  Chưa phân loại ({unclassifiedProducts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAppsSubView('trash')}
                  className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                    appsSubView === 'trash'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#8E95A2] hover:text-white'
                  }`}
                >
                  <SolidTrashIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Rác ({trashedProducts.length})</span>
                </button>
              </div>

              {/* Search bar */}
              <div className="relative w-full">
                <SolidSearchIcon className="w-4 h-4 text-[#6B7280] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={appsSearch}
                  onChange={(e) => setAppsSearch(e.target.value)}
                  placeholder="Tìm ứng dụng..."
                  className="w-full min-h-[46px] pl-11 pr-4 rounded-2xl bg-[#14161C] text-[14px] text-white placeholder:text-[#6B7280] focus:outline-none"
                />
              </div>

              {/* App cards */}
              <div className="space-y-2.5">
                {filteredApps.map((p) => {
                  const matchedCat = categories.find((c) => c.id === p.categoryId);
                  const missingCat = !matchedCat;
                  const missingGenre = !(p.genre ?? '').trim();
                  const subText = missingCat
                    ? 'Chưa có danh mục'
                    : missingGenre
                      ? `${matchedCat.name} · Chưa có thể loại`
                      : `${matchedCat.name} · ${p.genre}`;
                  const icon = getWebsiteFaviconUrl(p.url);
                  return (
                    <div
                      key={p.id}
                      className={`p-3 rounded-2xl flex items-center gap-3 transition-colors ${
                        p.isPinned && appsSubView !== 'trash'
                          ? 'bg-gradient-to-r from-[#1D4ED8]/35 to-[#14161C]'
                          : 'bg-[#14161C]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => appsSubView !== 'trash' && openEditApp(p)}
                        className="flex-1 min-w-0 flex items-center gap-3 text-left"
                      >
                        <div className="w-11 h-11 rounded-xl bg-[#1E222E] overflow-hidden shrink-0 flex items-center justify-center p-1.5">
                          {icon ? (
                            <img
                              src={icon}
                              alt={p.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain rounded"
                            />
                          ) : (
                            <SolidAppsIcon className="w-5 h-5 text-[#6B7280]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[14px] font-semibold text-white truncate">
                            {p.title}
                          </div>
                          <div className="text-[11px] text-[#8E95A2] truncate mt-0.5">
                            <span className={missingCat || missingGenre ? 'text-amber-300/90' : ''}>
                              {subText}
                            </span>
                            {p.isPinned && appsSubView !== 'trash'
                              ? ` · Đang gim (${formatPinRemaining(p)})`
                              : ''}
                          </div>
                        </div>
                      </button>

                      {appsSubView !== 'trash' ? (
                        <button
                          type="button"
                          onClick={() => openPinModal(p)}
                          aria-label="Gim ứng dụng"
                          className={`shrink-0 min-h-[36px] px-3 rounded-xl flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                            p.isPinned
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-[#1C202B] text-[#9CA3AF] hover:text-white'
                          }`}
                        >
                          <SolidPinIcon className="w-3.5 h-3.5" />
                          <span>Gim</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleRestore(p)}
                            disabled={busy}
                            className="min-h-[36px] px-3 rounded-xl bg-emerald-500/15 text-emerald-300 text-xs font-semibold flex items-center gap-1"
                          >
                            <SolidRestoreIcon className="w-3.5 h-3.5" />
                            <span>Khôi phục</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handlePermanentDelete(p)}
                            disabled={busy}
                            className="min-h-[36px] px-3 rounded-xl bg-red-500/15 text-red-400 text-xs font-semibold"
                          >
                            Xóa hẳn
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {filteredApps.length === 0 && (
                  <p className="py-10 text-center text-sm text-[#8E95A2]">
                    {appsSubView === 'trash' ? 'Thùng rác trống.' : 'Chưa có ứng dụng nào.'}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* VIEW 3: YÊU CẦU (Search bar on top + 3 filters: Chờ duyệt, Đã đăng, Xóa) */}
          {view === 'requests' && (
            <div className="space-y-4 pt-1">
              {/* Search bar ABOVE the 3 filter buttons */}
              <div className="relative w-full">
                <SolidSearchIcon className="w-4 h-4 text-[#6B7280] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={reqSearch}
                  onChange={(e) => setReqSearch(e.target.value)}
                  placeholder="Dán link hoặc số Zalo để tìm thẻ..."
                  className="w-full min-h-[46px] pl-11 pr-4 rounded-2xl bg-[#14161C] text-[14px] text-white placeholder:text-[#6B7280] focus:outline-none"
                />
              </div>

              {/* 3 Filter Buttons */}
              <div className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-[#14161C]">
                <button
                  type="button"
                  onClick={() => setReqFilter('pending')}
                  className={`min-h-[40px] rounded-xl text-xs font-semibold transition-colors ${
                    reqFilter === 'pending'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#8E95A2] hover:text-white'
                  }`}
                >
                  Chờ duyệt
                </button>
                <button
                  type="button"
                  onClick={() => setReqFilter('approved')}
                  className={`min-h-[40px] rounded-xl text-xs font-semibold transition-colors ${
                    reqFilter === 'approved'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#8E95A2] hover:text-white'
                  }`}
                >
                  Đã đăng
                </button>
                <button
                  type="button"
                  onClick={() => setReqFilter('rejected')}
                  className={`min-h-[40px] rounded-xl text-xs font-semibold transition-colors ${
                    reqFilter === 'rejected'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#8E95A2] hover:text-white'
                  }`}
                >
                  Xóa
                </button>
              </div>

              {loadingSubs ? (
                <p className="py-10 text-center text-sm text-[#8E95A2]">Đang tải...</p>
              ) : filteredSubmissions.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#8E95A2]">Chưa có yêu cầu nào.</p>
              ) : (
                <div className="space-y-3">
                  {filteredSubmissions.map((sub) => {
                    const isClaim = sub.kind === 'claim';
                    const trimmedContact = sub.zaloPhone.trim();
                    const isContactUrl = /^https?:\/\//i.test(trimmedContact);
                    const isPhoneLike = /^[0-9+\s-]{8,20}$/.test(trimmedContact);
                    const zaloDigits = trimmedContact.replace(/[^\d+]/g, '');
                    const linkedProduct =
                      isClaim && sub.productId
                        ? products.find((p) => p.id === sub.productId) ?? null
                        : null;
                    return (
                      <div key={sub.id} className="p-4 rounded-2xl bg-[#14161C] space-y-3">
                        <div className="min-w-0 space-y-1">
                          {isClaim && (
                            <div className="flex items-center gap-2 text-[11px] font-bold text-amber-300">
                              <span>Chính chủ nhận / sửa / gỡ</span>
                              {sub.productTitle && (
                                <span className="text-white/80 truncate">· {sub.productTitle}</span>
                              )}
                            </div>
                          )}
                          <a
                            href={sub.appUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm font-medium text-[#60A5FA] hover:underline break-all block"
                          >
                            {sub.appUrl}
                          </a>
                          <div className="text-xs text-[#8E95A2] break-all">
                            {isClaim ? 'Liên hệ: ' : 'Zalo: '}
                            <span className="font-mono text-white">{sub.zaloPhone}</span> ·{' '}
                            {formatRelativeDate(sub.createdAt)}
                          </div>
                          {sub.note && (
                            <p className="text-xs text-[#D1D5DB] bg-[#1C202B] rounded-xl px-3 py-2 whitespace-pre-line">
                              {sub.note}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {isPhoneLike && (
                            <a
                              href={`https://zalo.me/${zaloDigits}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[38px] px-3.5 rounded-xl bg-[#1C202B] hover:bg-[#262B39] text-xs font-semibold text-white flex items-center justify-center"
                            >
                              Nhắn Zalo
                            </a>
                          )}

                          {isContactUrl && (
                            <a
                              href={trimmedContact}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[38px] px-3.5 rounded-xl bg-[#1C202B] hover:bg-[#262B39] text-xs font-semibold text-white flex items-center justify-center"
                            >
                              Mở liên hệ
                            </a>
                          )}

                          {isClaim && linkedProduct ? (
                            <button
                              type="button"
                              onClick={() => openEditApp(linkedProduct)}
                              className="min-h-[38px] px-3.5 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-xs font-semibold text-white"
                            >
                              Sửa app
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openAddNew(sub.appUrl, sub.id)}
                              className="min-h-[38px] px-3.5 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-xs font-semibold text-white"
                            >
                              Đăng app
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => void handleRequestDelete(sub)}
                            disabled={busy}
                            className="min-h-[38px] px-3.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-xs font-semibold text-red-400 ml-auto"
                          >
                            {sub.status === 'rejected' ? 'Xóa vĩnh viễn' : 'Xóa'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Pin Schedule Modal (with final confirmation & reminder) */}
      {pinTarget && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPinTarget(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[#14161C] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            {pinStep === 'config' ? (
              <>
                <div className="space-y-2">
                  <h3 className="text-base font-bold text-white truncate">
                    Gim {pinTarget.title}
                  </h3>
                  {otherPinnedForModal && (
                    <div className="p-3 rounded-2xl bg-amber-500/15 text-amber-200 text-xs leading-relaxed">
                      Ứng dụng đang gim <strong>{otherPinnedForModal.title}</strong>{' '}
                      {formatPinRemaining(otherPinnedForModal)} thì hết hạn.
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-[#8E95A2]">Gim từ</span>
                    <input
                      type="datetime-local"
                      value={pinStartStr}
                      onChange={(e) => setPinStartStr(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#1C202B] text-xs text-white focus:outline-none"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-[#8E95A2]">Đến</span>
                    <input
                      type="datetime-local"
                      value={pinEndStr}
                      onChange={(e) => setPinEndStr(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#1C202B] text-xs text-white focus:outline-none"
                    />
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#1C202B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pinKeepAfterExpiry}
                      onChange={(e) => setPinKeepAfterExpiry(e.target.checked)}
                      className="w-4 h-4 accent-[#2563EB]"
                    />
                    <span className="text-xs font-medium text-white">
                      Tiếp tục gim kể cả hết hạn
                    </span>
                  </label>
                </div>

                <div className="flex gap-2 pt-1">
                  {pinTarget.isPinned && (
                    <button
                      type="button"
                      onClick={() => void handleUnpinTarget()}
                      disabled={busy}
                      className="min-h-[44px] px-3.5 rounded-xl bg-red-500/15 text-red-400 text-xs font-semibold"
                    >
                      Bỏ gim
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPinTarget(null)}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#1C202B] text-xs font-semibold text-[#D1D5DB]"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={() => setPinStep('confirm')}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#2563EB] text-xs font-bold text-white"
                  >
                    Gim
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="p-3.5 rounded-2xl bg-amber-500/15 text-amber-200 text-xs leading-relaxed space-y-1">
                  <div className="font-bold text-amber-100">Xác nhận lần cuối</div>
                  {currentlyPinned && currentlyPinned.id !== pinTarget.id ? (
                    <p>
                      Ứng dụng đang gim <strong>{currentlyPinned.title}</strong> (
                      {formatPinRemaining(currentlyPinned)}) sẽ bị thay thế bởi{' '}
                      <strong>{pinTarget.title}</strong>.
                    </p>
                  ) : (
                    <p>
                      Bạn chắc chắn muốn gim <strong>{pinTarget.title}</strong> lên đầu mục Hôm nay?
                    </p>
                  )}
                </div>

                <div className="p-3 rounded-2xl bg-[#1C202B] text-xs text-[#D1D5DB] space-y-1">
                  <div>
                    Từ: <span className="text-white font-mono">{formatDateTimeShort(parseDateTimeLocal(pinStartStr))}</span>
                  </div>
                  <div>
                    Đến: <span className="text-white font-mono">{formatDateTimeShort(parseDateTimeLocal(pinEndStr))}</span>
                  </div>
                  <div>
                    Sau hết hạn:{' '}
                    <span className="text-white">
                      {pinKeepAfterExpiry ? 'Tiếp tục gim' : 'Tự gỡ gim'}
                    </span>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPinStep('config')}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#1C202B] text-xs font-semibold text-[#D1D5DB]"
                  >
                    Quay lại
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleConfirmPin()}
                    disabled={busy}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#2563EB] text-xs font-bold text-white disabled:opacity-50"
                  >
                    {busy ? 'Đang lưu...' : 'Xác nhận gim'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
