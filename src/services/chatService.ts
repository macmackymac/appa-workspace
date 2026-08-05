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
  const response = await apiRequest<ChatResponse>(
    "/chat",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message,
      }),
    }
  );

  return response.response;
}