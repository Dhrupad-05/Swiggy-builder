-- Additive hardening only. No table or row changes.
-- The signal trigger function never needs direct EXECUTE access from API roles.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'campus_signal_members'
  ) THEN
    REVOKE ALL ON FUNCTION public.campus_signal_members() FROM PUBLIC;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      REVOKE ALL ON FUNCTION public.campus_signal_members() FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      REVOKE ALL ON FUNCTION public.campus_signal_members() FROM authenticated;
    END IF;
  END IF;
END
$$;

-- Bounded discovery and history queries filter and sort on these columns.
CREATE INDEX IF NOT EXISTS "CampusRoom_closes_idx" ON public."CampusRoom"("closes");
CREATE INDEX IF NOT EXISTS "CampusRoom_updated_idx" ON public."CampusRoom"("updated");
