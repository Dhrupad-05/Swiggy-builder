# Security summary

## Authentication

- Campus sign-in uses Supabase Auth email + password only. Email must be confirmed (`email_confirmed_at`) before API calls.
- API calls send the Supabase access token as a Bearer token; the server validates it with `auth.getUser` on every request.
- Password reset uses the Supabase recovery email link with `redirectTo = origin/?reset=1`. No open redirect parameter is accepted.
- Sign-out clears server Swiggy cookies and signs out locally.

## Swiggy OAuth and session isolation

- OAuth uses dynamic client registration (or optional pre-registered `SWIGGY_CLIENT_ID`), PKCE S256 and random `state` bound to the Campus user ID in an encrypted cookie.
- The Swiggy token is stored only in an AES-256-GCM encrypted, HttpOnly, SameSite=Lax cookie scoped to `/api`; `Secure` is set when `APP_ORIGIN` is HTTPS. Max life is 24 hours (or provider `expires_in`).
- The cookie is read only when its stored `uid` matches the authenticated Campus user. Switching Campus accounts cannot reuse another user's token.
- Tokens are never logged, returned to the browser, or stored in localStorage.

## Authorization

- Room membership and host checks are server-side in `lib/rooms.ts`; client-supplied host/member IDs are not trusted.
- Only the host can review, replace, place, reconcile, track, settle, change delivery address, edit/unlock or load more menu categories.
- Members can change only their own lines and only while the room is `open`.
- Non-host views omit delivery address, host order ID and invite code. Hostel discovery returns only kitchen, label, count, closing time and rounded distance.
- Solo rooms reject joins and never return an invite code.

## API, CSRF and abuse controls

- `/api/campus` checks `Origin === APP_ORIGIN`, requires a verified Supabase user, enforces a 64 KB body limit, validates JSON and input with Zod, and returns stable error codes with `Cache-Control: private, no-store`.
- Rate limit: in-process sliding window per user, 180 requests/min generally and 40/min for checkout mutations. Not shared across instances.
- Unexpected errors are logged with a request ID, operation and error name/message only; no tokens, addresses or phone numbers. Responses never include stack traces.
- Security headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`. Swiggy images are restricted to `https://*.swiggy.com/`.

## Database

- RLS enabled on `CampusRoom` (no browser grants) and `CampusSignal` (authenticated SELECT of own recipient row only).
- Trigger function EXECUTE revoked from PUBLIC/anon/authenticated in the hardening migration.

## Secrets

- `.env.local` is git-ignored; `.env.example` has placeholders only. No credentials were added to source, docs or tests.
- Credentials shared in earlier prompts should be rotated by the project owner. `COOKIE_KEY` must be unique per deployment and 64 hex characters.
- Required production steps: HTTPS `APP_ORIGIN`, Supabase Site URL + recovery redirect allowlist, SMTP for arbitrary recipients, and `NEXT_PUBLIC_*` limited to the two public Supabase values.

## Public visibility

- Competition rules forbid public showcasing without Swiggy approval. `robots.ts` disallows all crawling and `metadata.robots` is noindex/nofollow. No sitemap is published.
- Do not publish invite links, user data or test outputs.
