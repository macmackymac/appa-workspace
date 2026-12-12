// The four signs of the Fair Wind look: what the chatbot is doing.
const SHAPES = {
  air: "M3 11q7-6 13-1t13-2M7 18q6-5 11-1t11-2M3 25q7-5 12-1t10-1",
  water: "M3 13q4-6 8.5 0t8.5 0t8.5 0M3 22q4-6 8.5 0t8.5 0t8.5 0",
  earth: "M10 8h12l3 5H7zM7 13h18l2 6H5zM5 19h22l2 6H3z",
  fire: "M12 5h8M10 9h12l2 8-2 9H10l-2-9zM16 13q5 5 0 9q-5-4 0-9",
};
export type SignName = keyof typeof SHAPES;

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
