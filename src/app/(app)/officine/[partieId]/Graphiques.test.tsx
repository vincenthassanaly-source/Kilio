import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { dateLongue, eurosEntiers } from "@/lib/officine/format";
import { BarresJours, Sparkline } from "./Graphiques";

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

  it("marque le zéro par une ligne pointillée quand la série passe sous zéro, et pas autrement", () => {
    const { container, rerender } = render(<Sparkline valeurs={[-50, 100]} ariaLabel="Découvert" />);
    expect(container.querySelector("line")).not.toBeNull();
    rerender(<Sparkline valeurs={[50, 100]} ariaLabel="Positif" />);
    expect(container.querySelector("line")).toBeNull();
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
    const attendu = /semaine du 4 janv\. : 1000 € → semaine du 18 janv\. : 900 € · plus bas 400 € · plus haut 1000 €/;
    expect(screen.getByRole("img", { name: attendu })).toBeInTheDocument();
    expect(screen.getByText(attendu)).toBeInTheDocument(); // aussi visible, pas seulement annoncé
  });

  it("gère une série constante sans diviser par zéro", () => {
    render(<Sparkline valeurs={[5, 5, 5]} ariaLabel="Plat" />);
    expect(screen.getByRole("img", { name: /^Plat\./ }).querySelector("polyline")!.getAttribute("points")).not.toContain("NaN");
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
});
