import { useEffect, useRef, useState, type FormEvent } from "react";
import { Logo } from "../ui/Logo.tsx";
import { Note, Reference } from "../ui/Note.tsx";
import { app, type Phase, type State } from "./store.ts";

/** Says why this page is showing, if there is a reason. */
function Reason({ phase, busy }: { phase: Extract<Phase, { name: "signed_out" }>; busy: boolean }) {
  const { failure, stillSignedIn } = phase;
  if (!failure) return null;
  if (stillSignedIn)
    return (
      <Note kind="warning" live>
        <b>This device may still be signed in.</b> The chat here is cleared, but logging out didn't
        reach the chatbot. {failure.message}
        <Reference failure={failure} />
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => app.logOut()}>
          Try logging out again
        </button>
      </Note>
    );
  return (
    <Note kind={failure.code === "not_signed_in" ? "info" : "error"} live>
      {failure.message}
      <Reference failure={failure} />
    </Note>
  );
}

export function SignIn({ state }: { state: State }) {
  const [password, setPassword] = useState("");
  const [missing, setMissing] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const phase = state.phase as Extract<Phase, { name: "signed_out" }>;
  const wrong = phase.failure?.code === "wrong_password";

  useEffect(() => field.current?.focus(), [phase.failure]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMissing(!password);
    if (!password) return field.current?.focus();
    // The password leaves the page with this request and isn't kept anywhere.
    setPassword("");
    await app.signIn(password);
  }

  return (
    <main className="middle">
      <Logo heading />
      <p>Your research chatbot.</p>
      <form onSubmit={submit} noValidate>
        <div>
          <label htmlFor="password">Password</label>
          <input
            ref={field}
            id="password"
            className="field"
            type="password"
            autoComplete="current-password"
            value={password}
            readOnly={state.busy}
            aria-invalid={wrong || missing}
            aria-describedby={missing ? "password-missing" : undefined}
            onChange={(event) => {
              setPassword(event.target.value);
              setMissing(false);
            }}
          />
          {missing && (
            <p id="password-missing" className="field-problem">
              Enter your password first.
            </p>
          )}
        </div>
        {!state.busy && <Reason phase={phase} busy={state.busy} />}
        <button className="btn" disabled={state.busy}>
          {state.busy ? "One moment" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
