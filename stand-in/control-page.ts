// The page where a person picks what the stand-in backend does. Development only.
import { ERRORS } from "./contract.ts";
import { CHAT } from "./scenarios.ts";

const option = (value: string, title: string) => `<option value="${value}">${title}</option>`;
const faults = [
  option("", "Works"),
  ...Object.keys(ERRORS).map((code) => option(code, `Error: ${code}`)),
  option("drop", "No connection"),
  option("html_page", "An error page that isn't in the contract's format"),
  option("silent", "Never answers"),
].join("");
const FAULT_ROUTES = [
  ["/api/session", "Opening the website"],
  ["/api/login", "Sign in"],
  ["/api/logout", "Log out"],
  ["/api/options", "Personas and features"],
  ["/api/chat", "Question, before the stream starts"],
  ["/api/google/disconnect", "Disconnect Google"],
  ["/api/notes/draft", "Prepare a note"],
  ["/api/notes", "Save a note"],
];

export const controlPage = () => `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Stand-in backend</title>
<style>
:root{color-scheme:light dark}body{font:16px/1.5 system-ui;max-width:680px;margin:24px auto;padding:0 16px 60px}
label{display:block;margin:14px 0 4px;font-weight:600}select{font:inherit;width:100%;padding:8px}
button{font:inherit;padding:8px 16px;margin-top:22px}h2{font-size:18px;margin:30px 0 0}#said{min-height:24px}
</style>
<h1>Stand-in backend</h1>
<p>Pick what happens next, then use the website. Changes apply to the next request. Everything here is made up.</p>
<p id="said" role="status"></p>
<h2>A question</h2>
<label for="chat">What the next question does</label>
<select id="chat">${Object.entries(CHAT).map(([id, { title }]) => option(id, title)).join("")}</select>
<h2>Google and notes</h2>
<label for="google">Coming back from Google</label>
<select id="google">${["connected", "cancelled", "failed"].map((id) => option(id, id)).join("")}</select>
<label for="draft">The summary for a note</label>
<select id="draft">${option("normal", "Works")}${option("fallback", "Didn't work: the full answer is used")}</select>
<label for="features">Features that are set up</label>
<select id="features">${option("both", "Google and Save to vault")}${option("google", "Only Google")}${option("save_to_vault", "Only Save to vault")}${option("none", "Neither")}</select>
<h2>Problems</h2>
${FAULT_ROUTES.map(([path, title]) => `<label for="${path}">${title}</label><select id="${path}" data-fault>${faults}</select>`).join("\n")}
<button id="reset">Back to normal</button>
<script>
const $ = (id) => document.getElementById(id);
const faults = [...document.querySelectorAll("[data-fault]")];
const call = async (path, body) => (await fetch(path, body && { method: "POST", body: JSON.stringify(body) })).json();
function show(s) {
  for (const id of ["chat", "google", "draft"]) $(id).value = s[id];
  const { google, save_to_vault } = s.features;
  $("features").value = google ? (save_to_vault ? "both" : "google") : save_to_vault ? "save_to_vault" : "none";
  for (const f of faults) f.value = s.faults[f.id]?.kind ?? "";
}
document.onchange = async () => {
  const features = $("features").value;
  show(await call("/stand-in/settings", {
    chat: $("chat").value, google: $("google").value, draft: $("draft").value,
    features: { google: ["both", "google"].includes(features), save_to_vault: ["both", "save_to_vault"].includes(features) },
    faults: Object.fromEntries(faults.filter((f) => f.value).map((f) => [f.id, { kind: f.value }])),
  }));
  $("said").textContent = "Set. It applies to the next request.";
};
$("reset").onclick = async () => { show(await call("/stand-in/reset", {})); $("said").textContent = "Everything is back to normal."; };
call("/stand-in/settings").then(show);
</script></html>`;
