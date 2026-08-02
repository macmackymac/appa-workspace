export default function WorkspaceNavigation() {
  return (
    <aside className="w-64 border-r bg-gray-50 p-6">
      <nav>
        <ul className="space-y-4">
          <li className="cursor-pointer rounded-lg px-3 py-2 hover:bg-gray-200">
            💬 Chat
          </li>

          <li className="cursor-pointer rounded-lg px-3 py-2 hover:bg-gray-200">
            🎭 Personas
          </li>

          <li className="cursor-pointer rounded-lg px-3 py-2 hover:bg-gray-200">
            ☁ Google
          </li>

          <li className="cursor-pointer rounded-lg px-3 py-2 hover:bg-gray-200">
            🛠 Tools
          </li>

          <li className="cursor-pointer rounded-lg px-3 py-2 hover:bg-gray-200">
            ⚙ Settings
          </li>
        </ul>
      </nav>
    </aside>
  );
}