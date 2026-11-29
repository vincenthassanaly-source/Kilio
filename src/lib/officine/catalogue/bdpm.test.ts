import { describe, expect, it } from "vitest";
import {
  dateFrVersIso,
  decoderTexte,
  lignesTabulees,
  parserDecimalFr,
  parserDisponibilites,
  parserGeneriques,
  parserPresentations,
  parserSpecialites,
  parserTaux,
  rupturesEnCours,
} from "./bdpm";

const t = (...colonnes: string[]) => colonnes.join("\t");

describe("décodage", () => {
  it("lit de l'UTF-8 valide", () => {
    expect(decoderTexte(new TextEncoder().encode("Présentation active"))).toBe("Présentation active");
  });

  it("retombe sur l'ISO-8859-1 quand l'UTF-8 est invalide (CIS_bdpm)", () => {
    // « Commercialisée » en ISO-8859-1 : l'octet 0xE9 n'est pas de l'UTF-8 valide.
    const latin1 = Uint8Array.from([..."Commercialis"].map((c) => c.charCodeAt(0)).concat([0xe9, 0x65]));
    expect(decoderTexte(latin1)).toBe("Commercialisée");
  });

  it("ignore un BOM UTF-8", () => {
    expect(decoderTexte(Uint8Array.from([0xef, 0xbb, 0xbf, 0x61]))).toBe("a");
  });
});

describe("lignesTabulees", () => {
  it("gère LF et CRLF et ignore les lignes vides", () => {
    expect(lignesTabulees("a\tb\r\n\r\nc\t d \n")).toEqual([["a", "b"], ["c", "d"]]);
  });
});

describe("valeurs", () => {
  it("convertit les décimales françaises en centimes", () => {
    expect(parserDecimalFr("24,34")).toBe(2434);
    expect(parserDecimalFr("1 234,50")).toBe(123450);
    expect(parserDecimalFr("1,02")).toBe(102);
    expect(parserDecimalFr("7")).toBe(700);
    expect(parserDecimalFr("")).toBeNull();
    expect(parserDecimalFr("n.c.")).toBeNull();
  });

  it("lit les taux de remboursement multiples", () => {
    expect(parserTaux("65%")).toEqual([65]);
    expect(parserTaux("30 %")).toEqual([30]);
    expect(parserTaux("30%;65%")).toEqual([30, 65]);
    expect(parserTaux("")).toEqual([]);
  });

  it("convertit les dates", () => {
    expect(dateFrVersIso("16/03/2011")).toBe("2011-03-16");
    expect(dateFrVersIso("2011-03-16")).toBeNull();
    expect(dateFrVersIso("")).toBeNull();
  });
});

describe("parserPresentations (CIS_CIP_bdpm)", () => {
  const texte = [
    t("60002283", "4949729", "plaquette(s) PVC PVDC aluminium de 30 comprimé(s)", "Présentation active", "Déclaration de commercialisation", "16/03/2011", "3400949497294", "oui", "100%", "24,34", "25,36", "1,02", ""),
    t("60002283", "4949770", "plaquette(s) de 90 comprimé(s)", "Présentation active", "Déclaration de commercialisation", "19/09/2011", "3400949497706", "oui", "100%", "68,68", "71,44", "2,76", ""),
    t("60009999", "1234567", "boîte de 10", "Présentation active", "Déclaration de commercialisation", "01/01/2020", "3400912345678", "non", "", "", "", "", ""),
    t("ligne", "tronquée"),
  ].join("\n");

  it("lit prix, honoraire, taux et dates", () => {
    const [p1, p2, p3] = parserPresentations(texte);
    expect(p1).toMatchObject({
      cis: "60002283",
      cip13: "3400949497294",
      statutAdmin: "Présentation active",
      dateCommercialisation: "2011-03-16",
      agrementCollectivites: true,
      tauxRemboursement: [100],
      prixMedicament: 2434,
      prixPublic: 2536,
      honoraire: 102,
    });
    expect(p2).toMatchObject({ prixMedicament: 6868, honoraire: 276 });
    expect(p3).toMatchObject({ agrementCollectivites: false, tauxRemboursement: [], prixMedicament: null, honoraire: null });
  });

  it("ignore les lignes incomplètes ou sans CIP13 valide", () => {
    expect(parserPresentations(texte)).toHaveLength(3);
  });
});

