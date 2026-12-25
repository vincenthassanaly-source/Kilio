import { describe, expect, it } from "vitest";
import { elementManuel, type ElementSaisie } from "@/lib/saisie/compute";
import type { Json, Tables } from "@/lib/supabase/types";
import { aClasser, colonnesPropositions, creerPropositions, poserClassement, texteSource, versCapture, type Capture, type Classement } from "./compute";
import { DESTINATIONS } from "./destinations";
import { resumeElement } from "./resume";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const element = (patch: Partial<ElementSaisie> = {}): ElementSaisie => ({ ...elementManuel("x"), type: "tache", titre: "Dentiste", notes: "", ...patch });
const classement: Classement = { destination: "tache", ids: [id(2)], reactives: [] };

function ligne(patch: Partial<Tables<"captures">> = {}): Tables<"captures"> {
  return {
    id: id(1),
    texte: "dentiste jeudi et une idée",
    etat_analyse: "analysee",
    analyse_demandee_le: null,
    propositions: [],
    revision: 0,
    classee_le: null,
    created_at: "2026-12-25T10:00:00+00:00",
    ...patch,
  };
}

describe("versCapture", () => {
  it("relit ce que `colonnesPropositions` a écrit", () => {
    const propositions = [
      { id: id(2), element: element(), classement },
      { id: id(3), element: elementManuel("une idée"), classement: null },
    ];
    const colonnes = colonnesPropositions(propositions, "2026-12-25T11:00:00Z");
    expect(colonnes.classee_le).toBeNull();
    const c = versCapture(ligne({ propositions: JSON.parse(JSON.stringify(colonnes.propositions)) as Json }));
    expect(c.propositions).toEqual(propositions);
    expect(aClasser(c).map((p) => p.id)).toEqual([id(3)]);
  });

  it("tout classé : la capture est close", () => {
    expect(colonnesPropositions([{ id: id(2), element: element(), classement }], "T").classee_le).toBe("T");
  });

  it("élément illisible : une note reprend la phrase au lieu de la perdre", () => {
    const c = versCapture(ligne({ propositions: [{ id: id(2), element: { type: "film" }, classement: null }, "n'importe quoi"] }));
    expect(c.propositions).toHaveLength(1);
    expect(c.propositions[0].element).toMatchObject({ type: "note", notes: "dentiste jeudi et une idée" });
  });
});

describe("creerPropositions", () => {
  let n = 0;
  const nouvelId = () => id(++n);

  it("rien de reconnu : une note avec la phrase", () => {
    expect(creerPropositions("bof", [], nouvelId)[0].element).toMatchObject({ type: "note", titre: "bof", notes: "bof" });
  });

  it("note seule : les mots tapés, pas la reformulation", () => {
    const [p] = creerPropositions("et si on partait au japon", [element({ type: "note", titre: "Voyage", notes: "Projet de voyage" })], nouvelId);
    expect(p.element).toMatchObject({ titre: "Voyage", notes: "et si on partait au japon" });
  });

  it("plusieurs éléments : ids distincts, chaque note garde sa partie", () => {
    const ps = creerPropositions("a et b", [element(), element({ type: "note", titre: "b", notes: "" })], nouvelId);
    expect(new Set(ps.map((p) => p.id)).size).toBe(2);
    expect(ps[1].element.notes).toBe("b");
  });
});

describe("poserClassement", () => {
  const capture = (propositions: Capture["propositions"]): Capture => ({ ...versCapture(ligne()), propositions });

  it("classe la proposition visée seulement", () => {
    const c = capture([{ id: id(2), element: element(), classement: null }, { id: id(3), element: element(), classement: null }]);
    expect(poserClassement(c, { id: id(2), element: element(), classement })?.map((p) => p.classement)).toEqual([classement, null]);
  });

  it("classement à la main : remplace des suggestions arrivées entre-temps, sauf si une est déjà classée", () => {
    const main = { id: id(1), element: element(), classement };
    expect(poserClassement(capture([{ id: id(2), element: element(), classement: null }]), main)).toEqual([main]);
    expect(poserClassement(capture([{ id: id(2), element: element(), classement }]), main)).toBeNull();
  });

  it("proposition inconnue : refusée", () => {
    expect(poserClassement(capture([]), { id: id(9), element: element(), classement })).toBeNull();
  });
});

it("texteSource : la phrase entière si l'élément est seul", () => {
  const e = element({ titre: "Dentiste" });
  expect(texteSource({ texte: "dentiste jeudi", propositions: [] }, e)).toBe("dentiste jeudi");
  const deux = [1, 2].map((n) => ({ id: id(n), element: e, classement: null }));
  expect(texteSource({ texte: "dentiste jeudi et pain", propositions: deux }, e)).toBe("Dentiste");
});

describe("affichage", () => {
  it("résume ce qui sera écrit, valeurs déduites comprises", () => {
    const r = resumeElement(
      element({ date: "2026-12-31", heure: "14:00", heureProposee: true, rappelMinutes: 60, listeId: "l1", sousTaches: ["a", "b"], frequence: "mensuel" }),
      [{ id: "l1", nom: "Maison" }]
    ).join(" · ");
    for (const attendu of ["31", "14:00 (proposée)", "Rappel", "Maison", "2 sous-tâches"]) expect(r).toContain(attendu);
  });

  it("événement incomplet : dit ce qui manque", () => {
    expect(resumeElement(element({ type: "evenement" }))).toEqual(expect.arrayContaining(["Date à préciser", "Heure à préciser"]));
  });

  it("courses : nombre d'articles ajoutés", () => {
    const c = (ids: string[], reactives: string[]) => DESTINATIONS.courses.ajoute({ destination: "courses", ids, reactives });
    expect([c([], []), c(["a"], []), c(["a"], ["b"])]).toEqual(["Déjà dans Courses", "1 article ajouté à Courses", "2 articles ajoutés à Courses"]);
  });
});
