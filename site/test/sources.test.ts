// Your own sources (M6, D244–D257): reading, keeping, merging into the editor's names, the /sources list, GitHub links.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as N from "../src/names.gen.ts";
import { bookPair, counts, dropVariants, keepTable, merge, offKeys, offTest, readPlain, readText, srcPair, NO_SWITCHES, OWN_2014, OWN_2024 } from "../src/yours.ts";
import type { SourceRec, Switches } from "../src/yours.ts";
import { flipKey, homebrewLink, listHtml, readGroups, setOn, setResults, tagger, toggleNode } from "../src/sourcesview.ts";
import type { View } from "../src/sourcesview.ts";
import { failure, fetchLink, folderFile, getToken, isToken, parseLink, setToken } from "../src/client/github.ts";
import { spotAt, suggest, sourceFor } from "../src/client/complete.ts";
import type { Names } from "../src/client/complete.ts";
import { tableFor, useYourPresets } from "../src/ghost.ts";
import { call, makeEnv, textOf } from "./helpers.ts";

const PLAIN = `# my table
Spell: Moonbeam Lance|MYHB [2; Druid, Ranger]
Spells: Ember Ward|MYHB [cantrip; Wizard]
Spell: Mystery Bolt|MYHB
Subclass: Oath of Ash|MYHB [Paladin]
Classes: Gunslinger|MYTR
Feat: Lucky Streak|MYHB [Origin]
Option: Ember Lance|MYHB [Eldritch Invocations]
Feature: Ember Gift|MYHB [Spark, Flare]
Item: Lantern of Echoes
not a names line`;

const src = (table: SourceRec["table"], over: Partial<SourceRec> = {}): SourceRec =>
  ({ id: "s1", name: "homebrew.txt", type: "file", on: true, added: "2026-11-20T10:00:00.000Z", files: 1, skipped: 0, table, ...over });
const plainTable = () => keepTable(readPlain(PLAIN, N.FEAT_CATEGORIES));

test("D258: the plain format reads kinds (plural too), books, details; HB by default; other lines are counted, comments not", () => {
  const r = readPlain(PLAIN, N.FEAT_CATEGORIES);
  assert.equal(r.skipped, 1);
  assert.deepEqual(r.data.spell, [
    { name: "Moonbeam Lance", source: "MYHB", level: 2, classes: ["Druid", "Ranger"] },
    { name: "Ember Ward", source: "MYHB", level: 0, classes: ["Wizard"] },
    { name: "Mystery Bolt", source: "MYHB" },
  ]);
  assert.deepEqual(r.data.subclass, [{ name: "Oath of Ash", source: "MYHB", className: "Paladin", shortName: "Oath of Ash" }]);
  assert.deepEqual(r.data.class, [{ name: "Gunslinger", source: "MYTR" }]);
  assert.deepEqual(r.data.feat, [{ name: "Lucky Streak", source: "MYHB", category: "O" }]);
  assert.deepEqual(r.data.optionalfeature, [{ name: "Ember Lance", source: "MYHB", featureType: ["EI"] }]);
  assert.deepEqual(r.data.item, [{ name: "Lantern of Echoes", source: "HB" }]);
  assert.deepEqual(r.features["Ember Gift|MYHB"].options, ["Spark", "Flare"]);
});

test("D275: a feat's ability pick, from a plain line or a JSON file, opens its abilities inside [ ]", () => {
  const plain = readPlain("Feat: Fey Sentinel|MYHB [General; INT, WIS, CHA]\nFeat: Ember Heart|MYHB [CHA, WIS]\nFeat: Lucky Streak|MYHB [Origin]", N.FEAT_CATEGORIES);
  assert.deepEqual(plain.data.feat, [
    { name: "Fey Sentinel", source: "MYHB", category: "G", ability: [{ choose: { from: ["int", "wis", "cha"] } }] },
    { name: "Ember Heart", source: "MYHB", ability: [{ choose: { from: ["cha", "wis"] } }] },
    { name: "Lucky Streak", source: "MYHB", category: "O" },
  ]);
  const json = readText(JSON.stringify({ feat: [{ name: "Spark of Embers", source: "MYHB", category: "O", additionalSpells: [{ ability: { choose: ["int", "wis", "cha"] } }] }] }));
  for (const read of [plain, json]) {
    const m = merge(N, [src(keepTable(read, {}, N.FEAT_CATEGORIES))], NO_SWITCHES);
    const abilityBits = (name: string) => m.names.FEATS.find((f) => f[0] === name)?.[3];
    for (const f of (read.data.feat ?? []) as { name: string }[]) if (f.name !== "Lucky Streak") assert.ok(abilityBits(f.name), `${f.name} asks an ability`);
    if (read === plain) assert.equal(abilityBits("Lucky Streak"), 0);
  }
});

