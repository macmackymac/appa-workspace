import { ChevronDown, LogOut, Menu, SquarePen } from "lucide-react";
import { useState } from "react";
import { Dialog } from "../ui/Dialog.tsx";
import { Logo } from "../ui/Logo.tsx";
import { Note, Reference } from "../ui/Note.tsx";
import { SignKey } from "../ui/Sign.tsx";
import { useWide } from "../ui/useWide.ts";
import { Composer } from "./Composer.tsx";
import { GoogleInMenu, GoogleInRail, GoogleResult } from "./GoogleSection.tsx";
import { PersonaPicker } from "./PersonaPicker.tsx";
import { SaveNote } from "./SaveNote.tsx";
import { Sources, StepList } from "./Steps.tsx";
import { app, currentPersona, isRunning, type State } from "./store.ts";
import { TurnView } from "./TurnView.tsx";
import { useFollow, useScreenAwake } from "./useWhileRunning.ts";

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

function NotKept({ state }: { state: State }) {
  if (state.notKept !== "say") return null;
  return (
    <Note kind="warning" live>
      <b>This chat won't survive a reload.</b> Your browser can't keep it. You can carry on as usual.
      <button type="button" className="btn btn-outline" onClick={() => app.notKeptSeen()}>
        OK
      </button>
    </Note>
  );
}

function NewChat({ running, onClose }: { running: boolean; onClose: () => void }) {
  return (
    <Dialog title="Start a new chat?" onClose={onClose}>
      <p>
        This clears the questions and answers on this page. They can't be brought back.
        {running && " It also stops the question that is running."}
      </p>
      <div className="dialog-end">
        <button
          type="button"
          className="btn"
          onClick={() => {
            app.newChat();
            onClose();
          }}
        >
          Start a new chat
        </button>
        <button type="button" className="btn btn-outline" data-first-focus onClick={onClose}>
          Keep this chat
        </button>
      </div>
    </Dialog>
  );
}

export function Chat({ state }: { state: State }) {
  const wide = useWide();
  const [open, setOpen] = useState<"menu" | "persona" | "new" | null>(null);
  const close = () => setOpen(null);
  const persona = currentPersona(state)?.name;
  const { turns } = state;
  const latest = turns.at(-1);
  const running = isRunning(state);
  const conversation = useFollow(turns);
  useScreenAwake(running);

  return (
    <div className="page">
      {wide ? (
        <aside className="rail" aria-label="Settings">
          <Logo />
          {latest && (
            <button type="button" className="btn btn-outline" onClick={() => setOpen("new")}>
              <SquarePen size={20} aria-hidden="true" /> New chat
            </button>
          )}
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

      <main className="centre">
        <h1 className="sr-only">APPA, your research chatbot</h1>
        {/* Above the chat, so they're seen wherever it's scrolled to. */}
        <div className="notices">
          <GoogleResult state={state} />
          <OptionsProblem state={state} />
          <NotKept state={state} />
        </div>
        <div className="conversation" ref={conversation}>
          <div className="column">
            {latest ? (
              turns.map((turn) => (
                <TurnView
                  key={turn.id}
                  turn={turn}
                  inPanel={wide && turn === latest}
                  busy={running}
                  canSave={state.options?.features.save_to_vault ?? false}
                />
              ))
            ) : (
              <Welcome wide={wide} />
            )}
          </div>
        </div>
        <Composer state={state} />
      </main>

      {wide && (
        <aside className="panel" aria-label="Steps">
          <h2>Steps</h2>
          {latest ? (
            <>
              <StepList turn={latest} />
              <Sources turn={latest} />
            </>
          ) : (
            <>
              <p className="small quiet">
                Searches, pages and sources appear here while the chatbot works. Each sign shows what
                it is doing.
              </p>
              <SignKey />
            </>
          )}
        </aside>
      )}

      <p className="sr-only" role="status" data-testid="announcement">
        {state.announcement}
      </p>

      <SaveNote state={state} />
      {open === "new" && <NewChat running={running} onClose={close} />}
      {open === "persona" && <PersonaPicker state={state} onClose={close} />}
      {open === "menu" && !wide && (
        <Dialog title="Menu" onClose={close}>
          {latest && (
            <button type="button" className="btn btn-outline" onClick={() => setOpen("new")}>
              <SquarePen size={20} aria-hidden="true" /> New chat
            </button>
          )}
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
