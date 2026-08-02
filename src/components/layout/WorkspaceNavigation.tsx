import type { NavigationView } from "../../types/navigation";

type WorkspaceNavigationProps = {
  activeView: NavigationView;
  onNavigate: (view: NavigationView) => void;
};

const navigationItems: {
  id: NavigationView;
  label: string;
  icon: string;
}[] = [
  { id: "chat", label: "Chat", icon: "💬" },
  { id: "personas", label: "Personas", icon: "🎭" },
  { id: "google", label: "Google", icon: "☁" },
  { id: "tools", label: "Tools", icon: "🛠" },
  { id: "settings", label: "Settings", icon: "⚙" },
];

export default function WorkspaceNavigation({
  activeView,
  onNavigate,
}: WorkspaceNavigationProps) {
  return (
    <aside className="w-64 border-r bg-gray-50 p-6">
      <nav>
        <ul className="space-y-2">
          {navigationItems.map((item) => (
            <li key={item.id}>
              <button
                onClick={() => onNavigate(item.id)}
                className={`w-full rounded-lg px-3 py-2 text-left transition ${
                  activeView === item.id
                    ? "bg-gray-300 font-semibold"
                    : "hover:bg-gray-200"
                }`}
              >
                {item.icon} {item.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}