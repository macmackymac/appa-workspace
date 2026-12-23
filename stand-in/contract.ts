// The request rules of the API contract, checked the same way the real backend checks them.
// Development only. Nothing in this folder is part of the built website.

export type ErrorCode =
  | "invalid_request"
  | "not_signed_in"
  | "wrong_password"
  | "bad_origin"
  | "not_found"
  | "note_conflict"
  | "too_large"
  | "inbox_unavailable"
  | "inbox_access"
  | "llm_unavailable"
  | "not_configured"
  | "internal";

export const ERRORS: Record<ErrorCode, { status: number; message: string }> = {
  invalid_request: { status: 400, message: "Something in the request isn't right." },
  not_signed_in: { status: 401, message: "Please sign in again." },
  wrong_password: { status: 401, message: "That password isn't right." },
  bad_origin: { status: 403, message: "This request didn't come from the chatbot's own website." },
  not_found: { status: 404, message: "That address doesn't exist." },
  note_conflict: { status: 409, message: "A different note with this ID already exists." },
  too_large: { status: 413, message: "That request is too large." },
  inbox_unavailable: { status: 502, message: "The vault inbox couldn't be reached." },
  inbox_access: { status: 502, message: "The vault inbox refused access. Check the token." },
  llm_unavailable: { status: 503, message: "The AI services are busy. Try again in a minute." },
  not_configured: { status: 503, message: "A required setting is missing." },
  internal: { status: 500, message: "Something went wrong in the backend." },
};

export class Refused extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message?: string) {
    super(message ?? ERRORS[code].message);
    this.code = code;
  }
}

export const MAX_BODY_BYTES = 256 * 1024;

export const PERSONAS = [
  "Creative Director",
  "Lead Developer",
  "Learning and Development",
  "Personal Assistant",
  "Personal Research Analyst",
  "Work Coach",
  "Work Data Analyst",
  "Work Senior Team Advisor",
  "Work secretary",
].map((name) => ({ id: name.toLowerCase().replaceAll(" ", "-"), name }));
export const DEFAULT_PERSONA = "personal-research-analyst";

export type Source = { title: string; url: string; read?: boolean };
export type HistoryItem = { role: "user" | "assistant"; content: string; sources?: Source[] };
export type ChatRequest = {
  message: string;
  history: HistoryItem[];
  persona: string;
  timezone: string;
  ai: string;
};
export type DraftRequest = {
  question: string;
  answer: string;
  sources: Source[];
  mode: "summary" | "full";
};
export type NoteRequest = { note_id: string; title: string; body: string; sources: Source[] };

const bad = (message: string): never => {
  throw new Refused("invalid_request", message);
};

/** Characters as the backend counts them: an emoji is one. */
export const count = (text: string) => [...text].length;

type Fields = Record<string, unknown>;

function object(value: unknown, where: string, allowed: string[]): Fields {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return bad(`${where} must be an object.`);
  for (const key of Object.keys(value))
    if (!allowed.includes(key)) bad(`Unknown field: ${key.slice(0, 40)}.`);
  return value as Fields;
}

function text(value: unknown, where: string, max: number, min = 0): string {
  if (typeof value !== "string") return bad(`${where} must be text.`);
  if (count(value) < min) bad(`${where} is empty.`);
  if (count(value) > max) bad(`${where} is longer than ${max} characters.`);
  return value;
}

