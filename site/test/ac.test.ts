// The editor's lists (ac.ts), mounted on a small fake DOM: just enough for mountAc to open, draw and close its list.
// What the lists show is tested DOM-free in complete.test.ts; this file covers the list's own state between spots.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as N from "../src/names.gen.ts";
import { scoreLineAt } from "../src/scores.ts";

class FakeEl {
  className = ""; id = ""; hidden = false; innerHTML = ""; textContent = "";
  value = ""; selectionStart = 0; selectionEnd = 0;
  isConnected = true; offsetHeight = 0; offsetWidth = 0; clientWidth = 600;
  parentElement: FakeEl | null = null;
  children: FakeEl[] = [];
  style: Record<string, string> = {};
  attrs = new Map<string, string>();
  classList = { toggle() {}, remove() {}, add() {}, contains: () => false };
  setAttribute(k: string, v: string) { this.attrs.set(k, v); }
  getAttribute(k: string) { return this.attrs.get(k) ?? null; }
  removeAttribute(k: string) { this.attrs.delete(k); }
  append(...xs: FakeEl[]) { for (const x of xs) { x.parentElement = this; this.children.push(x); } }
  addEventListener() {}
  querySelector() { return null; }
  contains(x: unknown) { return x === this; }
  focus() { (globalThis as unknown as { document: { activeElement: unknown } }).document.activeElement = this; }
  getBoundingClientRect() { return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }; }
}

function fakeDom() {
  const store = new Map<string, string>();
  const g = globalThis as Record<string, unknown>;
  g.document = { activeElement: null, createElement: () => new FakeEl() };
  g.window = {
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {},
    innerHeight: 800,
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) },
  };
  g.localStorage = (g.window as { localStorage: unknown }).localStorage;
}

async function mount(text: string) {
  fakeDom();
  const { mountAc } = await import("../src/client/ac.ts");
  const ta = new FakeEl(), ed = new FakeEl(), hl = new FakeEl(), dock = new FakeEl();
  ta.value = text;
  ta.focus();
  const host = {
    ta, ed, hl, dock,
    st: { paste: null },
    names: N,
    get scoreChip() { return scoreLineAt(ta.value, ta.value.indexOf("Scores")); },
    scoreMethod: null,
    suggestOn: () => true,
    loadNames() {},
    effMethod: () => null,
    chipHtml: () => ({ html: "Method", clash: false, label: "Method" }),
    writeChange(next: string) { ta.value = next; },
    insert() {}, refreshHints() {}, drawRows() {}, changed() {}, hold() {},
    tabGhost: () => false,
  };
  // The host's types are the DOM's; the fake stands in for the parts the lists touch.
  const ac = mountAc(host as never);
  const list = ed.children.find((c) => c.id === "ac-names") as FakeEl;
  const caret = (at: number) => { ta.selectionStart = ta.selectionEnd = at; };
  return { ac, ta, list, caret, chip: new FakeEl() };
}

test("T10.1: a Gear line after the method list lists gear, not the Ability scores menu", async () => {
  const text = "Vesk\nRules: 2024\nScores: STR 15/DEX 10/CON 13/INT 8/WIS 10/CHA 15\nL1 Fighter|XPHB\n  Gear: ";
  const { ac, ta, list, caret, chip } = await mount(text);
  ac.openMethods(chip as never);
  assert.equal(list.hidden, false);
  assert.equal(list.getAttribute("aria-label"), "Ability scores", "the method list is open");
  // The caret goes to the empty Gear line (a click there opens its list, as typing does).
  caret(ta.value.length);
  ac.complete(true);
  assert.equal(list.getAttribute("aria-label"), "Names", "the Gear line's list");
  assert.doesNotMatch(list.innerHTML, /Ability scores|Standard array|Point buy/);
  // A key typed at a line's start after the method list lists keys.
  ac.openMethods(chip as never);
  ta.value = text + "\n  Sp";
  caret(ta.value.length);
  ac.complete(true);
  assert.equal(list.getAttribute("aria-label"), "Keys");
  assert.doesNotMatch(list.innerHTML, /Standard array/);
});

test("T10.1: a click on another line closes the method list", async () => {
  const text = "Vesk\nScores: STR 15/DEX 10/CON 13/INT 8/WIS 10/CHA 15\nL1 Fighter|XPHB\n  Feat: Alert";
  const { ac, ta, list, caret, chip } = await mount(text);
  ac.openMethods(chip as never);
  assert.equal(list.hidden, false);
  caret(ta.value.indexOf("Fighter") + 2);
  ac.click({ target: ta } as never);
  assert.ok(list.hidden || list.getAttribute("aria-label") !== "Ability scores", "no method list on another line");
});
