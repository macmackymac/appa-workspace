import type { Page } from "@playwright/test";
import { DEFAULT_PERSONA } from "../stand-in/contract.ts";
import { PASSWORD, type LogEntry } from "../stand-in/server.ts";
import {
  button,
  card,
  expect,
  field,
  LAPTOP,
  PHONE,
  picture,
  ready,
  send,
  shotName,
  signIn,
  test,
} from "./kit.ts";

const save = (page: Page) => button(page, "Save to vault");
const dialog = (page: Page) => page.getByRole("dialog");
const title = (page: Page) => page.getByLabel("Title");
const summary = (page: Page) => page.getByLabel("Summary");
const persona = (page: Page, name: string) => button(page, `Persona: ${name}. Change`);
type Saved = { note_id: string; title: string; body: string; sources: { url: string }[] };
const saved = (log: LogEntry[]) => log.map(({ body }) => body as Saved);

const answered = async (page: Page) => {
  await signIn(page);
  await send(page);
  await ready(page);
};
/** Opens the note and waits until it can be edited. */
const open = async (page: Page) => {
  await save(page).last().click();
  await expect(title(page)).toBeVisible();
};
const toConfirm = async (page: Page) => {
  await button(page, "Next: check sources").click();
  await button(page, "Next: confirm").click();
};

test.beforeEach(async ({ standIn, page }) => {
  await standIn.set({ speed: 20 });
  await page.setViewportSize(PHONE);
});

// Personas

test("W18 the default is used, a change applies to the next question and keeps the chat", async ({
  page,
  standIn,
}) => {
  await answered(page);
  await persona(page, "Personal Research Analyst").click();
  await page.getByText("Lead Developer").click();
  await ready(page);
  await page.reload();
  await expect(persona(page, "Lead Developer")).toBeVisible();
  await send(page);
  await ready(page, 2);
  const sent = (await standIn.log("/api/chat")).map(({ body }) => (body as { persona: string }).persona);
  expect(sent).toEqual([DEFAULT_PERSONA, "lead-developer"]);
});

test("W18 a persona that no longer exists falls back to the default", async ({ page, standIn }) => {
  await signIn(page);
  await persona(page, "Personal Research Analyst").click();
  await page.getByText("Lead Developer").click();
  await standIn.set({ missingPersonas: ["lead-developer"] });
  await page.reload();
  await expect(persona(page, "Personal Research Analyst")).toBeVisible();
  await send(page);
  await ready(page);
  expect((await standIn.log("/api/chat"))[0].body).toMatchObject({ persona: DEFAULT_PERSONA });
});

test("W18 without options the chat works, without persona, Google or saving", async ({
  page,
  standIn,
}) => {
  await page.setViewportSize(LAPTOP);
  await standIn.set({ faults: { "/api/options": { kind: "internal" } } });
  await answered(page);
  await expect(page.getByText("The personas couldn't be loaded.")).toBeVisible();
  await expect(save(page)).toHaveCount(0);
  await expect(button(page, "Connect Google")).toHaveCount(0);
  expect((await standIn.log("/api/chat"))[0].body).not.toHaveProperty("persona");
  await picture(page, shotName("no-options"));
  await standIn.set({ faults: {} });
  await button(page, "Try again").click();
  await expect(save(page)).toBeVisible();
  await expect(persona(page, "Personal Research Analyst")).toBeVisible();
});

test("W2 a 401 from options shows the sign-in page, and the chat comes back", async ({
  page,
  standIn,
}) => {
  await answered(page);
  await field(page).fill("typed");
  await standIn.set({ faults: { "/api/options": { kind: "not_signed_in", times: 1 } } });
  await page.reload();
  await signInAgain(page);
  await ready(page);
  await expect(field(page)).toHaveValue("typed");
});

const signInAgain = async (page: Page) => {
  await page.getByLabel("Password").fill(PASSWORD);
  await button(page, "Sign in").click();
};

// Google

