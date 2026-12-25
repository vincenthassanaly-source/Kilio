import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fail, ok } from "@/lib/actions/result";
import { MISSIONS } from "@/lib/officine/missions/definitions";
import { progression, type PartieDeMission } from "@/lib/officine/missions/progression";

const demarrerMission = vi.hoisted(() => vi.fn());
const push = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/officine", () => ({ demarrerMission }));
vi.mock("@/lib/actions/runAction", () => ({ runAction: async (action: () => Promise<unknown>) => action() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...reste }: { href: string; children: React.ReactNode }) => <a href={href} {...reste}>{children}</a> }));

import { Missions } from "./Missions";

const partie = (mission: string, issue?: "reussie" | "ratee", semaine = 8): PartieDeMission => ({ id: `${mission}-1`, semaine, majLe: "2027-01-01", mission: { id: mission, issue } });
const afficher = (parties: PartieDeMission[]) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Missions etats={progression(parties)} />
    </QueryClientProvider>,
  );
const lignes = () => within(screen.getByRole("list")).getAllByRole("listitem");

beforeEach(() => {
  demarrerMission.mockReset();
  push.mockReset();
});
afterEach(cleanup);

describe("Missions", () => {
  it("première visite : la mission 1 en grand, les six en liste, et rien d'actionnable tant que ce n'est pas débloqué", () => {
    afficher([]);
    expect(screen.getByRole("heading", { level: 2, name: "Mission 1 : Vendre plus, gagner moins" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Commencer" })).toBeInTheDocument();
    expect(lignes().map((l) => /(Réussie|À faire|Verrouillée)$/.exec(l.textContent ?? "")?.[1])).toEqual([
      "À faire",
      "Verrouillée",
      "Verrouillée",
      "Verrouillée",
      "Verrouillée",
      "Verrouillée",
    ]);
    for (const l of lignes().slice(1)) {
      expect(within(l).queryByRole("button")).toBeNull();
      expect(within(l).queryByRole("link")).toBeNull();
    }
  });

  it("commence une mission une seule fois malgré un double tap, et y mène", async () => {
    let terminer: (r: unknown) => void = () => {};
    demarrerMission.mockReturnValue(new Promise((resolve) => (terminer = resolve)));
    afficher([]);
    await userEvent.dblClick(screen.getByRole("button", { name: "Commencer" }));
    expect(demarrerMission).toHaveBeenCalledTimes(1);
    expect(demarrerMission).toHaveBeenCalledWith("marge", false);
    expect(screen.getByRole("button", { name: "Ouverture…" })).toHaveAttribute("aria-busy", "true");
    terminer(ok({ id: "neuve" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/officine/neuve"));
  });

  it("reste sur place et rend la main si l'ouverture échoue", async () => {
    demarrerMission.mockResolvedValue(fail("Impossible d'ouvrir la mission. Réessaie."));
    afficher([]);
    await userEvent.click(screen.getByRole("button", { name: "Commencer" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Commencer" })).toHaveAttribute("aria-disabled", "false"));
    expect(push).not.toHaveBeenCalled();
  });

  it("reprend une mission en cours, et propose de réessayer une mission ratée", () => {
    const { unmount } = afficher([partie("marge", undefined, 3)]);
    expect(screen.getByRole("button", { name: "Reprendre à la semaine 3" })).toBeInTheDocument();
    expect(lignes()[0]).toHaveTextContent("Semaine 3 sur 8");
    unmount();
    // Ouverte puis quittée avant de jouer : rien à reprendre.
    const neuve = afficher([partie("marge", undefined, 0)]);
    expect(screen.getByRole("button", { name: "Commencer" })).toBeInTheDocument();
    expect(lignes()[0]).toHaveTextContent("À faire");
    neuve.unmount();
    afficher([partie("marge", "ratee")]);
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeInTheDocument();
  });

  it("une mission réussie mène à son bilan, et la suivante passe en grand", () => {
    afficher([partie("marge", "reussie")]);
    expect(within(lignes()[0]).getByRole("link", { name: /Vendre plus, gagner moins.*Réussie/ })).toHaveAttribute("href", "/officine/marge-1");
    expect(screen.getByRole("heading", { name: /^Mission 2 : / })).toBeInTheDocument();
  });

  it("toutes réussies : le dit, sans mission factice", () => {
    afficher(MISSIONS.map((m) => partie(m.id, "reussie")));
    expect(screen.getByRole("heading", { name: "Les 6 missions sont réussies" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Commencer" })).not.toBeInTheDocument();
    expect(screen.queryByText(/bientôt/)).not.toBeInTheDocument();
  });
});
