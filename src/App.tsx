import { useEffect } from "react";
import { Chat } from "./app/Chat.tsx";
import { Opening } from "./app/Opening.tsx";
import { SignIn } from "./app/SignIn.tsx";
import { app, useApp } from "./app/store.ts";

export default function App() {
  const state = useApp();
  useEffect(() => void app.open(), []);

  if (state.phase.name === "signed_in") return <Chat state={state} />;
  if (state.phase.name === "signed_out") return <SignIn state={state} />;
  return <Opening phase={state.phase} />;
}
