// The slot extractor as a pure function (D246): data in, names and counts out, no text kept.
import { test } from "node:test";
import assert from "node:assert/strict";
import { extractSlots, mergeData, srdSubset } from "../src/extract.js";

const DESCRIPTION = "A long description that the extractor must never keep anywhere in its output.";

const files = [
  { book: [{ source: "MYHB", published: "2025-01-01", group: "supplement" }] },
  {
    class: [{
      name: "Gunslinger", source: "MYHB", srd: true, hd: { faces: 8 },
      classFeatures: ["Trick Shot|Gunslinger|MYHB|1", { classFeature: "Path|Gunslinger|MYHB|3", gainSubclassFeature: true }, "Ability Score Improvement|Gunslinger|MYHB|4"],
      spellcastingAbility: "wis", casterProgression: "1/2", cantripProgression: [2, 2, 2, 3],
      startingProficiencies: { skills: [{ choose: { from: ["athletics", "perception"], count: 2 } }] },
      entries: [DESCRIPTION],
    }],
    classFeature: [{ name: "Trick Shot", className: "Gunslinger", classSource: "MYHB", level: 1, source: "MYHB",
      entries: [DESCRIPTION, { type: "options", entries: [{ name: "Bank Shot", entries: [DESCRIPTION] }, { name: "Ricochet" }] }] }],
    subclass: [{ name: "Path of Smoke", shortName: "Smoke", className: "Gunslinger", classSource: "MYHB", source: "MYHB", subclassFeatures: [] }],
  },
  { spell: [{ name: "Ember Ward", source: "MYHB", level: 0, entries: [DESCRIPTION] }, { name: "Moonbeam Lance", source: "MYHB", level: 2 }] },
  // A second file about the same spell (fewer fields) and a spell → class map.
  { spell: [{ name: "Moonbeam Lance", source: "MYHB", extra: 1 }] },
  { myhb: { "moonbeam lance": { class: { MYHB: { Gunslinger: true } } } } },
  { feat: [{ name: "Lucky Streak", source: "MYHB", category: "O", ability: [{ choose: { from: ["str", "dex"] } }] }, { name: "Steady Hands", source: "MYHB", category: "G", ability: [{ dex: 1, max: 20 }] }] },
];

test("D246: extractSlots keeps names, counts and option lists, never text", () => {
  const t = extractSlots(mergeData(files), { generated: "2026-11-20" });
  assert.deepEqual(Object.keys(t.classes), ["Gunslinger|MYHB"]);
  const g = t.classes["Gunslinger|MYHB"];
  assert.equal(g.subclassLevel, 3);
  assert.deepEqual(g.asiLevels, [4]);
  assert.deepEqual(g.features["Trick Shot"], { level: 1, options: ["Bank Shot", "Ricochet"] });
  assert.equal(g.edition, "2024", "the book's date makes it a 2024 book");
  assert.deepEqual(g.skills.choose, { count: 2, from: ["athletics", "perception"] });
  assert.equal(t.spells["Moonbeam Lance|MYHB"].level, 2, "a second file's copy adds fields, never drops them");
  assert.deepEqual(t.spells["Moonbeam Lance|MYHB"].classes, ["Gunslinger"]);
  assert.equal(t.spells["Ember Ward|MYHB"].level, 0);
  assert.deepEqual(t.feats["Lucky Streak|MYHB"].abilityChoose, ["str", "dex"]);
  assert.equal("abilityFixed" in t.feats["Lucky Streak|MYHB"], false, "a feat with no fixed increase has no field");
  assert.deepEqual(t.feats["Steady Hands|MYHB"].abilityFixed, { dex: 1 }, "a fixed half feat keeps its abilities only (D340)");
  assert.deepEqual(t.meta.sources, ["MYHB"]);
  assert.ok(!JSON.stringify(t).includes("description"), "no text in the table");
});

