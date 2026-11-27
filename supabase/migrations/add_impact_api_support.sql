-- ====================================================
-- HARSH A MOVIE — Impact Ticketing / Dusane Infotech API Support
-- Run this migration in Supabase SQL Editor
-- ====================================================

-- 1. Extend movies table with Impact MovieID + rich SEO metadata (starcast, director, format)
ALTER TABLE movies
  ADD COLUMN IF NOT EXISTS impact_movie_id INTEGER,
  ADD COLUMN IF NOT EXISTS starcast TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS director TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS movie_format TEXT DEFAULT '2D';

CREATE UNIQUE INDEX IF NOT EXISTS idx_movies_impact_movie_id
  ON movies(impact_movie_id)
  WHERE impact_movie_id IS NOT NULL;

-- 2. Extend showtimes table with Impact Showkey, ScreenID, TheaterID, Rates & Layout
ALTER TABLE showtimes
  ADD COLUMN IF NOT EXISTS impact_showkey INTEGER,
  ADD COLUMN IF NOT EXISTS impact_screen_id INTEGER,
  ADD COLUMN IF NOT EXISTS impact_theater_id TEXT,
  ADD COLUMN IF NOT EXISTS impact_show_type TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS impact_rates JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS impact_layout JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS impact_web_quota JSONB DEFAULT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_showtimes_impact_unique
  ON showtimes(impact_theater_id, impact_showkey)
  WHERE impact_theater_id IS NOT NULL AND impact_showkey IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_showtimes_impact_showkey
  ON showtimes(impact_showkey)
  WHERE impact_showkey IS NOT NULL;

-- 3. Extend bookings table with Impact Blocking & Confirmation Reference ID
ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS impact_blocked_id INTEGER,
  ADD COLUMN IF NOT EXISTS impact_reference_id TEXT,
  ADD COLUMN IF NOT EXISTS impact_class_id INTEGER,
  ADD COLUMN IF NOT EXISTS impact_showkey INTEGER,
  ADD COLUMN IF NOT EXISTS impact_theater_id TEXT,
  ADD COLUMN IF NOT EXISTS impact_sync_status TEXT DEFAULT 'local';

CREATE INDEX IF NOT EXISTS idx_bookings_impact_reference_id
  ON bookings(impact_reference_id)
  WHERE impact_reference_id IS NOT NULL;

-- 4. Impact 24-hour Auth Token Cache (shared across serverless instances)
CREATE TABLE IF NOT EXISTS impact_token_cache (
  id TEXT PRIMARY KEY DEFAULT 'default',
  token TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE impact_token_cache ENABLE ROW LEVEL SECURITY;

-- 5. Impact Blank Screen Layouts Cache (ScreenID + ClassID wise layouts from GetBlankScreenLayout_v1)
CREATE TABLE IF NOT EXISTS impact_screen_layouts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  theater_id TEXT NOT NULL,
  screen_id INTEGER NOT NULL,
  screen_name TEXT DEFAULT '',
  class_id INTEGER NOT NULL,
  class_name TEXT DEFAULT '',
  rows_matrix INTEGER NOT NULL DEFAULT 0,
  col_matrix INTEGER NOT NULL DEFAULT 0,
  seat_layout TEXT NOT NULL DEFAULT '',
  group_seats TEXT DEFAULT '',
  capacity INTEGER DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (theater_id, screen_id, class_id)
);

ALTER TABLE impact_screen_layouts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Impact layouts readable by everyone"
  ON impact_screen_layouts
  FOR SELECT USING (true);
