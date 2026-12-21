import { Bookmark, Check, ChevronDown, Repeat, RotateCcw } from "lucide-react";
import { memo, useState } from "react";
import { Dialog } from "../ui/Dialog.tsx";
import { Note, Reference } from "../ui/Note.tsx";
import { SafeMarkdown } from "./SafeMarkdown.tsx";
import { Sources, StepList } from "./Steps.tsx";
import { app } from "./store.ts";
import { duration, mayHaveSavedToDrive, stepSummary, type Turn } from "./turns.ts";

type Props = {
  turn: Turn;
  /** On the laptop, the steps and sources of the latest question are in the right column. */
  inPanel: boolean;
  /** Another question is running, so this one can't be asked again or saved now. */
  busy: boolean;
  canSave: boolean;
};

export const TurnView = memo(function TurnView({ turn, inPanel, busy, canSave }: Props) {
  const { status, answer, question, steps, startedAt, endedAt = startedAt } = turn;
  return (
    <article className={status === "running" ? "turn turn-running" : "turn"} data-turn={turn.id}>
      <div>
        <div className="small quiet">You asked</div>
        <h2 className="question">{question}</h2>
      </div>

      {inPanel ? (
        status === "running" && <WaitingOnLaptop turn={turn} />
      ) : answer ? (
        <details className="fold" open={answer.incomplete}>
          <summary>
            <Check size={18} aria-hidden="true" />
            {stepSummary(steps)} · {duration(endedAt - startedAt)}
            <ChevronDown size={18} aria-hidden="true" />
          </summary>
          <StepList turn={turn} />
        </details>
      ) : (
        (steps.length > 0 || status === "running" || status === "stopped") && <StepList turn={turn} />
      )}

      {answer && (
        <>
          {answer.incomplete && (
            <Note kind="warning">
              <b>This answer may be incomplete.</b>
            </Note>
          )}
          <SafeMarkdown text={answer.text} sources={answer.sources} />
          {!inPanel && <Sources turn={turn} />}
          {canSave && (
            <div>
              <button type="button" className="btn" disabled={busy} onClick={() => app.openNote(turn)}>
                <Bookmark size={20} aria-hidden="true" /> Save to vault
              </button>
            </div>
          )}
        </>
      )}
      {!answer && status !== "running" && <NoAnswer turn={turn} inPanel={inPanel} busy={busy} />}
    </article>
  );
});

function WaitingOnLaptop({ turn }: { turn: Turn }) {
  const changed = turn.steps.findLast(({ name }) => name === "switch");
  return (
    <>
      {changed && (
        <Note icon={<Repeat size={20} aria-hidden="true" />}>
          {changed.picked ? changed.label : changed.label.replace(" is ", ", the backup AI, is ")}.
        </Note>
      )}
      <p className="quiet">Your answer will appear here. You can follow each step on the right.</p>
    </>
  );
}

function NoAnswer({ turn, inPanel, busy }: Omit<Props, "canSave">) {
  const [warning, setWarning] = useState(false);
  const { status, failure } = turn;
  const again = () => {
    setWarning(false);
    app.askAgain(turn);
  };
  const words = status === "failed" ? "Try again" : "Ask again";
  return (
    <>
      {status === "failed" && failure && (
        <Note kind="error" live>
          <b>
            {failure.code === "connection_lost" ? "Connection lost." : "No answer this time."}
          </b>{" "}
          {failure.message} Your question is still here.
          <Reference failure={failure} />
        </Note>
      )}
      {status === "interrupted" && (
        <Note kind="warning">
          <b>This question was interrupted.</b> The page was reloaded before the answer was ready.
        </Note>
      )}
      {status === "stopped" && inPanel && (
        <Note>
          <b>You stopped this question.</b> No answer was written.
        </Note>
      )}
      <div>
        <button
          type="button"
          className="btn btn-outline"
          disabled={busy}
          onClick={() => (mayHaveSavedToDrive(turn) ? setWarning(true) : again())}
        >
          <RotateCcw size={20} aria-hidden="true" /> {words}
        </button>
      </div>
      {warning && (
        <Dialog title="Check your Drive first" onClose={() => setWarning(false)}>
          <Note kind="warning">
            <b>The file may already be in your Drive.</b> This question had started to save a file.
            Asking again may save it a second time.
          </Note>
          <div className="dialog-end">
            <button type="button" className="btn" onClick={again}>
              {words} anyway
            </button>
            <button
              type="button"
              className="btn btn-outline"
              data-first-focus
              onClick={() => setWarning(false)}
            >
              Cancel
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
