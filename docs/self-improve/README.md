# Jarvis nightly self-improvement

Jarvis gets a little better every night, on its own.

1. **Log** (`server/turnlog.js`). Every conversation turn on every channel (web, live voice, phone, Telegram) is written to
   `DATA_DIR/turns/<local date>.jsonl` on the Railway volume, secrets redacted, kept 30 days. Each turn is tagged with
   failure signals: `correction` ("no, that's not what I meant"), `rephrase` (he said the same thing again = Jarvis
   misunderstood), `error`, `tool_error`, `unsupported` (Jarvis said it can't), `misheard`, `silent`, `slow_start`
   (no first words for 3.5 s), `slow` (over 15 s).
2. **Review** (`server/improve.js`). At 3 am in Szymon's live time zone (`IMPROVE_HOUR`), the server sends yesterday's
   flagged turns, a one-line view of the rest, latency stats and self-test failures to Claude (Sonnet, one call, a few
   cents) and saves a ranked list of concrete fixes to `DATA_DIR/improve/<date>.json`. Quiet days cost nothing.
   The list is written as generic engineering tasks with no personal details.
3. **Fix** (a scheduled Claude Code task, ~4:20 am Chiang Mai). Follows the runbook below, ships the top fixes, merges,
   and checks the live self-test after the deploy. Jarvis can say what it fixed (`self_improvement` tool, reads `log.md`).

Endpoints: `GET /api/improve/plan` (the ranked list; requires `IMPROVE_KEY` if that variable is set),
`GET /api/improve` and `POST /api/improve/run` (token), `GET /api/turns?date=YYYY-MM-DD&flagged=1` (token, raw turns).
Switches: `TURNLOG=off`, `IMPROVE=off`, `IMPROVE_HOUR=3`, `TURNLOG_KEEP_DAYS=30`.

## Runbook for the nightly coding run

Server: `https://jarvis-production-9ac7636c.up.railway.app`.

1. Read `log.md` here. Fetch `GET <server>/api/improve/plan` and `GET <server>/api/health` (look at `selfTest.failed`).
   If the plan's `date` already has an entry in `log.md` and the self-test has no failures, stop: nothing to do.
2. Choose up to **3** items, best rank first, that have `autoFix: true` and effort `small` or `medium`, and that are not
   already in `log.md`. A current self-test failure counts as rank 0. Skip anything that needs a new paid service,
   a new API key or account, Szymon's decision, or that changes how money, bookings, sending messages or deleting data
   work. Write skipped items into the log with the reason, so Szymon can see them.
3. Branch `self-improve/<plan date>` from the newest `main`. Implement each fix the smallest clean way, following the
   project's rules: voice-first (no tap/hold gestures), no "sir" or greeting rituals, hologram panels legible per
   `ui/legible.css`, live location drives time zone and places, speed first. Add or extend a test in `server/test/`
   for each fix that can be tested.
4. `cd server && npm ci && npm test` must pass fully. Never skip, delete or weaken a test to get green.
5. Add an entry at the end of `log.md`:
   `## <plan date>` then one line per item shipped (`- Fixed: ...`) and skipped (`- Skipped: ... (why)`).
   Keep it in plain words Szymon would understand; no personal details.
6. Open a PR titled `Self-improve <plan date>: <short list>`, rebase on the newest `main`, re-run the tests if main
   moved, then squash-merge it (Szymon gave standing permission to merge).
7. After merging, wait for Railway to deploy (poll `GET <server>/api/selftest` until `commit` equals the merge commit's
   first 7 characters, up to ~15 minutes; the self-test runs by itself on each deploy and takes a few minutes).
   If an ask that passed before now fails, open and merge a revert PR at once and note it in `log.md`.
8. If there was nothing safe to fix, make no PR; just finish.
