import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { dateLongue, eurosEntiers, milliersEuros } from "@/lib/officine/format";
import { BarresJours, Sparkline, VentesParJour } from "./Graphiques";

/** Ordonnée du zéro dans le cadre 0-28 (même formule que la courbe). */
const y0 = (min: number, max: number) => 27 - ((0 - min) / (max - min)) * 26;

describe("Sparkline", () => {
  it("explique qu'il manque des semaines quand il y a moins de deux points", () => {
    render(<Sparkline valeurs={[10]} ariaLabel="CA" />);
    expect(screen.getByText("Pas encore assez de semaines jouées.")).toBeInTheDocument();
  });

  it("trace une courbe nommée pour les lecteurs d'écran, avec un point par valeur, sur une échelle qui part de zéro", () => {
    render(<Sparkline valeurs={[10, 30, 20]} ariaLabel="Chiffre d'affaires des semaines" />);
    const courbe = screen.getByRole("img", { name: /^Chiffre d'affaires des semaines\./ });
    const points = courbe.querySelector("polyline")!.getAttribute("points")!.split(" ");
    expect(points).toHaveLength(3);
    expect(points[1]).toBe("50.00,1.00"); // la plus haute valeur en haut du cadre
    expect(points[0]).toBe("0.00,18.33"); // 10 sur une échelle 0-30 : plus au tiers de la hauteur qu'au plancher
  });

  it("ne transforme plus une hausse de 1 % en envolée : l'échelle part de zéro", () => {
    render(<Sparkline valeurs={[100, 101]} ariaLabel="Presque plat" />);
    const points = screen.getByRole("img", { name: /^Presque plat\./ }).querySelector("polyline")!.getAttribute("points")!.split(" ");
    const [, y1] = points[0].split(",").map(Number);
    const [, y2] = points[1].split(",").map(Number);
    expect(Math.abs(y2 - y1)).toBeLessThan(1); // avant : une diagonale du bas au haut du cadre (26 unités)
  });

  it("marque le zéro par une ligne pointillée quand la série passe sous zéro, par une ligne de base pleine sinon", () => {
    const { container, rerender } = render(<Sparkline valeurs={[-50, 100]} ariaLabel="Découvert" />);
    expect(container.querySelector("line")?.getAttribute("stroke-dasharray")).toBe("3 3");
    rerender(<Sparkline valeurs={[50, 100]} ariaLabel="Positif" />);
    const base = container.querySelector("line")!;
    expect(base).not.toBeNull(); // avant : aucun repère, le vide sous la courbe ne se lisait pas comme « distance à zéro »
    expect(base.getAttribute("stroke-dasharray")).toBeNull();
    expect(Number(base.getAttribute("y1"))).toBe(27); // le bas du cadre vaut zéro
  });

  it("série qui passe sous zéro : l'échelle écrit aussi « 0 € » au niveau de la ligne pointillée", () => {
    const { container } = render(<Sparkline valeurs={[-1000000, 3000000]} formater={eurosEntiers} ariaLabel="Découvert" />);
    const echelle = container.querySelector<HTMLElement>('[data-testid="echelle"]')!;
    expect([...echelle.children].map((e) => e.textContent)).toEqual([eurosEntiers(3000000), eurosEntiers(0), eurosEntiers(-1000000)]);
    // Le zéro est à 3/4 de la hauteur (échelle −10 000 → 30 000) : son étiquette est placée au niveau de la ligne.
    const zero = echelle.children[1] as HTMLElement;
    expect(parseFloat(zero.style.top)).toBeCloseTo((y0(-1000000, 3000000) / 28) * 100, 0);
  });

  it("étiquette l'échelle : le haut du cadre (plus haute valeur) et sa base « 0 € »", () => {
    const { container } = render(<Sparkline valeurs={[4000000, 5000000]} formater={eurosEntiers} ariaLabel="CA" />);
    const echelle = container.querySelector<HTMLElement>('[data-testid="echelle"]')!;
    expect([...echelle.children].map((e) => e.textContent)).toEqual([eurosEntiers(5000000), eurosEntiers(0)]);
  });

  it("écrit les valeurs sous la courbe et dans son nom accessible : début, fin, plus bas et plus haut, avec les dates", () => {
    render(
      <Sparkline
        valeurs={[1000, 400, 900]}
        dates={["2027-01-04", "2027-01-11", "2027-01-18"]}
        formater={(n) => `${n} €`}
        ariaLabel="Trésorerie"
      />,
    );
    // Plus bas et plus haut datés : on sait QUAND la trésorerie a touché son plus bas.
    expect(screen.getByRole("img", { name: /Semaine du 4 janv\. : 1000 € → semaine du 18 janv\. : 900 €\. Plus bas 400 € \(semaine du 11 janv\.\) · plus haut 1000 € \(semaine du 4 janv\.\)/ })).toBeInTheDocument();
    // Aussi visible, pas seulement annoncé : deux lignes courtes au lieu d'une phrase continue.
    expect(screen.getByText("Semaine du 4 janv. : 1000 € → semaine du 18 janv. : 900 €")).toBeInTheDocument();
    expect(screen.getByText("Plus bas 400 € (semaine du 11 janv.) · plus haut 1000 € (semaine du 4 janv.)")).toBeInTheDocument();
  });

  it("gère une série constante sans diviser par zéro", () => {
    render(<Sparkline valeurs={[5, 5, 5]} ariaLabel="Plat" />);
    expect(screen.getByRole("img", { name: /^Plat\./ }).querySelector("polyline")!.getAttribute("points")).not.toContain("NaN");
  });
});

describe("VentesParJour", () => {
  const semaine = (debut: string, ca: number[]) =>
    Array.from({ length: 7 }, (_, i) => {
      const d = new Date(`${debut}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + i);
      return { date: d.toISOString().slice(0, 10), chiffreAffaires: ca[i] };
    });

  it("semaine ordinaire : une phrase explique le profil habituel, sans barres identiques à chaque semaine", () => {
    const { container, unmount } = render(<VentesParJour jours={semaine("2027-10-04", [112000, 100000, 100000, 98000, 108000, 90000, 0])} />);
    const ici = within(container);
    expect(ici.queryByRole("list")).not.toBeInTheDocument();
    expect(ici.getByText(/Semaine ordinaire/)).toBeInTheDocument();
    expect(ici.getByText(/lundi et vendredi les plus forts, samedi le plus faible, dimanche fermé/)).toBeInTheDocument();
    unmount();
  });

  it("semaine avec un jour férié : les barres apparaissent, avec leurs valeurs, et la phrase nomme le jour fermé", () => {
    const { container, unmount } = render(<VentesParJour jours={semaine("2027-03-29", [0, 120000, 120000, 117000, 129000, 107000, 0])} />);
    const ici = within(container);
    expect(ici.getByRole("list", { name: "Chiffre d'affaires par jour" })).toBeInTheDocument();
    expect(ici.getAllByRole("img")).toHaveLength(7);
    expect(ici.getByText(/Lundi de Pâques/)).toBeInTheDocument();
    expect(ici.getByText(/5 jours/)).toBeInTheDocument();
    expect(container.querySelectorAll("[data-montant]")).toHaveLength(2);
    unmount();
  });
});

describe("BarresJours", () => {
  const jours = ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-09", "2027-01-10"].map((date, i) => ({
    date,
    chiffreAffaires: i === 6 ? 0 : 100000 * (i + 1),
  }));

  it("affiche sept barres nommées avec leur montant, dimanche fermé", () => {
    render(<BarresJours jours={jours} />);
    expect(screen.getByRole("list", { name: "Chiffre d'affaires par jour" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(7);
    // Nom complet du jour (et non une initiale ambiguë : « M » = mardi ou mercredi) avec le montant ; jour fermé dit « fermé ».
    expect(screen.getByRole("img", { name: `${dateLongue("2027-01-04")} : ${eurosEntiers(100000)}` })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: `${dateLongue("2027-01-09")} : ${eurosEntiers(600000)}` })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: `${dateLongue("2027-01-10")} : fermé` })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: new RegExp(`^${dateLongue("2027-01-05")}`) })).not.toBe(
      screen.getByRole("img", { name: new RegExp(`^${dateLongue("2027-01-06")}`) }),
    );
  });

  it("écrit, visibles de tous, le montant du jour le plus fort et du jour le plus faible (jours ouverts)", () => {
    const { container } = render(<BarresJours jours={jours} />);
    const ecrits = [...container.querySelectorAll("[data-montant]")].map((e) => e.textContent);
    // 6 000 € le samedi (plus fort), 1 000 € le lundi (plus faible) ; le dimanche fermé n'est pas « le plus faible ».
    expect(ecrits).toEqual([milliersEuros(100000), milliersEuros(600000)]);
    expect(milliersEuros(600000)).toMatch(/^6\sk€$/);
    expect(milliersEuros(823456)).toMatch(/^8,2\sk€$/);
  });

  it("jours le plus fort et le plus faible voisins : les deux étiquettes s'écartent l'une de l'autre au lieu de se chevaucher", () => {
    // Lundi férié : vendredi (plus fort) et samedi (plus faible) se suivent.
    const ferie = jours.map((j, i) => ({ ...j, chiffreAffaires: [0, 100000, 100000, 98000, 108000, 90000, 0][i] }));
    const { container } = render(<BarresJours jours={ferie} />);
    const [vendredi, samedi] = [...container.querySelectorAll<HTMLElement>("[data-montant]")];
    expect(vendredi.textContent).toBe(milliersEuros(108000));
    expect(vendredi.className).toMatch(/\bright-0\b/); // s'étend vers la gauche
    expect(samedi.className).toMatch(/\bleft-0\b/); // s'étend vers la droite
    expect(vendredi.className).not.toMatch(/-translate-x-1\/2/);
  });
});
