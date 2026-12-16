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

CREATE TABLE IF NOT EXISTS public.estate_backup_history (
  id text PRIMARY KEY,
  operation_type text NOT NULL CHECK (operation_type IN (
    'BACKUP_CREATE',
    'BACKUP_DOWNLOAD',
    'RESTORE_MERGE',
    'RESTORE_UPDATE_MERGE',
    'RESTORE_FULL',
    'RESTORE_FAILED'
  )),
  actor text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  file_size_bytes bigint NOT NULL DEFAULT 0 CHECK (file_size_bytes >= 0),
  record_counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  restoration_mode text,
  status text NOT NULL CHECK (status IN ('SUCCESS', 'FAILED')),
  error_summary text
);

REVOKE ALL ON public.estate_state, public.estate_reset_history, public.estate_backup_history FROM PUBLIC;
