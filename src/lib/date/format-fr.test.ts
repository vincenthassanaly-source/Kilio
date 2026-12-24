import { describe, expect, it } from "vitest";
import { addDays, format } from "date-fns";
import { fr } from "date-fns/locale";
import { formatFr, type MotifDate } from "./format-fr";

// `Record` : TypeScript refuse un motif ajouté au type mais oublié ici.
const MOTIFS: Record<MotifDate, true> = {
  d: true,
  "d MMM": true,
  "d MMM yyyy": true,
  "d MMMM yyyy": true,
  "d MMMM yyyy 'à' HH'h'mm": true,
  EEE: true,
  "EEE d MMM": true,
  "EEEE d MMM": true,
  "EEEE d MMMM": true,
  "EEEE d MMMM yyyy": true,
  "MMMM yyyy": true,
};

describe("formatFr", () => {
  it.each(Object.keys(MOTIFS) as MotifDate[])("rend comme date-fns pour « %s », chaque jour de deux ans", (motif) => {
    for (let i = 0; i < 731; i++) {
      const date = addDays(new Date(2027, 0, 1, i % 24, (i * 7) % 60), i);
      expect(formatFr(date, motif)).toBe(format(date, motif, { locale: fr }));
    }
  });

  it("lève une RangeError sur une date invalide, comme date-fns", () => {
    expect(() => formatFr(new Date("x"), "d MMM")).toThrow(RangeError);
  });
});
