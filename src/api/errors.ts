// Every problem the website can show, in plain words.

/** The contract's 12 codes, with our own sentence for when the backend sends none. */
export const SENTENCES = {
  invalid_request: "The chatbot couldn't use that request.",
  not_signed_in: "You've been signed out. Sign in again to carry on.",
  wrong_password: "That password isn't right. Try again.",
  bad_origin: "The chatbot refused this request because of the address it came from.",
  not_found: "The chatbot doesn't know that request.",
  note_conflict: "An earlier version of this note was already sent.",
  too_large: "That's too much text to send at once.",
  inbox_unavailable: "The vault inbox couldn't be reached.",
  inbox_access: "The vault inbox refused access.",
  llm_unavailable: "The AI services are busy. Try again in a minute.",
  not_configured: "The chatbot isn't set up yet.",
  internal: "Something went wrong in the chatbot.",
} as const;

export const NO_CONNECTION = "The chatbot can't be reached. Check your connection.";
export const BAD_REPLY = "The chatbot sent an answer this website can't read. Try again.";

export const CONNECTION_LOST = "The connection was lost before the answer arrived.";

export type ErrorCode = keyof typeof SENTENCES;
export type Failure = {
  /** A code from the contract, or one of our own for problems outside it. */
  code: ErrorCode | "no_connection" | "connection_lost" | "bad_reply";
  /** Plain text. Show it as text, never as HTML or Markdown. */
  message: string;
  requestId?: string;
};

export const noConnection: Failure = { code: "no_connection", message: NO_CONNECTION };
export const connectionLost: Failure = { code: "connection_lost", message: CONNECTION_LOST };
export const badReply: Failure = { code: "bad_reply", message: BAD_REPLY };

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Reads the contract's error format. Anything else becomes our general sentence. */
export function readFailure(body: unknown): Failure {
  if (!isRecord(body) || !isRecord(body.error)) return badReply;
  const { code, message, request_id: requestId } = body.error;
  if (typeof code !== "string" || !Object.hasOwn(SENTENCES, code)) return badReply;
  return {
    code: code as ErrorCode,
    message:
      typeof message === "string" && message.trim() ? message : SENTENCES[code as ErrorCode],
    ...(typeof requestId === "string" && requestId ? { requestId } : {}),
  };
}
