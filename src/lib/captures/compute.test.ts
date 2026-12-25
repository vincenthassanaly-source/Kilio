import { describe, expect, it } from "vitest";
import { elementManuel, type ElementSaisie } from "@/lib/saisie/compute";
import type { Json, Tables } from "@/lib/supabase/types";
import {
  aClasser,
  colonnesPhotoGardee,
  colonnesPropositions,
  creerPropositions,
  creerPropositionsPhoto,
  elementDeDepart,
  poserClassement,
  texteSource,
  versCapture,
  type Capture,
  type Classement,
} from "./compute";
import { DESTINATIONS } from "./destinations";
import { resumeElement, titreElement } from "./resume";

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
    photo_path: null,
    photo_gardee: null,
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
    const c = versCapture(ligne({ propositions: [{ id: id(2), element: { type: "recette" }, classement: null }, "n'importe quoi"] }));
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

describe("liens partagés", () => {
  const lien = "https://exemple.fr/a?b=1";
  const seule = (e: ElementSaisie) => creerPropositions(`à lire ${lien}`, [e], () => id(2))[0].element;

  it("oublié par Gemini : ajouté aux notes de l'élément, une seule fois", () => {
    expect(seule(element({ notes: "vite" })).notes).toBe(`vite\n${lien}`);
    expect(seule(element({ type: "contact", notes: lien })).notes).toBe(lien);
    expect(seule(element({ type: "note", notes: "" })).notes).toBe(`à lire ${lien}`);
  });
});

it("classement d'un film : son type et son id TMDB sont relus, pas n'importe quel texte", () => {
  const propositions = [{ id: id(2), element: element(), classement: { destination: "film", ids: ["film:438631", "serie:95396", "film:0", "livre:1", "film:1:2", "x"], reactives: [] } }];
  expect(versCapture(ligne({ propositions })).propositions[0].classement?.ids).toEqual(["film:438631", "serie:95396"]);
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

  it("wishlist, film et contact : ce qui sera écrit", () => {
    expect(resumeElement(element({ type: "wishlist", titre: "Casque", prix: "80", etiquettes: ["Cadeaux"], pour: "Anouk" })).join(" · ")).toMatch(/^80,00\s€ · Cadeaux · Pour Anouk$/);
    const film = element({ type: "film", titre: "dune", film: { id: 1, media: "serie", titre: "Dune", annee: 2000, affiche: null } });
    expect([titreElement(film), ...resumeElement(film)]).toEqual(["Dune", "Série", "2000"]);
    expect(resumeElement({ ...film, film: null })).toEqual(["Titre à choisir"]);
    expect(resumeElement(element({ type: "contact", role: "Dentiste", telephone: "06", ville: "Martigues" }))).toEqual(["Dentiste", "06", "Martigues"]);
  });

  it("film : dit s'il a été ajouté ou s'il était déjà là", () => {
    const c = (ids: string[]) => DESTINATIONS.film.ajoute({ destination: "film", ids, reactives: [] });
    expect([c([]), c(["film:1"]), c(["serie:1"])]).toEqual(["Déjà dans ta liste", "Ajouté aux films à voir", "Ajouté aux séries à voir"]);
  });

  it("courses : nombre d'articles ajoutés", () => {
    const c = (ids: string[], reactives: string[]) => DESTINATIONS.courses.ajoute({ destination: "courses", ids, reactives });
    expect([c([], []), c(["a"], []), c(["a"], ["b"])]).toEqual(["Déjà dans Courses", "1 article ajouté à Courses", "2 articles ajoutés à Courses"]);
  });
});

describe("photos", () => {
  const photo = { url: null, gardee: null };
  const gardee = { module: "documents" as const, id: id(1) };

  it("colonnes absentes (migration pas appliquée) : une capture texte", () => {
    const ancienne: Partial<Tables<"captures">> = ligne();
    delete ancienne.photo_path;
    delete ancienne.photo_gardee;
    expect(versCapture(ancienne as Tables<"captures">)).toMatchObject({ texte: "dentiste jeudi et une idée", photo: null });
  });

  it("relit où la photo est gardée ; valeur illisible : pas gardée", () => {
    const lue = (photo_gardee: Json) => versCapture(ligne({ photo_path: "x.jpg", photo_gardee })).photo;
    expect(lue(gardee)).toEqual({ url: null, gardee });
    expect(lue({ module: "collection", id: id(1), collectionId: id(2), nom: "Vacances" })?.gardee).toMatchObject({ nom: "Vacances" });
    expect(lue({ module: "ailleurs", id: id(1) })).toEqual(photo);
  });

  it("rien à classer dessus : elle reste, sauf si elle est gardée", () => {
    expect(colonnesPropositions([], "T", photo).classee_le).toBeNull();
    expect(colonnesPropositions([], "T", { url: null, gardee }).classee_le).toBe("T");
  });

  it("gardée : close s'il ne reste rien à classer et que la lecture est finie", () => {
    const c = (patch: Partial<Capture>): Capture => ({ id: id(1), texte: "Photo", creeLe: "", etat: "analysee", propositions: [], classee: false, photo, ...patch });
    expect(colonnesPhotoGardee(c({}), gardee, "T")).toEqual({ photo_gardee: gardee, classee_le: "T" });
    expect(colonnesPhotoGardee(c({}), null, "T").classee_le).toBeNull();
    expect(colonnesPhotoGardee(c({ etat: "a_analyser" }), gardee, "T").classee_le).toBeNull();
    expect(colonnesPhotoGardee(c({ propositions: [{ id: id(2), element: element(), classement: null }] }), gardee, "T").classee_le).toBeNull();
  });

  it("propositions : aucune si rien n'est lu, et une note n'est jamais vide", () => {
    expect(creerPropositionsPhoto([], () => id(2))).toEqual([]);
    expect(creerPropositionsPhoto([element({ type: "note", titre: "Code 1234" })], () => id(2))[0].element.notes).toBe("Code 1234");
  });

  it("classer à la main : la légende sert de départ, pas le mot « Photo »", () => {
    expect(elementDeDepart({ texte: "Photo", photo }).titre).toBe("");
    expect(elementDeDepart({ texte: "Affiche", photo }).titre).toBe("Affiche");
    expect(elementDeDepart({ texte: "Photo" }).titre).toBe("Photo");
  });
});
