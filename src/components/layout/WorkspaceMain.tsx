import WorkspaceNavigation from "./WorkspaceNavigation";
import WorkspaceContent from "./WorkspaceContent";
import type { NavigationView } from "../../types/navigation";
import type { ChatMessage } from "../../types/chat";

type WorkspaceMainProps = {
  activeView: NavigationView;
  onNavigate: (view: NavigationView) => void;

  messages: ChatMessage[];
  setMessages: React.Dispatch<
    React.SetStateAction<ChatMessage[]>
  >;
};

export default function WorkspaceMain({
  activeView,
  onNavigate,
  messages,
  setMessages,
}: WorkspaceMainProps) {
  return (
    <main className="flex flex-1 overflow-hidden">
      <WorkspaceNavigation
        activeView={activeView}
        onNavigate={onNavigate}
      />

      <WorkspaceContent
        activeView={activeView}
        messages={messages}
        setMessages={setMessages}
      />
    </main>
  );
}