/**
 * Identifiants d'un envoi de fichiers, gardés d'un essai à l'autre. Sur un réseau
 * qui lâche, la réponse peut se perdre alors que tout est arrivé : au second
 * essai, le serveur reconnaît les mêmes identifiants et n'ajoute rien en double.
 *
 * Un fichier est reconnu à son nom, sa taille et sa date (deux fois le même
 * fichier choisi exprès = deux identifiants, par ordre d'apparition).
 */
export function creerIdsEnvoi(tirer: () => string = () => crypto.randomUUID()) {
  let brouillon = tirer();
  let fichiers = new Map<string, string>();

  return {
    /** À appeler avant toute compression, qui change la taille et la date des fichiers. */
    ajouter(formData: FormData) {
      formData.set("brouillon_id", brouillon);
      const vus = new Map<string, number>();
      const poser = (champ: string, valeur: FormDataEntryValue | null) => {
        if (!(valeur instanceof File) || valeur.size === 0) return;
        const base = `${valeur.name}|${valeur.size}|${valeur.lastModified}`;
        const rang = vus.get(base) ?? 0;
        vus.set(base, rang + 1);
        const cle = `${base}|${rang}`;
        const id = fichiers.get(cle) ?? tirer();
        fichiers.set(cle, id);
        formData.set(`id:${champ}`, id);
      };
      poser("fichier_recto", formData.get("fichier_recto"));
      poser("fichier_verso", formData.get("fichier_verso"));
      formData
        .getAll("fichiers")
        .filter((f) => f instanceof File && f.size > 0)
        .forEach((f, index) => poser(`fichiers:${index}`, f));
    },
    /** Après un succès : l'envoi suivant est un autre document. */
    renouveler() {
      brouillon = tirer();
      fichiers = new Map();
    },
  };
}
