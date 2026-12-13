// A note on its way to the vault. There is at most one per answer.
import type { Failure } from "../api/errors.ts";
import type { Answer } from "../api/types.ts";
import { count, type Turn } from "./turns.ts";

export type VaultNote = {
  step: "edit" | "sources" | "confirm" | "sent";
  /** Missing until the draft has arrived. */
  noteId?: string;
  title: string;
  body: string;
  /** One per source of the answer. */
  ticks: boolean[];
  /** The summary didn't work, so this is the full answer. */
  fallback: boolean;
  /** This note_id was used for another version, so it's never sent again. */
  conflict?: boolean;
  busy?: "drafting" | "sending";
  failure?: Failure;
  sentAt?: number;
};

/** The draft doesn't say which sources were read, so the ticks come from the answer. */
export const blankNote = ({ sources }: Answer): VaultNote => ({
  step: "edit",
  title: "",
  body: "",
  ticks: sources.map(({ read }) => read === true),
  fallback: false,
});

export const MAX_TITLE = 60;
/** The title as the backend saves it. */
export const cleanTitle = (title: string) => title.replace(/\s+/g, " ").trim();

export function titleProblem(title: string): string {
  const length = count(cleanTitle(title));
  if (!length) return "The note needs a title.";
  return length > MAX_TITLE ? `Shorten the title to ${MAX_TITLE} characters.` : "";
}
export const bodyProblem = (body: string) => (body.trim() ? "" : "The note needs a summary.");

/** Once an answer used Google data, every later answer may repeat it. */
export const mayHoldGoogleData = (turns: Turn[], id: string) =>
  turns
    .slice(0, turns.findIndex((turn) => turn.id === id) + 1)
    .some(({ answer }) => answer?.used_google);
