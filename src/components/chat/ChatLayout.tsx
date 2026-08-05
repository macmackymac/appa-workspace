import { useState } from "react";
import ChatMessages from "./ChatMessages";
import ChatInput from "./ChatInput";
import type { ChatMessage } from "../../types/chat";
import { getMockResponse } from "../../services/mockChatService";

export default function ChatLayout() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const handleSend = async (text: string) => {
  // Add the user's message
  const userMessage: ChatMessage = {
    id: Date.now(),
    role: "user",
    content: text,
  };

  setMessages((prev) => [...prev, userMessage]);
  setIsThinking(true);

  // Ask the mock service for a response
  const response = await getMockResponse(text);

  // Add APPA's reply
  const assistantMessage: ChatMessage = {
    id: Date.now() + 1,
    role: "assistant",
    content: response,
  };

  setMessages((prev) => [...prev, assistantMessage]);
  setIsThinking(false);
};

  return (
    <div className="flex h-full flex-1 flex-col">
      <header className="border-b px-6 py-4">
        <h2 className="text-xl font-semibold">
          Chat
        </h2>
      </header>

      <ChatMessages
        messages={messages}
        isThinking={isThinking}
      />

      <ChatInput
        onSend={handleSend}
        disabled={isThinking}
      />
    </div>
  );
}