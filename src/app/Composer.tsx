import { useLayoutEffect, useRef } from "react";
import { app, type State } from "./store.ts";

/** Where the question is typed. Sending is built in step 2. */
export function Composer({ state }: { state: State }) {
  const field = useRef<HTMLTextAreaElement>(null);

  // Grow with the text, up to the limit in the style sheet.
  useLayoutEffect(() => {
    const box = field.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${box.scrollHeight + 2}px`;
  }, [state.question]);

  return (
    <form className="composer" onSubmit={(event) => event.preventDefault()}>
      <div>
        <textarea
          ref={field}
          className="field"
          rows={1}
          aria-label="Your question"
          placeholder="Ask a question"
          value={state.question}
          onChange={(event) => app.typeQuestion(event.target.value)}
        />
        <button className="btn" disabled={!state.question.trim()}>
          Send
        </button>
      </div>
    </form>
  );
}
