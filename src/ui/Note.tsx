import { Check, CircleAlert, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { Failure } from "../api/errors.ts";

const ICONS = { info: Info, ok: Check, warning: TriangleAlert, error: CircleAlert };

type Props = { kind?: keyof typeof ICONS; icon?: ReactNode; live?: boolean; children: ReactNode };

/** A boxed message: always an icon and words. `live` reads it out when it appears. */
export function Note({ kind = "info", icon, live, children }: Props) {
  const Icon = ICONS[kind];
  return (
    <div className={`note note-${kind}`} role={live ? (kind === "error" ? "alert" : "status") : undefined}>
      {icon ?? <Icon size={20} aria-hidden="true" />}
      <div>{children}</div>
    </div>
  );
}

/** The small reference that lets a problem be traced in the backend's log. */
export function Reference({ failure }: { failure: Failure }) {
  return failure.requestId ? (
    <span className="reference">Reference: {failure.requestId}</span>
  ) : null;
}
