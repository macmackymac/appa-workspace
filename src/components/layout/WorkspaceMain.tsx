import WorkspaceNavigation from "./WorkspaceNavigation";
import WorkspaceContent from "./WorkspaceContent";
import type { NavigationView } from "../../types/navigation";

type WorkspaceMainProps = {
  activeView: NavigationView;
  onNavigate: (view: NavigationView) => void;
};

export default function WorkspaceMain({
  activeView,
  onNavigate,
}: WorkspaceMainProps) {
  return (
    <main className="flex flex-1 overflow-hidden">
      <WorkspaceNavigation
        activeView={activeView}
        onNavigate={onNavigate}
      />

      <WorkspaceContent
        activeView={activeView}
      />
    </main>
  );
}