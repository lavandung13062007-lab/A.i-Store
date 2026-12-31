-- ============================================================================
-- A.i Store — Supabase PostgreSQL Schema, Strict RLS & Storage Bucket
-- Run this ENTIRE script once in Supabase Dashboard → SQL Editor → Run
-- ============================================================================

-- 1. Verified Admin Check (never trusts unconfirmed emails or client flags)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id = auth.uid()
      AND lower(u.email) = 'lavandung13062007@gmail.com'
      AND u.email_confirmed_at IS NOT NULL
  );
$$;

-- 2. Categories Table
CREATE TABLE IF NOT EXISTS public.categories (
  id text PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,64}$'),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 50),
  type text NOT NULL CHECK (type IN ('app', 'game')),
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 999),
  icon_emoji text NOT NULL DEFAULT '' CHECK (char_length(icon_emoji) <= 16),
  bg_image text NOT NULL DEFAULT '' CHECK (char_length(bg_image) <= 200000),
  genres text[] NOT NULL DEFAULT '{}' CHECK (coalesce(array_length(genres, 1), 0) <= 30),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Products Table (lightweight URLs pointing to Supabase Storage CDN)
CREATE TABLE IF NOT EXISTS public.products (
  id text PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,64}$'),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
  url text NOT NULL CHECK (char_length(url) BETWEEN 8 AND 500 AND url ~ '^https?://.+'),
  type text NOT NULL CHECK (type IN ('app', 'game')),
  category_id text NOT NULL CHECK (category_id ~ '^[a-zA-Z0-9_-]{1,64}$'),
  genre text NOT NULL DEFAULT '' CHECK (char_length(genre) <= 40),
  platforms text[] NOT NULL DEFAULT ARRAY['mobile', 'desktop']::text[]
    CHECK (coalesce(array_length(platforms, 1), 0) <= 3 AND platforms <@ ARRAY['desktop', 'mobile', 'tablet']::text[]),
  cover_image text NOT NULL DEFAULT '' CHECK (char_length(cover_image) <= 200000),
  screenshots text[] NOT NULL DEFAULT '{}' CHECK (coalesce(array_length(screenshots, 1), 0) <= 10),
  author_name text NOT NULL DEFAULT '' CHECK (char_length(author_name) <= 60),
  is_pinned boolean NOT NULL DEFAULT false,
  pin_start_at bigint NOT NULL DEFAULT 0 CHECK (pin_start_at >= 0),
  pin_end_at bigint NOT NULL DEFAULT 0 CHECK (pin_end_at >= 0),
  pin_keep_after_expiry boolean NOT NULL DEFAULT true,
  is_deleted boolean NOT NULL DEFAULT false,
  is_published_to_feed boolean NOT NULL DEFAULT true,
  feed_published_at timestamptz,
  visit_count integer NOT NULL DEFAULT 0 CHECK (visit_count >= 0),
  like_count integer NOT NULL DEFAULT 0 CHECK (like_count >= 0),
  rating_sum integer NOT NULL DEFAULT 0 CHECK (rating_sum >= 0),
  rating_count integer NOT NULL DEFAULT 0 CHECK (rating_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_created_at ON public.products (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_category_id ON public.products (category_id);

-- 4. Unique Visit & Like Tracking Tables (enforces 1 per device per product)
CREATE TABLE IF NOT EXISTS public.product_visits (
  product_id text NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  device_id text NOT NULL CHECK (device_id ~ '^[a-zA-Z0-9_-]{1,64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (product_id, device_id)
);

CREATE TABLE IF NOT EXISTS public.product_likes (
  product_id text NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  device_id text NOT NULL CHECK (device_id ~ '^[a-zA-Z0-9_-]{1,64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (product_id, device_id)
);

-- 5. Reviews Table
CREATE TABLE IF NOT EXISTS public.reviews (
  id text PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,64}$'),
  product_id text NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  author_name text NOT NULL CHECK (char_length(author_name) BETWEEN 1 AND 40),
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL CHECK (char_length(comment) BETWEEN 1 AND 300),
  device_id text NOT NULL CHECK (device_id ~ '^[a-zA-Z0-9_-]{1,64}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reviews_product_created ON public.reviews (product_id, created_at DESC);

-- 6. Submissions & Owner Claims Table (contact/Zalo PII readable ONLY by admin)
CREATE TABLE IF NOT EXISTS public.submissions (
  id text PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,64}$'),
  app_url text NOT NULL CHECK (char_length(app_url) BETWEEN 8 AND 500 AND app_url ~ '^https?://.+'),
  zalo_phone text NOT NULL CHECK (char_length(zalo_phone) BETWEEN 3 AND 300),
  kind text NOT NULL DEFAULT 'submit' CHECK (kind IN ('submit', 'claim')),
  product_id text CHECK (product_id IS NULL OR product_id ~ '^[a-zA-Z0-9_-]{1,64}$'),
  product_title text CHECK (product_title IS NULL OR char_length(product_title) <= 80),
  note text CHECK (note IS NULL OR char_length(note) <= 500),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_submissions_created_at ON public.submissions (created_at DESC);

-- 7. Enable Row Level Security on every table
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;

-- Categories Policies
DROP POLICY IF EXISTS "Public read categories" ON public.categories;
CREATE POLICY "Public read categories" ON public.categories FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admin write categories" ON public.categories;
CREATE POLICY "Admin write categories" ON public.categories FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Products Policies
DROP POLICY IF EXISTS "Public read products" ON public.products;
CREATE POLICY "Public read products" ON public.products FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admin write products" ON public.products;
CREATE POLICY "Admin write products" ON public.products FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Visits & Likes Policies (public writes go ONLY via atomic RPC functions below)
DROP POLICY IF EXISTS "Admin read visits" ON public.product_visits;
CREATE POLICY "Admin read visits" ON public.product_visits FOR SELECT USING (public.is_admin());
DROP POLICY IF EXISTS "Admin read likes" ON public.product_likes;
CREATE POLICY "Admin read likes" ON public.product_likes FOR SELECT USING (public.is_admin());

-- Reviews Policies
DROP POLICY IF EXISTS "Public read reviews" ON public.reviews;
CREATE POLICY "Public read reviews" ON public.reviews FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admin delete reviews" ON public.reviews;
CREATE POLICY "Admin delete reviews" ON public.reviews FOR DELETE USING (public.is_admin());

-- Submissions PII Policies (write-only for public, readable/manageable solely by admin)
DROP POLICY IF EXISTS "Public create pending submissions" ON public.submissions;
CREATE POLICY "Public create pending submissions" ON public.submissions
  FOR INSERT
  WITH CHECK (status = 'pending');
DROP POLICY IF EXISTS "Admin manage submissions" ON public.submissions;
CREATE POLICY "Admin manage submissions" ON public.submissions
  FOR SELECT USING (public.is_admin());
DROP POLICY IF EXISTS "Admin update submissions" ON public.submissions;
CREATE POLICY "Admin update submissions" ON public.submissions
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Admin delete submissions" ON public.submissions;
CREATE POLICY "Admin delete submissions" ON public.submissions
  FOR DELETE USING (public.is_admin());

-- 7b. Explicit least-privilege role grants (required on newer Supabase projects)
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Public catalog & reviews: read-only for visitors
GRANT SELECT ON public.categories, public.products, public.reviews TO anon, authenticated;

-- Public write-only submission form (RLS enforces status = 'pending')
GRANT INSERT ON public.submissions TO anon, authenticated;

-- Admin management rights (RLS public.is_admin() strictly gates every row)
GRANT INSERT, UPDATE, DELETE ON public.categories, public.products TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.submissions TO authenticated;
GRANT SELECT ON public.product_visits, public.product_likes TO authenticated;
GRANT DELETE ON public.reviews TO authenticated;

-- Ensure PostgREST refreshes schema cache immediately
NOTIFY pgrst, 'reload schema';

-- 8. Atomic Public RPC Functions (prevent fake counters without opening UPDATE on products)
CREATE OR REPLACE FUNCTION public.record_unique_visit(p_product_id text, p_device_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted_count integer;
BEGIN
  IF p_product_id !~ '^[a-zA-Z0-9_-]{1,64}$' OR p_device_id !~ '^[a-zA-Z0-9_-]{1,64}$' THEN
    RETURN false;
  END IF;

  INSERT INTO public.product_visits (product_id, device_id)
  VALUES (p_product_id, p_device_id)
  ON CONFLICT (product_id, device_id) DO NOTHING;

  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  IF inserted_count = 1 THEN
    UPDATE public.products
    SET visit_count = visit_count + 1, updated_at = now()
    WHERE id = p_product_id;
    RETURN true;
  END IF;
  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_unique_like(p_product_id text, p_device_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted_count integer;
BEGIN
  IF p_product_id !~ '^[a-zA-Z0-9_-]{1,64}$' OR p_device_id !~ '^[a-zA-Z0-9_-]{1,64}$' THEN
    RETURN false;
  END IF;

  INSERT INTO public.product_likes (product_id, device_id)
  VALUES (p_product_id, p_device_id)
  ON CONFLICT (product_id, device_id) DO NOTHING;

  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  IF inserted_count = 1 THEN
    UPDATE public.products
    SET like_count = like_count + 1, updated_at = now()
    WHERE id = p_product_id;
    RETURN true;
  END IF;
  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_product_review(
  p_id text,
  p_product_id text,
  p_author_name text,
  p_rating integer,
  p_comment text,
  p_device_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_author text := left(coalesce(nullif(btrim(p_author_name), ''), 'Người dùng'), 40);
  v_rating integer := greatest(1, least(5, p_rating));
  v_comment text := left(btrim(coalesce(p_comment, '')), 300);
  v_created timestamptz := now();
BEGIN
  IF p_id !~ '^[a-zA-Z0-9_-]{1,64}$'
    OR p_product_id !~ '^[a-zA-Z0-9_-]{1,64}$'
    OR p_device_id !~ '^[a-zA-Z0-9_-]{1,64}$'
    OR char_length(v_comment) = 0 THEN
    RAISE EXCEPTION 'Invalid review input';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.products WHERE id = p_product_id) THEN
    RAISE EXCEPTION 'Product not found';
  END IF;

  INSERT INTO public.reviews (id, product_id, author_name, rating, comment, device_id, created_at)
  VALUES (p_id, p_product_id, v_author, v_rating, v_comment, p_device_id, v_created);

  UPDATE public.products
  SET rating_sum = rating_sum + v_rating,
      rating_count = rating_count + 1,
      updated_at = now()
  WHERE id = p_product_id;

  RETURN jsonb_build_object(
    'id', p_id,
    'authorName', v_author,
    'rating', v_rating,
    'comment', v_comment,
    'deviceId', p_device_id,
    'createdAt', (extract(epoch from v_created) * 1000)::bigint
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_unique_visit(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_unique_like(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_product_review(text, text, text, integer, text, text) TO anon, authenticated;

-- 9. Public CDN Storage Bucket for Real App Cover & Screenshot Files
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('app-media', 'app-media', true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read app media" ON storage.objects;
CREATE POLICY "Public read app media" ON storage.objects
  FOR SELECT USING (bucket_id = 'app-media');

DROP POLICY IF EXISTS "Admin upload app media" ON storage.objects;
CREATE POLICY "Admin upload app media" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'app-media' AND public.is_admin());

DROP POLICY IF EXISTS "Admin update app media" ON storage.objects;
CREATE POLICY "Admin update app media" ON storage.objects
  FOR UPDATE USING (bucket_id = 'app-media' AND public.is_admin())
  WITH CHECK (bucket_id = 'app-media' AND public.is_admin());

DROP POLICY IF EXISTS "Admin delete app media" ON storage.objects;
CREATE POLICY "Admin delete app media" ON storage.objects
  FOR DELETE USING (bucket_id = 'app-media' AND public.is_admin());

-- 10. Pre-seed Starter Categories (ready to upload apps immediately)
INSERT INTO public.categories (id, name, type, sort_order, icon_emoji, bg_image, genres)
VALUES
  ('app-cong-cu', 'Công cụ', 'app', 1, '🛠️', '', '{}'),
  ('app-nang-suat', 'Năng suất', 'app', 2, '⚡', '', '{}'),
  ('app-hoc-tap', 'Học tập', 'app', 3, '📚', '', '{}'),
  ('app-thiet-ke', 'Thiết kế', 'app', 4, '🎨', '', '{}'),
  ('app-ai', 'Tự động hóa & AI', 'app', 5, '🤖', '', '{}'),
  ('game-giai-do', 'Giải đố', 'game', 1, '🧩', '', '{}'),
  ('game-arcade', 'Arcade', 'game', 2, '🕹️', '', '{}'),
  ('game-chien-thuat', 'Chiến thuật', 'game', 3, '♟️', '', '{}'),
  ('game-thu-gian', 'Thư giãn', 'game', 4, '☕', '', '{}')
ON CONFLICT (id) DO NOTHING;
