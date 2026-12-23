import type { Page } from "@playwright/test";
import { ERRORS, type ErrorCode } from "../stand-in/contract.ts";
import { PASSWORD } from "../stand-in/server.ts";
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

const stepTitles = (page: Page) => page.locator(".steps:not(.sources) .step-title").allTextContents();

type Sent = {
  message: string;
  history: { role: string; content: string; sources?: unknown }[];
  persona?: string;
  timezone?: string;
};

test.beforeEach(async ({ standIn, page }) => {
  await standIn.set({ speed: 20 });
  await page.setViewportSize(PHONE);
});

// Asking

test("W5 the request has the message, persona, time zone and finished pairs with their sources", async ({
  page,
  standIn,
}) => {
  await signIn(page);
  await send(page, "first");
  await ready(page);
  await standIn.set({ chat: "error_internal" });
  await send(page, "second, fails");
  await expect(button(page, "Try again")).toBeVisible();
  await standIn.set({ chat: "long", speed: 1 });
  await send(page, "third, stopped");
  await button(page, "Stop").click();
  await standIn.set({ chat: "normal", speed: 20 });
  await send(page, "fourth");
  await ready(page, 2);

  const log = await standIn.log("/api/chat");
  expect(log).toHaveLength(4);
  expect(log[0].body).toEqual({
    message: "first",
    history: [],
    persona: "personal-research-analyst",
    timezone: "Asia/Manila",
  });
  const { history } = log[3].body as Sent;
  expect(history.map(({ role }) => role)).toEqual(["user", "assistant"]);
  expect(history[0]).toEqual({ role: "user", content: "first" });
  expect(history[1].sources).toEqual([
    { title: "How to choose AR glasses", url: "https://example.com/ar-glasses", read: true },
    { title: "Display brightness explained", url: "https://example.org/brightness", read: true },
    { title: "AR glasses compared", url: "https://example.net/compared", read: false },
  ]);
});

/** Puts finished pairs in the tab, as if they had been asked earlier. */
const seed = (page: Page, texts: string[]) =>
  page.evaluate((answers) => {
    const turns = answers.map((text, i) => ({
      id: `seed-${i}`,
      question: `q${i}`,
      status: "answered",
      startedAt: 1,
      endedAt: 2,
      steps: [],
      answer: {
        text,
        sources: [],
        provider: "gemini",
        model: "m",
        used_google: false,
        incomplete: false,
      },
    }));
    sessionStorage.setItem("appa-chat", JSON.stringify(turns));
  }, texts);

for (const [name, texts, first, items] of [
  ["20 pairs", Array<string>(20).fill("short"), "q0", 40],
  ["21 pairs", Array<string>(21).fill("short"), "q1", 40],
  ["a Japanese text of 60,000", ["あ".repeat(60_000)], "q0", 2],
  ["a Japanese text of 60,001", ["あ".repeat(60_001), "short"], "q1", 2],
  ["Japanese texts just under 240,000 bytes", ["あ".repeat(39_900), "あ".repeat(39_900)], "q0", 4],
  ["Japanese texts just over 240,000 bytes", ["あ".repeat(40_000), "あ".repeat(39_990)], "q1", 2],
] as const)
  test(`W5 the stand-in accepts the history with ${name}`, async ({ page, standIn }) => {
    await signIn(page);
    await seed(page, [...texts]);
    await page.reload();
    await send(page, "next");
    await ready(page, texts.length + 1);
    const [{ body, status }] = await standIn.log("/api/chat");
    expect(status).toBe(200);
    expect(Buffer.byteLength(JSON.stringify(body))).toBeLessThan(240_000);
    expect((body as Sent).history).toHaveLength(items);
    expect((body as Sent).history[0].content).toBe(first);
  });

test("W11 empty, 8,000 and 8,001 characters, with the counter from 7,500", async ({
  page,
  standIn,
}) => {
  await signIn(page);
  await expect(button(page, "Send")).toBeDisabled();
  await field(page).fill("  \n ");
  await expect(button(page, "Send")).toBeDisabled();
  await field(page).press("Enter");
  expect(await standIn.log("/api/chat")).toHaveLength(0);

  await field(page).fill("あ".repeat(7499));
  await expect(page.getByText("of 8,000 characters")).toHaveCount(0);
  await field(page).fill("あ".repeat(7500));
  await expect(page.getByText("7,500 of 8,000 characters")).toBeVisible();
  const tooLong = "🕶".repeat(8001);
  await field(page).fill(tooLong);
  await expect(page.getByText("8,001 of 8,000 characters. Shorten")).toBeVisible();
  await expect(button(page, "Send")).toBeDisabled();
  await field(page).press("Enter");
  await expect(field(page)).toHaveValue(tooLong);
  const longest = "🕶".repeat(8000);
  await field(page).fill(longest);
  await button(page, "Send").click();
  await ready(page);
  const log = await standIn.log("/api/chat");
  expect(log).toHaveLength(1);
  expect((log[0].body as Sent).message).toBe(longest);
});

