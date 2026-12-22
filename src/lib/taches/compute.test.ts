import { describe, expect, it } from "vitest";
import {
  actualisationEchouee,
  appliquerCochage,
  renumeroterApresGlisser,
  champsAvancesRenseignes,
  cochageDejaApplique,
  dateReport,
  echeanceParDefaut,
  etatListeTaches,
  filtrerParPriorite,
  libelleDuree,
  libelleNombreTaches,
  messageAvertissementCreation,
  messageEchecServeur,
  estErreurDeNavigation,
  messageHorsLigne,
  parseDureeMinutes,
  trierTaches,
  type ChampsAvancesTache,
} from "./compute";

describe("appliquerCochage : fins de mois", () => {
  const mensuel = (echeance: string, recurrence_jour: number | null = null) => ({
    echeance,
    recurrence_frequence: "mensuel" as const,
    recurrence_fin: null,
    recurrence_jour,
  });

  it("le 31 calé en février revient au 31 mars", () => {
    const fevrier = appliquerCochage(mensuel("2026-01-31"), true, "2026-01-31");
    expect(fevrier).toMatchObject({ echeance: "2026-02-28", recurrenceJour: 31 });
    const mars = appliquerCochage(mensuel("2026-02-28", 31), true, "2026-02-28");
    expect(mars).toEqual({ fait: false, echeance: "2026-03-31", occurrenceAvancee: true });
  });

  it("en retard de plusieurs mois, retombe sur le bon jour", () => {
    expect(appliquerCochage(mensuel("2026-10-31"), true, "2026-12-22").echeance).toBe("2026-12-31");
    expect(appliquerCochage(mensuel("2026-10-31"), true, "2026-11-10")).toMatchObject({
      echeance: "2026-11-30",
      recurrenceJour: 31,
    });
  });

  it("cochée en avance, avance bien d'une occurrence", () => {
    expect(appliquerCochage(mensuel("2026-06-30", 31), true, "2026-06-10").echeance).toBe("2026-07-31");
  });

  it("une échéance déplacée depuis fait foi", () => {
    expect(appliquerCochage(mensuel("2026-02-15", 31), true, "2026-02-15").echeance).toBe("2026-03-15");
    expect(appliquerCochage(mensuel("2026-02-28"), true, "2026-02-28").echeance).toBe("2026-03-28");
  });

  it("29 février annuel : retrouve le 29 à l'année bissextile suivante", () => {
    const annuel = { ...mensuel("2027-02-28", 29), recurrence_frequence: "annuel" as const };
    expect(appliquerCochage(annuel, true, "2027-02-28")).toMatchObject({ echeance: "2028-02-29" });
    expect(appliquerCochage({ ...annuel, echeance: "2025-02-28" }, true, "2025-02-28")).toMatchObject({
      echeance: "2026-02-28",
      recurrenceJour: 29,
    });
  });
});

describe("renumeroterApresGlisser", () => {
  const appliquer = (actives: { id: string; ordre: number }[], ids: string[]) => {
    const maj = new Map(renumeroterApresGlisser(actives, ids).map((u) => [u.id, u.ordre]));
    return actives
      .map((t) => ({ ...t, ordre: maj.get(t.id) ?? t.ordre }))
      .sort((a, b) => a.ordre - b.ordre)
      .map((t) => t.id);
  };

  it("garde la carte là où elle est déposée, même entre deux listes aux ordres identiques", () => {
    // a et c dans une liste, b et d dans une autre : ordres 0,0,1,1.
    const actives = [{ id: "a", ordre: 0 }, { id: "b", ordre: 0 }, { id: "c", ordre: 1 }, { id: "d", ordre: 1 }];
    expect(appliquer(actives, ["b", "c", "d", "a"])).toEqual(["b", "c", "d", "a"]);
  });

  it("une liste filtrée se réordonne sans déplacer les tâches des autres listes", () => {
    const actives = ["x", "a", "y", "b"].map((id, ordre) => ({ id, ordre }));
    expect(appliquer(actives, ["b", "a"])).toEqual(["x", "b", "y", "a"]);
    expect(renumeroterApresGlisser(actives, ["b", "a"])).toHaveLength(2);
  });
});

