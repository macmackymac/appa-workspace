// A small local server that follows the API contract with made-up answers.
// Development only: it accepts connections only from this computer.
//
//   node stand-in/server.ts     then open http://127.0.0.1:8787 to pick a scenario
import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";
import {
  checkChat,
  checkDraft,
  checkLogin,
  checkNote,
  count,
  DEFAULT_PERSONA,
  ERRORS,
  MAX_BODY_BYTES,
  noteFile,
  PERSONAS,
  Refused,
  type ErrorCode,
} from "./contract.ts";
import { controlPage } from "./control-page.ts";
import { CHAT, type Script } from "./scenarios.ts";

export const PORT = 8787;
export const WEBSITE = "http://localhost:5173";
export const PASSWORD = "fair-wind";

/** What a route does instead of working. `times` counts down; without it, it stays. */
export type Fault = {
  kind: ErrorCode | "drop" | "html_page" | "silent";
  times?: number;
};
export type Settings = {
  chat: string;
  /** Faults per path, such as "/api/options". */
  faults: Record<string, Fault>;
  google: "connected" | "cancelled" | "failed";
  draft: "normal" | "fallback";
  /** Seconds before a draft or a save answers. */
  noteWait: number;
  features: { google: boolean; save_to_vault: boolean };
  /** Persona IDs that no longer exist. */
  missingPersonas: string[];
  /** 1 is real time; 20 makes every wait 20 times shorter. */
  speed: number;
};
export type LogEntry = {
  at: string;
  method: string;
  path: string;
  body?: unknown;
  status?: number;
  code?: string;
  /** Milliseconds until the answer was finished, or until the browser closed the connection. */
  ms?: number;
  closedByBrowser?: boolean;
};
type World = { settings: Settings; log: LogEntry[]; notes: Map<string, string> };

const defaults = (): Settings => ({
  chat: "normal",
  faults: {},
  google: "connected",
  draft: "normal",
  noteWait: 1,
  features: { google: true, save_to_vault: true },
  missingPersonas: [],
  speed: 1,
});

const ROUTES: Record<string, "GET" | "POST"> = {
  "/api/health": "GET",
  "/api/login": "POST",
  "/api/logout": "POST",
  "/api/session": "GET",
  "/api/options": "GET",
  "/api/chat": "POST",
  "/api/google/connect": "GET",
  "/api/google/callback": "GET",
  "/api/google/disconnect": "POST",
  "/api/notes/draft": "POST",
  "/api/notes": "POST",
};
const WITHOUT_SESSION = ["/api/health", "/api/login", "/api/logout", "/api/session"];
const PAGES = ["/api/google/connect", "/api/google/callback"];