test("W11 with a mouse, Enter sends, Shift+Enter doesn't, and Japanese conversion never sends", async ({
  page,
  standIn,
}) => {
  await signIn(page);
  await field(page).fill("日本");
  for (const how of [{ isComposing: true }, { keyCode: 229 }])
    await field(page).evaluate(
      (box, options) =>
        box.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...options }),
        ),
      how,
    );
  await expect(field(page)).toHaveValue("日本");
  await field(page).press("Shift+Enter");
  await expect(field(page)).toHaveValue("日本\n");
  expect(await standIn.log("/api/chat")).toHaveLength(0);
  await field(page).press("Enter");
  await ready(page);
  expect(await standIn.log("/api/chat")).toHaveLength(1);
});

test("W11 on a touch device, Enter makes a new line, also on a wide screen", async ({
  browser,
  standIn,
}, info) => {
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: LAPTOP,
    extraHTTPHeaders: {
      "x-stand-in-world": `${info.project.name} ${info.testId} ${info.repeatEachIndex}`,
    },
  });
  const page = await context.newPage();
  await signIn(page);
  await field(page).fill("one");
  await field(page).press("Enter");
  await expect(field(page)).toHaveValue("one\n");
  expect(await standIn.log("/api/chat")).toHaveLength(0);
  await context.close();
});

// Steps and time

test("W6 overlapping tools, an unknown tool and an unknown event", async ({ page, standIn }) => {
  await standIn.set({ chat: "overlap", speed: 1 });
  await signIn(page);
  await send(page);
  await expect(card(page).locator("b")).toHaveText("Calculating");
  expect(await stepTitles(page)).toEqual(["Reading", "Reading"]);
  await ready(page);
  await page.locator(".fold summary").click();
  expect(await stepTitles(page)).toEqual([
    "Read読む",
    "Couldn't read",
    "Calculating",
    "Couldn't search",
    "Answer ready完了",
  ]);
  await expect(page.locator(".fold")).toContainText("A label in another form");
  await expect(page.locator("body")).not.toContainText("doesn't know");
  await picture(page, shotName("steps-overlap"));
});

test("W6 a step that never finishes is shown as not finished", async ({ page, standIn }) => {
  await standIn.set({ chat: "unfinished" });
  await signIn(page);
  await send(page);
  await ready(page);
  await page.locator(".fold summary").click();
  expect(await stepTitles(page)).toEqual([
    "Searched検索",
    "Read読む",
    "Not finished",
    "Answer ready完了",
  ]);
  await picture(page, shotName("steps-not-finished"));
});

/** Signs in with the page's clock standing still, so a test can move it. */
async function signInWithClock(page: Page) {
  const start = new Date("2027-01-04T10:00:00Z");
  await page.clock.install({ time: start });
  await signIn(page);
  await page.clock.pauseAt(new Date(start.getTime() + 60_000));
}
const setVisible = (page: Page, value: "hidden" | "visible") =>
  page.evaluate((state) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: state });
    document.dispatchEvent(new Event("visibilitychange"));
  }, value);

test("W7 the time is right after the background, and the long-wait line comes at 60 seconds", async ({
  page,
  standIn,
}) => {
  await standIn.set({ chat: "silent" });
  await signInWithClock(page);
  await send(page);
  const long = "This can take up to about 3 and a half minutes.";
  const elapsed = page.getByTestId("elapsed");
  await expect(elapsed).toHaveText("0 seconds");
  await expect(card(page)).toContainText("Keep this page open until the answer is ready");
  // fastForward runs each timer at most once, as a background page does.
  await setVisible(page, "hidden");
  await page.clock.fastForward(59_000);
  await expect(elapsed).toHaveText("59 seconds");
  await expect(card(page)).not.toContainText(long);
  await page.clock.fastForward(1000);
  await expect(elapsed).toHaveText("1 min 0 s · Still working");
  await expect(card(page)).toContainText(long);
  await expect(card(page)).not.toContainText("%");
  await page.clock.fastForward(42_000);
  await setVisible(page, "visible");
  await expect(elapsed).toHaveText("1 min 42 s · Still working");
});

