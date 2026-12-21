import { describe, expect, test } from "vitest";
import { checkChat } from "../../stand-in/contract.ts";
import type { Progress } from "../api/types.ts";
import {
  addProgress,
  buildRequest,
  count,
  duration,
  fallbackWords,
  runningWords,
  stepInCard,
  stepSummary,
  stepWords,
  type Turn,
} from "./turns.ts";

const sources = [{ title: "Page", url: "https://example.com/a", read: true }];
const turn = (question: string, text = "answer", changes: Partial<Turn> = {}): Turn => ({
  id: question,
  question,
  status: "answered",
  startedAt: 0,
  steps: [],
  answer: { text, sources, provider: "gemini", model: "m", used_google: false, incomplete: false },
  ...changes,
});
const build = (turns: Turn[], message = "next") => {
  const request = buildRequest(turns, message, "work-coach", "Asia/Manila");
  checkChat(JSON.parse(JSON.stringify(request))); // The stand-in would accept it.
  return request;
};
const bytesIn = (text: string) => new TextEncoder().encode(text).length;
const size = (value: unknown) => bytesIn(JSON.stringify(value));

describe("W5 the history", () => {
  test("holds the pairs in order, each answer with its sources as received", () => {
    expect(build([turn("one", "first"), turn("two", "second")])).toEqual({
      message: "next",
      history: [
        { role: "user", content: "one" },
        { role: "assistant", content: "first", sources },
        { role: "user", content: "two" },
        { role: "assistant", content: "second", sources },
      ],
      persona: "work-coach",
      timezone: "Asia/Manila",
    });
  });
  test("leaves out what is unknown", () => {
    expect(buildRequest([], "next", undefined, undefined)).toEqual({ message: "next", history: [] });
  });
  test.each(["stopped", "failed", "interrupted"] as const)("leaves out a %s question", (status) => {
    const { history } = build([turn("one"), turn("two", "", { status, answer: undefined })]);
    expect(history.map(({ content }) => content)).toEqual(["one", "answer"]);
  });
  test("keeps 20 pairs and drops the 21st, oldest first", () => {
    const turns = Array.from({ length: 21 }, (_, i) => turn(`q${i}`));
    expect(build(turns.slice(1)).history).toHaveLength(40);
    expect(build(turns).history).toHaveLength(40);
    expect(build(turns).history[0].content).toBe("q1");
  });
  test.each(["a", "あ", "🕶"])("keeps a text of 60,000 %s and leaves out 60,001", (letter) => {
    const only = (length: number) => build([turn("long", letter.repeat(length))]).history.length;
    // 60,000 emoji are 240,000 bytes, which is over the other limit.
    expect(only(60_000)).toBe(letter === "🕶" ? 0 : 2);
    expect(only(60_001)).toBe(0);
  });
  test.each(["a", "あ"])("stays under 240,000 bytes with %s, dropping the oldest first", (letter) => {
    const bytes = bytesIn(letter);
    const big = (name: string, room: number) => turn(name, letter.repeat(Math.floor(room / bytes)));
    const turns = [big("one", 59_000), big("two", 59_000), big("three", 59_000), big("four", 59_000)];
    const all = build(turns);
    const left = 239_999 - size(all);
    // Fill up to the last byte below the limit with plain letters in the question.
    const below = build(turns, "next" + "x".repeat(left));
    expect(size(below)).toBe(239_999);
    expect(below.history).toHaveLength(8);
    const above = build(turns, "next" + "x".repeat(left + 1));
    expect(above.history).toHaveLength(6);
    expect(above.history[0].content).toBe("two");
  });
});

