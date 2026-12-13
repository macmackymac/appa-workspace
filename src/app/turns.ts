// One question with everything that came of it, and the words its steps are shown with.
import type { Failure } from "../api/errors.ts";
import type { Answer, ChatRequest, HistoryItem, Progress } from "../api/types.ts";
import type { SignName } from "../ui/signs.ts";

export type Step = {
  id: string;
  /** The tool's name, or "switch" for the change to the backup AI. */
  name: string;
  state: "running" | "done" | "failed";
  label: string;
};
export type Turn = {
  id: string;
  question: string;
  status: "running" | "answered" | "stopped" | "failed" | "interrupted";
  startedAt: number;
  endedAt?: number;
  steps: Step[];
  /** The last status text, and whether nothing has happened since. */
  said?: string;
  saidLast?: boolean;
  answer?: Answer;
  failure?: Failure;
};

// Steps

const AI_NAMES: Record<string, string> = { gemini: "Gemini", groq: "Groq" };
const aiName = (id: string) => AI_NAMES[id] ?? id;
export const answeredByBackup = (answer: Answer) => answer.provider === "groq";

export function addProgress(turn: Turn, progress: Progress): Turn {
  if (progress.event === "status") return { ...turn, said: progress.text, saidLast: true };
  const step: Step =
    progress.event === "switch"
      ? {
          id: `switch ${turn.steps.length}`,
          name: "switch",
          state: "done",
          label: `${aiName(progress.to)} is answering instead of ${aiName(progress.from)}`,
        }
      : { id: `tool ${progress.id}`, name: progress.name, state: progress.state, label: progress.label };
  const known = turn.steps.some(({ id }) => id === step.id);
  return {
    ...turn,
    saidLast: false,
    steps: known ? turn.steps.map((old) => (old.id === step.id ? step : old)) : [...turn.steps, step],
  };
}

/** The running step the card shows. None while a newer status text is on it. */
export const stepInCard = (turn: Turn) =>
  turn.status === "running" && !turn.saidLast
    ? turn.steps.findLast(({ state }) => state === "running")
    : undefined;

export type StepWords = { title: string; detail: string; sign: SignName; ja?: string };

const KINDS: Record<
  string,
  { sign: SignName; prefix: string; running: string; done: string; failed: string; ja: string }
> = {
  search_web: {
    sign: "water",
    prefix: "Searching: ",
    running: "Searching",
    done: "Searched",
    failed: "Couldn't search",
    ja: "検索",
  },
  read_page: {
    sign: "earth",
    prefix: "Reading ",
    running: "Reading",
    done: "Read",
    failed: "Couldn't read",
    ja: "読む",
  },
};
const PLAIN = { running: "Working", done: "Done", failed: "Failed" };

/** What a running step is called on the card, in one line. */
export function runningWords({ name, label }: Step): string {
  const kind = Object.hasOwn(KINDS, name) ? KINDS[name] : undefined;
  if (!kind || label.startsWith(kind.prefix)) return label || "Working";
  return `${kind.running}: ${label}`;
}

export function stepWords(step: Step, ended: boolean): StepWords {
  const { name, state, label } = step;
  if (name === "switch") return { title: "Changed to the backup AI", detail: label, sign: "air", ja: "切替" };
  const kind = Object.hasOwn(KINDS, name) ? KINDS[name] : undefined;
  const sign = kind?.sign ?? "air";
  if (ended && state === "running") return { title: "Not finished", detail: runningWords(step), sign };
  if (!kind) return { title: label || "A step", detail: PLAIN[state], sign };
  return {
    title: kind[state],
    detail: label.startsWith(kind.prefix) ? label.slice(kind.prefix.length) : label,
    sign,
    ...(state === "done" ? { ja: kind.ja } : {}),
  };
}

const several = (count: number, one: string, more: string) => `${count} ${count === 1 ? one : more}`;

/** The folded line above an answer, such as "1 search, 2 pages read". */
export function stepSummary(steps: Step[]): string {
  const done = steps.filter(({ state, name }) => state === "done" && name !== "switch");
  const searches = done.filter(({ name }) => name === "search_web").length;
  const pages = done.filter(({ name }) => name === "read_page").length;
  const others = done.length - searches - pages;
  return (
    [
      searches && several(searches, "search", "searches"),
      pages && several(pages, "page read", "pages read"),
      others && several(others, "other step", "other steps"),
    ]
      .filter(Boolean)
      .join(", ") || (steps.length ? "Steps" : "No searches")
  );
}

/** Asking again could save the same file a second time. */
export const mayHaveSavedToDrive = (turn: Turn) =>
  turn.steps.some(({ name }) => name === "save_to_google_drive");

export function duration(ms: number, long = false): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds >= 60) return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
  return long ? several(seconds, "second", "seconds") : `${seconds} s`;
}

// What is sent

export const MAX_MESSAGE = 8000;
const MAX_HISTORY_TEXT = 60_000;
const MAX_HISTORY_ITEMS = 40;
const MAX_REQUEST_BYTES = 240_000;

/** Characters as the backend counts them: an emoji is one. */
export const count = (text: string) => [...text].length;
const bytes = (request: ChatRequest) => new TextEncoder().encode(JSON.stringify(request)).length;

/** The question with as much of the finished chat as fits, newest first to stay. */
export function buildRequest(
  turns: Turn[],
  message: string,
  persona: string | undefined,
  timezone: string | undefined,
): ChatRequest {
  const pairs = turns
    .flatMap(({ status, question, answer }): [HistoryItem, HistoryItem][] =>
      status === "answered" &&
      answer &&
      count(question) <= MAX_HISTORY_TEXT &&
      count(answer.text) <= MAX_HISTORY_TEXT
        ? [
            [
              { role: "user", content: question },
              { role: "assistant", content: answer.text, sources: answer.sources },
            ],
          ]
        : [],
    )
    .slice(-MAX_HISTORY_ITEMS / 2);
  for (;;) {
    const request: ChatRequest = {
      message,
      history: pairs.flat(),
      ...(persona ? { persona } : {}),
      ...(timezone ? { timezone } : {}),
    };
    if (!pairs.length || bytes(request) < MAX_REQUEST_BYTES) return request;
    pairs.shift();
  }
}