test("W19 connecting and disconnecting, with the chat and the question kept", async ({
  page,
  standIn,
}) => {
  await page.setViewportSize(LAPTOP);
  await answered(page);
  await field(page).fill("typed");
  const status = page.locator(".rail-status");
  await expect(status).toHaveText("Not connected");
  await button(page, "Connect Google").click();
  await expect(page.getByText("Google is connected.")).toBeVisible();
  await expect(page).toHaveURL("http://localhost:5173/");
  await expect(status).toHaveText("Connected");
  await ready(page);
  await expect(field(page)).toHaveValue("typed");
  await picture(page, shotName("google-connected"));
  await page.reload();
  await expect(status).toHaveText("Connected");
  await expect(page.getByText("Google is connected.")).toHaveCount(0);

  await standIn.set({ faults: { "/api/google/disconnect": { kind: "internal", times: 1 } } });
  await button(page, "Disconnect").click();
  await expect(page.getByText("Google is still connected.")).toBeVisible();
  await button(page, "Disconnect").click();
  await expect(status).toHaveText("Not connected");
  await expect(page.getByText("Google is still connected.")).toHaveCount(0);
});

for (const [google, words] of [
  ["cancelled", "Google isn't connected."],
  ["failed", "Google couldn't be connected."],
] as const)
  test(`W19 coming back from Google with "${google}" is shown once`, async ({ page, standIn }) => {
    await standIn.set({ google });
    await signIn(page);
    await button(page, "Menu").click();
    await button(page, "Connect Google").click();
    await expect(page.getByText(words)).toBeVisible();
    await expect(page).toHaveURL("http://localhost:5173/");
    await picture(page, shotName(`google-${google}`));
    await button(page, "OK").click();
    await expect(page.getByText(words)).toHaveCount(0);
    await page.reload();
    await expect(field(page)).toBeVisible();
    await expect(page.getByText(words)).toHaveCount(0);
  });

test("W19 an address that only claims to be connected isn't believed", async ({ page }) => {
  await signIn(page);
  await page.goto("/?google=connected");
  await expect(page.getByText("Google couldn't be connected.")).toBeVisible();
});

test("W19 and W20 features that are off are hidden, and all are off during a question", async ({
  page,
  standIn,
}) => {
  await page.setViewportSize(LAPTOP);
  await answered(page);
  await standIn.set({ speed: 1 });
  await send(page);
  await expect(card(page)).toBeVisible();
  await expect(button(page, "Connect Google")).toBeDisabled();
  await expect(save(page)).toBeDisabled();
  await button(page, "Stop").click();
  await expect(save(page)).toHaveCount(1); // Only the answer has one, not the stopped question.
  await expect(button(page, "Connect Google")).toBeEnabled();

  await standIn.set({ features: { google: false, save_to_vault: false } });
  await page.reload();
  await ready(page);
  await expect(persona(page, "Personal Research Analyst")).toBeVisible();
  await expect(save(page)).toHaveCount(0);
  await expect(page.locator(".rail")).not.toContainText("Google");
});

// Save to vault

test("W20 preparing can be cancelled, and nothing is saved before Send", async ({
  page,
  standIn,
}) => {
  await standIn.set({ noteWait: 40 });
  await answered(page);
  await save(page).click();
  await expect(dialog(page)).toContainText("Preparing the note");
  await picture(page, shotName("save-preparing"));
  await button(page, "Cancel").click();
  await expect(dialog(page)).toHaveCount(0);
  await expect.poll(async () => (await standIn.log("/api/notes/draft"))[0].closedByBrowser).toBe(true);

  await standIn.set({ noteWait: 1 });
  await open(page);
  await toConfirm(page);
  await expect(dialog(page)).toContainText("Nothing is saved until you press Send.");
  expect(await standIn.log("/api/notes")).toHaveLength(0);
  const drafts = await standIn.log("/api/notes/draft");
  expect(drafts).toHaveLength(2);
  expect(drafts[1].body).toMatchObject({ mode: "summary" });
});

