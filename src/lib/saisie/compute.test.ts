import { describe, expect, it } from "vitest";
import { shiftDate } from "@/lib/date/iso";
import {
  arrondirRappel,
  changerDestination,
  construirePrompt,
  construirePromptPhoto,
  elementManuel,
  erreurElement,
  formDataEnvie,
  formDataNote,
  formDataTache,
  inputEvenement,
  jourSemaine,
  lireElement,
  lireLegende,
  normaliserReponse,
  saisieContact,
  type ContexteSaisie,
} from "./compute";

const CTX: ContexteSaisie = {
  aujourdhui: "2026-10-30",
  heure: "10:15",
  listes: [
    { id: "l-perso", nom: "Perso" },
    { id: "l-general", nom: "Général" },
    { id: "l-maison", nom: "Maison" },
  ],
  tags: [{ id: "t-urgent", nom: "Urgent" }],
  etiquettes: ["Tech", "cadeaux"],
  roles: ["Dentiste"],
};

function brut(partiel: Record<string, unknown>) {
  return {
    type: "tache",
    titre: "Appeler le plombier",
    date: "",
    heure: "",
    heure_proposee: false,
    toute_la_journee: false,
    duree_minutes: 0,
    liste_id: "",
    tags: [],
    nouveaux_tags: [],
    sous_taches: [],
    rappel_demande: false,
    rappel_delai_minutes: 0,
    recurrence: "aucune",
    recurrence_fin: "",
    notes: "",
    ...partiel,
  };
}

function un(partiel: Record<string, unknown>) {
  const r = normaliserReponse({ elements: [brut(partiel)] }, CTX);
  expect(r).toHaveLength(1);
  return r![0];
}

describe("dates", () => {
  it("calcule le jour de la semaine et ajoute des jours", () => {
    expect(jourSemaine("2026-10-30")).toBe("vendredi");
    expect(shiftDate("2026-10-30", 3)).toBe("2026-11-02");
  });

  it("le prompt contient le calendrier, les listes et la phrase", () => {
    const p = construirePrompt("dentiste jeudi", CTX);
    expect(p).toContain("vendredi 2026-10-30");
    expect(p).toContain("l-maison | Maison");
    expect(p).toContain("dentiste jeudi");
  });
});

describe("photo", () => {
  it("le prompt reprend les règles communes et interdit d'inventer", () => {
    const p = construirePromptPhoto(CTX);
    expect(p).toContain("vendredi 2026-10-30");
    expect(p).toContain("l-maison | Maison");
    expect(p).toContain("N'invente rien");
    expect(p).not.toContain("Phrase :");
  });

  it("légende : une ligne courte, « » si absente", () => {
    expect(lireLegende({ legende: " Affiche\n du  concert " })).toBe("Affiche du concert");
    expect(lireLegende({ legende: "a".repeat(200) })).toHaveLength(80);
    expect(lireLegende({ legende: 3 })).toBe("");
    expect(lireLegende(null)).toBe("");
  });
});

describe("arrondirRappel", () => {
  it.each([
    [0, 0],
    [3, 5],
    [10, 15],
    [45, 60],
    [120, 60],
    [4320, 1440],
  ])("%i min -> %i", (demande, attendu) => {
    expect(arrondirRappel(demande)).toBe(attendu);
  });
});

describe("normaliserReponse : forme", () => {
  it("renvoie null si la réponse est mal formée", () => {
    expect(normaliserReponse({}, CTX)).toBeNull();
    expect(normaliserReponse(null, CTX)).toBeNull();
  });

  it("ignore les éléments sans titre", () => {
    expect(normaliserReponse({ elements: [brut({ titre: "  " })] }, CTX)).toEqual([]);
  });
});

