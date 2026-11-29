// Volumes de ventes par boîte : les bases annuelles Open Medic de l'Assurance
// maladie (licence ouverte, séries 2014-2025, remboursements de ville) donnent
// le nombre de boîtes délivrées par CIP13. Les fichiers sont des CSV annuels
// volumineux : l'agrégation se fait ligne à ligne, sans tout charger en mémoire.
//
// Les colonnes sont repérées par leur nom (CIP13, BOITES) dans l'en-tête, pas
// par leur position, car le format n'a pas pu être vérifié sur un fichier réel
// dans cet environnement : une en-tête inattendue lève une erreur explicite.

export class AgregateurOpenMedic {
  private colonneCip = -1;
  private colonneBoites = -1;
  private separateur = ";";
  private readonly boites = new Map<string, number>();

  ajouterLigne(ligne: string): void {
    const brute = ligne.replace(/\r$/, "");
    if (brute.trim() === "") return;

    if (this.colonneCip < 0) {
      const separateur = brute.includes(";") ? ";" : brute.includes("\t") ? "\t" : ",";
      const colonnes = brute.split(separateur).map((c) => c.replace(/"/g, "").trim().toUpperCase());
      const cip = colonnes.indexOf("CIP13");
      const boites = colonnes.indexOf("BOITES");
      if (cip < 0 || boites < 0) throw new Error("En-tête Open Medic inattendue : colonnes CIP13 et BOITES introuvables");
      this.separateur = separateur;
      this.colonneCip = cip;
      this.colonneBoites = boites;
      return;
    }

    const colonnes = brute.split(this.separateur);
    const cip13 = (colonnes[this.colonneCip] ?? "").replace(/"/g, "").trim();
    if (!/^\d{13}$/.test(cip13)) return;
    const boites = Number((colonnes[this.colonneBoites] ?? "").replace(/["\s]/g, "").replace(",", "."));
    if (!Number.isFinite(boites) || boites <= 0) return;
    this.boites.set(cip13, (this.boites.get(cip13) ?? 0) + boites);
  }

  /** Nombre total de boîtes par CIP13 sur les lignes lues. */
  resultat(): ReadonlyMap<string, number> {
    return this.boites;
  }
}

export function agregerBoitesOpenMedic(lignes: Iterable<string>): ReadonlyMap<string, number> {
  const agregateur = new AgregateurOpenMedic();
  for (const ligne of lignes) agregateur.ajouterLigne(ligne);
  return agregateur.resultat();
}
