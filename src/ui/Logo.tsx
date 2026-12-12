import { Sign } from "./Sign.tsx";

export function Logo({ heading }: { heading?: boolean }) {
  const Tag = heading ? "h1" : "div";
  return (
    <Tag className="logo">
      APPA <Sign name="air" size={34} />
    </Tag>
  );
}
