import { Check, LoaderCircle } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import type { Answer } from "../api/types.ts";
import { Dialog } from "../ui/Dialog.tsx";
import { Note, Reference } from "../ui/Note.tsx";
import { OutsideLink } from "../ui/OutsideLink.tsx";
import { siteName } from "./links.ts";
import {
  bodyProblem,
  cleanTitle,
  MAX_TITLE,
  mayHoldGoogleData,
  titleProblem,
  type VaultNote,
} from "./note.ts";
import { app, type State } from "./store.ts";
import { count, type Turn } from "./turns.ts";

/** The dialog for the note that is open, if there is one. */
export function SaveNote({ state: { saving, notes, turns } }: { state: State }) {
  const turn = turns.find(({ id }) => id === saving);
  const note = saving ? notes[saving] : undefined;
  if (!turn?.answer || !note) return null;
  return (
    <Dialog title="Save to vault" onClose={() => app.closeNote()}>
      <Body
        turn={turn}
        answer={turn.answer}
        note={note}
        googleData={mayHoldGoogleData(turns, turn.id)}
      />
    </Dialog>
  );
}

type Props = { turn: Turn; answer: Answer; note: VaultNote; googleData: boolean };

function Body({ turn, answer, note, googleData }: Props) {
  // A new step starts at its top, also for the keyboard and screen readers.
  const top = useRef<HTMLDivElement>(null);
  const shown = useRef(note.step);
  useEffect(() => {
    if (shown.current === note.step) return;
    shown.current = note.step;
    top.current?.focus();
  }, [note.step]);

  if (!note.noteId) return <Preparing turn={turn} note={note} />;
  return (
    <div className="save" ref={top} tabIndex={-1}>
      {note.step === "sent" ? <Sent note={note} /> : <Progress step={note.step} />}
      {note.conflict && <Conflict turn={turn} note={note} />}
      {note.step === "edit" && <Edit note={note} />}
      {note.step === "sources" && <CheckSources note={note} answer={answer} />}
      {note.step === "confirm" && <Confirm turn={turn} note={note} googleData={googleData} />}
    </div>
  );
}

const Waiting = ({ children }: { children: string }) => (
  <p className="waiting" role="status">
    <LoaderCircle size={20} aria-hidden="true" /> {children}
  </p>
);

function Preparing({ turn, note: { failure } }: { turn: Turn; note: VaultNote }) {
  return (
    <>
      {failure ? (
        <Note kind="error" live>
          <b>The note couldn't be prepared.</b> {failure.message}
          <Reference failure={failure} />
        </Note>
      ) : (
        <>
          <Waiting>Preparing the note</Waiting>
          <p className="small quiet">This can take up to a minute. Nothing is saved yet.</p>
        </>
      )}
      <div className="dialog-end">
        {failure && (
          <button type="button" className="btn" onClick={() => app.draftNote(turn, "summary")}>
            Try again
          </button>
        )}
        <button type="button" className="btn btn-outline" onClick={() => app.closeNote()}>
          Cancel
        </button>
      </div>
    </>
  );
}

const STEPS = [
  ["edit", "Edit"],
  ["sources", "Check sources"],
  ["confirm", "Confirm"],
] as const;

function Progress({ step }: { step: VaultNote["step"] }) {
  const now = STEPS.findIndex(([id]) => id === step);
  return (
    <ol className="progress">
      {STEPS.map(([id, name], i) => (
        <li key={id} className={i < now ? "done" : ""} aria-current={i === now ? "step" : undefined}>
          <span>{i < now ? <Check size={16} strokeWidth={3} aria-label="Done:" /> : i + 1}</span>
          {name}
        </li>
      ))}
    </ol>
  );
}

function Conflict({ turn, note: { busy, failure, title, body } }: { turn: Turn; note: VaultNote }) {
  return (
    <Note kind="warning" live>
      <b>An earlier version of this note was already sent.</b> Your edits are still here. You can save
      them as a new note. That makes a second note in your vault.
      {failure && ` That didn't work: ${failure.message}`}
      {failure && <Reference failure={failure} />}
      <button
        type="button"
        className="btn"
        disabled={busy !== undefined || titleProblem(title) !== "" || bodyProblem(body) !== ""}
        onClick={() => app.draftNote(turn, "full")}
      >
        {busy ? "Preparing the note" : "Save as a new note"}
      </button>
    </Note>
  );
}

