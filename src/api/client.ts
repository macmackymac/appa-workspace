import { badReply, isRecord, noConnection, readFailure, type Failure } from "./errors.ts";
import type { Draft, DraftRequest, NoteRequest, Options, Persona, Session } from "./types.ts";

export type Reply<T> = { ok: true; data: T } | { ok: false; failure: Failure };

const SHORT_WAIT = 20_000;
const NOTE_WAIT = 90_000;

type Call = { body?: unknown; signal?: AbortSignal; timeout?: number };

/** One request and one JSON answer. Never throws: every problem comes back as a Failure. */
async function request<T>(
  method: "GET" | "POST",
  path: string,
  read: (data: unknown) => T | null,
  { body, signal, timeout = SHORT_WAIT }: Call = {},
): Promise<Reply<T>> {
  const limit = AbortSignal.timeout(timeout);
  let status: number;
  let text: string;
  try {
    const response = await fetch(path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      signal: signal ? AbortSignal.any([signal, limit]) : limit,
      ...(body === undefined
        ? {}
        : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    status = response.status;
    text = await response.text();
  } catch {
    return { ok: false, failure: noConnection };
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, failure: badReply };
  }
  if (status !== 200) return { ok: false, failure: readFailure(data) };
  const result = read(data);
  return result === null ? { ok: false, failure: badReply } : { ok: true, data: result };
}

const readOk = (data: unknown) => (isRecord(data) && data.ok === true ? true : null);

function readSession(data: unknown): Session | null {
  if (!isRecord(data)) return null;
  const { signed_in, google_connected } = data;
  return typeof signed_in === "boolean" && typeof google_connected === "boolean"
    ? { signed_in, google_connected }
    : null;
}

function readOptions(data: unknown): Options | null {
  if (!isRecord(data) || !Array.isArray(data.personas) || !isRecord(data.features)) return null;
  const personas = data.personas.filter(
    (item): item is Persona =>
      isRecord(item) && typeof item.id === "string" && typeof item.name === "string",
  );
  if (!personas.length || typeof data.default_persona !== "string") return null;
  return {
    personas: personas.map(({ id, name }) => ({ id, name })),
    default_persona: data.default_persona,
    features: {
      google: data.features.google === true,
      save_to_vault: data.features.save_to_vault === true,
    },
  };
}

function readDraft(data: unknown): Draft | null {
  if (!isRecord(data)) return null;
  const { note_id, title, body, fallback } = data;
  return typeof note_id === "string" && note_id && typeof title === "string" && typeof body === "string"
    ? { note_id, title, body, fallback: fallback === true }
    : null;
}
const readSaved = (data: unknown) => (isRecord(data) && data.status === "saved" ? true : null);

export const getSession = () => request("GET", "/api/session", readSession);
export const getOptions = () => request("GET", "/api/options", readOptions);
export const login = (password: string) =>
  request("POST", "/api/login", readOk, { body: { password } });
export const logout = () => request("POST", "/api/logout", readOk, { body: {} });
export const disconnectGoogle = () => request("POST", "/api/google/disconnect", readOk, { body: {} });
export const draftNote = (body: DraftRequest, signal: AbortSignal) =>
  request("POST", "/api/notes/draft", readDraft, { body, signal, timeout: NOTE_WAIT });
export const saveNote = (body: NoteRequest) =>
  request("POST", "/api/notes", readSaved, { body, timeout: NOTE_WAIT });
