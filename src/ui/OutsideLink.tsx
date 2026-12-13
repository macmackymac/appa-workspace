import type { ReactNode } from "react";

/** Opens in a new tab and doesn't tell the other site where it came from. */
export const OutsideLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">
    {children}
  </a>
);
