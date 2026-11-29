// T10.2 (D373): the way back from /sources. DOM-free; the wiring (site.ts, form.ts) is clicked through in the browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { backLink, leaveFor, leavesForSources } from "../src/client/back.ts";
import { draftKeeper, draftStore } from "../src/client/drafts.ts";

const plain = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };

test("T10.2: a plain click on a link to /sources leaves for it; a new-tab click does not", () => {
  assert.equal(leavesForSources("/sources", plain), true);
  assert.equal(leavesForSources("/sources#names-format", plain), true);
  assert.equal(leavesForSources("/sourcesx", plain), false);
  assert.equal(leavesForSources("/guide", plain), false);
  assert.equal(leavesForSources(null, plain), false);
  assert.equal(leavesForSources("/sources", { ...plain, metaKey: true }), false);
  assert.equal(leavesForSources("/sources", { ...plain, ctrlKey: true }), false);
  assert.equal(leavesForSources("/sources", { ...plain, button: 1 }), false);
});

test("T10.2: /sources links back to the page it was opened from, named by what it is", () => {
  assert.deepEqual(backLink(leaveFor("/", true)), { href: "/", label: "Back to your build" });
  assert.deepEqual(backLink(leaveFor("/abc123/edit#k=xyz", true)), { href: "/abc123/edit#k=xyz", label: "Back to your build" }, "an edit link's key comes back too");
  assert.deepEqual(backLink(leaveFor("/guide#scores", false)), { href: "/guide#scores", label: "Go back" });
  assert.equal(backLink(null), null, "opened directly");
  assert.equal(leaveFor("/sources", false), null, "not back to itself");
  assert.equal(leaveFor("//evil.example/", true), null, "never off the site");
  assert.equal(backLink(JSON.stringify({ to: "https://evil.example/", build: true })), null);
  assert.equal(backLink(JSON.stringify({ to: "//evil.example/", build: true })), null);
  assert.equal(backLink("not json"), null);
  assert.equal(backLink(JSON.stringify({ to: 3 })), null);
});

test("T10.2: leaving the editor for /sources hands its newest text over, even with a Restore offer still standing", () => {
  const mem = new Map<string, string>();
  const ls = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) } as unknown as Storage;
  const store = draftStore(() => ls);
  const empty = { title: "", author: "", paste: "" };
  store.set("new", { ...empty, paste: "Old build", rev: null, saved: "2026-11-28T10:00:00Z" });
  const first = draftKeeper(store, "new", empty, null);
  assert.ok(first.offered, "an older draft is offered");
  const now = { ...empty, paste: "Vesk\nL1 Fighter|XPHB" };
  assert.equal(first.handOver(now), true, "the flag is set: the reload puts it back");
  const again = draftKeeper(store, "new", empty, null);
  assert.equal(again.offered?.paste, now.paste, "the build left for /sources is the one that comes back");
});
