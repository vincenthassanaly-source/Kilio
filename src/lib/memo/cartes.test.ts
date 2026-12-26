import { expect, it } from "vitest";
import { avecRevision, cartesARevoir, cartesDe } from "./cartes";
import { filtrerFiches } from "./recherche";
import { nettoyerFiche } from "./saisie";
import type { Fiche, MemoSnapshot } from "./types";

const nettoyage = nettoyerFiche({
  titre: "Paracétamol",
  lignes: [{ id: "s", libelle: "Suppositoire", poids_min: 8, poids_max: 12, type: "fixe", dose: "150 mg" }],
  questions: [{ id: "q", question: "Intervalle ?", reponse: "6 h" }],
});
if (!nettoyage.ok) throw new Error(nettoyage.erreur);
const fiche: Fiche = { ...nettoyage.fiche, id: "f", created_at: "", updated_at: "" };
const vide: MemoSnapshot = { fiches: [fiche], revisions: [], genereLe: "" };
const revision = {
  fiche_id: "f", cle: "l:s", reponse: "150 mg", echeance: "2030-01-01T00:00:00.000Z",
  intervalle_jours: 3, facilite: 2.5, repetitions: 1, dernier_passage: "2026-12-01T00:00:00.000Z",
};

it("déduit une carte par ligne de dose et par question", () => {
  expect(cartesDe(vide).map((c) => c.question)).toEqual(["Paracétamol : Suppositoire, 8 à 12 kg ?", "Intervalle ?"]);
});

it("garde l'avancement, et repart de zéro si la réponse a changé", () => {
  const maintenant = new Date("2026-12-26T00:00:00Z");
  expect(cartesARevoir(cartesDe(avecRevision(vide, revision)), maintenant).map((c) => c.cle)).toEqual(["q:q"]);
  const ancienne = avecRevision(vide, { ...revision, reponse: "125 mg" });
  expect(cartesARevoir(cartesDe(ancienne), maintenant)).toHaveLength(2);
});

it("refuse une ligne incomplète ou un lien qui n'est pas http", () => {
  expect(nettoyerFiche({ titre: "A", lignes: [{ type: "par_kg" }] })).toEqual({ ok: false, erreur: "Ligne 1 : indique les mg par kg." });
  expect(nettoyerFiche({ titre: "A", source_url: "javascript:alert(1)" }).ok).toBe(false);
});

it("retrouve une fiche par son nom de marque", () => {
  expect(filtrerFiches([{ ...fiche, marque: "Augmentin" }], "augm", "")).toHaveLength(1);
});
