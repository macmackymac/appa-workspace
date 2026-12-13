// Keeps the open chat in this browser tab, and nowhere else.
import type { Turn } from "./turns.ts";

const CHAT = "appa-chat";
const DRAFT = "appa-draft";
export type Draft = { question: string; persona: string | null };

function put(key: string, value: unknown): boolean {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // Full or blocked. An older copy would be misleading after a reload, so it goes too.
    try {
      sessionStorage.removeItem(key);
    } catch {
      // Blocked altogether: there is nothing to remove.
    }
    return false;
  }
}
function take(key: string): unknown {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

/** Both return false if the browser couldn't keep it. */
export const keepChat = (turns: Turn[]) => put(CHAT, turns);
export const keepDraft = (draft: Draft) => put(DRAFT, draft);

export function forget() {
  try {
    sessionStorage.removeItem(CHAT);
    sessionStorage.removeItem(DRAFT);
  } catch {
    // Blocked, so nothing was kept.
  }
}

/** What an earlier page in this tab left. A question that was running then can't be picked up. */
export function kept(): { turns: Turn[] } & Draft {
  const turns = take(CHAT);
  const draft = take(DRAFT) as Partial<Draft> | null;
  return {
    turns: Array.isArray(turns)
      ? (turns as Turn[]).map((turn) =>
          turn.status === "running" ? { ...turn, status: "interrupted" } : turn,
        )
      : [],
    question: draft?.question ?? "",
    persona: draft?.persona ?? null,
  };
}
