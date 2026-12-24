import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import type { Trait } from "@/lib/vidage/traits";

const local = vi.hoisted(() => ({
  lireFeuilleLocale: vi.fn(),
  ecrireFeuilleLocale: vi.fn(),
  synchroniserFeuilles: vi.fn(),
  memoriserFeuilleServeur: vi.fn(),
  compterFeuillesEnAttente: vi.fn(),
}));

vi.mock("@/app/actions/vidage", () => ({
  ajouterTexte: vi.fn(),
  enregistrerApercu: vi.fn(),
  enregistrerFeuille: vi.fn(),
  enregistrerTranscription: vi.fn(),
  getFeuille: vi.fn(),
  supprimerTranscription: vi.fn(),
  transcrireFeuille: vi.fn(),
  validerTranscription: vi.fn(),
}));
// choisirFeuille et fusionnerTraits sont les vraies : seul l'accès au stockage est simulé.
vi.mock("@/lib/vidage/local", async (original) => ({ ...(await original<object>()), ...local }));
vi.mock("@/lib/vidage/apercu", () => ({
  genererApercu: vi.fn().mockResolvedValue(null),
  genererTranches: vi.fn(),
}));
vi.mock("@/components/BackLink", () => ({ BackLink: () => null }));
vi.mock("@/components/TransitionLink", () => ({
  TransitionLink: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("./FeuilleCanvas", () => ({
  FeuilleCanvas: ({ traits, onTrait }: { traits: Trait[]; onTrait: (t: Trait) => void }) => (
    <button type="button" onClick={() => onTrait({ e: 1, p: [9, 9, 50, 8, 8, 50] })}>
      Feuille de {traits.length} traits
    </button>
  ),
}));

import {
  ajouterTexte,
  enregistrerTranscription,
  getFeuille,
  supprimerTranscription,
  transcrireFeuille,
  validerTranscription,
} from "@/app/actions/vidage";
import { genererTranches } from "@/lib/vidage/apercu";
import { ecrireBrouillon, oublierBrouillons } from "./brouillonClavier";
import { FeuilleCourante } from "./FeuilleCourante";
import { FeuilleView } from "./FeuilleView";

const JOUR = "2026-11-12";
const T: Trait = { e: 2, p: [1, 2, 50, 3, 4, 50] };
const T2: Trait = { e: 2, p: [5, 6, 50, 7, 8, 50] };

const serveur = (traits: Trait[] = [], transcription: string | null = null) =>
  ({ ok: true, data: { jour: JOUR, traits, hauteur: 2000, apercuUrl: null, updatedAt: null, transcription } }) as never;
const locale = (a_envoyer: 0 | 1, traits: Trait[] = [T]) => ({ jour: JOUR, traits, hauteur: 2000, modifie_le: "x", a_envoyer });

const monter = () => render(<FeuilleView jour={JOUR} retour={{ href: "/plus", libelle: "Plus" }} />);
const feuille = (n: number) => screen.findByRole("button", { name: `Feuille de ${n} traits` });
const ouvrirTexte = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Plus d'actions" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Voir le texte" }));
};
const toast = (texte: string) => getToasts().find((t) => t.text.includes(texte));

beforeEach(() => {
  local.lireFeuilleLocale.mockResolvedValue(null);
  local.ecrireFeuilleLocale.mockResolvedValue(undefined);
  local.synchroniserFeuilles.mockResolvedValue({ envoyees: 0, restantes: 0, refus: [] });
  local.compterFeuillesEnAttente.mockResolvedValue(0);
  vi.mocked(getFeuille).mockResolvedValue(serveur());
});
afterEach(() => {
  cleanup();
  oublierBrouillons();
  vi.useRealTimers();
  for (const t of [...getToasts()]) dismissToast(t.id);
  vi.resetAllMocks();
});

describe("FeuilleView : ouverture sans réponse sûre du serveur", () => {
  it("montre le texte du jour même quand des traits attendent encore leur envoi", async () => {
    local.lireFeuilleLocale.mockResolvedValue(locale(1));
    vi.mocked(getFeuille).mockResolvedValue(serveur([], "10:00\nMatin"));
    monter();
    // Les traits locaux priment, le texte vient du serveur.
    await feuille(1);
    await waitFor(() => expect(getFeuille).toHaveBeenCalled());
    await ouvrirTexte();
    expect(screen.getByRole("textbox", { name: "Texte du jour" })).toHaveValue("10:00\nMatin");
  });

  it("dit que la journée n'a pas pu être relue, puis la récupère avec « Réessayer »", async () => {
    vi.mocked(getFeuille).mockRejectedValueOnce(new Error("Failed to fetch"));
    monter();
    expect(await screen.findByRole("alert")).toHaveTextContent("n'a pas pu être relue");
    vi.mocked(getFeuille).mockResolvedValue(serveur([T, T2], "Texte"));
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    await feuille(2);
    expect(screen.queryByRole("alert")).toBeNull();
    // Reprise telle quelle : rien à renvoyer.
    expect(local.ecrireFeuilleLocale).not.toHaveBeenCalled();
  });

  it("joint ce qui a été écrit entre-temps à la feuille du serveur, au retour du réseau", async () => {
    vi.mocked(getFeuille).mockRejectedValueOnce(new Error("Failed to fetch"));
    monter();
    fireEvent.click(await feuille(0));
    await feuille(1);
    vi.mocked(getFeuille).mockResolvedValue(serveur([T, T2]));
    act(() => void window.dispatchEvent(new Event("online")));
    await feuille(3);
  });

  it("intègre une réponse arrivée après le délai d'attente", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let repondre: (v: never) => void = () => undefined;
    vi.mocked(getFeuille).mockReturnValue(new Promise((r) => (repondre = r)) as never);
    monter();
    await act(async () => void (await vi.advanceTimersByTimeAsync(4_100)));
    expect(screen.getByText(/Le serveur tarde/)).toBeInTheDocument();
    await act(async () => repondre(serveur([T])));
    await feuille(1);
    expect(screen.queryByText(/Le serveur tarde/)).toBeNull();
  });

  it("relance l'envoi des feuilles en attente à l'ouverture, même si la feuille du jour est vide", async () => {
    monter();
    await feuille(0);
    await waitFor(() => expect(local.synchroniserFeuilles).toHaveBeenCalled());
  });
});

describe("FeuilleView : statut", () => {
  it("ne dit jamais « Enregistré » quand le téléphone a refusé l'écriture", async () => {
    local.ecrireFeuilleLocale.mockRejectedValue(new Error("QuotaExceededError"));
    monter();
    fireEvent.click(await feuille(0));
    await waitFor(() => expect(screen.getByTestId("vidage-statut")).toHaveTextContent("Pas encore enregistré"));
  });

  it("réessaie d'écrire sur le téléphone, puis repasse à « Enregistré »", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    local.ecrireFeuilleLocale.mockRejectedValueOnce(new Error("fermé"));
    monter();
    fireEvent.click(await feuille(0));
    await screen.findByText(/Pas encore enregistré/);
    await act(async () => void (await vi.advanceTimersByTimeAsync(3_100)));
    expect(local.ecrireFeuilleLocale).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("vidage-statut")).toHaveTextContent("Enregistré");
  });
});