// Stop

test("W8 Stop closes the connection, keeps the steps and adds nothing later", async ({
  page,
  standIn,
}) => {
  await standIn.set({ speed: 2 });
  await signIn(page);
  await send(page, "to be stopped");
  await expect(page.locator(".step-title", { hasText: "Searched" })).toBeVisible();
  await field(page).fill("the next one");
  await field(page).press("Enter");
  await expect(field(page)).toHaveValue("the next one");
  await expect(button(page, "Send")).toHaveCount(0);
  const stopped = Date.now();
  await button(page, "Stop").click();
  await expect
    .poll(async () => (await standIn.log("/api/chat"))[0].closedByBrowser, { intervals: [50] })
    .toBe(true);
  expect(Date.now() - stopped).toBeLessThan(1000);
  const titles = await stepTitles(page);
  expect(titles[0]).toBe("Searched検索");
  expect(titles.at(-1)).toBe("You stopped this question");
  await page.waitForTimeout(3000);
  expect(await stepTitles(page)).toEqual(titles);
  await ready(page, 0);
  expect(await standIn.log("/api/chat")).toHaveLength(1);

  await standIn.set({ speed: 20 });
  await button(page, "Ask again").click();
  await ready(page);
  await expect(field(page)).toHaveValue("the next one");
  const log = await standIn.log("/api/chat");
  expect((log[1].body as Sent).message).toBe("to be stopped");
});

test("W8 a double press on Send doesn't stop the question", async ({ page, standIn }) => {
  await signIn(page);
  await field(page).fill("twice");
  await button(page, "Send").dblclick();
  await ready(page);
  expect(await standIn.log("/api/chat")).toHaveLength(1);
});

test("W8 asking again warns first if a Drive save had started", async ({ page, standIn }) => {
  await standIn.set({ chat: "drive", speed: 2 });
  await signIn(page);
  await send(page);
  await expect(card(page).locator("b")).toHaveText("Saving a file to Drive");
  await button(page, "Stop").click();
  await button(page, "Ask again").click();
  await expect(page.getByRole("dialog")).toContainText("The file may already be in your Drive.");
  await picture(page, shotName("drive-warning"));
  await button(page, "Cancel").click();
  expect(await standIn.log("/api/chat")).toHaveLength(1);
  await button(page, "Ask again").click();
  await button(page, "Ask again anyway").click();
  await expect.poll(async () => (await standIn.log("/api/chat")).length).toBe(2);
});

// Lost connections

for (const chat of ["broken_at_once", "broken_halfway", "no_answer"])
  test(`W9 ${chat} says the connection was lost and never asks again by itself`, async ({
    page,
    standIn,
  }) => {
    await standIn.set({ chat });
    await signIn(page);
    await send(page);
    await expect(page.getByRole("alert")).toContainText("Connection lost.");
    await page.waitForTimeout(1500);
    expect(await standIn.log("/api/chat")).toHaveLength(1);
    await standIn.set({ chat: "normal" });
    await button(page, "Try again").click();
    await ready(page);
    expect(await standIn.log("/api/chat")).toHaveLength(2);
  });

test("W9 silence is a lost connection after 45 seconds, not before", async ({ page, standIn }) => {
  await standIn.set({ chat: "silent" });
  await signInWithClock(page);
  await send(page);
  await expect(card(page).locator("b")).toContainText("Searching");
  await page.clock.runFor(44_000);
  await expect(card(page)).toBeVisible();
  await page.clock.runFor(2000);
  await page.clock.resume();
  await expect(page.getByRole("alert")).toContainText("Connection lost.");
  expect(await standIn.log("/api/chat")).toHaveLength(1);
});

test("W9 a page that comes back gets 15 more seconds", async ({ page, standIn }) => {
  await standIn.set({ chat: "silent" });
  await signInWithClock(page);
  await send(page);
  await expect(card(page).locator("b")).toContainText("Searching");
  await setVisible(page, "hidden");
  await page.clock.runFor(100_000);
  await setVisible(page, "visible");
  await page.clock.runFor(14_000);
  await expect(card(page)).toBeVisible();
  await page.clock.runFor(2000);
  await page.clock.resume();
  await expect(page.getByRole("alert")).toContainText("Connection lost.");
});

