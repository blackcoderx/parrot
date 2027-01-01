// Shared by the root layout (a server component) and the sidebar, so no "use client" and no
// React imports here (like components/theme.ts).

/** localStorage key: "closed" when the reader has collapsed the sidebar. */
export const SIDEBAR_KEY = "parrot.sidebar";

/**
 * Run inline in <head> before first paint: marks <html> with `data-sidebar="closed"` when the
 * sidebar was left collapsed, so a reload doesn't flash it open. Shell.module.css does the rest.
 */
export const sidebarScript = `try{if(localStorage.getItem(${JSON.stringify(
  SIDEBAR_KEY,
)})==="closed")document.documentElement.dataset.sidebar="closed"}catch(e){}`;
