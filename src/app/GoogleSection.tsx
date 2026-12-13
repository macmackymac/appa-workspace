import { Check, Info, Link } from "lucide-react";
import { Note, Reference } from "../ui/Note.tsx";
import { app, isRunning, type State } from "./store.ts";

type ButtonProps = { state: State; className: string; disconnect: string };

function GoogleButton({ state, className, disconnect }: ButtonProps) {
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={isRunning(state)}
        onClick={() => (state.googleConnected ? app.disconnectGoogle() : app.connectGoogle())}
      >
        {state.googleConnected ? disconnect : "Connect Google"}
      </button>
      {state.googleFailure && (
        <Note kind="error" live>
          <b>Google is still connected.</b> {state.googleFailure.message}
          <Reference failure={state.googleFailure} />
        </Note>
      )}
    </>
  );
}

/** How the trip to Google ended. The address can be made up, so "connected" needs the session. */
export function GoogleResult({ state: { googleResult, googleConnected } }: { state: State }) {
  if (!googleResult) return null;
  const connected = googleResult === "connected" && googleConnected;
  return (
    <Note kind={connected ? "ok" : "warning"} live>
      {connected ? (
        <>
          <b>Google is connected.</b> The chatbot can use the permissions you ticked.
        </>
      ) : googleResult === "cancelled" ? (
        <>
          <b>Google isn't connected.</b> You cancelled it at Google.
        </>
      ) : (
        <>
          <b>Google couldn't be connected.</b> Try again in a moment.
        </>
      )}
      <button type="button" className="btn btn-outline" onClick={() => app.googleResultSeen()}>
        OK
      </button>
    </Note>
  );
}

/** Google in the phone's menu. */
export function GoogleInMenu({ state }: { state: State }) {
  if (!state.options?.features.google) return null;
  return (
    <section className="stack">
      <h3>Google</h3>
      {state.googleConnected ? (
        <Note kind="ok">
          <b>Connected.</b> The chatbot can use the permissions you ticked at Google.
        </Note>
      ) : (
        <Note icon={<Link size={20} aria-hidden="true" />}>
          <b>Not connected.</b> Connect to ask about your email subjects and calendar, and to save
          files to Drive.
        </Note>
      )}
      <GoogleButton
        state={state}
        className={state.googleConnected ? "btn btn-outline" : "btn"}
        disconnect="Disconnect Google"
      />
      <Note icon={<Info size={20} aria-hidden="true" />}>
        Only one chatbot can use Google at a time. To use Google in the old chatbot, disconnect here
        first.
      </Note>
    </section>
  );
}

/** Google in the laptop's left column. */
export function GoogleInRail({ state }: { state: State }) {
  if (!state.options?.features.google) return null;
  return (
    <section>
      <h2 className="rail-label">Google</h2>
      {state.googleConnected ? (
        <p className="rail-status connected">
          <Check size={18} aria-hidden="true" /> Connected
        </p>
      ) : (
        <p className="rail-status">Not connected</p>
      )}
      <GoogleButton state={state} className="btn btn-outline btn-wide" disconnect="Disconnect" />
    </section>
  );
}