describe("normaliserReponse : heure et rappel", () => {
  it("heure donnée : conservée, rappel par défaut à l'heure exacte", () => {
    const e = un({ date: "2026-11-05", heure: "14:30" });
    expect(e).toMatchObject({ heure: "14:30", heureProposee: false, rappelMinutes: 0, rappelOrigine: "defaut" });
  });

  it("date sans heure : heure proposée à 9 h + rappel par défaut", () => {
    const e = un({ date: "2026-10-31" });
    expect(e).toMatchObject({ heure: "09:00", heureProposee: true, rappelMinutes: 0, rappelOrigine: "defaut" });
  });

  it("conserve l'heure choisie par Gemini et la marque proposée", () => {
    const e = un({ date: "2026-10-31", heure: "10:30", heure_proposee: true });
    expect(e).toMatchObject({ heure: "10:30", heureProposee: true });
  });

  it("tâche sans date : pas d'heure inventée ni de rappel", () => {
    const e = un({ heure: "14:00" });
    expect(e).toMatchObject({ date: "", heure: "", rappelMinutes: null, rappelOrigine: null });
  });

  it("rappel demandé sans délai : à l'heure", () => {
    const e = un({ date: "2026-11-05", heure: "14:00", rappel_demande: true });
    expect(e).toMatchObject({ rappelMinutes: 0, rappelOrigine: "demande" });
  });

  it("délai hors valeurs autorisées : arrondi et signalé", () => {
    const e = un({ date: "2026-11-05", heure: "14:00", rappel_demande: true, rappel_delai_minutes: 10 });
    expect(e).toMatchObject({ rappelMinutes: 15, rappelOrigine: "arrondi" });
  });

  it("délai autorisé : conservé comme demandé", () => {
    const e = un({ date: "2026-11-05", heure: "14:00", rappel_demande: true, rappel_delai_minutes: 60 });
    expect(e).toMatchObject({ rappelMinutes: 60, rappelOrigine: "demande" });
  });

  it("journée entière : pas de rappel par défaut, seulement la veille si demandé", () => {
    expect(un({ date: "2026-11-05", toute_la_journee: true })).toMatchObject({
      heure: "",
      rappelMinutes: null,
    });
    expect(
      un({ date: "2026-11-05", toute_la_journee: true, rappel_demande: true, rappel_delai_minutes: 30 })
    ).toMatchObject({ rappelMinutes: 1440, rappelOrigine: "arrondi" });
  });

  it("date invalide : ignorée", () => {
    expect(un({ date: "2026-02-31" }).date).toBe("");
  });
});

describe("normaliserReponse : liste, tags, sous-tâches", () => {
  it("liste existante : retenue et marquée déduite", () => {
    expect(un({ liste_id: "l-maison" })).toMatchObject({ listeId: "l-maison", listeDeduite: true });
  });

  it("liste inventée : repli sur Général", () => {
    expect(un({ liste_id: "inconnue" })).toMatchObject({ listeId: "l-general", listeDeduite: false });
  });

  it("sans liste Général : première liste", () => {
    const r = normaliserReponse(
      { elements: [brut({})] },
      { ...CTX, listes: [{ id: "a", nom: "Perso" }, { id: "b", nom: "Travail" }] }
    );
    expect(r![0].listeId).toBe("a");
  });

  it("un événement n'a ni liste, ni tags, ni sous-tâches", () => {
    const e = un({
      type: "evenement",
      date: "2026-11-05",
      heure: "10:00",
      liste_id: "l-maison",
      tags: ["urgent"],
      sous_taches: ["a"],
    });
    expect(e).toMatchObject({ listeId: "", tagIds: [], sousTaches: [], dureeMinutes: 60 });
  });

  it("tags : existants par nom (sans accent ni casse), nouveaux plafonnés", () => {
    const e = un({ tags: ["URGENT", "autre"], nouveaux_tags: ["#a", "b,c", "d", "e"] });
    expect(e.tagIds).toEqual(["t-urgent"]);
    expect(e.nouveauxTags).toEqual(["a", "bc", "d"]);
  });

  it("sous-tâches nettoyées", () => {
    expect(un({ sous_taches: [" valises ", "", "billets"] }).sousTaches).toEqual(["valises", "billets"]);
  });
});

