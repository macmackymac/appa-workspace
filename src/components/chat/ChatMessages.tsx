import type { ChatMessage } from "../../types/chat";

type ChatMessagesProps = {
  messages: ChatMessage[];
};

export default function ChatMessages({
  messages,
}: ChatMessagesProps) {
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
            className="rounded-lg border p-3"
          >
            <strong>
              {message.role === "user"
                ? "You"
                : "APPA"}
            </strong>

            <p className="mt-1">
              {message.content}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}