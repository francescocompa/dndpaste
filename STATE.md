# STATE — dndpaste

## TL;DR (2026-11-30 · main fcd88cc · read 121k, over: DECISIONS.md is 57%, /clean)
- **State:** 0.12.0 released and deployed (2026-11-22). M10 (D371: Francesco's notes after 0.12.0) is built on two unmerged
  branches, each reviewed and green: `claude/cranky-hodgkin-ccc041` (46dedaf: site-a + site-a2, T10.1–T10.3, D372–D378) and
  `claude/jovial-kowalevski-06dafc` (78eab8b: site-b + site-b2, T10.4–T10.7, D380–D387; D382 drops the per-book Homebrew switch).
- **Single next action:** merge `claude/cranky-hodgkin-ccc041` then `claude/jovial-kowalevski-06dafc` into main (keep both sides
  in `site/src/yours.ts` `merge()`, `ui-review.tools.js`, DECISIONS, PLAN, and fold the two CHANGELOG `Unreleased` headings
  into one); `npm run verify` + site tests + check:bundle; release **0.13.0** (library change: `resolveCopies`/`fillCopies`,
  `_copy` classes; D57, D299), push main + tag, GitHub release, deploy. After it: the M10 follow-ups and the two M9 ⚑ (PLAN).
- **Manual for Francesco:** ① T3.11 posts for r/onednd and r/dndnext (draft `.claude/drafts/reddit-3d6.md`, D300); not Mon/Sat
  ② archive the done sessions (the four M10 workers; M9 and older ones) and remove stale worktrees under `.claude/worktrees/`
  once M10 is merged (M10 reused `format-0-9-b72b82` and `site-logo-31de09`) ③ Zen Browser backup outside Google Drive
  ④ after the deploy, re-add your sources (WoW included): ones added before 0.13 lack the `_copy` fix.

Working set: none

Spawned: M10 site-a · local_98e13db5 · `claude/unruffled-noyce-7125b8` · done, inside site-a2's branch · owed: —
Spawned: M10 site-a2 · local_8224f041 · `claude/cranky-hodgkin-ccc041` · done, unmerged · owed: merge (first)
Spawned: M10 site-b · local_1a483e7b · `claude/jovial-kowalevski-06dafc` · done (handed off) · owed: —
Spawned: M10 site-b2 · local_8499a58e · worked on site-b's branch, tip 78eab8b · done, unmerged · owed: merge (second)

- **Library:** 0.12.0 on main (SPEC 0.12; 0.7 keys read with W005, 0.9 lineage forms with W006/W007). Releases per D57. The full slot table is
  gitignored (`data/slots.json`, regenerate with `node scripts/extract-slots.mjs "$HOME/Documents/D&D/5etool_mirror/5etools-src-main/data"`
  when a test fails on a missing `meta` field); the SRD subset is committed. The Mac mirror is 5etools v2.41.2 (has `WoW`,
  2026-11-21; old copy `5etools-src-main.bak-2.38.0`). The extract script also rewrites `data/srd/slots.json` meta: revert it
  (`git checkout -- data/srd/slots.json`) unless the SRD subset is meant to change.
- **Site:** scope D65–D74, D90–D116, look D80–D89, brief `SITE.md`. Deploy: `cd site && npm run build && npx wrangler deploy`
  (a push does not deploy). The live CSP drops inline `style=` attributes: set positions through CSSOM (D240). `form.js` 129.9 KB and
  `ac.js` 92.3 KB of their 150 KB caps (D335, D350).
- **Follow-ups (post-launch):** a real logo (D148). Open: O1, O4, O5, O6, the format-update ⚑ (DECISIONS.md).
- **Gotchas:** On a turn a child's report started, the app refuses `start_session`: propose a card; briefs `cd` into the
  worktree. Workers past ~300k hand off with a brief in `~/Library/Application Support/Claude/side-session-notes/<overseer id>/`.
  Reserve a decision-id range per parallel worker. Parallel merges conflict in DECISIONS.md and CHANGELOG.md (keep both sides). A new fixture moves the render hash: bump `RENDER_VERSION` and the LOCK in `site/test/cache.test.ts`. M9 site workers with /ui-review ran past 300k (site-a 380k, site-b 320k): give each one task set plus one review. Size-L tasks (T7.2) ran out of room twice: split library and site into two workers up front.
  A Bash command that spells out the Google Drive path is refused by the privacy plugin (the folder name holds the account
  address): use a glob (`"$HOME"/Library/CloudStorage/GoogleDrive-*/…`) or the Obsidian vault tools for vault notes.

⟳ Rename previous session → "M10 scoping and workers"  · session: local_938ebad0-b994-4d37-8085-dc95687f7f21
