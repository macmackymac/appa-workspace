import { test as base, expect, type Page } from "@playwright/test";
import { PASSWORD, PORT, type LogEntry, type Settings } from "../stand-in/server.ts";

const CONTROL = `http://127.0.0.1:${PORT}/stand-in`;

/** Playwright adds a style of its own while it takes a picture, and the policy refuses that too. */
let takingPicture = false;
export async function picture(page: Page, path: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  takingPicture = true;
  await page.screenshot({ path: `test-results/shots/${path}.png` });
  await page.waitForTimeout(100);
  takingPicture = false;
}

type StandIn = {
  set: (changes: Partial<Settings>) => Promise<void>;
  log: (path?: string) => Promise<LogEntry[]>;
};

/** Every test gets its own stand-in world, so tests can run side by side. */
export const test = base.extend<{
  standIn: StandIn;
  noPolicyErrors: void;
  /** For the one test that breaks the policy on purpose. */
  breaksPolicy: boolean;
}>({
  breaksPolicy: [false, { option: true }],
  extraHTTPHeaders: async ({ locale }, provide, info) => {
    void locale;
    await provide({ "x-stand-in-world": `${info.project.name} ${info.testId} ${info.repeatEachIndex}` });
  },
  standIn: async ({ request }, provide) => {
    await provide({
      set: async (changes) => {
        const reply = await request.post(`${CONTROL}/settings`, { data: changes });
        expect(reply.ok(), await reply.text()).toBe(true);
      },
      log: async (path) => {
        const entries = (await (await request.get(`${CONTROL}/log`)).json()) as LogEntry[];
        return path ? entries.filter((entry) => entry.path === path) : entries;
      },
    });
  },
  // No screen may break the security policy, so every test checks it.
  noPolicyErrors: [
    async ({ page, breaksPolicy }, provide) => {
      const problems: string[] = [];
      page.on("console", (message) => {
        if (takingPicture) return;
        if (/content.security.policy|refused to/i.test(message.text())) problems.push(message.text());
      });
      page.on("pageerror", (error) => problems.push(String(error)));
      await provide();
      if (!breaksPolicy) expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export async function signIn(page: Page) {
  await page.goto("/");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("textbox", { name: "Your question" })).toBeVisible();
}

export const PHONE = { width: 390, height: 844 };
export const LAPTOP = { width: 1440, height: 900 };

export const field = (page: Page) => page.getByRole("textbox", { name: "Your question" });
export const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
export const card = (page: Page) => page.locator(".now-card");
export const send = async (page: Page, question = "What should I check before buying AR glasses?") => {
  await field(page).fill(question);
  await button(page, "Send").click();
};
export const ready = (page: Page, count = 1) =>
  expect(page.locator(".answer")).toHaveCount(count, { timeout: 15_000 });
export const shotName = (name: string) => `${test.info().project.name}-${name}`;