function sources(value: unknown): Source[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return bad("Sources must be a list.");
  if (value.length > 10) bad("There are more than 10 sources.");
  return value.map((item) => {
    const fields = object(item, "A source", ["title", "url", "read"]);
    const url = text(fields.url, "A source address", 2000, 1);
    if (!/^https?:\/\//i.test(url) || !URL.canParse(url)) bad("A source address isn't http or https.");
    if (fields.read !== undefined && typeof fields.read !== "boolean") bad("Read must be true or false.");
    return { title: text(fields.title, "A source title", 300, 1), url };
  });
}

export function checkLogin(body: unknown): { password: string } {
  const fields = object(body, "The request", ["password"]);
  return { password: text(fields.password, "The password", 1000) };
}

export function checkChat(body: unknown): ChatRequest {
  const fields = object(body, "The request", ["message", "history", "persona", "timezone", "ai"]);
  const message = text(fields.message, "The message", 8000, 1);
  if (!message.trim()) bad("The message is empty.");

  const history = fields.history ?? [];
  if (!Array.isArray(history)) return bad("History must be a list.");
  if (history.length > 40) bad("The history has more than 40 items.");
  const items = history.map((item): HistoryItem => {
    const part = object(item, "A history item", ["role", "content", "sources"]);
    if (part.role !== "user" && part.role !== "assistant") return bad("A history role isn't known.");
    if (part.role === "user" && part.sources !== undefined)
      bad("Sources are allowed only on answers.");
    const content = text(part.content, "A history text", 60000);
    return part.sources === undefined
      ? { role: part.role, content }
      : { role: part.role, content, sources: sources(part.sources) };
  });

  const persona = fields.persona === undefined ? DEFAULT_PERSONA : text(fields.persona, "The persona", 200);
  if (!PERSONAS.some((known) => known.id === persona)) bad("That persona doesn't exist.");

  const timezone = fields.timezone === undefined ? "UTC" : text(fields.timezone, "The time zone", 100, 1);
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  } catch {
    bad("That time zone doesn't exist.");
  }
  const ai = fields.ai === undefined ? "auto" : text(fields.ai, "The AI choice", 20, 1);
  if (!["auto", "gemini", "groq", "nemotron", "glm-5.3", "glm-flash", "openllm"].includes(ai)) bad("That AI choice doesn't exist.");
  return { message, history: items, persona, timezone, ai };
}

export function checkDraft(body: unknown): DraftRequest {
  const fields = object(body, "The request", ["question", "answer", "sources", "mode"]);
  const mode = fields.mode;
  if (mode !== "summary" && mode !== "full") return bad("The mode must be summary or full.");
  return {
    question: text(fields.question, "The question", 8000, 1),
    answer: text(fields.answer, "The answer", 60000, 1),
    sources: sources(fields.sources),
    mode,
  };
}

const NOTE_ID = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})-[a-z0-9]{6}$/;

export function noteTime(noteId: string): string | null {
  const parts = NOTE_ID.exec(noteId);
  if (!parts) return null;
  const iso = `${parts[1]}-${parts[2]}-${parts[3]}T${parts[4]}:${parts[5]}:${parts[6]}Z`;
  const time = new Date(iso);
  return !Number.isNaN(time.getTime()) && time.toISOString() === iso.replace("Z", ".000Z") ? iso : null;
}

export function checkNote(body: unknown): NoteRequest {
  const fields = object(body, "The request", ["note_id", "title", "body", "sources"]);
  const noteId = text(fields.note_id, "The note ID", 100, 1);
  if (!noteTime(noteId)) bad("The note ID isn't valid.");
  const title = text(fields.title, "The title", 10000).replace(/\s+/g, " ").trim();
  if (!title) bad("The title is empty.");
  if (count(title) > 60) bad("The title is longer than 60 characters.");
  const noteBody = text(fields.body, "The summary", 1000000).replaceAll("\r\n", "\n");
  if (!noteBody.trim()) bad("The summary is empty.");
  const note = { note_id: noteId, title, body: noteBody, sources: sources(fields.sources) };
  const over = escapedSize(noteFile(note)) - 17999;
  if (over > 0) bad(`The note is too long by ${over} bytes. Shorten the summary or leave out a source.`);
  return note;
}

/** The file the backend writes to the inbox. */
export function noteFile(note: NoteRequest): string {
  const lines = [
    "---",
    `appa_id: ${JSON.stringify(note.note_id)}`,
    `title: ${JSON.stringify(note.title)}`,
    `created: ${JSON.stringify(noteTime(note.note_id))}`,
    "---",
    "From: APPA Chatbot",
    "",
    note.body,
  ];
  if (note.sources.length)
    lines.push(
      "",
      "Sources:",
      ...note.sources.map((source) => `- ${source.title.replace(/\s+/g, " ")}: ${source.url}`),
    );
  return lines.join("\n") + "\n";
}

/** Size after the Obsidian plugin's escaping, as the contract describes it. */
export function escapedSize(file: string): number {
  const hits = (pattern: RegExp) => file.match(pattern)?.length ?? 0;
  return (
    Buffer.byteLength(file) +
    3 * hits(/[<>]/g) +
    hits(/`/g) +
    2 * hits(/\[\[|%%/g) +
    hits(/!\[/g) +
    hits(/^~~~/gm)
  );
}
