// Génère e2e/officine-fixtures.json : deux parties officine jouées par le vrai
// moteur (début de partie, et partie avancée de 40 semaines) pour le faux
// Supabase. Usage : npx tsx e2e/gen-officine-fixtures.ts
import { writeFileSync } from "node:fs";
import { genererOfficine, pieceOuvertureReprise } from "../src/lib/officine/scenarios/reprise";
import { creerEtatInitial } from "../src/lib/officine/moteur/etat";
import { avancerSemaine } from "../src/lib/officine/moteur/semaine";
import type { Typologie } from "../src/lib/officine/scenarios/typologies";
import { lignesPourBase } from "../src/lib/officine/persistance";

const DATE_DEBUT = "2027-01-04";
const ts = "2027-01-04T08:00:00+00:00";

function partie(id: string, nom: string, typologie: Typologie, graine: number, semaines: number) {
  const officine = genererOfficine({ typologie, graine, dateOuverture: DATE_DEBUT });
  let etat = creerEtatInitial(officine);
  const etats = [{ partie_id: id, semaine: 0, etat }];
  const rapports: unknown[] = [];
  const ecritures = lignesPourBase([pieceOuvertureReprise(officine)]).map((l) => ({ partie_id: id, semaine: 0, ...l }));
  for (let i = 0; i < semaines; i++) {
    const r = avancerSemaine(etat);
    etat = r.etat;
    etats.push({ partie_id: id, semaine: etat.semaine, etat });
    rapports.push({ partie_id: id, semaine: etat.semaine, rapport: r.rapport });
    ecritures.push(...lignesPourBase(r.pieces).map((l) => ({ partie_id: id, semaine: etat.semaine, ...l })));
  }
  const ligne = { id, nom, parent_id: null, typologie, graine, date_debut: DATE_DEBUT, semaine: etat.semaine, version_moteur: 1, created_at: ts, updated_at: ts };
  return { ligne, etats, rapports, ecritures };
}

const a = partie("00000000-0000-4000-8000-0000000f0001", "Pharmacie du Marché (début)", "urbain", 1234, 0);
const b = partie("00000000-0000-4000-8000-0000000f0002", "Pharmacie des Tilleuls (an 1)", "rural", 5678, 40);
const sortie = {
  officine_parties: [b.ligne, a.ligne],
  officine_etats: [...a.etats, ...b.etats],
  officine_rapports: [...a.rapports, ...b.rapports],
  officine_ecritures: [...a.ecritures, ...b.ecritures].map((l, i) => ({ id: i + 1, ...l })),
};
writeFileSync(new URL("./officine-fixtures.json", import.meta.url), JSON.stringify(sortie));
console.log(Object.fromEntries(Object.entries(sortie).map(([k, v]) => [k, v.length])));
