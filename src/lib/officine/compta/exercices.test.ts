import { describe, expect, it } from "vitest";
import { creerEtatInitial } from "../moteur/etat";
import { simulerSemaines } from "../moteur/semaine";
import { genererOfficine, pieceOuvertureReprise } from "../scenarios/reprise";
import { bilan, compteDeResultat } from "./etats";
import { estPieceDeCloture, exercices, piecesDeLExercice, piecesJusquaLaFin } from "./exercices";

// 56 semaines depuis le 2027-01-04 : l'exercice 2027 est clos (31/12) et 2028 est commencé.
const officine = genererOfficine({ typologie: "urbain", graine: 7, dateOuverture: "2027-01-04" });
const jeu = simulerSemaines(creerEtatInitial(officine), 56);
const pieces = [pieceOuvertureReprise(officine), ...jeu.pieces];

describe("exercices", () => {
  it("liste un exercice clos (2027) puis l'exercice en cours (2028)", () => {
    const liste = exercices(pieces);
    expect(liste.map((e) => [e.annee, e.cloture])).toEqual([
      [2027, true],
      [2028, false],
    ]);
    expect(liste[0].debut).toBe("2027-01-04");
    expect(liste[0].fin).toBe("2027-12-31");
    expect(liste[1].debut >= "2028-01-01").toBe(true);
  });

  it("repère la pièce de clôture", () => {
    expect(pieces.filter(estPieceDeCloture)).toHaveLength(1);
  });

  it("le résultat d'un exercice clos se lit AVEC les pièces sans la clôture, et à zéro avec elle", () => {
    const sansCloture = compteDeResultat(piecesDeLExercice(pieces, 2027));
    expect(sansCloture.chiffreAffaires).toBeGreaterThan(0);
    expect(sansCloture.ebe).toBeGreaterThan(0);
    // La clôture solde les comptes 6 et 7 : c'est ce qui faisait « repartir à zéro » le compte de résultat.
    const avecCloture = compteDeResultat(pieces.filter((p) => p.date.startsWith("2027")));
    expect(avecCloture.chiffreAffaires).toBe(0);
  });

  it("l'EBE du compte de résultat s'additionne ligne à ligne (impôts et taxes, personnel et cotisations compris)", () => {
    const r = compteDeResultat(piecesDeLExercice(pieces, 2027));
    expect(r.valeurAjoutee - r.impotsTaxes - r.fraisPersonnel - r.cotisationsExploitant).toBe(r.ebe);
    expect(r.impotsTaxes).toBeGreaterThan(0);
    expect(r.cotisationsExploitant).toBeGreaterThan(0);
  });

  it("le bilan arrêté à la fin de chaque exercice équilibre, et sépare résultat clos et résultat en cours", () => {
    const fin2027 = bilan(piecesJusquaLaFin(pieces, 2027));
    expect(fin2027.equilibre).toBe(true);
    const postes2027 = fin2027.passif.map((l) => l.poste);
    expect(postes2027).toContain("resultat"); // compte 120 après clôture
    expect(postes2027).not.toContain("resultat_en_cours"); // plus rien d'en cours à la clôture

    const courant = bilan(piecesJusquaLaFin(pieces, 2028));
    expect(courant.equilibre).toBe(true);
    const clos = courant.passif.find((l) => l.poste === "resultat");
    const enCours = courant.passif.find((l) => l.poste === "resultat_en_cours");
    expect(clos?.libelle).toBe("Résultat des exercices clos");
    expect(enCours?.libelle).toBe("Résultat de l'exercice en cours");
    // Deux lignes, plus un total qui additionnait les deux sous un seul libellé.
    expect(clos?.montant).toBe(fin2027.passif.find((l) => l.poste === "resultat")?.montant);
  });
});