function Edit({ note: { title, body, fallback, failure, conflict } }: { note: VaultNote }) {
  const id = useId();
  const badTitle = titleProblem(title);
  const badBody = bodyProblem(body);
  return (
    <>
      {failure && !conflict && (
        <Note kind="error" live>
          <b>Not sent.</b> {failure.message} Your edits are still here.
          <Reference failure={failure} />
        </Note>
      )}
      {fallback && (
        <Note>
          <b>This is the full answer.</b> The summary didn't work. You can shorten it here.
        </Note>
      )}
      <div>
        <label htmlFor={`${id}t`}>Title</label>
        <input
          id={`${id}t`}
          className="field"
          value={title}
          aria-invalid={badTitle !== ""}
          aria-describedby={`${id}th`}
          onChange={(event) => app.editNote({ title: event.target.value })}
        />
        <p id={`${id}th`} className={badTitle ? "field-problem" : "small quiet count-right"}>
          {badTitle && `${badTitle} `}
          {count(cleanTitle(title))} of {MAX_TITLE} characters
        </p>
      </div>
      <div>
        <label htmlFor={`${id}b`}>Summary</label>
        <textarea
          id={`${id}b`}
          className="field"
          rows={10}
          value={body}
          aria-invalid={badBody !== ""}
          aria-describedby={badBody ? `${id}bh` : undefined}
          onChange={(event) => app.editNote({ body: event.target.value })}
        />
        {badBody && (
          <p id={`${id}bh`} className="field-problem">
            {badBody}
          </p>
        )}
      </div>
      {!conflict && (
        <div className="dialog-end">
          <button
            type="button"
            className="btn"
            disabled={badTitle !== "" || badBody !== ""}
            onClick={() => app.editNote({ step: "sources" })}
          >
            Next: check sources
          </button>
        </div>
      )}
    </>
  );
}

function CheckSources({ note: { ticks }, answer: { sources } }: { note: VaultNote; answer: Answer }) {
  return (
    <>
      <p className="small">
        {sources.length
          ? "Untick a source to leave it out of the note."
          : "This answer has no web sources."}
      </p>
      <ul>
        {sources.map(({ title, url, read }, i) => (
          <li key={i} className="tick-row">
            <label>
              <input
                type="checkbox"
                aria-label={`Include ${title}`}
                checked={ticks[i]}
                onChange={() => app.editNote({ ticks: ticks.map((on, j) => (i === j ? !on : on)) })}
              />
              <span className="tick">
                <Check size={16} strokeWidth={3} aria-hidden="true" />
              </span>
            </label>
            <div>
              <OutsideLink href={url}>{title}</OutsideLink>
              <div className="quiet">
                {siteName(url)} · {read ? "Read in full" : "Found, not read"}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="dialog-end">
        <button type="button" className="btn" onClick={() => app.editNote({ step: "confirm" })}>
          Next: confirm
        </button>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => app.editNote({ step: "edit" })}
        >
          Back
        </button>
      </div>
    </>
  );
}

/** After these, the note may have been saved all the same. */
const UNSURE = ["no_connection", "connection_lost", "bad_reply", "internal"];

function Confirm({ turn, note, googleData }: { turn: Turn; note: VaultNote; googleData: boolean }) {
  const { title, ticks, busy, failure } = note;
  const sending = busy === "sending";
  return (
    <>
      {failure && (
        <Note kind="error" live>
          {UNSURE.includes(failure.code) ? (
            <>
              <b>Not confirmed.</b> {failure.message} The note may have arrived. You can safely try
              again: the same note isn't saved twice.
            </>
          ) : (
            <>
              <b>Not sent.</b> {failure.message} Your edits are still here.
            </>
          )}
          <Reference failure={failure} />
        </Note>
      )}
      {googleData && (
        <Note kind="warning">
          This chat used your Google data. Check the note before you save it to the vault.
        </Note>
      )}
      <dl className="ticket">
        <div>
          <dt>Title</dt>
          <dd>
            <b>{cleanTitle(title)}</b>
          </dd>
        </div>
        <div>
          <dt>Going to</dt>
          <dd>Your vault inbox</dd>
        </div>
        <div>
          <dt>Sources</dt>
          <dd>
            {ticks.filter(Boolean).length} of {ticks.length}
          </dd>
        </div>
      </dl>
      {sending ? (
        <Waiting>Sending the note</Waiting>
      ) : (
        !failure && <p className="small">Nothing is saved until you press Send.</p>
      )}
      <div className="dialog-end">
        <button type="button" className="btn" disabled={sending} onClick={() => app.sendNote(turn)}>
          {failure ? "Try again" : "Send to vault"}
        </button>
        <button
          type="button"
          className="btn btn-outline"
          disabled={sending}
          onClick={() => app.editNote({ step: "sources" })}
        >
          Back
        </button>
      </div>
    </>
  );
}

function Sent({ note: { title, sentAt } }: { note: VaultNote }) {
  const at = new Date(sentAt ?? 0);
  const day = at.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  const time = at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return (
    <>
      <div className="ticket">
        <div className="sent" role="status">
          <Check size={22} strokeWidth={3} aria-hidden="true" /> Sent to your vault inbox
        </div>
        <dl>
          <div>
            <dt>Title</dt>
            <dd>
              <b>{cleanTitle(title)}</b>
            </dd>
          </div>
          <div>
            <dt>Sent</dt>
            <dd>
              {day}, {time}
            </dd>
          </div>
        </dl>
      </div>
      <p className="small">It appears in Obsidian after the next inbox sync.</p>
      <div className="dialog-end">
        <button type="button" className="btn" onClick={() => app.closeNote()}>
          Back to the chat
        </button>
      </div>
    </>
  );
}
