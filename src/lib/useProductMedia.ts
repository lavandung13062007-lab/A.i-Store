import type { ProductDoc } from '../types';

/**
 * Resolves a product's cover image and 9:16 screenshots.
 * On Supabase, all images are lightweight CDN URLs stored directly on the product row,
 * so resolution is instantaneous with zero extra database reads.
 */
export function useProductMedia(product: ProductDoc | null): {
  coverImage: string;
  screenshots: string[];
  loading: boolean;
} {
  if (!product) {
    return { coverImage: '', screenshots: [], loading: false };
  }
  return {
    coverImage: product.coverImage ?? '',
    screenshots: product.screenshots ?? [],
    loading: false,
  };
}
