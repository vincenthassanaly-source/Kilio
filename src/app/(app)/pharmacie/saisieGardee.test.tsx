import type { ReactElement } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import { fail, ok } from "@/lib/actions/result";
import type { PharmaHuile } from "@/lib/pharmacie/huiles";
import type { PharmaMolecule } from "@/lib/pharmacie/referentiel";
import type { PharmaNotion } from "@/lib/pharmacie/types";

const push = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/pharmacie", () => ({ modifierNotion: vi.fn(), supprimerNotion: vi.fn(), modifierMolecule: vi.fn() }));
vi.mock("@/app/actions/huiles", () => ({ creerHuile: vi.fn(), modifierHuile: vi.fn() }));
vi.mock("@/hooks/useBackClose", () => ({ useBackClose: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/pharmacie" }));

import { creerHuile } from "@/app/actions/huiles";
import { modifierMolecule, modifierNotion } from "@/app/actions/pharmacie";
import { HuileEditeur } from "./huiles-essentielles/HuileEditeur";
import { MoleculeEditeur } from "./referentiel/medicament/[moleculeId]/MoleculeEditeur";
import { NotionEditeur } from "./[matiereId]/[chapitreId]/NotionEditeur";

const REPRISE = "Ta saisie non enregistrée a été reprise.";
const onClose = vi.fn();
const notion = (id: string, contenu = "Départ") => ({ id, titre: "AVK", contenu, tags: [] }) as unknown as PharmaNotion;
const molecule = { id: "m1", dci: "ramipril", indications: ["HTA"], particularites: null } as unknown as PharmaMolecule;

/** Ouvre une fiche ; rend de quoi la refermer comme le ferait l'écran. */
function ouvrir(fiche: ReactElement) {
  return render(<QueryClientProvider client={new QueryClient()}>{fiche}</QueryClientProvider>);
}
const fermerFenetre = () => fireEvent.keyDown(document, { key: "Escape" });
const taper = (nom: RegExp, value: string) => fireEvent.change(screen.getByLabelText(nom), { target: { value } });
const textes = () => getToasts().map((t) => t.text);

afterEach(() => {
  cleanup();
  act(() => {
    for (const t of [...getToasts()]) dismissToast(t.id);
  });
  vi.clearAllMocks();
});

describe("saisie gardée quand la fiche est refermée sans enregistrer", () => {
  it("notion : reprise à la réouverture, puis « Repartir de la notion » rend le texte de départ", () => {
    const premiere = ouvrir(<NotionEditeur notion={notion("n1")} nbCartes={0} onClose={onClose} />);
    taper(/^Titre/, "AVK et AOD");
    fermerFenetre();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(textes()).toContain("Saisie gardée : rouvre la fiche pour la reprendre.");
    premiere.unmount();

    ouvrir(<NotionEditeur notion={notion("n1")} nbCartes={0} onClose={onClose} />);
    expect(screen.getByLabelText(/^Titre/)).toHaveValue("AVK et AOD");
    expect(screen.getByText(REPRISE)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Repartir de la notion" }));
    expect(screen.getByLabelText(/^Titre/)).toHaveValue("AVK");
    expect(screen.queryByText(REPRISE)).not.toBeInTheDocument();
  });

  it("rien de tapé : ni message ni reprise", () => {
    ouvrir(<NotionEditeur notion={notion("n2")} nbCartes={0} onClose={onClose} />);
    fermerFenetre();
    expect(textes()).toEqual([]);
  });

  it("notion modifiée entre-temps : l'ancienne saisie ne l'écrase pas", () => {
    const premiere = ouvrir(<NotionEditeur notion={notion("n3")} nbCartes={0} onClose={onClose} />);
    taper(/^Titre/, "Vieux titre");
    fermerFenetre();
    premiere.unmount();
    ouvrir(<NotionEditeur notion={notion("n3", "Corrigé depuis le chat")} nbCartes={0} onClose={onClose} />);
    expect(screen.getByLabelText(/^Titre/)).toHaveValue("AVK");
    expect(screen.queryByText(REPRISE)).not.toBeInTheDocument();
  });

  it("enregistrée : rien à reprendre", async () => {
    vi.mocked(modifierNotion).mockResolvedValue(ok(undefined));
    const premiere = ouvrir(<NotionEditeur notion={notion("n4")} nbCartes={0} onClose={onClose} />);
    taper(/^Titre/, "Nouveau");
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    premiere.unmount();
    ouvrir(<NotionEditeur notion={notion("n4")} nbCartes={0} onClose={onClose} />);
    expect(screen.queryByText(REPRISE)).not.toBeInTheDocument();
  });

  it("refus reçu après la fermeture : il est annoncé et la saisie reste à reprendre", async () => {
    let repondre: (r: ReturnType<typeof fail>) => void = () => {};
    vi.mocked(modifierMolecule).mockReturnValue(new Promise((resolve) => (repondre = resolve)));
    const premiere = ouvrir(<MoleculeEditeur molecule={molecule} onClose={onClose} />);
    taper(/^Indications/, "HTA\nAngor");
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(modifierMolecule).toHaveBeenCalled());
    fermerFenetre();
    expect(textes()).toEqual([]); // l'envoi est en route : c'est lui qui dira son résultat
    await act(async () => repondre(fail("Impossible d'enregistrer le médicament. Réessaie.")));
    await waitFor(() => expect(textes().join()).toContain("Rouvre la fiche pour reprendre ta saisie."));
    premiere.unmount();
    ouvrir(<MoleculeEditeur molecule={molecule} onClose={onClose} />);
    expect(screen.getByLabelText(/^Indications/)).toHaveValue("HTA\nAngor");
  });

  it("nouvelle huile refermée pendant l'envoi : pas de navigation forcée, et rien à reprendre une fois ajoutée", async () => {
    let repondre: (r: ReturnType<typeof ok<{ id: string; cartesEnEchec: boolean }>>) => void = () => {};
    vi.mocked(creerHuile).mockReturnValue(new Promise((resolve) => (repondre = resolve)) as ReturnType<typeof creerHuile>);
    const huiles: PharmaHuile[] = [];
    const premiere = ouvrir(<HuileEditeur huiles={huiles} onClose={onClose} />);
    taper(/^Nom français/, "Niaouli");
    fireEvent.submit(document.querySelector("form")!);
    await waitFor(() => expect(creerHuile).toHaveBeenCalled());
    fermerFenetre();
    await act(async () => repondre(ok({ id: "h9", cartesEnEchec: false })));
    await new Promise((r) => setTimeout(r, 500));
    expect(push).not.toHaveBeenCalled();
    premiere.unmount();
    ouvrir(<HuileEditeur huiles={huiles} onClose={onClose} />);
    expect(screen.getByLabelText(/^Nom français/)).toHaveValue("");
  });

  it("nouvelle huile : « Tout effacer » vide le formulaire repris", () => {
    const premiere = ouvrir(<HuileEditeur huiles={[]} onClose={onClose} />);
    taper(/^Nom français/, "Ravintsara");
    fermerFenetre();
    premiere.unmount();
    ouvrir(<HuileEditeur huiles={[]} onClose={onClose} />);
    expect(screen.getByLabelText(/^Nom français/)).toHaveValue("Ravintsara");
    fireEvent.click(screen.getByRole("button", { name: "Tout effacer" }));
    expect(screen.getByLabelText(/^Nom français/)).toHaveValue("");
  });
});
