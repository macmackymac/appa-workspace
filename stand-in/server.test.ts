// @vitest-environment node
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { networkInterfaces } from "node:os";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { checkNote, ERRORS, type ErrorCode } from "./contract.ts";
import { CHAT } from "./scenarios.ts";
import { PASSWORD, startStandIn, WEBSITE, type LogEntry, type Settings } from "./server.ts";

let server: Server;
let base: string;
const COOKIES = "appa_session=stand-in-session; appa_google=stand-in-google";

beforeAll(async () => {
  server = await startStandIn(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());
beforeEach(async () => {
  await fetch(`${base}/stand-in/reset`, { method: "POST" });
  await configure({ speed: 100 });
});

const configure = (changes: Partial<Settings>) =>
  fetch(`${base}/stand-in/settings`, { method: "POST", body: JSON.stringify(changes) });
const get = (path: string, headers: Record<string, string> = { Cookie: COOKIES }) =>
  fetch(base + path, { headers, redirect: "manual" });
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(base + path, {
    method: "POST",
    headers: { Cookie: COOKIES, Origin: WEBSITE, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
async function refusal(reply: Response) {
  const { error } = (await reply.json()) as { error: { code: ErrorCode; message: string; request_id: string } };
  expect(reply.status).toBe(ERRORS[error.code].status);
  expect(error.message).toBeTruthy();
  expect(error.request_id).toBe(reply.headers.get("x-request-id"));
  return error.code;
}

const SOURCE = { title: "A page", url: "https://example.com/page" };
const NOTE = { note_id: "20270110-031500-k7f2q9", title: "Short title", body: "Text", sources: [SOURCE] };
const DRAFT = { question: "What?", answer: "This.", sources: [SOURCE], mode: "summary" };

describe("W31 the routes answer as the contract says", () => {
  test("health, session and options", async () => {
    expect(await (await get("/api/health")).json()).toEqual({ status: "ok", version: "2.0.0" });
    expect(await (await get("/api/session")).json()).toEqual({ signed_in: true, google_connected: true });
    expect(await (await get("/api/session", {})).json()).toEqual({
      signed_in: false,
      google_connected: false,
    });
    const reply = await get("/api/options");
    expect(reply.headers.get("cache-control")).toBe("no-store");
    const options = (await reply.json()) as { personas: unknown[]; default_persona: string };
    expect(options.personas).toHaveLength(9);
    expect(options.default_persona).toBe("personal-research-analyst");
  });

  test("login and logout set and clear the cookies", async () => {
    const good = await post("/api/login", { password: PASSWORD });
    expect(await good.json()).toEqual({ ok: true });
    expect(good.headers.get("set-cookie")).toMatch(/^appa_session=.+HttpOnly; SameSite=Lax/);
    expect(await refusal(await post("/api/login", { password: "no" }))).toBe("wrong_password");
    const out = await post("/api/logout", {}, { Cookie: "" });
    expect(out.status).toBe(200);
    expect(out.headers.getSetCookie()).toHaveLength(3);
  });

  test("Google's pages redirect with each result", async () => {
    expect((await get("/api/google/connect")).headers.get("location")).toBe(
      `${WEBSITE}/api/google/callback`,
    );
    for (const google of ["connected", "cancelled", "failed"] as const) {
      await configure({ google });
      const back = await get("/api/google/callback");
      expect(back.status).toBe(302);
      expect(back.headers.get("location")).toBe(`${WEBSITE}/?google=${google}`);
    }
    expect((await get("/api/google/connect", {})).headers.get("location")).toBe(`${WEBSITE}/`);
    expect(await (await post("/api/google/disconnect", {})).json()).toEqual({ ok: true });
  });

  test("the chat stream has the contract's events, in order", async () => {
    const reply = await post("/api/chat", { message: "Hello" });
    expect(reply.headers.get("content-type")).toBe("text/event-stream");
    expect(reply.headers.get("x-accel-buffering")).toBe("no");
    const blocks = (await reply.text()).split("\n\n").filter((block) => block && !block.startsWith(":"));
    for (const block of blocks) expect(block).toMatch(/^event: \w+\ndata: \{.*\}$/);
    const names = blocks.map((block) => block.split("\n")[0].slice(7));
    expect(names[0]).toBe("status");
    expect(names.slice(-2)).toEqual(["answer", "done"]);
    const plain = await post("/api/chat", { message: "Hello" }, { Accept: "application/json" });
    expect(Object.keys((await plain.json()) as object).sort()).toEqual(
      ["incomplete", "model", "provider", "sources", "text", "used_google"],
    );
  });

  test("draft, fallback, save, retry and conflict", async () => {
    const draft = (await (await post("/api/notes/draft", DRAFT)).json()) as typeof NOTE & { fallback: boolean };
    expect(draft.note_id).toMatch(/^\d{8}-\d{6}-[a-z0-9]{6}$/);
    expect(draft.fallback).toBe(false);
    expect(draft.sources).toEqual([SOURCE]);
    await configure({ draft: "fallback" });
    expect(await (await post("/api/notes/draft", DRAFT)).json()).toMatchObject({ fallback: true, body: "This." });
    const { note_id, title, body, sources } = draft;
    const note = { note_id, title, body, sources };
    const saved = { status: "saved", note_id: draft.note_id };
    expect(await (await post("/api/notes", note)).json()).toEqual(saved);
    expect(await (await post("/api/notes", note)).json()).toEqual(saved);
    expect(await refusal(await post("/api/notes", { ...note, title: "Changed" }))).toBe("note_conflict");
  });
});

describe("W31 the checks refuse what the contract refuses", () => {
  const long = (length: number) => "a".repeat(length);
  const chat = (changes: object) => ["/api/chat", { message: "Hi", ...changes }] as const;
  const note = (changes: object) => ["/api/notes", { ...NOTE, ...changes }] as const;
  const draft = (changes: object) => ["/api/notes/draft", { ...DRAFT, ...changes }] as const;
  test.each([
    ["an unknown chat field", ...chat({ mode: "deep" })],
    ["an unknown history field", ...chat({ history: [{ role: "user", content: "a", at: 1 }] })],
    ["an unknown source field", ...draft({ sources: [{ ...SOURCE, id: 1 }] })],
    ["an unknown note field", ...note({ fallback: false })],
    ["an unknown login field", "/api/login", { password: PASSWORD, name: "x" }],
    ["broken JSON", "/api/chat", "{"],
    ["spaces only", ...chat({ message: "  \n" })],
    ["8,001 characters", ...chat({ message: long(8001) })],
    ["41 history items", ...chat({ history: Array(41).fill({ role: "user", content: "a" }) })],
    ["a history text of 60,001", ...chat({ history: [{ role: "user", content: long(60001) }] })],
    ["sources on a question", ...chat({ history: [{ role: "user", content: "a", sources: [] }] })],
    ["an unknown role", ...chat({ history: [{ role: "system", content: "a" }] })],
    ["an unknown persona", ...chat({ persona: "nobody" })],
    ["an unknown time zone", ...chat({ timezone: "Mars/Base" })],
    ["11 sources", ...draft({ sources: Array(11).fill(SOURCE) })],
    ["a javascript: source", ...draft({ sources: [{ title: "x", url: "javascript:alert(1)" }] })],
    ["a source title of 301", ...draft({ sources: [{ ...SOURCE, title: long(301) }] })],
    ["an unknown mode", ...draft({ mode: "deep" })],
    ["a note title of 61", ...note({ title: long(61) })],
    ["an empty note title", ...note({ title: " " })],
    ["an empty note", ...note({ body: "\n" })],
    ["a wrong note ID", ...note({ note_id: "20270110-031500-K7F2Q9" })],
    ["an impossible date", ...note({ note_id: "20270230-031500-k7f2q9" })],
    ["a note that's too long", ...note({ body: long(18000) })],
  ])("%s", async (_name, path, body) => {
    expect(await refusal(await post(path, body))).toBe("invalid_request");
  });

  test("the limits themselves are accepted, and an emoji counts as one", async () => {
    const history = Array.from({ length: 40 }, (_, i) =>
      i % 2 ? { role: "assistant", content: "b", sources: [{ ...SOURCE, read: true }] } : { role: "user", content: "a" },
    );
    const reply = await post("/api/chat", { message: "🕶".repeat(8000), history, timezone: "Asia/Manila" });
    expect(reply.status).toBe(200);
    await reply.body?.cancel();
    expect(checkNote({ ...NOTE, title: "🕶".repeat(60) }).title).toHaveLength(120);
  });

  test("a wrong or missing Origin, no session, a large body, a wrong path or method", async () => {
    expect(await refusal(await post("/api/chat", { message: "Hi" }, { Origin: "http://127.0.0.1:5173" }))).toBe("bad_origin");
    expect(await refusal(await post("/api/logout", {}, { Origin: "" }))).toBe("bad_origin");
    expect(await refusal(await get("/api/options", {}))).toBe("not_signed_in");
    for (const path of ["/api/chat", "/api/notes", "/api/notes/draft", "/api/google/disconnect"])
      expect(await refusal(await post(path, {}, { Cookie: "" }))).toBe("not_signed_in");
    expect(await refusal(await post("/api/chat", { message: "a".repeat(256 * 1024) }))).toBe("too_large");
    expect(await refusal(await get("/api/nothing"))).toBe("not_found");
    expect(await refusal(await get("/api/chat"))).toBe("not_found");
  });
});

describe("W31 the scenarios", () => {
  test("every error code can be given by a route and inside the stream", async () => {
    for (const code of Object.keys(ERRORS) as ErrorCode[]) {
      await configure({ faults: { "/api/options": { kind: code } } });
      expect(await refusal(await get("/api/options"))).toBe(code);
      await configure({ chat: `error_${code}` });
      const text = await (await post("/api/chat", { message: "Hi" })).text();
      expect(text).toContain(`event: error\ndata: {"error":{"code":"${code}"`);
    }
  });

  test("a fault can pass after a number of times", async () => {
    await configure({ faults: { "/api/options": { kind: "drop", times: 1 } } });
    await expect(get("/api/options")).rejects.toThrow();
    expect((await get("/api/options")).status).toBe(200);
  });

  const DROPS = ["no_done", "broken_at_once", "broken_halfway"];
  test.each(Object.keys(CHAT).filter((id) => ![...DROPS, "silent"].includes(id)))("%s plays to its end", async (chat) => {
    await configure({ chat, speed: 1000 });
    const text = await (await post("/api/chat", { message: "Hi" })).text();
    expect(text).toMatch(/event: done\ndata: \{\}\n\n$/);
  });
  test.each(DROPS)("%s breaks the connection", async (chat) => {
    await configure({ chat });
    await expect(post("/api/chat", { message: "Hi" }).then((reply) => reply.text())).rejects.toThrow();
  });

  test("a closed connection is written in the log", async () => {
    await configure({ chat: "silent" });
    const stop = new AbortController();
    const reply = await fetch(`${base}/api/chat`, {
      method: "POST",
      signal: stop.signal,
      headers: { Cookie: COOKIES, Origin: WEBSITE },
      body: JSON.stringify({ message: "Hi" }),
    });
    expect(reply.status).toBe(200);
    stop.abort();
    await expect
      .poll(async () => {
        const log = (await (await get("/stand-in/log")).json()) as LogEntry[];
        return log.find((entry) => entry.path === "/api/chat")?.closedByBrowser;
      })
      .toBe(true);
  });
});

test("W31 it answers only on this computer", async () => {
  expect((server.address() as AddressInfo).address).toBe("127.0.0.1");
  const { port } = server.address() as AddressInfo;
  const outside = Object.values(networkInterfaces())
    .flat()
    .find((item) => item && !item.internal && item.family === "IPv4");
  if (outside)
    await expect(fetch(`http://${outside.address}:${port}/api/health`, { signal: AbortSignal.timeout(3000) })).rejects.toThrow();
});
