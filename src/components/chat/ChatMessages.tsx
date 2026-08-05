import { useEffect, useRef } from "react";
import type { ChatMessage } from "../../types/chat";

type ChatMessagesProps = {
  messages: ChatMessage[];
  isThinking: boolean;
};

export default function ChatMessages({
  messages,
  isThinking,
}: ChatMessagesProps) {

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
  bottomRef.current?.scrollIntoView({
    behavior: "smooth",
  });
}, [messages, isThinking]);

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-gray-500">
          Start a conversation with APPA.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="space-y-4">
        {messages.map((message) => (
          <div
            key={message.id}
            className={`rounded-lg p-3 max-w-[75%] ${
              message.role === "user"
                ? "ml-auto bg-blue-600 text-white"
                : "mr-auto border bg-gray-100"
            }`}
          >
            <div className="mb-2 text-sm font-semibold">
              {message.role === "user"
                ? "🙂 You"
                : "🤖 APPA"}
            </div>

            <p className="whitespace-pre-wrap break-words">
              {message.content}
            </p>
          </div>
        ))}
        {isThinking && (
          <div className="mr-auto max-w-[75%] rounded-lg border bg-gray-100 p-3">
            <div className="mb-2 text-sm font-semibold">
              🤖 APPA
            </div>

            <p className="italic text-gray-500">
              Thinking...
            </p>
          </div>
        )}
      </div>

      <div ref={bottomRef} />
    </div>
  );
}