test("D160, D244: a kept table holds names, codes and counts; text, long strings and bad codes are dropped", () => {
  const long = "x".repeat(200);
  const read = readText(JSON.stringify({
    spell: [{ name: "Ember Ward", source: "MYHB", level: 0, entries: ["Some text that is not kept."] }, { name: "No Level", source: "MYHB" },
      { name: long, source: "MYHB" }, { name: "Bad Code", source: "<b>" }, { name: "Two\nLines", source: "MYHB" }],
    feat: [{ name: "Lucky Streak", source: "MYHB", versions: [long] }],
  }));
  assert.equal(read.format, "json");
  const t = keepTable(read);
  assert.deepEqual(Object.keys(t.spells).sort(), ["Ember Ward|MYHB", "No Level|MYHB"]);
  assert.equal(t.spells["No Level|MYHB"].level, -1, "a spell with no level goes on both kinds of line");
  assert.ok(!JSON.stringify(t).includes("not kept") && !JSON.stringify(t).includes(long));
  const c = counts(plainTable());
  assert.equal(c.kinds.spells, 3);
  assert.equal(c.kinds.classes, 2, "a class and a feature with options");
  assert.equal(c.options, 2);
  assert.deepEqual([...c.books.keys()].sort(), ["HB", "MYHB", "MYTR"]);
});

const xphbSpells = () => keepTable(readText(JSON.stringify({ spell: [{ name: "Fireball", source: "XPHB", level: 3, classes: ["Sorcerer", "Wizard"] }, { name: "Ember Ward", source: "XPHB", level: 0 }] })));

test("D255: your XPHB spells hide the built-in XPHB spells only; built-in XPHB classes stay; off brings them back", () => {
  const n = N as unknown as Names;
  const builtSpell = N.SPELLS.find((s) => s[0] === "Bless");
  assert.ok(builtSpell && builtSpell[1] & 2 && builtSpell[1] & 1, "the built-in names have Bless in the PHB and the XPHB");
  const m = merge(n, [src(xphbSpells())], NO_SWITCHES).names;
  const after = m.SPELLS.find((s) => s[0] === "Bless");
  assert.equal(after?.[1], builtSpell[1] & ~2, "only its XPHB printing is hidden");
  assert.ok(m.SPELLS.some((s) => s[0] === "Ember Ward" && s[1] === 2));
  assert.deepEqual(m.CLASS_ROWS, N.CLASS_ROWS.map((r) => [...r]), "the built-in XPHB classes stay");
  const off = merge(n, [src(xphbSpells(), { on: false })], NO_SWITCHES).names;
  assert.equal(off.SPELLS.find((s) => s[0] === "Bless")?.[1], builtSpell[1]);
  assert.ok(!off.SPELLS.some((s) => s[0] === "Ember Ward"));
});

test("D253, D267: books for every source, kinds inside a book or a source, and the SRD names switch", () => {
  const n = N as unknown as Names;
  const sw = (o: Partial<Switches>): Switches => ({ ...NO_SWITCHES, ...o });
  const t = plainTable();
  const a = merge(n, [src(t)], sw({ offBooks: ["MYHB"] })).names;
  assert.ok(!a.SPELLS.some((s) => s[0] === "Moonbeam Lance") && a.CLASS_ROWS.some((c) => c[0] === "Gunslinger"));
  const b = merge(n, [src(t)], sw({ offPairs: [srcPair("s1", "spells")] })).names;
  assert.ok(!b.SPELLS.some((s) => s[0] === "Moonbeam Lance") && b.SPELLS.some((s) => s[0] === "Fireball"), "spells off in one source: the SRD's stay");
  assert.ok(b.FEATS.some((f) => f[0] === "Lucky Streak"));
  const e = merge(n, [src(t)], sw({ offPairs: [bookPair("XPHB", "spells"), srcPair("srd", "feats")] })).names;
  assert.ok(!e.SPELLS.some((s) => s[1] === 2) && e.SPELLS.some((s) => s[0] === "Moonbeam Lance"), "XPHB spells off: other books' stay");
  assert.ok(!e.FEATS.some((f) => f[1] & 3) && e.FEATS.some((f) => f[0] === "Lucky Streak"), "SRD feats off: yours stay");
  const c = merge(n, [src(t)], sw({ offBooks: ["XDMG"] })).names;
  assert.ok(!c.ITEMS.some((i) => i[1] & 8), "turning XDMG off hides the built-in XDMG names");
  const d = merge(n, [src(t)], sw({ builtin: false })).names;
  assert.ok(d.SPELLS.every((s) => s[1] & (OWN_2014 | OWN_2024)), "built-in off: only yours");
  assert.ok(d.SKILLS.length === 18, "skills are no kind: they stay");
});