describe("normaliserReponse : multi-éléments, récurrence", () => {
  it("plusieurs éléments avec clés distinctes", () => {
    const r = normaliserReponse({ elements: [brut({ titre: "A" }), brut({ titre: "B", type: "evenement" })] }, CTX)!;
    expect(r.map((e) => e.titre)).toEqual(["A", "B"]);
    expect(new Set(r.map((e) => e.cle)).size).toBe(2);
  });

  it("récurrence valide, fin avant le début ignorée", () => {
    expect(un({ date: "2026-11-02", recurrence: "hebdomadaire", recurrence_fin: "2026-12-01" })).toMatchObject({
      frequence: "hebdomadaire",
      finRecurrence: "2026-12-01",
    });
    expect(un({ date: "2026-11-02", recurrence: "hebdomadaire", recurrence_fin: "2026-10-01" }).finRecurrence).toBe("");
  });
});

describe("validation et conversion", () => {
  it("événement sans date : erreur", () => {
    const e = un({ type: "evenement", heure: "10:00" });
    expect(erreurElement(e)).toBe("La date est requise pour un événement.");
  });

  it("tâche complète : valide, FormData attendue par createTache", () => {
    const e = un({
      date: "2026-11-05",
      heure: "14:30",
      liste_id: "l-maison",
      tags: ["urgent"],
      nouveaux_tags: ["x"],
      recurrence: "mensuel",
    });
    expect(erreurElement(e)).toBeNull();
    const f = formDataTache(e);
    expect(f.get("titre")).toBe("Appeler le plombier");
    expect(f.get("echeance")).toBe("2026-11-05");
    expect(f.get("heure")).toBe("14:30");
    expect(f.get("liste_id")).toBe("l-maison");
    expect(f.get("rappel_minutes")).toBe("0");
    expect(f.getAll("tag_ids")).toEqual(["t-urgent"]);
    expect(f.get("nouveaux_tags")).toBe("x");
    expect(f.get("recurrence_frequence")).toBe("mensuel");
  });

  it("journée entière : toute_la_journee sans heure", () => {
    const f = formDataTache(un({ date: "2026-11-05", toute_la_journee: true }));
    expect(f.get("toute_la_journee")).toBe("on");
    expect(f.has("heure")).toBe(false);
    expect(f.has("rappel_minutes")).toBe(false);
  });

  it("tâche dont la date est effacée dans l'aperçu : l'heure part avec elle", () => {
    const f = formDataTache({ ...un({ date: "2026-11-05", heure: "14:30" }), date: "" });
    expect(f.has("echeance")).toBe(false);
    expect(f.has("heure")).toBe(false);
  });

  it("répétition qui finit avant la date : erreur claire", () => {
    const e = un({ date: "2026-11-05", recurrence: "mensuel", recurrence_fin: "2026-12-05" });
    expect(erreurElement(e)).toBeNull();
    expect(erreurElement({ ...e, date: "2027-01-05" })).toBe("La répétition doit se terminer après la date.");
  });

  it("entrée d'événement", () => {
    const e = un({ type: "evenement", titre: "Dentiste", date: "2026-11-05", heure: "14:30", duree_minutes: 45 });
    expect(inputEvenement(e)).toMatchObject({
      titre: "Dentiste",
      date: "2026-11-05",
      heure: "14:30",
      dureeMinutes: 45,
      rappelMinutes: 0,
      recurrenceFrequence: null,
    });
  });
});

