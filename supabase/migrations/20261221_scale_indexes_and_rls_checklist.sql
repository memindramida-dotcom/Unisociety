-- ============================================================================
-- UniSociety — Supabase Scale Indexes & RLS Readiness Blueprint
-- Repo: memindramida-dotcom/Unisociety (branch: main)
-- Safe to run multiple times (idempotent CREATE INDEX IF NOT EXISTS).
-- ============================================================================

-- 1. POSTS: Keyset Cursor Pagination (created_at DESC, id DESC) without OFFSET
-- Matches fetchSupabasePosts() & fetchSupabasePostsPage() in src/lib/supabaseClient.ts
CREATE INDEX IF NOT EXISTS idx_posts_privacy_created_id_desc
  ON public.posts (privacy, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_posts_author_created_id_desc
  ON public.posts (author_id, created_at DESC, id DESC);

-- Partial index for the hottest query path: public guest/feed reads
CREATE INDEX IF NOT EXISTS idx_posts_public_feed_created_id_desc
  ON public.posts (created_at DESC, id DESC)
  WHERE privacy = 'public' OR privacy IS NULL;

-- 2. FRIENDSHIPS: Fast bidirectional lookup & pending requests tab
CREATE INDEX IF NOT EXISTS idx_friendships_requester_status_created
  ON public.friendships (requester_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_friendships_addressee_status_created
  ON public.friendships (addressee_id, status, created_at DESC);

-- 3. PROFILES: Case-insensitive username/display_name lookup
CREATE INDEX IF NOT EXISTS idx_profiles_lower_username
  ON public.profiles (LOWER(username));

CREATE INDEX IF NOT EXISTS idx_profiles_lower_display_name
  ON public.profiles (LOWER(display_name));

-- Optional trigram GIN indexes for faster ilike '%query%' search at high scale
-- Uncomment only after verifying pg_trgm extension is enabled in Supabase Dashboard:
-- CREATE EXTENSION IF NOT EXISTS pg_trgm;
-- CREATE INDEX IF NOT EXISTS idx_profiles_display_name_trgm
--   ON public.profiles USING gin (display_name gin_trgm_ops);
-- CREATE INDEX IF NOT EXISTS idx_profiles_username_trgm
--   ON public.profiles USING gin (username gin_trgm_ops);

-- 4. LIVE_ROOMS: Fast active room list (partial index keeps index tiny)
CREATE INDEX IF NOT EXISTS idx_live_rooms_active_started
  ON public.live_rooms (started_at DESC)
  WHERE is_live = true;

-- ============================================================================
-- 5. SECURITY / RLS HARDENING CHECKLIST (DO NOT ENABLE BEFORE JWT/GATEWAY!)
-- ============================================================================
-- IMPORTANT: UniSociety currently authenticates users via Firebase Auth / Pi SDK
-- and does NOT yet pass a Supabase-signed JWT (so auth.uid() is NULL in Postgres).
-- First deploy an Edge/API Gateway (or custom JWT minting for Supabase),
-- then review and enable policies below:
--
-- ALTER TABLE public.profiles    ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.posts       ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.live_rooms  ENABLE ROW LEVEL SECURITY;
--
-- -- Example strict policies (requires JWT claim `sub` = app user UID):
-- -- CREATE POLICY "posts_read_public_or_owner" ON public.posts
-- --   FOR SELECT USING (
-- --     privacy = 'public' OR privacy IS NULL OR author_id = (auth.jwt() ->> 'sub')
-- --   );
-- -- CREATE POLICY "posts_insert_own" ON public.posts
-- --   FOR INSERT WITH CHECK (author_id = (auth.jwt() ->> 'sub'));
-- -- CREATE POLICY "friendships_select_participant" ON public.friendships
-- --   FOR SELECT USING (
-- --     requester_id = (auth.jwt() ->> 'sub') OR addressee_id = (auth.jwt() ->> 'sub')
-- --   );
-- -- CREATE POLICY "friendships_insert_requester" ON public.friendships
-- --   FOR INSERT WITH CHECK (requester_id = (auth.jwt() ->> 'sub'));
-- -- CREATE POLICY "friendships_update_participant" ON public.friendships
-- --   FOR UPDATE USING (
-- --     requester_id = (auth.jwt() ->> 'sub') OR addressee_id = (auth.jwt() ->> 'sub')
-- --   );
-- -- CREATE POLICY "live_rooms_read_all" ON public.live_rooms
-- --   FOR SELECT USING (true);
-- -- CREATE POLICY "live_rooms_manage_host" ON public.live_rooms
-- --   FOR ALL USING (host_id = (auth.jwt() ->> 'sub'))
-- --   WITH CHECK (host_id = (auth.jwt() ->> 'sub'));
--
-- -- Prevent blob:/data: URLs from entering posts.media_urls at the DB layer too:
-- -- ALTER TABLE public.posts ADD CONSTRAINT chk_posts_media_urls_http
-- --   CHECK (
-- --     media_urls IS NULL OR NOT EXISTS (
-- --       SELECT 1 FROM unnest(media_urls) AS u
-- --       WHERE u !~* '^https?://'
-- --     )
-- --   );
