import { useState } from "react";

export default function ChatInput() {
  const [message, setMessage] = useState("");

  return (
    <div className="border-t p-4">
      <div className="flex gap-3">
        <input
          className="flex-1 rounded border px-3 py-2"
          placeholder="Message APPA..."
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />

        <button
        className="rounded border px-4 py-2"
        onClick={() => {
            if (!message.trim()) return;

            alert(`Message: ${message}`);
        }}
        >
        Send
        </button>
      </div>
    </div>
  );
}