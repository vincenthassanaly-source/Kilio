// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/date/paris", () => ({ aujourdhuiParis: () => "2026-12-17" }));

import { estDateJournalValide, lireJourJournal } from "./jour";

describe("estDateJournalValide", () => {
  it.each(["2026-12-17", "2024-02-29", "2000-01-01", "2100-12-31"])("accepte %s", (d) => {
    expect(estDateJournalValide(d)).toBe(true);
  });
  it.each(["2026-13-45", "2026-02-30", "2025-02-29", "2026-00-10", "1999-12-31", "2101-01-01", "9999-01-01", "2026-1-5", "abc"])(
    "refuse %s",
    (d) => {
      expect(estDateJournalValide(d)).toBe(false);
    },
  );
});

describe("lireJourJournal", () => {
  it("garde une date valide", async () => {
    expect(await lireJourJournal(Promise.resolve({ date: "2026-03-05" }))).toMatchObject({ date: "2026-03-05" });
  });
  it("retombe sur aujourd'hui si la date est invalide", async () => {
    expect(await lireJourJournal(Promise.resolve({ date: "2026-13-45" }))).toMatchObject({
      date: "2026-12-17",
      aujourdhui: "2026-12-17",
    });
  });
});
