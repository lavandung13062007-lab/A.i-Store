import { useEffect, useState } from 'react';
import {
  formatSmartTimestamp,
  getProductShareUrl,
  getRankTextColor,
  getWebsiteFaviconUrl,
  ProductDoc,
  ProductType,
} from '../types';
import { useLiveAppMeta } from '../lib/liveMeta';
import { useProductMedia } from '../lib/useProductMedia';
import {
  CategorySolidIcon,
  getCategoryBannerGradient,
  PlatformIcons,
  SolidCommentIcon,
  SolidGameIcon,
  SolidHeartIcon,
  SolidShareIcon,
} from './SolidIcons';

interface AppIconBoxProps {
  product: ProductDoc;
  categoryName: string;
  sizeClass?: string;
  liveIconUrl?: string | null;
}

/**
 * Displays the app's own live website icon when available, falling back to favicon,
 * coverImage, and finally a solid category icon on a dark rounded tile.
 */
export function AppIconBox({
  product,
  categoryName,
  sizeClass = 'w-12 h-12 rounded-xl',
  liveIconUrl,
}: AppIconBoxProps) {
  const faviconUrl = liveIconUrl || getWebsiteFaviconUrl(product.url);
  const [stage, setStage] = useState<'favicon' | 'cover' | 'fallback'>(
    faviconUrl ? 'favicon' : product.coverImage ? 'cover' : 'fallback',
  );

  useEffect(() => {
    setStage(faviconUrl ? 'favicon' : product.coverImage ? 'cover' : 'fallback');
  }, [faviconUrl, product.coverImage]);

  if (stage === 'favicon' && faviconUrl) {
    return (
      <div
        className={`${sizeClass} shrink-0 bg-[#1B1F29] flex items-center justify-center overflow-hidden p-2`}
      >
        <img
          src={faviconUrl}
          alt={product.title}
          referrerPolicy="no-referrer"
          onError={() => setStage(product.coverImage ? 'cover' : 'fallback')}
          className="w-full h-full object-contain rounded-md"
        />
      </div>
    );
  }

  if (stage === 'cover' && product.coverImage) {
    return (
      <div className={`${sizeClass} shrink-0 bg-[#1B1F29] overflow-hidden`}>
        <img
          src={product.coverImage}
          alt={product.title}
          referrerPolicy="no-referrer"
          onError={() => setStage('fallback')}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} shrink-0 bg-gradient-to-br ${getCategoryBannerGradient(
        categoryName,
        product.type,
      )} flex items-center justify-center text-white`}
    >
      {product.type === 'game' ? (
        <SolidGameIcon className="w-6 h-6" />
      ) : (
        <CategorySolidIcon name={categoryName} type={product.type} className="w-6 h-6" />
      )}
    </div>
  );
}

interface PinnedCard99Props {
  product: ProductDoc;
  categoryName: string;
  onOpen: (product: ProductDoc) => void;
  onVisit: (product: ProductDoc) => void;
}

/**
 * Strictly square (1:1) pinned card where outer width === outer height,
 * with the bottom app bar overlaid over a dark gradient scrim inside the square.
 */
export function PinnedCard99({ product, categoryName, onOpen, onVisit }: PinnedCard99Props) {
  const [imgFailed, setImgFailed] = useState(false);
  const live = useLiveAppMeta(product.url, product.title);
  const media = useProductMedia(product);
  const showImage = Boolean(media.coverImage) && !imgFailed;
  const subLabel = product.genre || categoryName;

  useEffect(() => {
    setImgFailed(false);
  }, [media.coverImage]);

  return (
    <div
      onClick={() => onOpen(product)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(product);
        }
      }}
      className="group relative w-full aspect-square rounded-2xl overflow-hidden bg-[#1B1F29] cursor-pointer transition-transform duration-200 active:scale-[0.985]"
    >
      {showImage ? (
        <img
          src={media.coverImage}
          alt={live.title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
      ) : (
        <div
          className={`absolute inset-0 w-full h-full bg-gradient-to-br ${getCategoryBannerGradient(
            categoryName,
            product.type,
          )} flex items-center justify-center text-white/30`}
        >
          <CategorySolidIcon name={categoryName} type={product.type} className="w-16 h-16" />
        </div>
      )}

      {/* Dark scrim so bottom bar stays crisp on any image */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/95 via-black/55 to-transparent" />

      {/* Bottom info bar overlaid inside the square */}
      <div className="absolute inset-x-0 bottom-0 p-3.5 flex items-center gap-3">
        <AppIconBox
          product={product}
          categoryName={categoryName}
          sizeClass="w-11 h-11 rounded-xl"
          liveIconUrl={live.icon}
        />
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-bold text-white truncate leading-tight">
            {live.title}
          </h3>
          <div className="flex items-center gap-1.5 text-[12px] text-white/80 truncate mt-0.5">
            <PlatformIcons platforms={product.platforms} className="w-3 h-3 text-white/80" />
            <span className="truncate">{subLabel}</span>
          </div>
        </div>
        <a
          href={product.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            e.stopPropagation();
            onVisit(product);
          }}
          className="shrink-0 min-h-[34px] px-3.5 py-1.5 rounded-full bg-[#2563EB] hover:bg-[#3B82F6] text-white text-[12px] font-semibold flex items-center justify-center whitespace-nowrap transition-colors active:scale-95"
        >
          Truy cập
        </a>
      </div>
    </div>
  );
}

interface AppStoreRowProps {
  product: ProductDoc;
  categoryName: string;
  rank?: number;
  showVisitCount?: boolean;
  onOpen: (product: ProductDoc) => void;
  onVisit: (product: ProductDoc) => void;
}

export function AppStoreRow({
  product,
  categoryName,
  rank,
  showVisitCount,
  onOpen,
  onVisit,
}: AppStoreRowProps) {
  const live = useLiveAppMeta(product.url, product.title);
  const subLabel = product.genre || categoryName;

  return (
    <div
      onClick={() => onOpen(product)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(product);
        }
      }}
      className="w-full flex items-center gap-3 p-3 rounded-2xl bg-[#14161C] hover:bg-[#1B1E27] transition-colors cursor-pointer"
    >
      {typeof rank === 'number' && (
        <span
          className={`w-7 shrink-0 font-mono text-[13px] font-bold tabular-nums text-center ${getRankTextColor(
            rank,
          )}`}
        >
          #{rank}
        </span>
      )}

      <AppIconBox product={product} categoryName={categoryName} liveIconUrl={live.icon} />

      <div className="min-w-0 flex-1">
        <h3 className="text-[15px] font-semibold text-white truncate leading-snug">
          {live.title}
        </h3>
        <div className="flex items-center gap-1.5 text-[12px] text-[#8E95A2] truncate mt-0.5">
          <PlatformIcons platforms={product.platforms} className="w-3 h-3 text-[#8E95A2]" />
          <span className="truncate">{subLabel}</span>
          {showVisitCount && (
            <span className="font-mono tabular-nums shrink-0">· {product.visitCount}</span>
          )}
        </div>
      </div>

      <a
        href={product.url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          e.stopPropagation();
          onVisit(product);
        }}
        className="shrink-0 min-h-[34px] px-3.5 py-1.5 rounded-full bg-[#2563EB] hover:bg-[#3B82F6] text-white text-[12px] font-semibold flex items-center justify-center whitespace-nowrap transition-colors active:scale-95"
      >
        Truy cập
      </a>
    </div>
  );
}

interface DiscoverPostCardProps {
  product: ProductDoc;
  categoryName: string;
  isFeatured?: boolean;
  liked: boolean;
  onOpen: (product: ProductDoc, focusReviews?: boolean) => void;
  onVisit: (product: ProductDoc) => void;
  onLike: (product: ProductDoc) => void;
  onPreviewImage: (src: string) => void;
}

/**
 * Social post card for Discover (Khám phá):
 * Top row (app icon, title, category + smart time, Truy cập CTA),
 * 5-line clamped description with "Xem thêm", 9:16 screenshot strip,
 * and Heart / Comment / Share bottom action bar.
 */
export function DiscoverPostCard({
  product,
  categoryName,
  isFeatured,
  liked,
  onOpen,
  onVisit,
  onLike,
  onPreviewImage,
}: DiscoverPostCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const live = useLiveAppMeta(product.url, product.title);
  const media = useProductMedia(product);
  const subLabel = product.genre || categoryName;

  const timeLabel = formatSmartTimestamp(product.feedPublishedAt || product.createdAt);
  const hasLongDesc = product.description.length > 180 || product.description.split('\n').length > 4;
  const gallery =
    media.screenshots.length > 0
      ? media.screenshots
      : media.coverImage
        ? [media.coverImage]
        : [];

  async function handleShare() {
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
        // Fallback to copy
      }
    }
    try {
      await navigator.clipboard?.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  }

  return (
    <article
      className={`rounded-3xl p-4 sm:p-5 space-y-3.5 transition-colors ${
        isFeatured
          ? 'bg-gradient-to-br from-[#1D4ED8]/50 via-[#172554]/90 to-[#141928] shadow-lg shadow-[#1D4ED8]/20'
          : 'bg-[#14161C]'
      }`}
    >
      {/* Top Row: Icon + Name/Category/Time + Truy cập */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onOpen(product, false)}
          className="shrink-0 focus-visible:outline-none"
        >
          <AppIconBox
            product={product}
            categoryName={categoryName}
            sizeClass="w-11 h-11 rounded-xl"
            liveIconUrl={live.icon}
          />
        </button>

        <button
          type="button"
          onClick={() => onOpen(product, false)}
          className="min-w-0 flex-1 text-left focus-visible:outline-none"
        >
          <h3 className="text-[15px] font-bold text-white truncate leading-tight">
            {live.title}
          </h3>
          <div className="flex items-center gap-1.5 text-[12px] text-[#8E95A2] truncate mt-0.5">
            <PlatformIcons platforms={product.platforms} className="w-3 h-3 text-[#9CA3AF]" />
            <span className="truncate">{subLabel}</span>
            {timeLabel && <span className="shrink-0">· {timeLabel}</span>}
          </div>
        </button>

        <a
          href={product.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => onVisit(product)}
          className="shrink-0 min-h-[34px] px-3.5 py-1.5 rounded-full bg-[#2563EB] hover:bg-[#3B82F6] text-white text-[12px] font-semibold flex items-center justify-center whitespace-nowrap transition-colors active:scale-95"
        >
          Truy cập
        </a>
      </div>

      {/* Description capped at 5 lines with Xem thêm */}
      {product.description && (
        <div className="space-y-1">
          <p
            className={`text-[14px] text-[#E5E7EB] leading-relaxed whitespace-pre-line ${
              expanded ? '' : 'line-clamp-5'
            }`}
          >
            {product.description}
          </p>
          {hasLongDesc && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="text-[12px] font-semibold text-[#60A5FA] hover:text-[#93C5FD]"
            >
              {expanded ? 'Thu gọn' : 'Xem thêm'}
            </button>
          )}
        </div>
      )}

      {/* 9:16 vertical screenshots row */}
      {gallery.length > 0 && (
        <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
          {gallery.map((src, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onPreviewImage(src)}
              className="w-[36vw] max-w-[148px] shrink-0 aspect-[9/16] rounded-2xl overflow-hidden bg-[#1B1F29] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <img
                src={src}
                alt={`${product.title} ${idx + 1}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {/* Action bar: Heart, Comment, Share */}
      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => onLike(product)}
          className={`min-h-[36px] px-3.5 rounded-full flex items-center gap-1.5 text-[12px] font-semibold transition-colors ${
            liked
              ? 'bg-rose-500/20 text-rose-400'
              : 'bg-white/5 text-[#9CA3AF] hover:text-white hover:bg-white/10'
          }`}
        >
          <SolidHeartIcon className="w-4 h-4" />
          <span className="font-mono tabular-nums">{product.likeCount}</span>
        </button>

        <button
          type="button"
          onClick={() => onOpen(product, true)}
          className="min-h-[36px] px-3.5 rounded-full bg-white/5 text-[#9CA3AF] hover:text-white hover:bg-white/10 flex items-center gap-1.5 text-[12px] font-semibold transition-colors"
        >
          <SolidCommentIcon className="w-4 h-4" />
          <span className="font-mono tabular-nums">{product.ratingCount}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleShare()}
          className="min-h-[36px] px-3.5 rounded-full bg-white/5 text-[#9CA3AF] hover:text-white hover:bg-white/10 flex items-center gap-1.5 text-[12px] font-semibold transition-colors ml-auto"
        >
          <SolidShareIcon className="w-4 h-4" />
          <span>{copied ? 'Đã chép' : 'Chia sẻ'}</span>
        </button>
      </div>
    </article>
  );
}

