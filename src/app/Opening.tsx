import { Logo } from "../ui/Logo.tsx";
import { Note, Reference } from "../ui/Note.tsx";
import { app, type Phase } from "./store.ts";

/** Before the website knows whether the user is signed in. */
export function Opening({ phase }: { phase: Phase }) {
  return (
    <main className="middle">
      <Logo heading />
      {phase.name === "loading" && <p role="status">Opening the chatbot</p>}
      {phase.name === "unreachable" && (
        <>
          <Note kind="error" live>
            <b>The chatbot can't be reached.</b>{" "}
            {phase.failure.code === "no_connection" ? "Check your connection." : phase.failure.message}
            <Reference failure={phase.failure} />
          </Note>
          <button type="button" className="btn" onClick={() => app.open()}>
            Try again
          </button>
        </>
      )}
      {phase.name === "not_configured" && (
        <>
          <Note kind="warning" live>
            <b>The chatbot isn't set up yet.</b> {phase.failure.message}
            <Reference failure={phase.failure} />
          </Note>
          <button type="button" className="btn btn-outline" onClick={() => app.open()}>
            Check again
          </button>
        </>
      )}
    </main>
  );
}
