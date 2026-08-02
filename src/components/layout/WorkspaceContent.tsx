import ChatLayout from "../chat/ChatLayout";
import type { NavigationView } from "../../types/navigation";
import type { ChatMessage } from "../../types/chat";

type WorkspaceContentProps = {
  activeView: NavigationView;

  messages: ChatMessage[];
  setMessages: React.Dispatch<
    React.SetStateAction<ChatMessage[]>
  >;
};

const pageContent: Record<
  Exclude<NavigationView, "chat">,
  {
    title: string;
    subtitle: string;
  }
> = {
  personas: {
    title: "Personas",
    subtitle: "Choose the persona you want APPA to use.",
  },
  google: {
    title: "Google Services",
    subtitle: "Connect Gmail, Drive, Calendar and more.",
  },
  tools: {
    title: "Tools",
    subtitle: "Manage the tools available to APPA.",
  },
  settings: {
    title: "Settings",
    subtitle: "Configure your APPA Workspace.",
  },
};

export default function WorkspaceContent({
  activeView,
  messages,
  setMessages,
}: WorkspaceContentProps) {
  if (activeView === "chat") {
  return (
    <section className="flex flex-1">
      <ChatLayout
        messages={messages}
        setMessages={setMessages}
      />
    </section>
  );
}

  const content = pageContent[activeView];

  return (
    <section className="flex flex-1 items-center justify-center">
      <div className="text-center">
        <h2 className="mb-4 text-4xl font-bold">
          {content.title}
        </h2>

        <p className="text-lg text-gray-500">
          {content.subtitle}
        </p>
      </div>
    </section>
  );
}