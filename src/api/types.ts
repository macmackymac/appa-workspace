// The parts of the API contract the website uses.

export type Persona = { id: string; name: string };
export type Options = {
  personas: Persona[];
  default_persona: string;
  features: { google: boolean; save_to_vault: boolean };
};
export type Session = { signed_in: boolean; google_connected: boolean };

export type Source = { title: string; url: string; read?: boolean };
export type Answer = {
  /** Markdown. Only ever shown through SafeMarkdown. */
  text: string;
  sources: Source[];
  provider: string;
  model: string;
  used_google: boolean;
  incomplete: boolean;
  /** Set when the picked AI failed and another answered. */
  fallback?: { from: string; reason: string };
};
export type HistoryItem =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; sources: Source[] };
export type ChatRequest = {
  message: string;
  history: HistoryItem[];
  persona?: string;
  timezone?: string;
  /** Left out for Auto. */
  ai?: string;
};

/** What can happen before the answer or the error. */
export type Progress =
  | { event: "status"; text: string }
  | { event: "tool"; id: string; name: string; state: "running" | "done" | "failed"; label: string }
  | { event: "switch"; from: string; to: string };

export type DraftRequest = {
  question: string;
  answer: string;
  sources: Source[];
  mode: "summary" | "full";
};
export type Draft = { note_id: string; title: string; body: string; fallback: boolean };
export type NoteRequest = { note_id: string; title: string; body: string; sources: Source[] };
