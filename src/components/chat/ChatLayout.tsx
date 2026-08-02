import ChatMessages from "./ChatMessages";
import ChatInput from "./ChatInput";
import type { ChatMessage } from "../../types/chat";

type ChatLayoutProps = {
  messages: ChatMessage[];
  setMessages: React.Dispatch<
    React.SetStateAction<ChatMessage[]>
  >;
};

export default function ChatLayout({
  messages,
  setMessages,
}: ChatLayoutProps) {
  return (
    <div className="flex h-full flex-1 flex-col">
      <header className="border-b px-6 py-4">
        <h2 className="text-xl font-semibold">
          Chat
        </h2>
      </header>

      <ChatMessages
        messages={messages}
        />

      <ChatInput
        messages={messages}
        setMessages={setMessages}
        />
    </div>
  );
}