const SESSION = "appa_session=stand-in-session";
const GOOGLE = "appa_google=stand-in-google";
const set = (cookie: string) => `${cookie}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`;
const clear = (cookie: string) =>
  `${cookie.split("=")[0]}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
const has = (req: IncomingMessage, cookie: string) =>
  (req.headers.cookie ?? "").split(/;\s*/).includes(cookie);

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const parts: Buffer[] = [];
    let size = 0;
    req.on("data", (part: Buffer) => {
      size += part.length;
      if (size <= MAX_BODY_BYTES) parts.push(part);
    });
    req.on("end", () =>
      size > MAX_BODY_BYTES ? reject(new Refused("too_large")) : resolve(Buffer.concat(parts).toString()),
    );
    req.on("error", reject);
  });
}

function parse(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    throw new Refused("invalid_request", "The request isn't valid JSON.");
  }
}

function json(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function redirect(res: ServerResponse, to: string) {
  res.writeHead(302, { Location: to });
  res.end();
}

async function play(res: ServerResponse, script: Script, speed: number) {
  const started = Date.now();
  let open = true;
  let insideEvent = false;
  res.on("close", () => (open = false));
  res.writeHead(200, { "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
  res.flushHeaders();

  const keepAlive =
    script.keepAlive === false
      ? undefined
      : setInterval(() => open && !insideEvent && res.write(": keep-alive\n\n"), 10_000 / speed);
  res.on("close", () => clearInterval(keepAlive));

  const held: Uint8Array[] = [];
  for (const beat of script.beats) {
    while (open && Date.now() - started < (beat.at * 1000) / speed)
      await wait(Math.min(50, (beat.at * 1000) / speed - (Date.now() - started)));
    if (!open) return;
    if ("end" in beat) {
      if (beat.end === "cut") res.destroy();
      else res.end();
      return;
    }
    const bytes =
      "raw" in beat
        ? Buffer.from(beat.raw as string)
        : Buffer.from(`event: ${beat.event}\ndata: ${JSON.stringify(beat.data)}\n\n`);
    if (script.delivery === "together") held.push(bytes);
    else if (script.delivery === "pieces") {
      insideEvent = true;
      for (const byte of bytes) {
        res.write(Uint8Array.of(byte));
        await new Promise(setImmediate);
      }
      insideEvent = false;
    } else res.write(bytes);
  }
  if (held.length) res.write(Buffer.concat(held));
  // A silent connection stays open until the browser gives up.
  if (script.keepAlive !== false) res.end();
}

const ID_LETTERS = "abcdefghijklmnopqrstuvwxyz0123456789";
function newNoteId(): string {
  const time = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  return `${time}-${[...randomBytes(6)].map((byte) => ID_LETTERS[byte % 36]).join("")}`;
}

function shorten(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return count(clean) <= max ? clean : [...clean].slice(0, max).join("").trim();
}

async function handle(req: IncomingMessage, res: ServerResponse, world: World, entry: LogEntry) {
  const { settings } = world;
  const path = entry.path;
  const seconds = (value: number) => wait((value * 1000) / settings.speed);
  const signedIn = has(req, SESSION);
  const google = signedIn && has(req, GOOGLE);

  if (!Object.hasOwn(ROUTES, path) || ROUTES[path] !== req.method) throw new Refused("not_found");

  const fault = settings.faults[path];
  if (fault) {
    if (fault.times !== undefined && --fault.times <= 0) delete settings.faults[path];
    if (req.method === "POST") {
      const sent = await readBody(req);
      if (path !== "/api/login") entry.body = JSON.parse(sent || "null");
    }
    if (fault.kind === "drop") return void res.destroy();
    if (fault.kind === "silent") return;
    if (fault.kind === "html_page") {
      res.writeHead(502, { "Content-Type": "text/html" });
      res.end("<!doctype html><h1>502: BAD_GATEWAY</h1><p>Code: RAW_HOSTING_ERROR</p>");
      return;
    }
    throw new Refused(fault.kind);
  }

  if (req.method === "POST" && req.headers.origin !== WEBSITE) throw new Refused("bad_origin");
  if (!signedIn && PAGES.includes(path)) return redirect(res, `${WEBSITE}/`);
  if (!signedIn && !WITHOUT_SESSION.includes(path)) throw new Refused("not_signed_in");
  const sent = req.method === "POST" ? await readBody(req) : "";
  const body = () => parse(sent);
  if (sent && path !== "/api/login") {
    try {
      entry.body = JSON.parse(sent);
    } catch {
      entry.body = "(not JSON)";
    }
  }

  switch (path) {
    case "/api/health":
      return json(res, 200, { status: "ok", version: "2.0.0" });

    case "/api/login":
      if (checkLogin(body()).password !== PASSWORD) {
        await seconds(0.8);
        throw new Refused("wrong_password");
      }
      res.setHeader("Set-Cookie", set(SESSION));
      return json(res, 200, { ok: true });

    case "/api/logout":
      res.setHeader("Set-Cookie", [clear(SESSION), clear(GOOGLE), clear("appa_oauth=")]);
      return json(res, 200, { ok: true });

    case "/api/session":
      return json(res, 200, { signed_in: signedIn, google_connected: google });

    case "/api/options":
      return json(res, 200, {
        personas: PERSONAS.filter(({ id }) => !settings.missingPersonas.includes(id)),
        default_persona: DEFAULT_PERSONA,
        features: settings.features,
      });

    case "/api/chat": {
      const request = checkChat(body());
      const topic = request.history.filter((item) => item.role === "user").length;
      const script = CHAT[settings.chat].script(topic, request);
      if (script.endsGoogle) res.setHeader("Set-Cookie", clear(GOOGLE));
      if (req.headers.accept === "application/json") {
        const found = script.beats.find((beat) => "event" in beat && beat.event === "answer");
        if (!found || !("data" in found)) throw new Refused("llm_unavailable");
        return json(res, 200, found.data);
      }
      return play(res, script, settings.speed);
    }

    case "/api/google/connect":
      if (!settings.features.google) return redirect(res, `${WEBSITE}/?google=failed`);
      // The real backend goes to Google's consent page here. The stand-in comes straight back.
      return redirect(res, `${WEBSITE}/api/google/callback`);

    case "/api/google/callback":
      if (settings.google === "connected") res.setHeader("Set-Cookie", set(GOOGLE));
      return redirect(res, `${WEBSITE}/?google=${settings.google}`);

    case "/api/google/disconnect":
      res.setHeader("Set-Cookie", clear(GOOGLE));
      return json(res, 200, { ok: true });

    case "/api/notes/draft": {
      const request = checkDraft(body());
      await seconds(settings.noteWait);
      const fallback = request.mode === "summary" && settings.draft === "fallback";
      const summary = request.mode === "summary" && !fallback;
      return json(res, 200, {
        note_id: newNoteId(),
        title: summary ? shorten(`Note: ${request.question}`, 60) : shorten(request.question, 60),
        body: summary
          ? "Comfort, brightness and device support matter most.\n\n- Weight, and fit over your own glasses.\n- A bright display for use outdoors.\n- Support for your phone and laptop."
          : request.answer,
        sources: request.sources.map(({ title, url }) => ({ title, url })),
        fallback,
      });
    }

    case "/api/notes": {
      const note = checkNote(body());
      await seconds(settings.noteWait);
      const file = noteFile(note);
      const saved = world.notes.get(note.note_id);
      if (saved !== undefined && saved !== file) throw new Refused("note_conflict");
      world.notes.set(note.note_id, file);
      return json(res, 200, { status: "saved", note_id: note.note_id });
    }
  }
}

/** Routes for picking a scenario and reading the request log. Not part of the contract. */
async function control(req: IncomingMessage, res: ServerResponse, world: World, path: string) {
  if (path === "/" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return void res.end(controlPage());
  }
  if (path === "/stand-in/settings" && req.method === "GET") return json(res, 200, world.settings);
  if (path === "/stand-in/settings" && req.method === "POST") {
    const changes = JSON.parse(await readBody(req)) as Partial<Settings>;
    if (changes.chat !== undefined && !Object.hasOwn(CHAT, changes.chat))
      return json(res, 400, { problem: `No scenario named ${changes.chat}` });
    for (const path of Object.keys(changes.faults ?? {}))
      if (!Object.hasOwn(ROUTES, path)) return json(res, 400, { problem: `No route ${path}` });
    Object.assign(world.settings, changes);
    return json(res, 200, world.settings);
  }
  if (path === "/stand-in/reset" && req.method === "POST") {
    Object.assign(world, { settings: defaults(), log: [], notes: new Map() });
    return json(res, 200, world.settings);
  }
  if (path === "/stand-in/log" && req.method === "GET") return json(res, 200, world.log);
  res.writeHead(404);
  res.end();
}

export function createStandIn(): Server {
  // Each test sends its own x-stand-in-world header, so tests can run side by side.
  const worlds = new Map<string, World>();
  return createServer((req, res) => {
    const name = String(req.headers["x-stand-in-world"] ?? "default");
    let world = worlds.get(name);
    if (!world) worlds.set(name, (world = { settings: defaults(), log: [], notes: new Map() }));

    const path = new URL(req.url ?? "/", "http://stand-in").pathname;
    if (!path.startsWith("/api")) {
      control(req, res, world, path).catch(() => json(res, 400, { problem: "Not understood" }));
      return;
    }

    const started = Date.now();
    const requestId = `r_${randomBytes(3).toString("hex")}`;
    const entry: LogEntry = { at: new Date().toISOString(), method: req.method ?? "", path };
    world.log.push(entry);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Request-Id", requestId);
    res.on("close", () => {
      entry.status = res.statusCode;
      entry.ms = Date.now() - started;
      entry.closedByBrowser = !res.writableEnded && !res.errored;
    });

    handle(req, res, world, entry).catch((problem: unknown) => {
      const refused = problem instanceof Refused ? problem : new Refused("internal");
      entry.code = refused.code;
      if (res.headersSent) return void res.destroy();
      json(res, ERRORS[refused.code].status, {
        error: { code: refused.code, message: refused.message, request_id: requestId },
      });
    });
  });
}

export function startStandIn(port = PORT): Promise<Server> {
  const server = createStandIn();
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await startStandIn();
  console.log(`Stand-in backend: http://127.0.0.1:${PORT} (pick a scenario there). Password: ${PASSWORD}`);
}
