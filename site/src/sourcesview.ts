/**
 * The /sources list (D252–D256, D266, D380–D383), as HTML from the page's state: nested by the Group by chips that are on
 * (Book, Source, Kind, in their order), filtered by the search, and the empty state. Pure, so node tests can read it; client/sources.ts wires it. Titles, codes and counts
 * come from the visitor's own data and the site's book list only (D257): nothing here names a data source.
 */
import { allCodes } from "./codelist.ts";
import type { Book } from "./books.ts";
import { parseLink } from "./client/github.ts";
import { esc, icon } from "./render.ts";
import { BUILTIN_BOOKS, KINDS, bookKinds, counts, normal, offKey, offKeys, offTest } from "./yours.ts";
import type { Kind, SourceRec, Switches } from "./yours.ts";

/** D380: the three ways to group, each on or off, nested in this order; all off is a flat list. */
export type Dim = "book" | "source" | "kind";
export interface Group { dim: Dim; on: boolean }
export const DEFAULT_GROUPS: readonly Group[] = [{ dim: "book", on: true }, { dim: "source", on: false }, { dim: "kind", on: false }];
/** D383: the search's tag chips. */
export const TAGS = ["Core", "Official", "Homebrew", "Setting", "UA"] as const;
export type Tag = (typeof TAGS)[number];
export interface View {
  sources: readonly SourceRec[];
  sw: Switches;
  groups: readonly Group[];
  /** D383: the search: words matched against a book's title and code, and tag chips (any of them). */
  query: string;
  tags: ReadonlySet<Tag>;
  /** The SRD names per book and kind (yours.ts `builtinBookKinds`); null while they load. */
  builtin: ReadonlyMap<string, ReadonlyMap<Kind, number>> | null;
  /** Total SRD names. */
  builtinNames: number;
  /** Rows the visitor opened or folded, against their default (`isOpen`). */
  flips: ReadonlySet<string>;
  /** Sources being checked now. */
  busy: ReadonlySet<string>;
  /** The source whose Remove asks to be confirmed. */
  confirm: string | null;
  now: Date;
}

/** The stored order (`dndpaste.sources.group`, `book,-source,-kind`), else the one before D380 (`lens`, `split`). */
export function readGroups(stored: string | null, lens: string | null = null, split: string | null = null): Group[] {
  const dims = new Set<Dim>(["book", "source", "kind"]);
  const got = (stored ?? "").split(",").map((x) => ({ dim: x.replace(/^-/, "") as Dim, on: !x.startsWith("-") })).filter((g) => dims.has(g.dim));
  if (got.length === 3 && new Set(got.map((g) => g.dim)).size === 3) return got;
  const order: Dim[] = lens === "source" ? (split === "1" ? ["source", "kind", "book"] : ["source", "book", "kind"]) : (split === "1" ? ["book", "kind", "source"] : ["book", "source", "kind"]);
  return order.map((dim, i) => ({ dim, on: i === 0 || (i === 1 && split === "1") }));
}
export const groupsKey = (g: readonly Group[]): string => g.map((x) => `${x.on ? "" : "-"}${x.dim}`).join(",");

/** Book categories, in this order (D253): the site's book types, then codes the site doesn't list. */
export const CATEGORIES: readonly string[] = ["Core", "Supplement", "Setting", "Adventure", "Extra", "Unearthed Arcana", "Homebrew", "Other books"];

const n = (x: number) => x.toLocaleString("en-US");
const plural = (k: number, one: string, many = `${one}s`) => `${n(k)} ${k === 1 ? one : many}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** `today 10:15`, else `18 Nov` (with the year when it isn't this year). */
export function when(iso: string | null | undefined, now: Date, time = true): string {
  const d = new Date(iso ?? "");
  if (Number.isNaN(d.getTime())) return "";
  const same = d.toDateString() === now.toDateString();
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  if (same) return time ? `today ${hm}` : "today";
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() === now.getFullYear() ? "" : ` ${d.getFullYear()}`}`;
}

let byCode: Map<string, Book> | null = null;
export function bookOf(code: string): Book | undefined {
  byCode ??= new Map(allCodes().map((b) => [b.code.toLowerCase(), b]));
  return byCode.get(code.toLowerCase());
}

