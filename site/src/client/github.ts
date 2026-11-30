/**
 * GitHub links as sources (D248, D249): fetched by this browser straight from GitHub, never through the site's server.
 * CSP `connect-src` lets the page reach GitHub's API and raw-file hosts only (app.ts).
 *
 * A check costs one API call: the file's or folder's listing, sent with the ETag of the last one, so an unchanged link
 * answers 304. Files are fetched from the raw host, and only when a blob sha changed. A folder link reads every
 * .json file in it, and the .json files of its subfolders whose path names a kind (class, spell, feat, …): a folder
 * laid out by kind. Unauthenticated API calls are limited to 60 an hour per address; a failed check keeps the copy
 * already stored (the caller's job) and says why.
 *
 * D385: an optional GitHub token, kept in this browser only (localStorage), lifts that cap to 5,000. It is sent only as
 * an `Authorization` header, only to `https://api.github.com`, never to the raw-file host or the site, and never
 * through a redirect. D386: a folder with subfolders is listed in one recursive call, not one call per subfolder.
 */
import type { LinkState } from "../yours.ts";

const API = "https://api.github.com";
const RAW = "https://raw.githubusercontent.com";
/** D385: where the token is kept. Read at each call, so the editor's checks use it too. */
export const TOKEN_KEY = "dndpaste.github.token";
/** A GitHub token's shape (classic `ghp_…`, fine-grained `github_pat_…`): letters, digits and `_` only, so it can't
 *  carry anything into a header. */
export const isToken = (t: string): boolean => /^[A-Za-z0-9_]{20,255}$/.test(t);
export function getToken(): string | null {
  try { const t = localStorage.getItem(TOKEN_KEY); return t && isToken(t) ? t : null; } catch { return null; }
}
/** Saves a token (true), or removes it with null. False when the token isn't one, or storage is blocked. */
export function setToken(t: string | null): boolean {
  try {
    if (t === null) { localStorage.removeItem(TOKEN_KEY); return true; }
    if (!isToken(t)) return false;
    localStorage.setItem(TOKEN_KEY, t);
    return true;
  } catch { return false; }
}
/** D387: how long one request may take, and how often a file download is tried. */
const TIMEOUT_MS = 30_000;
const TRIES = 3;

export interface Link { owner: string; repo: string; ref: string | null; path: string; kind: "file" | "folder" | "unknown" }

/** One part of an address, decoded; null when it would change which address a call goes to: a part that decodes to
 *  `.`, `..`, nothing or something with a `/` in it would climb out of the repository's own path (D385). */
function part(s: string): string | null {
  try { const d = decodeURIComponent(s); return d && d !== "." && d !== ".." && !d.includes("/") ? d : null; } catch { return null; }
}

