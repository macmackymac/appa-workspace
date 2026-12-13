// Reads the chat's event stream, however the bytes are cut up.

export type StreamEvent = { name: string; data: string };

/** Give it bytes as they arrive; it returns the events those bytes completed. */
export function eventReader(): (bytes: Uint8Array) => StreamEvent[] {
  // The decoder holds back half a character until the rest of it arrives.
  const decoder = new TextDecoder();
  let rest = "";
  let name = "";
  let data: string[] = [];

  return (bytes) => {
    const lines = (rest + decoder.decode(bytes, { stream: true })).split("\n");
    rest = lines.pop() ?? "";
    const events: StreamEvent[] = [];
    for (const raw of lines) {
      const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
      if (line === "") {
        if (data.length) events.push({ name: name || "message", data: data.join("\n") });
        name = "";
        data = [];
        continue;
      }
      // A line that starts with a colon is a keep-alive.
      const colon = line.indexOf(":");
      const field = colon < 0 ? line : line.slice(0, colon);
      const value = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
      if (field === "event") name = value;
      else if (field === "data") data.push(value);
    }
    return events;
  };
}
