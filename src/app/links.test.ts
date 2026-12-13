import { expect, test } from "vitest";
import { findBareSource, findSource, siteName } from "./links.ts";

const source = (url: string) => ({ title: "t", url });
const list = [source("https://example.com/page/?q=1"), source("https://example.org/Path"), source("https://example.net")];
const opens = (address: string) => findSource(address, list)?.url;

test.each([
  ["the same", "https://example.com/page/?q=1"],
  ["without the last slash", "https://example.com/page?q=1"],
  ["with http", "http://example.com/page?q=1"],
  ["with a part", "https://example.com/page/?q=1#top"],
  ["with capitals in the site name", "https://EXAMPLE.com/page/?q=1"],
])("W14 a listed address %s opens the one from the sources", (_, address) => {
  expect(opens(address)).toBe(list[0].url);
});
test("W14 a site's first page", () => expect(opens("http://example.net/")).toBe("https://example.net"));

test.each([
  ["another query", "https://example.com/page/?q=2"],
  ["no query", "https://example.com/page/"],
  ["another path", "https://example.org/path"],
  ["two last slashes", "https://example.org/Path//"],
  ["another site", "https://example.com.evil.example/page/?q=1"],
  ["another port", "https://example.org:8443/Path"],
  ["a user name", "https://example.org@evil.example/Path"],
  ["a user name on the listed site", "https://me@example.org/Path"],
  ["a password", "https://me:pw@example.org/Path"],
  ["javascript", "javascript:alert(1)"],
  ["data", "data:text/html,x"],
  ["mail", "mailto:a@example.org"],
  ["a relative address", "/api/google/connect"],
  ["an address without a scheme", "//example.org/Path"],
  ["nothing", ""],
])("W14 %s can't be clicked", (_, address) => {
  expect(opens(address)).toBeUndefined();
});

test.each([
  ["https://example.org/Pathをご覧ください。", "https://example.org/Path", "をご覧ください。"],
  ["https://example.org/Path）。", "https://example.org/Path", "）。"],
  ["https://example.org/Path)。", "https://example.org/Path", ")。"],
])("W14 the bare address %s", (text, address, rest) => {
  expect(findBareSource(text, list)).toEqual({ source: list[1], address, rest });
});
test("W14 an unlisted bare address", () =>
  expect(findBareSource("https://evil.example/をご覧", list)).toBeUndefined());

test("W14 a bare address that starts with www", () => {
  const www = source("https://www.example.com/a");
  expect(findBareSource("www.example.com/aです", [www])).toEqual({
    source: www,
    address: "www.example.com/a",
    rest: "です",
  });
  expect(findBareSource("www.example.org/Path", list)).toBeUndefined();
});

test("the site name", () => {
  expect(siteName("https://example.org@evil.example/x")).toBe("evil.example");
  expect(siteName("javascript:alert(1)")).toBe("");
});
