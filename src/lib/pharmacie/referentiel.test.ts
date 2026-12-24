import { describe, expect, it } from "vitest";
import {
  cheminDeClasse,
  estRoleItem,
  LIBELLE_ROLE,
  libelleNbMedicaments,
  moleculesParInitiale,
  nbMoleculesDeClasse,
  pathologiesDeClasse,
  pathologiesDeMolecule,
  profilsDePathologie,
  rechercherReferentiel,
  type PharmaRefSnapshot,
} from "./referentiel";

const base = { created_at: "2026-09-30T00:00:00Z" };

const snap: PharmaRefSnapshot = {
  genereLe: "2026-09-30T00:00:00Z",
  classes: [
    { ...base, id: "c-cardio", nom: "Cardiovasculaire", parent_id: null, atc: "C", mecanisme: null, contre_indications: null, interactions: null, conseils: null, ordre: 0 },
    { ...base, id: "c-iec", nom: "IEC", parent_id: "c-cardio", atc: "C09A", mecanisme: "Inhibent l’enzyme de conversion", contre_indications: null, interactions: null, conseils: null, ordre: 1 },
    { ...base, id: "c-bb", nom: "Bêta-bloquants", parent_id: "c-cardio", atc: "C07", mecanisme: null, contre_indications: null, interactions: null, conseils: null, ordre: 2 },
  ],
  molecules: [
    { ...base, id: "m-ramipril", dci: "ramipril", classe_id: "c-iec", association: false, composants: [], indications: ["HTA", "Insuffisance cardiaque"], particularites: null, ordre: 0 },
    { ...base, id: "m-bisoprolol", dci: "bisoprolol", classe_id: "c-bb", association: false, composants: [], indications: ["HTA", "Angor"], particularites: null, ordre: 1 },
    { ...base, id: "m-asso", dci: "périndopril/amlodipine", classe_id: "c-iec", association: true, composants: ["périndopril", "amlodipine"], indications: ["HTA"], particularites: null, ordre: 2 },
  ],
  specialites: [
    { ...base, id: "s-triatec", molecule_id: "m-ramipril", nom: "Triatec", dosages: "5 mg" },
    { ...base, id: "s-cardensiel", molecule_id: "m-bisoprolol", nom: "Cardensiel", dosages: null },
  ],
  pathologies: [{ ...base, id: "p-hta", nom: "Hypertension artérielle", resume: null, source: "HAS 2016", source_date: "2016", ordre: 0 }],
  lignes: [
    { ...base, id: "l-g1", pathologie_id: "p-hta", profil: "Général", rang: 1, titre: "Bithérapie", description: null, nb_medicaments: 2 },
    { ...base, id: "l-g2", pathologie_id: "p-hta", profil: "Général", rang: 2, titre: "Trithérapie", description: null, nb_medicaments: 3 },
    { ...base, id: "l-age", pathologie_id: "p-hta", profil: "Sujet âgé", rang: 1, titre: "Faible dose", description: null, nb_medicaments: null },
  ],
  items: [
    { id: "i1", ligne_id: "l-g1", classe_id: "c-iec", molecule_id: null, role: "traitement", note: null, ordre: 0, ou_precedent: false },
    { id: "i2", ligne_id: "l-g1", classe_id: "c-bb", molecule_id: null, role: "eviter", note: "sans indication cardiaque", ordre: 1, ou_precedent: true },
    { id: "i3", ligne_id: "l-age", classe_id: null, molecule_id: "m-bisoprolol", role: "traitement", note: null, ordre: 0, ou_precedent: false },
  ],
};

describe("référentiel : classes", () => {
  it("remonte le chemin de la racine à la classe", () => {
    const iec = snap.classes[1];
    expect(cheminDeClasse(snap, iec).map((c) => c.nom)).toEqual(["Cardiovasculaire", "IEC"]);
  });

  it("compte les molécules des sous-classes", () => {
    expect(nbMoleculesDeClasse(snap, "c-cardio")).toBe(3);
    expect(nbMoleculesDeClasse(snap, "c-iec")).toBe(2);
  });

  it("regroupe les molécules par initiale sans tenir compte des accents", () => {
    const groupes = moleculesParInitiale(snap);
    expect(groupes.map((g) => g.initiale)).toEqual(["B", "P", "R"]);
  });
});

