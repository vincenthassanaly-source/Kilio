"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  changerStatutIdee,
  modifierIdee,
  supprimerIdee,
  type Idee,
  type IdeeAvecVersions,
  type VersionIdee,
} from "@/app/actions/opinions";
import { SegmentedControl } from "@/components/SegmentedControl";
import { showToast } from "@/components/toast/toast-store";
import { useBackClose } from "@/hooks/useBackClose";
import { useViewTransitionNavigate } from "@/hooks/useViewTransitionNavigate";
import { runAction } from "@/lib/actions/runAction";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import {
  ARGUMENTS_MAX,
  AXES,
  CONVICTIONS,
  LIBELLE_CONVICTION,
  LIBELLE_STATUT,
  LIBELLE_THEME,
  PHRASE_CONVICTION,
  POSITION_MAX,
  SOURCE_MAX,
  THEMES,
  champsIdentiques,
  estConviction,
  estTheme,
  formaterScore,
  type Axe,
  type ChampsIdee,
  type Statut,
} from "@/lib/opinions/types";
import { fusionnerSaisie, garderBrouillonIdee, lireBrouillonIdee, oublierBrouillonIdee } from "@/lib/opinions/brouillon";
import { nettoyerChamps } from "@/lib/opinions/validation";
import { queryKeys } from "@/lib/query/keys";
import { card, dangerButton, errorText, input, label, pillTag, primaryButton, screenTitle, secondaryButton, sectionTitle, textButton } from "@/lib/ui";
import { Champ, LigneScore } from "../ChampsFormulaire";
import { StatutPill } from "../StatutPill";
import { Chevron } from "../Chevron";
import { BackLink } from "@/components/BackLink";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { lienRetourOpinions } from "@/lib/opinions/url";
import { desactiveFige, desactiveSansFond, resumeRepliable } from "../styles";

function resumeScores(version: VersionIdee): string {
  const parties = AXES.flatMap((axe) => {
    const score = version.scores[axe.id];
    return score === null ? [] : [`${axe.label} ${formaterScore(score)}`];
  });
  return parties.length > 0 ? parties.join(" · ") : "Aucun axe renseigné";
}

function dateVersion(iso: string): string {
  return format(new Date(iso), "d MMMM yyyy 'à' HH'h'mm", { locale: fr });
}

function champsDe(idee: IdeeAvecVersions): ChampsIdee {
  const { position, theme, conviction, arguments_pour, arguments_contre, source, scores } = idee;
  return { position, theme, conviction, arguments_pour, arguments_contre, source, scores: { ...scores } };
}