test("W21 the limits, the ticks, and a saved note that is exactly what the screen shows", async ({
  page,
  standIn,
}) => {
  await answered(page);
  await open(page);
  const next = button(page, "Next: check sources");
  await title(page).fill("🕶".repeat(60));
  await expect(next).toBeEnabled();
  await title(page).fill("🕶".repeat(61));
  await expect(dialog(page)).toContainText("Shorten the title to 60 characters. 61 of 60");
  await expect(next).toBeDisabled();
  await title(page).fill("   ");
  await expect(dialog(page)).toContainText("The note needs a title.");
  await expect(next).toBeDisabled();
  await title(page).fill("  My   own title ");
  await summary(page).fill(" \n");
  await expect(dialog(page)).toContainText("The note needs a summary.");
  await expect(next).toBeDisabled();
  await summary(page).fill("Line one\n\n- 日本語");
  await next.click();

  const ticks = page.getByRole("checkbox");
  const ticked = () => ticks.evaluateAll((all) => all.map((box) => (box as HTMLInputElement).checked));
  expect(await ticked()).toEqual([true, true, false]);
  await ticks.nth(0).uncheck();
  await ticks.nth(2).check();
  await button(page, "Next: confirm").click();
  await button(page, "Back").click();
  expect(await ticked()).toEqual([false, true, true]);
  await button(page, "Back").click();
  await expect(summary(page)).toHaveValue("Line one\n\n- 日本語");
  await toConfirm(page);
  await expect(page.locator(".ticket")).toContainText("My own title");
  await expect(page.locator(".ticket")).toContainText("2 of 3");
  await button(page, "Send to vault").click();
  await expect(dialog(page)).toContainText("Sent to your vault inbox");

  const [note] = saved(await standIn.log("/api/notes"));
  expect(note).toMatchObject({ title: "My own title", body: "Line one\n\n- 日本語" });
  expect(note.sources.map(({ url }) => url)).toEqual([
    "https://example.org/brightness",
    "https://example.net/compared",
  ]);
});

test("W22 a double press saves once, and W23 a saved note's ID is never used again", async ({
  page,
  standIn,
}) => {
  await answered(page);
  await open(page);
  await toConfirm(page);
  await button(page, "Send to vault").dblclick();
  await expect(dialog(page)).toContainText("Sent to your vault inbox");
  expect(await standIn.log("/api/notes")).toHaveLength(1);
  await button(page, "Back to the chat").click();
  await open(page);
  await toConfirm(page);
  await button(page, "Send to vault").click();
  await expect(dialog(page)).toContainText("Sent to your vault inbox");
  const [first, second] = saved(await standIn.log("/api/notes"));
  expect(second.note_id).not.toBe(first.note_id);
});

for (const [kind, words] of [
  ["inbox_unavailable", "Not sent."],
  ["inbox_access", "Not sent."],
  ["internal", "Not confirmed."],
  ["drop", "Not confirmed."],
  ["html_page", "Not confirmed."],
] as const)
  test(`W22 after "${kind}" a retry sends the same note with the edits`, async ({ page, standIn }) => {
    await answered(page);
    await open(page);
    await title(page).fill("Edited");
    await toConfirm(page);
    // Edge repeats a dropped request once by itself, so the fault stays until it's taken away.
    await standIn.set({ faults: { "/api/notes": { kind } } });
    await button(page, "Send to vault").click();
    await expect(page.getByRole("alert")).toContainText(words);
    for (const wrong of ["BAD_GATEWAY", "Nothing is saved"])
      await expect(dialog(page)).not.toContainText(wrong);
    if (kind === "inbox_unavailable") {
      await expect(page.getByRole("alert")).toContainText(/Reference: r_\w+/);
      await picture(page, shotName("save-failed"));
    }
    await standIn.set({ faults: {} });
    await button(page, "Try again").click();
    await expect(dialog(page)).toContainText("Sent to your vault inbox");
    const all = saved(await standIn.log("/api/notes"));
    expect(all[0].title).toBe("Edited");
    expect(all.length).toBeGreaterThan(1);
    for (const note of all) expect(note).toEqual(all[0]);
  });

test("W22 and W16 a reload while sending keeps the edits and the same note", async ({
  page,
  standIn,
}) => {
  await answered(page);
  await open(page);
  await title(page).fill("Edited");
  await toConfirm(page);
  await standIn.set({ faults: { "/api/notes": { kind: "silent", times: 1 } } });
  await button(page, "Send to vault").click();
  await expect(dialog(page)).toContainText("Sending the note");
  await expect.poll(async () => (await standIn.log("/api/notes")).length).toBe(1);
  await page.reload();
  await expect(page.locator(".ticket")).toContainText("Edited");
  await expect(page.getByRole("alert")).toContainText("Not confirmed.");
  await button(page, "Try again").click();
  await expect(dialog(page)).toContainText("Sent to your vault inbox");
  const [first, second] = saved(await standIn.log("/api/notes"));
  expect(second).toEqual(first);
});

test("W16 closing keeps the edits, also after coming back from Google", async ({ page, standIn }) => {
  await page.setViewportSize(LAPTOP);
  await answered(page);
  await open(page);
  await title(page).fill("Edited");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await button(page, "Connect Google").click();
  await expect(page.getByText("Google is connected.")).toBeVisible();
  await open(page);
  await expect(title(page)).toHaveValue("Edited");
  expect(await standIn.log("/api/notes/draft")).toHaveLength(1);
});

