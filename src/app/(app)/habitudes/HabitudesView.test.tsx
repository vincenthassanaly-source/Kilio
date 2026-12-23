import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/app/actions/habitudes", () => ({
  getHabitudesDuJour: vi.fn(),
  getHabitudesArchivees: vi.fn().mockResolvedValue([]),
  getHistoriqueHabitude: vi.fn(),
  enregistrerEntreeHabitude: vi.fn(),
  supprimerHabitude: vi.fn(),
  desarchiverHabitude: vi.fn(),
  creerHabitude: vi.fn(),
  modifierHabitude: vi.fn(),
}));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/rafraichissement", () => ({
  rafraichirQuandJoignable: (rafraichir: () => void) => {
    rafraichir();
    return () => {};
  },
}));
// Dexie a besoin d'IndexedDB, absent de jsdom.
vi.mock("@/lib/offline/queue", async () => ({
  enqueueAction: vi.fn().mockResolvedValue(undefined),
  isNetworkError: (await import("@/lib/network")).isNetworkError,
}));
vi.mock("@/lib/haptics", () => ({ vibrate: vi.fn() }));

import { enregistrerEntreeHabitude, getHabitudesDuJour, getHistoriqueHabitude } from "@/app/actions/habitudes";
import { enqueueAction } from "@/lib/offline/queue";
import { queryKeys } from "@/lib/query/keys";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import { aujourdhuiParis } from "@/lib/date/paris";
import { HabitudesView } from "./HabitudesView";

const today = aujourdhuiParis();
const habitude = (id: string, nom: string, champs: object = {}) =>
  ({
    id, nom, icone: null, type: "boolean", streak: 0, frequence_hebdo: null, faitsCetteSemaine: 0,
    valeur_cible: null, unite: null, entreeDuJour: null, ...champs,
  }) as never;

const eau = (valeur: number | null) =>
  habitude("h-eau", "Eau", {
    type: "quantifiee",
    unite: "verres",
    valeur_cible: 8,
    entreeDuJour: valeur === null ? null : { id: "e", habitude_id: "h-eau", date: today, valeur },
  });

function rendre(jour = today) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <HabitudesView today={jour} />
    </QueryClientProvider>
  );
  return qc;
}

beforeEach(() => {
  vi.mocked(getHistoriqueHabitude).mockResolvedValue([]);
});
afterEach(() => {
  cleanup();
  for (const t of [...getToasts()]) {
    t.action?.onAction();
    dismissToast(t.id);
  }
  vi.clearAllMocks();
});

