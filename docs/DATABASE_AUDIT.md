# Database and Supabase audit

Date: 22 December 2026. Project URL host: `kzzgrowfzqrdaxejdocq.supabase.co`. Credentials are not reproduced here.

## Connection checks

- `DIRECT_URL` (session pooler, port 5432): connected; used for migrations and inspection.
- `DATABASE_URL` (transaction pooler, port 6543): `SELECT 1` through Prisma adapter-pg succeeded.
- Pooler connection limit in app: `max: 4`, connection timeout 8 s. Migrations use `DIRECT_URL` via `prisma.config.ts`.

## Schema observed (before this change)

| Table | Columns | RLS | Grants |
| --- | --- | --- | --- |
| `public.CampusRoom` | `id`, `owner`, `members text[]`, `invite unique`, `revision`, `closes`, `updated`, `state jsonb` | Enabled | `postgres`, `service_role` only (no anon/authenticated) |
| `public.CampusSignal` | `recipient pk`, `changed timestamptz` | Enabled | `authenticated: SELECT`, policy `campus_own_signal` `USING (recipient = (select auth.uid())::text)` |

- Realtime publication `supabase_realtime` contains only `CampusSignal`.
- Trigger `campus_room_signal` on `CampusRoom` updates one signal row per member.
- Prisma migration history had both initial migrations applied; Supabase migration history had the combined baseline `campus_rooms_and_private_signals`.
- Row counts at audit start: `CampusRoom` 4, `CampusSignal` 2. These rows were left untouched. Test data used an isolated local PostgreSQL.

## Issue found and fixed

`public.campus_signal_members()` is a trigger function with `SECURITY INVOKER`, but baseline checks showed `EXECUTE` granted to `anon` and `authenticated` (PUBLIC default). Direct execution cannot write to `CampusSignal` because those roles have no INSERT grant, but the privilege is unnecessary.

Additive migration `20261222020000_harden_function_and_indexes`:

- revokes EXECUTE on `public.campus_signal_members()` from PUBLIC, `anon`, `authenticated`;
- adds `CampusRoom_closes_idx` and `CampusRoom_updated_idx` for board (`closes > now`) and history (`updated desc`) queries;
- changes no rows or columns.

Applied to the hosted database with `npm run migrate`; verified on a fresh local PostgreSQL instance first (`scripts/migrate.mjs` applied all three migrations). Post-check: function EXECUTE for anon/authenticated = false; all three migrations recorded as finished.

## Schema design notes

- `CampusRoom.state` JSON holds menu snapshot, member lines, host address, bill, tracking and attempt metadata. This is adequate for the current single-room checkout path because all writes go through revision-checked server code. Relational checkout/attempt tables were considered but not added; they are not required to fix the current bugs and would increase migration risk.
- Sensitive fields (`addressId`, `address`, full host `order` ID) are stripped by `view()` before sending room data to non-host members.
- `CampusSignal` carries no room data, only recipient change timestamps; Realtime events are treated as refresh hints.
- RLS is defence in depth only. The server enforces membership, host and membership checks through Prisma. Prisma uses the owner role, which bypasses RLS by design.

## Remaining advisories / limitations

- Supabase security/performance advisor endpoints were not queried (no Management API token configured). Local catalog checks are listed above.
- `rls_auto_enable` SECURITY DEFINER function belongs to the Supabase platform baseline; it was not modified.
- Rate limiting is in-process and not persisted.
- No automated retention/cleanup job for expired rooms. Existing rows remain until removed by the owner.
- `CampusRoom` JSON has no row-level trigger check on `members`; server code is the authority.
