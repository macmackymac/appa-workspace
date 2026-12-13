import { useEffect, useLayoutEffect, useRef } from "react";
import type { Turn } from "./turns.ts";

/** Keeps the screen on while a question runs, where the browser allows it. */
export function useScreenAwake(running: boolean) {
  useEffect(() => {
    if (!running || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let over = false;
    // The browser drops the lock when the page is hidden, so ask again when it's back.
    const hold = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const given = await navigator.wakeLock.request("screen");
        if (over) void given.release();
        else lock = given;
      } catch {
        // Refused, for example on a low battery. The question still runs.
      }
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, [running]);
}

/** Follows the chat as it grows, but never moves the page once Macky has scrolled up. */
export function useFollow(turns: Turn[]) {
  const box = useRef<HTMLElement>(null);
  const following = useRef(true);
  const before = useRef<Turn | undefined>(undefined);

  useEffect(() => {
    const page = box.current;
    if (!page) return;
    const onScroll = () => {
      following.current = page.scrollHeight - page.scrollTop - page.clientHeight < 48;
    };
    page.addEventListener("scroll", onScroll);
    return () => page.removeEventListener("scroll", onScroll);
  }, []);

  useLayoutEffect(() => {
    const page = box.current;
    const turn = turns.at(-1);
    const last = before.current;
    before.current = turn;
    if (!page || !turn || turn === last) return;
    if (turn.id !== last?.id) following.current = true;
    if (!following.current) return;
    page.scrollTop = page.scrollHeight;
    // A long answer is read from its question down, not from its end. scrollIntoView would also
    // move the page around the chat.
    const place = turn.answer && page.querySelector(`[data-turn="${turn.id}"]`);
    if (place) page.scrollTop += place.getBoundingClientRect().top - page.getBoundingClientRect().top;
  }, [turns]);

  return box;
}
