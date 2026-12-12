import { ChevronDown, LogOut, Menu } from "lucide-react";
import { useState } from "react";
import { Dialog } from "../ui/Dialog.tsx";
import { Logo } from "../ui/Logo.tsx";
import { Note, Reference } from "../ui/Note.tsx";
import { SignKey } from "../ui/Sign.tsx";
import { useWide } from "../ui/useWide.ts";
import { Composer } from "./Composer.tsx";
import { GoogleInMenu, GoogleInRail } from "./GoogleSection.tsx";
import { PersonaPicker } from "./PersonaPicker.tsx";
import { app, currentPersona, type State } from "./store.ts";

function Welcome({ wide }: { wide: boolean }) {
  return (
    <div className="welcome">
      {!wide && <Logo />}
      <p className="welcome-question">What would you like to look up?</p>
      <p className="quiet">
        Good for quick research with sources. For long research, use Claude or ChatGPT.
      </p>
      {!wide && <SignKey />}
    </div>
  );
}

function OptionsProblem({ state }: { state: State }) {
  if (!state.optionsFailure) return null;
  return (
    <Note kind="warning" live>
      <b>The personas couldn't be loaded.</b> You can still ask questions. Google and Save to vault
      are hidden for now. {state.optionsFailure.message}
      <Reference failure={state.optionsFailure} />
      <button type="button" className="btn btn-outline" onClick={() => app.loadOptions()}>
        Try again
      </button>
    </Note>
  );
}

export function Chat({ state }: { state: State }) {
  const wide = useWide();
  const [open, setOpen] = useState<"menu" | "persona" | null>(null);
  const close = () => setOpen(null);
  const persona = currentPersona(state)?.name;

  return (
    <div className="page">
      <h1 className="sr-only">APPA, your research chatbot</h1>
      {wide ? (
        <aside className="rail" aria-label="Settings">
          <Logo />
          {persona && (
            <section>
              <h2 className="rail-label">Persona</h2>
              <button
                type="button"
                className="pick"
                aria-label={`Persona: ${persona}. Change`}
                onClick={() => setOpen("persona")}
              >
                {persona} <ChevronDown size={18} aria-hidden="true" />
              </button>
            </section>
          )}
          <GoogleInRail state={state} />
          <button type="button" className="plain rail-end" onClick={() => app.logOut()}>
            <LogOut size={20} aria-hidden="true" /> Log out
          </button>
        </aside>
      ) : (
        <header className="bar">
          {persona ? (
            <button
              type="button"
              className="bar-button bar-title"
              aria-label={`Persona: ${persona}. Change`}
              onClick={() => setOpen("persona")}
            >
              {persona} <ChevronDown size={18} aria-hidden="true" />
            </button>
          ) : (
            <span className="bar-title">APPA</span>
          )}
          <button type="button" className="bar-button" onClick={() => setOpen("menu")}>
            <Menu size={20} aria-hidden="true" /> Menu
          </button>
        </header>
      )}

      <div className="centre">
        <main className="conversation">
          <div className="column">
            <OptionsProblem state={state} />
            <Welcome wide={wide} />
          </div>
        </main>
        <Composer state={state} />
      </div>

      {wide && (
        <aside className="panel" aria-label="Steps">
          <h2>Steps</h2>
          <p className="small quiet">
            Searches, pages and sources appear here while the chatbot works. Each sign shows what it
            is doing.
          </p>
          <SignKey />
        </aside>
      )}

      {open === "persona" && <PersonaPicker state={state} onClose={close} />}
      {open === "menu" && !wide && (
        <Dialog title="Menu" onClose={close}>
          <GoogleInMenu state={state} />
          <div className="dialog-end">
            <button type="button" className="btn btn-outline" onClick={() => app.logOut()}>
              <LogOut size={20} aria-hidden="true" /> Log out
            </button>
            <p className="small quiet centred">Logging out also clears the open chat.</p>
          </div>
        </Dialog>
      )}
    </div>
  );
}
