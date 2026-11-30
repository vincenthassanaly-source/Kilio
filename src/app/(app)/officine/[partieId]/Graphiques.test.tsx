import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { dateLongue, eurosEntiers } from "@/lib/officine/format";
import { BarresJours, Sparkline } from "./Graphiques";

describe("Sparkline", () => {
  it("explique qu'il manque des semaines quand il y a moins de deux points", () => {
    render(<Sparkline valeurs={[10]} ariaLabel="CA" />);
    expect(screen.getByText("Pas encore assez de semaines jouées.")).toBeInTheDocument();
  });

  it("trace une courbe nommée pour les lecteurs d'écran, avec un point par valeur", () => {
    render(<Sparkline valeurs={[10, 30, 20]} ariaLabel="Chiffre d'affaires des semaines" />);
    const courbe = screen.getByRole("img", { name: "Chiffre d'affaires des semaines" });
    const points = courbe.querySelector("polyline")!.getAttribute("points")!.split(" ");
    expect(points).toHaveLength(3);
    expect(points[0]).toBe("0.00,27.00"); // la plus basse valeur en bas
    expect(points[1]).toBe("50.00,1.00"); // la plus haute en haut
  });

  it("gère une série constante sans diviser par zéro", () => {
    render(<Sparkline valeurs={[5, 5, 5]} ariaLabel="Plat" />);
    expect(screen.getByRole("img", { name: "Plat" }).querySelector("polyline")!.getAttribute("points")).not.toContain("NaN");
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