const sw = (attrs: string, on: boolean | "mixed", label: string) =>
  `<button type="button" class="tgb" role="switch" aria-checked="${on}" aria-label="${esc(label)}" ${attrs}><span class="tog${on === true ? " on" : on === "mixed" ? " on mix" : ""}" aria-hidden="true"></span></button>`;

const kindLabel = (k: Kind) => KINDS.find((x) => x.kind === k)?.label ?? k;
const lower = (k: Kind) => kindLabel(k).toLowerCase();
const DIM_LABEL: Record<Dim, string> = { book: "Book", source: "Source", kind: "Kind" };

// ---- the Homebrew tag (D382) ----

/** A GitHub link to a homebrew repository: the repository's name says so. */
export const homebrewLink = (url: string | undefined): boolean => {
  const l = url ? parseLink(url) : null;
  return !!l && /homebrew|(^|[-_.])brew([-_.]|$)/i.test(l.repo);
};
export interface Tagger {
  /** Tagged Homebrew when added: a code the site's book list doesn't know, a Homebrew book, or a homebrew repository's. */
  auto(code: string): boolean;
  isHb(code: string): boolean;
  /** The book shows a Homebrew switch: it isn't one of the site's own official books, or it was switched. */
  can(code: string): boolean;
  category(code: string): string;
  tags(code: string): Tag[];
}
export function tagger(sources: readonly SourceRec[], sw: Switches): Tagger {
  const fromLink = new Set<string>();
  for (const s of sources) if (s.type === "link" && homebrewLink(s.link?.url)) for (const code of counts(s.table).books.keys()) fromLink.add(code);
  const hb = new Set(sw.hb ?? []), not = new Set(sw.notHb ?? []);
  const official = (c: string) => { const t = bookOf(c)?.type; return t && t !== "Homebrew" ? t : null; };
  const auto = (c: string) => !official(c) || fromLink.has(c);
  const isHb = (c: string) => (hb.has(c) ? true : not.has(c) ? false : auto(c));
  return {
    auto, isHb,
    can: (c) => auto(c) || hb.has(c) || not.has(c),
    category: (c) => (isHb(c) ? "Homebrew" : official(c) ?? "Other books"),
    tags: (c) => {
      if (isHb(c)) return ["Homebrew"];
      const t = official(c);
      if (!t) return [];
      const out: Tag[] = [];
      if (t === "Core") out.push("Core");
      if (t !== "Unearthed Arcana") out.push("Official");
      if (t === "Setting") out.push("Setting");
      if (t === "Unearthed Arcana") out.push("UA");
      return out;
    },
  };
}
/** A book's Homebrew switch flipped; only a choice unlike the tag given when it was added is kept. */
export function toggleHomebrew(v: View, code: string): Switches {
  const t = tagger(v.sources, v.sw);
  const next = !t.isHb(code);
  const hb = new Set(v.sw.hb ?? []), not = new Set(v.sw.notHb ?? []);
  hb.delete(code); not.delete(code);
  if (next !== t.auto(code)) (next ? hb : not).add(code);
  return { ...v.sw, hb: [...hb].sort(), notHb: [...not].sort() };
}

// ---- what the list counts: one atom per source, book and kind (D380) ----

interface Atom { s: string; b: string; k: Kind; n: number; on: boolean }
interface World { v: View; atoms: Atom[]; replaced: Map<string, Kind[]>; builtKinds: Map<string, Kind[]>; tag: Tagger }
/** The sources that are on, and the SRD names your names don't stand in for (D255), each split by book and kind. */
function world(v: View): World {
  const isOff = offTest(v.sw);
  const atoms: Atom[] = [];
  for (const s of v.sources) if (s.on) for (const [b, m] of bookKinds([s.table])) for (const [k, n] of m) atoms.push({ s: s.id, b, k, n, on: !isOff(s.id, b, k) });
  const cov = new Set(atoms.filter((a) => a.on).map((a) => `${a.b}|${a.k}`));
  const replaced = new Map<string, Kind[]>(), builtKinds = new Map<string, Kind[]>();
  if (v.sw.builtin && v.builtin) for (const [b, m] of v.builtin) {
    builtKinds.set(b, [...m.keys()]);
    for (const [k, n] of m) {
      if (cov.has(`${b}|${k}`)) replaced.set(b, [...(replaced.get(b) ?? []), k]);
      else atoms.push({ s: "srd", b, k, n, on: !isOff("srd", b, k) });
    }
  }
  return { v, atoms, replaced, builtKinds, tag: tagger(v.sources, v.sw) };
}

