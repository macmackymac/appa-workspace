# APPA website

The website of APPA, a research chatbot for one person. It's built with React and talks only to
`/api/…` on its own address.

This README is extended as the build goes on.

## Try it on this computer

You need Node 22.18 or later.

```
npm ci
npm run try
```

Then open http://localhost:5173. The password is `fair-wind`.

The answers come from a **stand-in backend** in `stand-in/`: a small local server that follows the
API contract with made-up answers. Pick what it does at http://127.0.0.1:8787. It's for development
only and isn't part of the built website.

## Check it

| Command | What it does |
|---|---|
| `npm run lint` | Checks the code |
| `npm test` | Runs the quick tests |
| `npx playwright install webkit` | Once: gets the Safari-like test browser |
| `npm run test:browser` | Builds the website and tests it in Edge and WebKit |