export function IdeeEditor({ idee }: { idee: IdeeAvecVersions }) {
  const queryClient = useQueryClient();
  const navigate = useViewTransitionNavigate();
  const [initiale, setInitiale] = useState(() => champsDe(idee));
  // Saisie laissée en quittant l'écran par la barre du bas, si Next n'a pas gardé
  // l'écran en mémoire (il n'en garde que quelques-uns) : reprise, reportée sur la version actuelle de l'idée.
  const [saisie, setSaisie] = useState(() => {
    const garde = lireBrouillonIdee(idee.id);
    return garde ? fusionnerSaisie(garde.base, garde.saisie, initiale) : initiale;
  });
  const [reprise, setReprise] = useState(() => !champsIdentiques(saisie, initiale));
  const [erreur, setErreur] = useState<string | null>(null);
  // Erreur d'un changement de statut : affichée dans la section Statut, là où l'on a tapé.
  const [erreurStatut, setErreurStatut] = useState<string | null>(null);
  const [quitter, setQuitter] = useState(false);
  // Demande venue du bouton Retour du téléphone (son entrée d'historique est déjà consommée).
  const [retourTel, setRetourTel] = useState(false);
  const [enCours, startTransition] = useTransition();

  const statut = idee.statut;
  const modifie = !champsIdentiques(saisie, initiale);

  useEffect(() => {
    if (modifie) garderBrouillonIdee(idee.id, { base: initiale, saisie });
    else oublierBrouillonIdee(idee.id);
  }, [idee.id, modifie, initiale, saisie]);

  // L'écran quitté reste monté, caché (Activity de Next) : sans remise à zéro, la
  // saisie abandonnée réapparaissait en rouvrant l'idée. Elle a lieu une fois
  // l'écran parti, pour ne pas toucher à l'historique pendant la navigation.
  const abandon = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      abandon.current?.();
      abandon.current = null;
    },
    []
  );

  // Saisie en cours : le bouton Retour demande avant de la perdre, comme le lien « Opinions ».
  useBackClose(modifie && !retourTel, () => {
    setRetourTel(true);
    setQuitter(true);
  });

  // L'écran s'ouvre sur la copie en cache puis reçoit la version du serveur (idée
  // retouchée depuis le chat, par exemple) : elle remplace l'ancienne, sauf dans
  // les champs modifiés ici, au lieu d'être écrasée au prochain enregistrement.
  const [recue, setRecue] = useState(idee);
  if (recue !== idee) {
    setRecue(idee);
    const fraiche = champsDe(idee);
    setInitiale(fraiche);
    setSaisie(fusionnerSaisie(initiale, saisie, fraiche));
  }

  function maj<K extends keyof ChampsIdee>(cle: K, valeur: ChampsIdee[K]) {
    setSaisie((s) => ({ ...s, [cle]: valeur }));
  }

  function majScore(axe: Axe, score: number | null) {
    setSaisie((s) => ({ ...s, scores: { ...s.scores, [axe.id]: score } }));
  }

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: queryKeys.opinions });
  }

  // Ce qui vient d'être écrit va aussi dans le cache : si la relecture échoue
  // (réseau faible), rouvrir l'idée ne montre pas l'ancienne version.
  function reporter(partiel: Partial<ChampsIdee & { statut: Statut }>) {
    queryClient.setQueryData<IdeeAvecVersions | null>(queryKeys.opinionsIdee(idee.id), (i) => (i ? { ...i, ...partiel } : i));
    queryClient.setQueryData<Idee[]>(queryKeys.opinions, (liste) =>
      liste?.map((i) => (i.id === idee.id ? { ...i, ...partiel } : i))
    );
  }

  /** `signaler` : où afficher l'échec (près du bouton touché). */
  async function enregistrer(signaler: (message: string) => void): Promise<boolean> {
    if (!saisie.position.trim()) {
      signaler("La position est requise.");
      return false;
    }
    setErreur(null);
    const resultat = await runAction(() => modifierIdee(idee.id, saisie), { silencieux: true });
    if (!resultat.ok) {
      signaler(resultat.error);
      return false;
    }
    setInitiale(saisie);
    setReprise(false);
    const propres = nettoyerChamps(saisie);
    if (typeof propres !== "string") reporter(propres);
    invalidate();
    return true;
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      if (await enregistrer(setErreur)) showToast("Idée enregistrée", 1800);
    });
  }

  function onStatut(nouveau: Statut) {
    if (nouveau === "validee" && !saisie.theme) {
      setErreurStatut("Choisis un thème avant de valider cette idée.");
      return;
    }
    setErreurStatut(null);
    startTransition(async () => {
      // Une idée validée ne peut pas perdre son thème : quand on la sort de
      // « validée », le statut change d'abord, les champs ensuite.
      const champsDAbord = nouveau === "validee";
      if (champsDAbord && modifie && !(await enregistrer(setErreurStatut))) return;
      const resultat = await runAction(() => changerStatutIdee(idee.id, nouveau), { silencieux: true });
      if (!resultat.ok) {
        setErreurStatut(resultat.error);
        return;
      }
      reporter({ statut: nouveau });
      if (!champsDAbord && modifie && !(await enregistrer(setErreurStatut))) return;
      setErreurStatut(null);
      invalidate();
      showToast(`Statut : ${LIBELLE_STATUT[nouveau]}`, 1800);
    });
  }

  // Suppression différée : retour à la liste (où l'idée est masquée), « Annuler »
  // la ramène pendant le délai du toast ; l'idée et son historique de versions
  // ne sont supprimés qu'à l'expiration, même si on quitte l'écran entre-temps.
  function onSupprimer() {
    const extrait = idee.position.length > 40 ? `${idee.position.slice(0, 40).trimEnd()}…` : idee.position;
    supprimerAvecAnnulation({
      texte: `Idée « ${extrait} » supprimée`,
      ariaLabel: `Annuler la suppression de l'idée « ${extrait} »`,
      masque: { type: "idee", id: idee.id },
      masquer: () => navigate(lienRetourOpinions()),
      supprimer: () => supprimerIdee(idee.id),
      erreur: "La suppression de l'idée a échoué. Réessaie.",
      onSupprime: () => {
        oublierBrouillonIdee(idee.id);
        invalidate();
      },
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <BackLink
          href="/opinions"
          onClick={(e) => {
            // Retour à l'onglet et aux filtres quittés ; modifications non
            // enregistrées : on demande avant de les perdre.
            e.preventDefault();
            if (modifie) setQuitter(true);
            else navigate(lienRetourOpinions(), "recule");
          }}
        >
          Opinions
        </BackLink>
        <div className="flex items-center justify-between gap-3">
          <h1 className={screenTitle}>Idée</h1>
          <StatutPill statut={statut} />
        </div>
      </div>

      {idee.origine && (
        <section className={`${card} flex flex-col gap-1`}>
          <p className="text-caption font-semibold text-ink-3">Reprise d&apos;une proposition de parti</p>
          <p className="text-body leading-snug text-ink [overflow-wrap:anywhere]">« {idee.origine.proposition} »</p>
          <p className="text-caption text-ink-2 [overflow-wrap:anywhere]">
            {idee.origine.parti} · {idee.origine.echeance}
          </p>
        </section>
      )}

      {reprise && modifie && (
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <p role="status" className="text-label text-ink-2">
            Tes modifications non enregistrées ont été reprises.
          </p>
          <button type="button" className={textButton} onClick={() => setSaisie(initiale)}>
            Les abandonner
          </button>
        </div>
      )}

      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <section className={`${card} flex flex-col gap-3`}>
          <h2 className={sectionTitle}>Ma position</h2>

          <Champ
            libelle="Position en une phrase"
            aide={
              <span className="tabular-nums">
                {saisie.position.length}/{POSITION_MAX}
              </span>
            }
          >
            {(id) => (
              <textarea
                id={id}
                className={`${input} min-h-24 resize-y`}
                value={saisie.position}
                onChange={(e) => maj("position", e.target.value)}
                maxLength={POSITION_MAX}
                required
              />
            )}
          </Champ>

          <Champ libelle="Thème">
            {(id) => (
              <select
                id={id}
                className={input}
                value={saisie.theme ?? ""}
                onChange={(e) => maj("theme", estTheme(e.target.value) ? e.target.value : null)}
              >
                <option value="">Aucun thème</option>
                {THEMES.map((t) => (
                  <option key={t} value={t}>
                    {LIBELLE_THEME[t]}
                  </option>
                ))}
              </select>
            )}
          </Champ>

          <div className="flex flex-col gap-1.5">
            <span className={label}>Conviction</span>
            <SegmentedControl
              options={CONVICTIONS.map((c) => ({ value: c, label: LIBELLE_CONVICTION[c] }))}
              value={saisie.conviction}
              onChange={(c) => estConviction(c) && maj("conviction", c)}
              ariaLabel="Niveau de conviction"
            />
          </div>
        </section>

        <section className={`${card} flex flex-col gap-3`}>
          <h2 className={sectionTitle}>Arguments</h2>
          <Champ libelle="Pour" aide={<span className="tabular-nums">{saisie.arguments_pour.length}/{ARGUMENTS_MAX}</span>}>
            {(id) => (
              <textarea
                id={id}
                className={`${input} min-h-24 resize-y`}
                value={saisie.arguments_pour}
                onChange={(e) => maj("arguments_pour", e.target.value)}
                maxLength={ARGUMENTS_MAX}
                placeholder="Ce qui me convainc"
              />
            )}
          </Champ>
          <Champ libelle="Contre" aide={<span className="tabular-nums">{saisie.arguments_contre.length}/{ARGUMENTS_MAX}</span>}>
            {(id) => (
              <textarea
                id={id}
                className={`${input} min-h-24 resize-y`}
                value={saisie.arguments_contre}
                onChange={(e) => maj("arguments_contre", e.target.value)}
                maxLength={ARGUMENTS_MAX}
                placeholder="Les objections sérieuses"
              />
            )}
          </Champ>
          <Champ libelle="Source (facultatif)" aide="Lien, livre, vidéo, personne, chiffre…">
            {(id) => (
              <input
                id={id}
                className={input}
                value={saisie.source}
                onChange={(e) => maj("source", e.target.value)}
                maxLength={SOURCE_MAX}
                autoCapitalize="none"
              />
            )}
          </Champ>
        </section>

        <section className={`${card} flex flex-col gap-4`}>
          <div className="flex flex-col gap-1">
            <h2 className={sectionTitle}>Sur les axes</h2>
            <p className="text-caption text-ink-3">
              Ne renseigne que les axes que l&apos;idée touche : « — » veut dire non concerné, « 0 » une position
              centrale assumée.
            </p>
          </div>
          {AXES.map((axe) => (
            <LigneScore key={axe.id} axe={axe} score={saisie.scores[axe.id]} onChange={(s) => majScore(axe, s)} />
          ))}
        </section>

        {erreur && (
          <p className={errorText} role="alert">
            {erreur}
          </p>
        )}

        <button type="submit" className={`${primaryButton} ${desactiveFige}`} disabled={!modifie || enCours} aria-busy={enCours}>
          {enCours ? "Enregistrement…" : modifie ? "Enregistrer" : "Enregistré"}
        </button>
      </form>

      <section className={`${card} flex flex-col gap-3`}>
        <div className="flex flex-col gap-1">
          <h2 className={sectionTitle}>Statut</h2>
          <p className="text-caption text-ink-3">
            {statut === "validee"
              ? "Cette idée compte dans ton profil."
              : "Seules les idées validées comptent dans ton profil. Valider demande un thème."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {statut !== "validee" && (
            <button type="button" className={`${primaryButton} ${desactiveFige}`} disabled={enCours} onClick={() => onStatut("validee")}>
              Valider
            </button>
          )}
          {statut !== "brouillon" && (
            <button type="button" className={`${secondaryButton} hover:bg-surface-alt ${desactiveFige} disabled:hover:bg-surface`} disabled={enCours} onClick={() => onStatut("brouillon")}>
              Remettre en brouillon
            </button>
          )}
          {statut !== "rejetee" && (
            <button type="button" className={`${secondaryButton} hover:bg-surface-alt ${desactiveFige} disabled:hover:bg-surface`} disabled={enCours} onClick={() => onStatut("rejetee")}>
              Rejeter
            </button>
          )}
        </div>
        {erreurStatut && (
          <p className={errorText} role="alert">
            {erreurStatut}
          </p>
        )}
      </section>

      <ConfirmDialog
        open={quitter}
        titre="Quitter sans enregistrer ?"
        confirmer="Quitter sans enregistrer"
        onClose={() => {
          setQuitter(false);
          setRetourTel(false);
        }}
        onConfirm={() => {
          setQuitter(false);
          oublierBrouillonIdee(idee.id);
          abandon.current = () => {
            setSaisie(initiale);
            setReprise(false);
            setRetourTel(false);
          };
          navigate(lienRetourOpinions(), "recule");
        }}
      >
        <p>Tes modifications de cette idée seront perdues.</p>
      </ConfirmDialog>

      {idee.versions.length > 0 && (
        <details className={`${card} group`}>
          <summary className={resumeRepliable}>
            <span className={`${sectionTitle} min-w-0 flex-1`}>Historique de mon avis</span>
            <span className={`${pillTag} shrink-0 tabular-nums`}>
              {idee.versions.length} version{idee.versions.length > 1 ? "s" : ""}
            </span>
            <Chevron />
          </summary>
          <ol className="mt-3 flex flex-col gap-3">
            {idee.versions.map((version) => (
              <li key={version.id} className="flex flex-col gap-1 border-t border-line pt-3">
                <p className="text-caption font-semibold tabular-nums text-ink-3">Remplacée le {dateVersion(version.created_at)}</p>
                <p className="text-body leading-snug text-ink [overflow-wrap:anywhere]">« {version.position} »</p>
                <p className="text-caption text-ink-2">
                  {version.theme ? LIBELLE_THEME[version.theme] : "Sans thème"} · {PHRASE_CONVICTION[version.conviction]} ·{" "}
                  {resumeScores(version)}
                </p>
              </li>
            ))}
          </ol>
        </details>
      )}

      <button
        type="button"
        className={`${dangerButton} min-h-11 self-start hover:bg-surface-alt ${desactiveSansFond}`}
        disabled={enCours}
        onClick={onSupprimer}
      >
        Supprimer l&apos;idée
      </button>
    </div>
  );
}