for (const chat of ["no_done", "together", "pieces"])
  test(`W4 and W9 the answer arrives with ${chat}`, async ({ page, standIn }) => {
    await standIn.set({ chat });
    await signIn(page);
    await send(page);
    await ready(page);
    await expect(page.getByRole("alert")).toHaveCount(0);
    if (chat === "pieces")
      await expect(page.locator(".answer")).toContainText("長く使うなら80グラム以下が楽です");
  });

// Answers

test("W10 an incomplete answer says so, without a reason", async ({ page, standIn }) => {
  await standIn.set({ chat: "incomplete" });
  await signIn(page);
  await send(page);
  await ready(page);
  await expect(page.getByText("This answer may be incomplete.")).toBeVisible();
  for (const reason of ["Stopped early", "Time ran out", "what was found so far", "Groq"])
    await expect(page.locator("article")).not.toContainText(reason);
  await picture(page, shotName("incomplete"));
});

test("W10 the backup AI is named above the sources, and a normal answer says neither", async ({
  page,
  standIn,
}) => {
  await signIn(page);
  await send(page);
  await ready(page);
  for (const words of ["backup AI", "may be incomplete"])
    await expect(page.locator("body")).not.toContainText(words);
  await standIn.set({ chat: "long" });
  await send(page);
  await ready(page, 2);
  const text = (await page.locator("article").last().textContent()) ?? "";
  const named = text.indexOf("Answered by Groq, the backup AI.");
  expect(named).toBeGreaterThan(0);
  expect(named).toBeLessThan(text.indexOf("Sources"));
});

test("the AI menu: seven choices, the pick is sent, a fallback says why, a reload goes back to Auto", async ({
  page,
  standIn,
}) => {
  await signIn(page);
  const menu = page.getByLabel("AI", { exact: true });
  await expect(menu).toHaveValue("auto");
  await expect(menu.locator("option")).toHaveText([
    "Auto",
    "Gemini",
    "Groq",
    "OpenLLM DeepSeek",
    "OpenRouter Nemotron",
    "OpenRouter glm-5.3",
    "Cloudflare glm-4.7-flash",
  ]);
  await picture(page, shotName("ai-menu"));

  await menu.selectOption("nemotron");
  await standIn.set({ chat: "fallback" });
  await send(page, "first");
  await ready(page);
  await expect(
    page.getByText("Answered by Gemini. You picked OpenRouter Nemotron, but it has reached its limit."),
  ).toBeVisible();
  await expect(page.locator("body")).not.toContainText("backup AI");
  await picture(page, shotName("ai-fallback"));

  // A picked Groq that answers is not called the backup.
  await menu.selectOption("groq");
  await standIn.set({ chat: "long" });
  await send(page, "second");
  await ready(page, 2);
  await expect(page.getByText("Answered by Groq, the backup AI.")).toHaveCount(0);

  await page.reload();
  await expect(menu).toHaveValue("auto");
  await standIn.set({ chat: "normal" });
  await send(page, "third");
  await ready(page, 3);
  await picture(page, shotName("ai-auto-normal"));

  const log = await standIn.log("/api/chat");
  expect(log.map((entry) => (entry.body as { ai?: string }).ai)).toEqual(["nemotron", "groq", undefined]);
});

test("W12 each answer keeps its own steps and sources", async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await signIn(page);
  await send(page, "one");
  await ready(page);
  await expect(page.locator(".panel")).toContainText("How to choose AR glasses");
  await expect(page.locator("article .sources")).toHaveCount(0);
  await send(page, "two");
  await ready(page, 2);
  await expect(page.locator(".panel")).toContainText("Lens inserts");
  await expect(page.locator(".panel")).not.toContainText("How to choose AR glasses");
  const first = page.locator("article").first();
  await expect(first.locator(".fold summary")).toContainText("1 search, 2 pages read");
  await expect(first.locator(".sources")).toContainText("How to choose AR glasses");
});

