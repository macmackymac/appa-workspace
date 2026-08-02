import WorkspaceHeader from "./WorkspaceHeader";
import WorkspaceMain from "./WorkspaceMain";
import WorkspaceStatusBar from "./WorkspaceStatusBar";
import type { NavigationView } from "../../types/navigation";

type WorkspaceShellProps = {
  activeView: NavigationView;
  onNavigate: (view: NavigationView) => void;
};

export default function WorkspaceShell({
  activeView,
  onNavigate,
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