describe("note et courses", () => {
  it("une note garde son contenu et n'a pas de date inventée", () => {
    const e = un({ type: "note", titre: "Idée de voyage", notes: "Partir au Japon au printemps" });
    expect(e).toMatchObject({ type: "note", titre: "Idée de voyage", notes: "Partir au Japon au printemps", date: "", dureeMinutes: null });
    expect(erreurElement(e)).toBeNull();
    const f = formDataNote(e);
    expect([f.get("type"), f.get("titre"), f.get("contenu")]).toEqual(["texte", "Idée de voyage", "Partir au Japon au printemps"]);
  });

  it("les tags reconnus suivent une note", () => {
    const f = formDataNote(un({ type: "note", titre: "x", notes: "y", tags: ["Urgent"], nouveaux_tags: ["Voyage"] }));
    expect(f.getAll("tag_ids")).toEqual(["t-urgent"]);
    expect(f.get("nouveaux_tags")).toBe("Voyage");
  });

  it("courses : articles nettoyés et sans doublon", () => {
    const e = un({ type: "courses", titre: "Courses", articles: ["acheter du lait", "Lait", " pain ", ""] });
    expect(e.articles).toEqual(["lait", "pain"]);
    expect(e.titre).toBe("lait, pain");
  });

  it("courses sans liste d'articles : lus dans le titre", () => {
    expect(un({ type: "courses", titre: "Acheter du lait, des œufs et de l'huile" }).articles[0]).toBe("lait");
    expect(un({ type: "courses", titre: "Acheter 2 citrons" }).articles).toEqual(["2 citrons"]);
  });

  it("un élément sans titre mais avec un détail n'est pas perdu", () => {
    expect(un({ type: "note", titre: "", notes: "penser au passeport" }).titre).toBe("penser au passeport");
  });

  it("type inconnu : tâche", () => {
    expect(un({ type: "recette" }).type).toBe("tache");
  });

  it("erreurs : note vide, courses vides ou trop longues", () => {
    expect(erreurElement({ ...elementManuel("a"), notes: " " })).toBe("Le contenu est requis.");
    expect(erreurElement({ ...elementManuel("a"), type: "courses" })).toBe("Écris au moins un article.");
    expect(erreurElement({ ...elementManuel("a"), type: "courses", articles: ["x".repeat(200)] })).not.toBeNull();
  });
});

describe("changerDestination", () => {
  const phrase = "acheter du lait et du pain";

  it("note → courses → note : aucun texte perdu", () => {
    const courses = changerDestination(elementManuel(phrase), "courses", phrase);
    expect(courses.articles.join(" ")).toContain("lait");
    const retour = changerDestination(courses, "note", phrase);
    expect(retour.notes).toBe(phrase);
  });

  it("note → tâche : le contenu qui répète le titre disparaît, un contenu complété reste", () => {
    const note = elementManuel("appeler Paul");
    expect(changerDestination(note, "tache", "appeler Paul")).toMatchObject({ type: "tache", titre: "appeler Paul", notes: "" });
    expect(changerDestination({ ...note, notes: "au 06" }, "tache", "appeler Paul").notes).toBe("au 06");
  });

  it("texte long : le titre est abrégé, le texte entier reste dans les détails", () => {
    const long = "une très longue réflexion ".repeat(6).trim();
    const tache = changerDestination(elementManuel(long), "tache", long);
    expect(tache.titre.length).toBeLessThanOrEqual(61);
    expect(tache.notes).toBe(long);
  });

  it("vers un événement : durée par défaut", () => {
    expect(changerDestination(elementManuel("dentiste"), "evenement", "dentiste").dureeMinutes).toBeGreaterThan(0);
  });
});

describe("lireElement", () => {
  it("relit un élément enregistré à l'identique", () => {
    const e = un({ date: "2026-11-05", heure: "10:00", sous_taches: ["a"], liste_id: "l-maison", recurrence: "mensuel", recurrence_fin: "2027-01-01" });
    expect(lireElement(JSON.parse(JSON.stringify(e)))).toEqual(e);
  });

  it("champs manquants ou faux : valeurs neutres ; destination inconnue : null", () => {
    expect(lireElement({ type: "tache", titre: "x", date: "demain", heure: "99:99", rappelMinutes: 7, tagIds: "non" })).toMatchObject({
      titre: "x", date: "", heure: "", rappelMinutes: null, tagIds: [], articles: [],
    });
    expect(lireElement({ type: "recette", titre: "x" })).toBeNull();
    expect(lireElement(null)).toBeNull();
  });
});