test("W12 the page doesn't move after scrolling up, and follows otherwise", async ({
  page,
  standIn,
}) => {
  await signIn(page);
  for (const [i, question] of ["one", "two", "three"].entries()) {
    await send(page, question);
    await ready(page, i + 1);
  }
  const chat = page.locator(".conversation");
  // A new answer is shown from its question down.
  await expect(page.locator("article").last().locator(".question")).toBeInViewport();
  await standIn.set({ speed: 4 });
  await send(page, "four");
  await expect(card(page)).toBeInViewport();
  await chat.evaluate((box) => (box.scrollTop = 30));
  await ready(page, 4);
  expect(await chat.evaluate((box) => box.scrollTop)).toBe(30);
});

test("W12 New chat asks first, and stops a running question", async ({ page, standIn }) => {
  await signIn(page);
  await send(page, "one");
  await ready(page);
  await standIn.set({ speed: 1 });
  await send(page, "two");
  const open = async () => {
    await button(page, "Menu").click();
    await button(page, "New chat").click();
  };
  await open();
  await expect(page.getByRole("dialog")).toContainText(
    "It also stops the question that is running.",
  );
  await picture(page, shotName("new-chat"));
  await button(page, "Keep this chat").click();
  await expect(page.locator("article")).toHaveCount(2);
  await expect(card(page)).toBeVisible();
  await open();
  await button(page, "Start a new chat").click();
  await expect(page.getByText("What would you like to look up?")).toBeVisible();
  await expect
    .poll(async () => (await standIn.log("/api/chat"))[1].closedByBrowser)
    .toBe(true);
  await standIn.set({ speed: 20 });
  await send(page, "three");
  await ready(page);
  expect(((await standIn.log("/api/chat"))[2].body as Sent).history).toEqual([]);
});

// Safety

