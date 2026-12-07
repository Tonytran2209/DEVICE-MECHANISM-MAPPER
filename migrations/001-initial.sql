CREATE TABLE IF NOT EXISTS mapper_maps (
  id uuid PRIMARY KEY, request_key uuid NOT NULL UNIQUE, token_hash text NOT NULL,
  answers jsonb NOT NULL, extraction jsonb NOT NULL, result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mapper_reports (
  id uuid PRIMARY KEY, map_id uuid NOT NULL REFERENCES mapper_maps(id) ON DELETE CASCADE,
  email text NOT NULL, first_name text NOT NULL, consent_at timestamptz NOT NULL,
  state text NOT NULL DEFAULT 'queued', report jsonb, provider_id text UNIQUE, delivery_state text,
  created_at timestamptz NOT NULL DEFAULT now(), sent_at timestamptz,
  UNIQUE(map_id,email)
);
CREATE TABLE IF NOT EXISTS mapper_jobs (
  id bigserial PRIMARY KEY, report_id uuid NOT NULL REFERENCES mapper_reports(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK(kind IN ('report','email','sheet')), state text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0, available_at timestamptz NOT NULL DEFAULT now(),
  locked_at timestamptz, lock_id uuid, error_code text,
  UNIQUE(report_id,kind)
);
CREATE INDEX IF NOT EXISTS mapper_jobs_pending ON mapper_jobs(available_at) WHERE state IN ('pending','working');
CREATE TABLE IF NOT EXISTS mapper_webhook_events (id text PRIMARY KEY, received_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS mapper_limits (key text PRIMARY KEY, hits integer NOT NULL DEFAULT 1, expires_at timestamptz NOT NULL);

-- Additive delivery observability; preserve existing report/job records.
ALTER TABLE mapper_reports ADD COLUMN IF NOT EXISTS generated_at timestamptz;
ALTER TABLE mapper_reports ADD COLUMN IF NOT EXISTS delivered_at timestamptz;
ALTER TABLE mapper_reports ADD COLUMN IF NOT EXISTS delivery_updated_at timestamptz;
ALTER TABLE mapper_reports ADD COLUMN IF NOT EXISTS sla_alerted_at timestamptz;
ALTER TABLE mapper_webhook_events ADD COLUMN IF NOT EXISTS provider_id text;
ALTER TABLE mapper_webhook_events ADD COLUMN IF NOT EXISTS event_type text;
ALTER TABLE mapper_webhook_events ADD COLUMN IF NOT EXISTS occurred_at timestamptz;
CREATE INDEX IF NOT EXISTS mapper_webhook_provider ON mapper_webhook_events(provider_id,occurred_at DESC);
CREATE INDEX IF NOT EXISTS mapper_maps_answers ON mapper_maps USING hash (answers);