interface CategoryBanner62Props {
  name: string;
  type: ProductType;
  count: number;
  iconEmoji?: string;
  bgImage?: string;
  onClick: () => void;
}

export function CategoryBanner62({
  name,
  type,
  count,
  iconEmoji,
  bgImage,
  onClick,
}: CategoryBanner62Props) {
  const [bgFailed, setBgFailed] = useState(false);
  const showBg = Boolean(bgImage) && !bgFailed;

  useEffect(() => {
    setBgFailed(false);
  }, [bgImage]);

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative w-full aspect-[6/2] rounded-2xl overflow-hidden bg-gradient-to-r ${getCategoryBannerGradient(
        name,
        type,
      )} px-5 sm:px-6 flex items-center justify-between text-left transition-transform duration-200 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]`}
    >
      {showBg && (
        <>
          <img
            src={bgImage}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/50 to-black/25" />
        </>
      )}

      <div className="relative z-10 flex items-center gap-4 min-w-0">
        <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-black/35 backdrop-blur-xs flex items-center justify-center text-white shrink-0 transition-transform duration-200 group-hover:scale-105">
          {iconEmoji ? (
            <span className="text-2xl sm:text-[28px] leading-none select-none">{iconEmoji}</span>
          ) : (
            <CategorySolidIcon name={name} type={type} className="w-6 h-6 sm:w-7 sm:h-7" />
          )}
        </div>
        <div className="min-w-0">
          <div className="text-[18px] sm:text-[20px] font-bold text-white truncate leading-tight">
            {name}
          </div>
          <div className="mt-1 text-[13px] text-white/80 font-mono tabular-nums">
            {count} {type === 'game' ? 'trò chơi' : 'ứng dụng'}
          </div>
        </div>
      </div>

      {!showBg && (
        <div className="relative z-10 shrink-0 -mr-2 text-white/10">
          {iconEmoji ? (
            <span className="text-6xl sm:text-7xl leading-none select-none">{iconEmoji}</span>
          ) : (
            <CategorySolidIcon name={name} type={type} className="w-16 h-16 sm:w-20 sm:h-20" />
          )}
        </div>
      )}
    </button>
  );
}

interface GameSearchCardProps {
  product: ProductDoc;
  categoryName: string;
  onOpen: (product: ProductDoc) => void;
  onVisit: (product: ProductDoc) => void;
  onPreviewImage: (src: string) => void;
}

/**
 * Compact game search result card modeled after DiscoverPostCard:
 * shows icon, title, platform/genre, visit count, Truy cập CTA, and 9:16 screenshots only
 * (no description, heart, comment, or share actions).
 */
export function GameSearchCard({
  product,
  categoryName,
  onOpen,
  onVisit,
  onPreviewImage,
}: GameSearchCardProps) {
  const live = useLiveAppMeta(product.url, product.title);
  const media = useProductMedia(product);
  const subLabel = product.genre || categoryName;
  const gallery =
    media.screenshots.length > 0
      ? media.screenshots
      : media.coverImage
        ? [media.coverImage]
        : [];

  return (
    <article className="rounded-3xl p-4 sm:p-5 space-y-3.5 bg-[#14161C]">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onOpen(product)}
          className="shrink-0 focus-visible:outline-none"
        >
          <AppIconBox
            product={product}
            categoryName={categoryName}
            sizeClass="w-11 h-11 rounded-xl"
            liveIconUrl={live.icon}
          />
        </button>

        <button
          type="button"
          onClick={() => onOpen(product)}
          className="min-w-0 flex-1 text-left focus-visible:outline-none"
        >
          <h3 className="text-[15px] font-bold text-white truncate leading-tight">
            {live.title}
          </h3>
          <div className="flex items-center gap-1.5 text-[12px] text-[#8E95A2] truncate mt-0.5">
            <PlatformIcons platforms={product.platforms} className="w-3 h-3 text-[#9CA3AF]" />
            <span className="truncate">{subLabel}</span>
            <span className="shrink-0 font-mono tabular-nums text-[#CBD5E1]">
              · {product.visitCount} lượt truy cập
            </span>
          </div>
        </button>

        <a
          href={product.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => onVisit(product)}
          className="shrink-0 min-h-[34px] px-3.5 py-1.5 rounded-full bg-[#2563EB] hover:bg-[#3B82F6] text-white text-[12px] font-semibold flex items-center justify-center whitespace-nowrap transition-colors active:scale-95"
        >
          Truy cập
        </a>
      </div>

      {gallery.length > 0 && (
        <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
          {gallery.map((src, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onPreviewImage(src)}
              className="w-[36vw] max-w-[148px] shrink-0 aspect-[9/16] rounded-2xl overflow-hidden bg-[#1B1F29] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <img
                src={src}
                alt={`${product.title} ${idx + 1}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </article>
  );
}
