import type { MouseEvent } from "react";

/** Ctrl/Cmd/Maj/Alt + clic : nouvel onglet ou fenêtre, à laisser au navigateur. */
export function clicModifie(e: Pick<MouseEvent, "ctrlKey" | "metaKey" | "shiftKey" | "altKey">): boolean {
  return e.ctrlKey || e.metaKey || e.shiftKey || e.altKey;
}
