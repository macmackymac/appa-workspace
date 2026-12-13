// One question that really takes the full 240 seconds, with nothing sped up. Takes 4 minutes, so it
// isn't part of the test run. Start `npm run try` first, then:
//   node e2e/longest-wait.ts
import { chromium } from "@playwright/test";
import { PASSWORD, PORT } from "../stand-in/server.ts";

const browser = await chromium.launch({ channel: "msedge" });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  extraHTTPHeaders: { "x-stand-in-world": "longest-wait" },
});
const control = (path: string) => `http://127.0.0.1:${PORT}/stand-in/${path}`;
await context.request.post(control("settings"), { data: { chat: "full" } });

const page = await context.newPage();
await page.goto("http://localhost:5173");
await page.getByLabel("Password").fill(PASSWORD);
await page.keyboard.press("Enter");
await page.getByRole("textbox", { name: "Your question" }).fill("A question that takes a while");
await page.keyboard.press("Enter");
const start = Date.now();
const card = page.locator(".now-card");
await card.waitFor();

let longLine = 0;
let next = 0;
while (await card.isVisible()) {
  const seconds = Math.round((Date.now() - start) / 1000);
  const text = await card.innerText().catch(() => "");
  if (!longLine && text.includes("3 and a half minutes")) {
    longLine = seconds;
    console.log(`${seconds} s: the long-wait line appeared`);
  }
  if (seconds >= next && text) {
    console.log(`${seconds} s, the card: ${text.replace(/\s*\n\s*/g, " | ")}`);
    next += 20;
  }
  await page.waitForTimeout(200);
}
const seconds = Math.round((Date.now() - start) / 1000);
const answers = await page.locator(".answer").count();
console.log(`${seconds} s: the card is gone. Answers on the page: ${answers}`);
console.log(await page.locator(".fold summary").innerText());
console.log("\nThe stand-in's request log:");
console.log(JSON.stringify(await (await context.request.get(control("log"))).json(), null, 1));
await browser.close();
if (!answers || seconds < 235 || longLine < 59 || longLine > 63) process.exitCode = 1;
