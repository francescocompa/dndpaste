# PLAN — dndpaste

> The queue. Decisions in `DECISIONS.md` (D1–D116). Status lines: ⏳ next · 🔶 decide-gate · 🔍 review gate.

## What it is (one paragraph)

A plain-text, Pokepaste-style format that replicates a D&D 5e build through every meaningful
choice point, by reference only (names, optional `|SOURCE`), never rules text. Sparse pastes are
first-class: a class name alone is valid. Two layers: a data-free **parser** (grammar, canonical
emit, round-trip) and a data-driven **checker** (which choices a build owes, from 5etools-format
data, official or homebrew). Core grammar is game-neutral; D&D 5e is the first **profile**.

## Grammar sketch (SPEC 0.3 is the truth; this is the shape)

```
<identifier line>?
<Key>: <value>                 header scope: Rules · Scores · Classes · unplaced choices

Species: <ref>                 entity block — its picks as key lines
<Key>: <value>
Background: <ref>              entity block
<Key>: <value>

L<n> <Class>                   level block, n = character level
<Key>: <value>
```
- Item: `[-]Name[|SRC] [slot; slot] x<qty>`; brackets for details, quotes for names containing `, ; : [ ]`.
- Choice keys: Subclass · Skills · Tools · Languages · Expertise · ASI · Ability · Feat · Fighting Style ·
  Masteries · Options (all optional-feature families) · Feature (named feature with a pick) · Cantrips ·
  Spells · Prepared · Equipment. Reserved: `---`, `Game:`, `Paste:`, `X-` keys.

## Milestones

### M0 — Seed the repo · size S
- [x] `~/Documents/GitHub/dndpaste` public repo (2026-09-04, not yet on GitHub): CLAUDE.md, PLAN.md, DECISIONS.md, STATE.md, SPEC.md skeleton, LICENSE (MIT), `.gitignore` reserving `data/` for future non-SRD extracts.
- [x] Content boundary stated up front: fixtures name WotC entities, never quote rules text.

### M1 — SPEC v0 + parser + fixtures (D17) · ✅ DONE 2026-09-04
- [x] **SPEC.md v0** (0.1 → 0.3 after his review and the panel, 2026-09-04): core grammar (EBNF), 5e profile (keys, value shapes, detail-group orders), canonical emit rules, error classes, versioning (`formatVersion` in spec, not in paste).
- [x] 🔍 **/panel on SPEC 0.2** (5 personas, 5–0 change) → D25–D32, SPEC 0.3. A second, cheaper panel pass on 0.3 is optional; his read is the gate.
- [x] `src/dndpaste.ts` `parse` → AST (SPEC §4); never throws; line on every diagnostic. (2026-09-04)
- [x] `emit` → canonical text, data-free (SPEC §5.5); fixtures round-trip byte-for-byte.
- [x] Zero deps; ESM + `dist/dndpaste.umd.cjs` (derived by `scripts/umd.mjs`; `.cjs` because the package is `type: module`); strict TS; `npm run verify` = typecheck + lint + test (33 tests).
- [x] Tests cover: sparse, identifier, quoting, quantity, drop, empty groups, `@n`, case, `X-` keys, every E-code. Fixture files: vice, shigen, flat-multiclass, druid-custom-background.
- [x] **Vice** and **Shigen** hand-written as dndpastes (`fixtures/`), parse clean and round-trip byte-for-byte from `~/Documents/D&D/D&D Character Builder/Characters` and round-tripped. Done-when: every choice on those sheets has a line, no invented key.
- [x] 🔶 Francesco read SPEC 0.3 + fixtures: "looks right" (2026-09-04).

