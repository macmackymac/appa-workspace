import { Check, CircleDashed, Ellipsis, Info, Repeat, Square, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { Source } from "../api/types.ts";
import { OutsideLink } from "../ui/OutsideLink.tsx";
import { Note } from "../ui/Note.tsx";
import { Sign } from "../ui/Sign.tsx";
import type { SignName } from "../ui/signs.ts";
import { siteName } from "./links.ts";
import {
  answeredByBackup,
  duration,
  fallbackWords,
  runningWords,
  stepInCard,
  stepWords,
  type Step,
  type Turn,
} from "./turns.ts";

type RowProps = { sign: SignName; dim?: boolean; icon?: ReactNode; title: ReactNode; ja?: string; detail: string };

function Row({ sign, dim, icon, title, ja, detail }: RowProps) {
  return (
    <li>
      <Sign name={sign} dim={dim} />
      <div>
        <div className="step-title">
          {icon}
          {title}
          {ja && (
            <span className="ja" lang="ja">
              {ja}
            </span>
          )}
        </div>
        {detail && <div className="small quiet">{detail}</div>}
      </div>
    </li>
  );
}

const icon = { size: 16, strokeWidth: 3, "aria-hidden": true } as const;

function StepRow({ step, ended }: { step: Step; ended: boolean }) {
  const words = stepWords(step, ended);
  let mark = <Check {...icon} className="ok" />;
  if (step.name === "switch") mark = <Repeat {...icon} />;
  else if (step.state === "failed") mark = <X {...icon} className="bad" />;
  else if (step.state === "running") mark = ended ? <CircleDashed {...icon} /> : <Ellipsis {...icon} />;
  return <Row {...words} icon={mark} dim={step.state === "failed" || (ended && step.state === "running")} />;
}

/** What the chatbot is doing right now, with the time so far. */
function NowCard({ turn }: { turn: Turn }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const clock = setInterval(tick, 1000);
    // The browser slows the clock in the background, so catch up at once.
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(clock);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  const step = stepInCard(turn);
  const elapsed = now - turn.startedAt;
  const long = elapsed >= 60_000;
  return (
    <li className="now">
      <div className="now-card">
        <svg className="wind" viewBox="0 0 300 16" preserveAspectRatio="none" aria-hidden="true">
          <path d="M2 9q25-12 50 0t50 0t50 0t50 0t50 0t46 0" />
        </svg>
        <div className="now-words">
          <Sign name={step ? stepWords(step, false).sign : "air"} size={44} />
          <div>
            <b>{step ? runningWords(step) : turn.said || "Working"}</b>
            <span data-testid="elapsed">
              {duration(elapsed, true)}
              {long && " · Still working"}
            </span>
            {long && <span>This can take up to about 3 and a half minutes.</span>}
          </div>
        </div>
        <p className="small quiet">Keep this page open until the answer is ready.</p>
      </div>
    </li>
  );
}

export function StepList({ turn }: { turn: Turn }) {
  const { status, steps, startedAt, endedAt = startedAt } = turn;
  const inCard = stepInCard(turn);
  const ended = status !== "running";
  return (
    <ol className="steps">
      {steps.map((step) => step !== inCard && <StepRow key={step.id} step={step} ended={ended} />)}
      {status === "running" && <NowCard turn={turn} />}
      {status === "answered" && (
        <Row
          sign="fire"
          icon={<Check {...icon} className="ok" />}
          title="Answer ready"
          ja="完了"
          detail={duration(endedAt - startedAt, true)}
        />
      )}
      {status === "stopped" && (
        <Row
          sign="air"
          dim
          icon={<Square {...icon} />}
          title="You stopped this question"
          detail="No answer was written"
        />
      )}
    </ol>
  );
}

export function Sources({ turn }: { turn: Turn }) {
  const { answer } = turn;
  if (!answer) return null;
  return (
    <>
      {answer.fallback && (
        <Note icon={<Repeat size={20} aria-hidden="true" />}>{fallbackWords(turn)}</Note>
      )}
      {answeredByBackup(turn) && (
        <Note icon={<Repeat size={20} aria-hidden="true" />}>Answered by Groq, the backup AI.</Note>
      )}
      {answer.sources.length > 0 && (
        <section className="stack">
          <h3 className="small-heading">Sources</h3>
          <ol className="steps sources">
            {answer.sources.map((source, index) => (
              <SourceRow key={index} source={source} />
            ))}
          </ol>
        </section>
      )}
      {answer.sources.length === 0 && (
        <Note icon={<Info size={20} aria-hidden="true" />}>This answer has no web sources.</Note>
      )}
    </>
  );
}

const SourceRow = ({ source: { title, url, read } }: { source: Source }) => (
  <Row
    sign={read ? "earth" : "water"}
    dim={!read}
    title={<OutsideLink href={url}>{title}</OutsideLink>}
    detail={`${siteName(url)} · ${read ? "Read in full" : "Found, not read"}`}
  />
);
