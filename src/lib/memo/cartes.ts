// Les cartes de révision ne sont pas stockées : elles se déduisent des fiches
// (une par ligne de dose, une par question libre). Seul l'avancement l'est
// (`memo_revisions`), ce qui permet d'ajouter une fiche par le chat sans rien
// générer, et une dose corrigée remet sa carte à zéro.
import { resumeDose, tranche } from "./posologie";
import type { EtatCarte } from "./srs";
import type { Fiche, MemoSnapshot, Revision } from "./types";

export type Carte = EtatCarte & {
  /** `<fiche_id> <cle>` : identifiant dans la séance. */
  id: string;
  fiche_id: string;
  cle: string;
  titre: string;
  question: string;
  reponse: string;
};

const NOUVELLE: EtatCarte = {
  echeance: "1970-01-01T00:00:00.000Z",
  intervalle_jours: 0,
  facilite: 2.5,
  repetitions: 0,
  dernier_passage: null,
};

function questionsDeFiche(fiche: Fiche): { cle: string; question: string; reponse: string }[] {
  const lignes = fiche.lignes.map((ligne) => {
    const precisions = [ligne.libelle, tranche(ligne)].filter(Boolean).join(", ");
    return {
      cle: `l:${ligne.id}`,
      question: `${fiche.titre}${precisions ? ` : ${precisions}` : ""} ?`,
      reponse: resumeDose(ligne),
    };
  });
  const libres = fiche.questions.map((q) => ({ cle: `q:${q.id}`, question: q.question, reponse: q.reponse }));
  return [...lignes, ...libres];
}

export function cartesDe(snapshot: MemoSnapshot): Carte[] {
  const revisions = new Map(snapshot.revisions.map((r) => [`${r.fiche_id} ${r.cle}`, r]));
  return snapshot.fiches.flatMap((fiche) =>
    questionsDeFiche(fiche).map(({ cle, question, reponse }) => {
      const id = `${fiche.id} ${cle}`;
      const r = revisions.get(id);
      const etat: EtatCarte = r && r.reponse === reponse ? r : NOUVELLE;
      return {
        id,
        fiche_id: fiche.id,
        cle,
        titre: fiche.titre,
        question,
        reponse,
        echeance: etat.echeance,
        intervalle_jours: etat.intervalle_jours,
        facilite: etat.facilite,
        repetitions: etat.repetitions,
        dernier_passage: etat.dernier_passage,
      };
    })
  );
}

/** Cartes dues, la plus en retard d'abord. */
export function cartesARevoir(cartes: Carte[], maintenant: Date): Carte[] {
  const limite = maintenant.getTime();
  return cartes
    .filter((c) => new Date(c.echeance).getTime() <= limite)
    .sort((a, b) => new Date(a.echeance).getTime() - new Date(b.echeance).getTime());
}

/** Remplace (ou ajoute) l'avancement d'une carte dans l'instantané. */
export function avecRevision(snapshot: MemoSnapshot, revision: Revision): MemoSnapshot {
  const autres = snapshot.revisions.filter((r) => r.fiche_id !== revision.fiche_id || r.cle !== revision.cle);
  return { ...snapshot, revisions: [...autres, revision] };
}
