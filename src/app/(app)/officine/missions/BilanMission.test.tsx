import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PartieDetail } from "@/lib/officine/dto";
import { trouverMission } from "@/lib/officine/missions/definitions";
import { evaluerMission, projeterMission } from "@/lib/officine/missions/evaluation";
import { preparerMission } from "@/lib/officine/missions/scenario";
import type { Decisions } from "@/lib/officine/moteur/etat";
import { simulerSemaines } from "@/lib/officine/moteur/semaine";
import { BilanMission } from "./BilanMission";
import { ObjectifMission } from "./ObjectifMission";

afterEach(cleanup);

/** Mission jouée par le vrai moteur, telle que le serveur la rend. */
function jouee(id: string, choix: Partial<Decisions>, semaines: number) {
  const mission = trouverMission(id)!;
  const depart = preparerMission(mission).etat;
  const { etat, rapports } = simulerSemaines({ ...depart, decisions: { ...depart.decisions, ...choix } }, semaines);
  const historique = rapports.map((r, i) => ({ ...r, semaine: i + 1 }));
  const detail = {
    partie: { id: "p1", nom: "Mission", typologie: "urbain", semaine: semaines, dateDebut: "2027-02-01", dateJeu: "2027-02-01", parentId: null, majLe: "" },
    etat,
    dernierRapport: rapports.at(-1) ?? null,
    historique,
  } as PartieDetail;
  return { mission, detail, avancement: evaluerMission(mission, historique), projection: projeterMission(mission, historique, etat) };
}
const bilan = (...args: Parameters<typeof jouee>) => {
  const { mission, detail, avancement } = jouee(...args);
  return { mission, detail, avancement };
};
/** Texte sans les espaces insécables. */
const texte = (el: HTMLElement) => (el.textContent ?? "").replace(/\s/g, " ");

describe("BilanMission", () => {
  it("réussie : verdict, effet des choix en euros, courbe comparée et règle à retenir", async () => {
    const onExpliquer = vi.fn();
    const { container } = render(<BilanMission {...bilan("marge", { coefficientPrixNonRemboursable: 1 }, 8)} reussie onExpliquer={onExpliquer} />);
    expect(screen.getByRole("heading", { name: "Mission réussie" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Pour la prochaine fois" })).not.toBeInTheDocument();
    expect(texte(container)).toMatch(/€ de marge en plus, .*€ de ventes en moins\./);
    expect(texte(container)).toContain("Sans rien changer : 90");
    expect(screen.getByRole("img", { name: /Avec tes choix : .* Sans rien changer : .* Objectif : / })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "La règle à retenir" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^Comprendre : / }));
    expect(onExpliquer).toHaveBeenCalledWith({ termeId: "mbg" });
  });

  it("ratée sans rien changer : dit ce qui manquait et donne une piste, sans barres vides", () => {
    const { container } = render(<BilanMission {...bilan("marge", {}, 8)} reussie={false} onExpliquer={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Mission ratée" })).toBeInTheDocument();
    expect(texte(container)).toMatch(/Il manquait \d ?\d{3} €\./);
    expect(texte(container)).toContain("Rien : tes réglages sont restés ceux du départ");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Pour la prochaine fois" })).toBeInTheDocument();
  });

  it("à découvert : nomme la semaine, même si le taux de service était atteint", () => {
    const { container } = render(<BilanMission {...bilan("stock", { joursStockCible: 90 }, 8)} reussie={false} onExpliquer={vi.fn()} />);
    expect(texte(container)).toContain("Ton compte est passé à découvert en semaine 8.");
    expect(texte(container)).not.toContain("Il manquait");
  });
});

describe("ObjectifMission", () => {
  it("au départ : le problème, le but chiffré et le bouton vers les choix, sans faux résultat", async () => {
    const onDecider = vi.fn();
    const { mission, avancement, projection } = jouee("stock", {}, 0);
    const { container } = render(<ObjectifMission mission={mission} avancement={avancement} projection={projection} onDecider={onDecider} />);
    expect(texte(container)).toContain("Il ne reste que 18 jours de stock");
    expect(texte(screen.getByRole("heading"))).toBe("Objectif : 98 % de demandes servies à la semaine 10, sans jamais être à découvert");
    expect(container.querySelector(".text-display")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Faire mes choix" }));
    expect(onDecider).toHaveBeenCalled();
  });

  it("en cours : la valeur, la projection de la marge, et la condition suivie", () => {
    const marge = jouee("marge", {}, 3);
    const { container, unmount } = render(<ObjectifMission mission={marge.mission} avancement={marge.avancement} projection={marge.projection} onDecider={vi.fn()} />);
    expect(texte(container)).toMatch(/Marge gagnée depuis le début\d\d \d{3} €/);
    expect(texte(container)).toContain("Avec tes réglages actuels : environ 90 000 € en semaine 8.");
    expect(texte(container)).not.toContain("Il ne reste que");
    unmount();

    const banque = jouee("tresorerie", { joursStockCible: 15 }, 9);
    const vue = render(<ObjectifMission mission={banque.mission} avancement={banque.avancement} projection={banque.projection} onDecider={vi.fn()} />);
    expect(texte(vue.container)).toMatch(/Au moins 98 % de demandes servies à la fin : 94,\d % aujourd'hui/);
  });
});
