import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { balance, bilan, compteDeResultat, ratiosSurCa, tresorerie } from "@/lib/officine/compta/etats";
import { eurosEntiers } from "@/lib/officine/format";
import { dernieresPieces } from "@/lib/officine/compta/presentation";
import type { ComptabiliteDto } from "@/lib/officine/dto";
import { creerEtatInitial } from "@/lib/officine/moteur/etat";
import { simulerSemaines } from "@/lib/officine/moteur/semaine";
import { genererOfficine, pieceOuvertureReprise } from "@/lib/officine/scenarios/reprise";

const lireComptabilite = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/officine", () => ({ lireComptabilite }));

import type { Expliquer } from "./FeuilleExplication";
import { Livres } from "./Livres";

const officine = genererOfficine({ typologie: "urbain", graine: 4, dateOuverture: "2027-01-04" });
const jouees = simulerSemaines(creerEtatInitial(officine), 4);
const toutes = [pieceOuvertureReprise(officine), ...jouees.pieces];
const resultat = compteDeResultat(jouees.pieces);
const journal = dernieresPieces(toutes, 20);
const exercice = (annee: number, cloture: boolean) => ({ annee, cloture, debut: `${annee}-01-01`, fin: `${annee}-12-31` });
const compta = (annee: number): ComptabiliteDto =>
  ({
    exercices: [exercice(2027, true), exercice(2028, false)],
    exercice: exercice(annee, annee === 2027),
    compteDeResultat: resultat,
    ratios: ratiosSurCa(resultat),
    bilan: bilan(toutes),
    balance: balance(toutes),
    journal: journal.pieces,
    journalPiecesTotal: journal.total,
    tresorerie: tresorerie(toutes),
  }) as unknown as ComptabiliteDto;

function afficher(onExpliquer: Expliquer = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <Livres partieId="p1" semaine={60} onExpliquer={onExpliquer} />
    </QueryClientProvider>,
  );
}

const choisirExercice = (annee: string) => userEvent.selectOptions(screen.getByRole("combobox", { name: "Exercice" }), annee);

beforeEach(() => {
  window.history.replaceState(null, "", "/officine/p1?onglet=livres");
  lireComptabilite.mockReset();
  lireComptabilite.mockImplementation(async (_id: string, annee?: number) => ({ ok: true, data: compta(annee ?? 2028) }));
});
afterEach(cleanup);