for (const route of ["/api/notes/draft", "/api/notes"])
  test(`W2 a 401 from ${route} shows the sign-in page, and the note comes back`, async ({
    page,
    standIn,
  }) => {
    await answered(page);
    const fault = { faults: { [route]: { kind: "not_signed_in", times: 1 } } } as const;
    if (route === "/api/notes/draft") {
      await standIn.set(fault);
      await save(page).click();
      await signInAgain(page);
      await button(page, "Try again").click();
      await expect(title(page)).toBeVisible();
      return;
    }
    await open(page);
    await title(page).fill("Edited");
    await toConfirm(page);
    await standIn.set(fault);
    await button(page, "Send to vault").click();
    await signInAgain(page);
    await expect(page.locator(".ticket")).toContainText("Edited");
    await button(page, "Try again").click();
    await expect(dialog(page)).toContainText("Sent to your vault inbox");
  });

test("W23 a conflict keeps the edits and can be saved as a new note", async ({ page, standIn }) => {
  await answered(page);
  await open(page);
  await title(page).fill("Edited");
  await summary(page).fill("My summary");
  await button(page, "Next: check sources").click();
  await page.getByRole("checkbox").nth(0).uncheck();
  await button(page, "Next: confirm").click();
  await standIn.set({ faults: { "/api/notes": { kind: "note_conflict", times: 1 } } });
  await button(page, "Send to vault").click();
  await expect(dialog(page)).toContainText("An earlier version of this note was already sent.");
  await expect(dialog(page)).toContainText("That makes a second note in your vault.");
  await expect(title(page)).toHaveValue("Edited");
  await expect(dialog(page).getByRole("button", { name: /^(Next|Try again|Send)/ })).toHaveCount(0);
  await picture(page, shotName("save-conflict"));

  await title(page).fill("");
  await expect(button(page, "Save as a new note")).toBeDisabled();
  await title(page).fill("Edited");

  // Getting the new note can fail too, and the old one still can't be sent, not even after a reload.
  await standIn.set({ faults: { "/api/notes/draft": { kind: "llm_unavailable", times: 1 } } });
  await button(page, "Save as a new note").click();
  await expect(dialog(page)).toContainText("That didn't work:");
  await page.reload();
  await expect(title(page)).toHaveValue("Edited");
  await button(page, "Save as a new note").click();
  await expect(page.locator(".ticket")).toContainText("Edited");
  await expect(page.locator(".ticket")).toContainText("1 of 3");
  await button(page, "Send to vault").click();
  await expect(dialog(page)).toContainText("Sent to your vault inbox");
  const [first, second] = saved(await standIn.log("/api/notes"));
  expect(second.note_id).not.toBe(first.note_id);
  expect({ ...second, note_id: "" }).toEqual({ ...first, note_id: "" });
  expect((await standIn.log("/api/notes/draft")).at(-1)?.body).toMatchObject({ mode: "full" });
});

test("W23 a note that's too long goes back to Edit with the text kept", async ({ page, standIn }) => {
  await answered(page);
  await open(page);
  const long = "長い".repeat(4000);
  await summary(page).fill(long);
  await toConfirm(page);
  await button(page, "Send to vault").click();
  await expect(page.getByRole("alert")).toContainText(/The note is too long by \d+ bytes/);
  await expect(summary(page)).toHaveValue(long);
  await picture(page, shotName("save-too-long"));
  await summary(page).fill("Short");
  await toConfirm(page);
  await button(page, "Send to vault").click();
  await expect(dialog(page)).toContainText("Sent to your vault inbox");
  const [first, second] = saved(await standIn.log("/api/notes"));
  expect(second.note_id).toBe(first.note_id);
});

test("W24 the fallback message, and the Google warning on that answer and later ones", async ({
  page,
  standIn,
}) => {
  const warning = page.getByText("This chat used your Google data.");
  const fallback = page.getByText("This is the full answer.");
  const check = async (index: number, warned: boolean) => {
    await save(page).nth(index).click();
    await expect(title(page)).toBeVisible();
    await expect(fallback).toHaveCount(0);
    await toConfirm(page);
    await expect(warning).toHaveCount(warned ? 1 : 0);
  };
  const close = () => button(page, "Close").click();

  await answered(page);
  await standIn.set({ chat: "google_data" });
  await send(page);
  await ready(page, 2);
  await standIn.set({ chat: "normal" });
  await send(page);
  await ready(page, 3);
  await check(0, false);
  await close();
  await check(1, true);
  await picture(page, shotName("save-google-data"));
  await close();
  await check(2, true);
  await close();

  await button(page, "Menu").click();
  await button(page, "New chat").click();
  await button(page, "Start a new chat").click();
  await send(page);
  await ready(page);
  await check(0, false);
  await button(page, "Send to vault").click();
  await button(page, "Back to the chat").click();
  await standIn.set({ draft: "fallback" });
  await open(page);
  await expect(fallback).toBeVisible();
  await picture(page, shotName("save-fallback"));
});

