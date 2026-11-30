// T10.3 (b)+(c), D375–D377: a class of yours that copies another (`_copy`) is laid out and counted from the base's
// table, and the level-up keeps its book. A made-up copy of the bundled Ranger|XPHB here (always runs); the real Demon
// Hunter (`WoW`, a copy of Ranger|XPHB) too when the local mirror has it (never committed).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import * as N from "../src/names.gen.ts";
import { keepTable, merge, readText, NO_SWITCHES } from "../src/yours.ts";
import type { SourceRec } from "../src/yours.ts";
import { ghostCounts as ghosts, isWholeList, tableFor, useYourPresets } from "../src/ghost.ts";
import { presetFor, presetText } from "../src/preset.ts";
import { classRef, lensOffer, levelUp } from "../src/levelup.ts";
import { parse } from "../../src/dndpaste.ts";

const rec = (json: unknown, id = "t"): SourceRec => ({
  id, name: "mine.json", type: "file", on: true, added: "2026-11-29T00:00:00Z", files: 1,
  table: keepTable(readText(JSON.stringify(json)), {}, N.FEAT_CATEGORIES),
} as SourceRec);
const use = (m: ReturnType<typeof merge>) => useYourPresets(m.presets, m.species);
test.afterEach(() => useYourPresets([], []));

// A reskin of the bundled 2024 Ranger, as homebrew files write one: its own features where it differs, the base's
// elsewhere, and nothing else of its own.
const SHADE = {
  class: [{
    name: "Shade Hunter", source: "MYHB", _copy: { name: "Ranger", source: "XPHB", _mod: { classTableGroups: { mode: "replaceTxt", replace: "Ranger", with: "Shade Hunter" } } },
    classFeatures: ["Spellcasting|Shade Hunter|MYHB|1", "Favored Enemy|Ranger|XPHB|1", "Weapon Mastery|Ranger|XPHB|1", "Deft Explorer|Shade Hunter|MYHB|2",
      "Fighting Style|Shade Hunter|MYHB|2", { classFeature: "Shade Hunter Subclass|Shade Hunter|MYHB|3", gainSubclassFeature: true },
      "Ability Score Improvement|Ranger|XPHB|4", "Extra Attack|Ranger|XPHB|5", "Ability Score Improvement|Ranger|XPHB|8", "Expertise|Ranger|XPHB|9",
      "Ability Score Improvement|Ranger|XPHB|12", "Ability Score Improvement|Ranger|XPHB|16", "Epic Boon|Ranger|XPHB|19"],
  }],
};
const RANGER = () => presetFor("Ranger", "2024")!;

test("D375: a copy of a bundled class takes the bundled class's table: same keys and counts as the base", () => {
  use(merge(N, [rec(SHADE)], NO_SWITCHES));
  const p = tableFor({ name: "Shade Hunter", source: "MYHB" }, "2024");
  assert.ok(p, "it has a table (it had none of its own data)");
  assert.equal(p.copyOf, "Ranger|XPHB");
  assert.deepEqual(p.first, RANGER().first, "Skills and Gear at level 1");
  assert.deepEqual(p.multi, RANGER().multi);
  assert.deepEqual(p.skills, RANGER().skills);
  assert.deepEqual(p.owes, RANGER().owes);
  assert.deepEqual(p.counted, RANGER().counted, "Masteries and Prepared are counted (the supplement's Ranger count)");
  assert.deepEqual(p.counts, RANGER().counts);
  assert.ok(isWholeList(p), "it prepares from its whole list, as its base");
});

test("D375: its level blocks, laid out by Start a build, owe the base's keys", () => {
  use(merge(N, [rec(SHADE)], NO_SWITCHES));
  const text = presetText("2024", [{ cls: "Shade Hunter|MYHB", levels: 9 }]);
  assert.match(text, /^L1 Shade Hunter\|MYHB\nSkills:\nMasteries:\nPrepared:\nGear:$/m);
  assert.match(text, /^L2 Shade Hunter\|MYHB\nFeat \(Fighting Style\):\nPrepared:$/m);
  assert.match(text, /^L3 Shade Hunter\|MYHB\nSubclass:\nPrepared:$/m);
  assert.match(text, /^L9 Shade Hunter\|MYHB\nExpertise:\nPrepared:$/m);
  // Ghost counts: Masteries 2 and Prepared 2 at level 1, 3 skills.
  const g = ghosts(parse(text), text);
  const at = (key: string, n: number) => g.find((x) => x.n === n && text.split("\n")[x.line - 1].startsWith(key))?.of;
  assert.equal(at("Skills", 1), 3);
  assert.equal(at("Masteries", 1), 2);
  assert.equal(at("Prepared", 1), 2);
  assert.equal(at("Prepared", 2), 3);
  assert.equal(at("Expertise", 9), 2);
});

