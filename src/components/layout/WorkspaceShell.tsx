import WorkspaceHeader from "./WorkspaceHeader";
import WorkspaceMain from "./WorkspaceMain";
import WorkspaceStatusBar from "./WorkspaceStatusBar";

export default function WorkspaceShell() {
  return (
    <>
      <WorkspaceHeader />
      <WorkspaceMain />
      <WorkspaceStatusBar />
    </>
  );
}