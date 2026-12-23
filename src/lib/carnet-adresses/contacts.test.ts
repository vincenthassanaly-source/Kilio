import { describe, expect, it } from "vitest";
import {
  CONTACT_VIDE,
  completerSaisie,
  filtrerContacts,
  grouperParRole,
  lienItineraire,
  lienMail,
  lienTel,
  nettoyerContact,
  rolesConnus,
  type Contact,
} from "./contacts";

function contact(partiel: Partial<Contact> & { nom: string }): Contact {
  return {
    id: partiel.nom,
    role: null,
    telephone: null,
    email: null,
    adresse: null,
    ville: null,
    note: null,
    created_at: "2026-11-29T10:00:00Z",
    updated_at: "2026-11-29T10:00:00Z",
    ...partiel,
  };
}

describe("nettoyerContact", () => {
  it("refuse un nom vide", () => {
    expect(nettoyerContact({ ...CONTACT_VIDE, nom: "   " })).toEqual({ ok: false, erreur: "Le nom est requis." });
  });

  it("met null à la place des champs vides et normalise les espaces", () => {
    const res = nettoyerContact({ ...CONTACT_VIDE, nom: "  Lucie   Donati ", role: " Dentiste ", ville: "Port-de-Bouc" });
    expect(res).toEqual({
      ok: true,
      valeur: { nom: "Lucie Donati", role: "Dentiste", telephone: null, email: null, adresse: null, ville: "Port-de-Bouc", note: null },
    });
  });

  it("accepte les formats de téléphone usuels", () => {
    for (const tel of ["06 12 34 56 78", "+33 6 12 34 56 78", "04.42.00.00.00", "(0)4 42 00 00 00"]) {
      expect(nettoyerContact({ ...CONTACT_VIDE, nom: "A", telephone: tel }).ok).toBe(true);
    }
  });

  it("refuse un téléphone avec des lettres ou trop court", () => {
    expect(nettoyerContact({ ...CONTACT_VIDE, nom: "A", telephone: "06 12 ab" }).ok).toBe(false);
    expect(nettoyerContact({ ...CONTACT_VIDE, nom: "A", telephone: "12" }).ok).toBe(false);
  });

  it("refuse un e-mail invalide", () => {
    expect(nettoyerContact({ ...CONTACT_VIDE, nom: "A", email: "pas-un-email" }).ok).toBe(false);
    expect(nettoyerContact({ ...CONTACT_VIDE, nom: "A", email: "dr@cabinet.fr" }).ok).toBe(true);
  });
});

describe("liens d'action", () => {
  it("construit un lien tel: sans espaces ni ponctuation", () => {
    expect(lienTel("06 12 34 56 78")).toBe("tel:0612345678");
    expect(lienTel("04.42.00.00.00")).toBe("tel:0442000000");
  });

  it("garde le + international", () => {
    expect(lienTel("+33 6 12 34 56 78")).toBe("tel:+33612345678");
  });

  it("construit un lien mailto:", () => {
    expect(lienMail(" dr@cabinet.fr ")).toBe("mailto:dr@cabinet.fr");
  });

  it("construit un itinéraire encodé, ou null sans adresse", () => {
    expect(lienItineraire({ adresse: "12 rue de la Paix", ville: "Port-de-Bouc" })).toBe(
      "https://www.google.com/maps/search/?api=1&query=12%20rue%20de%20la%20Paix%2C%20Port-de-Bouc"
    );
    expect(lienItineraire({ adresse: null, ville: "Port-de-Bouc" })).toContain("Port-de-Bouc");
    expect(lienItineraire({ adresse: null, ville: null })).toBeNull();
  });
});

describe("rolesConnus", () => {
  it("fusionne casse et accents, du plus fréquent au moins fréquent", () => {
    const roles = rolesConnus([
      contact({ nom: "a", role: "Dentiste" }),
      contact({ nom: "b", role: "dentiste" }),
      contact({ nom: "c", role: "Médecin du sport" }),
      contact({ nom: "d", role: null }),
    ]);
    expect(roles).toEqual(["Dentiste", "Médecin du sport"]);
  });
});

describe("filtrerContacts", () => {
  const liste = [
    contact({ nom: "Lucie Donati", role: "Dentiste", ville: "Port-de-Bouc" }),
    contact({ nom: "Jules Ferrarini", role: "Médecin du sport", note: "Cabinet à Marseille" }),
    contact({ nom: "Jean Philippe Pain", role: "Dentiste" }),
  ];

  it("filtre par rôle sans tenir compte de la casse", () => {
    expect(filtrerContacts(liste, "", "dentiste").map((c) => c.nom)).toEqual(["Jean Philippe Pain", "Lucie Donati"]);
  });

  it("cherche dans le nom, le rôle, la ville et la note, sans accents", () => {
    expect(filtrerContacts(liste, "port-de-bouc", "").map((c) => c.nom)).toEqual(["Lucie Donati"]);
    expect(filtrerContacts(liste, "marseille", "").map((c) => c.nom)).toEqual(["Jules Ferrarini"]);
    expect(filtrerContacts(liste, "medecin", "").map((c) => c.nom)).toEqual(["Jules Ferrarini"]);
  });

  it("combine recherche et rôle", () => {
    expect(filtrerContacts(liste, "pain", "Dentiste").map((c) => c.nom)).toEqual(["Jean Philippe Pain"]);
    expect(filtrerContacts(liste, "pain", "Médecin du sport")).toEqual([]);
  });
});

describe("filtrerContacts : mots et numéros", () => {
  const liste = [
    contact({ nom: "Marie Durand", role: "Kiné", ville: "Martigues", telephone: "+33 6 12 34 56 78", adresse: "12 rue du Port" }),
    contact({ nom: "Paul Martin", role: "Plombier", ville: "Istres", telephone: "04.42.00.00.00" }),
  ];
  it.each(["durand marie", "kine martigues", "0612345678", "06 12", "+33612", "rue du port"])("« %s » trouve Marie seule", (q) => {
    expect(filtrerContacts(liste, q, "").map((c) => c.nom)).toEqual(["Marie Durand"]);
  });
});

describe("completerSaisie", () => {
  it("garde ce qui a été tapé, remplace ce que la lecture précédente avait mis", () => {
    const lue1 = { ...CONTACT_VIDE, nom: "Marie", ville: "Istres" };
    const tapee = { ...CONTACT_VIDE, telephone: "0612345678" };
    const apres1 = completerSaisie(tapee, lue1, CONTACT_VIDE);
    expect(apres1).toEqual({ ...lue1, telephone: "0612345678" });
    expect(completerSaisie(apres1, { ...CONTACT_VIDE, nom: "Marie Durand" }, lue1)).toEqual({
      ...CONTACT_VIDE,
      nom: "Marie Durand",
      telephone: "0612345678",
    });
  });
});

describe("grouperParRole", () => {
  it("range par rôle A→Z avec « sans rôle » en dernier", () => {
    const groupes = grouperParRole([
      contact({ nom: "a", role: null }),
      contact({ nom: "b", role: "Plombier" }),
      contact({ nom: "c", role: "Dentiste" }),
      contact({ nom: "d", role: "dentiste" }),
    ]);
    expect(groupes.map((g) => [g.role, g.contacts.length])).toEqual([
      ["Dentiste", 2],
      ["Plombier", 1],
      ["", 1],
    ]);
  });
});
