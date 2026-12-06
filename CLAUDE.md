# InfoDotNet — agent instructions

Read **HANDOFF.md** first: it covers the architecture, API, file map, deployment, status and roadmap.

Rules that have caused real breakages:
- Runtime imports reachable from `api/` must use explicit `.js` extensions. Always run `npm run build`: it includes `scripts/check-api.mjs`, which loads every API route in plain Node, the way Vercel runs them.
- Don't rename internal `adspace` identifiers (storage keys, cache names, the repo, the Vercel URL) without a migration; renaming them unpairs screens. The product name shown to users is "InfoDotNet".
- Component class names use the `ds-` prefix. Never `ads-`: ad blockers hide those.
- Keep the player compatible with old browsers: size slides with `calc(var(--cqmin) * N)`, not container units; give `min()`/`max()` sizes a plain fallback; use `src/lib/fullscreen.ts`.
- When `State` changes, add a default in `upgradeState()` in `src/lib/seed.ts`.
- Pushing to `main` deploys to production (adspace-rosy.vercel.app). Commit only when asked.
