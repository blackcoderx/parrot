"use client";

import { useSyncExternalStore } from "react";
import { SIDEBAR_KEY } from "@/components/shell/sidebarPref";
import { THEME_KEY, type Theme } from "@/components/theme";

// The theme and the collapsed sidebar live on <html> as data attributes (set before paint by
// the root layout's script), so the DOM is the source of truth. The server snapshot is the
// default, and hydration then picks up the real value without a mismatch.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "data-sidebar"],
  });
  return () => observer.disconnect();
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage unavailable (private window): it just won't be remembered.
  }
}

/** The app's light / dark theme. */
export function useTheme(): [Theme, (theme: Theme) => void] {
  const theme = useSyncExternalStore(
    subscribe,
    (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"),
    (): Theme => "light",
  );
  return [theme, setTheme];
}

function setTheme(theme: Theme) {
  const root = document.documentElement;
  if (theme === "dark") root.dataset.theme = "dark";
  else delete root.dataset.theme;
  store(THEME_KEY, theme);
}

/** Whether the reader keeps the sidebar open (rather than collapsed to its icon). */
export function useSidebarOpen(): [boolean, (open: boolean) => void] {
  const open = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.sidebar !== "closed",
    () => true,
  );
  return [open, setSidebarOpen];
}

function setSidebarOpen(open: boolean) {
  const root = document.documentElement;
  if (open) delete root.dataset.sidebar;
  else root.dataset.sidebar = "closed";
  store(SIDEBAR_KEY, open ? "open" : "closed");
}

/** Whether a media query matches (false on the server). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
