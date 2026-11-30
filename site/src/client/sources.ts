/**
 * The /sources page in the browser (D247, D252–D256, D380–D384): add a names file (pick or drop) or a GitHub link, list
 * the sources grouped by the Group by chips (Book, Source, Kind, in the order dragged), find books, switch sources,
 * books and kinds, tag books Homebrew, check links again, remove. Bundled as
 * /assets/sources.js. Every storage call degrades: with storage blocked the page says so and adds nothing (D245).
 */
import { esc, icon } from "../render.ts";
import { builtinBookKinds, counts } from "../yours.ts";
import type { Names, SourceRec, Switches } from "../yours.ts";
import { NO_SWITCHES } from "../yours.ts";
import { DEFAULT_GROUPS, flipKey, groupsKey, listHtml, readGroups, setResults, toggleHomebrew, toggleNode, treeHtml } from "../sourcesview.ts";
import type { Dim, Group, Tag, View } from "../sourcesview.ts";
import { AddError, fromFile, fromFolder, fromLink, recheck } from "./sync.ts";
import { getToken, isToken, setToken } from "./github.ts";
import { deleteSource, getSwitches, listSources, putSource, putSwitches, storageWorks } from "./sourcestore.ts";

/** The names module (D158), for the built-in counts and the feat category names. A variable: loaded at run time. */
const NAMES_JS = "/assets/names.js";
/** D380: the Group by chips, `book,-source,-kind`; before it, a lens and a Kinds switch (read once, to migrate). */
const GROUP_KEY = "dndpaste.sources.group";
const LENS_KEY = "dndpaste.sources.lens";
const SPLIT_KEY = "dndpaste.sources.split";

/** Every file in a dropped folder, with its path from that folder (readEntries answers in batches). */
async function walk(dir: FileSystemDirectoryEntry, base = ""): Promise<{ path: string; file: File }[]> {
  const out: { path: string; file: File }[] = [];
  const reader = dir.createReader();
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
    if (!batch.length) break;
    for (const e of batch) {
      const path = `${base}${e.name}`;
      if (e.isDirectory) out.push(...(await walk(e as FileSystemDirectoryEntry, `${path}/`)));
      else out.push({ path, file: await new Promise<File>((res, rej) => (e as FileSystemFileEntry).file(res, rej)) });
    }
  }
  return out;
}

