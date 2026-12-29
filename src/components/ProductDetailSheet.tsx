import React, { useEffect, useRef, useState } from 'react';
import { deleteReview, fetchReviews, submitOwnerClaim, submitReview } from '../lib/dataService';
import { useLiveAppMeta } from '../lib/liveMeta';
import { useProductMedia } from '../lib/useProductMedia';
import {
  formatSmartTimestamp,
  getAverageRating,
  getProductShareUrl,
  getRankTextColor,
  ProductDoc,
  ReviewDoc,
  SCHEMA_LIMITS,
} from '../types';
import { AppIconBox, AppStoreRow } from './ProductCard';
import {
  PlatformIcons,
  SolidBackIcon,
  SolidShareIcon,
  SolidStarIcon,
} from './SolidIcons';

interface ProductDetailSheetProps {
  product: ProductDoc | null;
  categoryName: string;
  rank: number;
  isAdmin: boolean;
  focusReviews?: boolean;
  onClose: () => void;
  onVisit: (product: ProductDoc) => void;
  onReviewAdded: (productId: string, rating: number) => void;
  onPreviewImage: (src: string) => void;
  relatedProducts?: ProductDoc[];
  getCategoryName?: (categoryId: string) => string;
  onSelectProduct?: (product: ProductDoc) => void;
}

/**
 * Full-screen Apple App Store-style product detail view:
 * Back bar, icon + title + category + Truy cập, stats strip (stars, rank, visits),
 * horizontal 9:16 mini screenshots, expandable description, and star reviews section.
 */
