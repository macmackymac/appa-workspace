// Everything the website knows, in one place. Components read it with useApp().
import { useSyncExternalStore } from "react";
import * as api from "../api/client.ts";
import { ask, type Outcome } from "../api/chat.ts";
import type { Failure } from "../api/errors.ts";
import type { Options, Progress } from "../api/types.ts";
import { forget, keepChat, keepDraft, kept } from "./keep.ts";
import { blankNote, bodyProblem, cleanTitle, titleProblem, type VaultNote } from "./note.ts";
import {
  addProgress,
  buildRequest,
  count,
  MAX_MESSAGE,
  runningWords,
  stepWords,
  type Turn,
} from "./turns.ts";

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
  /** How the trip to Google ended. Shown once. */
  googleResult: "connected" | "cancelled" | "failed" | null;
  /** Why disconnecting didn't work. */
  googleFailure: Failure | null;
  options: Options | null;
  optionsFailure: Failure | null;
  /** The persona the user picked. Null means the default. */
  persona: string | null;
  /** The AI for the next question. Not kept: a reload goes back to Auto. */
  ai: string;
  /** The question being typed. */
  question: string;
  /** The open chat, oldest question first. Only the last one can be running. */
  turns: Turn[];
  /** Unsaved notes, by the ID of their question. */
  notes: Record<string, VaultNote>;
  /** The question whose note is open. */
  saving: string | null;
  /** The last thing that happened, for screen readers. */
  announcement: string;
  /** The browser can't keep the chat, so it won't survive a reload. Said once. */
  notKept: "no" | "say" | "said";
};

const empty = (): State => ({
  phase: { name: "loading" },
  busy: false,
  googleConnected: false,
  googleResult: null,
  googleFailure: null,
  options: null,
  optionsFailure: null,
  persona: null,
  ai: "auto",
  question: "",
  turns: [],
  notes: {},
  saving: null,
  announcement: "",
  notKept: "no",
});

/** Reads how the trip to Google ended, and takes it out of the address. */
function googleResult(): State["googleResult"] {
  const result = new URLSearchParams(location.search).get("google");
  if (result === null) return null;
  history.replaceState(null, "", location.pathname);
  return result === "connected" || result === "cancelled" || result === "failed" ? result : null;
}

export class AppStore {
  private state: State = { ...empty(), ...kept(), googleResult: googleResult() };
  private readonly listeners = new Set<() => void>();
  /** Tells the website's other open tabs that the user logged out. Nothing is kept. */
  private readonly tabs = new BroadcastChannel("appa");
  /** Cuts the connection of the running question. */
  private running: AbortController | null = null;
  /** Cuts the request that prepares a note. */
  private drafting: AbortController | null = null;
  /** The page is closing or reloading. */
  private leaving = false;

  constructor() {
    window.addEventListener("pagehide", () => (this.leaving = true));
    window.addEventListener("pageshow", () => (this.leaving = false));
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
    const before = this.state;
    this.state = { ...before, ...changes };
    this.keep(before);
    for (const listener of this.listeners) listener();
  }

  /** Writes down what changed, so a reload can bring it back. */
  private keep(before: State) {
    // Leaving cuts the running question. That isn't a lost connection, so it isn't written down.
    if (this.leaving) return;
    const { turns, question, persona, notes, saving } = this.state;
    let worked = true;
    if (turns !== before.turns) worked = keepChat(turns);
    if (
      question !== before.question ||
      persona !== before.persona ||
      notes !== before.notes ||
      saving !== before.saving
    )
      worked = keepDraft({ question, persona, notes, saving }) && worked;
    if (!worked && this.state.notKept === "no") this.state = { ...this.state, notKept: "say" };
  }

  notKeptSeen() {
    this.update({ notKept: "said" });
  }

