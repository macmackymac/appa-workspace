import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { PASSWORD, type Settings } from "../stand-in/server.ts";
import { button, card, expect, field, LAPTOP, PHONE, picture, ready, send, signIn, test } from "./kit.ts";

type Set = (changes: Partial<Settings>) => Promise<void>;
type Open = (page: Page, set: Set) => Promise<void>;

const answered: Open = async (page) => {
  await signIn(page);
  await send(page);
  await ready(page);
};
const ask =
  (chat: string, done: Open): Open =>
  async (page, set) => {
    await set({ chat });
    await signIn(page);
    await send(page);
    await done(page, set);
  };
const says =
  (words: string): Open =>
  (page) =>
    expect(page.getByText(words).first()).toBeVisible();
const edit: Open = async (page, set) => {
  await answered(page, set);
  await button(page, "Save to vault").click();
  await expect(page.getByLabel("Title")).toBeVisible();
};
const sources: Open = async (page, set) => {
  await edit(page, set);
  await button(page, "Next: check sources").click();
};
const confirm: Open = async (page, set) => {
  await sources(page, set);
  await button(page, "Next: confirm").click();
};
const fault = (path: string, kind: Settings["faults"][string]["kind"]) => ({
  faults: { [path]: { kind } },
});

/** Every screen and state: the mock-ups, and the ones the brief adds in section 5. */
const SCREENS: Record<string, Open> = {
  loading: async (page, set) => {
    await set(fault("/api/session", "silent"));
    await page.goto("/");
    await expect(page.getByText("Opening the chatbot")).toBeVisible();
  },
  unreachable: async (page, set) => {
    await set(fault("/api/session", "drop"));
    await page.goto("/");
    await says("The chatbot can't be reached.")(page, set);
  },
  "not set up": async (page, set) => {
    await set(fault("/api/session", "not_configured"));
    await page.goto("/");
    await says("The chatbot isn't set up yet.")(page, set);
  },
  "sign in": async (page) => {
    await page.goto("/");
    await expect(page.getByLabel("Password")).toBeVisible();
  },
  "wrong password": async (page, set) => {
    await page.goto("/");
    await page.getByLabel("Password").fill("no");
    await page.keyboard.press("Enter");
    await says("That password isn't right.")(page, set);
  },
  "log out failed": async (page, set) => {
    await signIn(page);
    await set(fault("/api/logout", "internal"));
    await button(page, "Menu").click();
    await button(page, "Log out").click();
    await says("This device may still be signed in.")(page, set);
  },
  "empty chat": signIn,
  "no options": async (page, set) => {
    await set(fault("/api/options", "internal"));
    await signIn(page);
    await says("The personas couldn't be loaded.")(page, set);
  },
  menu: async (page) => {
    await signIn(page);
    await button(page, "Menu").click();
  },
  personas: async (page) => {
    await signIn(page);
    await button(page, /^Persona:/).click();
  },
  "google connected": async (page, set) => {
    await answered(page, set);
    await page.goto("/api/google/connect");
    await says("Google is connected.")(page, set);
  },
  "google cancelled": async (page, set) => {
    await set({ google: "cancelled" });
    await signIn(page);
    await page.goto("/api/google/connect");
    await says("Google isn't connected.")(page, set);
  },
  "google failed": async (page, set) => {
    await set({ google: "failed" });
    await signIn(page);
    await page.goto("/api/google/connect");
    await says("Google couldn't be connected.")(page, set);
  },
  "question too long": async (page) => {
    await signIn(page);
    await field(page).fill("長い question ".repeat(800));
  },
  working: ask("silent", async (page) => {
    await expect(card(page)).toContainText("Searching:");
  }),
  stopped: ask("drive", async (page) => {
    await expect(card(page)).toContainText("Saving");
    await button(page, "Stop").click();
  }),
  "drive warning": ask("drive", async (page) => {
    await expect(card(page)).toContainText("Saving");
    await button(page, "Stop").click();
    await button(page, "Ask again").click();
  }),
  "answer by the backup AI": ask("long", async (page) => {
    await ready(page);
    await page.locator(".fold summary").click();
  }),
  "incomplete answer": ask("incomplete", (page) => ready(page)),
  "japanese answer": ask("japanese", (page) => ready(page)),
  "wide answer": ask("long_words", (page) => ready(page)),
  "hostile answer": ask("hostile", (page) => ready(page)),
  error: ask("error_llm_unavailable", says("No answer this time.")),
  "connection lost": ask("broken_halfway", says("Connection lost.")),
  interrupted: ask("silent", async (page, set) => {
    await expect(card(page)).toContainText("Searching:");
    await page.reload();
    await says("This question was interrupted.")(page, set);
  }),
  "chat not kept": async (page, set) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("full", "QuotaExceededError");
      };
    });
    await answered(page, set);
    await says("This chat won't survive a reload.")(page, set);
  },
  "several questions": async (page, set) => {
    await answered(page, set);
    await send(page, "And for prescription lenses?");
    await ready(page, 2);
  },
  "new chat": async (page, set) => {
    await answered(page, set);
    await button(page, "Menu").click();
    await button(page, "New chat").click();
  },
  "save: preparing": async (page, set) => {
    await answered(page, set);
    await set(fault("/api/notes/draft", "silent"));
    await button(page, "Save to vault").click();
    await says("Preparing the note")(page, set);
  },
  "save: not prepared": async (page, set) => {
    await answered(page, set);
    await set(fault("/api/notes/draft", "internal"));
    await button(page, "Save to vault").click();
    await says("The note couldn't be prepared.")(page, set);
  },
  "save: edit": edit,
  "save: refused title": async (page, set) => {
    await edit(page, set);
    await page.getByLabel("Title").fill("x".repeat(61));
  },
  "save: full answer": async (page, set) => {
    await set({ draft: "fallback" });
    await edit(page, set);
    await says("This is the full answer.")(page, set);
  },
  "save: sources": sources,
  "save: confirm with google data": async (page, set) => {
    await set({ chat: "google_data" });
    await confirm(page, set);
    await says("This chat used your Google data.")(page, set);
  },
  "save: sent": async (page, set) => {
    await confirm(page, set);
    await button(page, "Send to vault").click();
    await says("Sent to your vault inbox")(page, set);
  },
  "save: failed": async (page, set) => {
    await confirm(page, set);
    await set(fault("/api/notes", "inbox_unavailable"));
    await button(page, "Send to vault").click();
    await says("Not sent.")(page, set);
  },
  "save: conflict": async (page, set) => {
    await confirm(page, set);
    await set(fault("/api/notes", "note_conflict"));
    await button(page, "Send to vault").click();
    await says("An earlier version of this note was already sent.")(page, set);
  },
  "save: too long": async (page, set) => {
    await edit(page, set);
    await page.getByLabel("Summary").fill("長い".repeat(4000));
    await button(page, "Next: check sources").click();
    await button(page, "Next: confirm").click();
    await button(page, "Send to vault").click();
    await says("The note is too long")(page, set);
  },
};

