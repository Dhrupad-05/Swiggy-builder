-- Only a member-specific change signal goes to Realtime. Never publish the room JSON.
CREATE TABLE public."CampusSignal" (
  "recipient" text primary key,
  "changed" timestamptz(6) NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public."CampusSignal" ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.campus_signal_members() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  INSERT INTO public."CampusSignal" ("recipient")
  SELECT DISTINCT unnest(NEW.members) ORDER BY 1
  ON CONFLICT ("recipient") DO UPDATE SET "changed"=clock_timestamp();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.campus_signal_members() FROM PUBLIC;
CREATE TRIGGER campus_room_signal AFTER INSERT OR UPDATE ON public."CampusRoom"
FOR EACH ROW EXECUTE FUNCTION public.campus_signal_members();
DO $$
BEGIN
 IF to_regnamespace('auth') IS NOT NULL AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
   REVOKE ALL ON public."CampusRoom", public."CampusSignal" FROM anon, authenticated;
   GRANT SELECT ON public."CampusSignal" TO authenticated;
   CREATE POLICY campus_own_signal ON public."CampusSignal" FOR SELECT TO authenticated
     USING ("recipient" = (select auth.uid())::text);
 END IF;
 IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname='supabase_realtime' AND NOT puballtables) THEN
   ALTER PUBLICATION supabase_realtime ADD TABLE public."CampusSignal";
 END IF;
END
$$;