describe("référentiel : pathologies", () => {
  it("met le profil Général en tête et ordonne les lignes par rang", () => {
    const profils = profilsDePathologie(snap, "p-hta");
    expect(profils.map((p) => p.profil)).toEqual(["Général", "Sujet âgé"]);
    expect(profils[0].lignes.map((l) => l.ligne.rang)).toEqual([1, 2]);
    expect(profils[0].lignes[0].items[0].classe?.nom).toBe("IEC");
    expect(profils[1].lignes[0].items[0].molecule?.dci).toBe("bisoprolol");
  });

  it("retrouve les pathologies d’une classe et d’une molécule", () => {
    expect(pathologiesDeClasse(snap, "c-bb").map((p) => p.id)).toEqual(["p-hta"]);
    expect(pathologiesDeClasse(snap, "c-cardio").map((p) => p.id)).toEqual(["p-hta"]);
    expect(pathologiesDeMolecule(snap, snap.molecules[0]).map((p) => p.id)).toEqual(["p-hta"]);
  });
});

describe("référentiel : étapes", () => {
  it("annonce le nombre de médicaments, au singulier comme au pluriel", () => {
    expect(libelleNbMedicaments(1)).toBe("1 médicament");
    expect(libelleNbMedicaments(2)).toBe("2 médicaments");
    expect(libelleNbMedicaments(3)).toBe("3 médicaments");
  });

  it("n'affiche rien quand le nombre n'est pas renseigné", () => {
    expect(libelleNbMedicaments(null)).toBeNull();
    expect(libelleNbMedicaments(undefined)).toBeNull();
  });

  it("ne reconnaît que les rôles affichés", () => {
    expect(Object.keys(LIBELLE_ROLE)).toEqual(["traitement", "association", "eviter"]);
    expect(estRoleItem("association")).toBe(true);
    expect(estRoleItem("ajout")).toBe(false);
  });

  it("conserve le « ou » des alternatives d'une étape", () => {
    const [etape] = profilsDePathologie(snap, "p-hta")[0].lignes;
    expect(etape.items.map((i) => i.item.ou_precedent)).toEqual([false, true]);
  });
});

describe("référentiel : recherche", () => {
  it("trouve par DCI sans accent ni casse", () => {
    expect(rechercherReferentiel(snap, "PERINDOPRIL")[0].id).toBe("m-asso");
  });

  it("trouve par nom commercial et l’affiche en détail", () => {
    const [premier] = rechercherReferentiel(snap, "triatec");
    expect(premier.type).toBe("molecule");
    expect(premier.id).toBe("m-ramipril");
    expect(premier.detail).toContain("Triatec");
  });

  it("tolère une faute de frappe sur un nom de 4 lettres ou plus", () => {
    expect(rechercherReferentiel(snap, "bisoprolo").some((r) => r.id === "m-bisoprolol")).toBe(true);
  });

  it("trouve une classe, une pathologie et une indication", () => {
    expect(rechercherReferentiel(snap, "iec").some((r) => r.type === "classe" && r.id === "c-iec")).toBe(true);
    expect(rechercherReferentiel(snap, "hypertension").some((r) => r.type === "pathologie")).toBe(true);
    expect(rechercherReferentiel(snap, "angor").map((r) => r.id)).toContain("m-bisoprolol");
  });

  it("exige que tous les mots de la requête soient trouvés", () => {
    expect(rechercherReferentiel(snap, "ramipril angor")).toEqual([]);
    expect(rechercherReferentiel(snap, "a")).toEqual([]);
  });
});

describe("référentiel : recherche par dosage et nom commercial", () => {
  const premier = (requete: string) => rechercherReferentiel(snap, requete)[0];
  it("« triatec 5 mg » trouve le médicament", () => {
    expect(premier("triatec 5 mg")).toMatchObject({ id: "m-ramipril" });
  });
  it("un dosage absent de la fiche ne cache pas le médicament", () => {
    expect(premier("cardensiel 10mg")).toMatchObject({ id: "m-bisoprolol" });
  });
  it("nomme la marque trouvée malgré une faute de frappe", () => {
    expect(JSON.stringify(premier("triatek"))).toContain("Triatec");
  });
  it("l'apostrophe droite trouve l'apostrophe courbe", () => {
    expect(JSON.stringify(rechercherReferentiel(snap, "l'enzyme"))).toContain("c-iec");
  });
});
