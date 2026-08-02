import WorkspaceNavigation from "./WorkspaceNavigation";
import WorkspaceContent from "./WorkspaceContent";

export default function WorkspaceMain() {
  return (
    <main className="flex flex-1">
      <WorkspaceNavigation />
      <WorkspaceContent />
    </main>
  );
}