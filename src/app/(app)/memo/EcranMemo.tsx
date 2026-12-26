import type { ReactNode } from "react";

/** Accueil et révision : fond vert de la fiche (voir `.memo-vert`), hauteur d'écran
 * moins la barre du bas pour que les actions de fin restent sous le pouce. */
export function EcranMemo({ children }: { children: ReactNode }) {
  return (
    <div className="memo-vert flex min-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-128px)] flex-col gap-3">
      {children}
    </div>
  );
}
