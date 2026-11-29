// T10.3 (D374): classes from your own sources in Start a build, both pickers, laid out from their table like a
// bundled class. A made-up class here; the real Demon Hunter (`WoW`) too when the local mirror has it (never committed).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import * as N from "../src/names.gen.ts";
import { keepTable, merge, readText, NO_SWITCHES } from "../src/yours.ts";
import type { SourceRec } from "../src/yours.ts";
import { useYourPresets } from "../src/ghost.ts";
import { cleanRows, ownChoices, ownValue, presetFor, presetText } from "../src/preset.ts";
import { presetRows, starterHtml } from "../src/client/starter.ts";

const rec = (json: unknown): SourceRec => ({
  id: "t", name: "mine.json", type: "file", on: true, added: "2026-11-29T00:00:00Z", files: 1,
  table: keepTable(readText(JSON.stringify(json)), {}, N.FEAT_CATEGORIES),
} as SourceRec);
const WARDEN = {
  class: [
    { name: "Spell Warden", source: "MYHB", hd: { number: 1, faces: 8 }, subclassTitle: "Order",
      classFeatures: ["Ward|Spell Warden|MYHB|1", { classFeature: "Warden Order|Spell Warden|MYHB|3", gainSubclassFeature: true }, "Ability Score Improvement|Spell Warden|MYHB|4"] },
    { name: "Drifter", source: "MYHB" },
    { name: "Bad / Name", source: "MYHB" },
  ],
};
const use = (m: ReturnType<typeof merge>) => { useYourPresets(m.presets, m.species); test.after(() => useYourPresets([], [])); };

test("D374: merge lists every class of yours, a thin one too", () => {
  const m = merge(N, [rec(WARDEN)], NO_SWITCHES);
  const names = m.classes.map((c) => `${c.name}|${c.source}`);
  assert.ok(names.includes("Spell Warden|MYHB"));
  assert.ok(names.includes("Drifter|MYHB"), "a class with no table stays a choice");
  assert.ok(!m.presets.some((p) => p.name === "Drifter"), "but has no preset (`real`)");
});

test("D374: the pickers list yours under their own heading, top row and Add a class alike", () => {
  const m = merge(N, [rec(WARDEN)], NO_SWITCHES);
  const mine = ownChoices(m.classes);
  assert.deepEqual(mine.map((c) => c.value), ["Drifter|MYHB", "Spell Warden|MYHB"], "a name that could break the Classes line is left out");
  assert.equal(ownValue({ name: "Fighter", source: "XPHB" }), "Fighter|XPHB");
  assert.deepEqual(ownChoices([{ name: "Fighter", source: "XPHB" }]), [], "a bundled class's own printing is listed once, as bundled");
  const html = starterHtml("2024", [{ cls: "Spell Warden|MYHB", name: "", levels: 3 }, { cls: "", name: "", levels: 1 }], "custom", m.classes);
  const groups = html.match(/<optgroup label="From your sources">/g) ?? [];
  assert.equal(groups.length, 2, "both rows' pickers");
  assert.match(html, /<option value="Spell Warden\|MYHB" selected>Spell Warden \(MYHB\)<\/option>/);
  assert.doesNotMatch(starterHtml("2024", [{ cls: "", name: "", levels: 1 }]), /optgroup/, "no heading without sources");
  // A class picked from a source since removed stays the row's pick.
  assert.match(starterHtml("2024", [{ cls: "Spell Warden|MYHB", name: "", levels: 1 }]), /<option value="Spell Warden\|MYHB" selected>Spell Warden \(MYHB\)/);
});

test("D374: a class of yours is laid out from its table, under its own header", () => {
  const m = merge(N, [rec(WARDEN)], NO_SWITCHES);
  use(m);
  assert.ok(presetFor("Spell Warden|MYHB", "2024"), "its table");
  assert.equal(presetFor("Spell Warden", "2024"), undefined, "a bare name is a bundled class only");
  assert.deepEqual(cleanRows([{ cls: "Spell Warden|MYHB", levels: 4 }]), [{ cls: "Spell Warden|MYHB", levels: 4 }]);
  const text = presetText("2024", presetRows([{ cls: "Spell Warden|MYHB", name: "", levels: 4 }, { cls: "Drifter|MYHB", name: "", levels: 1 }]));
  assert.match(text, /^Classes: Spell Warden\|MYHB 4 \/ Drifter\|MYHB 1$/m);
  assert.match(text, /^L3 Spell Warden\|MYHB\nSubclass:$/m);
  assert.match(text, /^L4 Spell Warden\|MYHB\nFeat:$/m);
  assert.ok(text.endsWith("\nL5 Drifter|MYHB\n"), "a thin class sets its levels and owes nothing here: a bare header at the class change (D49)");
});

const WOW = join(homedir(), "Documents/D&D/5etool_mirror/5etools-src-main/data/class/class-demonhunter.json");
test("D374: the Demon Hunter of the WoW homebrew file", { skip: !existsSync(WOW) && "no local mirror" }, () => {
  const t = keepTable(readText(readFileSync(WOW, "utf8")), {}, N.FEAT_CATEGORIES);
  const m = merge(N, [{ ...rec({}), table: t }], NO_SWITCHES);
  use(m);
  assert.deepEqual(ownChoices(m.classes).map((c) => c.value), ["Demon Hunter|WoW"]);
  const text = presetText("2024", [{ cls: "Demon Hunter|WoW", levels: 4 }]);
  assert.match(text, /^L1 Demon Hunter\|WoW$/m);
  assert.match(text, /^L3 Demon Hunter\|WoW\nSubclass:$/m);
  assert.match(text, /^L4 Demon Hunter\|WoW\nFeat:$/m);
});
