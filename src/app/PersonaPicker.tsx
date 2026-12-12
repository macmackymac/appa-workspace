import { Check } from "lucide-react";
import { Dialog } from "../ui/Dialog.tsx";
import { app, currentPersona, type State } from "./store.ts";

export function PersonaPicker({ state, onClose }: { state: State; onClose: () => void }) {
  const current = currentPersona(state);
  return (
    <Dialog title="Choose a persona" onClose={onClose}>
      <fieldset className="personas">
        <legend>It applies to your next question. The chat stays.</legend>
        {state.options?.personas.map(({ id, name }) => (
          <label key={id}>
            <input
              type="radio"
              name="persona"
              checked={id === current?.id}
              data-first-focus={id === current?.id || undefined}
              onChange={() => app.choosePersona(id)}
              // A tap picks and closes. The arrow keys only pick, so they can move on.
              onClick={(event) => event.detail > 0 && onClose()}
            />
            <span className="radio">
              <Check size={15} aria-hidden="true" />
            </span>
            {name}
          </label>
        ))}
      </fieldset>
    </Dialog>
  );
}
