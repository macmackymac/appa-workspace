// Decides which addresses in an answer may be clicked. The answer may be written by a hostile page.
import type { Source } from "../api/types.ts";

function webAddress(address: string): URL | null {
  if (!URL.canParse(address)) return null;
  const url = new URL(address);
  return url.protocol === "http:" || url.protocol === "https:" ? url : null;
}

/** The part that must be the same: not http or https, not "#...", not one last slash. */
function sameKey(address: string): string | null {
  const url = webAddress(address);
  if (!url || url.username || url.password) return null;
  return `${url.host}${url.pathname.replace(/\/$/, "")}${url.search}`;
}

/** The site's name, or nothing if it isn't a web address. */
export const siteName = (address: string) => webAddress(address)?.host ?? "";

export function findSource(address: string, sources: Source[]): Source | undefined {
  const key = sameKey(address);
  return key === null ? undefined : sources.find(({ url }) => sameKey(url) === key);
}

/** For an address written out in the text, where Japanese text may be stuck to its end. */
export function findBareSource(
  text: string,
  sources: Source[],
): { source: Source; address: string; rest: string } | undefined {
  const full = (address: string) => (/^www\./i.test(address) ? `http://${address}` : address);
  const ascii = text.match(/^[\x21-\x7e]*/)?.[0] ?? "";
  for (const address of [text, ascii, ascii.replace(/[)\]}.,;:!?'"]+$/, "")]) {
    const source = findSource(full(address), sources);
    if (source) return { source, address, rest: text.slice(address.length) };
  }
}
