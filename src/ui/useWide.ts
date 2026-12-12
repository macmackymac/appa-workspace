import { useSyncExternalStore } from "react";

const laptop = window.matchMedia("(min-width: 1024px)");
const subscribe = (listener: () => void) => {
  laptop.addEventListener("change", listener);
  return () => laptop.removeEventListener("change", listener);
};

/** True for the laptop layout, from 1024 px. */
export const useWide = () => useSyncExternalStore(subscribe, () => laptop.matches);
