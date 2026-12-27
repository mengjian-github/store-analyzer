-- trial_task rows settle once per logical job: the deterministic evs_ id
-- (first 16 lowercase hex of SHA-256 of ["trial_task",projectId,stableJobId])
-- is the dedupe key, so INSERT OR IGNORE absorbs replays and retries.
ALTER TABLE shipsite_events ADD COLUMN dedupe_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS trial_task_job_unique
  ON shipsite_events (dedupe_key)
  WHERE dedupe_key IS NOT NULL;