describe("appliquerCochage", () => {
  it("bascule simplement une tâche non récurrente", () => {
    const tache = { echeance: "2026-09-20", recurrence_frequence: null, recurrence_fin: null };
    expect(appliquerCochage(tache, true, "2026-09-26")).toEqual({
      fait: true,
      echeance: "2026-09-20",
      occurrenceAvancee: false,
    });
    expect(appliquerCochage(tache, false, "2026-09-26")).toEqual({
      fait: false,
      echeance: "2026-09-20",
      occurrenceAvancee: false,
    });
  });

  it("décocher une tâche récurrente ne touche pas à l'échéance", () => {
    const tache = { echeance: "2026-09-26", recurrence_frequence: "quotidien" as const, recurrence_fin: null };
    expect(appliquerCochage(tache, false, "2026-09-26")).toEqual({
      fait: false,
      echeance: "2026-09-26",
      occurrenceAvancee: false,
    });
  });

  it("cocher une tâche récurrente à jour avance d'une occurrence", () => {
    const tache = { echeance: "2026-09-26", recurrence_frequence: "quotidien" as const, recurrence_fin: null };
    expect(appliquerCochage(tache, true, "2026-09-26")).toEqual({
      fait: false,
      echeance: "2026-09-27",
      occurrenceAvancee: true,
    });
  });

  it("cocher une tâche récurrente en retard avance jusqu'à dépasser aujourd'hui, pas d'un seul pas", () => {
    const tache = { echeance: "2026-09-10", recurrence_frequence: "quotidien" as const, recurrence_fin: null };
    expect(appliquerCochage(tache, true, "2026-09-26")).toEqual({
      fait: false,
      echeance: "2026-09-27",
      occurrenceAvancee: true,
    });
  });

  it("arrête la récurrence si la prochaine échéance dépasse recurrence_fin", () => {
    const tache = {
      echeance: "2026-09-26",
      recurrence_frequence: "quotidien" as const,
      recurrence_fin: "2026-09-26",
    };
    expect(appliquerCochage(tache, true, "2026-09-26")).toEqual({
      fait: true,
      echeance: "2026-09-26",
      occurrenceAvancee: false,
    });
  });

  it("retard de plusieurs mois : le jour du mois d'origine est gardé (31 janvier → 31 mars)", () => {
    const tache = { echeance: "2027-01-31", recurrence_frequence: "mensuel" as const, recurrence_fin: null };
    expect(appliquerCochage(tache, true, "2027-03-10").echeance).toBe("2027-03-31");
  });

  it("retard au passage de l'année : la prochaine échéance est la première après aujourd'hui", () => {
    const tache = { echeance: "2026-12-31", recurrence_frequence: "quotidien" as const, recurrence_fin: null };
    expect(appliquerCochage(tache, true, "2027-01-01").echeance).toBe("2027-01-02");
  });

  it("part d'aujourd'hui quand l'échéance est absente", () => {
    const tache = { echeance: null, recurrence_frequence: "hebdomadaire" as const, recurrence_fin: null };
    expect(appliquerCochage(tache, true, "2026-09-26")).toEqual({
      fait: false,
      echeance: "2026-10-03",
      occurrenceAvancee: true,
    });
  });
});

describe("echeanceParDefaut", () => {
  it("pré-remplit la date du jour pour 'aujourdhui' et 'semaine'", () => {
    expect(echeanceParDefaut("aujourdhui", "2026-09-26")).toBe("2026-09-26");
    expect(echeanceParDefaut("semaine", "2026-09-26")).toBe("2026-09-26");
  });

  it("n'impose aucune date pour 'en_retard' et 'toutes'", () => {
    expect(echeanceParDefaut("en_retard", "2026-09-26")).toBeUndefined();
    expect(echeanceParDefaut("toutes", "2026-09-26")).toBeUndefined();
  });
});

describe("messageAvertissementCreation", () => {
  it("ne renvoie rien quand tout a réussi", () => {
    expect(messageAvertissementCreation({ tags: false, images: false })).toBeUndefined();
  });

  it("mentionne les tags seuls", () => {
    expect(messageAvertissementCreation({ tags: true, images: false })).toContain(
      "l'enregistrement des tags a échoué"
    );
  });

  it("mentionne l'image seule (singulier)", () => {
    expect(messageAvertissementCreation({ tags: false, images: true })).toContain("l'envoi de l'image a échoué");
  });

  it("mentionne les images au plurel quand plusieursImages", () => {
    expect(messageAvertissementCreation({ tags: false, images: true, plusieursImages: true })).toContain(
      "l'envoi des images a échoué"
    );
  });

  it("mentionne tags ET images ensemble", () => {
    const message = messageAvertissementCreation({ tags: true, images: true });
    expect(message).toContain("l'enregistrement des tags");
    expect(message).toContain("l'envoi de l'image");
    expect(message).toContain("ont échoué");
  });
});

describe("messageHorsLigne", () => {
  it("distingue création et édition", () => {
    expect(messageHorsLigne(false)).toContain("n'a pas été enregistrée");
    expect(messageHorsLigne(true)).toContain("n'ont pas été enregistrées");
  });
});

