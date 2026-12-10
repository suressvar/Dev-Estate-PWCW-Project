CREATE TABLE IF NOT EXISTS public.estate_state (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);

CREATE TABLE IF NOT EXISTS public.estate_reset_history (
  revision bigint PRIMARY KEY,
  saved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object')
);

REVOKE ALL ON public.estate_state, public.estate_reset_history FROM PUBLIC;