test("D246: entries without a name and a source are skipped; the SRD subset keeps flagged ones", () => {
  const t = extractSlots(mergeData([{ spell: [{ name: "No Book" }, { source: "MYHB" }, { name: "Kept", source: "MYHB", srd: true }, { name: "Open", source: "PHB", srd: true }] }]), { generated: "2026-11-20" });
  assert.deepEqual(Object.keys(t.spells), ["Kept|MYHB", "Open|PHB"]);
  assert.equal(t.spells["Kept|MYHB"].edition, null, "an unknown book has no edition");
  assert.deepEqual(Object.keys(srdSubset(t).spells), ["Open|PHB"], "a flag on another book's entry doesn't count (D388)");
});

test("D388: the SRD subset names nothing from outside it", () => {
  const sub = (name: string, source: string, classSource: string, more: object = {}) => ({ name, shortName: name, className: "Mender", classSource, source, ...more });
  const data = mergeData([
    { book: [{ source: "XPHB", published: "2024-09-17", group: "core" }, { source: "TCE", published: "2020-11-17", group: "supplement" }, { source: "HB", published: "2026-01-01", group: "setting" }] },
    {
      class: [{ name: "Mender", source: "XPHB", srd52: true }, { name: "Tinker", source: "TCE" }, { name: "Mage", source: "HB" }, { name: "Mender", source: "HB" }],
      classFeature: [["Open Variant", "XPHB", { srd52: true }], ["Book Variant", "TCE", {}], ["Home Variant", "HB", {}]]
        .map(([name, source, flag]) => ({ name, source, className: "Mender", classSource: "XPHB", level: 2, isClassFeatureVariant: true, ...(flag as object) })),
      subclass: [sub("Open Path", "XPHB", "XPHB", { srd52: true }), sub("Home Path", "HB", "XPHB"),
        // A copy that keeps the flag of its SRD base, printed in another book.
        { ...sub("Borrowed Path", "HB", "XPHB"), _copy: { ...sub("Open Path", "XPHB", "XPHB"), _preserve: { srd52: true } } }],
      spell: [{ name: "Mend", source: "XPHB", srd52: true, level: 1 }, { name: "Patch", source: "XPHB", srd52: true, level: 1 }],
    },
    { xphb: {
      mend: { class: { XPHB: { Mender: true }, TCE: { Tinker: true }, HB: { Mage: true } },
        subclass: { XPHB: { Mender: { XPHB: { "Open Path": { name: "Open Path" } }, HB: { "Home Path": { name: "Home Path" } } } }, HB: { Mage: { HB: { Spark: { name: "Spark" } } } } } },
      // Only another book's class of the same name, and its subclass of the same name, list this one.
      patch: { class: { HB: { Mender: true } }, subclass: { HB: { Mender: { HB: { "Open Path": { name: "Open Path" } } } } } },
    } },
  ]);
  const full = extractSlots(data, { generated: "2026-11-30" });
  assert.deepEqual(full.spells["Mend|XPHB"].classes, ["Mender", "Tinker", "Mage"], "the full table keeps every list");
  const t = srdSubset(full, { books: ["XPHB", "TCE"] });
  assert.deepEqual(Object.keys(t.classes), ["Mender|XPHB"]);
  assert.deepEqual(Object.keys(t.classes["Mender|XPHB"].optionalClassFeatures), ["Open Variant"]);
  assert.deepEqual(Object.keys(t.subclasses), ["Open Path|Mender|XPHB|XPHB"]);
  assert.deepEqual(t.spells["Mend|XPHB"].classes, ["Mender"]);
  assert.deepEqual(t.spells["Mend|XPHB"].subclasses, ["Open Path|Mender"]);
  assert.deepEqual(t.spells["Patch|XPHB"].classes, []);
  assert.equal("subclasses" in t.spells["Patch|XPHB"], false);
  assert.deepEqual(t.meta.sources, ["TCE", "XPHB"], "a listed published book is still cited (D205)");
  assert.deepEqual(Object.keys(t.meta.sourceDates), ["TCE", "XPHB"]);
  assert.deepEqual(t.meta.settingSources, []);
  assert.ok(!/Home|Mage|Tinker|Spark|Borrowed|"HB"|\|HB/.test(JSON.stringify(t)), "no outside name or code anywhere");
  assert.equal(full.spells["Mend|XPHB"].classes.length, 3, "the full table is left as it was");
});

