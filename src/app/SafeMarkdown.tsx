import { isValidElement, memo, type ReactNode } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Source } from "../api/types.ts";
import { OutsideLink } from "../ui/OutsideLink.tsx";
import { findBareSource, findSource, siteName } from "./links.ts";

/** The plain text inside a link, to recognise an address written out in full. */
function plainText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(plainText).join("");
  return isValidElement<{ children?: ReactNode }>(node) ? plainText(node.props.children) : "";
}

function AnswerLink({ href, sources, children }: { href: string; sources: Source[]; children: ReactNode }) {
  const text = plainText(children);
  if (/^(https?:\/\/|www\.)/i.test(text)) {
    // The words promise an address, so they must be the address that opens.
    const bare = findBareSource(text, sources);
    if (bare)
      return (
        <>
          <OutsideLink href={bare.source.url}>{bare.address}</OutsideLink>
          {bare.rest}
        </>
      );
  } else {
    const source = findSource(href, sources);
    if (source) return <OutsideLink href={source.url}>{children}</OutsideLink>;
  }
  const site = siteName(href);
  return (
    <>
      {children}
      {site && !text.includes(site) && ` (${site})`}
    </>
  );
}

// Raw HTML is never turned on, so react-markdown shows it as text.
const components = (sources: Source[]): Components => ({
  a: ({ href = "", children, node }) =>
    node?.properties.dataFootnoteBackref === undefined ? (
      <AnswerLink href={href} sources={sources}>
        {children}
      </AnswerLink>
    ) : null,
  // An image address could carry private text to a stranger's site, so images are never loaded.
  img: ({ alt }) => <span className="quiet">[Image{alt ? `: ${alt}` : ""}]</span>,
  // The page has its own larger headings.
  h1: "h3",
  h2: "h3",
  h3: "h3",
  h4: "h4",
  h5: "h4",
  h6: "h4",
  input: ({ checked }) => (checked ? "☑" : "☐"),
  table: ({ children }) => (
    <div className="scroll-box" role="region" aria-label="Table" tabIndex={0}>
      <table>{children}</table>
    </div>
  ),
  pre: ({ children }) => (
    <pre className="scroll-box" tabIndex={0}>
      {children}
    </pre>
  ),
});

/** An answer's Markdown, where only the answer's own sources can be clicked. */
export const SafeMarkdown = memo(function SafeMarkdown({
  text,
  sources,
}: {
  text: string;
  sources: Source[];
}) {
  return (
    <div className="answer">
      <Markdown
        remarkPlugins={[[remarkGfm, { singleTilde: false }]]}
        components={components(sources)}
        // The addresses stay as written: AnswerLink decides, and nothing else uses them.
        urlTransform={(url) => url}
      >
        {text}
      </Markdown>
    </div>
  );
});