describe("messageEchecServeur", () => {
  it("garde la saisie, et en création invite à vérifier la liste avant de réessayer", () => {
    expect(messageEchecServeur(false)).toContain("Ta saisie est conservée");
    expect(messageEchecServeur(false)).toContain("doublon");
    expect(messageEchecServeur(true)).toContain("Ta saisie est conservée");
    expect(messageEchecServeur(true)).not.toContain("doublon");
  });
});

describe("estErreurDeNavigation", () => {
  it("reconnaît les erreurs de navigation de Next, pas les autres", () => {
    expect(estErreurDeNavigation({ digest: "NEXT_REDIRECT;replace;/taches;307;" })).toBe(true);
    expect(estErreurDeNavigation({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" })).toBe(true);
    expect(estErreurDeNavigation(new Error("An unexpected response was received from the server."))).toBe(false);
    expect(estErreurDeNavigation({ digest: 12345 })).toBe(false);
    expect(estErreurDeNavigation(null)).toBe(false);
    expect(estErreurDeNavigation("NEXT_REDIRECT")).toBe(false);
  });
});

describe("libelleNombreTaches", () => {
  it("0 ou négatif -> 'Aucune tâche'", () => {
    expect(libelleNombreTaches(0)).toBe("Aucune tâche");
    expect(libelleNombreTaches(-1)).toBe("Aucune tâche");
  });

  it("singulier à 1", () => {
    expect(libelleNombreTaches(1)).toBe("1 tâche");
  });

  it("pluriel au-delà de 1", () => {
    expect(libelleNombreTaches(12)).toBe("12 tâches");
  });
});

describe("champsAvancesRenseignes", () => {
  function champs(overrides: Partial<ChampsAvancesTache> = {}): ChampsAvancesTache {
    return {
      heure: null,
      heure_fin: null,
      rappel_minutes: null,
      notes: null,
      programme_jour: false,
      priorite: "aucune",
      toute_la_journee: false,
      recurrence_frequence: null,
      recurrence_fin: null,
      images: [],
      tags: [],
      ...overrides,
    };
  }

  it("aucun champ renseigné -> false", () => {
    expect(champsAvancesRenseignes(champs())).toBe(false);
  });

  it("une heure renseignée -> true", () => {
    expect(champsAvancesRenseignes(champs({ heure: "09:00" }))).toBe(true);
  });

  it("des notes uniquement composées d'espaces ne comptent pas", () => {
    expect(champsAvancesRenseignes(champs({ notes: "   " }))).toBe(false);
  });

  it("des notes avec du contenu comptent", () => {
    expect(champsAvancesRenseignes(champs({ notes: "Ne pas oublier" }))).toBe(true);
  });

  it("une priorité différente de 'aucune' compte", () => {
    expect(champsAvancesRenseignes(champs({ priorite: "haute" }))).toBe(true);
  });

  it("des images ou des tags comptent", () => {
    expect(champsAvancesRenseignes(champs({ images: ["img1"] }))).toBe(true);
    expect(champsAvancesRenseignes(champs({ tags: ["urgent"] }))).toBe(true);
  });

  it("une récurrence renseignée compte", () => {
    expect(champsAvancesRenseignes(champs({ recurrence_frequence: "mensuel" }))).toBe(true);
  });
});

describe("cochageDejaApplique", () => {
  const recurrente = { echeance: "2026-09-30", recurrence_frequence: "quotidien", recurrence_fin: null } as const;

  it("ne garde rien sans échéance observée (ancienne action en file)", () => {
    expect(cochageDejaApplique(recurrente, true, undefined)).toBe(false);
  });

  it("laisse passer la coche quand l'échéance vue est celle du serveur", () => {
    expect(cochageDejaApplique(recurrente, true, "2026-09-30")).toBe(false);
  });

  it("bloque une coche périmée : l'occurrence a déjà été avancée", () => {
    expect(cochageDejaApplique({ ...recurrente, echeance: "2026-10-01" }, true, "2026-09-30")).toBe(true);
  });

  it("compare aussi une échéance absente", () => {
    expect(cochageDejaApplique({ ...recurrente, echeance: null }, true, null)).toBe(false);
    expect(cochageDejaApplique({ ...recurrente, echeance: "2026-10-01" }, true, null)).toBe(true);
  });

  it("ne garde jamais un décochage ni une tâche non récurrente", () => {
    expect(cochageDejaApplique({ ...recurrente, echeance: "2026-10-01" }, false, "2026-09-30")).toBe(false);
    expect(
      cochageDejaApplique(
        { echeance: "2026-10-01", recurrence_frequence: null, recurrence_fin: null },
        true,
        "2026-09-30"
      )
    ).toBe(false);
  });
});

describe("etatListeTaches / actualisationEchouee", () => {
  it("affiche le chargement tant que la première requête n'a rien rendu", () => {
    expect(etatListeTaches({ isLoading: true, isError: false, aDesDonnees: false })).toBe("chargement");
  });

  it("n'affiche l'erreur que s'il n'y a aucune donnée à montrer", () => {
    expect(etatListeTaches({ isLoading: false, isError: true, aDesDonnees: false })).toBe("erreur");
  });

  it("garde la liste quand une actualisation échoue alors que le cache est rempli", () => {
    const requete = { isLoading: false, isError: true, aDesDonnees: true };
    expect(etatListeTaches(requete)).toBe("liste");
    expect(actualisationEchouee(requete)).toBe(true);
  });

  it("ne signale rien quand tout va bien", () => {
    const requete = { isLoading: false, isError: false, aDesDonnees: true };
    expect(etatListeTaches(requete)).toBe("liste");
    expect(actualisationEchouee(requete)).toBe(false);
  });
});

describe("libelleDuree / parseDureeMinutes", () => {
  it("formate les durées courtes et longues", () => {
    expect(libelleDuree(15)).toBe("15 min");
    expect(libelleDuree(60)).toBe("1 h");
    expect(libelleDuree(90)).toBe("1 h 30");
    expect(libelleDuree(125)).toBe("2 h 05");
  });

  it("n'accepte que des entiers entre 1 et 1440", () => {
    expect(parseDureeMinutes("")).toBeNull();
    expect(parseDureeMinutes("0")).toBeNull();
    expect(parseDureeMinutes("1.5")).toBeNull();
    expect(parseDureeMinutes("abc")).toBeNull();
    expect(parseDureeMinutes("1441")).toBeNull();
    expect(parseDureeMinutes(" 45 ")).toBe(45);
    expect(parseDureeMinutes("1440")).toBe(1440);
  });
});

describe("trierTaches / filtrerParPriorite", () => {
  const t = (id: string, priorite: "aucune" | "basse" | "moyenne" | "haute", echeance: string | null) => ({
    id,
    priorite,
    echeance,
  });
  const taches = [
    t("a", "basse", "2026-10-05"),
    t("b", "haute", null),
    t("c", "haute", "2026-10-09"),
    t("d", "aucune", "2026-10-04"),
    t("e", "moyenne", "2026-10-04"),
  ];

  it("manuel conserve l'ordre reçu sans muter l'entrée", () => {
    expect(trierTaches(taches, "manuel").map((x) => x.id)).toEqual(["a", "b", "c", "d", "e"]);
    expect(taches.map((x) => x.id)).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("priorite : haute d'abord, puis échéance, sans date en dernier", () => {
    expect(trierTaches(taches, "priorite").map((x) => x.id)).toEqual(["c", "b", "e", "a", "d"]);
  });

  it("echeance : date croissante puis priorité, sans date en dernier", () => {
    expect(trierTaches(taches, "echeance").map((x) => x.id)).toEqual(["e", "d", "a", "c", "b"]);
  });

  it("filtre par priorité, ensemble vide = tout", () => {
    expect(filtrerParPriorite(taches, new Set()).length).toBe(5);
    expect(filtrerParPriorite(taches, new Set(["haute"] as const)).map((x) => x.id)).toEqual(["b", "c"]);
  });
});

describe("dateReport", () => {
  it("aujourd'hui et demain", () => {
    expect(dateReport("aujourdhui", "2026-10-04")).toBe("2026-10-04");
    expect(dateReport("demain", "2026-10-31")).toBe("2026-11-01");
  });

  it("semaine prochaine = lundi suivant, même un lundi", () => {
    // 2026-10-04 est un dimanche, 2026-10-05 un lundi.
    expect(dateReport("semaine_prochaine", "2026-10-04")).toBe("2026-10-05");
    expect(dateReport("semaine_prochaine", "2026-10-05")).toBe("2026-10-12");
    expect(dateReport("semaine_prochaine", "2026-10-10")).toBe("2026-10-12");
  });
});

import { nomListeDejaPris } from "./compute";

describe("nomListeDejaPris", () => {
  const listes = [
    { id: "a", nom: "Général" },
    { id: "b", nom: "Maison" },
  ];

  it("détecte un nom déjà pris, sans tenir compte de la casse ni des espaces", () => {
    expect(nomListeDejaPris(listes, " maison ")).toBe(true);
    expect(nomListeDejaPris(listes, "GÉNÉRAL")).toBe(true);
    expect(nomListeDejaPris(listes, "Travail")).toBe(false);
  });

  it("ignore la liste renommée elle-même", () => {
    expect(nomListeDejaPris(listes, "maison", "b")).toBe(false);
    expect(nomListeDejaPris(listes, "Général", "b")).toBe(true);
  });
});