test("W13 and W14 a hostile answer loads nothing, runs nothing and links only to its sources", async ({
  page,
  standIn,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await standIn.set({ chat: "hostile" });
  await signIn(page);
  await send(page);
  await ready(page);
  await page.locator(".fold summary").click();
  await page.waitForTimeout(500);

  const answer = page.locator(".answer");
  await expect(page.locator("main").locator("img, script, iframe")).toHaveCount(0);
  await expect(answer).toContainText('<img src="https://tracker.example/raw.png"');
  await expect(answer).toContainText("[Image: a photo of the inbox]");
  await expect(page.locator(".sources")).toContainText("<b>Listed</b> **page**");
  await expect(page.locator(".steps").first()).toContainText("<img src=x onerror=alert(1)>");
  expect(await page.evaluate(() => "__hacked" in window)).toBe(false);
  expect(requests.filter((url) => !url.startsWith("http://localhost:5173/"))).toEqual([]);

  const links = await answer
    .locator("a")
    .evaluateAll((all) =>
      all.map((a) => [
        a.textContent,
        a.getAttribute("href"),
        a.getAttribute("target"),
        a.getAttribute("rel"),
      ]),
    );
  const listed = ["https://example.com/listed", "_blank", "noopener noreferrer"];
  expect(links).toEqual([
    ["a listed page", ...listed],
    ["https://example.com/listed", ...listed],
    ["https://example.com/listed", ...listed],
  ]);
  await expect(answer).toContainText("https://example.com/listedをご覧ください。");
  for (const text of [
    "free prize (tracker.example)",
    "sign in (tracker.example)",
    "almost (example.com)",
    "write to me",
    "run me",
    "open me",
    "connect",
  ])
    await expect(answer).toContainText(text);
  await expect(page.locator(".sources a")).toHaveCount(1);
  // The bar stays at the top, and nothing is cut off at the bottom.
  expect(await page.locator("header.bar").evaluate((bar) => bar.getBoundingClientRect().top)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0);
  await picture(page, shotName("hostile"));

  // The next question is still accepted.
  await standIn.set({ chat: "normal" });
  await send(page, "and then?");
  await ready(page, 2);
});

test("W14 a link opens in a new tab that doesn't know where it came from", async ({
  page,
  context,
}) => {
  let referrer: string | undefined = "not opened";
  await context.route("https://example.com/**", (route) => {
    referrer = route.request().headers().referer;
    return route.fulfill({ contentType: "text/html", body: "<title>There</title>" });
  });
  await signIn(page);
  await send(page);
  await ready(page);
  const [opened] = await Promise.all([
    context.waitForEvent("page"),
    page.locator(".answer").getByRole("link", { name: "How to choose AR glasses" }).click(),
  ]);
  await opened.waitForURL("https://example.com/ar-glasses");
  expect(referrer).toBeUndefined();
  expect(await opened.evaluate(() => [document.referrer, window.opener])).toEqual(["", null]);
});

test("W13 an error message with HTML is plain text", async ({ page, standIn }) => {
  await standIn.set({ chat: "hostile_error" });
  await signIn(page);
  await send(page);
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("<img src=x onerror=alert(1)> **Not bold**");
  await expect(alert).toContainText("Reference: r_<b>1</b>");
});

test("a price range isn't struck out, and wide things scroll in their own box", async ({
  page,
  standIn,
}) => {
  await signIn(page);
  await send(page);
  await ready(page);
  await send(page);
  await ready(page, 2);
  await expect(page.getByText("~$5 to ~$10 a month")).toBeVisible();
  await expect(page.locator("del")).toHaveCount(0);
  await standIn.set({ chat: "long_words" });
  await send(page);
  await ready(page, 3);
  expect(
    await page.locator(".conversation").evaluate((box) => box.scrollWidth <= box.clientWidth),
  ).toBe(true);
  expect(
    await page
      .getByRole("region", { name: "Table" })
      .last()
      .evaluate((box) => box.scrollWidth > box.clientWidth),
  ).toBe(true);
  await picture(page, shotName("long-words"));
});

// Errors

for (const code of Object.keys(ERRORS) as ErrorCode[])
  for (const inStream of [true, false])
    test(`W25 ${code} ${inStream ? "inside the stream" : "as a normal error"}`, async ({
      page,
      standIn,
    }) => {
      await signIn(page);
      await standIn.set(
        inStream ? { chat: `error_${code}` } : { faults: { "/api/chat": { kind: code } } },
      );
      await send(page, "the question");
      if (code === "not_signed_in") {
        // W2: the sign-in page, and everything is back afterwards.
        const password = page.getByLabel("Password");
        await expect(password).toBeVisible();
        await password.fill(PASSWORD);
        await button(page, "Sign in").click();
        await expect(page.getByText("the question")).toBeVisible();
      }
      const alert = page.getByRole("alert");
      await expect(alert).toContainText(ERRORS[code].message);
      await expect(alert).toContainText(/Reference: r_\w+/);
      await expect(button(page, "Try again")).toBeVisible();
    });

for (const [kind, words] of [
  ["drop", "The chatbot can't be reached."],
  ["html_page", "The chatbot sent an answer this website can't read."],
] as const)
  test(`W25 "${kind}" gets our own sentence`, async ({ page, standIn }) => {
    await signIn(page);
    await standIn.set({ faults: { "/api/chat": { kind } } });
    await send(page);
    await expect(page.getByRole("alert")).toContainText(words);
    await expect(page.locator("body")).not.toContainText("BAD_GATEWAY");
    expect(await standIn.log("/api/chat")).toHaveLength(1);
  });

// Keeping the chat

test("W16 a reload brings the chat, the typed question and the persona back", async ({
  page,
  standIn,
}) => {
  await signIn(page);
  await button(page, /^Persona:/).click();
  await page.getByText("Work Coach").click();
  await send(page, "one");
  await ready(page);
  await standIn.set({ chat: "long", speed: 1 });
  await send(page, "two");
  await expect(card(page).locator("b")).toContainText("Searching");
  await field(page).fill("typed but not sent");
  await page.reload();
  await expect(page.getByText("This question was interrupted.")).toBeVisible();
  await ready(page);
  await expect(field(page)).toHaveValue("typed but not sent");
  await expect(button(page, "Persona: Work Coach. Change")).toBeVisible();
  await picture(page, shotName("interrupted"));
  expect(await standIn.log("/api/chat")).toHaveLength(2);
  await standIn.set({ chat: "normal", speed: 20 });
  await button(page, "Ask again").click();
  await ready(page, 2);
});

for (const how of ["full", "blocked"])
  test(`W16 with storage ${how}, the chat works and says once that it won't survive`, async ({
    page,
  }) => {
    await page.addInitScript((kind) => {
      if (kind === "full")
        Storage.prototype.setItem = () => {
          throw new DOMException("full", "QuotaExceededError");
        };
      else
        Object.defineProperty(window, "sessionStorage", {
          get() {
            throw new DOMException("blocked", "SecurityError");
          },
        });
    }, how);
    await signIn(page);
    await send(page, "one");
    const note = page.getByText("This chat won't survive a reload.");
    await expect(note).toBeVisible();
    await button(page, "OK").click();
    await ready(page);
    await send(page, "two");
    await ready(page, 2);
    await expect(note).toHaveCount(0);
  });

test("W3 logging out stops a running question and clears the chat in both tabs", async ({
  page,
  context,
  standIn,
}) => {
  await signIn(page);
  const other = await context.newPage();
  await other.goto("/");
  for (const tab of [page, other]) {
    await tab.bringToFront();
    await send(tab, "marker-question");
    await ready(tab);
  }
  await standIn.set({ speed: 1 });
  await send(other, "marker-running");
  await field(other).fill("marker-typed");
  await expect(card(other)).toBeVisible();
  const storage = (tab: Page) => tab.evaluate(() => JSON.stringify({ ...sessionStorage }));
  for (const marker of ["marker-running", "marker-typed"])
    expect(await storage(other)).toContain(marker);
  await page.bringToFront();
  await button(page, "Menu").click();
  await button(page, "Log out").click();
  for (const tab of [page, other]) {
    await expect(tab.getByLabel("Password")).toBeVisible();
    expect(await storage(tab)).toBe("{}");
  }
  await expect
    .poll(async () => (await standIn.log("/api/chat"))[2].closedByBrowser)
    .toBe(true);
  await signIn(page);
  await expect(page.getByText("What would you like to look up?")).toBeVisible();
});

test("W19 a Google connection that ends during a question shows as not connected", async ({
  page,
  standIn,
}) => {
  await page.setViewportSize(LAPTOP);
  await signIn(page);
  await page.goto("/api/google/connect");
  const google = page.locator(".rail-status");
  await expect(google).toHaveText("Connected");
  await standIn.set({ chat: "google_ends" });
  await send(page);
  await ready(page);
  await expect(google).toHaveText("Not connected");
});

test("W28 steps and the answer are announced once each, the seconds aren't", async ({
  page,
  standIn,
}) => {
  // At real speed. Steps that arrive in the same instant are announced as one: the newest.
  await standIn.set({ speed: 1 });
  await signIn(page);
  await page.evaluate(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    const place = document.querySelector("[data-testid=announcement]")!;
    new MutationObserver(() => said.push(place.textContent!)).observe(place, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
  await send(page);
  await ready(page);
  expect(await page.evaluate(() => (window as unknown as { said: string[] }).said)).toEqual([
    "Question sent",
    "Thinking",
    "Searching: AR glasses buying guide",
    "Searched: AR glasses buying guide",
    "Reading example.com",
    "Read: example.com",
    "Reading example.org",
    "Read: example.org",
    "Writing the answer",
    "Answer ready",
  ]);
});

// Pictures for Checkpoint 2

for (const colorScheme of ["light", "dark"] as const)
  test(`screenshots for Checkpoint 2, ${colorScheme}`, async ({ page, standIn }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ colorScheme });
    const shot = (name: string) => picture(page, shotName(`${colorScheme}-${name}`));
    const now = card(page).locator("b");
    await signIn(page);
    await standIn.set({ speed: 1 });
    await send(page);
    await expect(now).toHaveText("Reading example.com", { timeout: 10_000 });
    await shot("phone-5-working");
    await button(page, "Stop").click();
    await shot("phone-10-stopped");
    await page.setViewportSize(LAPTOP);
    await shot("laptop-stopped");
    await page.setViewportSize(PHONE);
    await standIn.set({ chat: "long", speed: 5 });
    await button(page, "Ask again").click();
    await expect(now).toHaveText("Waiting for the backup AI", { timeout: 10_000 });
    await shot("phone-6-backup");
    await page.setViewportSize(LAPTOP);
    await shot("laptop-B-backup");
    await page.setViewportSize(PHONE);
    await expect(page.locator(".answer")).toBeVisible({ timeout: 30_000 });
    await shot("phone-7-answer");
    await page.locator(".sources").last().scrollIntoViewIfNeeded();
    await shot("phone-8-sources");
    await page.setViewportSize(LAPTOP);
    await shot("laptop-C-answer");
    await page.setViewportSize(PHONE);
    await standIn.set({ chat: "error_llm_unavailable", speed: 20 });
    await send(page, "And for prescription lenses?");
    await expect(page.getByRole("alert")).toBeVisible();
    await shot("phone-11-error");
    await standIn.set({ chat: "broken_halfway" });
    await button(page, "Try again").click();
    await expect(page.getByText("Connection lost.")).toBeVisible();
    await shot("phone-connection-lost");
  });
