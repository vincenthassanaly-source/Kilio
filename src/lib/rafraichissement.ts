// Rafraîchissement serveur différé jusqu'à ce que le serveur réponde vraiment.
// `navigator.onLine` ne suffit pas : l'évènement `online` précède souvent un réseau
// utilisable, et un `router.refresh()` qui échoue recharge toute la page (Next
// retombe sur une navigation complète), donc l'écran « Hors connexion ».

const DELAIS_ESSAIS_MS = [2_000, 5_000, 15_000];

async function serveurJoignable(): Promise<boolean> {
  try {
    // HEAD : jamais servi par le cache du service worker (public/sw.js ne traite que GET).
    const reponse = await fetch("/manifest.json", { method: "HEAD", cache: "no-store" });
    return reponse.ok;
  } catch {
    return false;
  }
}

/** Appelle `rafraichir` une seule fois, dès que le serveur répond. Renvoie de quoi annuler. */
export function rafraichirQuandJoignable(rafraichir: () => void): () => void {
  let fini = false;
  let minuteur: number | undefined;

  async function essayer(essai: number) {
    window.clearTimeout(minuteur);
    if (fini || !navigator.onLine) return;
    const joignable = await serveurJoignable();
    if (fini) return;
    if (joignable) {
      arreter();
      rafraichir();
    } else if (essai < DELAIS_ESSAIS_MS.length) {
      minuteur = window.setTimeout(() => void essayer(essai + 1), DELAIS_ESSAIS_MS[essai]);
    }
  }
  const auRetourReseau = () => void essayer(0);
  function arreter() {
    fini = true;
    window.clearTimeout(minuteur);
    window.removeEventListener("online", auRetourReseau);
  }

  window.addEventListener("online", auRetourReseau);
  void essayer(0);
  return arreter;
}
