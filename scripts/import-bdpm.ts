// Import du catalogue de médicaments du module Officine (jalon 1).
//
// Télécharge la base de données publique des médicaments (BDPM), reconstitue
// les boîtes remboursables en vente, en retient les plus vendues et les écrit
// dans un fichier JSON (essai à blanc) et/ou dans Supabase.
//
// Usage (tsx n'est pas une dépendance du dépôt : `npx` le télécharge à la demande) :
//   npx tsx scripts/import-bdpm.ts --sortie /tmp/catalogue.json
//   npx tsx --env-file=.env.local scripts/import-bdpm.ts --supabase [--open-medic Open_Medic_2025.csv]
//
// Options :
//   --taille <n>          nombre de références retenues (défaut 3000)
//   --open-medic <csv>    CSV Open Medic décompressé (boîtes par CIP13), pour des poids de demande réels
//   --sortie <fichier>    écrit le catalogue retenu en JSON
//   --supabase            charge officine_catalogue_produits et officine_catalogue_meta
//                         (migration scripts/migration-officine-catalogue-2026-11-29.sql à exécuter avant ;
//                         NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY requis)
//
// Licence BDPM : la source et la date de mise à jour des données doivent être
// citées, les données ne doivent pas être altérées ni dénaturées.

import { createReadStream } from "node:fs";
import { writeFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { createAdminClient } from "../src/lib/supabase/admin";
import {
  decoderTexte,
  parserDisponibilites,
  parserGeneriques,
  parserPresentations,
  parserSpecialites,
} from "../src/lib/officine/catalogue/bdpm";
import { AgregateurOpenMedic } from "../src/lib/officine/catalogue/openmedic";
import { construireCatalogue } from "../src/lib/officine/catalogue/produits";
import { selectionner, TAILLE_SELECTION_DEFAUT } from "../src/lib/officine/catalogue/selection";

const BASE = "https://base-donnees-publique.medicaments.gouv.fr/download/file/";
const LOT_UPSERT = 500;

type Options = { taille: number; openMedic?: string; sortie?: string; supabase: boolean };

function lireOptions(argv: string[]): Options {
  const options: Options = { taille: TAILLE_SELECTION_DEFAUT, supabase: false };
  for (let i = 0; i < argv.length; i++) {
    const option = argv[i];
    if (option === "--taille") options.taille = Number(argv[++i]);
    else if (option === "--open-medic") options.openMedic = argv[++i];
    else if (option === "--sortie") options.sortie = argv[++i];
    else if (option === "--supabase") options.supabase = true;
    else throw new Error(`Option inconnue : ${option}`);
  }
  if (!Number.isInteger(options.taille) || options.taille <= 0) throw new Error("--taille doit être un entier positif");
  if (!options.sortie && !options.supabase) throw new Error("Précisez --sortie <fichier> (essai à blanc) et/ou --supabase");
  return options;
}

async function telecharger(fichier: string): Promise<string> {
  const reponse = await fetch(BASE + fichier);
  if (!reponse.ok) throw new Error(`${fichier} : HTTP ${reponse.status}`);
  return decoderTexte(new Uint8Array(await reponse.arrayBuffer()));
}

async function boitesOpenMedic(chemin: string): Promise<ReadonlyMap<string, number>> {
  const agregateur = new AgregateurOpenMedic();
  const lignes = createInterface({ input: createReadStream(chemin), crlfDelay: Infinity });
  for await (const ligne of lignes) agregateur.ajouterLigne(ligne);
  return agregateur.resultat();
}

async function main() {
  const options = lireOptions(process.argv.slice(2));
  const date = new Date().toISOString().slice(0, 10);

  console.log("Téléchargement de la BDPM…");
  const [specialites, presentations, generiques, disponibilites] = await Promise.all([
    telecharger("CIS_bdpm.txt"),
    telecharger("CIS_CIP_bdpm.txt"),
    telecharger("CIS_GENER_bdpm.txt"),
    telecharger("CIS_CIP_Dispo_Spec.txt"),
  ]);

  const { produits, rejets } = construireCatalogue(
    {
      presentations: parserPresentations(presentations),
      specialites: parserSpecialites(specialites),
      generiques: parserGeneriques(generiques),
      disponibilites: parserDisponibilites(disponibilites),
    },
    date,
  );
  const nbRejets = Object.values(rejets).reduce((somme, n) => somme + (n ?? 0), 0);
  console.log(`${produits.length} boîtes remboursables en vente ; ${nbRejets} présentations écartées`, rejets);

  const boites = options.openMedic ? await boitesOpenMedic(options.openMedic) : undefined;
  if (options.openMedic) console.log(`Open Medic : ${boites?.size ?? 0} CIP13 avec volumes`);
  const retenus = selectionner(produits, options.taille, boites);
  const sourcePoids = retenus[0]?.sourcePoids ?? "estime";
  console.log(`${retenus.length} références retenues (poids : ${sourcePoids})`);
  if (sourcePoids === "estime") console.log("⚠ Poids estimés : passez --open-medic pour des volumes réels.");

  if (options.sortie) {
    await writeFile(options.sortie, JSON.stringify({ dateBdpm: date, source: "BDPM", rejets, produits: retenus }, null, 2));
    console.log(`Catalogue écrit dans ${options.sortie}`);
  }

  if (options.supabase) {
    const supabase = createAdminClient();
    const importId = `${date}-${Date.now()}`;
    const lignes = retenus.map((p) => ({
      cip13: p.cip13,
      cis: p.cis,
      libelle: p.libelle,
      denomination: p.denomination,
      titulaire: p.titulaire,
      prix_medicament_cts: p.prixMedicamentTtc,
      honoraire_cts: p.honoraireTtc,
      prix_public_cts: p.prixPublicTtc,
      pfht_cts: p.pfht,
      ecart_prix_cts: p.ecartPrix,
      taux_remboursement: p.tauxRemboursement,
      groupe_generique: p.groupeGenerique,
      type_generique: p.typeGenerique,
      categorie_remise: p.categorieRemise,
      rupture: p.rupture,
      poids_demande: p.poidsDemande,
      source_poids: p.sourcePoids,
      import_id: importId,
      updated_at: new Date().toISOString(),
    }));
    for (let i = 0; i < lignes.length; i += LOT_UPSERT) {
      const { error } = await supabase.from("officine_catalogue_produits").upsert(lignes.slice(i, i + LOT_UPSERT), { onConflict: "cip13" });
      if (error) throw new Error(`Chargement du lot ${i / LOT_UPSERT + 1} : ${error.message}`);
    }
    const { error: erreurSuppression } = await supabase.from("officine_catalogue_produits").delete().neq("import_id", importId);
    if (erreurSuppression) throw new Error(`Nettoyage des anciennes lignes : ${erreurSuppression.message}`);
    const { error: erreurMeta } = await supabase.from("officine_catalogue_meta").upsert({
      id: 1,
      date_bdpm: date,
      importe_le: new Date().toISOString(),
      nb_produits: produits.length,
      nb_rejets: nbRejets,
      taille_selection: retenus.length,
      source_poids: sourcePoids,
      import_id: importId,
    });
    if (erreurMeta) throw new Error(`Traçabilité : ${erreurMeta.message}`);
    console.log(`Supabase : ${lignes.length} lignes chargées (import ${importId})`);
  }
}

main().catch((erreur) => {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exit(1);
});
