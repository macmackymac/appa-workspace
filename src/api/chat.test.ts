import { describe, expect, test } from "vitest";
import { readEvent, type Outcome } from "./chat.ts";
import { BAD_REPLY } from "./errors.ts";
import { eventReader } from "./stream.ts";
import type { Progress } from "./types.ts";

const answer = {
  text: "重さは80グラム以下が楽です。🕶️ **Good**\n\n次の段落",
  sources: [{ title: "選び方", url: "https://example.com/erabikata", read: true }],
  provider: "groq",
  model: "m",
  used_google: true,
  incomplete: false,
};
const event = (name: string, data: unknown) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
const STREAM = [
  event("status", { text: "Thinking" }),
  ": keep-alive\n\n",
  event("tool", { id: "t1", name: "search_web", state: "running", label: "Searching: ARグラス 🕶️" }),
  event("weather", { text: "unknown" }),
  event("tool", { id: "t1", name: "search_web", state: "done", label: "Searching: ARグラス 🕶️" }),
  event("switch", { from: "gemini", to: "groq" }),
  ": keep-alive\n\n",
  event("answer", answer),
  event("done", {}),
].join("");

function play(pieces: Uint8Array[]) {
  const read = eventReader();
  const progress: Progress[] = [];
  let outcome: Outcome | undefined;
  for (const piece of pieces)
    for (const item of read(piece)) outcome ??= readEvent(item, (step) => progress.push(step));
  return { progress, outcome };
}
const encode = (text: string) => new TextEncoder().encode(text);

describe("W4 the stream gives the same result however it arrives", () => {
  const bytes = encode(STREAM);
  const whole = play([bytes]);

  test("sent whole", () => {
    expect(whole.progress.map((item) => item.event)).toEqual(["status", "tool", "tool", "switch"]);
    expect(whole.progress[1]).toMatchObject({ label: "Searching: ARグラス 🕶️" });
    expect(whole.outcome).toEqual({ ok: true, answer });
  });
  test("cut after every single byte", () => {
    expect(play(Array.from(bytes, (byte) => Uint8Array.of(byte)))).toEqual(whole);
  });
  test("cut in two at every place", () => {
    for (let at = 1; at < bytes.length; at++)
      expect(play([bytes.subarray(0, at), bytes.subarray(at)])).toEqual(whole);
  });
  test("several events together, in uneven pieces", () => {
    const pieces = [];
    for (let at = 0; at < bytes.length; at += 97) pieces.push(bytes.subarray(at, at + 97));
    expect(play(pieces)).toEqual(whole);
  });
  test("with Windows line ends", () => {
    expect(play([encode(STREAM.replaceAll("\n", "\r\n"))])).toEqual(whole);
  });
});

test.each([
  ["broken JSON", "event: answer\ndata: {oops\n\n"],
  ["no text", event("answer", { sources: [] })],
  ["sources that aren't a list", event("answer", { text: "x", sources: "none" })],
  ["an error in another format", event("error", { detail: "SECRET TRACE" })],
])("W25 an answer with %s gets our general sentence", (_, stream) => {
  const { outcome } = play([encode(stream)]);
  expect(outcome).toMatchObject({ ok: false, failure: { message: BAD_REPLY } });
});

test("a step in another format is left out, and the answer still arrives", () => {
  const broken = event("tool", { id: 1 }) + event("status", null) + event("answer", answer);
  expect(play([encode(broken)])).toEqual({ progress: [], outcome: { ok: true, answer } });
});
