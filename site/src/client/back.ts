/**
 * T10.2 (D373): the way back from /sources. A click on a link to /sources records the page it left in this tab's
 * sessionStorage; /sources then shows a link back to it. Leaving the editor this way also hands its text over as an
 * update reload does (D139), so the build comes back loaded, with no Restore offer. DOM-free: site.ts wires it.
 */

/** sessionStorage key: the page a link to /sources left, and whether it was the editor. */
export const SOURCES_FROM = "dndpaste.sources-from";

export interface BackFrom { to: string; build: boolean }

/** The value stored when a link to /sources is followed from `to` (path, query and hash); null from /sources itself. */
export function leaveFor(to: string, build: boolean): string | null {
  if (!to.startsWith("/") || to.startsWith("//") || /^\/sources(?:[?#/]|$)/.test(to)) return null;
  return JSON.stringify({ to, build });
}

/** What /sources shows from a stored value: the link back, or null (opened directly, or a value that isn't ours). */
export function backLink(stored: string | null): { href: string; label: string } | null {
  let v: unknown;
  try { v = JSON.parse(stored ?? "null"); } catch { return null; }
  const o = v as Partial<BackFrom> | null;
  if (!o || typeof o.to !== "string" || leaveFor(o.to, false) === null) return null;
  return { href: o.to, label: o.build ? "Back to your build" : "Go back" };
}

/** True for a plain click on a link to /sources (not one that opens a new tab or window). */
export function leavesForSources(href: string | null, e: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }): boolean {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !href) return false;
  return /^\/sources(?:[?#]|$)/.test(href);
}
