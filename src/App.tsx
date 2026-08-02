import { useState } from "react";
import WorkspaceShell from "./components/layout/WorkspaceShell";
import type { NavigationView } from "./types/navigation";

export default function App() {
  const [activeView, setActiveView] =
    useState<NavigationView>("chat");

  return (
    <WorkspaceShell
      activeView={activeView}
      onNavigate={setActiveView}
    />
  );
}