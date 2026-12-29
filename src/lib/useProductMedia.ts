import { useEffect, useState } from 'react';
import type { ProductDoc, ProductMediaDoc } from '../types';
import { fetchProductMedia, getCachedProductMediaSync } from './dataService';

/**
 * Resolves a product's heavy cover image and 9:16 screenshots.
 * - Uses inline fields directly for legacy (unmigrated) products or external URLs.
 * - Lazily fetches products/{id}/media/gallery (memory + IndexedDB cached) only when needed.
 */
export function useProductMedia(product: ProductDoc | null): {
  coverImage: string;
  screenshots: string[];
  loading: boolean;
} {
  const productId = product?.id ?? '';
  const inlineCover = product?.coverImage ?? '';
  const inlineShots = product?.screenshots ?? [];
  const needsRemote =
    Boolean(product) &&
    Boolean(product?.hasMedia) &&
    (inlineShots.length === 0 || !inlineCover);

  const [remote, setRemote] = useState<ProductMediaDoc | null>(() =>
    productId ? getCachedProductMediaSync(productId) : null,
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!product || !needsRemote) {
      setRemote(null);
      setLoading(false);
      return;
    }

    const syncCached = getCachedProductMediaSync(product.id);
    if (syncCached) {
      setRemote(syncCached);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    fetchProductMedia(product.id)
      .then((res) => {
        if (active) setRemote(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [product, needsRemote]);

  if (!product) {
    return { coverImage: '', screenshots: [], loading: false };
  }

  return {
    coverImage: inlineCover || remote?.coverImage || '',
    screenshots: inlineShots.length > 0 ? inlineShots : remote?.screenshots ?? [],
    loading,
  };
}
