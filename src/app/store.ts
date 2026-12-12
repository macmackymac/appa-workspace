// Everything the website knows, in one place. Components read it with useApp().
import { useSyncExternalStore } from "react";
import * as api from "../api/client.ts";
import type { Failure } from "../api/errors.ts";
import type { Options } from "../api/types.ts";

export type Phase =
  | { name: "loading" }
  | { name: "unreachable"; failure: Failure }
  | { name: "not_configured"; failure: Failure }
  | { name: "signed_out"; failure?: Failure; stillSignedIn?: boolean }
  | { name: "signed_in" };

export type State = {
  phase: Phase;
  /** A request to sign in or out is on its way. */
  busy: boolean;
  googleConnected: boolean;
  options: Options | null;
  optionsFailure: Failure | null;
  /** The persona Macky picked. Null means the default. */
  persona: string | null;
  /** The question being typed. */
  question: string;
};

const empty = (): State => ({
  phase: { name: "loading" },
  busy: false,
  googleConnected: false,
  options: null,
  optionsFailure: null,
  persona: null,
  question: "",
});

export class AppStore {
  private state = empty();
  private readonly listeners = new Set<() => void>();
  /** Tells the website's other open tabs that Macky logged out. Nothing is kept. */
  private readonly tabs = new BroadcastChannel("appa");

  constructor() {
    this.tabs.onmessage = ({ data }) => {
      if (data === "logged-out") this.clear({ name: "signed_out" });
    };
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  readonly get = () => this.state;

  private update(changes: Partial<State>) {
    this.state = { ...this.state, ...changes };
    for (const listener of this.listeners) listener();
  }

  /** Forgets everything in this tab. */
  private clear(phase: Phase) {
    this.update({ ...empty(), phase });
  }

  // Signing in and out

  async open() {
    this.update({ phase: { name: "loading" } });
    const reply = await api.getSession();
    if (!reply.ok) {
      const name = reply.failure.code === "not_configured" ? "not_configured" : "unreachable";
      this.update({ phase: { name, failure: reply.failure } });
    } else if (!reply.data.signed_in) {
      this.update({ phase: { name: "signed_out" } });
    } else {
      this.update({
        phase: { name: "signed_in" },
        googleConnected: reply.data.google_connected,
      });
      await this.loadOptions();
    }
  }

  async signIn(password: string) {
    if (this.state.busy) return;
    this.update({ busy: true });
    const reply = await api.login(password);
    if (reply.ok) await this.open();
    else this.update({ phase: { name: "signed_out", failure: reply.failure } });
    this.update({ busy: false });
  }

  async logOut() {
    // Clear first: the chat must go even if the request fails.
    this.clear({ name: "signed_out" });
    this.tabs.postMessage("logged-out");
    this.update({ busy: true });
    const reply = await api.logout();
    this.update({ busy: false });
    if (!reply.ok)
      this.update({ phase: { name: "signed_out", failure: reply.failure, stillSignedIn: true } });
  }

  /** The backend says the session has ended. What Macky typed stays in the tab. */
  private sessionEnded(failure: Failure) {
    this.update({ phase: { name: "signed_out", failure } });
  }

  // Personas and features

  async loadOptions() {
    this.update({ optionsFailure: null });
    const reply = await api.getOptions();
    if (reply.ok) {
      const known = reply.data.personas.some(({ id }) => id === this.state.persona);
      this.update({ options: reply.data, ...(known ? {} : { persona: null }) });
    } else if (reply.failure.code === "not_signed_in") this.sessionEnded(reply.failure);
    else this.update({ optionsFailure: reply.failure });
  }

  choosePersona(persona: string) {
    this.update({ persona });
  }

  // The question

  typeQuestion(question: string) {
    this.update({ question });
  }
}

export const app = new AppStore();
export const useApp = () => useSyncExternalStore(app.subscribe, app.get);

/** The persona in use: the picked one, or the default. */
export function currentPersona({ options, persona }: State) {
  if (!options) return undefined;
  const find = (id: string | null) => options.personas.find((item) => item.id === id);
  return find(persona) ?? find(options.default_persona) ?? options.personas[0];
}
