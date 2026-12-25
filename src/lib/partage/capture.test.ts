import { expect, it } from "vitest";
import { lienTextePartage, lireTextePartage, texteCaptureDepuisPartage } from "./capture";

it("réunit titre, texte et lien sans répéter", () => {
  expect(texteCaptureDepuisPartage({ title: "Un article", text: "https://exemple.fr/a" })).toBe("Un article\nhttps://exemple.fr/a");
  expect(texteCaptureDepuisPartage({ text: "Lis ça https://exemple.fr/a", url: "https://exemple.fr/a" })).toBe("Lis ça https://exemple.fr/a");
  expect(texteCaptureDepuisPartage({ text: "x", url: "x" })).toBe("x");
  expect(texteCaptureDepuisPartage({ text: "  " })).toBe("");
});

it("coupe à la limite d'une capture", () => {
  expect(texteCaptureDepuisPartage({ text: "a".repeat(6000) })).toHaveLength(5000);
});

it("le texte revient intact du fragment de l'adresse", () => {
  const texte = "Été & « hiver » #1 + 50 %\nhttps://exemple.fr/?a=1&b=2";
  expect(lireTextePartage(`#${lienTextePartage(texte)}`)).toBe(texte);
  expect(lireTextePartage("")).toBe("");
});