describe("W6 the steps", () => {
  const tool = (id: string, name: string, state: "running" | "done" | "failed", label: string): Progress => ({
    event: "tool",
    id,
    name,
    state,
    label,
  });
  const after = (...events: Progress[]) =>
    events.reduce(addProgress, turn("q", "", { status: "running", answer: undefined }));

  test.each([
    ["search_web", "running", "Searching: x y", "Searching", "x y", "water"],
    ["search_web", "done", "Searching: x y", "Searched", "x y", "water"],
    ["search_web", "failed", "Searching: x y", "Couldn't search", "x y", "water"],
    ["read_page", "running", "Reading example.com", "Reading", "example.com", "earth"],
    ["read_page", "done", "Reading example.com", "Read", "example.com", "earth"],
    ["read_page", "failed", "Reading example.com", "Couldn't read", "example.com", "earth"],
    ["read_page", "done", "Another label", "Read", "Another label", "earth"],
    ["calculate", "done", "Calculating", "Calculating", "Done", "air"],
    ["calculate", "failed", "Calculating", "Calculating", "Failed", "air"],
    ["constructor", "done", "Odd name", "Odd name", "Done", "air"],
  ] as const)("%s %s with '%s'", (name, state, label, title, detail, sign) => {
    const [step] = after(tool("t1", name, state, label)).steps;
    expect(stepWords(step, false)).toMatchObject({ title, detail, sign });
  });
  test("each event updates its own step when two overlap", () => {
    const { steps } = after(
      tool("t1", "read_page", "running", "Reading a"),
      tool("t2", "read_page", "running", "Reading b"),
      tool("t2", "read_page", "failed", "Reading b"),
      tool("t1", "read_page", "done", "Reading a"),
    );
    expect(steps.map((step) => stepWords(step, false).title)).toEqual(["Read", "Couldn't read"]);
  });
  test("the card shows the newest running step, or a newer status", () => {
    const first = tool("t1", "search_web", "running", "Searching: x");
    expect(runningWords(stepInCard(after({ event: "status", text: "Thinking" }, first))!)).toBe("Searching: x");
    expect(stepInCard(after(first, { event: "status", text: "Writing" }))).toBeUndefined();
    expect(stepInCard(after(first, tool("t1", "search_web", "done", "Searching: x")))).toBeUndefined();
  });
  test("a switch away from a picked AI isn't called the backup", () => {
    const [step] = addProgress({ ...turn("q"), ai: "glm-5.3" }, { event: "switch", from: "glm-5.3", to: "gemini" }).steps;
    expect(stepWords(step, false)).toMatchObject({
      title: "Changed AI",
      detail: "Gemini is answering instead of OpenRouter glm-5.3",
    });
  });

  test("the switch names both AIs", () => {
    const [step] = after({ event: "switch", from: "gemini", to: "groq" }).steps;
    expect(stepWords(step, false)).toMatchObject({
      title: "Changed to the backup AI",
      detail: "Groq is answering instead of Gemini",
      sign: "air",
    });
  });
  test("a step still running at the end wasn't finished", () => {
    const [step] = after(tool("t1", "read_page", "running", "Reading a")).steps;
    expect(stepWords(step, true)).toMatchObject({ title: "Not finished", detail: "Reading a" });
  });
  test("the folded line counts only finished steps", () => {
    const { steps } = after(
      tool("t1", "search_web", "done", "x"),
      tool("t2", "read_page", "done", "x"),
      tool("t3", "read_page", "done", "x"),
      tool("t4", "read_page", "failed", "x"),
      { event: "switch", from: "gemini", to: "groq" },
    );
    expect(stepSummary(steps)).toBe("1 search, 2 pages read");
  });
});

test("W7 the time in words", () => {
  expect([0, 1000, 59_999].map((ms) => duration(ms, true))).toEqual(["0 seconds", "1 second", "59 seconds"]);
  expect(duration(102_000, true)).toBe("1 min 42 s");
  expect(duration(24_000)).toBe("24 s");
});

test("W11 an emoji counts as one character", () => {
  expect(count("🕶日a")).toBe(3);
});

describe("the note after a failed pick", () => {
  test.each([
    ["rate_limited", "it has reached its limit"],
    ["auth", "it refused the key"],
    ["model_gone", "the model is no longer offered"],
    ["timeout", "it took too long"],
    ["too_long", "the question is too long for it"],
    ["not_set_up", "it isn't set up"],
    ["bad_request", "it had an error"],
    ["server", "it had an error"],
    ["connection", "it had an error"],
    ["bad_response", "it had an error"],
    ["something new", "it had an error"],
  ])("%s", (reason, words) => {
    const { answer } = turn("q");
    expect(fallbackWords(turn("q", "a", { answer: { ...answer!, fallback: { from: "glm-flash", reason } } }))).toBe(
      `Answered by Gemini. You picked Cloudflare glm-4.7-flash, but ${words}.`,
    );
  });
});