test("D375: a base in another of your sources comes before the bundled one", () => {
  const base = { class: [{ name: "Ranger", source: "XPHB", hd: { faces: 12 }, classFeatures: ["Ability Score Improvement|Ranger|XPHB|6"] }] };
  const m = merge(N, [rec(SHADE), rec(base, "u")], NO_SWITCHES);
  use(m);
  // That Ranger has no skills, gear or casting: neither has the copy.
  const p = tableFor({ name: "Shade Hunter", source: "MYHB" }, "2024")!;
  assert.deepEqual(p.first, []);
  assert.ok(!p.counted.includes("Prepared"));
});

test("D376: the level-up keeps a class's book and owes its table's keys", () => {
  use(merge(N, [rec(SHADE)], NO_SWITCHES));
  const t = presetText("2024", [{ cls: "Shade Hunter|MYHB", levels: 1 }]);
  const up = levelUp(t, "Shade Hunter|MYHB");
  assert.ok(up);
  assert.match(up.text, /^Classes: Shade Hunter\|MYHB 2$/m);
  assert.match(up.text, /\nL2 Shade Hunter\|MYHB\nFeat \(Fighting Style\):\nPrepared:\n$/);
  assert.deepEqual(lensOffer(t)?.classes, [{ ref: "Shade Hunter|MYHB", name: "Shade Hunter", level: 2 }]);
  // A bare name of yours is written with its book, never the edition's (`|XPHB`).
  const bare = "Rules: 2024\nClasses: Fighter 1\n\nL1 Fighter|XPHB\n";
  assert.equal(classRef(bare, "Shade Hunter"), "Shade Hunter|MYHB");
  assert.match(levelUp(bare, "Shade Hunter")?.text ?? "", /^Classes: Fighter 1 \/ Shade Hunter\|MYHB 1$/m);
  // `Classes:` without the book: the header's book (a bundled class stays as Classes: writes it).
  const hb = "Rules: 2024\nClasses: Shade Hunter 1\n\nL1 Shade Hunter|MYHB\n";
  assert.equal(classRef(hb, "Shade Hunter"), "Shade Hunter|MYHB");
  assert.match(levelUp(hb, "Shade Hunter")?.text ?? "", /\nL2 Shade Hunter\|MYHB\nFeat \(Fighting Style\):/);
});

test("D376, D377: a class of yours that shares a bundled class's name is its own class", () => {
  const pal = { class: [{ name: "Paladin", source: "MYHB", _copy: { name: "Ranger", source: "XPHB" } }] };
  use(merge(N, [rec(pal)], NO_SWITCHES));
  const t = "Rules: 2024\nClasses: Paladin|XPHB 1 / Paladin|MYHB 1\n\nL1 Paladin|XPHB\n\nL2 Paladin|MYHB\n";
  const up = levelUp(t, "Paladin|MYHB");
  assert.ok(up);
  assert.match(up.text, /^Classes: Paladin\|XPHB 1 \/ Paladin\|MYHB 2$/m, "not the other Paladin's run");
  assert.match(up.text, /\nL3 Paladin\|MYHB\nFeat \(Fighting Style\):\nPrepared:\n$/, "the copy's table (a Ranger's), not the bundled Paladin's");
  assert.deepEqual(lensOffer(t)?.classes.map((c) => c.name), ["Paladin (XPHB)", "Paladin (MYHB)"], "the lens says which");
});

const WOW = join(homedir(), "Documents/D&D/5etool_mirror/5etools-src-main/data/class/class-demonhunter.json");
test("D375: the Demon Hunter of the WoW homebrew file, alone, is laid out and counted as Ranger|XPHB", { skip: !existsSync(WOW) && "no local mirror" }, () => {
  const t = keepTable(readText(readFileSync(WOW, "utf8")), {}, N.FEAT_CATEGORIES);
  assert.equal(t.classes["Demon Hunter|WoW"].copyOpen, true, "its file alone doesn't have Ranger|XPHB");
  use(merge(N, [{ ...rec({}), table: t }], NO_SWITCHES));
  const p = tableFor({ name: "Demon Hunter", source: "WoW" }, "2024")!;
  assert.ok(p);
  assert.deepEqual([p.first, p.owes, p.counted, p.counts], [RANGER().first, RANGER().owes, RANGER().counted, RANGER().counts]);
  const text = presetText("2024", [{ cls: "Demon Hunter|WoW", levels: 3 }]);
  assert.match(text, /^L1 Demon Hunter\|WoW\nSkills:\nMasteries:\nPrepared:\nGear:$/m);
  assert.match(text, /^L2 Demon Hunter\|WoW\nFeat \(Fighting Style\):\nPrepared:$/m);
  assert.match(text, /^L3 Demon Hunter\|WoW\nSubclass:\nPrepared:$/m);
  const up = levelUp(text, "Demon Hunter|WoW");
  assert.match(up?.text ?? "", /\nL4 Demon Hunter\|WoW\nFeat:\nPrepared:\n$/);
});