describe("FeuilleView : transcription", () => {
  async function transcrire() {
    vi.mocked(getFeuille).mockResolvedValue(serveur([T]));
    vi.mocked(genererTranches).mockResolvedValue({ blobs: [new Blob(["x"])], tronquee: false });
    vi.mocked(transcrireFeuille).mockResolvedValue({ ok: true, data: { texte: "Texte lu" } });
    const vue = monter();
    await feuille(1);
    fireEvent.click(screen.getByRole("button", { name: "Transcrire" }));
    return vue;
  }
  const champ = () => screen.findByRole("textbox", { name: "Texte transcrit" });

  it("n'est pas bloquée par la feuille refusée d'un autre jour", async () => {
    local.synchroniserFeuilles.mockResolvedValue({ envoyees: 1, restantes: 1, refus: ["Feuille invalide."] });
    await transcrire();
    expect(await champ()).toHaveValue("Texte lu");
  });

  it("rend les corrections après un reverrouillage (démontage)", async () => {
    const vue = await transcrire();
    fireEvent.change(await champ(), { target: { value: "Texte corrigé" } });
    vue.unmount();
    monter();
    expect(await champ()).toHaveValue("Texte corrigé");
  });

  it("n'est pas reprise si la feuille a changé : la valider viderait d'autres traits", async () => {
    const vue = await transcrire();
    await champ();
    vue.unmount();
    vi.mocked(getFeuille).mockResolvedValue(serveur([T, T2]));
    monter();
    await feuille(2);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("fermée sans être ajoutée, se reprend depuis le message", async () => {
    await transcrire();
    fireEvent.change(await champ(), { target: { value: "Texte corrigé" } });
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    act(() => toast("Transcription non ajoutée")?.action?.onAction());
    expect(await champ()).toHaveValue("Texte corrigé");
    expect(validerTranscription).not.toHaveBeenCalled();
  });
});

describe("FeuilleView : texte du jour", () => {
  it("laisse sortir sans enregistrer quand l'enregistrement échoue", async () => {
    vi.mocked(getFeuille).mockResolvedValue(serveur([], "Matin"));
    vi.mocked(enregistrerTranscription).mockResolvedValue({ ok: false, error: "Échec." });
    monter();
    await feuille(0);
    await ouvrirTexte();
    fireEvent.change(screen.getByRole("textbox", { name: "Texte du jour" }), { target: { value: "Matin !" } });
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    fireEvent.click(await screen.findByRole("button", { name: "Fermer sans enregistrer" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("une note ajoutée après avoir quitté puis rouvert le Journal annule la suppression en cours", async () => {
    vi.mocked(getFeuille).mockResolvedValue(serveur([], "Matin"));
    vi.mocked(ajouterTexte).mockResolvedValue({ ok: true, data: { texte: "Matin\n\nNote" } });
    const vue = monter();
    await feuille(0);
    await ouvrirTexte();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(screen.getByRole("button", { name: "Supprimer le texte" }));
    vue.unmount();
    ecrireBrouillon(JOUR, "Note");
    monter();
    fireEvent.click(await screen.findByRole("button", { name: "Ajouter" }));
    await waitFor(() => expect(ajouterTexte).toHaveBeenCalledWith(JOUR, "Note"));
    await act(async () => void (await vi.advanceTimersByTimeAsync(7_000)));
    expect(supprimerTranscription).not.toHaveBeenCalled();
  });
});

describe("FeuilleCourante : passage de minuit", () => {
  it("garde la feuille ouverte et propose de passer au nouveau jour", async () => {
    const { rerender } = render(<FeuilleCourante aujourdhui={JOUR} />);
    await feuille(0);
    rerender(<FeuilleCourante aujourdhui="2026-11-13" />);
    expect(screen.getByText(/tu es encore sur la feuille du jeudi 12 novembre/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Passer à aujourd'hui" }));
    await waitFor(() => expect(getFeuille).toHaveBeenLastCalledWith("2026-11-13"));
    expect(screen.queryByText(/Minuit est passé/)).toBeNull();
  });
});