describe("Wishlist, Films et séries, Carnet d'adresses", () => {
  it("wishlist : nom et prix ; étiquettes existantes seulement, avec leur orthographe", () => {
    const e = un({ type: "wishlist", titre: "Casque", prix: 79.9, etiquettes: ["tech", "Inventée"] });
    expect(e).toMatchObject({ titre: "Casque", prix: "79,9", etiquettes: ["Tech"], pour: "" });
    expect(erreurElement(e)).toBeNull();
    expect(un({ type: "wishlist", titre: "Casque", prix: 0 }).prix).toBe("");
  });

  it("wishlist : un destinataire entraîne l'étiquette « Cadeaux »", () => {
    const e = un({ type: "wishlist", titre: "Livre", pour: "Anouk" });
    expect(e).toMatchObject({ etiquettes: ["cadeaux"], pour: "Anouk" });
    const f = formDataEnvie({ ...e, prix: "12,50" });
    expect([f.get("nom"), f.get("prix"), f.getAll("etiquette"), f.get("pour")]).toEqual(["Livre", "12,50", ["cadeaux"], "Anouk"]);
  });

  it("wishlist : mêmes refus que le formulaire du module", () => {
    const e = un({ type: "wishlist", titre: "Casque" });
    expect(erreurElement({ ...e, titre: " " })).toBe("Le nom est requis.");
    expect(erreurElement({ ...e, prix: "cher" })).toContain("prix");
  });

  it("film : rien ne s'ajoute sans titre choisi ; type inconnu = film", () => {
    const e = un({ type: "film", titre: "Dune", media: "livre" });
    expect(e).toMatchObject({ titre: "Dune", media: "film", film: null });
    expect(erreurElement(e)).toContain("Choisis");
    expect(erreurElement({ ...e, film: { id: 1, media: "film", titre: "Dune", annee: 2021, affiche: null } })).toBeNull();
    expect(un({ type: "film", titre: "Severance", media: "serie" }).media).toBe("serie");
  });

  it("contact : le nom est le titre, le reste va dans la fiche", () => {
    const e = un({ type: "contact", titre: "Dr Martin", role: "Dentiste", telephone: "06 12 34 56 78", ville: "Martigues", notes: "sur rendez-vous" });
    expect(saisieContact(e)).toEqual({
      nom: "Dr Martin", role: "Dentiste", telephone: "06 12 34 56 78", email: "", adresse: "", ville: "Martigues", note: "sur rendez-vous",
    });
    expect(erreurElement(e)).toBeNull();
    expect(erreurElement({ ...e, telephone: "abc" })).toContain("téléphone");
    expect(erreurElement({ ...e, email: "martin" })).toContain("e-mail");
  });

  it("relit ce qu'il a écrit, et refuse un film mal formé", () => {
    const e = { ...un({ type: "wishlist", titre: "Casque", prix: 80, pour: "Anouk" }), film: { id: 438631, media: "film" as const, titre: "Dune", annee: 2021, affiche: "/a.jpg" } };
    expect(lireElement(JSON.parse(JSON.stringify(e)))).toEqual(e);
    for (const film of [{ id: "1", media: "film", titre: "x" }, { id: 1, media: "livre", titre: "x" }, { id: 1, media: "film", titre: " " }, "x"]) {
      expect(lireElement({ type: "film", titre: "Dune", film })?.film).toBeNull();
    }
    expect(lireElement({ ...e, film: { ...e.film, affiche: "https://ailleurs.test/a.jpg" } })?.film?.affiche).toBeNull();
  });

  it("change vers le Carnet d'adresses et en revient sans perdre la phrase", () => {
    const source = "Dr Martin dentiste";
    const fiche = changerDestination(elementManuel(source), "contact", source);
    expect(fiche).toMatchObject({ type: "contact", titre: source, notes: "" });
    expect(changerDestination(fiche, "note", source)).toMatchObject({ titre: source, notes: source });
  });
});