/** What is cut off, sticks out sideways or is too small to tap. */
const layoutProblems = (page: Page) =>
  page.evaluate(() => {
    const problems: string[] = [];
    const name = (item: Element) =>
      `${item.tagName}.${item.className} "${(item.getAttribute("aria-label") ?? item.textContent ?? "").slice(0, 30)}"`;
    const root = document.documentElement;
    if (root.scrollWidth > innerWidth) problems.push("the page scrolls sideways");
    if (root.scrollHeight > innerHeight && document.querySelector(".page"))
      problems.push("the page around the chat scrolls");
    for (const box of document.querySelectorAll(".conversation, .panel, .rail, .notices, .dialog-body, .composer, .bar"))
      if (box.scrollWidth > box.clientWidth) problems.push(`sideways: ${name(box)}`);

    // An open dialog covers everything else.
    const top = document.querySelector("dialog[open]") ?? document.body;
    for (const item of top.querySelectorAll<HTMLElement>("a, button, summary, input, textarea, label:has(input)")) {
      // Covered by its label, which is measured itself.
      if (item.matches("label input, .radio")) continue;
      // Links inside a sentence are the exception. In the lists the whole row counts.
      if (item.matches(".answer a")) continue;
      const box = (item.closest(".sources li, .tick-row > div") ?? item).getBoundingClientRect();
      if (!box.width) continue;
      if (box.height < 43.9 || box.width < 43.9)
        problems.push(`${Math.round(box.width)}×${Math.round(box.height)} px: ${name(item)}`);
      if (box.left < -0.5 || box.right > innerWidth + 0.5) problems.push(`sticks out: ${name(item)}`);
    }
    return problems;
  });

