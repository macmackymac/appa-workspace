import { useState } from "react";
import WorkspaceShell from "./components/layout/WorkspaceShell";
import type { NavigationView } from "./types/navigation";
import type { ChatMessage } from "./types/chat";

export default function App() {
  const [activeView, setActiveView] =
    useState<NavigationView>("chat");

  const [messages, setMessages] = useState<ChatMessage[]>([]);

  return (
    <WorkspaceShell
      activeView={activeView}
      onNavigate={setActiveView}
      messages={messages}
      setMessages={setMessages}
    />
  );
}