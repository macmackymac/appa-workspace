import { PASSWORD } from "../stand-in/server.ts";
import { expect, LAPTOP, PHONE, picture, signIn, test } from "./kit.ts";

const question = { name: "Your question" };
const signInButton = { name: "Sign in" };

test("W1 opening shows a loading state, then the sign-in page", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/session", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("Opening the chatbot");
  await expect(page.getByRole("button", signInButton)).toHaveCount(0);
  release();
  await expect(page.getByRole("button", signInButton)).toBeVisible();
});

test("W1 opening while signed in shows the chat", async ({ page }) => {
  await signIn(page);
  await page.reload();
  await expect(page.getByRole("textbox", question)).toBeVisible();
});

for (const kind of ["drop", "html_page", "internal"] as const)
  test(`W1 opening with "${kind}" says the chatbot can't be reached`, async ({ page, standIn }) => {
    await standIn.set({ faults: { "/api/session": { kind } } });
    await page.goto("/");
    await expect(page.getByRole("alert")).toContainText("The chatbot can't be reached.");
    await expect(page.getByLabel("Password")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText("BAD_GATEWAY");
    await standIn.set({ faults: {} });
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByLabel("Password")).toBeVisible();
  });

test("W1 not_configured says the chatbot isn't set up", async ({ page, standIn }) => {
  await standIn.set({ faults: { "/api/session": { kind: "not_configured" } } });
  await page.goto("/");
  await expect(page.getByText("The chatbot isn't set up yet.")).toBeVisible();
  await expect(page.getByLabel("Password")).toHaveCount(0);
});

test("W1 a wrong password gets a clear message and is never stored", async ({ page, context }) => {
  await page.goto("/");
  await page.getByLabel("Password").fill("wrong-marker-73");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("That password isn't right.");
  await expect(page.getByLabel("Password")).toBeFocused();
  await expect(page.getByLabel("Password")).toHaveValue("");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", question)).toBeVisible();

  const kept = JSON.stringify([
    await page.evaluate(() => [{ ...localStorage }, { ...sessionStorage }, location.href]),
    await context.cookies(),
  ]);
  expect(kept).not.toContain("wrong-marker-73");
  expect(kept).not.toContain(PASSWORD);
});

test("an empty password isn't sent", async ({ page, standIn }) => {
  await page.goto("/");
  await page.getByRole("button", signInButton).click();
  await expect(page.getByText("Enter your password first.")).toBeVisible();
  expect(await standIn.log("/api/login")).toHaveLength(0);
});

test("W3 logging out clears this tab and the other open tab", async ({ page, context, standIn }) => {
  await signIn(page);
  const other = await context.newPage();
  await other.goto("/");
  for (const tab of [page, other]) await tab.getByRole("textbox", question).fill("a typed question");
  await page.bringToFront();
  await page.getByRole("button", { name: "Log out" }).click();
  for (const tab of [page, other]) await expect(tab.getByLabel("Password")).toBeVisible();
  await expect.poll(async () => (await standIn.log("/api/logout")).length).toBe(1);

  await signIn(page);
  await expect(page.getByRole("textbox", question)).toHaveValue("");
});

test("W3 a failed log out still clears, warns and can be tried again", async ({ page, standIn }) => {
  await signIn(page);
  await page.getByRole("textbox", question).fill("a typed question");
  await standIn.set({ faults: { "/api/logout": { kind: "drop" } } });
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByText("This device may still be signed in.")).toBeVisible();
  await expect(page.getByRole("textbox", question)).toHaveCount(0);

  await standIn.set({ faults: {} });
  await page.getByRole("button", { name: "Try logging out again" }).click();
  await expect(page.getByText("This device may still be signed in.")).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Password")).toBeVisible();
});

test("the phone menu and the persona list open, close and give the focus back", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await signIn(page);
  const menu = page.getByRole("button", { name: "Menu" });
  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(menu).toBeFocused();

  await page.getByRole("button", { name: /^Persona:/ }).click();
  await expect(page.getByRole("radio")).toHaveCount(9);
  await expect(page.getByRole("radio", { name: "Personal Research Analyst" })).toBeChecked();
  await page.getByText("Work Coach").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Persona: Work Coach. Change" })).toBeVisible();
});

test("W15 the page is served with exactly the policy in vercel.json", async ({ request }) => {
  const { default: vercel } = await import("../vercel.json", { with: { type: "json" } });
  const reply = await request.get("/");
  expect(reply.headers()["content-security-policy"]).toBe(vercel.headers[0].headers[0].value);
});

for (const colorScheme of ["light", "dark"] as const)
  test(`screenshots for Checkpoint 1, ${colorScheme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme });
    const shot = (name: string) => picture(page, `${info.project.name}-${colorScheme}-${name}`);
    await page.setViewportSize(PHONE);
    await page.goto("/");
    await expect(page.getByLabel("Password")).toBeVisible();
    await shot("phone-1-sign-in");
    await signIn(page);
    await shot("phone-3-empty-chat");
    await page.getByRole("button", { name: /^Persona:/ }).click();
    await shot("phone-4-personas");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Menu" }).click();
    await shot("phone-12-menu");
    await page.keyboard.press("Escape");
    await page.setViewportSize(LAPTOP);
    await shot("laptop-A-empty-chat");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
