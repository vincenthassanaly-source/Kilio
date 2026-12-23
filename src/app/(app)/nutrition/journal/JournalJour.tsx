import { createAdminClient } from "@/lib/supabase/admin";
import { vueRepas } from "@/lib/nutrition/vue-repas";
import { eyebrow } from "@/lib/ui";
import { ObjectifForm } from "./ObjectifForm";
import type { JournalEntryView } from "./JournalEntriesList";
import { JournalRepas } from "./JournalRepas";
import { JournalJourAnime } from "./JournalSwipeWrapper";
import { JourNavigation } from "./JournalNavigationJour";
import { AjoutRepasBouton } from "./AjoutRepasBouton";
import { lireJourJournal, type JournalSearchParams } from "./jour";
import { getDatesEntrainement } from "@/app/actions/journal";
import { getJoursLibres } from "@/app/actions/jours-libres";
import { jourTypePourDate } from "@/lib/nutrition/planning";

// Parties du Journal qui dépendent du jour affiché (URL ou date du jour),
// chacune rendue sous son propre <Suspense> par page.tsx.

export async function JournalDateLibelle({ searchParams }: { searchParams: JournalSearchParams }) {
  const { date } = await lireJourJournal(searchParams);
  const dateLabel = new Date(`${date}T00:00:00Z`).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    // La date ISO est lue à minuit UTC : formatée en UTC, elle ne recule
    // jamais d'un jour selon le fuseau du serveur.
    timeZone: "UTC",
  });
  return <p className={`${eyebrow} first-letter:uppercase`}>{dateLabel}</p>;
}

export async function JournalJourNavigation({ searchParams }: { searchParams: JournalSearchParams }) {
  return <JourNavigation jour={await lireJourJournal(searchParams)} />;
}

export async function JournalJour({ searchParams }: { searchParams: JournalSearchParams }) {
  const { date, depuisBilan, aujourdhui } = await lireJourJournal(searchParams);
  const estAujourdhui = date === aujourdhui;
  const supabase = createAdminClient();

  const [{ data: objectifs, error: erreurObjectifs }, datesEntrainement, joursLibres, { data: entries, error: erreurEntrees }] = await Promise.all([
    supabase.from("objectifs_nutritionnels").select("*"),
    getDatesEntrainement(date, date),
    getJoursLibres(date, date),
    supabase
      .from("journal_repas")
      .select(
        "*, aliment:aliments(*), recette:recettes(id, nom, portions, kcal_portion, proteines_portion, glucides_portion, lipides_portion, recette_ingredients(quantite, unite, aliment:aliments(poids_unite_g, kcal_100g, proteines_100g, glucides_100g, lipides_100g)))"
      )
      .eq("date", date)
      // Sans ordre, Postgres renvoie un repas corrigé en dernier : la liste changeait d'ordre.
      .order("created_at")
      .order("id"),
  ]);

  // Une panne ne doit pas se lire comme un journal vide : on laisse l'error
  // boundary du segment proposer « Réessayer ».
  if (erreurObjectifs || erreurEntrees) throw new Error("Journal illisible");

  // Une entrée sans `aliment` ni `recette` est orpheline (référence supprimée
  // en base) : vueRepas renvoie null et on l'ignore plutôt que de planter.
  const views: JournalEntryView[] = (entries ?? []).flatMap((entry) => {
    const vue = vueRepas(entry);
    return vue
      ? [
          {
            id: entry.id,
            moment: entry.moment,
            cle: entry.aliment ? `aliment:${entry.aliment_id}` : `recette:${entry.recette_id}`,
            quantite: Number(entry.quantite),
            ...vue,
          },
        ]
      : [];
  });

  const jourType = jourTypePourDate(date, datesEntrainement);
  const objectifRepos = objectifs?.find((o) => o.jour_type === "repos") ?? null;
  const objectifEntrainement = objectifs?.find((o) => o.jour_type === "entrainement") ?? null;
  const objectif = jourType === "entrainement" ? objectifEntrainement : objectifRepos;

  const cible = objectif
    ? {
        kcal: objectif.kcal_cible,
        proteines: objectif.proteines_cible_g,
        glucides: objectif.glucides_cible_g,
        lipides: objectif.lipides_cible_g,
      }
    : null;

  return (
    <>
    <JournalJourAnime key={date} date={date} depuisBilan={depuisBilan}>
      <div className="flex flex-col gap-5">
        <JournalRepas
          entries={views}
          cible={cible}
          date={date}
          estAujourdhui={estAujourdhui}
          jourType={jourType}
          jourLibre={joursLibres.includes(date)}
          objectifs={<ObjectifForm repos={objectifRepos} entrainement={objectifEntrainement} />}
        />
        {/* Réserve la place du bouton flottant pour ne jamais masquer la
            dernière entrée. */}
        <div aria-hidden="true" style={{ height: "calc(4rem + var(--decalage-seance, 0px))" }} />
      </div>
    </JournalJourAnime>
    {/* Hors de JournalJourAnime : son glissement (transform) décalerait un
        élément `fixed` le temps de l'animation. */}
    <AjoutRepasBouton date={date} estAujourdhui={estAujourdhui} />
    </>
  );
}
