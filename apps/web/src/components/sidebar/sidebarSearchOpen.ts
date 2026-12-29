import { useSyncExternalStore } from "react";

let searchOpen = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setSidebarSearchOpen(open: boolean) {
  if (searchOpen === open) return;
  searchOpen = open;
  for (const listener of listeners) listener();
}

/** Whether the header magnifier has revealed the thread search field. */
export function useSidebarSearchOpen() {
  return useSyncExternalStore(
    subscribe,
    () => searchOpen,
    () => false,
  );
}
