import { Activity } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PharmaSnapshot } from "@/lib/pharmacie/types";

const noterCarte = vi.fn().mockResolvedValue(undefined);
vi.mock("@/app/actions/pharmacie", () => ({
  noterCarte: (...args: unknown[]) => noterCarte(...args),
  modifierNotion: vi.fn(),
  supprimerNotion: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/pharmacie/revision",
}));
const enqueueAction = vi.fn().mockResolvedValue(undefined);
const deposerAvantDepart = vi.fn();
vi.mock("@/lib/offline/queue", () => ({
  enqueueAction: (...args: unknown[]) => enqueueAction(...args),
  deposerAvantDepart: (...args: unknown[]) => deposerAvantDepart(...args),
}));

const toasts: { text: string; onAction: () => void }[] = [];
vi.mock("@/components/toast/toast-store", () => ({
  showActionToast: (text: string, { onAction }: { onAction: () => void }) => {
    toasts.push({ text, onAction });
    return toasts.length;
  },
  showErrorToast: vi.fn(),
  showToast: vi.fn(),
  dismissToast: vi.fn(),
}));

let snapshot: PharmaSnapshot;
vi.mock("@/lib/pharmacie/useSnapshotPharmacie", () => ({
  useSnapshotPharmacie: () => ({ data: snapshot, isLoading: false, isError: false, refetch: vi.fn() }),
  modifierSnapshot: vi.fn(),
}));

import { masquerElement, reafficherElement } from "@/lib/actions/elementsMasques";
import { notesRetenues } from "@/lib/pharmacie/notesLocales";
import { RevisionView } from "./RevisionView";

function carte(id: string, question: string) {
  return {
    id,
    notion_id: "n1",
    molecule_id: null,
    question,
    reponse: `Réponse ${id}`,
    echeance: "2026-01-01T00:00:00.000Z",
    intervalle_jours: 0,
    facilite: 2.5,
    repetitions: 0,
    dernier_passage: null,
  };
}

function rendre() {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <RevisionView />
    </QueryClientProvider>,
  );
}

