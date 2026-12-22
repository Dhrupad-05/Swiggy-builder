CREATE TABLE IF NOT EXISTS public."CampusRecord" (
  "id" text PRIMARY KEY,
  "kind" text NOT NULL,
  "owner" text NOT NULL,
  "scope" text NOT NULL,
  "version" integer NOT NULL DEFAULT 0,
  "state" jsonb NOT NULL,
  "updated" timestamp(3) NOT NULL
);
ALTER TABLE public."CampusRecord" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."CampusRecord" FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON public."CampusRecord" FROM anon, authenticated;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "CampusRecord_kind_scope_updated_idx" ON public."CampusRecord"("kind","scope","updated");
CREATE INDEX IF NOT EXISTS "CampusRecord_owner_kind_updated_idx" ON public."CampusRecord"("owner","kind","updated");