for (const [name, open] of Object.entries(SCREENS))
  test(`W26 and W29 ${name}`, async ({ page, standIn }, info) => {
    test.setTimeout(90_000);
    await standIn.set({ speed: 20 });
    await page.setViewportSize(PHONE);
    await open(page, standIn.set);
    const file = name.replace(/\W+/g, "-");

    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      for (const width of [360, 390, 768, 1023, 1024, 1440]) {
        await page.setViewportSize({ width, height: width < 1024 ? PHONE.height : LAPTOP.height });
        await expect(page.locator(".rail")).toHaveCount(
          width >= 1024 && (await page.locator(".page").count()) ? 1 : 0,
        );
        expect(await layoutProblems(page), `${colorScheme}, ${width} px`).toEqual([]);
        if (width === 360 || width === 1440) {
          const { violations } = await new AxeBuilder({ page }).analyze();
          expect(
            violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html.slice(0, 120)).join(" | ")}`),
            `${colorScheme}, ${width} px`,
          ).toEqual([]);
          if (info.project.name === "edge")
            await picture(page, `every-${file}-${width}-${colorScheme}`);
        }
      }
    }
  });

test("W27 sign in, ask, stop, change the persona and connect Google by keyboard alone", async ({
  page,
  standIn,
}) => {
  /** Presses Tab until the right thing has the focus. The focus must be easy to see there. */
  const go = async (target: ReturnType<typeof button>) => {
    for (let i = 0; i < 20; i++) {
      if (await target.evaluate((item) => item === document.activeElement)) break;
      await page.keyboard.press("Tab");
    }
    await expect(target).toBeFocused();
    const outline = await target.evaluate((item) => getComputedStyle(item).outlineStyle);
    expect(outline).not.toBe("none");
  };
  await page.setViewportSize(LAPTOP);
  await page.goto("/");
  await go(page.getByLabel("Password"));
  await page.keyboard.type(PASSWORD);
  await page.keyboard.press("Enter");
  await expect(field(page)).toBeVisible();

  await go(button(page, "Persona: Personal Research Analyst. Change"));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("radio", { name: "Personal Research Analyst" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  // The focus can't reach the page behind the dialog.
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    const behind = await page.evaluate(() => {
      const item = document.activeElement!;
      return item.matches("dialog, dialog *, body, html") ? "" : item.outerHTML.slice(0, 150);
    });
    expect(behind).toBe("");
  }
  await page.keyboard.press("Escape");
  await expect(button(page, "Persona: Work Coach. Change")).toBeFocused();

  await go(field(page));
  await page.keyboard.type("a question");
  await page.keyboard.press("Enter");
  await expect(card(page)).toBeVisible();
  await go(button(page, "Stop"));
  await page.keyboard.press("Enter");
  await expect(button(page, "Ask again")).toBeVisible();
  await standIn.set({ speed: 20 });
  await page.locator("body").focus();
  await go(button(page, "Connect Google"));
  await page.keyboard.press("Enter");
  await expect(page.getByText("Google is connected.")).toBeVisible();
});

test("W28 nothing moves when the device asks for less motion", async ({ page, standIn }) => {
  await standIn.set({ chat: "silent", speed: 20 });
  await signIn(page);
  await send(page);
  await expect(card(page)).toBeVisible();
  const moving = () => page.evaluate(() => document.getAnimations().length);
  expect(await moving()).toBe(1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await moving()).toBe(0);
});

test.describe("the security policy", () => {
  test.use({ breaksPolicy: true });
  test("W15 an outside script, image, font and connection are each blocked", async ({ page }) => {
    const outside: string[] = [];
    await page.route("https://outside.example/**", (route) => {
      outside.push(route.request().url());
      return route.fulfill({ body: "window.__outside = true" });
    });
    await signIn(page);
    const blocked = await page.evaluate(async () => {
      const found: string[] = [];
      document.addEventListener("securitypolicyviolation", (event) =>
        found.push(`${event.effectiveDirective} ${event.blockedURI}`),
      );
      const url = "https://outside.example/";
      const script = document.createElement("script");
      script.src = `${url}script.js`;
      document.head.append(script);
      const inline = document.createElement("script");
      inline.textContent = "window.__outside = true";
      document.head.append(inline);
      new Image().src = `${url}image.png`;
      await new FontFace("Outside", `url(${url}font.woff2)`).load().catch(() => {});
      await fetch(`${url}data`).catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 500));
      return found.map((item) => item.replace("script-src-elem", "script-src")).sort();
    });
    console.log(blocked.join("\n"));
    expect(blocked).toEqual([
      "connect-src https://outside.example/data",
      "font-src https://outside.example/font.woff2",
      "img-src https://outside.example/image.png",
      "script-src https://outside.example/script.js",
      "script-src inline",
    ]);
    expect(outside).toEqual([]);
    expect(await page.evaluate(() => "__outside" in window)).toBe(false);
  });
});

test("W17 nothing is left in lasting storage, cookies, the address, the title or the console", async ({
  page,
  context,
  standIn,
}) => {
  const said: string[] = [];
  page.on("console", (message) => said.push(message.text()));
  await standIn.set({ speed: 20 });
  await signIn(page);
  await send(page, "marker-asked");
  await ready(page);
  await field(page).fill("marker-typed");
  await button(page, "Save to vault").click();
  await page.getByLabel("Title").fill("marker-title");
  await page.getByLabel("Summary").fill("marker-summary");
  await page.keyboard.press("Escape");
  await standIn.set({ chat: "error_internal" });
  await button(page, "Send").click();
  await expect(page.getByText("No answer this time.")).toBeVisible();
  await field(page).fill("marker-again");
  await page.reload();
  await expect(field(page)).toHaveValue("marker-again");

  const lasting = await page.evaluate(async () => ({
    local: { ...localStorage },
    databases: await indexedDB.databases(),
    caches: await caches.keys(),
    workers: (await navigator.serviceWorker.getRegistrations()).length,
    cookies: document.cookie,
    address: location.href,
    title: document.title,
    history: history.state as unknown,
  }));
  expect(lasting).toEqual({
    local: {},
    databases: [],
    caches: [],
    workers: 0,
    cookies: "",
    address: "http://localhost:5173/",
    title: "APPA",
    history: null,
  });
  // Only the backend's own cookies, without a word of the chat or the password.
  const cookies = JSON.stringify(await context.cookies());
  for (const text of ["marker", PASSWORD]) {
    expect(cookies).not.toContain(text);
    expect(said.join("\n")).not.toContain(text);
  }
  expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage }))).not.toContain(PASSWORD);

  const other = await context.newPage();
  await other.goto("/");
  await expect(other.getByText("What would you like to look up?")).toBeVisible();
  await expect(field(other)).toHaveValue("");
});
