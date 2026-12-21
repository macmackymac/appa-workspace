import { badReply, connectionLost, isRecord, noConnection, readFailure, type Failure } from "./errors.ts";
import { eventReader, type StreamEvent } from "./stream.ts";
import type { Answer, ChatRequest, Progress, Source } from "./types.ts";

/** Nothing for this long, keep-alives included, means the connection is gone. */
export const SILENCE = 45_000;
/** A page that was in the background gets this long to catch up. */
export const CATCH_UP = 15_000;

export type Outcome = { ok: true; answer: Answer } | { ok: false; failure: Failure };

/** Asks one question. Never throws and never asks twice. */
export async function ask(
  request: ChatRequest,
  signal: AbortSignal,
  onProgress: (progress: Progress) => void,
): Promise<Outcome> {
  const connection = new AbortController();
  const cut = () => connection.abort();
  signal.addEventListener("abort", cut);
  if (signal.aborted) cut();

  let silent = false;
  let deadline = Date.now() + SILENCE;
  // While the page is hidden the browser may hold everything back, so only a visible page gives up.
  const clock = setInterval(() => {
    if (document.visibilityState === "hidden" || Date.now() < deadline) return;
    silent = true;
    cut();
  }, 1000);
  const onVisible = () => {
    if (document.visibilityState === "visible") deadline = Math.max(deadline, Date.now() + CATCH_UP);
  };
  document.addEventListener("visibilitychange", onVisible);

  let streaming = false;
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify(request),
      signal: connection.signal,
    });
    if (response.status !== 200) return { ok: false, failure: readFailure(parse(await response.text())) };
    if (!response.body || !response.headers.get("Content-Type")?.startsWith("text/event-stream"))
      return { ok: false, failure: badReply };

    streaming = true;
    const reader = response.body.getReader();
    const read = eventReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return { ok: false, failure: connectionLost };
      deadline = Math.max(deadline, Date.now() + SILENCE);
      for (const event of read(value)) {
        const outcome = readEvent(event, onProgress);
        // The answer is complete here, even if "done" never comes.
        if (outcome) return outcome;
      }
    }
  } catch {
    return { ok: false, failure: streaming || silent ? connectionLost : noConnection };
  } finally {
    clearInterval(clock);
    document.removeEventListener("visibilitychange", onVisible);
    signal.removeEventListener("abort", cut);
    cut();
  }
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Passes a step on, or returns how the question ended. Unknown events are ignored. */
export function readEvent(
  { name, data: text }: StreamEvent,
  onProgress: (progress: Progress) => void,
): Outcome | undefined {
  const data = parse(text);
  if (name === "answer") {
    const answer = readAnswer(data);
    return answer ? { ok: true, answer } : { ok: false, failure: badReply };
  }
  if (name === "error") return { ok: false, failure: readFailure(data) };
  if (!isRecord(data)) return;
  if (name === "status" && typeof data.text === "string") onProgress({ event: "status", text: data.text });
  if (name === "switch" && typeof data.from === "string" && typeof data.to === "string")
    onProgress({ event: "switch", from: data.from, to: data.to });
  if (name === "tool") {
    const { id, name: tool, state, label } = data;
    if (
      typeof id === "string" &&
      typeof tool === "string" &&
      typeof label === "string" &&
      (state === "running" || state === "done" || state === "failed")
    )
      onProgress({ event: "tool", id, name: tool, state, label });
  }
}

const isFallback = (value: unknown): value is NonNullable<Answer["fallback"]> =>
  isRecord(value) && typeof value.from === "string" && typeof value.reason === "string";

/** A source must be a web address, as the contract says. Any other is left out here, so it can't
 *  be clicked, and can't make the backend refuse the next question. */
const isSource = (item: unknown): item is Source =>
  isRecord(item) &&
  typeof item.title === "string" &&
  typeof item.url === "string" &&
  /^https?:\/\//i.test(item.url) &&
  URL.canParse(item.url);

function readAnswer(data: unknown): Answer | null {
  if (!isRecord(data) || typeof data.text !== "string" || !Array.isArray(data.sources)) return null;
  return {
    text: data.text,
    sources: data.sources.filter(isSource),
    provider: String(data.provider ?? ""),
    model: String(data.model ?? ""),
    used_google: data.used_google === true,
    incomplete: data.incomplete === true,
    ...(isFallback(data.fallback) ? { fallback: data.fallback } : {}),
  };
}
