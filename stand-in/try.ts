// Starts the stand-in backend and the built website together, for trying it by hand.
//   npm run try
import { preview } from "vite";
import { PASSWORD, PORT, startStandIn } from "./server.ts";

await startStandIn();
const site = await preview();
console.log(`
  Website:           ${site.resolvedUrls?.local[0]}
  Password:          ${PASSWORD}
  Pick a scenario:   http://127.0.0.1:${PORT}
`);
