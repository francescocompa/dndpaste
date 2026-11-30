// The committed SRD subset (data/srd/slots.json): what scripts/extract-slots.mjs lets into the public repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

interface Entity { name: string; source: string; srd?: boolean; subraceOf?: string; base?: boolean; mastery?: boolean; props?: Record<string, unknown> }
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const srd = JSON.parse(readFileSync(join(root, "data", "srd", "slots.json"), "utf8")) as Record<string, Record<string, Entity>>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = any;
const TABLES = ["classes", "subclasses", "species", "backgrounds", "feats", "optionalFeatures", "spells", "items", "magicVariants"];

test("D166: the subset holds entities from the SRD and Basic Rules books only", () => {
  const books = new Set(["PHB", "XPHB", "DMG", "XDMG", "MM", "XMM"]);
  for (const t of TABLES) for (const [k, e] of Object.entries(srd[t] ?? {})) assert.ok(books.has(e.source), `${t}: ${k} is not from an SRD or Basic Rules book`);
});

test("D166: a 2014 subrace takes its own SRD flag, not its parent race's", () => {
  const subraces = Object.values(srd.species ?? {}).filter((s) => s.subraceOf).map((s) => `${s.name}|${s.source}`).sort();
  assert.deepEqual(subraces, ["Dwarf (Hill)|PHB", "Dwarf (Mountain)|PHB", "Elf (High)|PHB", "Elf (Wood)|PHB", "Gnome (Rock)|PHB",
    "Halfling (Lightfoot)|PHB", "Halfling (Stout)|PHB", "Human (Variant)|PHB"]);
});

test("D165: only weapons with a mastery property carry the mastery marker", () => {
  const marked = Object.values(srd.items ?? {}).filter((i) => i.mastery);
  assert.ok(marked.length >= 30, "the 2024 weapons are marked");
  for (const i of marked) assert.ok(i.base && i.props?.weapon, `${i.name}|${i.source} is marked but is not a base weapon`);
  const at = (k: string) => srd.items?.[k];
  assert.equal(at("Longsword|XPHB")?.mastery, true);
  assert.equal(at("Longsword|PHB")?.mastery, undefined, "2014 weapons have no mastery property");
  assert.equal(at("Shield|XPHB")?.mastery, undefined);
  assert.equal(at("Shovel|XPHB")?.mastery, undefined);
});

test("D388: what the subset's entries name is in the subset, and meta cites published books only", () => {
  const t = srd as unknown as Record<string, Record<string, Record<string, unknown>>>;
  const all = (name: string) => Object.values(t[name] ?? {}) as J[];
  const classNames = new Set(all("classes").map((c) => c.name));
  const subRefs = new Set(all("subclasses").flatMap((s) => [`${s.name}|${s.className}`, `${s.shortName}|${s.className}`]));
  for (const s of all("spells")) {
    for (const c of s.classes ?? []) assert.ok(classNames.has(c), `${s.name}: class ${c}`);
    for (const r of s.subclasses ?? []) assert.ok(subRefs.has(r), `${s.name}: subclass ${r}`);
  }
  const books = new Set(["PHB", "XPHB", "DMG", "XDMG", "MM", "XMM"]);
  for (const c of all("classes")) for (const [n, f] of Object.entries((c.optionalClassFeatures ?? {}) as Record<string, J>)) assert.ok(books.has(f.source) && f.srd, `${c.name}: ${n}`);
  for (const name of TABLES) for (const [k, e] of Object.entries(t[name] ?? {})) if (e.copyOf) assert.ok(t[name]?.[e.copyOf as string], `${k} copies ${String(e.copyOf)}`);
  const published = new Set(JSON.parse(readFileSync(join(root, "scripts", "book-codes.json"), "utf8")) as string[]);
  const meta = (srd as unknown as { meta: { sources: string[]; sourceDates: Record<string, string>; settingSources: string[] } }).meta;
  for (const c of [...meta.sources, ...Object.keys(meta.sourceDates), ...meta.settingSources]) assert.ok(published.has(c), `meta cites ${c}`);
});
