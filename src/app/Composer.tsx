import { Square } from "lucide-react";
import { useId, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { app, canSend, isRunning, type State } from "./store.ts";
import { AI_CHOICES, count, MAX_MESSAGE } from "./turns.ts";

const COUNT_FROM = 7500;
const number = new Intl.NumberFormat("en");

/** A mouse or trackpad, so there is a real keyboard too. The width of the page says nothing. */
const hasMouse = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

/** Where the question is typed. */
export function Composer({ state }: { state: State }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const lengthId = useId();
  const running = isRunning(state);
  // Counting every letter is only needed for long texts: no character is shorter than one unit.
  const length = state.question.length < COUNT_FROM ? 0 : count(state.question);
  const tooLong = length > MAX_MESSAGE;

  // Grow with the text, up to the limit in the style sheet.
  useLayoutEffect(() => {
    const box = field.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${box.scrollHeight + 2}px`;
  }, [state.question]);

  // The button just pressed is gone. On a phone, also put the keyboard away.
  const afterPress = () => (hasMouse() ? field.current?.focus() : field.current?.blur());
  const send = () => app.send() && afterPress();

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || event.shiftKey || !hasMouse()) return;
    // Enter also picks the Japanese characters. Safari reports that only as key 229.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    send();
  };

  return (
    <form
      className="composer"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <div className="ai-pick small">
        <label htmlFor="ai">AI</label>
        <select id="ai" className="field" value={state.ai} onChange={(event) => app.chooseAi(event.target.value)}>
          {AI_CHOICES.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <textarea
          ref={field}
          className="field"
          rows={1}
          aria-label="Your question"
          aria-invalid={tooLong}
          aria-describedby={length >= COUNT_FROM ? lengthId : undefined}
          placeholder="Ask a question"
          value={state.question}
          onChange={(event) => app.typeQuestion(event.target.value)}
          onKeyDown={onKeyDown}
        />
        {running ? (
          <button
            key="stop"
            type="button"
            className="btn btn-stop"
            // The second half of a double press on Send lands here and mustn't stop the question.
            onClick={(event) => {
              if (event.detail > 1) return;
              app.stop();
              afterPress();
            }}
          >
            <Square size={18} aria-hidden="true" /> Stop
          </button>
        ) : (
          <button key="send" className="btn" disabled={!canSend(state)}>
            Send
          </button>
        )}
      </div>
      {length >= COUNT_FROM && (
        <p id={lengthId} className={tooLong ? "count field-problem" : "count small quiet"}>
          {number.format(length)} of {number.format(MAX_MESSAGE)} characters
          {tooLong && ". Shorten your question to send it."}
        </p>
      )}
    </form>
  );
}