/** D383: a search or a tag chip is on. */
export const filtering = (v: View): boolean => !!v.query.trim() || v.tags.size > 0;
const words = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Each word of the search is in the book's code or title, and the book has one of the chosen tags. */
function matcher(w: World): (b: string) => boolean {
  const q = words(w.v.query).split(" ").filter(Boolean);
  return (b) => (!q.length || q.every((x) => words(`${b} ${bookOf(b)?.title ?? ""}`).includes(x))) &&
    (!w.v.tags.size || w.tag.tags(b).some((t) => w.v.tags.has(t)));
}

// ---- the tree (D380) ----

/** What a row covers: a source, a book and a kind, each one or any. */
export interface Con { s?: string; b?: string; k?: string }
interface Node { id: string; type: "cat" | "book" | "source" | "kind" | "atom"; key: string; atoms: Atom[]; con: Con; targets: Con[]; children: Node[]; depth: number }

const byDate = (a: string, b: string) => {
  const da = bookOf(a)?.date ?? "", db = bookOf(b)?.date ?? "";
  // Newest first, as the frames show the core books (2024 before 2014), then by code.
  return da === db ? a.localeCompare(b) : da < db ? 1 : -1;
};
const uniq = <T,>(xs: readonly T[]) => [...new Set(xs)];

function nest(w: World, atoms: Atom[], dims: readonly Dim[], con: Con, depth: number, path: string): Node[] {
  const [d, ...rest] = dims;
  if (!d) return [];
  const node = (type: Node["type"], key: string, as: Atom[], c: Con, at = depth, base = path): Node => {
    const id = `${base}/${type[0]}:${key}`;
    return { id, type, key, atoms: as, con: c, targets: [c], depth: at, children: nest(w, as, rest, c, at + 1, id) };
  };
  if (d === "book") {
    return CATEGORIES.map((cat) => {
      const as = atoms.filter((a) => w.tag.category(a.b) === cat);
      const books = uniq(as.map((a) => a.b)).sort(byDate);
      const id = `${path}/c:${cat}`;
      return { id, type: "cat" as const, key: cat, atoms: as, con, targets: books.map((b) => ({ ...con, b })), depth,
        children: books.map((b) => node("book", b, as.filter((a) => a.b === b), { ...con, b }, depth + 1, id)) };
    }).filter((n) => n.atoms.length);
  }
  if (d === "source") {
    // At the top every source has its row, off ones too (their switch is the source's own); below, only those with names.
    const ids = [...w.v.sources.map((s) => s.id), "srd"];
    return ids.map((s) => node("source", s, atoms.filter((a) => a.s === s), { ...con, s }))
      .filter((n) => n.atoms.length || (depth === 0 && !filtering(w.v)));
  }
  return KINDS.map((k) => node("kind", k.kind, atoms.filter((a) => a.k === k.kind), { ...con, k: k.kind })).filter((n) => n.atoms.length);
}

/** The list as rows: nested by the chips that are on, in their order; all off, one row per source, book and kind. */
function tree(w: World): Node[] {
  const match = matcher(w);
  const atoms = w.atoms.filter((a) => match(a.b));
  const dims = w.v.groups.filter((g) => g.on).map((g) => g.dim);
  if (dims.length) return nest(w, atoms, dims, {}, 0, "");
  const order = new Map(w.v.sources.map((s, i) => [s.id, i]));
  const ki = (k: Kind) => KINDS.findIndex((x) => x.kind === k);
  return [...atoms].sort((a, b) => byDate(a.b, b.b) || ki(a.k) - ki(b.k) || (order.get(a.s) ?? 1e9) - (order.get(b.s) ?? 1e9))
    .map((a) => { const con = { s: a.s, b: a.b, k: a.k }; return { id: `/a:${a.s}|${a.b}|${a.k}`, type: "atom" as const, key: a.b, atoms: [a], con, targets: [con], children: [], depth: 0 }; });
}