describe("RevisionView", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    toasts.length = 0;
    noterCarte.mockClear();
    enqueueAction.mockClear();
    snapshot = {
      matieres: [],
      chapitres: [],
      notions: [{ id: "n1", chapitre_id: "c1", titre: "Glycémie", contenu: "x", tags: [] }],
      cartes: [carte("a", "Question A"), carte("b", "Question B")],
      genereLe: "2026-11-23T00:00:00.000Z",
    } as unknown as PharmaSnapshot;
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("« Annuler » ramène la carte précédente sans rien envoyer au serveur", () => {
    rendre();
    expect(screen.getByText("Question A")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Voir la réponse" }));
    fireEvent.click(screen.getByRole("button", { name: /^Bien/ }));
    expect(screen.getByText("Question B")).toBeInTheDocument();
    expect(toasts.at(-1)?.text).toBe("Carte notée « Bien »");

    act(() => toasts.at(-1)!.onAction());
    expect(screen.getByText("Question A")).toBeInTheDocument();
    // Réponse de nouveau affichée : on peut noter autrement.
    expect(screen.getByText("Réponse a")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(10_000));
    expect(noterCarte).not.toHaveBeenCalled();
  });

  it("envoie la note à la fin du délai d'annulation", () => {
    rendre();
    fireEvent.click(screen.getByRole("button", { name: "Voir la réponse" }));
    fireEvent.click(screen.getByRole("button", { name: /^Facile/ }));
    expect(noterCarte).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(6000));
    expect(noterCarte).toHaveBeenCalledWith("a", "facile", expect.any(String));
  });

  it("garde le focus clavier quand « Voir la réponse » et les notes se remplacent", () => {
    rendre();
    const voir = screen.getByRole("button", { name: "Voir la réponse" });
    voir.focus();
    fireEvent.click(voir);
    const aRevoir = screen.getByRole("button", { name: /^À revoir/ });
    expect(aRevoir).toHaveFocus();
    fireEvent.click(aRevoir);
    expect(screen.getByRole("button", { name: "Voir la réponse" })).toHaveFocus();
  });

  it("ne déplace pas le focus après un tap (bouton non focalisé)", () => {
    rendre();
    fireEvent.click(screen.getByRole("button", { name: "Voir la réponse" }));
    expect(document.body).toHaveFocus();
  });

  it("affiche un lien « Modifier la notion » et une seule progression", () => {
    rendre();
    expect(screen.getByRole("button", { name: "Modifier la notion Glycémie" })).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Progression de la séance" })).toHaveAttribute("aria-valuenow", "0");
    expect(screen.queryByText(/restante/)).not.toBeInTheDocument();
  });

  const noter = (nom: RegExp) => {
    fireEvent.click(screen.getByRole("button", { name: "Voir la réponse" }));
    fireEvent.click(screen.getByRole("button", { name: nom }));
  };

  it("passe à la carte suivante, réponse cachée, quand la notion de la carte est supprimée", () => {
    snapshot.cartes[1] = { ...snapshot.cartes[1], notion_id: "n2" };
    rendre();
    fireEvent.click(screen.getByRole("button", { name: "Voir la réponse" }));
    act(() => masquerElement("pharma-notion", "n1"));
    expect(screen.queryByText(/Séance terminée/)).not.toBeInTheDocument();
    expect(screen.getByText("Question B")).toBeInTheDocument();
    expect(screen.queryByText("Réponse b")).not.toBeInTheDocument();
    act(() => reafficherElement("pharma-notion", "n1"));
  });

  it("ignore le second tap d'un double tap sur « Voir la réponse »", () => {
    rendre();
    fireEvent.click(screen.getByRole("button", { name: "Voir la réponse" }), { detail: 1 });
    fireEvent.click(screen.getByRole("button", { name: /^Bien/ }), { detail: 2 });
    expect(screen.getByText("Question A")).toBeInTheDocument();
    expect(screen.getByText("Réponse a")).toBeInTheDocument();
  });

  it("dépose la note en local si la page est rechargée pendant le délai d'annulation", () => {
    rendre();
    noter(/^Bien/);
    act(() => void window.dispatchEvent(new Event("pagehide")));
    expect(deposerAvantDepart).toHaveBeenCalledWith("pharmacie", "noterCarte", ["a", "bien", expect.any(String)]);
    expect(noterCarte).not.toHaveBeenCalled();
  });

  it("met la note en file quand un déploiement a changé l'action", async () => {
    noterCarte.mockRejectedValueOnce(Object.assign(new Error("x"), { name: "UnrecognizedActionError" }));
    rendre();
    noter(/^Bien/);
    await act(async () => vi.advanceTimersByTime(6000));
    expect(enqueueAction).toHaveBeenCalledTimes(1);
  });

  it("oublie une note refusée par le serveur : la carte reste à réviser", async () => {
    noterCarte.mockRejectedValueOnce(new Error("refus"));
    rendre();
    noter(/^Bien/);
    const avant = notesRetenues().length;
    await act(async () => vi.advanceTimersByTime(6000));
    expect(enqueueAction).not.toHaveBeenCalled();
    expect(notesRetenues()).toHaveLength(avant - 1);
  });

  it("propose de continuer quand il reste des cartes au-delà de la séance", () => {
    snapshot.cartes = Array.from({ length: 22 }, (_, i) => carte(`k${i}`, `Question ${i}`));
    rendre();
    for (let i = 0; i < 20; i++) {
      snapshot.cartes = snapshot.cartes.map((c) => (c.id === `k${i}` ? { ...c, echeance: "2099-01-01T00:00:00.000Z" } : c));
      noter(/^Bien/);
    }
    expect(screen.getByText(/20 cartes revues\. Encore 2 cartes/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continuer" }));
    expect(screen.getByText("Question 20")).toBeInTheDocument();
  });

  const passee = (id: string) => ({ ...carte(id, `Question ${id}`), echeance: "2099-01-01T00:00:00.000Z" });
  const ecran = (client: QueryClient, visible: boolean) => (
    <QueryClientProvider client={client}>
      <Activity mode={visible ? "visible" : "hidden"}>
        <RevisionView />
      </Activity>
    </QueryClientProvider>
  );
  function toutNoter() {
    while (screen.queryByRole("button", { name: "Voir la réponse" })) {
      fireEvent.click(screen.getByRole("button", { name: "Voir la réponse" }));
      fireEvent.click(screen.getByRole("button", { name: /^Bien/ }));
    }
  }

  it("rouvert après une séance finie, repart avec les cartes dues au lieu de « Séance terminée »", () => {
    const client = new QueryClient();
    const { rerender } = render(ecran(client, true));
    toutNoter();
    expect(screen.getByText("Séance terminée, bien joué.")).toBeInTheDocument();

    rerender(ecran(client, false));
    snapshot = { ...snapshot, cartes: [passee("a"), passee("b"), carte("c", "Question C")] };
    rerender(ecran(client, true));
    expect(screen.getByText("Question C")).toBeInTheDocument();
    expect(screen.queryByText("Séance terminée, bien joué.")).not.toBeInTheDocument();
  });

  it("rouvert en pleine séance, garde la carte en cours", () => {
    const client = new QueryClient();
    const { rerender } = render(ecran(client, true));
    fireEvent.click(screen.getByRole("button", { name: "Voir la réponse" }));
    fireEvent.click(screen.getByRole("button", { name: /^Bien/ }));
    rerender(ecran(client, false));
    rerender(ecran(client, true));
    expect(screen.getByText("Question B")).toBeInTheDocument();
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
  });

  it("commence quand des cartes dues arrivent après l'ouverture de l'écran", () => {
    const client = new QueryClient();
    snapshot = { ...snapshot, cartes: [passee("a")] };
    const { rerender } = render(ecran(client, true));
    expect(screen.queryByRole("button", { name: "Voir la réponse" })).not.toBeInTheDocument();
    snapshot = { ...snapshot, cartes: [passee("a"), carte("b", "Question B")] };
    rerender(ecran(client, true));
    expect(screen.getByText("Question B")).toBeInTheDocument();
  });

  it("ne compte pas dans « Encore N cartes » celles d'une notion en cours de suppression", () => {
    snapshot = { ...snapshot, cartes: [carte("a", "Question A")] };
    const client = new QueryClient();
    const { rerender } = render(ecran(client, true));
    toutNoter();
    act(() => masquerElement("pharma-notion", "n2"));
    snapshot = { ...snapshot, cartes: [passee("a"), { ...carte("z", "Question Z"), notion_id: "n2" }] };
    rerender(ecran(client, true));
    expect(screen.queryByText(/Encore/)).not.toBeInTheDocument();
    act(() => reafficherElement("pharma-notion", "n2"));
  });
});