test("W25 a note that can't be prepared says why and can be tried again", async ({
  page,
  standIn,
}) => {
  await answered(page);
  await standIn.set({ faults: { "/api/notes/draft": { kind: "drop" } } });
  await save(page).click();
  await expect(page.getByRole("alert")).toContainText("The note couldn't be prepared.");
  await standIn.set({ faults: {} });
  await button(page, "Try again").click();
  await expect(title(page)).toBeVisible();
});

test("W20 and W22 no reply for 90 seconds is a lost connection", async ({ page, standIn }) => {
  // The browser's own time limit can't be sped up, so this checks the limit the page asks for.
  await page.addInitScript(() => {
    const real = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (ms) => real(ms === 90_000 ? 300 : ms);
  });
  await answered(page);
  await standIn.set({ faults: { "/api/notes/draft": { kind: "silent", times: 1 } } });
  await save(page).click();
  await expect(page.getByRole("alert")).toContainText("The note couldn't be prepared.");
  await button(page, "Try again").click();
  await toConfirm(page);
  await standIn.set({ faults: { "/api/notes": { kind: "silent", times: 1 } } });
  await button(page, "Send to vault").click();
  await expect(page.getByRole("alert")).toContainText("Not confirmed.");
});

test("W3 logging out also clears an unsaved note, here and in the other tab", async ({
  page,
  context,
}) => {
  await answered(page);
  await open(page);
  await title(page).fill("marker-note");
  const storage = () => page.evaluate(() => JSON.stringify({ ...sessionStorage }));
  expect(await storage()).toContain("marker-note");
  const other = await context.newPage();
  await other.setViewportSize(LAPTOP);
  await other.goto("/");
  await button(other, "Log out").click();
  await expect(page.getByLabel("Password")).toBeVisible();
  expect(await storage()).toBe("{}");
});

test("W27 a note can be saved with the keyboard alone", async ({ page }) => {
  await answered(page);
  await save(page).focus();
  await page.keyboard.press("Enter");
  await expect(title(page)).toBeVisible();
  /** Moves on with Tab until the right thing has the focus, as a person would. */
  const press = async (name: string | RegExp, key = "Enter") => {
    const target = page.getByRole(key === "Space" ? "checkbox" : "button", { name });
    for (let i = 0; i < 12; i++) {
      if (await target.evaluate((item) => item === document.activeElement)) break;
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => document.activeElement?.closest("dialog, body")?.tagName)).toBeTruthy();
    }
    await expect(target).toBeFocused();
    await page.keyboard.press(key);
  };
  await press("Next: check sources");
  await press(/^Include AR glasses compared/, "Space");
  await press("Next: confirm");
  await expect(page.locator(".ticket")).toContainText("3 of 3");
  await press("Send to vault");
  await expect(dialog(page)).toContainText("Sent to your vault inbox");
  await press("Back to the chat");
  await expect(dialog(page)).toHaveCount(0);
  await expect(save(page)).toBeFocused();
});

for (const colorScheme of ["light", "dark"] as const)
  test(`screenshots for step 3, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    const shot = (name: string) => picture(page, shotName(`${colorScheme}-${name}`));
    await answered(page);
    await button(page, "Menu").click();
    await button(page, "Connect Google").click();
    await button(page, "OK").click();
    await button(page, "Menu").click();
    await shot("phone-13-connected");
    await page.keyboard.press("Escape");
    await open(page);
    await shot("phone-14-edit");
    await page.setViewportSize(LAPTOP);
    await shot("laptop-D-save");
    await page.setViewportSize(PHONE);
    await button(page, "Next: check sources").click();
    await shot("phone-15-sources");
    await button(page, "Next: confirm").click();
    await shot("phone-16-confirm");
    await button(page, "Send to vault").click();
    await expect(dialog(page)).toContainText("Sent to your vault inbox");
    await shot("phone-17-sent");
  });