const stateOf = (as: readonly Atom[]): "on" | "off" | "mix" => {
  const on = as.filter((a) => a.on).length;
  return on === as.length ? "on" : on === 0 ? "off" : "mix";
};
const namesIn = (as: readonly Atom[]) => as.reduce((a, x) => a + x.n, 0);
/** A row opened or folded against its default; while searching, apart from the plain list (all open then). */
export const flipKey = (v: View, id: string): string => `${filtering(v) ? "?" : ""}${id}`;
const isOpen = (v: View, n: Node) => (n.type !== "cat" || filtering(v)) !== v.flips.has(flipKey(v, n.id));
const sourceIcon = (v: View, id: string) => {
  const s = v.sources.find((x) => x.id === id);
  return !s ? "database" : s.type === "file" ? "file" : s.type === "folder" || s.link?.kind === "folder" ? "folder" : "link";
};
const sourceName = (v: View, id: string) => (id === "srd" ? "SRD names" : v.sources.find((s) => s.id === id)?.name ?? id);

// ---- switching (D380) ----

const DIMS = ["s", "b", "k"] as const;
const toCon = (key: string): Con => {
  const [s, b, k] = key.split("|");
  return { ...(s !== "*" ? { s } : {}), ...(b !== "*" ? { b } : {}), ...(k !== "*" ? { k } : {}) };
};
const fromCon = (c: Con) => offKey(c.s ?? null, c.b ?? null, c.k ?? null);
/** Every value each part can take: all sources (off ones too), all books, all kinds. */
function universe(v: View): { values: Record<(typeof DIMS)[number], string[]>; held: Con[] } {
  const held: Con[] = [];
  for (const [b, m] of v.builtin ?? []) for (const k of m.keys()) held.push({ s: "srd", b, k });
  for (const s of v.sources) for (const [b, m] of bookKinds([s.table])) for (const k of m.keys()) held.push({ s: s.id, b, k });
  return { values: { s: [...v.sources.map((s) => s.id), "srd"], b: uniq(held.map((h) => h.b as string)), k: KINDS.map((k) => k.kind) }, held };
}

/**
 * Turns what `targets` cover on or off, and nothing else. Off: one key for each, in place of the keys inside it. On: the
 * keys inside it go; a wider key (a book off everywhere, when one source's copy turns on) is split into keys for the rest.
 */
export function setOn(v: View, targets: readonly Con[], on: boolean): Switches {
  const { values: all, held } = universe(v);
  let keys = offKeys(v.sw).map(toCon);
  const inside = (K: Con, c: Con) => DIMS.every((d) => c[d] === undefined || K[d] === c[d]);
  // A key and a target meet when some names a source holds (any source, off ones too) are under both.
  const meets = (K: Con, c: Con) => DIMS.every((d) => K[d] === undefined || c[d] === undefined || K[d] === c[d]) &&
    held.some((h) => inside(h, K) && inside(h, c));
  for (const c of targets) {
    if (!on) { keys = [...keys.filter((K) => !inside(K, c)), c]; continue; }
    const next: Con[] = [];
    for (const K of keys) {
      if (!meets(K, c)) { next.push(K); continue; }
      if (inside(K, c)) continue;
      let base: Con = { ...K };
      for (const d of DIMS.filter((x) => c[x] !== undefined && K[x] === undefined)) {
        for (const x of all[d]) if (x !== c[d]) next.push({ ...base, [d]: x });
        base = { ...base, [d]: c[d] };
      }
    }
    keys = next;
  }
  return { ...normal(v.sw), off: uniq(keys.map(fromCon)).sort() };
}

function find(ns: readonly Node[], id: string): Node | null {
  for (const n of ns) { if (n.id === id) return n; const x = find(n.children, id); if (x) return x; }
  return null;
}
/** A row's switch: on → all it covers off; off or partly on → all on. */
export function toggleNode(v: View, id: string): Switches {
  const n = find(tree(world(v)), id);
  return n ? setOn(v, n.targets, stateOf(n.atoms) !== "on") : v.sw;
}
/** D383: Turn all on / off for the books the search found. */
export function setResults(v: View, on: boolean): Switches {
  const w = world(v);
  const match = matcher(w);
  return setOn(v, uniq(w.atoms.filter((a) => match(a.b)).map((a) => a.b)).map((b) => ({ b })), on);
}