test("D365: a starting-equipment letter keeps what it holds, names and numbers only", () => {
  const data = mergeData([
    { item: [{ name: "Long Rifle", source: "MYHB" }, { name: "Bullets (10)", source: "MYHB" }] },
    { class: [{
      name: "Gunslinger", source: "MYHB", hd: { faces: 8 },
      startingEquipment: { defaultData: [{
        A: [{ item: "long rifle|myhb" }, { item: "bullets (10)|myhb", quantity: 3 }, { equipmentType: "toolArtisan" }, { special: "Spellbook" }, { special: DESCRIPTION }, { value: 450 }],
        B: [{ value: 7500 }],
      }], entries: [DESCRIPTION] },
    }] },
    { background: [{ name: "Drifter", source: "MYHB", startingEquipment: [{ A: [{ equipmentTypes: ["instrumentMusical", "setGaming"] }], B: [{ value: 5000 }] }] },
      { name: "Hermit", source: "MYHB", startingEquipment: [{ _: [{ item: "long rifle|myhb" }] }] }] },
  ]);
  const t = extractSlots(data, { generated: "2026-11-22" });
  assert.deepEqual(t.classes["Gunslinger|MYHB"].equipmentSets, {
    A: { items: [["Long Rifle", 1], ["Bullets (10)", 3], ["Artisan's Tools", 1], ["Spellbook", 1]], cp: 450 },
    B: { items: [], cp: 7500 },
  }, "a long special is prose, not a name: left out");
  assert.deepEqual(t.backgrounds["Drifter|MYHB"].equipmentSets, { A: { items: [["Musical Instrument or Gaming Set", 1]], cp: 0 }, B: { items: [], cp: 5000 } });
  assert.equal("equipmentSets" in t.backgrounds["Hermit|MYHB"], false, "no letters, no field");
  assert.ok(!JSON.stringify(t).includes(DESCRIPTION));
});

// D375: a copy (`_copy`) takes its base's fields, its own over them, then its `_mod`. A synthetic base and copy here;
// the real WoW Demon Hunter (a copy of Ranger|XPHB) too when the local mirror has it (never committed).
const BASE = {
  name: "Tracker", source: "MYHB", srd: true, hd: { faces: 10 }, edition: "one",
  classFeatures: ["Mark|Tracker|MYHB|1", "Weapon Mastery|Tracker|MYHB|1", { classFeature: "Path|Tracker|MYHB|3", gainSubclassFeature: true },
    "Ability Score Improvement|Tracker|MYHB|4", "Expertise|Tracker|MYHB|9"],
  spellcastingAbility: "wis", casterProgression: "1/2", preparedSpellsChange: "restLong", preparedSpellsProgression: [2, 3, 4],
  startingProficiencies: { skills: [{ choose: { from: ["athletics", "perception", "stealth"], count: 3 } }] },
  multiclassing: { proficienciesGained: { skills: [{ choose: { from: ["stealth"], count: 1 } }] } },
  startingEquipment: { defaultData: [{ A: [{ item: "longbow|xphb" }, { value: 700 }], B: [{ value: 15000 }] }] },
  featProgression: [{ name: "Fighting Style", category: ["FS"], progression: { 2: 1 } }],
  optionalfeatureProgression: [{ name: "Tricks", featureType: ["TR"], progression: [1, 2, 2] }],
};
const BASE_FEATURE = { name: "Mark", className: "Tracker", classSource: "MYHB", level: 1, source: "MYHB",
  entries: [DESCRIPTION, { type: "options", entries: [{ name: "Hunted" }, { name: "Haunted" }] }] };
