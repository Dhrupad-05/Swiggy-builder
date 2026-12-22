# Deployment and rollback

## Environment

Use Node 24 and npm. Create `.env.local` from `.env.example` (never commit it):

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Supabase transaction pooler (6543), runtime queries |
| `DIRECT_URL` | Supabase session pooler (5432), Prisma migrations |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key (browser-safe) |
| `APP_ORIGIN` | Exact app origin, HTTPS in production, no trailing slash |
| `COOKIE_KEY` | 64 hex chars, server-only, unique per deployment |
| `SWIGGY_CLIENT_ID` | Optional pre-registered OAuth client |

Only the two `NEXT_PUBLIC_` values are exposed to the browser. Do not expose a Supabase secret key.

## Supabase setup

1. Enable email/password and Confirm email.
2. Authentication -> URL Configuration: Site URL = `APP_ORIGIN`; allow `APP_ORIGIN` and `APP_ORIGIN/?reset=1`.
3. Configure SMTP for recipients outside the default mail restrictions.
4. Swiggy OAuth callback is exactly `APP_ORIGIN/api/callback`; only localhost may use HTTP.

## Build and run

```bash
npm ci
npm run migrate
npm run build
npm start
```

`npm run migrate` replays only pending Prisma migrations through `DIRECT_URL`. It baselines the two initial migrations only when the hosted Supabase baseline SQL matches exactly. Repeat runs are safe. Use HTTPS in production so the Swiggy cookie gets `Secure`.

## CI checks

Recommended required checks: `npx tsc --noEmit`, `npm test`, `npm run build`, `npm audit --omit=dev`, and `npm run test:ui`/`test:student` against a built app with browser fixtures. For DB integration tests, start an isolated PostgreSQL, run migrations, then `TEST_ROOMS=1 npm test`. Never run browser tests against real orders.

## Rollback

- App: redeploy the previous build artifact; no code migration is required for a code-only rollback.
- Database migration `20261222020000_harden_function_and_indexes` is additive. To roll back indexes (optional; harmless to keep):
  `DROP INDEX IF EXISTS public."CampusRoom_closes_idx"; DROP INDEX IF EXISTS public."CampusRoom_updated_idx";`
  Restoring PUBLIC execute on the trigger function is not recommended.
- Do not reset the production database or delete user rooms. Back up before any destructive change.

## Operational notes

- No background reconciliation worker; the host checks recent Swiggy orders from the room while signed in.
- Rate limiting is per server instance.
- Public indexing is disabled (`robots.ts` disallow all). Keep it off until Swiggy publication approval.
- Never log tokens, full addresses or phone numbers. API error logs contain request ID, op and error name/message only.