test("D250: your names rank with the built-in ones; a row shows its book; other-edition picks write your code", () => {
  const n = merge(N as unknown as Names, [src(plainTable())], NO_SWITCHES).names;
  const at = (s: string) => spotAt(s, s.length);
  const sp = at("Rules: 2024\nClasses: Druid 3\nSpells: Moonb");
  assert.ok(sp);
  const rows = suggest(n, sp);
  const mine = rows.find((r) => r.name === "Moonbeam Lance");
  assert.deepEqual(rows.slice(0, 2).map((r) => r.name), ["Moonbeam", "Moonbeam Lance"], "one list, by class and match (D250)");
  assert.equal(mine?.book, "MYHB");
  assert.equal(mine?.source, null, "an unknown edition is never the other edition");
  const cant = at("Classes: Wizard 1\nCantrips: Myst");
  assert.ok(cant && suggest(n, cant).some((r) => r.name === "Mystery Bolt"), "a spell with no level is offered on Cantrips");
  const spl = at("Classes: Wizard 1\nSpells: Myst");
  assert.ok(spl && suggest(n, spl).some((r) => r.name === "Mystery Bolt"), "and on Spells");
  assert.equal(sourceFor(OWN_2014, "2024", ["TCE"]), "TCE");
  assert.equal(sourceFor(OWN_2024, "2024", ["MYHB"]), null);
  const f = at("Feature: Ember Gift [");
  assert.deepEqual(f && suggest(n, f).map((r) => r.name).sort(), ["Flare", "Spark"], "a feature's options inside [ ]");
});

test("D246: your classes give ghost counts; a built-in table wins over yours", () => {
  const t = keepTable(readText(JSON.stringify({
    class: [{ name: "Gunslinger", source: "MYHB", spellcastingAbility: "wis", cantripProgression: [2, 2, 3], classFeatures: [{ classFeature: "Path|Gunslinger|MYHB|3", gainSubclassFeature: true }] },
      { name: "Wizard", source: "XPHB", cantripProgression: [9, 9, 9] }],
  })));
  const m = merge(N as unknown as Names, [src(t)], NO_SWITCHES);
  useYourPresets(m.presets, m.species);
  try {
    const p = tableFor({ name: "Gunslinger", source: null }, "2024");
    assert.equal(p?.source, "MYHB");
    assert.deepEqual(p?.counts.slice(0, 3).map((c) => c.Cantrips ?? 0), [2, 0, 1]);
    assert.ok(p?.owes[2].includes("Subclass"));
    assert.notEqual(tableFor({ name: "Wizard", source: null }, "2024")?.counts[0].Cantrips, 9, "the built-in Wizard stays");
  } finally { useYourPresets([], []); }
});

const G = (k: string) => readGroups(k);
const view = (o: Partial<View>): View => ({ sources: [], sw: NO_SWITCHES, groups: G("book,-source,-kind"), query: "", tags: new Set(), builtin: new Map([["XPHB", new Map([["spells", 300], ["classes", 12]])]]),
  builtinNames: 1103, flips: new Set(), busy: new Set(), confirm: null, now: new Date("2026-11-20T12:00:00"), ...o } as View);

const twoSources = () => [src(plainTable(), { skipped: 1 }), src(xphbSpells(), { id: "s2", name: "owner/repo/data", type: "link", files: 3,
  link: { url: "https://github.com/owner/repo/tree/main/data", kind: "folder", path: "data", checked: "2026-11-20T10:15:00", copy: "2026-11-18T09:00:00", failed: { at: "2026-11-20T10:15:00", message: "GitHub didn't answer." } } })];