describe("Comptabilite : changer d'exercice", () => {
  it("garde le sélecteur et l'exercice affiché pendant le chargement du suivant", async () => {
    afficher();
    await screen.findByText(/au 31 déc\. 2028, cumul/);
    let charger: (r: unknown) => void = () => {};
    lireComptabilite.mockReturnValueOnce(new Promise((resolve) => (charger = resolve)));
    await choisirExercice("2027");

    expect(screen.getByRole("combobox", { name: "Exercice" })).toHaveValue("2027");
    expect(screen.getByText(/au 31 déc\. 2028, cumul/)).toBeInTheDocument(); // pas d'écran vide

    charger({ ok: true, data: compta(2027) });
    expect(await screen.findByText(/au 31 déc\. 2027, cumul/)).toBeInTheDocument();
  });

  it("dit l'échec en français et garde le sélecteur pour revenir à un autre exercice", async () => {
    afficher();
    await screen.findByText(/au 31 déc\. 2028, cumul/);
    lireComptabilite.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await choisirExercice("2027");

    expect(await screen.findByText(/Pas de connexion : la comptabilité n'a pas pu être chargée/)).toBeInTheDocument();
    expect(screen.queryByText(/Failed to fetch/)).not.toBeInTheDocument();
    await choisirExercice("2028");
    await waitFor(() => expect(screen.getByText(/au 31 déc\. 2028, cumul/)).toBeInTheDocument());
  });
});

describe("Comptabilite : relecture en échec", () => {
  it("garde les chiffres déjà chargés au lieu de les remplacer par une erreur", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <Livres partieId="p1" semaine={60} onExpliquer={vi.fn()} />
      </QueryClientProvider>,
    );
    await screen.findByText(/au 31 déc\. 2028, cumul/);
    lireComptabilite.mockRejectedValue(new TypeError("Failed to fetch"));
    await client.invalidateQueries();
    expect(screen.getByText(/au 31 déc\. 2028, cumul/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Réessayer" })).not.toBeInTheDocument();
  });
});

describe("Comptabilite : compte de résultat en cascade", () => {
  it("affiche ventes, coût d'achat, honoraires et valeur ajoutée, qui expliquent le passage à la marge brute globale", async () => {
    afficher();
    await screen.findByRole("heading", { name: "Compte de résultat" });
    for (const libelle of ["Ventes de marchandises", "Coût d'achat des marchandises vendues", "Marge commerciale", "Gagné sur les produits vendus", "Honoraires de dispensation", "Marge brute globale", "Ce que tu gagnes sur les ventes", "Valeur ajoutée"]) {
      expect(screen.getByText(libelle, { exact: true })).toBeInTheDocument();
    }
    expect(screen.getByText("Excédent brut d'exploitation", { exact: true })).toBeInTheDocument();
  });

  it("un tap sur EBE, MBG, IS ou résultat net ouvre l'explication avec le montant de l'exercice, et le repère sectoriel reste affiché", async () => {
    const onExpliquer = vi.fn<Expliquer>();
    afficher(onExpliquer);
    await screen.findByRole("heading", { name: "Compte de résultat" });
    await userEvent.click(screen.getByRole("button", { name: /^Ce qui reste après les charges courantes/ }));
    expect(onExpliquer).toHaveBeenLastCalledWith(expect.objectContaining({ cle: "ebe", valeur: eurosEntiers(resultat.ebe), precision: expect.stringContaining("cumul de l'exercice") }));
    await userEvent.click(screen.getByRole("button", { name: /^Ce que tu gagnes sur les ventes/ }));
    expect(onExpliquer).toHaveBeenLastCalledWith(expect.objectContaining({ cle: "margeBruteGlobale" }));
    await userEvent.click(screen.getByRole("button", { name: /^Impôt sur les sociétés/ }));
    expect(onExpliquer).toHaveBeenLastCalledWith(expect.objectContaining({ termeId: "is" }));
    // Le résultat net mène à la CAF : la feuille le dit au lieu de donner l'un pour l'autre.
    await userEvent.click(screen.getByRole("button", { name: /^Ce qui reste à la fin/ }));
    expect(onExpliquer).toHaveBeenLastCalledWith(expect.objectContaining({ exact: "résultat net", texte: expect.stringContaining("capacité d'autofinancement") }));
    expect(screen.queryByRole("button", { name: /^Comprendre/ })).not.toBeInTheDocument();
    expect(screen.getAllByText(/^du chiffre d'affaires$/).length).toBeGreaterThan(0); // part lue en entier (texte masqué)
    expect(screen.getByText(/Secteur : 10,1 % du CA/)).toBeInTheDocument();
  });
});

describe("Comptabilite : balance par classe", () => {
  it("regroupe les comptes par classe avec sous-totaux, et écrit total débit = total crédit", async () => {
    afficher();
    await screen.findByRole("heading", { name: "Compte de résultat" });
    await userEvent.click(screen.getByRole("button", { name: "Balance" }));
    expect(screen.getByRole("heading", { name: /Classe 1 · Capitaux/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Classe 7 · Produits/ })).toBeInTheDocument();
    expect(screen.getByText(/Total des soldes débiteurs = total des soldes créditeurs/)).toBeInTheDocument();
  });

  it("écrit le sens en toutes lettres (débit, crédit) plutôt qu'en lettres D et C à décoder", async () => {
    afficher();
    await screen.findByRole("heading", { name: "Compte de résultat" });
    await userEvent.click(screen.getByRole("button", { name: "Balance" }));
    expect(screen.queryByText(/D = débit/)).not.toBeInTheDocument();
    expect(screen.queryAllByText(/^[DC]$/)).toHaveLength(0);
    expect(screen.getAllByText("débit").length).toBeGreaterThan(0);
    expect(screen.getAllByText("crédit").length).toBeGreaterThan(0);
  });
});

describe("Comptabilite : journal par pièce", () => {
  it("une carte par pièce, la plus récente d'abord, débits puis crédits, et dit qu'il en manque", async () => {
    afficher();
    await screen.findByRole("heading", { name: "Compte de résultat" });
    await userEvent.click(screen.getByRole("button", { name: "Journal" }));
    const cartes = screen.getAllByRole("article");
    expect(cartes).toHaveLength(20);
    const premiere = journal.pieces[0];
    expect(cartes[0]).toHaveTextContent(premiere.libelle);
    const sens = Array.from(cartes[0].querySelectorAll("[data-sens]")).map((e) => e.getAttribute("data-sens"));
    expect(sens.join("")).toMatch(/^D+C+$/);
    expect(screen.getByText(new RegExp(`20 pièces les plus récentes sur ${journal.total}`))).toBeInTheDocument();
    lireComptabilite.mockImplementation(async (_id: string, annee?: number, n?: number) => {
      const plus = dernieresPieces(toutes, n ?? 20);
      return { ok: true, data: { ...compta(annee ?? 2028), journal: plus.pieces, journalPiecesTotal: plus.total } };
    });
    const plus = screen.getByRole("button", { name: /Afficher \d+ pièces plus anciennes/ });
    expect(plus.className).not.toContain("accent-officine"); // teinte réservée aux données
    await userEvent.click(plus);
    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(Math.min(40, journal.total)));
  });
});

describe("Comptabilite : vue et exercice dans l'adresse", () => {
  it("un exercice absent de la partie (?exercice=1999) : le menu montre l'exercice des chiffres et l'adresse est corrigée", async () => {
    window.history.replaceState(null, "", "/officine/p1?onglet=livres&exercice=1999");
    lireComptabilite.mockImplementation(async () => ({ ok: true, data: compta(2028) }));
    afficher();
    await screen.findByText(/au 31 déc\. 2028, cumul/);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Exercice" })).toHaveValue("2028"));
    expect(window.location.search).not.toContain("1999");
  });

  it("reprend la vue et l'exercice de l'adresse au rechargement, et les y écrit", async () => {
    window.history.replaceState(null, "", "/officine/p1?onglet=livres&vue=bilan&exercice=2027");
    afficher();
    expect(await screen.findByRole("heading", { name: "Ce que possède l'officine" })).toBeInTheDocument();
    expect(screen.getByText("Actif")).toBeInTheDocument();
    expect(lireComptabilite).toHaveBeenCalledWith("p1", 2027, 20);
    await userEvent.click(screen.getByRole("button", { name: "Journal" }));
    expect(window.location.search).toContain("vue=journal");
    expect(window.location.search).toContain("onglet=livres");
    await choisirExercice("2028");
    expect(window.location.search).toContain("exercice=2028");
  });

  it("n'affiche jamais un message technique brut quand l'erreur ne vient pas du serveur de la partie", async () => {
    lireComptabilite.mockRejectedValue(new Error("An unexpected response was received from the server."));
    afficher();
    expect(await screen.findByText("Impossible de charger la comptabilité. Réessaie.")).toBeInTheDocument();
    expect(screen.queryByText(/unexpected response/)).not.toBeInTheDocument();
  });
});

describe("Comptabilite : balance d'un exercice clos", () => {
  it("une classe soldée (6 ou 7 après la clôture) est dite « soldé », pas « 0,00 € C »", async () => {
    const zero = { debit: 100, credit: 100, soldeDebiteur: 0, soldeCrediteur: 0 };
    lireComptabilite.mockImplementation(async () => ({
      ok: true,
      data: {
        ...compta(2027),
        balance: [
          { compte: "101", libelle: "Capital", debit: 0, credit: 100, soldeDebiteur: 0, soldeCrediteur: 100 },
          { compte: "512", libelle: "Banque", debit: 100, credit: 0, soldeDebiteur: 100, soldeCrediteur: 0 },
          { compte: "606", libelle: "Achats", ...zero },
        ],
      },
    }));
    window.history.replaceState(null, "", "/officine/p1?onglet=livres&vue=balance");
    afficher();
    const total = (await screen.findByText("Total classe 6")).parentElement!;
    expect(total).toHaveTextContent("soldé");
    expect(total).not.toHaveTextContent("0,00");
  });
});
