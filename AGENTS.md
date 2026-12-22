# Engineering instructions
Check TASKS.md and extend the checklist for each new iteration. Read README.md, MASTER_PROMPT.md and docs/*.md. Keep this private student demo within food ordering, dining and campus fulfilment. Respect user changes. Use Node 24 and npm ci. No hosted services are required for demo mode.

Work in dependency order M0 through M5. First reproduce the relevant scenario, then implement or repair the smallest complete flow. Run npm test and npm run test:ui after each module. Fix regressions before advancing. Record the command, evidence and any unverified dependencies. Keep domain calculations in frontend/model.js and operational routing in mcp.js. Keep the demo independent of OAuth.

Use the private Dhrupad-05/Swiggy-builder repository. Check visibility and new remote changes before pushing, preserve existing history and avoid force pushes. Never publish competition content, persist live responses, check in credentials, place real orders or invent research. User sign-in stays in the browser. Keep sample prices, mock acknowledgements, nutrition and simulated logistics clearly identified.

For full-stack changes also run npm run test:student. Keep API operations in backend/, credentials and SQLite files out of Git, and uploaded images ephemeral. Preserve the guest demo. Never treat sample counts as training observations.

For M7–M17 preserve the read-only allowlist, user-scoped ephemeral lookups, offline mode, private pilot and source dates. Review LIMITATIONS.md before interpreting data. Run the three suites after changes and verify migration on disposable copies. No fabricated geography or inferred permission from proximity.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
