# APPA website

The website of APPA, a research chatbot for one person. It shows the chatbot's steps while it
works, then the answer with its sources, and it can save an answer as a note. It's built with React
and talks only to `/api/…` on its own address.

## Try it on this computer

You need Node 22.18 or later.

```
npm ci
npm run try
```

Then open http://localhost:5173. The password is `fair-wind`.

The answers come from a **stand-in backend** in `stand-in/`: a small local server that follows the
API contract with made-up answers. Pick what it does at http://127.0.0.1:8787: a long wait, an
error, a lost connection and so on. It's for development only and isn't part of the built website.

To work on the code, run these in two terminals. The page then updates as you type.

```
npm run stand-in
npm run dev
```

## Check it

| Command | What it does |
|---|---|
| `npm run lint` | Checks the code |
| `npm test` | Runs the quick tests |
| `npx playwright install webkit` | Once: gets the Safari-like test browser |
| `npm run test:browser` | Builds the website and tests it in Edge and WebKit. Takes about 6 minutes |

The browser tests use Microsoft Edge from the computer. Stop `npm run try` before running them,
because they use the same addresses. Screenshots are saved in `test-results/shots`, which isn't
committed.

`node e2e/longest-wait.ts` asks one question that really takes 240 seconds. Start `npm run try`
first.

## Where things are

| Folder | What's in it |
|---|---|
| `src/api` | Talking to the backend: every route, the live stream and the error sentences |
| `src/app` | The screens, and `store.ts`, which holds everything the page knows |
| `src/ui` | Small shared parts, such as dialogs, notices and signs |
| `stand-in` | The stand-in backend |
| `e2e` | The browser tests |

## Good to know

- **The chat stays in the browser tab.** It's kept there so a reload doesn't lose it. New chat and
  logging out clear it.
- **"Reopen closed tab" in the browser can bring the chat back.** Logging out is the sure way to
  clear it.
- **The security policy is in `vercel.json`.** The website loads nothing from other addresses:
  no scripts, pictures or fonts. `npm run preview` and the browser tests use the same policy.
- **There are no keys or settings to fill in.** The password and all keys belong to the backend.
