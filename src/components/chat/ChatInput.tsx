import { useState } from "react";
import type { ChatMessage } from "../../types/chat";

type ChatInputProps = {
  setMessages: React.Dispatch<
    React.SetStateAction<ChatMessage[]>
  >;
};

export default function ChatInput({
  setMessages,
}: ChatInputProps) {
  const [message, setMessage] = useState("");

  const handleSend = () => {
    const text = message.trim();

    if (!text) return;

    setMessages((prev) => [
      ...prev,
      {
        id: Date.now(),
        role: "user",
        content: text,
      },
    ]);

    setMessage("");
  };

  return (
    <div className="border-t p-4">
      <div className="flex gap-3">
        <input
          className="flex-1 rounded border px-3 py-2"
          placeholder="Message APPA..."
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              handleSend();
            }
          }}
        />

        <button
          className="rounded border px-4 py-2"
          onClick={handleSend}
        >
          Send
        </button>
      </div>
    </div>
  );
}