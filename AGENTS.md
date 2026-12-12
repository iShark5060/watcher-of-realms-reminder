# WoR Code Reminder

`shark5060/watcher-of-realms-reminder` is a small Discord bot. Every few minutes it scrapes the Prospector promo-code list, posts one embed per active Watcher of Realms code, and deletes the message when the owner reacts. It is a long-running Node process (plain ESM JavaScript, no build step) with a SQLite file, not a DAL web app, so there is no Clerk and no browser sign-in.

Run `pnpm run validate` before every PR. It runs the env-file check, format check, lint, the scrape parser check and the tests. Commits follow Angular style. There is no release tooling.

## Env layout

Same split as Arsenal and TC-Bot, production only, enforced by `scripts/ci/check-env-files.mjs`. `.env.config` is plaintext and committed and holds every non-secret setting (`DISCORD_CHANNEL_ID`, `DISCORD_USER_ID`, `POLL_INTERVAL_MS`, `DATABASE_PATH`, `PROMO_CODES_URL`, `SENTINEL_INGEST_URL`). `.env.production` is dotenvx-encrypted and holds only `DISCORD_TOKEN` and `SENTINEL_INGEST_TOKEN`. A name lives in exactly one file. Add a new secret to `SECRET_NAMES` in the check script and to `.env.production.template`, then `pnpm exec dotenvx set -f .env.production NAME`.

There is no development mode and no `.env.development`, and agents get no key for the production secrets. `src/loadEnv.js` loads `.env.keys` when present, then `.env.production` and `.env.config` when `NODE_ENV=production` (and refuses to start without `.env.production`). Any other `NODE_ENV` except `test` loads only `.env.config`, so the token stays unset and the bot will not start. `test` loads nothing. A real `process.env` value beats every file.

The production key exists only on Shockwave at `/etc/pm2-user/secrets/wor-reminder.keys` (`root:pm2-user`, `0440`). Each deploy symlinks `/var/www/applications/wor-reminder/.env.keys` to it, and CI holds no key. Never print or commit tokens, private keys or `.env.keys`.

## Deployment

Pushes to `main` that touch `src/`, `package.json`, the lockfile, `ecosystem.config.cjs`, `run-quality-checks.mjs` or the env files run `.forgejo/workflows/ci.yml`: validate, rsync the bundle to `/var/www/applications/wor-reminder` (excluding `data/`, `logs/` and `.env.keys`), restrict the encrypted env file to `pm2-user` with an ACL, then restart PM2 `WoR-Code-Reminder` through `sudo -n -u pm2-user /home/pm2-user/bin/pm2-wrapper`. Dependency PRs come from `dependencies.yml` (`scripts/dependency-update.mjs`) and are merged by routine.

## Behavior to keep

`DISCORD_USER_ID` limits who can dismiss a code. When it is empty any non-bot reaction dismisses, and the bot logs a warning. A code that leaves the active list loses its Discord message but is not marked redeemed, so it can come back. Redeemed codes are matched case-insensitively and kept in the SQLite file at `DATABASE_PATH`. Sentinel metrics start only when both `SENTINEL_INGEST_URL` and `SENTINEL_INGEST_TOKEN` are set and `NODE_ENV` is not `test`.

## Tests

`pnpm run test` runs `node --test` on `tests/**/*.test.js`, and `pnpm run check:scrape` checks the promo-page parser against a fixed HTML sample. When the Prospector markup changes, update the fixture in `src/scrape.check.js` with the parser. Test behavior a user or the site can break: env layering, parsing, persistence. Do not import `src/index.js` in a test, because it logs in to Discord. Run env tests in a child process with a temp directory.
