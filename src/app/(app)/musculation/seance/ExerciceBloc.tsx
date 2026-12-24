"use client";

import { useRef, useState } from "react";
import { vibrate } from "@/lib/haptics";
import {
  CHAMPS_PAR_MODE,
  dureeEnMinutes,
  LIMITES_CHAMP,
  minutesVersSecondes,
  secondesVersMinutes,
  TYPES_SERIE,
  TYPE_SERIE_LABELS,
  type ChampSerie,
  type ModeSaisie,
  type TypeSerie,
} from "@/lib/musculation/constantes";
import {
  formaterMinutes,
  libellePrecedent,
  libelleSerie,
  type ExerciceBrouillon,
  type SerieBrouillon,
} from "@/lib/musculation/seance";
import { libelleRecords, recordsBattus } from "@/lib/musculation/stats";
import { deverrouillerAudio } from "@/lib/musculation/useMinuteurRepos";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { AnimationMiniature } from "../AnimationExercice";
import { ChampNombre } from "./ChampNombre";
import { ghostButton, metaText, nameText, secondaryButton, zoneTapPill } from "@/lib/ui";
import { CheckIcon } from "@/components/icons";

type Champs = Partial<Pick<SerieBrouillon, "poids" | "reps" | "duree" | "distance" | "vitesse" | "type">>;

// Ligne du menu d'options : cible tactile de 48 px, séparateur fin entre les lignes.
const ligneMenu =
  "flex min-h-12 items-center gap-3 border-t border-line px-3.5 text-left text-body font-medium text-ink transition-colors hover:bg-surface active:bg-surface disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kcal";

function IconeMenu({ d }: { d: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d={d} />
    </svg>
  );
}

const CLE_SERIE = { poids_kg: "poids", reps: "reps", duree_s: "duree", distance_m: "distance", vitesse_kmh: "vitesse" } as const;
const LARGEUR_CHAMP: Record<ChampSerie, string> = { poids_kg: "68px", reps: "60px", duree_s: "68px", distance_m: "72px", vitesse_kmh: "72px" };

function enteteChamp(champ: ChampSerie, mode: ModeSaisie): string {
  if (champ === "poids_kg") return mode === "poids_corps_reps" ? "+kg" : "kg";
  if (champ === "reps") return "reps";
  if (champ === "duree_s") return mode === "duree_vitesse" ? "min" : "sec";
  if (champ === "vitesse_kmh") return "km/h";
  return "m";
}

function libelleAccessible(champ: ChampSerie, rang: number, mode: ModeSaisie): string {
  if (champ === "poids_kg") {
    return mode === "poids_corps_reps"
      ? `Poids ajouté (négatif si assisté) de la série ${rang}, en kilos`
      : `Poids de la série ${rang}, en kilos`;
  }
  if (champ === "reps") return `Répétitions de la série ${rang}`;
  if (champ === "duree_s") return `Durée de la série ${rang}, en ${mode === "duree_vitesse" ? "minutes" : "secondes"}`;
  if (champ === "vitesse_kmh") return `Vitesse de la série ${rang}, en kilomètres par heure`;
  return `Distance de la série ${rang}, en mètres`;
}

const IconeCoche = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

