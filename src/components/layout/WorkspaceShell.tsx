import WorkspaceHeader from "./WorkspaceHeader";
import WorkspaceMain from "./WorkspaceMain";
import WorkspaceStatusBar from "./WorkspaceStatusBar";
import type { NavigationView } from "../../types/navigation";
import type { ChatMessage } from "../../types/chat";

type WorkspaceShellProps = {
  activeView: NavigationView;
  onNavigate: (view: NavigationView) => void;

  messages: ChatMessage[];
  setMessages: React.Dispatch<
    React.SetStateAction<ChatMessage[]>
  >;
};

export default function WorkspaceShell({
  activeView,
  onNavigate,
  messages,
  setMessages,
}: WorkspaceShellProps) {
  return (
    <div className="flex min-h-screen flex-col">
      <WorkspaceHeader />
      <WorkspaceMain
        activeView={activeView}
        onNavigate={onNavigate}
        messages={messages}
        setMessages={setMessages}
      />
      <WorkspaceStatusBar />
    </div>
  );
}