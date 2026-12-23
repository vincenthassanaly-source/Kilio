import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TasksList } from "./TasksList";
import { queryKeys } from "@/lib/query/keys";
import { makeTache } from "@/test/fixtures";

vi.mock("@/app/actions/taches", () => ({
  createSousTache: vi.fn(),
  deleteSousTache: vi.fn(),
  deleteTache: vi.fn(),
  enregistrerOrdreTaches: vi.fn(),
  reordonnerSousTaches: vi.fn(),
  toggleSousTache: vi.fn(),
  setTacheFait: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function monter(onEnterSelect?: (id: string) => void) {
  const tache = makeTache({ id: "t1", titre: "Payer le loyer" });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  client.setQueryData(queryKeys.taches, [tache]);
  render(
    <QueryClientProvider client={client}>
      <TasksList taches={[tache]} listes={[]} tags={[]} onEnterSelect={onEnterSelect} />
    </QueryClientProvider>
  );
  return screen.getByRole("button", { name: /Payer le loyer.*\(modifier\)/ });
}

describe("TaskCard : entrer en sélection (appui long)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it("un appui long tactile entre en sélection et n'ouvre pas l'édition", () => {
    const onEnterSelect = vi.fn();
    const titre = monter(onEnterSelect);

    fireEvent.pointerDown(titre, { pointerType: "touch", isPrimary: true, clientX: 10, clientY: 10 });
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(onEnterSelect).toHaveBeenCalledWith("t1");

    // Le clic qui suit le relâchement est avalé : pas de formulaire d'édition.
    fireEvent.pointerUp(titre, { pointerType: "touch" });
    fireEvent.click(titre);
    expect(screen.queryByText("Annuler")).toBeNull();
  });

  it("un appui bref ou un défilement n'entre pas en sélection", () => {
    const onEnterSelect = vi.fn();
    const titre = monter(onEnterSelect);

    fireEvent.pointerDown(titre, { pointerType: "touch", isPrimary: true, clientX: 10, clientY: 10 });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    fireEvent.pointerUp(titre, { pointerType: "touch" });
    act(() => {
      vi.advanceTimersByTime(500);
    });

    fireEvent.pointerDown(titre, { pointerType: "touch", isPrimary: true, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(titre, { pointerType: "touch", clientX: 10, clientY: 60 });
    act(() => {
      vi.advanceTimersByTime(600);
    });

    expect(onEnterSelect).not.toHaveBeenCalled();
  });

  it("la souris n'a pas d'appui long : le bouton « Sélectionner » de la carte sert de repli", () => {
    const onEnterSelect = vi.fn();
    const titre = monter(onEnterSelect);

    fireEvent.pointerDown(titre, { pointerType: "mouse", isPrimary: true });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(onEnterSelect).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Sélectionner « Payer le loyer »/ }));
    expect(onEnterSelect).toHaveBeenCalledWith("t1");
  });

  it("un appui long dans le champ d'ajout de sous-tâche (coller) n'entre pas en sélection", () => {
    const onEnterSelect = vi.fn();
    const sous = { id: "s1", tache_id: "t1", titre: "Chargeur", fait: false, termine_le: null, ordre: 0, created_at: "" };
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TasksList
          taches={[makeTache({ id: "t1", titre: "Valise", sous_taches: [sous] })]}
          listes={[]}
          tags={[]}
          onEnterSelect={onEnterSelect}
        />
      </QueryClientProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: /^Sous-tâches :/ }));
    fireEvent.pointerDown(screen.getByLabelText("Nouvelle sous-tâche"), { pointerType: "touch", isPrimary: true, clientX: 10, clientY: 10 });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(onEnterSelect).not.toHaveBeenCalled();
  });

  it("sans onEnterSelect (Agenda), aucun geste ni bouton de sélection", () => {
    monter(undefined);
    expect(screen.queryByRole("button", { name: /Sélectionner «/ })).toBeNull();
  });

  it("le relâchement ne décoche pas la carte que l'appui long vient de choisir", () => {
    const tache = makeTache({ id: "t1", titre: "Payer le loyer" });
    const onToggleSelect = vi.fn();
    function Ecran() {
      const [choisie, setChoisie] = useState(false);
      return (
        <TasksList
          taches={[tache]}
          listes={[]}
          tags={[]}
          selectionMode={choisie}
          selectionIds={new Set(choisie ? ["t1"] : [])}
          onToggleSelect={onToggleSelect}
          onEnterSelect={() => setChoisie(true)}
        />
      );
    }
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <Ecran />
      </QueryClientProvider>
    );
    fireEvent.pointerDown(screen.getByText("Payer le loyer"), { pointerType: "touch", isPrimary: true, clientX: 10, clientY: 10 });
    act(() => {
      vi.advanceTimersByTime(500);
    });
    const titre = screen.getByText("Payer le loyer");
    fireEvent.pointerUp(titre, { pointerType: "touch" });
    fireEvent.click(titre);
    expect(onToggleSelect).not.toHaveBeenCalled();

    // Le tap suivant, lui, bascule la carte.
    fireEvent.pointerDown(titre, { pointerType: "touch", isPrimary: true, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(titre, { pointerType: "touch" });
    fireEvent.click(titre);
    expect(onToggleSelect).toHaveBeenCalledWith("t1");
  });
});