### M2 — Checker · size M/L · ✅ 0.5.0 shipped 2026-09-05 (D35, D36, D41–D44)
- [x] `scripts/extract-slots.mjs` → `data/slots.json` + `data/srd/slots.json` (D35).
- [x] `src/check.ts` → missing / misplaced / unresolved / redundant / unplaced / **extra** findings + `normalise` (D30, D34). 15 tests on the SRD table; the two real builds run against the full table when present.
- [x] Stress wave 2026-09-04 (`stress/REPORT.md`): 65 pastes, 11 fixes, 9 open calls.
- [x] `+N` magic-variant prefix (D40); Medium default size (D39); six stress pastes promoted to fixtures (2026-09-04).
- [x] **M2 tail → 0.5.0** ✅ shipped 2026-09-05 (D41) · parallel worktree agents, sonnet@high, fresh-eyes review on the strong model before merge:
  - [x] T2.1 spell-list legality — extractor emits per-spell class lists; `Cantrips`/`Spells`/`Prepared` off the class's (or subclass's granted) list → warning. Done when: fixtures pass, a wrong-list spell on Vice-style paste is reported.
  - [x] T2.2 2014 starting-equipment picks — class + background `Equipment` choices from the extract (2014 only; 2024 letters already covered). Done when: a 2014 paste missing its pick is `missing`, a valid one is clean.
  - [x] T2.3 `bin/dndpaste` CLI — `check <file>` / `emit <file>` / `normalise <file>`, loads `data/slots.json` else `data/srd/slots.json`, exit 1 on warnings. Done when: runs on every fixture; `npm run verify` green.
  - [x] T2.4 ability-score arithmetic — `Scores` + species/background/ASI/feat increments → final scores, cap 20, warn on overflow or on an ASI that names an unknown ability. Done when: Vice and Shigen compute to the sheet values.
  - [x] T2.5 dangling `Class 0` → unplaced info (D42) + name-alias contains fallback (D43). Done when: both have a fixture line and a test.
