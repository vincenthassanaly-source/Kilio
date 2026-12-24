import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { enregistrerEntreeHabitude } from "@/app/actions/habitudes";
import { enqueueAction } from "@/lib/offline/queue";
import { queryKeys } from "@/lib/query/keys";
import { DashboardHabitItem } from "./DashboardHabitItem";

vi.mock("@/lib/offline/queue", () => ({
  enqueueAction: vi.fn().mockResolvedValue(undefined),
  isNetworkError: () => true,
}));
vi.mock("@/app/actions/habitudes", () => ({ enregistrerEntreeHabitude: vi.fn(), supprimerHabitude: vi.fn() }));

afterEach(() => cleanup());

const base = {
  id: "h1",
  nom: "Eau",
  icone: null,
  unite: "verres",
  valeur_cible: 8,
  frequence_hebdo: null,
  streak: 0,
  faitsCetteSemaine: 0,
  entreeDuJour: { id: "e", habitude_id: "h1", date: "2026-11-23", valeur: 3, created_at: "" },
};

function rendre(habitude: object) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DashboardHabitItem habitude={habitude as never} date="2026-11-23" />
    </QueryClientProvider>
  );
}

describe("DashboardHabitItem", () => {
  it("habitude chiffrée : lien vers Habitudes (pas de +1), valeur du jour affichée", () => {
    rendre({ ...base, type: "quantifiee" });
    const lien = screen.getByRole("link", { name: /Eau : 3 \/ 8 verres/ });
    expect(lien.getAttribute("href")).toBe("/habitudes");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("habitude à cocher : bouton à bascule", () => {
    rendre({ ...base, type: "boolean", entreeDuJour: null });
    expect(screen.getByRole("button", { name: /Eau/ }).getAttribute("aria-pressed")).toBe("false");
  });

  it("coche partie en file : pas de relecture du serveur, qui rendrait l'ancien état", async () => {
    vi.mocked(enregistrerEntreeHabitude).mockRejectedValue(new TypeError("Failed to fetch"));
    const client = new QueryClient();
    const habitude = { ...base, type: "boolean", entreeDuJour: null };
    client.setQueryData(queryKeys.habitudes("2026-11-23"), [habitude]);
    render(
      <QueryClientProvider client={client}>
        <DashboardHabitItem habitude={habitude as never} date="2026-11-23" />
      </QueryClientProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: /Eau/ }));
    await waitFor(() => expect(enqueueAction).toHaveBeenCalled());
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(client.getQueryState(queryKeys.habitudes("2026-11-23"))!.isInvalidated).toBe(false);
  });

  it("second tap pendant l'envoi : pris en compte, dans l'ordre", async () => {
    let finir!: () => void;
    vi.mocked(enregistrerEntreeHabitude).mockReset();
    vi.mocked(enregistrerEntreeHabitude)
      .mockReturnValueOnce(new Promise<void>((r) => (finir = r)) as never)
      .mockResolvedValue(undefined as never);
    const client = new QueryClient();
    const cle = queryKeys.habitudes("2026-11-23");
    client.setQueryData(cle, [{ ...base, type: "boolean", entreeDuJour: null }]);
    function Tuile() {
      const { data } = useQuery<never[]>({ queryKey: cle, queryFn: () => new Promise<never[]>(() => {}), staleTime: Infinity });
      return <DashboardHabitItem habitude={data![0]} date="2026-11-23" />;
    }
    render(
      <QueryClientProvider client={client}>
        <Tuile />
      </QueryClientProvider>
    );
    const bouton = screen.getByRole("button", { name: /Eau/ });
    fireEvent.click(bouton);
    await waitFor(() => expect(bouton.getAttribute("aria-pressed")).toBe("true"));
    fireEvent.click(bouton);
    await waitFor(() => expect(bouton.getAttribute("aria-pressed")).toBe("false"));
    expect(enregistrerEntreeHabitude).toHaveBeenCalledTimes(1);
    await act(async () => finir());
    await waitFor(() => expect(enregistrerEntreeHabitude).toHaveBeenLastCalledWith("h1", "2026-11-23", 0));
    expect(bouton.getAttribute("aria-pressed")).toBe("false");
  });
});
