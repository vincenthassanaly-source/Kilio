import { connection } from "next/server";
import { TransitionLink } from "@/components/TransitionLink";
import { createAdminClient } from "@/lib/supabase/admin";
import { aujourdhuiParis } from "@/lib/date/paris";
import { shiftDate } from "@/lib/date/iso";
import {
  construireBilan,
  serieEnCours,
  tauxReussite,
  type CiblesJour,
  type JourType,
} from "@/lib/nutrition/bilan";
import { getDatesEntrainement } from "@/app/actions/journal";
import { getJoursLibres } from "@/app/actions/jours-libres";
import { estJourType } from "@/lib/nutrition/planning";
import { card, linkButton } from "@/lib/ui";
import {
  BandeSemaine,
  CalendrierMois,
  DetailJours,
  LegendeStatuts,
  LigneSerie,
  ResumeTaux,
  SectionBilan,
  carteBilan,
} from "./BilanVues";
import { ErrorInlineRefresh } from "@/components/ErrorInlineRefresh";

// Fenêtre chargée : assez large pour que la série ne soit pas tronquée trop
// tôt, assez courte pour rester loin de la limite de 1000 lignes par requête
// Supabase (quelques repas par jour).
const NB_JOURS_FENETRE = 60;
const NB_JOURS_SEMAINE = 7;
const NB_JOURS_MOIS = 30;

// Données du Bilan, sous <Suspense> dans page.tsx : dépendent de « aujourd'hui »
// (donnée de requête, d'où `connection()`), jamais figées au build.
export async function BilanContenu() {
  await connection();
  const aujourdhui = aujourdhuiParis();
  const debut = shiftDate(aujourdhui, -(NB_JOURS_FENETRE - 1));
  const supabase = createAdminClient();

  // Les deux dernières lectures lèvent en cas de panne : sans ce `catch`, tout
  // le Bilan partait dans l'error boundary.
  const lectures = await Promise.all([
    supabase.from("objectifs_nutritionnels").select("*"),
    supabase
      .from("journal_repas")
      .select(
        "date, quantite, aliment:aliments(*), recette:recettes(id, nom, portions, kcal_portion, proteines_portion, glucides_portion, lipides_portion, recette_ingredients(quantite, unite, aliment:aliments(poids_unite_g, kcal_100g, proteines_100g, glucides_100g, lipides_100g)))"
      )
      .gte("date", debut)
      .lte("date", aujourdhui),
    getDatesEntrainement(debut, aujourdhui),
    getJoursLibres(debut, aujourdhui),
  ]).catch((erreur: unknown) => ({ erreur }));

  const erreur = "erreur" in lectures ? lectures.erreur : (lectures[0].error ?? lectures[1].error);
  if ("erreur" in lectures || erreur) {
    // Message brut du driver jamais affiché (loggé pour le diagnostic).
    console.error("BilanContenu: échec de chargement", erreur);
    return <ErrorInlineRefresh message="Impossible de charger le bilan." />;
  }

  const [objectifs, repas, datesEntrainement, joursLibres] = lectures;
  const cibles: Record<JourType, CiblesJour | null> = { repos: null, entrainement: null };
  for (const o of objectifs.data ?? []) {
    if (estJourType(o.jour_type)) cibles[o.jour_type] = { kcal: o.kcal_cible, proteines: o.proteines_cible_g };
  }

  if (!cibles.repos && !cibles.entrainement) {
    return (
      <div className={`${card} flex flex-col items-start gap-2`}>
        <p className="text-body font-bold text-ink">Aucun objectif défini.</p>
        <p className="text-small text-ink-2 text-pretty">
          Définis tes objectifs de kcal et de protéines dans le Carnet alimentaire pour suivre les jours où tes cibles sont atteintes.
        </p>
        <TransitionLink href="/nutrition/journal?from=bilan" className={linkButton}>
          Ouvrir le Carnet alimentaire
        </TransitionLink>
      </div>
    );
  }

  const jours = construireBilan({
    aujourdhui,
    nbJours: NB_JOURS_FENETRE,
    entrees: repas.data ?? [],
    datesEntrainement,
    cibles,
    joursLibres,
  });
  const semaine = jours.slice(-NB_JOURS_SEMAINE);
  const mois = jours.slice(-NB_JOURS_MOIS);
  const serie = serieEnCours(jours);
  const taux7 = tauxReussite(semaine);
  const taux30 = tauxReussite(mois);

  return (
    <>
      <SectionBilan titre="7 derniers jours">
        <div className={carteBilan}>
          <BandeSemaine jours={semaine} />
          <div className="flex flex-col gap-1.5">
            <ResumeTaux {...taux7} periode="7 jours" />
            <LigneSerie jours={serie.jours} tronquee={serie.tronquee} />
          </div>
        </div>
        {/* Détail jour par jour dans le même bloc (autrefois « Détail de la semaine ») :
            une seule lecture de la semaine glissante. */}
        <DetailJours jours={semaine} />
      </SectionBilan>

      <SectionBilan titre="30 derniers jours">
        <div className={carteBilan}>
          <CalendrierMois jours={mois} />
          <LegendeStatuts />
          <ResumeTaux {...taux30} periode="30 jours" />
        </div>
      </SectionBilan>
    </>
  );
}
