"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { getResumeNutritionJour } from "@/app/actions/journal";
import { queryKeys } from "@/lib/query/keys";
import { repasRestants, type Restant } from "@/lib/aujourdhui/compute";
import { severiteDepassement, type SeveriteDepassement } from "@/lib/nutrition/bilan";
import { card, sectionTitle } from "@/lib/ui";
import { ErrorInline } from "@/components/ErrorInline";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { AttenteReseau } from "./AttenteReseau";

// Même règle graduée que le Journal (ResumeJour.tsx) : jusqu'à +10 % le
// dépassement reste ambre, seul un écart net passe au rouge d'alerte. Le
// « + » devant la valeur marque le dépassement sans dépendre de la couleur.
function couleurSeverite(sev: SeveriteDepassement): string {
  if (sev === "marque") return "text-alert";
  if (sev === "leger") return "text-warning";
  return "text-ink";
}

function Macro({ lettre, restant, severite }: { lettre: string; restant: Restant; severite: SeveriteDepassement }) {
  return (
    <div className="flex flex-col">
      <dt className="text-micro font-semibold text-ink-3">{lettre}</dt>
      <dd className={`text-label font-semibold tabular-nums ${couleurSeverite(restant.depasse ? severite : "ok")}`}>
        {restant.depasse ? "+" : ""}
        {restant.valeur} g
      </dd>
    </div>
  );
}

/**
 * Ce qu'il reste à manger aujourd'hui (kcal et macros) par rapport à la cible
 * du type de jour. Sans objectif défini, la carte invite à en créer un plutôt
 * que d'inventer une cible.
 */
export function RepasRestantsCard({ today }: { today: string }) {
  const { data: resume, isError, isPaused, refetch } = useQuery({
    queryKey: queryKeys.resumeNutrition(today),
    queryFn: () => getResumeNutritionJour(today),
  });

  if (isError && !resume) {
    return (
      <div className={card}>
        <ErrorInline message="Repas indisponibles pour le moment." retry={() => void refetch()} />
      </div>
    );
  }

  // Pas encore lu n'est pas « 0 kcal, objectif à définir ».
  if (!resume) {
    if (isPaused) return <AttenteReseau quoi="Tes repas se chargeront" />;
    return (
      <div className={`${card} flex flex-col gap-2`}>
        <Skeleton className="h-3.5 w-1/4" />
        <Skeleton className="h-5 w-1/2" />
      </div>
    );
  }

  const reste = repasRestants(resume.consomme, resume.kcalGoal, resume.macroGoals);
  // Gravité du dépassement, lue sur le consommé et la cible (et non sur le reste arrondi).
  const severite =
    resume.kcalGoal !== null && resume.macroGoals !== null
      ? {
          kcal: severiteDepassement(resume.consomme.kcal, resume.kcalGoal),
          proteines: severiteDepassement(resume.consomme.proteines, resume.macroGoals.proteines),
          glucides: severiteDepassement(resume.consomme.glucides, resume.macroGoals.glucides),
          lipides: severiteDepassement(resume.consomme.lipides, resume.macroGoals.lipides),
        }
      : null;

  return (
    <Link
      href="/nutrition/journal"
      // Carte entièrement lien : retour en teinte, pas d'échelle (DESIGN.md, Cards).
      className={`${card} flex flex-col gap-2.5 transition-colors duration-150 ease-[var(--ease-out)] hover:bg-surface-alt active:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className={sectionTitle}>Repas</h2>
        <span className="text-small font-semibold text-kcal">Ajouter un repas</span>
      </div>
      {resume.jourLibre ? (
        <p className="text-label leading-snug text-ink-2">
          <span className="font-display text-heading font-semibold tracking-[-0.02em] text-ink">Jour libre</span>
          <br />
          {Math.round(resume.consomme.kcal)} kcal saisies · pas de limite aujourd&apos;hui
        </p>
      ) : reste && severite ? (
        <>
          <p className={`text-label tabular-nums ${couleurSeverite(reste.kcal.depasse ? severite.kcal : "ok")}`}>
            <span className="font-display text-heading font-semibold tracking-[-0.02em]">{reste.kcal.valeur}</span>{" "}
            kcal {reste.kcal.depasse ? "au-dessus de l'objectif" : "restantes"}
          </p>
          <dl className="grid grid-cols-3 gap-3">
            <Macro lettre="Protéines" restant={reste.proteines} severite={severite.proteines} />
            <Macro lettre="Glucides" restant={reste.glucides} severite={severite.glucides} />
            <Macro lettre="Lipides" restant={reste.lipides} severite={severite.lipides} />
          </dl>
        </>
      ) : (
        <p className="text-label text-ink-2">
          {Math.round(resume.consomme.kcal)} kcal aujourd&apos;hui · objectif à définir
        </p>
      )}
    </Link>
  );
}
