/** Lecture mise en pause faute de réseau : ni « vide », ni « introuvable », on n'en sait rien. */
export function AttenteReseau() {
  return (
    <p role="status" className="rounded-card border border-dashed border-control-border px-6 py-10 text-center text-small text-ink-2 text-balance">
      Pas de connexion. Le contenu se chargera dès ton retour en ligne.
    </p>
  );
}