- [x] 🔍 T2.6 fresh-eyes review (opus): 1 blocker + 4 should-fixes, all fixed; 0.5.0 cut.
- [x] T2.7 cleanup from the review nits ✅ 2026-09-05 (87 tests, fixture output byte-identical) · sonnet@medium · size S: one `+N` stripper and one name lookup (`findByName` → `Index.resolve`; `finalScores` reuses `check()`'s indexes); `--slots` as last argument errors instead of silently defaulting; Epic Boon feats cap at 30, not 20. Done when: verify green, no behaviour change on fixtures.
- [ ] Homebrew: run the extract over a 5etools-format homebrew file and merge its slots (a homebrew file brings its own slots).

### M3 — Share site (D45, D65–D74; brief `SITE.md`) · ✅ DONE 2026-11-16, live (D117)
- [x] T3.1 Look jam ✅ 2026-11-15 · D80–D89, 12 frames + build brief in `jams/2026-11-15-site-look/` (local only).
- [ ] ⏳ T3.2 Build · branch `claude/site-m3-ee11e4` (worktree `release-0-7-0-5b6161`), Opus@high, Mac · one session per slice (jam brief) · Done when: `SITE.md` done-when, up to local + reviewed.
  - [x] 3.2a Worker core + no-JS view ✅ 2026-11-15 (6572fa9, ff9484d, 7712889)
  - [x] 3.2b form with JS ✅ 2026-11-15 (d444fb0, 7a03bfe)
  - [x] 3.2c view interactions + chrome + `/about` + D90's fix ✅ 2026-11-16 (86d5415, c3f8e9a)
  - [x] 3.2d editable shares as revisions ✅ 2026-11-16 (56f3f64, f09b1cc; D97, D100)
  - [x] 3.2e ✅ 2026-11-16 (c5ba8fa, 1fb219c) `/guide` page + "Start from an example" on the empty form (D99) · Opus@high · after 3.2d, same worktree · Done when: guide built with the profile key table, linked from form and /about, copy humanized, both gates green, committed.
- [x] 🔍 T3.3 Fresh-eyes review ✅ 2026-11-16: no blockers; fixes b679c33 (D91–D92). 
- [x] 🔍 /ui-review ✅ 2026-11-16 (71ccde4, f9af319; D93–D95, D98). Then a fresh-eyes pass on 3.2d's edit routes + 3.2e and a short /ui-review of both, before T3.4.
- [x] 🔍 Fresh-eyes on 3.2d + 3.2e ✅ 2026-11-16: no blockers; fixes 9fe4df1…05d556b (D101), D102 drafts 7136922, b924ff1. Short /ui-review ✅ 297dc24 (D103–D104).
- [x] T3.5 ✅ 2026-11-16 (813b7dd, a575721, 1c76d9d) SPEC 0.8 + library 0.8.0 (D106–D113) · Opus@high · shared worktree, branch `claude/site-m3-ee11e4` (disk too low for a new worktree; the site needs it next) · Done when: SPEC 0.8, parser/emitter/checker per D106–D113 with 0.7 aliases (D113), fixtures migrated, `npm run verify` green, CHANGELOG + `v0.8.0` heading (tag his, D57), a drafted format-update policy for his read (⚑ D113).
- [x] T3.6 ✅ 2026-11-16 (866da84, cfcfbdd; D114–D116) Site on 0.8 (D105) · after T3.5, branch `claude/site-m3-ee11e4` · the 0.8 library in, the D104 multiclass example + guide rewrite, the D103 book-code page linked from the guide, the Keys popover with each key's guide text, guide key table on 0.8 · Done when: site tests green, then a short /ui-review.
- [x] T3.4 ✅ 2026-11-16 Deployed to `https://dndpaste.fcomfy.workers.dev` (D117), smoke-tested; branch merged into `main` (423ac7b). GitHub push and the `v0.8.0` tag his.
- [x] T3.7 ✅ 2026-11-16 (c2c9270, 18a7fd0; merged 746734c, deployed ffd80c9c) Share image + Post to Reddit on the view page (D119) + Books line (D120) · Opus@high · Done when: Tall/Wide full-build PNG drawn in the browser (Download, Copy image, Share sheet), Reddit button, site tests green, `npm run verify` green, a /ui-review approved; deploy again on Francesco's go.
- [x] T3.8 ✅ 2026-11-17 (3e28685, 0d23c85; merged 9f8c697, deployed 16fea8f4) Class presets: "Start a build" on the empty form replaces "Start from an example" (D121–D128); /ui-review 3 rounds, all approved; 179 + 185 tests.
- [x] T3.9 ✅ 2026-11-17 (fb682b9, 9275fd0; merged 6c78f01, deployed f4c67871) Ghost pick counts in the editor: a `have/of` tag on lines that owe picks, from the SRD table (D129–D134); /ui-review 2 rounds, all approved; 179 + 197 tests.
- [x] T3.10 ✅ 2026-11-18 Launch prep (D141–D147): SRD licence check, format-update policy decided, feedback route (README, issue forms, `/about` + `/guide` links; merged 4c34e26). Deploy, tag + push and the GitHub release are his.
- [x] 🔍 T3.12 Wide user test (D191) · done 2026-11-19: D192–D229, merged to main 1b54399, vault Tidy pass T34 (48 notes) · after the 0.9 keys are wired, before the D152 copy pass and the 0.9 release · 4 personas, ~15 Obsidian builds, mixed headless + browser, triage board → fix sessions
- [ ] 🎲 T3.11 Community feedback round · after 0.10.0 is live (D285) · soft round with his table, then r/3d6 (posted 2026-11-21, round 1 → M8, done), then r/onednd · Done when: feedback triaged into issues or decisions.
- Follow-ups (D66, D70, D71): SRD checker → "check against data" → domain + `abuse@` + canonical-origin flip.

### M4 — character-forge interview seeding · size M in that repo
- ⚑ **Retarget (Francesco, 2026-09-29):** character-forge v1 is archived. v2 imports pastes directly (its D61 phase 1, T2.1), so the chassis-seeding flow below is retired unless he says otherwise.
- [ ] Paste → pre-filled chassis sections; interview asks only what the paste left unplaced or missing. References resolve against the KB at compile time as today.

### M5 — my-spellbook import · size M in that repo
- [ ] Paste → build, resolving refs against loaded sources; unresolved refs use the existing "not loaded" path (its D56).

### M6 — Your own sources (D160, D244–D270) · done 2026-11-20 · size L
- [x] T6.1 Scope: /interview done 2026-11-20 → D244–D251.
- [x] 🔍 T6.1b /jam the `/sources` page (D247): add by file or GitHub link, list with counts, on/off, remove, format docs;
  desktop and phone. Fresh Mac session · Opus@high · Done when: a pick logged as a decision, artifact linked.
  → Done 2026-11-20: D252–D257 (one column; By book | By kind | By source; SRD hidden per book and kind; build frames).
- [x] T6.2 (merged 1031bf4, deployed 2026-11-20; review D266–D270) Build per D244–D251 and the T6.1b pick · own worktree · Opus@high · size L. Importer (plain format + generic
  JSON, text dropped on read) → IndexedDB store → extractor as a pure library function in the browser → names, `[ ]`
  options and counts into autocomplete, ghost counts and slot hints; per-book SRD hiding (D251); GitHub file/folder links
  fetched browser-side with ETags, CSP `connect-src` for GitHub hosts only (D248–D249); no source named anywhere.
  /ui-review before commit · Done when: verify + site tests pass, a names file and a GitHub folder both load on
  `/sources` and feed the editor, review approved, merged.

- [x] T6.3 (merged cd1ed0c, deployed 2026-11-20; D272–D278) Small fixes after M6 (D271, ids D272–D279) · own worktree · Opus@high · size S–M: checker counts 2024 origin
  languages as extras; raw book titles from data; sort by Type at phone width; Psion UA and Arcane Shots in the names
  list; Spellfire Spark / Fey Sentinel ability pick checked with a homebrew file on `/sources`; `/sources` copy pass.
  /ui-review · Done when: verify + site tests pass, review approved, merged, deployed (no release).

### M7 — 0.10: lineage format (D271) · ✅ released 0.10.0 2026-11-20 (0cd3b57, deployed) · size L
- [x] T7.1 Scope: /interview done 2026-11-20 → D280–D284.
- [x] T7.2 (merged 828d7ab; D285–D298; /ui-review 4 rounds) SPEC 0.10 + library + site per D280–D284 · own worktree · Opus@high · size L.
  SPEC: §5.1 `Species` row and the "no details" rule, the `Ability` line (§5.3), §8.4 examples, a W-code for the 0.9
  `Feature` form and for `Elf (Wood)`. Library: parse/emit/normalise (Tidy folds `Ability:` and old `Feature` lines into
  the brackets, rewrites `Elf (Wood)` → `Elf [Wood]`), checker slots for the defining pick (supplement for prose-only
  ones, D35), tests and fixtures. Site: `Species: Elf [` opens the lineage list then the ability (D163), ghost text and
  key hints; check D268's dropped `Base (Variant)` names against the new form (they may become lineage options). /ui-review
  · Done when: verify + site pass, review approved, merged; then the overseer releases 0.10.0 (D57) and deploys.

### M8 — Community round 1: r/3d6 feedback (D302) · ✅ released 0.11.0 2026-11-21 (22dcfb6, deployed) · size M
- [x] T8.1 Bug: header dropdowns open only on lines added from the left menu; lines from the wizard, a paste or the template
  get none, and an existing `Spells:` line had to be deleted and re-added (NLwino, Firefox/Windows) · own worktree · Opus@high ·
  Done when: reproduced (Firefox via Playwright if possible), fixed for any line however it got there, a regression test,
  `npm run verify` green at root and in `site/`, committed on the branch; the overseer merges and deploys.
- [x] T8.2 Level-up button: appends the next `L<n> <Class>` block and bumps `Classes:` · after T8.1 · Done when: scoped, built, /ui-review approved.
- [x] T8.3 Scores, library + SPEC 0.11 (designed: D320, D323, D326; jam 2026-11-21-scores) · own worktree · Opus@high ·
  size M · library only (STATE gotcha: size L ran out of room twice, so library and site are two workers). SPEC §5.2,
  §5.5 rule 2: the base `Scores` line canonical named with `/`, full or partial (D320); the optional method marker
  `Scores (standard array|point buy|custom)` on a base line (D323); a §13 "Changes from 0.10"; FORMAT-UPDATES §1 a
  "canonical-form change" row. Library: parse the marker, emit and Tidy (normalise) write the slash form and keep the
  marker, `scoreKind(values)` data-free next to `finalScores` (D326); fixtures keep the bare and comma forms with tests
  that they convert; CHANGELOG Unreleased with a Migrating list. No rules text (content boundary). · Done when: `npm run
  verify` green at root, SPEC 0.11 drafted, committed on the branch; the overseer merges (release 0.11.0 waits for T8.4).
- [x] T8.4 Scores, site (designed: D321, D322, D324, D325) · after T8.3 is merged (needs its emit, marker and
  `scoreKind`) · own worktree · Opus@high · size M. Popover on a score: the D304 list, title `WIS 15 → 19 (+4)` from
  `finalScores()`, method chip in its corner, rows per method, sources in the foot (D321). Start a build: a method
  dropdown that remembers the last choice, then the per-ability fill (D322, D307, D310). The method chip at the line's
  end, `Std. Array` / `Point Buy 2/27` / `Custom`, chevron → method list, writes nothing (D323, D324). The same words on
  the shared page and in print (D325); `render.ts` slash form, `RENDER_VERSION` bump. /ui-review (open: how the chip
  shows a marker the numbers break, D323) · Done when: verify + site tests pass, review approved, merged; then the
  overseer releases 0.11.0 (D57, D299) and deploys.
- [x] T8.5 Evaluate (no build) an opt-in strict rules toggle + final score totals: what it would check, what the checker
  already gives, cost, risks to the open-format stance · Done when: a short write-up and his call, logged as a decision.

### M9 — Editor round 2: backgrounds, gear, masteries, feat bonuses (D334; scoped D335–D337) · ✅ released 0.12.0 2026-11-22 (b7714ef, deployed) · size M/L
Workers: **lib** (T9.4 format + T9.5 library, Opus@high, ids D340–D349) ∥ **site-a** (T9.0, T9.1, T9.2, T9.4 bug, Opus@high,
ids D350–D359); then **site-b** (T9.3, T9.4 and T9.5 site side, after lib and site-a merge, ids D360–D369); then release 0.12.0.
- [x] T9.0 Split `form.js` (D335): the autocomplete and popovers into their own module, loaded on first editor focus, checked as
  its own bundle under the 150 KB cap · Done when: `check:bundle` green with room, site tests pass, no behaviour change.
- [x] T9.1 Background block: parsed correctly in the editor, and it suggests its `Scores`, `Skills` and `Tools` lines;
  "Custom" is always the first row of the Background list · Done when: built, site tests, /ui-review approved.
- [x] T9.2 Scores in a Background block suggest picking the scores and the bonus; Start a build drops "Skip" and a new
  build starts on Custom (amends D322) · Done when: built, site tests, /ui-review approved.
- [x] T9.3 ✅ 2026-11-22 (site-b, /ui-review r1–r3 approved) Gear list: a `+1`/`+2` prefix shows after the name as a chip, so names sort by name; packs and the background's
  and class's gear options suggested in their blocks; a Mundane · Magic toggle (D336; its phone place is a review item) · Done when: built,
  /ui-review approved.
- [x] T9.4 ✅ 2026-11-22 (site-b, /ui-review r1–r3 approved) Masteries: the error that shows right after the first pick is fixed on every counted line, not only
  Masteries · Masteries additive with `-Name` (D337, SPEC 0.12): library parse, warning on the snapshot shape, Tidy;
  the editor counts only new slots · Done when: the bug fixed with a regression test; SPEC 0.12 drafted, library and site tests.
- [x] T9.5 ✅ 2026-11-22 (site-b, /ui-review r1–r3 approved) Feat bonuses count without an explicit `+x`: a half feat is +1; an ASI with one ability is +2, with two is
  +1/+1; the ASI pick no longer reads as ability only (library `finalScores` + the site's mirror, D331) · Done when:
  library and site tests, the popover's final checked in /ui-review.

- ⚑ Parked (Francesco, 2026-11-22, r2 gear-bg): a gold-only starting-gear option (`B  50 GP`) could let you pick the items
  you buy with it.
- ⚑ Open (Francesco, 2026-11-22, r2 note): Classes should update itself when a level block is removed.
  Not in site-b's brief: the overseer's call.

### M10 — Notes after 0.12.0 (D371) · ✅ released 0.13.0 2026-11-30 (20bbb46, deployed) · size M/L
Workers on the Mac (both need /ui-review in the browser): **site-a** (T10.1–T10.3, ids D372–D379) ∥ **site-b** (T10.4–T10.7,
ids D380–D389). Both touch `site/src/yours.ts`: site-b merges second and keeps both sides.
- [x] T10.1 Gear (or any key) after a scores list no longer opens the Ability scores menu (`acScore` reset in `ac.ts`) · Done when: regression test, site tests.
- [x] T10.2 /sources has "Go back" to the build; returning keeps the build loaded, no Restore offer · Done when: built, site tests, /ui-review approved.
- [x] T10.3 Classes from your own sources (Demon Hunter, `WoW`) in both Start a build pickers, laid out like a table class; the
  level-up buttons keep the class's own source (not `|XPHB`); its level blocks count and offer that class's keys (Francesco, 2026-11-29) · Done when: tested with the WoW homebrew file, site tests, /ui-review approved. (a) pickers + layout done (D374, site-a); (b) level-up source and (c) `_copy` classes done (D375–D378, site-a2).
- [x] T10.4 ✅ 2026-11-30 (site-b, /ui-review r1–r2 approved) Group by: Book, Source, Kind chips, each on/off, drag to order, flat when all off · Done when: built, site tests, /ui-review approved (phone too).
- [x] T10.5 ✅ 2026-11-30 (site-b, /ui-review r1–r2 approved) Homebrew tag on add (unknown code or homebrew repo link); the per-book switch was removed in review (D382) · Done when: built, site tests.
- [x] T10.6 ✅ 2026-11-30 (site-b, /ui-review r1–r2 approved) Search field (name, code) + tag chips + Turn all on/off · Done when: built, site tests, /ui-review approved.
- [x] T10.7 ✅ 2026-11-30 (site-b, /ui-review r1–r2 approved) Optional GitHub token, browser only, sent only to api.github.com; rate-limit message names it · Done when: built, site tests, fresh-eyes on token handling.

- ⚑ Follow-up (site-a2, 2026-11-30): a typed prefix on a level header (`L2 Sha` + Tab) skips the level-up for every class.
- ⚑ Follow-up (site-a2, 2026-11-30): the Demon Hunter's `includeSubclassesFrom` (Ranger subclasses) isn't offered.
- ⚑ Content boundary (overseer, 2026-11-30): `scripts/extract-slots.mjs` on the v2.41.2 mirror writes homebrew `WoW`
  names into the SRD subset (Barbarian and Ranger `optionalClassFeatures`, spells' class lists), and D375 changes other
  entries (12 subclasses, Gnome, one background). Reverted, nothing published. Fix the filter before the next regeneration.

### Later
- My-spellbook export (was M3, L5.5 / A-03): copy `dist/dndpaste.umd.cjs`, `levelGains`/`timelinePicks` → AST → `emit`. Moved here by D74: My Spellbook went independent (cf-D1986), so it is that repo's call (ms-D176).
- Community showcase (O5): opt-in public list, likes, filters by build element; D1 index. Revisit after a few hundred shares.
- ~~Generic names importer (D160)~~ → promoted to M6 (2026-11-20).
- Variants / party blocks (D6). `Game:` header and a second profile (O1). Python port only if extract.py needs it.
