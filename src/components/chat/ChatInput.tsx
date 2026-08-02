export default function ChatInput() {
  return (
    <div className="border-t p-4">
      <div className="flex gap-3">
        <input
          className="flex-1 rounded border px-3 py-2"
          placeholder="Message APPA..."
        />

        <button className="rounded border px-4 py-2">
          Send
        </button>
      </div>
    </div>
  );
}