// ---- drawing ----

/** The list's head: Group by, three chips each on or off, dragged to set the nesting order (D380). */
function head(v: View): string {
  const failed = v.sources.some((s) => s.link?.failed);
  const first = v.groups.find((g) => g.on)?.dim;
  const title = first === "book" ? "Books" : first === "source" ? "Sources" : first === "kind" ? "Kinds" : "Names";
  const chips = v.groups.map((g, i) => `${i ? `<span class="gsep" aria-hidden="true">${icon("chevron-right")}</span>` : ""}` +
    `<button type="button" class="gc${g.on ? " on" : ""}" data-dim="${g.dim}" aria-pressed="${g.on}" aria-describedby="gby-how">${icon("grip")}${DIM_LABEL[g.dim]}` +
    `${g.dim === "source" && failed ? `<span class="wdot" role="img" aria-label="a check failed"></span>` : ""}</button>`).join("");
  return `<div class="sh"><h2>${title}</h2><span class="grow"></span><span class="gby" id="gby-l">Group by</span>` +
    `<div class="gcs" role="group" aria-labelledby="gby-l">${chips}</div>` +
    `<span class="vh" id="gby-how">Press to turn on or off. Drag, or press Shift and an arrow key, to change the order.</span></div>`;
}

/** D383: the search field and the tag chips. */
function findBar(v: View): string {
  const tags = TAGS.map((t) => `<button type="button" class="tg${v.tags.has(t) ? " on" : ""}" data-tag="${t}" aria-pressed="${v.tags.has(t)}">${t}</button>`).join("");
  return `<div class="find"><label class="fq">${icon("search")}<span class="vh">Find a book</span>` +
    `<input class="in" type="search" id="src-find" placeholder="Find a book by name or code" autocomplete="off" spellcheck="false" value="${esc(v.query)}"></label>` +
    `<div class="tgs" role="group" aria-label="Show books tagged">${tags}</div></div>`;
}

function bookSmall(w: World, n: Node): string {
  const b = bookOf(n.key);
  const bits = [n.key];
  if (b?.y2014) bits.push("2014");
  // What your names stand in for (D255), on a book row that isn't inside one source or one kind.
  if (n.con.s === undefined && n.con.k === undefined) {
    const rep = w.replaced.get(n.key) ?? [], built = w.builtKinds.get(n.key) ?? [];
    if (built.length && rep.length === built.length) bits.push("yours replace the SRD");
    else if (rep.length) bits.push(`yours replace the SRD ${rep.map(lower).join(", ")}`);
    else if (built.length && n.atoms.every((a) => a.s === "srd")) bits.push("SRD");
  }
  bits.push(plural(namesIn(n.atoms), "name"));
  return bits.join(" · ");
}

function catStat(nd: Node): string {
  const st = stateOf(nd.atoms);
  const books = nd.children.length, names = plural(namesIn(nd.atoms), "name");
  if (st === "off") return `off · ${names}`;
  if (st === "mix") return `${n(nd.children.filter((c) => stateOf(c.atoms) !== "off").length)} of ${n(books)} on · ${names}`;
  return `${plural(books, "book")} · ${names}`;
}