/** A GitHub address → its parts, or null when it isn't one this page can read. */
export function parseLink(input: string): Link | null {
  let u: URL;
  try { u = new URL(input.trim()); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const parts = u.pathname.split("/").filter(Boolean).map(part);
  const seg = parts.filter((s): s is string => s !== null);
  if (seg.length !== parts.length) return null;
  const name = /^[\w.-]+$/;
  if (u.hostname === "raw.githubusercontent.com") {
    if (seg.length < 4 || !name.test(seg[0]) || !name.test(seg[1])) return null;
    // raw.githubusercontent.com/<owner>/<repo>/<ref>/<path>, or …/refs/heads/<ref>/<path>
    const heads = seg[2] === "refs" && (seg[3] === "heads" || seg[3] === "tags");
    const ref = heads ? seg[4] : seg[2];
    const path = seg.slice(heads ? 5 : 3).join("/");
    return ref && path ? { owner: seg[0], repo: seg[1], ref, path, kind: "file" } : null;
  }
  if (u.hostname !== "github.com" && u.hostname !== "www.github.com") return null;
  if (seg.length < 2 || !name.test(seg[0]) || !name.test(seg[1])) return null;
  const repo = seg[1].replace(/\.git$/, "");
  if (part(repo) === null) return null;
  if (seg.length === 2) return { owner: seg[0], repo, ref: null, path: "", kind: "folder" };
  if ((seg[2] === "tree" || seg[2] === "blob" || seg[2] === "raw") && seg.length >= 4) {
    return { owner: seg[0], repo, ref: seg[3], path: seg.slice(4).join("/"), kind: seg[2] === "tree" ? "folder" : "file" };
  }
  return null;
}

/** A link's display name: `owner/repo`, then the path. */
export const linkName = (l: Link): string => `${l.owner}/${l.repo}${l.path ? `/${l.path}` : ""}`;

/** Path words that mark a subfolder file as one the names come from. */
const KIND_WORDS = /class|race|species|background|feat|spell|item|option/i;
/** Companion files of descriptions only: no names the editor reads. */
const SKIP = /fluff/i;
/** Files a GitHub folder reads, each one download (D261; D270: 1,000, a folder from this computer has no file cap). */
export const MAX_FILES = 1000;
/** A file inside a folder, by its path from the folder (D261, D269): a .json file at the top, or one whose path names a
 *  kind deeper down; description companions never. The same rule for a GitHub folder and a folder from this computer. */
export const folderFile = (rel: string): boolean => /\.json$/i.test(rel) && !SKIP.test(rel) && (!rel.includes("/") || KIND_WORDS.test(rel));
/** Bytes one source reads, from GitHub or from this computer. */
export const MAX_BYTES = 80 * 1024 * 1024;

export class LinkError extends Error {}

export interface Fetched {
  /** False when nothing changed since the last check: the stored copy stays. */
  changed: boolean;
  /** Every file the source reads now, with its text; empty when nothing changed. */
  files: { path: string; text: string }[];
  state: Pick<LinkState, "etag" | "shas" | "trees" | "kind" | "path">;
}

/** Where the token's field is, for messages that show elsewhere on the page too (the list's failed-check line). */
const TOKEN_AT = "under Add a source › GitHub link";

/**
 * What to tell the visitor when GitHub says no (D249, D387): plain words for what happened, never the raw status.
 * `signed`: the call carried the token. `file`: a file download, named in the message.
 */
export function failure(res: Response, signed = false, file = ""): LinkError {
  const what = file ? `GitHub couldn't send ${file}` : "";
  if (res.type === "opaqueredirect") return new LinkError("GitHub sent this link somewhere else; the repository may have moved. Paste its current link.");
  if (res.status === 401) return new LinkError(signed ? `GitHub didn't accept your token. Replace or remove it ${TOKEN_AT}.` : "GitHub asked to sign in for this link.");
  if (res.status === 404) return new LinkError(file ? `${what}: it isn't there any more. Check the link again.` : "GitHub has no public file or folder at this link.");
  if (res.status === 403 || res.status === 429) {
    const left = res.headers.get("x-ratelimit-remaining");
    const reset = Number(res.headers.get("x-ratelimit-reset"));
    if (left === "0" && reset) {
      const t = new Date(reset * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      return new LinkError(signed ? `GitHub's hourly limit for your token is used up. Try again after ${t}.`
        : `GitHub's hourly limit for this browser is used up. Try again after ${t}, or add a GitHub token ${TOKEN_AT}: it lifts the limit.`);
    }
    // A signed refusal that isn't about pace won't pass with time: the token's access is what to check.
    if (signed && res.status === 403 && !res.headers.get("retry-after")) return new LinkError(`GitHub refused this request with your token. Check what the token can read, or remove it ${TOKEN_AT}.`);
    return new LinkError(file ? `${what}: GitHub is limiting downloads for now. Try again in a few minutes.` : "GitHub refused the request. Try again in a few minutes.");
  }
  if (res.status >= 500) return new LinkError(`${file ? `${what}: ` : ""}GitHub had a problem on its side. Try again in a few minutes.`);
  return new LinkError(`${file ? `${what}: ` : ""}GitHub said no to this request. Check the link.`);
}
/** A request that never reached GitHub: the connection, or the time it took (D387). */
const unreached = (e: unknown, file = "") => new LinkError(`${file ? `GitHub couldn't send ${file}: ` : ""}${
  e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError") ? "GitHub took too long to answer. Try again." : "This browser couldn't reach GitHub. Check the connection and try again."}`);
const timeout = () => (typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(TIMEOUT_MS) : undefined);

/**
 * An API call: the token, when there is one, only here and only to the API's own address (D385). A signed call never
 * follows a redirect, so the header can't travel to another address. A moved or renamed repository answers with one, so
 * the call is then made once more without the token, which may follow it.
 */
async function get(url: string, etag?: string | null): Promise<{ res: Response; signed: boolean }> {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json" };
  if (etag) headers["If-None-Match"] = etag;
  const token = new URL(url).origin === API ? getToken() : null;
  const send = async (auth: string | null): Promise<Response> => {
    try {
      return await fetch(url, { headers: auth ? { ...headers, Authorization: `Bearer ${auth}` } : headers, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", redirect: auth ? "manual" : "follow", signal: timeout() });
    } catch (e) {
      throw unreached(e);
    }
  };
  const res = await send(token);
  if (!token || res.type !== "opaqueredirect") return { res, signed: !!token };
  const again = await send(null);
  // The unsigned call met GitHub's limit: that the link moved is still the thing to say.
  return again.status === 403 || again.status === 429 ? { res, signed: true } : { res: again, signed: false };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** A file from the raw host: no token, tried again on a dropped connection, a busy answer or a server error (D387). */
async function raw(l: Link, ref: string, path: string): Promise<string> {
  const url = `${RAW}/${l.owner}/${l.repo}/${encodeURIComponent(ref)}/${path.split("/").map(encodeURIComponent).join("/")}`;
  for (let i = 1; ; i++) {
    let res: Response | null = null, err: unknown = null;
    try { res = await fetch(url, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: timeout() }); } catch (e) { err = e; }
    if (res?.ok) {
      try { return await res.text(); } catch (e) { err = e; res = null; }
    }
    const again = !res || res.status === 429 || res.status >= 500;
    if (!again || i >= TRIES) throw res ? failure(res, false, path) : unreached(err, path);
    await wait(500 * 3 ** (i - 1));
  }
}

const contentsUrl = (l: Link) => `${API}/repos/${l.owner}/${l.repo}/contents/${l.path.split("/").map(encodeURIComponent).join("/")}${l.ref ? `?ref=${encodeURIComponent(l.ref)}` : ""}`;

/** Runs `fn` over `items`, `n` at a time. */
async function pool<T, R>(items: readonly T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}

/**
 * Checks a link and fetches what changed. `prev`: what the last check saw (none for a new link). Throws a LinkError
 * with words for the visitor when GitHub can't be read; the caller keeps its stored copy then (D249).
 */
export async function fetchLink(l: Link, prev: Partial<LinkState> | null, onProgress?: (done: number, all: number) => void): Promise<Fetched> {
  const { res, signed } = await get(contentsUrl(l), prev?.etag);
  if (res.status === 304 && prev) return { changed: false, files: [], state: { etag: prev.etag, shas: prev.shas, trees: prev.trees, kind: prev.kind ?? "file", path: prev.path ?? l.path } };
  if (!res.ok) throw failure(res, signed);
  const etag = res.headers.get("etag");
  const body = await res.json().catch(() => null);
  const ref = l.ref ?? "HEAD";

  // A file: one entry with its sha.
  if (body && !Array.isArray(body)) {
    if (body.type !== "file" || typeof body.sha !== "string") throw new LinkError("This link is not a file or a folder.");
    if (body.size > MAX_BYTES) throw new LinkError("This file is too large to read here.");
    const path = String(body.path ?? l.path);
    const shas = { [path]: body.sha };
    if (prev?.shas?.[path] === body.sha) return { changed: false, files: [], state: { etag, shas, trees: {}, kind: "file", path } };
    onProgress?.(0, 1);
    const text = await raw(l, ref, path);
    onProgress?.(1, 1);
    return { changed: true, files: [{ path, text }], state: { etag, shas, trees: {}, kind: "file", path } };
  }
  if (!Array.isArray(body)) throw new LinkError("GitHub sent something this page can't read.");

  // A folder: its .json files, and the .json files of its subfolders whose path names a kind. Each subfolder's files are
  // kept per tree sha, so an unchanged subfolder costs no call; the ones that changed are listed in one recursive call
  // of the whole folder (D386), not one call each (a folder of 40 subfolders spent 41 of the 60 calls an hour).
  const want: { path: string; sha: string; size: number }[] = [];
  const isJson = (p: string) => /\.json$/i.test(p) && !SKIP.test(p);
  for (const e of body) if (e?.type === "file" && isJson(e.name)) want.push({ path: e.path, sha: e.sha, size: e.size ?? 0 });
  const trees: NonNullable<LinkState["trees"]> = {};
  type Blob = { type: string; path: string; sha: string; size?: number };
  const dirs = body.filter((e) => e?.type === "dir" && typeof e.path === "string" && typeof e.sha === "string");
  const stale = dirs.filter((d) => prev?.trees?.[d.path]?.sha !== d.sha);
  let all: Blob[] | null = null;
  if (stale.length) {
    const ref = l.ref ?? "HEAD";
    const at = encodeURIComponent(l.path ? `${ref}:${l.path}` : ref);
    const t = await get(`${API}/repos/${l.owner}/${l.repo}/git/trees/${at}?recursive=1`);
    if (!t.res.ok) throw failure(t.res, t.signed);
    const tree = await t.res.json().catch(() => null);
    // A listing too large for one answer: GitHub cuts it; then each subfolder that changed is listed on its own.
    if (Array.isArray(tree?.tree) && !tree.truncated) all = tree.tree;
  }
  for (const d of dirs) {
    const had = prev?.trees?.[d.path];
    let files = had && had.sha === d.sha ? had.files : null;
    if (!files) {
      let blobs: Blob[];
      if (all) {
        const rel = d.path.slice(l.path ? l.path.length + 1 : 0);
        blobs = all.filter((x) => x.path.startsWith(`${rel}/`)).map((x) => ({ ...x, path: x.path.slice(rel.length + 1) }));
      } else {
        const t = await get(`${API}/repos/${l.owner}/${l.repo}/git/trees/${d.sha}?recursive=1`);
        if (!t.res.ok) throw failure(t.res, t.signed);
        const tree = await t.res.json().catch(() => null);
        blobs = Array.isArray(tree?.tree) ? tree.tree : [];
      }
      files = blobs.filter((x) => x.type === "blob" && isJson(x.path) && KIND_WORDS.test(`${d.name}/${x.path}`))
        .map((x) => ({ path: `${d.path}/${x.path}`, sha: x.sha, size: x.size ?? 0 }));
    }
    trees[d.path] = { sha: d.sha, files };
    want.push(...files);
  }
  if (!want.length) throw new LinkError("This folder has no .json files to read.");
  if (want.length > MAX_FILES) throw new LinkError(`This folder has ${want.length.toLocaleString("en")} files to read; a GitHub folder reads up to ${MAX_FILES.toLocaleString("en")}. Link a subfolder.`);
  if (want.reduce((a, f) => a + f.size, 0) > MAX_BYTES) throw new LinkError("This folder is too large to read here. Link a smaller folder.");
  const shas = Object.fromEntries(want.map((f) => [f.path, f.sha]));
  const same = prev?.shas && Object.keys(prev.shas).length === want.length && want.every((f) => prev.shas?.[f.path] === f.sha);
  if (same) return { changed: false, files: [], state: { etag, shas, trees, kind: "folder", path: l.path } };
  let done = 0;
  onProgress?.(0, want.length);
  const files = await pool(want, 6, async (f) => {
    const text = await raw(l, ref, f.path);
    onProgress?.(++done, want.length);
    return { path: f.path, text };
  });
  return { changed: true, files, state: { etag, shas, trees, kind: "folder", path: l.path } };
}
