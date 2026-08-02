import WorkspaceHeader from "./WorkspaceHeader";
import WorkspaceMain from "./WorkspaceMain";
import WorkspaceStatusBar from "./WorkspaceStatusBar";

export default function WorkspaceShell() {
  return (
    <div className="flex min-h-screen flex-col">
      <WorkspaceHeader />
      <WorkspaceMain />
      <WorkspaceStatusBar />
    </div>
  );
}