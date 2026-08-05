import { apiRequest } from "./api";

export type ChatRequest = {
  message: string;
};

export type ChatResponse = {
  response: string;
};

export async function sendMessage(
  message: string
): Promise<string> {
  // Temporary implementation.
  // EO-007D will replace this with the real backend endpoint.

  return Promise.resolve(
    `APPA received: ${message}`
  );
}