function start(): void {
  const page = document.querySelector<HTMLElement>(".srcp");
  const list = page?.querySelector<HTMLElement>(".list");
  const add = page?.querySelector<HTMLElement>(".add");
  if (!page || !list || !add) return;
  const out = add.querySelector<HTMLElement>(".addout") as HTMLElement;
  const fileWay = add.querySelector<HTMLElement>(".way-file") as HTMLElement;
  // The link form and, outside it, the token fold; the form's submit bubbles up to this.
  const linkWay = add.querySelector<HTMLElement>(".way-link") as HTMLElement;
  const input = add.querySelector<HTMLInputElement>("input[type=file]") as HTMLInputElement;
  const linkIn = add.querySelector<HTMLInputElement>("#src-link") as HTMLInputElement;
  const drop = add.querySelector<HTMLElement>(".drop") as HTMLElement;
  const docs = page.querySelector<HTMLDetailsElement>("#names-format");

  let groups: Group[] = [...DEFAULT_GROUPS];
  try { groups = readGroups(localStorage.getItem(GROUP_KEY), localStorage.getItem(LENS_KEY), localStorage.getItem(SPLIT_KEY)); } catch { /* storage blocked */ }
  const saveGroups = (g: Group[]) => { groups = g; try { localStorage.setItem(GROUP_KEY, groupsKey(g)); } catch { /* storage blocked */ } };
  const v: { sources: SourceRec[]; sw: Switches; names: Names | null; flips: Set<string>; busy: Set<string>; confirm: string | null; works: boolean; query: string; tags: Set<Tag> } =
    { sources: [], sw: { ...NO_SWITCHES }, names: null, flips: new Set(), busy: new Set(), confirm: null, works: true, query: "", tags: new Set() };
  let builtin: View["builtin"] = null;
  let builtinNames = 0;
  const viewNow = (): View => ({ sources: v.sources, sw: v.sw, groups, query: v.query, tags: v.tags, builtin, builtinNames, flips: v.flips, busy: v.busy, confirm: v.confirm, now: new Date() });

  const draw = () => {
    const view = viewNow();
    const act = document.activeElement as HTMLElement | null;
    const focused = act?.closest<HTMLElement>("[data-dim],[data-tag],[data-all],[data-open],[data-sw],[data-hb],[data-source],[data-builtin],[data-check],[data-remove],[data-remove-no],[data-remove-yes]");
    const sel = focused ? [...focused.attributes].find((a) => a.name.startsWith("data-")) : null;
    const find = act?.id === "src-find" ? act as HTMLInputElement : null;
    const caret = find ? [find.selectionStart, find.selectionEnd] : null;
    // A redraw (a visit's link check ending) keeps an open "not read" popover open.
    const pops = [...list.querySelectorAll<HTMLDetailsElement>("details.upop[open]")].map((d) => d.dataset.pop ?? "");
    list.innerHTML = listHtml(view);
    for (const id of pops) { const d = list.querySelector<HTMLDetailsElement>(`details.upop[data-pop="${CSS.escape(id)}"]`); if (d) d.open = true; }
    if (sel) list.querySelector<HTMLElement>(`[${sel.name}="${CSS.escape(sel.value)}"]`)?.focus({ preventScroll: true });
    if (caret) { const f = list.querySelector<HTMLInputElement>("#src-find"); f?.focus({ preventScroll: true }); f?.setSelectionRange(caret[0], caret[1]); }
    // The names format is open while there is nothing else to read (the empty frame), folded once sources exist.
    if (docs && !docs.dataset.touched) docs.open = !v.sources.length;
  };
  // Once the visitor opens or folds it, it stays as they left it.
  docs?.querySelector(":scope > summary")?.addEventListener("click", () => { if (docs) docs.dataset.touched = "1"; });

  const say = (html: string, error = false) => { out.innerHTML = html ? (error ? `<p class="ferr">${icon("warning")}<span>${html}</span></p>` : `<p class="said">${html}</p>`) : ""; };
  /** D266: the work under way, with a thin bar that fills as files are read. */
  const busy = (what: string, done = 0, all = 0) => {
    out.innerHTML = `<div class="said busy">${icon("refresh")}<span>${what}</span></div>` +
      `<div class="bar" role="progressbar" aria-label="${esc(what)}"${all ? ` aria-valuemin="0" aria-valuemax="${all}" aria-valuenow="${done}"` : ""}><span${all ? "" : ` class="ind"`}></span></div>`;
    // The width through CSSOM: the live CSP drops style attributes (D240).
    const fill = out.querySelector<HTMLElement>(".bar span");
    if (fill && all) fill.style.width = `${Math.round((done / all) * 100)}%`;
  };
  const reading = (done: number, all: number) => busy(all > 1 ? `Reading ${done} of ${all} files…` : "Reading the file…", done, all);
  const reload = async () => { v.sources = await listSources(); draw(); };

  // ---- adding ----
  const added = (s: SourceRec) => {
    const c = counts(s.table);
    // D266: what was added, then its counts, then what was not read, each its own part.
    const k = (x: number, one: string) => `${x.toLocaleString("en-US")} ${x === 1 ? one : `${one}s`}`;
    out.innerHTML = `<p class="said done"><span class="ok">${icon("check")}</span><b>Added ${esc(s.name)}</b><span>${k(c.names, "name")} · ${k(c.books.size, "book")}</span>` +
      (s.skipped ? `<span class="warn">${icon("warning")}${k(s.skipped, "line")} not read</span>` : "") + `</p>`;
  };
  const keep = async (s: SourceRec) => {
    if (!(await putSource(s))) { say("This browser could not keep the source. It may be out of space for site data.", true); return; }
    await reload();
    added(s);
  };
  const addFiles = async (files: readonly File[]) => {
    if (!v.works || !files.length) return;
    for (const f of files) {
      busy(`Reading ${esc(f.name)}…`);
      try { await keep(await fromFile(f, v.names?.FEAT_CATEGORIES)); } catch (e) { say(e instanceof AddError ? esc(e.message) : "This file could not be read.", true); return; }
    }
  };
  // D269: a folder from this computer, picked or dropped, read once with the GitHub folder rule.
  const addFolder = async (name: string, files: { path: string; file: File }[]) => {
    if (!v.works) return;
    busy(`Reading ${esc(name)}…`);
    try { await keep(await fromFolder(name, files, v.names?.FEAT_CATEGORIES, reading)); } catch (e) { say(e instanceof AddError ? esc(e.message) : "This folder could not be read.", true); }
  };
  const dirInput = add.querySelector<HTMLInputElement>("input.dir");
  add.querySelector(".pick")?.addEventListener("click", () => input.click());
  add.querySelector(".pickdir")?.addEventListener("click", () => dirInput?.click());
  input.addEventListener("change", () => { void addFiles([...(input.files ?? [])]); input.value = ""; });
  dirInput?.addEventListener("change", () => {
    const fs = [...(dirInput.files ?? [])];
    // webkitRelativePath is "Folder/sub/file.json": the first part names the folder.
    const name = fs[0]?.webkitRelativePath.split("/")[0] ?? "Folder";
    void addFolder(name, fs.map((file) => ({ path: file.webkitRelativePath.split("/").slice(1).join("/"), file })));
    dirInput.value = "";
  });
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => {
    e.preventDefault(); drop.classList.remove("over");
    const dirs = [...(e.dataTransfer?.items ?? [])].map((i) => i.webkitGetAsEntry?.()).filter((x): x is FileSystemDirectoryEntry => !!x?.isDirectory);
    if (dirs[0]) { void (async () => addFolder(dirs[0].name, await walk(dirs[0])))(); return; }
    void addFiles([...(e.dataTransfer?.files ?? [])]);
  });
  // A file dropped anywhere else on the page is not opened by the browser in place of the page.
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => { if (!(e.target as Element | null)?.closest?.(".drop")) e.preventDefault(); });
  linkWay.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!v.works) return;
    const url = linkIn.value.trim();
    if (!url) { linkIn.focus(); return; }
    const btn = linkWay.querySelector<HTMLButtonElement>("button[type=submit]");
    if (btn) btn.disabled = true;
    busy("Asking GitHub…");
    try {
      const s = await fromLink(url, v.names?.FEAT_CATEGORIES, reading);
      await keep(s);
      linkIn.value = "";
    } catch (err) {
      say(err instanceof AddError ? esc(err.message) : "This link could not be added. Try again.", true);
      // D385: a message about the token, or the limit it lifts, opens the token's fold.
      if (err instanceof AddError && /hourly limit for this browser|your token/.test(err.message) && tok) tok.open = true;
    }
    if (btn) btn.disabled = false;
  });

  // ---- the GitHub token (D385): kept in this browser only, never shown again once saved ----
  const tok = add.querySelector<HTMLDetailsElement>("details.tok");
  const tokIn = add.querySelector<HTMLInputElement>("#gh-token");
  const tokSt = add.querySelector<HTMLElement>(".tok-st");
  const showTok = (msg = "", error = false) => {
    if (!tokSt) return;
    tokSt.innerHTML = msg ? `<p class="${error ? "ferr" : "said"}">${error ? icon("warning") : ""}<span>${msg}</span></p>`
      : getToken() ? `<p class="said"><span class="ok">${icon("check")}</span><span>A token is saved in this browser.</span><button type="button" class="bt ghost sm tok-rm">${icon("trash")}Remove token</button></p>` : "";
  };
  showTok();
  const saveTok = () => {
    const t = tokIn?.value.trim() ?? "";
    if (!t) { tokIn?.focus(); return; }
    if (!isToken(t)) { showTok("That isn't a GitHub token. A token has only letters, digits and _.", true); return; }
    if (!setToken(t)) { showTok("This browser could not keep the token.", true); return; }
    if (tokIn) tokIn.value = "";
    showTok();
  };
  add.querySelector(".tok-save")?.addEventListener("click", saveTok);
  tokIn?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); saveTok(); } });
  tokSt?.addEventListener("click", (e) => {
    if (!(e.target as Element).closest(".tok-rm")) return;
    setToken(null);
    showTok();
    tokIn?.focus();
  });
  add.querySelector(".addh .seg")?.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("[data-way]");
    if (!b) return;
    const link = b.dataset.way === "link";
    for (const x of add.querySelectorAll<HTMLButtonElement>("[data-way]")) { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-checked", String(on)); }
    fileWay.hidden = link;
    linkWay.hidden = !link;
    say("");
    if (link) linkIn.focus();
  });

  // ---- the list ----
  const saveSwitches = async (sw: Switches) => { v.sw = sw; draw(); await putSwitches(sw); };
  const check = async (s: SourceRec) => {
    v.busy.add(s.id); draw();
    const next = await recheck(s, true, v.names?.FEAT_CATEGORIES);
    v.busy.delete(s.id);
    v.sources = v.sources.map((x) => (x.id === s.id ? next : x));
    draw();
  };
  list.addEventListener("click", async (e) => {
    const t = (e.target as Element).closest<HTMLElement>("button");
    if (!t) return;
    const d = t.dataset;
    const view = viewNow();
    if (d.dim) {
      // A drag ends in a click: the drag already moved the chip, so it doesn't turn it on or off too.
      if (dragged) { dragged = false; return; }
      saveGroups(groups.map((g) => (g.dim === d.dim ? { ...g, on: !g.on } : g)));
      v.confirm = null;
      draw();
    } else if (d.tag) {
      const t = d.tag as Tag;
      if (v.tags.has(t)) v.tags.delete(t); else v.tags.add(t);
      draw();
    } else if (d.all) await saveSwitches(setResults(view, d.all === "on"));
    else if (d.open) {
      const k = flipKey(view, d.open);
      if (v.flips.has(k)) v.flips.delete(k); else v.flips.add(k);
      draw();
    } else if (d.sw) await saveSwitches(toggleNode(view, d.sw));
    else if (d.hb) await saveSwitches(toggleHomebrew(view, d.hb));
    else if (d.builtin) await saveSwitches({ ...v.sw, builtin: !v.sw.builtin });
    else if (d.source) {
      const s = v.sources.find((x) => x.id === d.source);
      if (!s) return;
      const next = { ...s, on: !s.on };
      v.sources = v.sources.map((x) => (x.id === s.id ? next : x));
      draw();
      await putSource(next);
    } else if (d.check) {
      const s = v.sources.find((x) => x.id === d.check);
      if (s) await check(s);
    } else if (d.remove) { v.confirm = d.remove; draw(); list.querySelector<HTMLElement>(`[data-remove-no="${CSS.escape(d.remove)}"]`)?.focus(); }
    else if (d.removeNo) { v.confirm = null; draw(); }
    else if (d.removeYes) {
      const s = v.sources.find((x) => x.id === d.removeYes);
      v.confirm = null;
      await deleteSource(d.removeYes);
      await reload();
      if (s) say(`Removed ${esc(s.name)}.`);
    }
  });

  // ---- the search (D383): only the rows redraw while the visitor types, so the field keeps its caret ----
  list.addEventListener("input", (e) => {
    const f = e.target as HTMLInputElement;
    if (f.id !== "src-find" || (e as InputEvent).isComposing) return;
    v.query = f.value;
    const tr = list.querySelector<HTMLElement>(".ltr");
    if (tr) tr.innerHTML = treeHtml(viewNow());
  });

  // ---- Group by: drag a chip, or Shift and an arrow key, to set the nesting order (D380) ----
  let dragged = false;
  const order = (): Dim[] => [...list.querySelectorAll<HTMLElement>(".gcs [data-dim]")].map((b) => b.dataset.dim as Dim);
  const commit = (dims: Dim[], focus: Dim | null) => {
    saveGroups(dims.map((dim) => groups.find((g) => g.dim === dim) as Group));
    draw();
    if (focus) list.querySelector<HTMLElement>(`[data-dim="${focus}"]`)?.focus({ preventScroll: true });
  };
  list.addEventListener("keydown", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-dim]");
    if (!b || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    const dims = order();
    const i = dims.indexOf(b.dataset.dim as Dim);
    if (!e.shiftKey) { list.querySelector<HTMLElement>(`[data-dim="${dims[i + (e.key === "ArrowLeft" ? -1 : 1)]}"]`)?.focus(); e.preventDefault(); return; }
    const j = i + (e.key === "ArrowLeft" ? -1 : 1);
    if (j < 0 || j >= dims.length) return;
    e.preventDefault();
    [dims[i], dims[j]] = [dims[j], dims[i]];
    commit(dims, b.dataset.dim as Dim);
  });
  list.addEventListener("pointerdown", (e) => {
    const chip = (e.target as Element).closest<HTMLElement>(".gcs [data-dim]");
    if (!chip || e.button !== 0) return;
    const bar = chip.parentElement as HTMLElement;
    const x0 = e.clientX;
    let moving = false;
    const move = (m: PointerEvent) => {
      if (!moving && Math.abs(m.clientX - x0) < 6) return;
      if (!moving) { moving = true; chip.setPointerCapture(m.pointerId); chip.classList.add("drag"); }
      // The chip swaps with a neighbour once the pointer is past that neighbour's middle; the separators follow.
      const chips = [...bar.querySelectorAll<HTMLElement>("[data-dim]")];
      const i = chips.indexOf(chip);
      const mid = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; };
      const next = chips[i + 1], prev = chips[i - 1];
      if (next && m.clientX > mid(next)) bar.insertBefore(chip, next.nextSibling);
      else if (prev && m.clientX < mid(prev)) bar.insertBefore(chip, prev);
      else return;
      const sep = bar.querySelector(".gsep");
      for (const x of bar.querySelectorAll(".gsep")) x.remove();
      if (sep) for (const c of [...bar.querySelectorAll("[data-dim]")].slice(1)) bar.insertBefore(sep.cloneNode(true), c);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (!moving) return;
      dragged = true;
      commit(order(), chip.dataset.dim as Dim);
      // The click that follows a drag lands where the chip went; drop the flag if none comes.
      setTimeout(() => { dragged = false; }, 0);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  });

  // ---- first draw, then the visit's checks (D248) ----
  void (async () => {
    v.works = await storageWorks();
    if (!v.works) {
      say("Sources can't be added here: this browser isn't keeping site data. A private window or blocked site data does this.", true);
      for (const b of add.querySelectorAll<HTMLButtonElement | HTMLInputElement>("button, input")) b.disabled = true;
    }
    [v.sources, v.sw] = await Promise.all([listSources(), getSwitches()]);
    draw();
    try {
      v.names = (await import(NAMES_JS)) as Names;
      builtin = builtinBookKinds(v.names);
      builtinNames = (["CLASS_ROWS", "SUBCLASSES", "SPECIES", "BACKGROUNDS", "FEATS", "SPELLS", "ITEMS", "OPTIONS"] as const)
        .reduce((a, k) => a + (v.names as Names)[k].length, 0);
      draw();
    } catch { /* the counts of the built-in names stay out */ }
    for (const s of v.sources) {
      if (s.type !== "link") continue;
      const next = await recheck(s, false, v.names?.FEAT_CATEGORIES);
      if (next !== s) { v.sources = v.sources.map((x) => (x.id === s.id ? next : x)); draw(); }
    }
  })();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
