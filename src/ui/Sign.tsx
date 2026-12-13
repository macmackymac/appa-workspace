import { SHAPES, type SignName } from "./signs.ts";

export function Sign({ name, size = 32, dim }: { name: SignName; size?: number; dim?: boolean }) {
  return (
    <svg
      className={dim ? "sign sign-dim" : "sign"}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
    >
      <path d={SHAPES[name]} />
    </svg>
  );
}

const KEY: [SignName, string][] = [
  ["air", "Thinking"],
  ["water", "Searching"],
  ["earth", "Reading"],
  ["fire", "Answer"],
];

/** What each sign means. */
export function SignKey() {
  return (
    <ul className="sign-key">
      {KEY.map(([name, words]) => (
        <li key={name}>
          <Sign name={name} size={34} />
          {words}
        </li>
      ))}
    </ul>
  );
}
