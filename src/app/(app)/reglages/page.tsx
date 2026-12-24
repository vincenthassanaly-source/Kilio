import { connection } from "next/server";
import { getReglagesBriefing } from "@/app/actions/briefing";
import { getReglagesNettoyage } from "@/app/actions/nettoyage";
import { ErrorInlineRefresh } from "@/components/ErrorInlineRefresh";
import { TransitionLink } from "@/components/TransitionLink";
import { screenTitle, sectionTitle } from "@/lib/ui";
import { AlertesNutritionRow } from "./AlertesNutritionRow";
import { AppearanceRow } from "./AppearanceRow";
import { BriefingRow } from "./BriefingRow";
import { NettoyageAutoRow } from "./NettoyageAutoRow";
import { RevueHebdoRow } from "./RevueHebdoRow";
import { BandeauNotificationsEteintes, NotificationsProvider } from "./NotificationsContext";
import { NotificationsRow } from "./NotificationsRow";
import { Pastille, ReglageEntete } from "./ReglageUi";
import { VidageRow } from "./VidageRow";
import { BackLink } from "@/components/BackLink";
import { HREF_PLUS_EDITION } from "../plus/paramEdition";

function NavigationIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent-kcal)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}

// Une lecture en échec ne prive que ses propres lignes : le thème, la navigation et
// les notifications ne dépendent pas de la base et restent réglables.
async function lireOuNull<T>(lecture: () => Promise<T>): Promise<T | null> {
  try {
    return await lecture();
  } catch (erreur) {
    console.error("Réglages : lecture impossible", erreur);
    return null;
  }
}

export default async function ReglagesPage() {
  await connection();
  const [reglagesNettoyage, reglagesBriefing] = await Promise.all([
    lireOuNull(getReglagesNettoyage),
    lireOuNull(getReglagesBriefing),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <BackLink href="/plus">Plus</BackLink>
      <h1 className={screenTitle}>Réglages</h1>

      <section aria-labelledby="reglages-preferences" className="flex flex-col gap-2.5">
        <h2 id="reglages-preferences" className={sectionTitle}>Préférences</h2>
        <div className="rounded-card border border-line bg-surface px-4 shadow-card">
          {/* Ouvre Plus déjà en mode édition (tuiles qui tremblent, bouton
              « Terminé ») : plus besoin de deviner l'appui long. */}
          <TransitionLink
            href={HREF_PLUS_EDITION}
            className="-mx-2 block rounded-xl px-2 py-3.5 transition-colors hover:bg-surface-alt active:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal"
          >
            <ReglageEntete
              icone={
                <Pastille>
                  <NavigationIcon />
                </Pastille>
              }
              titre="Personnaliser la navigation"
              action={
                <span className="shrink-0 text-ink-3" aria-hidden="true">
                  <ChevronIcon />
                </span>
              }
            />
          </TransitionLink>
          <div className="border-t border-line">
            <AppearanceRow />
          </div>
        </div>
      </section>

      <section aria-labelledby="reglages-rappels" className="flex flex-col gap-2.5">
        <h2 id="reglages-rappels" className={sectionTitle}>Rappels</h2>
        <div className="rounded-card border border-line bg-surface px-4 shadow-card">
          <NotificationsProvider>
            <NotificationsRow />
            {reglagesBriefing ? (
              <>
                <BandeauNotificationsEteintes />
                <BriefingRow reglages={reglagesBriefing} />
                <RevueHebdoRow reglages={reglagesBriefing} />
                <AlertesNutritionRow reglages={reglagesBriefing} />
                <VidageRow reglages={reglagesBriefing} />
              </>
            ) : (
              <div className="pb-4">
                <ErrorInlineRefresh message="Tes rappels n'ont pas pu être chargés." />
              </div>
            )}
          </NotificationsProvider>
        </div>
      </section>

      <section aria-labelledby="reglages-donnees" className="flex flex-col gap-2.5">
        <h2 id="reglages-donnees" className={sectionTitle}>Données</h2>
        <div className="rounded-card border border-line bg-surface px-4 shadow-card">
          {reglagesNettoyage ? (
            <NettoyageAutoRow reglages={reglagesNettoyage} />
          ) : (
            <div className="py-4">
              <ErrorInlineRefresh message="Le nettoyage automatique n'a pas pu être chargé." />
            </div>
          )}
        </div>
      </section>

      {/* Même structure que les sections au-dessus (section + h2 lié, carte
          à lignes séparées par un filet) : les astuces se lisent dans le
          même rythme que les réglages. */}
      <section aria-labelledby="reglages-astuces" className="flex flex-col gap-2.5">
        <h2 id="reglages-astuces" className={sectionTitle}>Astuces</h2>
        <ul className="rounded-card border border-line bg-surface px-4 text-label leading-snug text-ink-2 shadow-card [&>li]:py-3.5 [&>li+li]:border-t [&>li+li]:border-line">
          <li>
            <strong className="font-semibold text-ink">Balayer</strong> l&apos;écran à gauche ou à droite pour passer d&apos;un onglet de la barre du bas à l&apos;autre.
          </li>
          <li>
            <strong className="font-semibold text-ink">Appui long</strong> sur une tuile de « Plus » pour la réorganiser ou l&apos;épingler en barre du bas.
          </li>
          <li>
            <strong className="font-semibold text-ink">« Ajoute… »</strong> sous la recherche : écris une phrase libre (« dentiste jeudi 14 h »), rien n&apos;est créé avant ta validation.
          </li>
          <li>
            <strong className="font-semibold text-ink">Jour d&apos;entraînement</strong> : la bascule se trouve dans la carte Séances de l&apos;écran du jour.
          </li>
        </ul>
      </section>
    </div>
  );
}