const COPY = {
  name: "Stalker", source: "HB2", _copy: { name: "Tracker", source: "MYHB",
    _mod: { optionalfeatureProgression: { mode: "appendArr", items: { name: "Shadows", featureType: ["SH"], progression: [0, 1] } },
      classTableGroups: { mode: "replaceTxt", replace: "Tracker", with: "Stalker" } } },
  classFeatures: ["Mark|Tracker|MYHB|1", "Weapon Mastery|Tracker|MYHB|1", "Veil|Stalker|HB2|2", { classFeature: "Path|Stalker|HB2|3", gainSubclassFeature: true },
    "Ability Score Improvement|Tracker|MYHB|4"],
};

test("D375: a copy whose base is in the data takes the base's fields, its own and its _mod over them", () => {
  const t = extractSlots(mergeData([{ class: [BASE, COPY], classFeature: [BASE_FEATURE] }]), { generated: "2026-11-29" });
  const c = t.classes["Stalker|HB2"];
  assert.equal(c.hd, 10);
  assert.equal(c.edition, "2024", "the base's edition field");
  assert.equal(c.srd, false, "never the base's SRD flag");
  assert.equal(c.copyOf, "Tracker|MYHB");
  assert.equal(c.copyOpen, undefined);
  assert.equal(c.skills.choose.count, 3);
  assert.equal(c.multiclassSkills.choose.count, 1);
  assert.deepEqual(c.equipmentOptions, ["A", "B"]);
  assert.equal(c.casting.ability, "wis");
  assert.deepEqual(c.casting.prepared, [2, 3, 4]);
  assert.deepEqual(c.featProgression.FS.progression.slice(0, 3), [0, 1, 1]);
  assert.deepEqual(Object.keys(c.options), ["TR", "SH"], "_mod appendArr");
  assert.deepEqual(c.asiLevels, [4], "its own feature list, not the base's");
  assert.deepEqual(c.expertiseLevels, []);
  assert.equal(c.subclassLevel, 3);
  assert.equal(c.hasMastery, true);
  assert.deepEqual(c.features.Mark, { level: 1, options: ["Hunted", "Haunted"] }, "a base feature it lists, read under the base class");
  assert.ok(!JSON.stringify(t).includes(DESCRIPTION));
});

test("D375: a copy whose base is missing stays open; fillCopies completes it from another table", async () => {
  const { fillCopies } = await import("../src/extract.js");
  const open = extractSlots(mergeData([{ class: [COPY] }]), { generated: "2026-11-29" });
  const o = open.classes["Stalker|HB2"];
  assert.equal(o.copyOpen, true);
  assert.equal(o.hd, undefined, "a field its own data doesn't give is left for the base");
  assert.deepEqual(o.asiLevels, [4], "its own feature list");
  assert.deepEqual(o.inherits, ["Mark", "Weapon Mastery", "Ability Score Improvement"]);
  const base = extractSlots(mergeData([{ class: [BASE], classFeature: [BASE_FEATURE] }]), { generated: "2026-11-29" });
  const c = fillCopies(open, [base]).classes["Stalker|HB2"];
  assert.equal(c.hd, 10);
  assert.equal(c.casting.ability, "wis");
  assert.equal(c.skills.choose.count, 3);
  assert.deepEqual(c.asiLevels, [4]);
  assert.deepEqual(c.expertiseLevels, [], "its own list wins over the base's");
  assert.deepEqual(c.features, { Mark: { level: 1, options: ["Hunted", "Haunted"] } }, "the base's features it lists");
  assert.equal(c.srd, false);
  assert.equal(c.copyOpen, undefined);
  assert.equal(c.inherits, undefined);
  assert.equal(c.copyOf, "Tracker|MYHB");
  assert.deepEqual(fillCopies(open, []).classes["Stalker|HB2"], o, "no base: unchanged");
});

