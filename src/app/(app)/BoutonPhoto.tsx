"use client";

/** Icône appareil photo, partagée par la barre et son menu. */
export function IconePhoto() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8.5a1.5 1.5 0 0 1 1.5-1.5h1.6l1-1.7A1.5 1.5 0 0 1 9.4 4.5h5.2a1.5 1.5 0 0 1 1.3.8l1 1.7h1.6A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5v-9z" />
      <circle cx="12" cy="13" r="3.3" />
    </svg>
  );
}

const choix =
  "relative flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-2xl border border-control-border bg-surface px-3 text-label font-semibold text-ink transition-colors hover:bg-surface-alt has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-kcal";

/**
 * « Prendre une photo » ou « Galerie » : deux champs distincts, `capture` cache la
 * galerie sur beaucoup de téléphones (voir AddPhotoButton).
 */
export function ChoixPhoto({ id, onPhoto }: { id: string; onPhoto: (fichier: File) => void }) {
  function choisir(champ: HTMLInputElement) {
    const fichier = champ.files?.[0];
    // Vidé tout de suite : rechoisir la même photo doit redéclencher `change`.
    champ.value = "";
    if (fichier) onPhoto(fichier);
  }
  return (
    <div id={id} role="group" aria-label="Ajouter une photo" className="flex gap-2">
      <label className={choix}>
        Prendre une photo
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => choisir(e.currentTarget)} />
      </label>
      <label className={choix}>
        Galerie
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => choisir(e.currentTarget)} />
      </label>
    </div>
  );
}
