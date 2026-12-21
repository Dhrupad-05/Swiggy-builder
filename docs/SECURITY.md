# Security scope

Use loopback with a dedicated browser profile. SQLite contains private text. Stop the process before backing up the restricted directory and keep it out of Git. The app uses salted scrypt, hashed session handles, HttpOnly scoped cookies, expiration and same-origin checks. Role assignments require local operator access. Login and scan workloads have local limits. See BACKEND.md for limits and ownership.

OAuth tokens are memory-only. Discovery is allowlisted, schema checked, timed and throttled. No private response cache is shared. Incoming images have type, size and pixel limits. Student menu text requires manual review. Only approved contributors should handle moderation. Browser coordinates stay transient. Explicit live lookup shares location with the provider. Optional map tiles disclose the viewport.

This server trusts the local machine. Account sharing, hostile extensions, malicious local processes, false submissions, re-identification from text and abuse by many accounts are unresolved deployment risks. No multi-tenant hosting, password recovery, verified affiliation, automatic retention, independent audit or production access controls are implied.
