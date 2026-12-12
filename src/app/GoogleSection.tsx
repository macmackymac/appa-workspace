import { Check, Info, Link } from "lucide-react";
import { Note } from "../ui/Note.tsx";
import type { State } from "./store.ts";

/** Google in the phone's menu. Connecting is built in step 3. */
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
      <button type="button" className={state.googleConnected ? "btn btn-outline" : "btn"}>
        {state.googleConnected ? "Disconnect Google" : "Connect Google"}
      </button>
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
      <button type="button" className="btn btn-outline btn-wide">
        {state.googleConnected ? "Disconnect" : "Connect Google"}
      </button>
    </section>
  );
}
