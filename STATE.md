# STATE — dndpaste

## TL;DR (2026-11-30 · main ce9fcb0 · read 118k)
- **State:** 0.13.0 released and deployed (2026-11-30). On top of it, D388 (the SRD subset names only SRD entries; 325 +
  396 tests pass) is merged into local main under CHANGELOG `Unreleased`: not pushed, released or deployed, so the public
  repo and the live site still carry the old subset.
- **Single next action:** ask Francesco whether to release D388 as 0.13.1 (it changes checker behaviour and data; D57,
  D299, deploy); then scope the ⚑ follow-ups under PLAN M10 and M9.
- **Manual for Francesco:** ① T3.11 posts for r/onednd and r/dndnext (draft `.claude/drafts/reddit-3d6.md`, D300); not Mon/Sat
  ② archive the done M10, SRD-filter and older sessions, and remove the merged worktrees under `.claude/worktrees/`
  ③ Zen Browser backup outside Google Drive ④ re-add your sources on the live site (WoW included): ones added before 0.13
  lack the `_copy` fix.

Working set: none

Spawned: none

- **Library:** 0.13.0 on main (SPEC 0.12; 0.7 keys read with W005, 0.9 lineage forms with W006/W007). Releases per D57. The full slot table is
  gitignored (`data/slots.json`, regenerate with `node scripts/extract-slots.mjs "$HOME/Documents/D&D/5etool_mirror/5etools-src-main/data"`
  when a test fails on a missing `meta` field); the SRD subset is committed. The Mac mirror is 5etools v2.41.2 (has `WoW`,
  2026-11-21; old copy `5etools-src-main.bak-2.38.0`). The extract script also rewrites `data/srd/slots.json` meta: revert it
  (`git checkout -- data/srd/slots.json`) unless the SRD subset is meant to change (D388: a new official book's code goes in
  `scripts/book-codes.json` by hand).
- **Site:** scope D65–D74, D90–D116, look D80–D89, brief `SITE.md`. Deploy: `cd site && npm run build && npx wrangler deploy`
  (a push does not deploy). The live CSP drops inline `style=` attributes: set positions through CSSOM (D240). `form.js` 131.6 KB, `ac.js` 92.8 KB
  and `yours.js` 97.6 KB of their 150 KB caps (D335, D350).
- **Follow-ups (post-launch):** a real logo (D148). Open: O1, O4, O5, O6, the format-update ⚑ (DECISIONS.md).
- **Gotchas:** With `UI_REVIEW` set in `site/.dev.vars`, the overlay re-runs the open item's setup on each load and
  overwrites editor text: move the file aside for a manual smoke test. On a turn a child's report started, the app refuses `start_session`: propose a card; briefs `cd` into the
  worktree. Workers past ~300k hand off with a brief in `~/Library/Application Support/Claude/side-session-notes/<overseer id>/`.
  Reserve a decision-id range per parallel worker. Parallel merges conflict in DECISIONS.md and CHANGELOG.md (keep both sides). A new fixture moves the render hash: bump `RENDER_VERSION` and the LOCK in `site/test/cache.test.ts`. M9 site workers with /ui-review ran past 300k (site-a 380k, site-b 320k): give each one task set plus one review. Size-L tasks (T7.2) ran out of room twice: split library and site into two workers up front.
  A Bash command that spells out the Google Drive path is refused by the privacy plugin (the folder name holds the account
  address): use a glob (`"$HOME"/Library/CloudStorage/GoogleDrive-*/…`) or the Obsidian vault tools for vault notes.

⟳ Rename previous session → "Merge M10 and release 0.13.0"  · session: local_b4b80407-ad8e-44aa-8675-b1caaa7605f0
