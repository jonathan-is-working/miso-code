import { useSyncExternalStore } from "react";

const storageKey = "t3code:compact-web-ui";
const defaultEnabled = import.meta.env.MODE !== "test";
let enabled = defaultEnabled;

try {
  if (typeof window !== "undefined") {
    const saved = window.localStorage.getItem(storageKey);
    enabled = saved === null ? defaultEnabled : saved === "true";
  }
} catch {
  // The switch still works for the current page when storage is disabled.
}

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isCompactWebUi() {
  return typeof window !== "undefined" && !window.desktopBridge && enabled;
}

export function useCompactWebUi() {
  return useSyncExternalStore(subscribe, isCompactWebUi, () => false);
}

export function setCompactWebUi(next: boolean) {
  enabled = next;
  try {
    window.localStorage.setItem(storageKey, String(next));
  } catch {
    // Keep the in-memory preference.
  }
  for (const listener of listeners) listener();
}