test("D252, D266, D380: the empty state, the Group by chips, the category switch partly on", () => {
  const empty = textOf(listHtml(view({})));
  assert.match(empty, /No sources yet\./);
  assert.match(empty, /1,103 names/);
  const s = twoSources();
  const book = listHtml(view({ sources: s, flips: new Set(["/c:Core"]) }));
  assert.match(textOf(book), /Core.*1 book/);
  assert.match(textOf(book), /XPHB · yours replace the SRD spells/);
  assert.match(book, /data-dim="book" aria-pressed="true"/);
  assert.match(book, /data-dim="source" aria-pressed="false"[^>]*>[^]*?class="wdot"/, "a failed check marks the Source chip");
  const mix = listHtml(view({ sources: s, sw: { ...NO_SWITCHES, offBooks: ["MYHB"] } }));
  assert.match(mix, /aria-checked="mixed"[^>]*data-sw="\/c:Homebrew"/, "D382: an unknown code is homebrew; its category is partly on");
  const on = toggleNode(view({ sources: s, sw: { ...NO_SWITCHES, offBooks: ["MYHB"] } }), "/c:Homebrew");
  assert.deepEqual(offKeys(on), [], "a partly-on category turns all on");
  assert.deepEqual(on.offBooks, [], "the old fields are written empty");
  const bySource = textOf(listHtml(view({ sources: s, groups: G("source,-book,-kind") })));
  assert.match(bySource, /Check failed today 10:15: GitHub didn't answer\. Still using the copy from 18 Nov\./);
  assert.match(bySource, /GitHub folder · 3 files/);
  assert.match(bySource, /SRD names/);
  assert.match(bySource, /1 line not read/, "lines not read: a quiet alert with its reason");
  assert.match(listHtml(view({ sources: s, groups: G("source,-book,-kind") })), /<summary aria-label="1 line not read" title="1 line not read"><svg[^]*?<\/svg><\/summary>/, "D270: only the icon in the meta line");
  assert.match(bySource, /Built-in · [\d,]+ names/, "D270: the SRD row says built-in");
});

test("D380: the old lens and Kinds switch become chips; any order nests; all off is one row per source, book and kind", () => {
  assert.equal(readGroups(null).map((g) => `${g.on ? "" : "-"}${g.dim}`).join(","), "book,-source,-kind");
  assert.equal(readGroups(null, "source", "1").map((g) => `${g.on ? "" : "-"}${g.dim}`).join(","), "source,kind,-book");
  assert.equal(readGroups(null, "book", "1").map((g) => `${g.on ? "" : "-"}${g.dim}`).join(","), "book,kind,-source");
  assert.equal(readGroups("kind,-book,source").map((g) => g.dim).join(","), "kind,book,source", "a stored order wins");
  assert.equal(readGroups("junk").length, 3);
  const s = twoSources();
  const ks = listHtml(view({ sources: s, groups: G("kind,source,-book") }));
  assert.match(ks, /data-sw="\/k:spells\/s:s2"/, "Kind, then Source");
  assert.match(ks, /data-sw="\/k:classes\/s:srd"/, "the SRD names nest too");
  assert.doesNotMatch(ks, /data-sw="\/k:spells\/s:srd"/, "D255: XPHB spells of yours stand in for the SRD ones");
  assert.match(textOf(ks), /<h2>|Kinds/);
  const sk = listHtml(view({ sources: s, groups: G("source,kind,-book") }));
  assert.match(sk, /data-sw="\/s:s1\/k:items"/, "Source, then Kind, under the source's own row");
  assert.match(sk, /data-remove="s1"/, "a source at the top keeps Remove");
  const bsk = listHtml(view({ sources: s, groups: G("book,source,kind"), flips: new Set(["/c:Core"]) }));
  assert.match(bsk, /data-sw="\/c:Core\/b:XPHB\/s:s2\/k:spells"/, "three deep");
  const flat = listHtml(view({ sources: s, groups: G("-book,-source,-kind") }));
  assert.match(flat, /<h2>Names<\/h2>/);
  assert.match(flat, /data-sw="\/a:s1\|MYHB\|spells"/);
  assert.match(textOf(flat), /XPHB · Spells · owner\/repo\/data · 2 names/);
});

test("D380: a row's switch turns off what it covers and nothing else; turning on splits a wider key", () => {
  const s = twoSources();
  const v0 = view({ sources: s, groups: G("source,kind,-book") });
  const off = toggleNode(v0, "/s:s1/k:items");
  assert.deepEqual(offKeys(off), ["s1|*|items"]);
  assert.deepEqual(offKeys(toggleNode({ ...v0, sw: off }, "/s:s1/k:items")), [], "and back on");
  // A book off everywhere, then turned on for one source: the other copies stay off.
  const wide = { ...NO_SWITCHES, offBooks: ["XPHB"] };
  const v1 = view({ sources: s, sw: wide, groups: G("source,book,-kind") });
  const one = toggleNode(v1, "/s:s2/c:Core/b:XPHB");
  const isOff = offTest(one);
  assert.equal(isOff("s2", "XPHB", "spells"), false, "this source's XPHB is on");
  assert.equal(isOff("srd", "XPHB", "spells"), true, "the SRD's XPHB stays off");
  assert.equal(isOff("s1", "XPHB", "spells"), true, "any other source's XPHB stays off");
  // The editor reads the same keys (D253): s2's Fireball shows, the SRD XPHB spells don't.
  const m = merge(N as unknown as Names, s, one).names;
  assert.ok(m.SPELLS.some((r) => r[0] === "Fireball"));
  // setOn: a key inside the target goes; an unrelated one stays.
  const v2 = view({ sources: s, sw: { ...NO_SWITCHES, off: ["s1|MYHB|spells", "s2|*|*"] } });
  assert.deepEqual(offKeys(setOn(v2, [{ b: "MYHB" }], true)), ["s2|*|*"]);
});

test("D382: Homebrew on add (an unknown code, a homebrew repository); it feeds the categories and tags, with no switch per book", () => {
  assert.equal(homebrewLink("https://github.com/SomeOne/homebrew"), true);
  assert.equal(homebrewLink("https://github.com/o/my-brew/tree/main/x"), true);
  assert.equal(homebrewLink("https://github.com/o/data/tree/main/class"), false);
  const s = twoSources();
  const t = tagger(s);
  assert.equal(t.isHb("MYHB"), true, "a code the site doesn't list");
  assert.equal(t.isHb("XPHB"), false);
  const hbRepo = [...s, src(xphbSpells(), { id: "s3", name: "x/homebrew", type: "link", link: { url: "https://github.com/x/homebrew", kind: "folder", path: "", checked: null, copy: "" } })];
  assert.equal(tagger(hbRepo).isHb("XPHB"), true, "a homebrew repository's books");
  const v = view({ sources: s, flips: new Set(["/c:Homebrew"]) });
  assert.doesNotMatch(listHtml(v), /data-hb|class="hbt/, "no Homebrew button on a book row");
  assert.deepEqual(tagger(s).tags("XPHB"), ["Core", "Official"]);
  assert.deepEqual(tagger(s).tags("MYHB"), ["Homebrew"]);
});

test("D383: the search matches a book's title or code, tags narrow it, Turn all on / off acts on what it found", () => {
  const s = twoSources();
  const q = (query: string, tags: string[] = []) => textOf(listHtml(view({ sources: s, query, tags: new Set(tags) as View["tags"] })));
  assert.match(q("player"), /1 book found/, "the title");
  assert.match(q("player"), /Player's Handbook/, "a search opens the rows it found");
  assert.match(q("myhb"), /1 book found/, "the code");
  assert.match(q("zzz"), /No books match\./);
  assert.match(q("", ["Homebrew"]), /3 books found/, "HB, MYHB, MYTR");
  assert.match(q("", ["Core", "Homebrew"]), /4 books found/, "tags: any of them");
  assert.match(q("hand", ["Homebrew"]), /No books match/, "words and tags: both");
  const v = view({ sources: s, tags: new Set(["Core"]) as View["tags"] });
  const off = setResults(v, false);
  assert.deepEqual(offKeys(off), ["*|XPHB|*"]);
  assert.deepEqual(offKeys(setResults({ ...v, sw: off }, true)), []);
});

test("D384: a row opened or folded while browsing and while searching is remembered separately", () => {
  const s = twoSources();
  const open = (v: View) => /aria-expanded="(true|false)" data-open="\/c:Core"/.exec(listHtml(v))?.[1];
  const opened = new Set([flipKey(view({ sources: s }), "/c:Core")]);
  assert.equal(open(view({ sources: s })), "false");
  assert.equal(open(view({ sources: s, flips: opened })), "true", "opened while browsing");
  assert.equal(open(view({ sources: s, query: "player", flips: opened })), "true", "a search opens what it found");
  const both = new Set([...opened, flipKey(view({ sources: s, query: "player" }), "/c:Core")]);
  assert.equal(open(view({ sources: s, query: "player", flips: both })), "false", "folded in the search");
  assert.equal(open(view({ sources: s, flips: both })), "true", "still open when browsing");
});

test("D248: GitHub links: files, folders, raw files; nothing else", () => {
  assert.deepEqual(parseLink("https://github.com/o/r/tree/main/data"), { owner: "o", repo: "r", ref: "main", path: "data", kind: "folder" });
  assert.deepEqual(parseLink("https://github.com/o/r/blob/dev/x/names.txt"), { owner: "o", repo: "r", ref: "dev", path: "x/names.txt", kind: "file" });
  assert.deepEqual(parseLink("https://raw.githubusercontent.com/o/r/refs/heads/main/a.json"), { owner: "o", repo: "r", ref: "main", path: "a.json", kind: "file" });
  assert.deepEqual(parseLink("https://github.com/o/r"), { owner: "o", repo: "r", ref: null, path: "", kind: "folder" });
  for (const bad of ["http://github.com/o/r", "https://example.com/o/r", "https://github.com/o", "not a link"]) assert.equal(parseLink(bad), null, bad);
});

test("D249: a folder check lists once, fetches .json by kind, sends its ETag, keeps going on 304, says why it failed", async () => {
  const calls: string[] = [];
  const answers: Record<string, () => Response> = {
    "https://api.github.com/repos/o/r/contents/data?ref=main": () => new Response(JSON.stringify([
      { type: "file", name: "spells.json", path: "data/spells.json", sha: "a1", size: 10 },
      { type: "file", name: "fluff-spells.json", path: "data/fluff-spells.json", sha: "f1", size: 10 },
      { type: "file", name: "readme.md", path: "data/readme.md", sha: "r1", size: 10 },
      { type: "dir", name: "class", path: "data/class", sha: "t1" },
      { type: "dir", name: "monsters", path: "data/monsters", sha: "t2" },
    ]), { headers: { etag: '"e1"' } }),
    // D386: one recursive listing of the folder, not one per subfolder.
    "https://api.github.com/repos/o/r/git/trees/main%3Adata?recursive=1": () => new Response(JSON.stringify({ tree: [
      { type: "tree", path: "class", sha: "t1" }, { type: "blob", path: "class/class-a.json", sha: "c1", size: 5 },
      { type: "blob", path: "monsters/big.json", sha: "m1", size: 5 }, { type: "blob", path: "spells.json", sha: "a1", size: 10 }] })),
    "https://raw.githubusercontent.com/o/r/main/data/spells.json": () => new Response(`{"spell":[{"name":"Ember Ward","source":"MYHB"}]}`),
    "https://raw.githubusercontent.com/o/r/main/data/class/class-a.json": () => new Response(`{"class":[{"name":"Gunslinger","source":"MYHB"}]}`),
  };
  const real = globalThis.fetch;
  let mode: "ok" | "304" | "limit" = "ok";
  globalThis.fetch = (async (u: string, init?: RequestInit) => {
    calls.push(`${u}${(init?.headers as Record<string, string> | undefined)?.["If-None-Match"] ? " (etag)" : ""}`);
    if (mode === "304") return new Response(null, { status: 304 });
    if (mode === "limit") return new Response("{}", { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1795181373" } });
    return answers[u]?.() ?? new Response("nope", { status: 404 });
  }) as typeof fetch;
  try {
    const l = parseLink("https://github.com/o/r/tree/main/data");
    assert.ok(l);
    const got = await fetchLink(l, null);
    assert.equal(got.changed, true);
    assert.deepEqual(got.files.map((f) => f.path).sort(), ["data/class/class-a.json", "data/spells.json"], "kind folders only, no fluff, no other files");
    assert.equal(calls.filter((c) => c.startsWith("https://api.github.com")).length, 2, "D386: two calls for a folder with subfolders");
    calls.length = 0;
    mode = "304";
    const again = await fetchLink(l, { ...got.state, kind: "folder" });
    assert.equal(again.changed, false);
    assert.deepEqual(calls, ["https://api.github.com/repos/o/r/contents/data?ref=main (etag)"], "one conditional call");
    mode = "limit";
    await assert.rejects(fetchLink(l, null), /hourly limit/);
    mode = "ok";
    await assert.rejects(fetchLink(parseLink("https://github.com/o/r/tree/main/none") as NonNullable<ReturnType<typeof parseLink>>, null), /no public file or folder/);
  } finally { globalThis.fetch = real; }
});

test("D385, D387: a token goes only to the API, never to the raw host, never through a redirect; downloads retry; messages say what happened", async () => {
  const store = new Map<string, string>();
  const g = globalThis as unknown as { localStorage?: Storage };
  const hadLs = g.localStorage;
  g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, x: string) => void store.set(k, x), removeItem: (k: string) => void store.delete(k) } as Storage;
  const seen: { url: string; auth: string | null; redirect?: string }[] = [];
  let rawFails = 0, mode: "ok" | "limit" | "401" | "500" | "down" = "ok";
  const real = globalThis.fetch;
  globalThis.fetch = (async (u: string, init?: RequestInit) => {
    const h = (init?.headers ?? {}) as Record<string, string>;
    seen.push({ url: u, auth: h.Authorization ?? null, redirect: init?.redirect });
    if (u.startsWith("https://raw.")) {
      if (mode === "down") throw new TypeError("Failed to fetch");
      if (rawFails-- > 0) return new Response("busy", { status: 503 });
      return new Response(`{"spell":[{"name":"Ember Ward","source":"MYHB"}]}`);
    }
    if (mode === "limit") return new Response("{}", { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1795181373" } });
    if (mode === "401") return new Response("{}", { status: 401 });
    if (mode === "500") return new Response("{}", { status: 502 });
    return new Response(JSON.stringify({ type: "file", path: "names.json", sha: "x1", size: 10 }));
  }) as typeof fetch;
  const realTimeout = globalThis.setTimeout;
  // The retries wait 0.5 s and 1.5 s: run them at once here.
  (globalThis as { setTimeout: unknown }).setTimeout = (fn: () => void) => realTimeout(fn, 0);
  try {
    const l = parseLink("https://github.com/o/r/blob/main/names.json");
    assert.ok(l);
    assert.equal(isToken("ghp_short"), false);
    assert.equal(isToken("github_pat_11AAAA\r\nX-Evil: 1"), false, "nothing that could break a header");
    assert.equal(setToken("not a token at all"), false);
    await fetchLink(l, null);
    assert.ok(seen.every((x) => x.auth === null), "no token: no header");
    mode = "limit";
    await assert.rejects(fetchLink(l, null), /hourly limit for this browser is used up\. Try again after .*add a GitHub token under Add a source › GitHub link: it lifts the limit\./);
    mode = "ok";
    assert.equal(setToken("github_pat_11ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"), true);
    seen.length = 0;
    rawFails = 2;
    const got = await fetchLink(l, null);
    assert.equal(got.files.length, 1, "D387: a busy raw host is tried again");
    const api = seen.filter((x) => x.url.startsWith("https://api.github.com/")), rawCalls = seen.filter((x) => x.url.startsWith("https://raw.githubusercontent.com/"));
    assert.ok(api.length && api.every((x) => x.auth === "Bearer github_pat_11ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789" && x.redirect === "manual"), "the API gets it, and follows no redirect");
    assert.equal(rawCalls.length, 3);
    assert.ok(rawCalls.every((x) => x.auth === null), "the raw host never gets it");
    mode = "limit";
    await assert.rejects(fetchLink(l, null), /hourly limit for your token is used up/);
    mode = "401";
    await assert.rejects(fetchLink(l, null), /didn't accept your token/);
    mode = "500";
    await assert.rejects(fetchLink(l, null), /problem on its side/);
    mode = "down";
    await assert.rejects(fetchLink(l, null), /GitHub couldn't send names\.json: This browser couldn't reach GitHub/, "a file that never came says which");
    assert.equal(failure(new Response(null, { status: 418 })).message, "GitHub said no to this request. Check the link.");
    setToken(null);
    assert.equal(getToken(), null);
  } finally {
    globalThis.fetch = real;
    (globalThis as { setTimeout: unknown }).setTimeout = realTimeout;
    g.localStorage = hadLs;
  }
});

test("D385: a link part that decodes to a path step is refused, so a signed call stays inside the repository", () => {
  for (const bad of [
    "https://github.com/o/r/blob/main/a%2F..%2F..%2Fuser", "https://github.com/o/r/tree/main/a%2Fb", "https://github.com/o/r/blob/..%2F..%2Fuser/x",
    "https://github.com/o/...git/tree/main/x", "https://github.com/o/.git", "https://github.com/o/r/blob/main/%E0%A4%A",
    "https://raw.githubusercontent.com/o/r/main/a%2F..%2F..%2Fuser",
  ]) assert.equal(parseLink(bad), null, bad);
  assert.equal(parseLink("https://github.com/o/r/blob/main/my%20names.json")?.path, "my names.json", "an ordinary escape still reads");
});

test("D385: a moved repository is read again without the token; tree calls are signed and follow nothing; no message holds the token", async () => {
  const TOKEN = "github_pat_11ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const g = globalThis as unknown as { localStorage?: Storage };
  const hadLs = g.localStorage;
  g.localStorage = { getItem: () => TOKEN, setItem: () => {}, removeItem: () => {} } as unknown as Storage;
  const seen: { url: string; auth: string | null; redirect?: string }[] = [];
  let mode: "moved" | "moved-limit" | "folder" | "403" | "pace" | "down" = "moved";
  const real = globalThis.fetch;
  globalThis.fetch = (async (u: string, init?: RequestInit) => {
    const auth = (init?.headers as Record<string, string> | undefined)?.Authorization ?? null;
    seen.push({ url: u, auth, redirect: init?.redirect });
    if (u.startsWith("https://raw.")) return new Response(`{"spell":[{"name":"Ember Ward","source":"MYHB"}]}`);
    // What a browser gives for a redirect it was told not to follow.
    if (mode.startsWith("moved") && auth) return { type: "opaqueredirect", status: 0, ok: false, headers: new Headers() } as Response;
    if (mode === "moved-limit") return new Response("{}", { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1795181373" } });
    if (mode === "403") return new Response("{}", { status: 403 });
    if (mode === "pace") return new Response("{}", { status: 403, headers: { "retry-after": "60" } });
    if (mode === "down") throw new TypeError(`bad header Bearer ${TOKEN}`);
    if (u.includes("/git/trees/")) return new Response(JSON.stringify({ tree: [{ type: "blob", path: "class/a.json", sha: "c1", size: 5 }] }));
    if (mode === "folder") return new Response(JSON.stringify([{ type: "dir", name: "class", path: "class", sha: "t1" }]));
    return new Response(JSON.stringify({ type: "file", path: "names.json", sha: "x1", size: 10 }));
  }) as typeof fetch;
  const said: string[] = [];
  const message = async (url: string) => { try { await fetchLink(parseLink(url)!, null); return ""; } catch (e) { said.push((e as Error).message); return (e as Error).message; } };
  const FILE = "https://github.com/o/r/blob/main/names.json";
  try {
    assert.equal(await message(FILE), "", "the moved repository is read");
    const api = seen.filter((x) => x.url.startsWith("https://api.github.com/"));
    assert.deepEqual(api.map((x) => [x.auth !== null, x.redirect]), [[true, "manual"], [false, "follow"]]);
    mode = "moved-limit";
    assert.match(await message(FILE), /may have moved\. Paste its current link\./);
    mode = "folder";
    seen.length = 0;
    assert.equal(await message("https://github.com/o/r"), "");
    const trees = seen.filter((x) => x.url.includes("/git/trees/"));
    assert.ok(trees.length === 1 && trees.every((x) => x.auth === `Bearer ${TOKEN}` && x.redirect === "manual"));
    mode = "403";
    assert.match(await message(FILE), /refused this request with your token\..*under Add a source › GitHub link\.$/);
    mode = "pace";
    assert.match(await message(FILE), /Try again in a few minutes\./);
    mode = "down";
    assert.match(await message(FILE), /couldn't reach GitHub/);
    for (const status of [401, 403, 404, 418, 429, 502]) for (const limit of [false, true]) {
      const res = new Response("{}", { status, headers: limit ? { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1795181373" } : {} });
      for (const signed of [false, true]) said.push(failure(res, signed).message, failure(res, signed, "a.json").message);
    }
    assert.ok(said.every((m) => !m.includes(TOKEN) && !/github_pat_|Bearer/.test(m)), "no message holds the token");
    assert.ok(said.every((m) => !/\bbelow\b/.test(m)), "no message points at a place that moves");
  } finally {
    globalThis.fetch = real;
    g.localStorage = hadLs;
  }
});

test("D385: the token's field is outside the link's form, so no browser takes it for a sign-in", async () => {
  const html = await (await call(makeEnv(), "GET", "/sources")).text();
  const form = /<div class="way-link" hidden><form>([\s\S]*?)<\/form>/.exec(html);
  assert.ok(form && !form[1].includes("gh-token"), "not in the form");
  assert.match(html, /id="gh-token" type="password" autocomplete="one-time-code"/);
});

test("D247, D248: /sources is served with a CSP whose connect-src is the site and GitHub only", async () => {
  const env = makeEnv();
  const r = await call(env, "GET", "/sources");
  assert.equal(r.status, 200);
  const csp = r.headers.get("content-security-policy") ?? "";
  assert.match(csp, /connect-src 'self' https:\/\/api\.github\.com https:\/\/raw\.githubusercontent\.com;/);
  const html = await r.text();
  assert.match(html, /<script type="module" src="\/assets\/sources\.js"><\/script>/);
  assert.match(textOf(html), /Kept in this browser only, never uploaded\. Clearing site data removes them\./);
  assert.equal((await call(env, "POST", "/sources")).status, 405);
});

test("D160, D248: the sources code and page name, link and suggest no data source", () => {
  const files = ["../src/yours.ts", "../src/sourcesview.ts", "../src/sourcespage.ts", "../src/namerows.ts", "../src/presetrows.ts", "../../src/extract.ts",
    ...readdirSync(new URL("../src/client/", import.meta.url)).filter((f) => /^(sources|sync|github|sourcestore|summary)\.ts$/.test(f)).map((f) => `../src/client/${f}`)];
  for (const f of files) assert.ok(!/5e\s*tools|5etools/i.test(readFileSync(new URL(f, import.meta.url), "utf8")), f);
});

test("D268: a species variant is left out when its plain name is there", () => {
  const sp = { "Dragonborn|XPHB": { name: "Dragonborn", source: "XPHB" }, "Dragonborn (Black)|XPHB": { name: "Dragonborn (Black)", source: "XPHB" },
    "Elf (Drow)|PHB": { name: "Elf (Drow)", source: "PHB" }, "Vedalken (Kaladesh)|PSK": { name: "Vedalken (Kaladesh)", source: "PSK" } };
  assert.deepEqual(Object.keys(dropVariants(sp)), ["Dragonborn|XPHB", "Elf (Drow)|PHB", "Vedalken (Kaladesh)|PSK"]);
  assert.deepEqual(Object.keys(dropVariants(sp, ["Elf"])), ["Dragonborn|XPHB", "Vedalken (Kaladesh)|PSK"], "the SRD's Elf counts as the plain name");
});

test("D291: a kept species variant is a lineage of its base in the editor, not a species of its own", () => {
  const read = readText(JSON.stringify({ race: [{ name: "Elf", source: "MYHB" }, { name: "Elf (Moon)", source: "MYHB" },
    { name: "Elf (Sun)", source: "MYHB" }, { name: "Dwarf (Deep)", source: "MYHB" }, { name: "Vedalken (Kaladesh)", source: "MYHB" }] }));
  const t = keepTable(read, {}, N.FEAT_CATEGORIES);
  assert.ok(t.species?.["Elf (Moon)|MYHB"], "the table keeps the variant");
  const m = merge(N, [src(t)], NO_SWITCHES).names;
  assert.ok(!m.SPECIES.some((r) => /^(Elf|Dwarf) \(/.test(r[0])), "no variant of a known species is a species name");
  assert.ok(m.SPECIES.some((r) => r[0] === "Vedalken (Kaladesh)"), "a variant of no known species stays a species");
  assert.deepEqual(m.LINEAGES.filter((r) => r[0] === "Elf" && r[1] & (OWN_2014 | OWN_2024)).map((r) => r[4]), [["Moon", "Sun"]]);
  assert.deepEqual(m.LINEAGES.filter((r) => r[0] === "Dwarf" && r[1] & (OWN_2014 | OWN_2024)).map((r) => r[4]), [["Deep"]], "the SRD's Dwarf is its base");
  const off = merge(N, [], { ...NO_SWITCHES, offBooks: ["XPHB"] }).names;
  assert.ok(!off.LINEAGES.some((r) => r[1] & 2), "an off book takes its lineages with it");
});

test("D261, D269: a folder's files: .json at the top, or a path that names a kind; never descriptions", () => {
  for (const ok of ["spells.json", "class/class-wizard.json", "data/spells/spells-phb.json"]) assert.ok(folderFile(ok), ok);
  for (const no of ["readme.md", "fluff-spells.json", "bestiary/bestiary-mm.json", "class/fluff-class-wizard.json"]) assert.ok(!folderFile(no), no);
});