describe("parserSpecialites (CIS_bdpm)", () => {
  it("lit dénomination, état de commercialisation et titulaire", () => {
    const texte = t("61266250", "A 313 200 000 UI POUR CENT, pommade", "pommade", "cutanée", "Autorisation active", "Procédure nationale", "Commercialisée", "12/03/1998", "", "", " PHARMA DEVELOPPEMENT", "Non");
    const specialite = parserSpecialites(texte).get("61266250");
    expect(specialite).toMatchObject({
      denomination: "A 313 200 000 UI POUR CENT, pommade",
      forme: "pommade",
      etatCommercialisation: "Commercialisée",
      titulaire: "PHARMA DEVELOPPEMENT",
    });
  });
});

describe("parserGeneriques (CIS_GENER_bdpm)", () => {
  const texte = [
    t("1", "CIMETIDINE 200 mg - TAGAMET 200 mg", "65383183", "0", "1"),
    t("1", "CIMETIDINE 200 mg - TAGAMET 200 mg", "67535309", "1", "2"),
    t("2", "AUTRE", "65025026", "4", "1"),
    t("2", "AUTRE", "65025026", "1", "2"),
    t("3", "TYPE INCONNU", "99999999", "9", "1"),
  ].join("\r\n");

  it("associe chaque CIS à son groupe et à son type, en gardant le premier groupe", () => {
    const g = parserGeneriques(texte);
    expect(g.get("65383183")).toEqual({ groupe: "1", libelleGroupe: "CIMETIDINE 200 mg - TAGAMET 200 mg", type: "princeps" });
    expect(g.get("67535309")?.type).toBe("generique");
    expect(g.get("65025026")?.type).toBe("generique_substituable");
    expect(g.has("99999999")).toBe(false);
  });
});

describe("disponibilités et ruptures (CIS_CIP_Dispo_Spec)", () => {
  const texte = [
    t("61673890", "", "2", "Tension d'approvisionnement", "01/09/2026", "02/11/2026", "", "https://ansm.sante.fr/x"),
    t("62499439", "3400900000001", "1", "Rupture de stock", "01/10/2026", "02/11/2026", "", "https://ansm.sante.fr/y"),
    t("62499439", "", "2", "Tension d'approvisionnement", "01/10/2026", "02/11/2026", "", "https://ansm.sante.fr/z"),
    t("63518554", "", "4", "Remise à disposition", "01/08/2026", "02/11/2026", "15/09/2026", "https://ansm.sante.fr/w"),
    t("64000000", "", "1", "Rupture résolue", "01/08/2026", "02/11/2026", "15/09/2026", "https://ansm.sante.fr/v"),
  ].join("\r\n");

  it("lit les fiches, avec ou sans CIP13", () => {
    const fiches = parserDisponibilites(texte);
    expect(fiches).toHaveLength(5);
    expect(fiches[0]).toMatchObject({ cis: "61673890", cip13: null, code: 2, dateDebut: "2026-09-01" });
    expect(fiches[1]).toMatchObject({ cip13: "3400900000001", code: 1 });
  });

  it("retient les ruptures et tensions en cours, la rupture l'emportant", () => {
    const { parCis, parCip } = rupturesEnCours(parserDisponibilites(texte));
    expect(parCis.get("61673890")).toBe("tension");
    expect(parCip.get("3400900000001")).toBe("rupture");
    expect(parCis.get("62499439")).toBe("tension");
    expect(parCis.has("63518554")).toBe(false); // remise à disposition
    expect(parCis.has("64000000")).toBe(false); // rupture résolue
  });
});
