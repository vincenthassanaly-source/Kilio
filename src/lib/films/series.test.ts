import { describe, expect, it } from "vitest";
import { construirePromptHumeur, criteresHumeur, lireReponseHumeur } from "./humeur";
import { parseFiche, parseFilm, ficheVersListe } from "./parse";
import { TITRES_SECTIONS, criteresSuggestion } from "./suggestions";
import { criteresDecouverte } from "./tmdb";
import { FILTRES_VIDES, dureesMax, estMedia, metaFilm, nettoyerFiltres } from "./types";

describe("séries : lecture TMDB", () => {
  it("lit le titre et l'année d'une série (name / first_air_date)", () => {
    const s = parseFilm({ id: 1396, name: "Breaking Bad", first_air_date: "2008-01-20", poster_path: "/b.jpg", vote_average: 8.9, genre_ids: [18] });
    expect(s).toMatchObject({ id: 1396, titre: "Breaking Bad", annee: 2008, affiche: "/b.jpg" });
  });

  it("lit la fiche d'une série : durée d'épisode, saisons, date de première diffusion", () => {
    const f = parseFiche(
      { id: 1, name: "S", first_air_date: "2020-05-01", episode_run_time: [40, 50], number_of_seasons: 3, genres: [{ id: 18, name: "Drame" }], "watch/providers": { results: { FR: { flatrate: [{ provider_id: 8, provider_name: "Netflix" }] } } } },
      "serie"
    );
    expect(f).toMatchObject({ dureeMin: 45, saisons: 3, dateSortie: "2020-05-01", genres: ["Drame"] });
    expect(f?.dispo?.abonnement.map((p) => p.nom)).toEqual(["Netflix"]);
  });

  it("se rabat sur la durée du dernier épisode quand la liste est vide", () => {
    const f = parseFiche({ id: 1, name: "S", episode_run_time: [], last_episode_to_air: { runtime: 52 } }, "serie");
    expect(f?.dureeMin).toBe(52);
  });

  it("une fiche de film n'a pas de saisons, et la liste n'expose pas ce champ", () => {
    const f = parseFiche({ id: 2, title: "F", runtime: 100, number_of_seasons: 4 });
    expect(f?.saisons).toBeNull();
    expect(f && "saisons" in ficheVersListe(f)).toBe(false);
  });
});

describe("séries : filtres et affichage", () => {
  it("reconnaît les types", () => {
    expect(estMedia("film") && estMedia("serie")).toBe(true);
    expect(estMedia("anime")).toBe(false);
  });

  it("la durée max d'une série est une durée d'épisode", () => {
    expect(dureesMax("serie")).toEqual([30, 45, 60]);
    expect(nettoyerFiltres({ dureeMax: 45 }, "serie").dureeMax).toBe(45);
    expect(nettoyerFiltres({ dureeMax: 120 }, "serie").dureeMax).toBeNull();
    expect(nettoyerFiltres({ dureeMax: 45 }, "film").dureeMax).toBeNull();
    expect(nettoyerFiltres({ dureeMax: 120 }).dureeMax).toBe(120);
  });

  it("affiche les saisons dans la ligne de méta", () => {
    expect(metaFilm({ annee: 2019, saisons: 2, dureeMin: 45, note: 8.1 })).toBe("2019 · 2 saisons · 45 min · 8,1/10");
    expect(metaFilm({ annee: 2019, saisons: 1, dureeMin: null, note: null })).toBe("2019 · 1 saison");
    expect(metaFilm({ annee: 2019, dureeMin: 112, note: 7.4 })).toBe("2019 · 1 h 52 · 7,4/10");
  });
});

describe("séries : critères de découverte", () => {
  const filtres = { ...FILTRES_VIDES, decennie: "2010" as const, dureeMax: 45 };

  it("utilise la date de première diffusion pour une série, la date de sortie pour un film", () => {
    const serie = new URLSearchParams(criteresDecouverte(filtres, [], "serie"));
    expect(serie.get("first_air_date.gte")).toBe("2010-01-01");
    expect(serie.get("primary_release_date.gte")).toBeNull();
    expect(serie.get("with_runtime.lte")).toBe("45");
    const film = new URLSearchParams(criteresDecouverte(filtres, []));
    expect(film.get("primary_release_date.gte")).toBe("2010-01-01");
    expect(film.get("first_air_date.gte")).toBeNull();
  });

  it("les sorties récentes d'une série filtrent sur la première diffusion", () => {
    const p = new URLSearchParams(criteresSuggestion("recents", [8, 337], new Date("2026-11-28T10:00:00Z"), "serie"));
    expect(p.get("first_air_date.gte")).toBe("2025-11-01");
    expect(p.get("with_watch_providers")).toBe("8|337");
    expect(TITRES_SECTIONS.serie.populaires).toContain("Séries");
  });

  it("l'humeur d'une série cible la première diffusion", () => {
    const c = { genres: [18], decennie: "2000" as const, noteMin: null, dureeMax: 45, tri: "popularite" as const };
    const p = new URLSearchParams(criteresHumeur(c, [], "serie"));
    expect(p.get("first_air_date.gte")).toBe("2000-01-01");
    expect(p.get("with_runtime.lte")).toBe("45");
  });
});

describe("séries : humeur", () => {
  it("le prompt parle de séries et de durée d'épisode", () => {
    const prompt = construirePromptHumeur("une série drôle", [{ id: 35, nom: "Comédie" }], "serie");
    expect(prompt).toContain("une série");
    expect(prompt).toContain("ÉPISODE");
  });

  it("borne la durée d'un épisode à 15–120 min", () => {
    const valides = new Set([35]);
    expect(lireReponseHumeur({ genres: [35], dureeMax: 40, tri: "popularite" }, valides, "serie")?.dureeMax).toBe(40);
    expect(lireReponseHumeur({ genres: [35], dureeMax: 180, tri: "popularite" }, valides, "serie")?.dureeMax).toBeNull();
    expect(lireReponseHumeur({ genres: [35], dureeMax: 40, tri: "popularite" }, valides, "film")?.dureeMax).toBeNull();
  });
});