/** Un exercice de la séance : en-tête, tableau des séries (précédent, saisie, ✓) et actions. */
export function ExerciceBloc({
  exercice,
  onModifierSerie,
  onBasculer,
  onAjouterSerie,
  onRetirerDerniereSerie,
  onRetirerExercice,
  onReposExercice,
  onRemplacer,
  onDeplacer,
  premier = false,
  dernier = false,
  edition = false,
}: {
  exercice: ExerciceBrouillon;
  onModifierSerie: (cle: string, serieId: string, champs: Champs) => void;
  onBasculer: (cle: string, serieId: string) => void;
  onAjouterSerie: (cle: string) => void;
  onRetirerDerniereSerie: (cle: string) => void;
  onRetirerExercice: (cle: string) => void;
  onReposExercice: (cle: string, deltaS: number) => void;
  /** Séance en cours : ouvre le catalogue pour remplacer cet exercice. */
  onRemplacer?: (cle: string) => void;
  /** Séance en cours : décale l'exercice d'un cran (-1 haut, 1 bas). */
  onDeplacer?: (cle: string, sens: -1 | 1) => void;
  premier?: boolean;
  dernier?: boolean;
  /** Séance passée : toutes les séries sont faites, pas de case à cocher (ni de minuteur). */
  edition?: boolean;
}) {
  const [options, setOptions] = useState(false);
  // Geste qui effacerait des séries validées, en attente de confirmation.
  const [aConfirmer, setAConfirmer] = useState<"exercice" | "remplacer" | "serie" | null>(null);
  // Série dont le sélecteur de type (normale, échauffement…) est ouvert.
  const [typeOuvertPour, setTypeOuvertPour] = useState<string | null>(null);
  // Horodatage du dernier tap sur un ✓ : un double tap involontaire ne doit pas valider puis annuler la série.
  const dernierTap = useRef<{ id: string; t: number } | null>(null);
  const { mode, cle } = exercice;
  const champs = CHAMPS_PAR_MODE[mode];
  // Marche (durée + vitesse) : une seule ligne, ni ajout de série ni repos.
  const uneLigne = mode === "duree_vitesse";

  const colonnes = ["40px", ...(edition ? [] : ["minmax(0,1fr)"]), ...champs.map((c) => LARGEUR_CHAMP[c]), ...(edition ? [] : ["48px"])].join(" ");
  const entete = "text-center text-caption font-semibold uppercase tracking-wide text-ink-3";
  const faites = exercice.series.filter((s) => s.fait).length;
  // Records battus par les séries validées (les autres sont traitées comme un échauffement : ignorées).
  const battus = edition
    ? []
    : recordsBattus(
        exercice.series.map((s) => (s.fait ? s : { ...s, type: "echauffement" as const })),
        exercice.records,
      );

  return (
    <section
      className="flex flex-col gap-3 rounded-card border border-line bg-surface p-3.5 shadow-card"
      aria-label={exercice.nom}
    >
      <header className="flex items-center gap-3">
        <AnimationMiniature animation={exercice.animation} nom={exercice.nom} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={`${nameText} !whitespace-normal`}>{exercice.nom}</span>
          <span className={metaText}>
            {faites}/{exercice.series.length} séries · repos {formaterMinutes(exercice.reposS)}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setOptions((o) => !o)}
          aria-expanded={options}
          aria-label={`Options de ${exercice.nom}`}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-2 transition-[color,background-color,transform] hover:bg-surface-alt active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="5" cy="12" r="1.8" />
            <circle cx="12" cy="12" r="1.8" />
            <circle cx="19" cy="12" r="1.8" />
          </svg>
        </button>
      </header>

      {options && (
        <div
          role="group"
          aria-label={`Options de ${exercice.nom}`}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOptions(false);
          }}
          className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface-alt"
        >
          {!uneLigne && (
          <div className="flex items-center gap-2 px-3.5 py-2">
            <span className="mr-auto text-label font-medium text-ink">Repos prévu</span>
            <button
              type="button"
              className={`${ghostButton} !bg-surface`}
              onClick={() => onReposExercice(cle, -15)}
              aria-label="Retirer 15 secondes de repos"
            >
              −15 s
            </button>
            <span className="min-w-[48px] text-center text-body font-semibold tabular-nums text-ink" aria-live="polite">
              {formaterMinutes(exercice.reposS)}
            </span>
            <button
              type="button"
              className={`${ghostButton} !bg-surface`}
              onClick={() => onReposExercice(cle, 15)}
              aria-label="Ajouter 15 secondes de repos"
            >
              +15 s
            </button>
          </div>
          )}

          {onDeplacer && (
            <button type="button" className={ligneMenu} onClick={() => onDeplacer(cle, -1)} disabled={premier}>
              <IconeMenu d="M12 19V5m0 0-6 6m6-6 6 6" />
              Monter l&apos;exercice
            </button>
          )}
          {onDeplacer && (
            <button type="button" className={ligneMenu} onClick={() => onDeplacer(cle, 1)} disabled={dernier}>
              <IconeMenu d="M12 5v14m0 0 6-6m-6 6-6-6" />
              Descendre l&apos;exercice
            </button>
          )}
          {onRemplacer && (
            <button
              type="button"
              className={ligneMenu}
              onClick={() => {
                if (faites > 0) return setAConfirmer("remplacer");
                setOptions(false);
                onRemplacer(cle);
              }}
            >
              <IconeMenu d="M7 7h11m0 0-3-3m3 3-3 3M17 17H6m0 0 3-3m-3 3 3 3" />
              Remplacer l&apos;exercice
            </button>
          )}
          {!uneLigne && (
            <button
              type="button"
              className={ligneMenu}
              // En modification d'une séance passée, tout est « fait » et rien n'est écrit avant « Enregistrer ».
              onClick={() => (!edition && exercice.series.at(-1)?.fait ? setAConfirmer("serie") : onRetirerDerniereSerie(cle))}
              disabled={exercice.series.length <= 1}
            >
              <IconeMenu d="M5 12h14" />
              Retirer la dernière série
            </button>
          )}
          <button
            type="button"
            className={`${ligneMenu} !text-ink-2 hover:!text-alert focus-visible:!text-alert`}
            onClick={() => (faites > 0 ? setAConfirmer("exercice") : onRetirerExercice(cle))}
          >
            <IconeMenu d="M4 7h16M10 11v6m4-6v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
            Retirer l&apos;exercice
          </button>
        </div>
      )}

      <ConfirmDialog
        open={aConfirmer !== null}
        titre={aConfirmer === "serie" ? "Retirer la dernière série ?" : aConfirmer === "remplacer" ? "Remplacer l'exercice ?" : "Retirer l'exercice ?"}
        confirmer={aConfirmer === "serie" ? "Retirer la série" : aConfirmer === "remplacer" ? "Choisir un autre exercice" : "Retirer l'exercice"}
        // Rien n'est perdu tant qu'un autre exercice n'est pas choisi : pas de rouge.
        destructif={aConfirmer !== "remplacer"}
        onClose={() => setAConfirmer(null)}
        onConfirm={() => {
          setAConfirmer(null);
          if (aConfirmer === "serie") return onRetirerDerniereSerie(cle);
          if (aConfirmer === "exercice") return onRetirerExercice(cle);
          setOptions(false);
          onRemplacer?.(cle);
        }}
      >
        <p>
          {aConfirmer === "serie"
            ? "Cette série est validée : elle sera perdue."
            : faites > 1
            ? `${faites} séries validées sur ${exercice.nom} seront perdues.`
            : `1 série validée sur ${exercice.nom} sera perdue.`}
        </p>
      </ConfirmDialog>

      <div className="flex flex-col gap-1.5">
        <div className="grid items-end gap-2" style={{ gridTemplateColumns: colonnes, justifyContent: edition ? "space-between" : undefined }} aria-hidden="true">
          <span className={entete}>Série</span>
          {!edition && <span className={entete}>Précédent</span>}
          {champs.map((c) => (
            <span key={c} className={entete}>
              {enteteChamp(c, mode)}
            </span>
          ))}
          {!edition && (
            <span className={`${entete} flex items-center justify-center`}>
              <CheckIcon size={12} />
              <span className="sr-only">Fait</span>
            </span>
          )}
        </div>

        {exercice.series.map((serie, index) => {
          const estTravail = serie.type !== "echauffement";
          // Rang parmi les séries de travail : sert au repère « Précédent » (les
          // échauffements n'en ont pas) et au libellé accessible.
          const ordinalTravail = exercice.series.slice(0, index).filter((s) => s.type !== "echauffement").length;
          const precedent = estTravail ? exercice.precedent[ordinalTravail] : undefined;
          const rang = estTravail ? ordinalTravail + 1 : index + 1;
          const typeOuvert = typeOuvertPour === serie.id;
          return (
            <div key={serie.id} data-serie-id={serie.id} className="flex flex-col gap-1.5">
              <div
                className={`grid items-center gap-2 rounded-2xl px-1 py-1 transition-colors ${serie.fait && !edition ? "bg-kcal-soft" : ""}`}
                style={{ gridTemplateColumns: colonnes, justifyContent: edition ? "space-between" : undefined }}
              >
                <button
                  type="button"
                  aria-expanded={typeOuvert}
                  aria-label={`Type de la série ${index + 1} : ${TYPE_SERIE_LABELS[serie.type]}`}
                  onClick={() => setTypeOuvertPour(typeOuvert ? null : serie.id)}
                  className={`h-11 rounded-xl text-center text-label font-semibold tabular-nums transition-transform active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal ${
                    serie.type === "normale" ? "text-ink-2" : "bg-surface-alt text-kcal"
                  }`}
                >
                  {libelleSerie(exercice.series, index)}
                  {serie.type === "dropset" && <span aria-hidden="true">↓</span>}
                  {serie.type === "echec" && <span aria-hidden="true">!</span>}
                </button>
                {!edition && (
                  <span className="min-w-0 break-words text-center text-small leading-tight tabular-nums text-ink-2">
                    {libellePrecedent(mode, precedent)}
                  </span>
                )}
                {champs.map((champ) => {
                  const cleSerie = CLE_SERIE[champ];
                  const enMinutes = dureeEnMinutes(mode, champ);
                  const valeurSerie = serie[cleSerie] ?? null;
                  const limites = LIMITES_CHAMP[champ];
                  const facteur = enMinutes ? 60 : 1;
                  return (
                    <ChampNombre
                      key={champ}
                      min={limites.min / facteur}
                      max={limites.max / facteur}
                      valeur={enMinutes ? secondesVersMinutes(valeurSerie) : valeurSerie}
                      entier={champ === "reps" || (champ === "duree_s" && !enMinutes)}
                      signe={champ === "poids_kg" && mode === "poids_corps_reps"}
                      libelle={libelleAccessible(champ, rang, mode)}
                      onChange={(valeur) => onModifierSerie(cle, serie.id, { [cleSerie]: enMinutes ? minutesVersSecondes(valeur) : valeur })}
                    />
                  );
                })}
                {!edition && (
                  <button
                    type="button"
                    aria-pressed={serie.fait}
                    aria-label={serie.fait ? `Annuler la série ${index + 1}` : `Valider la série ${index + 1}`}
                    onClick={() => {
                      const maintenant = Date.now();
                      const precedentTap = dernierTap.current;
                      dernierTap.current = { id: serie.id, t: maintenant };
                      if (precedentTap && precedentTap.id === serie.id && maintenant - precedentTap.t < 400) return;
                      if (!serie.fait) {
                        deverrouillerAudio();
                        vibrate(15);
                        // Un record battu n'est signalé qu'une fois : la ligne « Nouveau record » sous la série.
                      }
                      onBasculer(cle, serie.id);
                    }}
                    className={`flex h-12 w-12 items-center justify-center rounded-xl border-2 transition-[color,background-color,border-color,transform] active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 ${
                      serie.fait ? "border-kcal bg-kcal text-on-kcal" : "border-control-border text-transparent"
                    }`}
                  >
                    <IconeCoche />
                  </button>
                )}
              </div>
              {battus[index]?.length > 0 && serie.fait && (
                <p className="px-1 text-small font-semibold text-kcal" role="status">
                  Nouveau record : {libelleRecords(battus[index])}
                </p>
              )}
              {typeOuvert && (
                <div className="flex flex-wrap gap-x-2 gap-y-4 px-1 py-1" role="group" aria-label={`Type de la série ${index + 1}`}>
                  {TYPES_SERIE.map((type: TypeSerie) => (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={serie.type === type}
                      onClick={() => {
                        onModifierSerie(cle, serie.id, { type });
                        setTypeOuvertPour(null);
                      }}
                      className={`${zoneTapPill} rounded-full px-3.5 py-1.5 text-small font-semibold transition-[color,background-color,transform] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 ${
                        serie.type === type ? "bg-kcal text-on-kcal" : "bg-surface-alt text-ink-2"
                      }`}
                    >
                      {TYPE_SERIE_LABELS[type]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!uneLigne && (
        <button type="button" className={`${secondaryButton} h-11 !py-0 text-label`} onClick={() => onAjouterSerie(cle)}>
          + Ajouter une série
        </button>
      )}
    </section>
  );
}