  /** Forgets everything in this tab. */
  private clear(phase: Phase) {
    this.drafting?.abort();
    this.running?.abort();
    this.running = null;
    this.update({ ...empty(), phase });
    forget();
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

  /** The backend says the session has ended. What the user typed stays in the tab. */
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

  chooseAi(ai: string) {
    this.update({ ai });
  }

  // The question

  typeQuestion(question: string) {
    this.update({ question });
  }

  /** Sends what was typed. Returns false if it can't be sent. */
  send(): boolean {
    const { question } = this.state;
    if (!canSend(this.state)) return false;
    this.update({ question: "" });
    void this.ask(question);
    return true;
  }

  /** Sends an earlier question once more. What was typed since stays. */
  askAgain(turn: Turn) {
    if (!isRunning(this.state)) void this.ask(turn.question);
  }

  stop() {
    const turn = this.state.turns.at(-1);
    if (turn?.status !== "running") return;
    this.running?.abort();
    this.running = null;
    this.finish(turn.id, { status: "stopped" }, "You stopped this question");
    void this.checkGoogle();
  }

  newChat() {
    const wasRunning = this.running !== null;
    this.running?.abort();
    this.running = null;
    this.update({ turns: [], notes: {}, saving: null, announcement: "" });
    if (wasRunning) void this.checkGoogle();
  }

  private async ask(question: string) {
    const { turns, ai } = this.state;
    const request = buildRequest(
      turns,
      question,
      currentPersona(this.state)?.id,
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      ai,
    );
    const id = crypto.randomUUID();
    const connection = new AbortController();
    this.running = connection;
    this.update({
      turns: [
        ...turns,
        { id, question, ...(request.ai ? { ai } : {}), status: "running", startedAt: Date.now(), steps: [] },
      ],
      announcement: "Question sent",
    });

    // After Stop, New chat or logging out, whatever still arrives is dropped.
    const outcome = await ask(request, connection.signal, (progress) => {
      if (!connection.signal.aborted) this.progress(id, progress);
    });
    // A reload cuts the connection too, and not every browser says so first. Wait a moment:
    // if the page is going away, the question stays "running" and comes back as interrupted.
    if (!outcome.ok && ["connection_lost", "no_connection"].includes(outcome.failure.code))
      await new Promise((resolve) => setTimeout(resolve, 500));
    if (connection.signal.aborted) return;
    this.running = null;
    this.ended(id, outcome);
  }

  private progress(id: string, progress: Progress) {
    const turn = this.state.turns.find((item) => item.id === id);
    if (!turn) return;
    const next = addProgress(turn, progress);
    this.change(id, next, announce(next, progress));
  }

  private ended(id: string, outcome: Outcome) {
    if (outcome.ok) this.finish(id, { status: "answered", answer: outcome.answer }, "Answer ready");
    // The message itself is read out when it appears.
    else this.finish(id, { status: "failed", failure: outcome.failure }, "");
    if (!outcome.ok && outcome.failure.code === "not_signed_in") this.sessionEnded(outcome.failure);
    else void this.checkGoogle();
  }

  private finish(id: string, changes: Partial<Turn>, announcement: string) {
    this.change(id, { ...changes, endedAt: Date.now() }, announcement);
  }

  private change(id: string, changes: Partial<Turn>, announcement: string) {
    const turns = this.state.turns.map((turn) => (turn.id === id ? { ...turn, ...changes } : turn));
    this.update({ turns, announcement });
  }

  // Google

  connectGoogle() {
    location.assign("/api/google/connect");
  }

  async disconnectGoogle() {
    this.update({ googleFailure: null });
    const reply = await api.disconnectGoogle();
    if (reply.ok) this.update({ googleConnected: false });
    else if (reply.failure.code === "not_signed_in") this.sessionEnded(reply.failure);
    else this.update({ googleFailure: reply.failure });
  }

  googleResultSeen() {
    this.update({ googleResult: null });
  }

  /** The backend may have ended the Google connection while it worked. */
  private async checkGoogle() {
    const reply = await api.getSession();
    if (reply.ok && reply.data.signed_in && this.state.phase.name === "signed_in")
      this.update({ googleConnected: reply.data.google_connected });
  }

  // Saving a note

  /** Opens the answer's note. Edits from before are still in it. */
  openNote(turn: Turn) {
    this.update({ saving: turn.id });
    if (!this.state.notes[turn.id]) void this.draftNote(turn, "summary");
  }

  /** Gets a new note ID. "full" is for a note that is already written: only the ID is used. */
  async draftNote({ id, question, answer }: Turn, mode: "summary" | "full") {
    if (!answer || this.state.notes[id]?.busy) return;
    const connection = new AbortController();
    this.drafting = connection;
    this.update({
      notes: {
        ...this.state.notes,
        [id]: { ...(this.state.notes[id] ?? blankNote(answer)), busy: "drafting", failure: undefined },
      },
    });
    const reply = await api.draftNote(
      { question, answer: answer.text, sources: answer.sources, mode },
      connection.signal,
    );
    if (connection.signal.aborted) return;
    if (!reply.ok) return this.noteFailed(id, reply.failure);
    const { note_id: noteId, title, body, fallback } = reply.data;
    const { title: newTitle, body: newBody } = this.state.notes[id] ?? reply.data;
    const step = titleProblem(newTitle) || bodyProblem(newBody) ? "edit" : "confirm";
    this.changeNote(id, {
      noteId,
      busy: undefined,
      ...(mode === "full" ? { conflict: false, step } : { title, body, fallback }),
    });
  }

  /** Changes the open note. */
  editNote(changes: Partial<VaultNote>) {
    if (this.state.saving) this.changeNote(this.state.saving, { ...changes, failure: undefined });
  }

  async sendNote({ id, answer }: Turn) {
    const note = this.state.notes[id];
    if (!answer || !note?.noteId || note.busy || note.conflict || note.step !== "confirm") return;
    if (titleProblem(note.title) || bodyProblem(note.body)) return;
    this.changeNote(id, { busy: "sending", failure: undefined });
    const reply = await api.saveNote({
      note_id: note.noteId,
      title: cleanTitle(note.title),
      body: note.body,
      sources: answer.sources.filter((_, i) => note.ticks[i]),
    });
    if (reply.ok) this.changeNote(id, { busy: undefined, step: "sent", sentAt: Date.now() });
    else if (reply.failure.code === "note_conflict")
      this.changeNote(id, { busy: undefined, conflict: true, step: "edit" });
    else this.noteFailed(id, reply.failure);
  }

  /** Puts the note away. Edits stay, unless the note was sent or never arrived. */
  closeNote() {
    const { saving, notes } = this.state;
    if (!saving) return;
    const { [saving]: note, ...others } = notes;
    if (note?.busy === "drafting") this.drafting?.abort();
    if (!note?.noteId || note.step === "sent") this.update({ saving: null, notes: others });
    else {
      this.update({ saving: null });
      if (note.busy === "drafting") this.changeNote(saving, { busy: undefined });
    }
  }

  private noteFailed(id: string, failure: Failure) {
    this.changeNote(id, {
      busy: undefined,
      failure,
      ...(failure.code === "invalid_request" ? { step: "edit" } : {}),
    });
    if (failure.code === "not_signed_in") this.sessionEnded(failure);
  }

  /** A note that is gone, after logging out for example, stays gone. */
  private changeNote(id: string, changes: Partial<VaultNote>) {
    const note = this.state.notes[id];
    if (note) this.update({ notes: { ...this.state.notes, [id]: { ...note, ...changes } } });
  }
}

export const app = new AppStore();
export const isRunning = ({ turns }: State) => turns.at(-1)?.status === "running";
export const canSend = (state: State) =>
  !isRunning(state) && state.question.trim() !== "" && count(state.question) <= MAX_MESSAGE;

/** A step in one line, for screen readers. */
function announce(turn: Turn, progress: Progress): string {
  if (progress.event === "status") return progress.text;
  const step =
    progress.event === "tool"
      ? turn.steps.find(({ id }) => id === `tool ${progress.id}`)
      : turn.steps.at(-1);
  if (!step) return "";
  if (step.state === "running") return runningWords(step);
  const { title, detail } = stepWords(step, false);
  return `${title}: ${detail}`;
}

export const useApp = () => useSyncExternalStore(app.subscribe, app.get);

/** The persona in use: the picked one, or the default. */
export function currentPersona({ options, persona }: State) {
  if (!options) return undefined;
  const find = (id: string | null) => options.personas.find((item) => item.id === id);
  return find(persona) ?? find(options.default_persona) ?? options.personas[0];
}