function rowHtml(w: World, nd: Node): string {
  const v = w.v;
  if (nd.type === "source" && nd.depth === 0) return topSource(w, nd);
  const st = stateOf(nd.atoms);
  const open = nd.children.length > 0 && isOpen(v, nd);
  const a = nd.atoms[0];
  const label = nd.type === "cat" ? nd.key : nd.type === "book" || nd.type === "atom" ? bookOf(nd.key)?.title ?? nd.key
    : nd.type === "source" ? sourceName(v, nd.key) : kindLabel(nd.key as Kind);
  const small = nd.type === "cat" ? catStat(nd) : nd.type === "book" ? bookSmall(w, nd)
    : nd.type === "atom" ? `${a.b} · ${kindLabel(a.k)} · ${sourceName(v, a.s)} · ${plural(a.n, "name")}` : plural(namesIn(nd.atoms), "name");
  const text = `<span class="nt"><span class="t">${nd.type === "cat" ? `<b>${esc(label)}</b>` : esc(label)}</span><small>${esc(small)}</small>` +
    `${nd.type === "cat" && !open ? `<small class="cds">${esc(uniq(nd.atoms.map((x) => x.b)).sort(byDate).slice(0, 40).join(" "))}</small>` : ""}</span>`;
  const lead = nd.type === "source" ? `<span class="ic">${icon(sourceIcon(v, nd.key))}</span>` : "";
  const main = nd.children.length
    ? `<button type="button" class="nb" aria-expanded="${open}" data-open="${esc(nd.id)}"><span class="chev">${icon(open ? "chevron-down" : "chevron-right")}</span>${lead}${text}</button>`
    : `<div class="nb">${lead}${text}</div>`;
  const hb = nd.type === "book" && w.tag.can(nd.key)
    ? `<button type="button" class="hbt${w.tag.isHb(nd.key) ? " on" : ""}" data-hb="${esc(nd.key)}" aria-pressed="${w.tag.isHb(nd.key)}" title="Tag this book as homebrew">Homebrew</button>` : "";
  const swLabel = nd.type === "atom" ? `${kindLabel(a.k)} in ${label}, ${sourceName(v, a.s)}` : nd.type === "cat" ? `${label} books` : label;
  return `<div class="nd ${nd.type}${st === "off" ? " off" : ""}"><div class="nh">${main}${hb}${sw(`data-sw="${esc(nd.id)}"`, st === "on" ? true : st === "off" ? false : "mixed", swLabel)}</div>` +
    `${open ? `<div class="nc">${nd.children.map((c) => rowHtml(w, c)).join("")}</div>` : ""}</div>`;
}

/** A row's lines not read (D266, D270): only an alert icon in the meta line; the count and reason are in its popover. */
function unread(k: number, id: string): string {
  if (!k) return "";
  const said = `${plural(k, "line")} not read`;
  return `<details class="upop" data-pop="${esc(id)}"><summary aria-label="${said}" title="${said}">${icon("warning")}</summary>` +
    `<div class="popb"><b>${said}.</b> ${k === 1 ? "It doesn't" : "They don't"} start with a kind, such as <code>Spell:</code> or <code>Feat:</code>. Fix the file and add it again.</div></details>`;
}

/** A source at the top of the list keeps its own row (D266): its switch, Check now, Remove, its checks; what it holds below. */
function topSource(w: World, nd: Node): string {
  const v = w.v;
  const open = nd.children.length > 0 && isOpen(v, nd);
  const ex = nd.children.length ? `<button type="button" class="ex" aria-expanded="${open}" data-open="${esc(nd.id)}" aria-label="${open ? "Fold" : "Open"} ${esc(sourceName(v, nd.key))}">${icon(open ? "chevron-down" : "chevron-right")}</button>` : "";
  const kids = open ? `<div class="nc">${nd.children.map((c) => rowHtml(w, c)).join("")}</div>` : "";
  if (nd.key === "srd") {
    const partly = w.replaced.size > 0;
    return `<div class="srow${v.sw.builtin ? "" : " off"}"><div class="nm">${ex}${icon("database")}<span class="t">SRD names</span></div><div class="act"></div>` +
      `${sw(`data-builtin="1"`, v.sw.builtin, "SRD names")}<div class="meta"><span>Built-in · <b>${n(v.builtinNames)}</b> names${partly && v.sw.builtin ? " · partly replaced by yours" : ""}</span></div>${kids}</div>`;
  }
  const s = v.sources.find((x) => x.id === nd.key);
  return s ? sourceRow(v, s, ex, kids) : "";
}