const onglet = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("HabitudesView", () => {
  it("garde la liste affichée quand une relecture échoue", async () => {
    vi.mocked(getHabitudesDuJour).mockResolvedValueOnce([habitude("h1", "Lire")]);
    const qc = rendre();
    await screen.findByText("Lire");
    vi.mocked(getHabitudesDuJour).mockRejectedValue(new Error("ko"));
    await act(() => qc.invalidateQueries({ queryKey: queryKeys.habitudes(today) }));
    await waitFor(() => expect(qc.getQueryState(queryKeys.habitudes(today))?.status).toBe("error"));
    expect(screen.getByText("Lire")).toBeInTheDocument();
    expect(screen.queryByText("Impossible de charger les habitudes.")).toBeNull();
  });

  it("une habitude qu'on vient d'archiver ne réapparaît pas en changeant d'onglet", async () => {
    vi.mocked(getHabitudesDuJour).mockResolvedValue([habitude("h-archivee", "Lire"), habitude("h2", "Courir")]);
    rendre();
    fireEvent.click(await screen.findByRole("button", { name: "Actions pour « Lire »" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Archiver" }));
    onglet("Archives");
    onglet("Aujourd'hui");
    expect(await screen.findByRole("button", { name: "Courir" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Lire" })).toBeNull();

    act(() => getToasts().find((t) => t.action)!.action!.onAction());
    expect(await screen.findByRole("button", { name: "Lire" })).toBeInTheDocument();
  });

  it("l'état vide s'affiche dès que la dernière habitude est archivée", async () => {
    vi.mocked(getHabitudesDuJour).mockResolvedValue([habitude("h-seule", "Lire")]);
    rendre();
    fireEvent.click(await screen.findByRole("button", { name: "Actions pour « Lire »" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Archiver" }));
    expect(await screen.findByText(/Aucune habitude/)).toBeInTheDocument();
  });

  it("relit l'historique à chaque ouverture, pour y voir la coche faite entre-temps", async () => {
    vi.mocked(getHabitudesDuJour).mockResolvedValue([habitude("h1", "Lire")]);
    const qc = rendre();
    qc.setDefaultOptions({ queries: { retry: false, staleTime: 30_000 } });
    await screen.findByText("Lire");
    onglet("Historique");
    await waitFor(() => expect(getHistoriqueHabitude).toHaveBeenCalledTimes(1));
    onglet("Aujourd'hui");
    onglet("Historique");
    await waitFor(() => expect(getHistoriqueHabitude).toHaveBeenCalledTimes(2));
  });

  it("l'historique s'arrête au mois en cours et annonce les jours à venir comme tels", async () => {
    vi.mocked(getHabitudesDuJour).mockResolvedValue([habitude("h1", "Lire")]);
    rendre();
    await screen.findByText("Lire");
    onglet("Historique");
    const suivant = await screen.findByRole("button", { name: "Mois suivant" });
    expect(suivant).toHaveAttribute("aria-disabled", "true");
    const titre = document.querySelector("[aria-live=polite]")!.textContent;
    fireEvent.click(suivant);
    expect(document.querySelector("[aria-live=polite]")!.textContent).toBe(titre);
    fireEvent.click(screen.getByRole("button", { name: "Mois précédent" }));
    expect(suivant).toHaveAttribute("aria-disabled", "false");
  });
});

describe("Coches rapprochées", () => {
  const etat = (nom: string) => screen.getByRole("button", { name: nom }).getAttribute("aria-pressed");
  const appuyer = (nom: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name: nom })));

  it("une coche en cours d'envoi ne se décoche pas quand une autre se termine", async () => {
    vi.mocked(getHabitudesDuJour).mockResolvedValue([habitude("h1", "Lire"), habitude("h2", "Courir")]);
    const fins: (() => void)[] = [];
    vi.mocked(enregistrerEntreeHabitude).mockImplementation(() => new Promise<void>((r) => void fins.push(r)));
    rendre();
    await screen.findByText("Lire");
    await appuyer("Lire");
    await appuyer("Courir");
    await waitFor(() => expect(fins).toHaveLength(2));
    await act(async () => fins[0]());
    // Pas de relecture : elle rendrait « Courir » pas encore enregistrée.
    expect(getHabitudesDuJour).toHaveBeenCalledTimes(1);
    expect(etat("Courir")).toBe("true");
    await act(async () => fins[1]());
    await waitFor(() => expect(getHabitudesDuJour).toHaveBeenCalledTimes(2));
  });

  it("un second tap pendant l'envoi compte, et part après le premier", async () => {
    vi.mocked(getHabitudesDuJour).mockResolvedValue([habitude("h1", "Lire")]);
    const fins: (() => void)[] = [];
    vi.mocked(enregistrerEntreeHabitude).mockImplementation(() => new Promise<void>((r) => void fins.push(r)));
    rendre();
    await screen.findByText("Lire");
    await appuyer("Lire");
    await waitFor(() => expect(etat("Lire")).toBe("true"));
    await appuyer("Lire");
    await waitFor(() => expect(etat("Lire")).toBe("false"));
    expect(enregistrerEntreeHabitude).toHaveBeenCalledTimes(1);
    await act(async () => fins[0]());
    await waitFor(() => expect(enregistrerEntreeHabitude).toHaveBeenCalledTimes(2));
    expect(vi.mocked(enregistrerEntreeHabitude).mock.calls.map((c) => c[2])).toEqual([1, 0]);
    await act(async () => fins[1]());
  });

  it("l'échec d'un premier tap n'écrase pas le second, plus récent", async () => {
    vi.mocked(getHabitudesDuJour).mockResolvedValueOnce([habitude("h1", "Lire", { entreeDuJour: { valeur: 1 } })]);
    vi.mocked(getHabitudesDuJour).mockReturnValue(new Promise(() => {}));
    let echouer: (e: Error) => void = () => {};
    vi.mocked(enregistrerEntreeHabitude)
      .mockImplementationOnce(() => new Promise((_, rejeter) => void (echouer = rejeter)))
      .mockReturnValue(new Promise(() => {}));
    rendre();
    await screen.findByText("Lire");
    for (const attendu of ["false", "true", "false"]) {
      await appuyer("Lire");
      await waitFor(() => expect(etat("Lire")).toBe(attendu));
    }
    await act(async () => echouer(new Error("panne")));
    await waitFor(() => expect(getToasts().some((t) => t.tone === "error")).toBe(true));
    expect(etat("Lire")).toBe("false");
  });

  it("hors ligne, le compteur de la semaine suit la coche", async () => {
    vi.mocked(getHabitudesDuJour).mockResolvedValue([
      habitude("h1", "Étirements", { frequence_hebdo: 3, faitsCetteSemaine: 1 }),
    ]);
    vi.mocked(enregistrerEntreeHabitude).mockRejectedValue(new Error("Failed to fetch"));
    rendre();
    await screen.findByText("1 / 3 cette semaine");
    await appuyer("Étirements");
    expect(await screen.findByText("2 / 3 cette semaine")).toBeInTheDocument();
  });
});

describe("Jour et réseau", () => {
  it("un écran resté sur la veille redemande le jour au serveur", async () => {
    vi.mocked(getHabitudesDuJour).mockResolvedValue([]);
    rendre("2020-01-01");
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("hors ligne sans données, n'affirme pas qu'il n'y a aucune habitude", async () => {
    onlineManager.setOnline(false);
    try {
      rendre();
      expect(await screen.findByText(/Pas de connexion/)).toBeInTheDocument();
      expect(screen.queryByText(/Aucune habitude/)).toBeNull();
      onglet("Historique");
      expect(await screen.findByText(/Pas de connexion/)).toBeInTheDocument();
    } finally {
      onlineManager.setOnline(true);
    }
  });
});

describe("Valeur du jour d'une habitude quantifiée", () => {
  const saisir = (texte: string) => {
    const champ = screen.getByLabelText("Valeur de Eau");
    fireEvent.change(champ, { target: { value: texte } });
    fireEvent.blur(champ);
  };

  it("vider le champ remet la valeur enregistrée au lieu de laisser un champ vide", async () => {
    vi.mocked(getHabitudesDuJour).mockResolvedValue([eau(3)]);
    rendre();
    await screen.findByText("Eau");
    saisir("");
    expect(screen.getByLabelText("Valeur de Eau")).toHaveValue(3);
    expect(enregistrerEntreeHabitude).not.toHaveBeenCalled();
  });

  it("affiche l'objectif atteint dès la saisie, sans attendre le serveur", async () => {
    vi.mocked(getHabitudesDuJour).mockResolvedValue([eau(null)]);
    vi.mocked(enregistrerEntreeHabitude).mockReturnValue(new Promise(() => {}));
    rendre();
    await screen.findByText("Eau");
    saisir("9");
    expect(await screen.findByText("objectif atteint")).toBeInTheDocument();
  });

  it("hors ligne, la valeur saisie reste affichée et part en file", async () => {
    vi.mocked(getHabitudesDuJour).mockResolvedValue([eau(3)]);
    vi.mocked(enregistrerEntreeHabitude).mockRejectedValue(new Error("Failed to fetch"));
    rendre();
    await screen.findByText("Eau");
    saisir("8");
    await waitFor(() => expect(getToasts().some((t) => /sera synchronisé/.test(t.text))).toBe(true));
    expect(enqueueAction).toHaveBeenCalledWith("habitudes", "enregistrerEntreeHabitude", ["h-eau", today, 8]);
    expect(getHabitudesDuJour).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Valeur de Eau")).toHaveValue(8);
    expect(screen.getByText("objectif atteint")).toBeInTheDocument();
  });

  it("refusée par le serveur : l'anneau revient, la saisie reste dans le champ", async () => {
    vi.mocked(getHabitudesDuJour).mockResolvedValue([eau(3)]);
    vi.mocked(enregistrerEntreeHabitude).mockRejectedValue(new Error("panne"));
    rendre();
    await screen.findByText("Eau");
    saisir("9");
    await waitFor(() => expect(getToasts().some((t) => t.tone === "error")).toBe(true));
    await waitFor(() => expect(screen.queryByText("objectif atteint")).toBeNull());
    expect(screen.getByLabelText("Valeur de Eau")).toHaveValue(9);
  });
});
