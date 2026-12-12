import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

type Header = { key: string; value: string };

// The built website is tried and tested under the same headers Vercel will send.
const vercel = JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url), "utf8")) as {
  headers: { headers: Header[] }[];
};
const headers = Object.fromEntries(
  vercel.headers.flatMap((rule) => rule.headers.map(({ key, value }) => [key, value])),
);

// The backend checks the Origin header, so the website always runs on this one address.
const address = {
  host: "localhost",
  port: 5173,
  strictPort: true,
  proxy: { "/api": "http://127.0.0.1:8787" },
};

// The font packages also list older .woff files, which none of the supported browsers need.
const onlyWoff2: Plugin = {
  name: "only-woff2",
  enforce: "pre",
  transform: (code, id) =>
    id.includes("@fontsource") && id.endsWith(".css")
      ? code.replace(/, url\([^)]*\.woff\) format\('woff'\)/g, "")
      : null,
};

export default defineConfig({
  plugins: [onlyWoff2, react(), tailwindcss()],
  // The security policy blocks files that are written into the page itself.
  build: { assetsInlineLimit: 0 },
  server: address,
  preview: { ...address, headers },
  test: {
    include: ["src/**/*.test.{ts,tsx}", "stand-in/**/*.test.ts"],
    environment: "jsdom",
  },
});
