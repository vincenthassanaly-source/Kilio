import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { addDays, startOfToday } from "date-fns";
import { toISODate } from "@/lib/date/iso";
import type { Evenement } from "@/app/actions/evenements";
import { ListView } from "./ListView";
import { makeTache } from "@/test/fixtures";

vi.mock("../taches/TaskCard", () => ({ TaskCard: () => null }));

afterEach(cleanup);

function evenement(date: string): Evenement {
  return {
    id: `e-${date}`,
    titre: "Dentiste",
    date,
    heure: "09:00",
    heure_fin: "10:00",
    toute_la_journee: false,
  } as unknown as Evenement;
}

const aujourdhui = toISODate(startOfToday());
const demain = toISODate(addDays(startOfToday(), 1));

function rendre(evenements: Evenement[]) {
  render(<ListView taches={[]} evenements={evenements} listes={[]} tags={[]} />);
}

describe("ListView : point de départ « Aujourd'hui »", () => {
  it("annonce « Rien de prévu pour l'instant » quand la liste est vide", () => {
    rendre([]);
    expect(screen.getByText(/Rien de prévu pour l'instant/)).toBeTruthy();
  });

  it("commence par « Aujourd'hui » même quand rien n'y est prévu", () => {
    rendre([evenement(demain)]);
    const titres = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent ?? "");
    expect(titres[0]).toMatch(/^Aujourd'hui · /);
    expect(screen.getByText("Rien de prévu.")).toBeTruthy();
    expect(titres).toHaveLength(2);
  });

  it("ne répète pas l'ancrage quand aujourd'hui a déjà quelque chose", () => {
    rendre([evenement(aujourdhui), evenement(demain)]);
    const titres = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent ?? "");
    expect(titres.filter((t) => t.startsWith("Aujourd'hui"))).toHaveLength(1);
    expect(screen.queryByText("Rien de prévu.")).toBeNull();
  });
});

describe("ListView : événements en chargement", () => {
  it("affiche un état de chargement au lieu de « Rien de prévu » tant que les événements arrivent", () => {
    render(<ListView taches={[]} evenements={[]} listes={[]} tags={[]} evenementsEnChargement />);
    expect(screen.queryByText(/Rien de prévu/)).toBeNull();
    expect(screen.getByRole("status", { name: "Chargement des événements" })).toBeTruthy();
  });
});

describe("ListView : nom accessible d'un événement", () => {
  it("commence par le texte visible (plage puis titre)", () => {
    rendre([evenement(aujourdhui)]);
    const bouton = screen.getByRole("button", { name: /^09:00 – 10:00 Dentiste/ });
    expect(bouton.getAttribute("aria-label")).toBe("09:00 – 10:00 Dentiste, événement. Modifier");
  });
});

describe("ListView : événements indisponibles (échec ou hors ligne)", () => {
  it("n'affirme pas que rien n'est prévu", () => {
    render(<ListView taches={[]} evenements={[]} listes={[]} tags={[]} evenementsFiables={false} />);
    expect(screen.queryByText(/Rien de prévu/)).toBeNull();
    expect(screen.getByText("Aucune tâche aujourd'hui.")).toBeTruthy();
  });
});

describe("ListView : jours passés", () => {
  it("annonce les tâches en retard repliées", () => {
    const hier = toISODate(addDays(startOfToday(), -1));
    render(
      <ListView
        taches={[makeTache({ id: "a", echeance: hier }), makeTache({ id: "b", echeance: hier, fait: true })]}
        evenements={[evenement(hier)]}
        listes={[]}
        tags={[]}
      />
    );
    expect(screen.getByRole("button", { name: /Jours passés \(1\)\s*1 tâche en retard/ })).toBeTruthy();
  });
});