function sourceRow(v: View, s: SourceRec, ex: string, kids: string): string {
  const c = counts(s.table);
  const l = s.link;
  const what = s.type === "file" ? `File · added ${when(s.added, v.now, false)}`
    : s.type === "folder" ? `Folder · ${plural(s.files, "file")} · added ${when(s.added, v.now, false)}`
    : l?.kind === "folder" ? `GitHub folder · ${plural(s.files, "file")}` : "GitHub file";
  const meta = [what, `<b>${n(c.names)}</b> ${c.names === 1 ? "name" : "names"}`, plural(c.books.size, "book")].join(" · ");
  const busy = v.busy.has(s.id);
  const stat = !l ? "" : l.failed
    ? `<p class="ferr">${icon("warning")}<span>Check failed ${esc(when(l.failed.at, v.now))}: ${esc(l.failed.message)} Still using the copy from ${esc(when(l.copy, v.now, false))}.</span></p>`
    : `<div class="stat">${busy ? `${icon("refresh")}Checking…` : `<span class="ok">${icon("check")}</span>Checked ${esc(when(l.checked, v.now))}${l.checked && l.copy === l.checked && l.checked !== s.added ? ", names updated" : ""}`}</div>`;
  const confirming = v.confirm === s.id;
  const act = `${l ? `<button type="button" class="bt ghost sm" data-check="${esc(s.id)}"${busy ? " disabled" : ""}>${icon("refresh")}Check now</button>` : ""}` +
    (confirming
      ? `<button type="button" class="bt sm warn" data-remove-yes="${esc(s.id)}">${icon("trash")}Remove for good</button><button type="button" class="bt ghost sm" data-remove-no="${esc(s.id)}">Keep</button>`
      : `<button type="button" class="bt ghost sm" data-remove="${esc(s.id)}">${icon("trash")}Remove</button>`);
  const ic = sourceIcon(v, s.id);
  return `<div class="srow${s.on ? "" : " off"}"><div class="nm">${ex}${icon(ic)}<span class="t" title="${esc(s.name)}">${esc(s.name)}</span></div>` +
    `<div class="act">${act}</div>${sw(`data-source="${esc(s.id)}"`, s.on, s.name)}` +
    `<div class="meta"><span>${meta}</span>${unread(s.skipped, s.id)}</div>${stat}${kids}</div>`;
}

/** No source added yet (D252): what a source is, and the built-in names. */
function empty(v: View): string {
  const off = offTest(v.sw);
  const books = BUILTIN_BOOKS.filter(([c]) => v.builtin?.has(c)).map(([c]) =>
    `<span class="hc">${c}</span><span>${off("srd", c, null) ? "Off" : "Shown"}</span>`).join("");
  return `<section><div class="lh"><span class="lbl">Your sources</span><span class="muted">None yet</span></div>` +
    `<div class="empty"><b>No sources yet.</b> Add a file, a folder or a GitHub link above.</div></section>` +
    `<section class="sec"><div class="lh"><span class="lbl">SRD</span><span class="muted">Always here</span></div>` +
    `<div class="srow"><div class="nm">${icon("database")}<span class="t">SRD names</span></div><div class="act"></div><span></span>` +
    `<div class="meta"><span>Built-in · <b>${n(v.builtinNames)}</b> names</span></div>${books ? `<div class="bkst">${books}</div>` : ""}` +
    `<p class="hint">Your names for a book and kind replace its SRD names.</p></div></section>`;
}

/** The rows under the head and the search (redrawn alone while the visitor types): the search's count, then the tree. */
export function treeHtml(v: View): string {
  const w = world(v);
  const rows = tree(w);
  let found = "";
  if (filtering(v)) {
    const match = matcher(w);
    const books = uniq(w.atoms.filter((a) => match(a.b)).map((a) => a.b)).length;
    found = books ? `<div class="fres"><span>${plural(books, "book")} found</span><span class="grow"></span>` +
      `<button type="button" class="bt ghost sm" data-all="on">Turn all on</button><button type="button" class="bt ghost sm" data-all="off">Turn all off</button></div>`
      : `<p class="fres none">No books match.</p>`;
  }
  return `${found}<div class="tr">${rows.map((r) => rowHtml(w, r)).join("")}</div>`;
}

export function listHtml(v: View): string {
  if (!v.sources.length) return empty(v);
  return head(v) + findBar(v) + `<div class="ltr">${treeHtml(v)}</div>`;
}