test("D375: copies of other kinds, a chain and a loop", () => {
  const t = extractSlots(mergeData([{
    background: [{ name: "Sailor", source: "MYHB", skillProficiencies: [{ athletics: true }], feats: [{ "tough|xphb": true }] },
      { name: "Pirate", source: "HB2", _copy: { name: "Sailor", source: "MYHB" }, toolProficiencies: [{ "navigator's tools": true }] }],
    feat: [{ name: "Grit", source: "MYHB", category: "G", repeatable: true },
      { name: "Grit II", source: "HB2", _copy: { name: "Grit", source: "MYHB" } },
      { name: "Grit III", source: "HB2", _copy: { name: "Grit II", source: "HB2" } },
      { name: "Loop", source: "HB2", _copy: { name: "Loop", source: "HB2" } }],
    race: [{ name: "Kin", source: "MYHB", size: ["M"], skillProficiencies: [{ perception: true }] },
      { name: "Far Kin", source: "HB2", _copy: { name: "Kin", source: "MYHB", _mod: { size: { mode: "appendArr", items: "S" } } } }],
    subclass: [{ name: "Smoke", shortName: "Smoke", className: "Gunslinger", classSource: "MYHB", source: "MYHB", spellcastingAbility: "int" },
      { name: "Ash", shortName: "Ash", className: "Gunslinger", classSource: "MYHB", source: "HB2",
        _copy: { name: "Smoke", shortName: "Smoke", className: "Gunslinger", classSource: "MYHB", source: "MYHB" } }],
  }]), { generated: "2026-11-29" });
  assert.equal(t.backgrounds["Pirate|HB2"].skills.fixed[0], "athletics");
  assert.equal(t.backgrounds["Pirate|HB2"].tools.fixed[0], "navigator's tools");
  assert.deepEqual(t.backgrounds["Pirate|HB2"].feats, ["tough"]);
  assert.equal(t.feats["Grit III|HB2"].category, "G", "a chain resolves from its root");
  assert.equal(t.feats["Grit III|HB2"].copyOf, "Grit II|HB2");
  assert.equal(t.feats["Loop|HB2"].copyOpen, true, "a loop stays open, and ends");
  assert.deepEqual(t.species["Far Kin|HB2"].size, ["M", "S"]);
  assert.equal(t.subclasses["Ash|Gunslinger|MYHB|HB2"].casting.ability, "int");
  assert.equal(t.subclasses["Ash|Gunslinger|MYHB|HB2"].copyOf, "Smoke|Gunslinger|MYHB|MYHB");
});

const MIRROR = `${process.env.HOME}/Documents/D&D/5etool_mirror/5etools-src-main/data/class`;
test("D375: the WoW Demon Hunter, a copy of Ranger|XPHB, with and without the Ranger in the data", async (t) => {
  const { existsSync, readFileSync } = await import("node:fs");
  if (!existsSync(`${MIRROR}/class-demonhunter.json`)) { t.skip("no local mirror"); return; }
  const { fillCopies } = await import("../src/extract.js");
  const load = (f: string) => JSON.parse(readFileSync(`${MIRROR}/${f}`, "utf8"));
  const dh = load("class-demonhunter.json");
  const both = extractSlots(mergeData([load("class-ranger.json"), dh]), { generated: "2026-11-29" });
  const alone = fillCopies(extractSlots(mergeData([dh]), { generated: "2026-11-29" }), [both]);
  for (const c of [both.classes["Demon Hunter|WoW"], alone.classes["Demon Hunter|WoW"]]) {
    assert.equal(c.hd, 10);
    assert.equal(c.edition, "2024");
    assert.equal(c.skills.choose.count, 3);
    assert.equal(c.multiclassSkills.choose.count, 1);
    assert.deepEqual(c.equipmentOptions, ["A", "B"]);
    assert.equal(c.casting.ability, "wis");
    assert.equal(c.casting.prepared.length, 20);
    assert.ok(c.featProgression["FS/FS:R"] || Object.keys(c.featProgression).some((k) => k.startsWith("FS")), "the Fighting Style feat at 2");
    assert.equal(c.subclassLevel, 3);
    assert.deepEqual(c.asiLevels, [4, 8, 12, 16]);
    assert.deepEqual(c.expertiseLevels, [9]);
    assert.equal(c.hasMastery, true);
    assert.equal(c.copyOf, "Ranger|XPHB");
  }
});