export function ProductDetailSheet({
  product,
  categoryName,
  rank,
  isAdmin,
  focusReviews,
  onClose,
  onVisit,
  onReviewAdded,
  onPreviewImage,
  relatedProducts = [],
  getCategoryName,
  onSelectProduct,
}: ProductDetailSheetProps) {
  const live = useLiveAppMeta(product?.url ?? '', product?.title ?? '');
  const media = useProductMedia(product);
  const [expanded, setExpanded] = useState(false);
  const [reviews, setReviews] = useState<ReviewDoc[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);

  const [rating, setRating] = useState(5);
  const [authorName, setAuthorName] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const [shareCopied, setShareCopied] = useState(false);
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimContact, setClaimContact] = useState('');
  const [claimNote, setClaimNote] = useState('');
  const [claimSubmitting, setClaimSubmitting] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimSent, setClaimSent] = useState(false);

  const reviewsRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setExpanded(false);
    setReviewError(null);
    setComment('');
    setRating(5);
    setShareCopied(false);
    setClaimOpen(false);
    setClaimContact('');
    setClaimNote('');
    setClaimError(null);
    setClaimSent(false);
    scrollRef.current?.scrollTo({ top: 0 });
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    let active = true;
    setLoadingReviews(true);
    fetchReviews(product.id)
      .then((list) => {
        if (active) setReviews(list);
      })
      .catch(() => {
        if (active) setReviews([]);
      })
      .finally(() => {
        if (active) setLoadingReviews(false);
      });
    return () => {
      active = false;
    };
  }, [product?.id]);

  useEffect(() => {
    if (product && focusReviews && reviewsRef.current) {
      const t = window.setTimeout(() => {
        reviewsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
      return () => window.clearTimeout(t);
    }
  }, [product, focusReviews]);

  useEffect(() => {
    if (!product) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const avgRating = getAverageRating(product);
  const gallery =
    media.screenshots.length > 0
      ? media.screenshots
      : media.coverImage
        ? [media.coverImage]
        : [];
  const hasLongDesc =
    product.description.length > 220 || product.description.split('\n').length > 4;

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!product) return;
    setReviewError(null);
    setSubmitting(true);
    try {
      const created = await submitReview(product.id, authorName, rating, comment);
      setReviews((prev) => [created, ...prev]);
      setComment('');
      onReviewAdded(product.id, created.rating);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Không thể gửi đánh giá.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemoveReview(reviewId: string) {
    if (!product) return;
    await deleteReview(product.id, reviewId);
    setReviews((prev) => prev.filter((r) => r.id !== reviewId));
  }

  async function handleShareProduct() {
    if (!product) return;
    const shareUrl = getProductShareUrl(product.id);
    if (!shareUrl) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${live.title} - A.i Store`,
          text: product.description ? product.description.slice(0, 120) : live.title,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    try {
      await navigator.clipboard?.writeText(shareUrl);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  async function handleSubmitClaim(e: React.FormEvent) {
    e.preventDefault();
    if (!product) return;
    setClaimError(null);
    setClaimSubmitting(true);
    try {
      await submitOwnerClaim(product.id, live.title || product.title, product.url, claimContact, claimNote);
      setClaimSent(true);
      setClaimContact('');
      setClaimNote('');
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Không thể gửi yêu cầu lúc này.');
    } finally {
      setClaimSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0D11] text-white flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={product.title}
    >
      {/* Top sticky Back & Share bar (shares A.i Store internal link only) */}
      <header className="shrink-0 pt-safe bg-[#0B0D11]/95 backdrop-blur-md">
        <div className="h-14 px-4 sm:px-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] pr-3 pl-2 rounded-full bg-[#14161C] hover:bg-[#1E222B] text-white flex items-center gap-1.5 text-sm font-semibold transition-colors"
          >
            <SolidBackIcon className="w-4 h-4" />
            <span>Quay lại</span>
          </button>

          <button
            type="button"
            onClick={() => void handleShareProduct()}
            className="min-h-[38px] px-3.5 rounded-full bg-[#14161C] hover:bg-[#1E222B] text-white flex items-center gap-1.5 text-sm font-semibold transition-colors active:scale-95"
          >
            <SolidShareIcon className="w-4 h-4" />
            <span>{shareCopied ? 'Đã chép' : 'Chia sẻ'}</span>
          </button>
        </div>
      </header>

      {/* Scrollable Apple Store body */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 sm:px-6 pb-16">
        <div className="max-w-2xl mx-auto space-y-6 pt-2">
          {/* Hero Header: Icon + Name + Category + Truy cập */}
          <div className="flex items-start gap-4">
            <AppIconBox
              product={product}
              categoryName={categoryName}
              sizeClass="w-20 h-20 sm:w-24 sm:h-24 rounded-[22px]"
              liveIconUrl={live.icon}
            />

            <div className="min-w-0 flex-1 flex flex-col justify-between min-h-[80px] sm:min-h-[96px]">
              <div>
                <h1 className="text-[22px] sm:text-2xl font-bold text-white leading-tight">
                  {live.title}
                </h1>
                <div className="flex items-center gap-1.5 text-[13px] text-[#8E95A2] mt-1 truncate">
                  <PlatformIcons platforms={product.platforms} className="w-3.5 h-3.5 text-[#9CA3AF]" />
                  <span className="truncate">{product.genre || categoryName}</span>
                </div>
              </div>

              <div className="pt-2.5">
                <a
                  href={product.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onVisit(product)}
                  className="inline-flex items-center justify-center min-h-[36px] px-6 rounded-full bg-[#2563EB] hover:bg-[#3B82F6] text-white text-[13px] font-bold transition-colors active:scale-95"
                >
                  Truy cập
                </a>
              </div>
            </div>
          </div>

          {/* 3-Column Stats Strip: Số sao | Xếp hạng | Lượt truy cập */}
          <div className="grid grid-cols-3 gap-2 p-4 rounded-2xl bg-[#14161C] text-center">
            <div>
              <div className="flex items-center justify-center gap-1 text-[18px] font-bold text-white font-mono tabular-nums">
                <span>{avgRating > 0 ? avgRating.toFixed(1) : '—'}</span>
                <SolidStarIcon className="w-4 h-4 text-[#FACC15]" />
              </div>
              <div className="text-[11px] text-[#8E95A2] mt-0.5 font-mono tabular-nums">
                {product.ratingCount} đánh giá
              </div>
            </div>

            <div>
              <div
                className={`text-[18px] font-bold font-mono tabular-nums ${getRankTextColor(
                  rank,
                )}`}
              >
                #{rank}
              </div>
              <div className="text-[11px] text-[#8E95A2] mt-0.5">Xếp hạng</div>
            </div>

            <div>
              <div className="text-[18px] font-bold text-white font-mono tabular-nums">
                {product.visitCount}
              </div>
              <div className="text-[11px] text-[#8E95A2] mt-0.5">Lượt truy cập</div>
            </div>
          </div>

          {/* Horizontal 9:16 mini screenshots */}
          {gallery.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
                {gallery.map((src, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onPreviewImage(src)}
                    className="w-[40vw] max-w-[164px] shrink-0 aspect-[9/16] rounded-2xl overflow-hidden bg-[#14161C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                  >
                    <img
                      src={src}
                      alt={`${product.title} ảnh ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Description with Xem thêm */}
          {product.description && (
            <section className="space-y-1.5">
              <p
                className={`text-[14px] text-[#E5E7EB] leading-relaxed whitespace-pre-line ${
                  expanded ? '' : 'line-clamp-4'
                }`}
              >
                {product.description}
              </p>
              {hasLongDesc && (
                <button
                  type="button"
                  onClick={() => setExpanded((prev) => !prev)}
                  className="text-[13px] font-semibold text-[#60A5FA] hover:text-[#93C5FD]"
                >
                  {expanded ? 'Thu gọn' : 'Xem thêm'}
                </button>
              )}
            </section>
          )}

          {/* Bình luận & đánh giá số sao */}
          <section ref={reviewsRef} className="space-y-4 pt-2">
            <h2 className="text-[18px] font-bold text-white">Bình luận & đánh giá</h2>

            <form
              onSubmit={handleSubmitReview}
              className="p-4 rounded-2xl bg-[#14161C] space-y-3"
            >
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    aria-label={`${star} sao`}
                    className="p-1 transition-transform active:scale-90"
                  >
                    <SolidStarIcon
                      className={`w-7 h-7 ${
                        star <= rating ? 'text-[#FACC15]' : 'text-[#2D3343]'
                      }`}
                    />
                  </button>
                ))}
              </div>

              <input
                type="text"
                maxLength={SCHEMA_LIMITS.REVIEW_AUTHOR_MAX}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Tên của bạn (tùy chọn)"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#1C1F29] text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
              />

              <textarea
                rows={3}
                required
                maxLength={SCHEMA_LIMITS.REVIEW_COMMENT_MAX}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Viết đánh giá của bạn..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#1C1F29] text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 resize-none"
              />

              {reviewError && <p className="text-xs text-red-400">{reviewError}</p>}

              <button
                type="submit"
                disabled={submitting || !comment.trim()}
                className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-sm font-semibold disabled:opacity-40 transition-colors"
              >
                {submitting ? 'Đang gửi...' : 'Gửi đánh giá'}
              </button>
            </form>

            {loadingReviews ? null : (
              <div className="space-y-2.5">
                {reviews.map((rev) => (
                  <div key={rev.id} className="p-4 rounded-2xl bg-[#14161C] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="text-sm font-semibold text-white truncate">
                          {rev.authorName}
                        </span>
                        <span className="text-[11px] text-[#8E95A2] whitespace-nowrap">
                          {formatSmartTimestamp(rev.createdAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <SolidStarIcon
                            key={s}
                            className={`w-3.5 h-3.5 ${
                              s <= rev.rating ? 'text-[#FACC15]' : 'text-[#2D3343]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <p className="text-[13px] text-[#D1D5DB] leading-relaxed whitespace-pre-line">
                      {rev.comment}
                    </p>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveReview(rev.id)}
                        className="text-[11px] text-red-400 hover:underline pt-1"
                      >
                        Xóa bình luận
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Owner Claim / Edit / Remove Request Section */}
          <section className="pt-4 pb-safe">
            {claimSent ? (
              <div className="p-4 rounded-2xl bg-[#14161C] text-center space-y-2">
                <p className="text-[14px] font-semibold text-white">
                  Sẽ liên hệ bạn trong khoảng 30p
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setClaimSent(false);
                    setClaimOpen(false);
                  }}
                  className="text-xs font-semibold text-[#60A5FA] hover:text-[#93C5FD]"
                >
                  Đóng
                </button>
              </div>
            ) : !claimOpen ? (
              <button
                type="button"
                onClick={() => setClaimOpen(true)}
                className="w-full min-h-[44px] px-4 rounded-2xl bg-[#14161C] hover:bg-[#1C202B] text-[13px] font-semibold text-[#9CA3AF] hover:text-white transition-colors"
              >
                Chính chủ nhận / sửa / gỡ
              </button>
            ) : (
              <form
                onSubmit={handleSubmitClaim}
                className="p-4 rounded-2xl bg-[#14161C] space-y-3"
              >
                <div className="text-[14px] font-bold text-white">
                  Chính chủ nhận / sửa / gỡ
                </div>
                <input
                  type="text"
                  required
                  minLength={SCHEMA_LIMITS.CONTACT_MIN}
                  maxLength={SCHEMA_LIMITS.CONTACT_MAX}
                  value={claimContact}
                  onChange={(e) => setClaimContact(e.target.value)}
                  placeholder="Số Zalo, link Facebook hoặc cách liên hệ..."
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#1C1F29] text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                />
                <textarea
                  rows={2}
                  maxLength={SCHEMA_LIMITS.NOTE_MAX}
                  value={claimNote}
                  onChange={(e) => setClaimNote(e.target.value)}
                  placeholder="Ghi chú thêm (tùy chọn)..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#1C1F29] text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 resize-none"
                />
                {claimError && <p className="text-xs text-red-400">{claimError}</p>}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setClaimOpen(false);
                      setClaimError(null);
                    }}
                    className="flex-1 min-h-[42px] rounded-xl bg-[#1C1F29] hover:bg-[#262B39] text-xs font-semibold text-[#D1D5DB] transition-colors"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={claimSubmitting || claimContact.trim().length < SCHEMA_LIMITS.CONTACT_MIN}
                    className="flex-1 min-h-[42px] rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-xs font-semibold text-white disabled:opacity-40 transition-colors"
                  >
                    {claimSubmitting ? 'Đang gửi...' : 'Gửi yêu cầu'}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Related apps from the same category or genre */}
          {relatedProducts.length > 0 && onSelectProduct && (
            <section className="space-y-3 pt-2 pb-safe">
              <h2 className="text-[18px] font-bold text-white">Ứng dụng liên quan</h2>
              <div className="space-y-2.5">
                {relatedProducts.map((rel) => (
                  <AppStoreRow
                    key={rel.id}
                    product={rel}
                    categoryName={getCategoryName ? getCategoryName(rel.categoryId) : categoryName}
                    showVisitCount={false}
                    onOpen={(p) => onSelectProduct(p)}
                    onVisit={onVisit}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
