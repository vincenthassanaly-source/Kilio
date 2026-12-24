"use client";

import { useId, useMemo, useRef, useState, useTransition } from "react";
import { AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import {
  definirSuiviProposition,
  reprendreProposition,
  supprimerParti,
  supprimerProgramme,
  supprimerProposition,
} from "@/app/actions/opinions-partis";
import { dismissToast, showActionToast, showToast } from "@/components/toast/toast-store";
import { useViewTransitionNavigate } from "@/hooks/useViewTransitionNavigate";
import { runAction } from "@/lib/actions/runAction";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import {
  compterLues,
  filtrerSuivi,
  libelleParti,
  moyennesParAxe,
  programmesParRecence,
  type FiltreSuivi,
  type PartiComplet,
  type ProgrammeParti,
  type Proximite,
  type PropositionParti,
} from "@/lib/opinions/partis";
import { AXES, THEMES, formaterScore, type Theme } from "@/lib/opinions/types";
import { queryKeys } from "@/lib/query/keys";
import { ghostButton, input, label, metaText, pillTag } from "@/lib/ui";
import { MenuActions } from "./MenuActions";
import { BarreSuiviLecture, MARGE_DEFILEMENT } from "./BarreSuiviLecture";
import { BoutonRetourBarre } from "./BoutonRetourBarre";
import { EtiquetteTheme, PastilleParti, TexteProposition } from "./CouleursOpinions";
import { SuiviProposition } from "./SuiviProposition";
import { ExplicationProposition } from "./ExplicationProposition";
import { PartiFormModal, ProgrammeFormModal, PropositionFormModal } from "./PartisForms";
import { AxeBarre } from "./AxeBarre";
import { Chevron } from "./Chevron";
import { anneau } from "./styles";
import { useEcritureOptimiste } from "./useEcritureOptimiste";

type Formulaire = "parti" | "programme-nouveau" | "programme-modifier" | null;

function libelleProgramme(programme: ProgrammeParti): string {
  return programme.date_programme
    ? `${programme.echeance} (${format(parseISO(programme.date_programme), "d MMM yyyy", { locale: fr })})`
    : programme.echeance;
}

export function PartiCard({
  parti,
  proximite,
  ouvert: ouvertControle,
  onOuvert,
}: {
  parti: PartiComplet;
  proximite: Proximite | null;
  /** Dépliage piloté par le parent (parti ouvert porté par l'URL). */
  ouvert?: boolean;
  onOuvert?: (ouvert: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const navigate = useViewTransitionNavigate();
  const ecrire = useEcritureOptimiste(queryKeys.opinionsPartis);
  const idPanneau = useId();
  const panneauRef = useRef<HTMLDivElement>(null);
  const barreRef = useRef<HTMLDivElement>(null);
  const toastFiltre = useRef<number | null>(null);
  const [ouvertLocal, setOuvertLocal] = useState(false);
  const ouvert = ouvertControle ?? ouvertLocal;
  function basculerOuvert() {
    if (onOuvert) onOuvert(!ouvert);
    else setOuvertLocal(!ouvert);
  }
  const [choix, setChoix] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<FiltreSuivi>({ nonLues: false, favoris: false });
  const [formulaire, setFormulaire] = useState<Formulaire>(null);
  // `"nouvelle"` : formulaire de création ; une proposition : modification.
  const [propositionEditee, setPropositionEditee] = useState<PropositionParti | "nouvelle" | null>(null);
  const [enCours, startTransition] = useTransition();

  const programmes = useMemo(() => programmesParRecence(parti.programmes), [parti.programmes]);
  const programme = programmes.find((p) => p.id === choix) ?? programmes[0] ?? null;
  const propositions = programme?.propositions ?? [];
  const visibles = filtrerSuivi(propositions, filtre);
  const parTheme = THEMES.flatMap((theme) => {
    const items = visibles.filter((p) => p.theme === theme);
    return items.length > 0 ? [{ theme, items }] : [];
  });
  const lues = compterLues(propositions);
  // Chips de thème : seuls les thèmes qui ont encore des propositions sous le filtre.
  const statsThemes = parTheme.map(({ theme }) => {
    const duTheme = propositions.filter((p) => p.theme === theme);
    return { theme, lues: compterLues(duTheme), total: duTheme.length };
  });

  function invalidatePartis() {
    queryClient.invalidateQueries({ queryKey: queryKeys.opinionsPartis });
  }

  /** Position de la cible dans le conteneur qui défile (`<main>`), marge de défilement déduite. */
  function positionDansConteneur(cible: HTMLElement, conteneur: HTMLElement) {
    const marge = parseFloat(getComputedStyle(cible).scrollMarginTop) || 0;
    const haut = cible.getBoundingClientRect().top - conteneur.getBoundingClientRect().top;
    return { haut, marge, cible: haut + conteneur.scrollTop - marge };
  }

  function defiler(id: string) {
    const cible = document.getElementById(id);
    if (!cible) return;
    const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const conteneur = cible.closest("main");
    // `<main>` est le conteneur qui défile : on le pilote directement plutôt
    // que de dépendre de `scrollIntoView` (sans effet sur certains mobiles).
    if (conteneur) {
      conteneur.scrollTo({ top: Math.max(0, positionDansConteneur(cible, conteneur).cible), behavior: reduit ? "auto" : "smooth" });
      return;
    }
    cible.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "start" });
  }

  function remonterALaBarre() {
    const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    barreRef.current?.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "start" });
  }

  function prochaineNonLue() {
    const nonLues = parTheme.flatMap(({ items }) => items).filter((p) => !p.lu);
    if (nonLues.length === 0) {
      showToast("Aucune proposition non lue dans cette vue", 2200);
      return;
    }
    // Première non lue située sous la position de lecture (haut de l'écran),
    // sinon retour à la toute première.
    const apresPosition = nonLues.find((p) => {
      const el = document.getElementById(`${idPanneau}-prop-${p.id}`);
      const conteneur = el?.closest("main");
      if (!el || !conteneur) return false;
      const { haut, marge } = positionDansConteneur(el, conteneur);
      return haut > marge + 8;
    });
    defiler(`${idPanneau}-prop-${(apresPosition ?? nonLues[0]).id}`);
  }

  // La case réagit tout de suite, l'écriture suit ; un échec la remet comme avant.
  function basculerSuivi(proposition: PropositionParti, champ: "lu" | "favori") {
    const valeur = !proposition[champ];
    const appliquer = (v: boolean) =>
      queryClient.setQueryData<PartiComplet[]>(queryKeys.opinionsPartis, (anciens) =>
        anciens?.map((p) =>
          p.id !== parti.id
            ? p
            : {
                ...p,
                programmes: p.programmes.map((pr) => ({
                  ...pr,
                  propositions: pr.propositions.map((x) => (x.id === proposition.id ? { ...x, [champ]: v } : x)),
                })),
              }
        )
      );
    void ecrire({
      cible: `${proposition.id}|${champ}`,
      avant: proposition[champ],
      valeur,
      appliquer,
      action: () => definirSuiviProposition(proposition.id, champ, valeur),
    });
    // Sous « Non lues » ou « Favoris », la proposition quitte la liste dès le tap :
    // sans « Annuler », un tap de trop obligeait à la rechercher sans le filtre.
    const apres = { ...proposition, [champ]: valeur };
    if (filtrerSuivi([apres], filtre).length === 0) {
      const texte = champ === "lu" ? "Marquée comme lue" : "Retirée des favoris";
      // Un seul message à la fois quand on coche à la chaîne.
      if (toastFiltre.current !== null) dismissToast(toastFiltre.current);
      toastFiltre.current = showActionToast(`${texte}, masquée par le filtre`, {
        ariaLabel: `Annuler : ${texte.toLowerCase()}`,
        onAction: () => basculerSuivi(apres, champ),
      });
    }
  }

  function apresEcriture() {
    setFormulaire(null);
    setPropositionEditee(null);
    invalidatePartis();
  }

  function reprendre(proposition: PropositionParti) {
    startTransition(async () => {
      const resultat = await runAction(() => reprendreProposition(proposition.id));
      if (!resultat.ok) return;
      // Les idées ET les partis partagent la racine `opinions`.
      queryClient.invalidateQueries({ queryKey: queryKeys.opinions });
      const idee = resultat.data.id;
      showActionToast("Brouillon créé dans tes idées", {
        label: "Voir",
        ariaLabel: "Voir le brouillon créé dans tes idées",
        onAction: () => navigate(`/opinions/${idee}`),
      });
    });
  }

  // Suppressions différées : l'élément disparaît tout de suite (et ce qu'il
  // contient avec lui), « Annuler » le ramène pendant le délai du toast ; le
  // serveur n'est appelé qu'ensuite. Annuler = rien n'a changé, enfants compris.
  function supprimerLeParti() {
    const n = parti.programmes.length;
    const contenu = n === 0 ? "" : ` avec ${n === 1 ? "son programme" : `ses ${n} programmes`}`;
    supprimerAvecAnnulation({
      texte: `Parti « ${libelleParti(parti)} » supprimé${contenu}`,
      ariaLabel: `Annuler la suppression du parti « ${libelleParti(parti)} »`,
      masque: { type: "parti", id: parti.id },
      supprimer: () => supprimerParti(parti.id),
      erreur: "La suppression du parti a échoué. Réessaie.",
      onSupprime: invalidatePartis,
    });
  }

  function supprimerLeProgramme() {
    if (!programme) return;
    const n = propositions.length;
    const contenu = n === 0 ? "" : ` avec ${n === 1 ? "sa proposition" : `ses ${n} propositions`}`;
    const cible = programme;
    supprimerAvecAnnulation({
      texte: `Programme « ${cible.echeance} » supprimé${contenu}`,
      ariaLabel: `Annuler la suppression du programme « ${cible.echeance} »`,
      masque: { type: "programme", id: cible.id },
      masquer: () => setChoix(null),
      restaurer: () => setChoix(cible.id),
      supprimer: () => supprimerProgramme(cible.id),
      erreur: "La suppression du programme a échoué. Réessaie.",
      onSupprime: invalidatePartis,
    });
  }

  function supprimerLaProposition(proposition: PropositionParti) {
    // Les idées déjà reprises de cette proposition sont conservées.
    supprimerAvecAnnulation({
      texte: "Proposition supprimée",
      ariaLabel: "Annuler la suppression de la proposition",
      masque: { type: "proposition", id: proposition.id },
      masquer: () => setPropositionEditee(null),
      supprimer: () => supprimerProposition(proposition.id),
      erreur: "La suppression de la proposition a échoué. Réessaie.",
      onSupprime: invalidatePartis,
    });
  }

  const nombreTotal = parti.programmes.length;

  return (
    <section className="rounded-card border border-line bg-surface shadow-card">
      <button
        type="button"
        aria-expanded={ouvert}
        aria-controls={idPanneau}
        onClick={basculerOuvert}
        className={`flex min-h-14 w-full flex-wrap items-center gap-3 p-4 text-left transition-colors duration-150 ease-[var(--ease-out)] hover:bg-surface-alt/60 active:bg-surface-alt ${ouvert ? "rounded-t-card" : "rounded-card"} ${anneau}`}
      >
        {/* Largeur plancher : en texte agrandi, la proximité passe dessous au lieu de couper le nom lettre par lettre. */}
        <span className="flex min-w-[min(7rem,100%)] flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-2 text-body font-semibold text-ink">
            <PastilleParti couleur={parti.couleur} />
            <span className="min-w-0 [overflow-wrap:anywhere]">{libelleParti(parti)}</span>
          </span>
          <span className={`${metaText} [overflow-wrap:anywhere]`}>
            {parti.sigle ? `${parti.nom} · ` : ""}
            {/* Espaces insécables : « 1 programme » et « 1/3 lues » ne se coupent jamais. */}
            {nombreTotal === 0
              ? "Aucun programme"
              : `${nombreTotal} programme${nombreTotal > 1 ? "s" : ""}`}
            {propositions.length > 0 && ` · ${lues}/${propositions.length} lues`}
          </span>
        </span>
        {proximite && (
          <span className={`${pillTag} shrink-0 tabular-nums`}>{proximite.pourcentage}{" "}% proche</span>
        )}
        <Chevron ouvert={ouvert} />
      </button>

      {ouvert && (
        <div ref={panneauRef} id={idPanneau} className="flex flex-col gap-4 border-t border-line p-4">
          <div className="flex flex-wrap items-end gap-2">
            {programme === null ? (
              <p className="min-w-0 flex-1 text-small text-ink-2">
                Aucun programme pour l&apos;instant. Ajoute-en un, puis demande à Claude d&apos;importer ses propositions.
              </p>
            ) : (
              <div className="flex min-w-[min(8rem,100%)] flex-1 flex-col gap-1.5">
                <label htmlFor={`${idPanneau}-programme`} className={label}>
                  Programme
                </label>
                <select
                  id={`${idPanneau}-programme`}
                  className={input}
                  value={programme.id}
                  onChange={(e) => setChoix(e.target.value)}
                >
                  {programmes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {libelleProgramme(p)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <MenuActions
              libelle={`Gérer ${libelleParti(parti)}`}
              actions={[
                ...(programme ? [{ libelle: "Ajouter une proposition", onSelect: () => setPropositionEditee("nouvelle") }] : []),
                { libelle: "Ajouter un programme", onSelect: () => setFormulaire("programme-nouveau") },
                ...(programme ? [{ libelle: "Modifier le programme", onSelect: () => setFormulaire("programme-modifier") }] : []),
                { libelle: "Modifier le parti", onSelect: () => setFormulaire("parti") },
                ...(programme ? [{ libelle: "Supprimer le programme", onSelect: supprimerLeProgramme, suppression: true }] : []),
                { libelle: "Supprimer le parti", onSelect: supprimerLeParti, suppression: true },
              ]}
            />
          </div>

          {programme && propositions.length === 0 && (
            <p className="text-small text-ink-2">
              Aucune proposition pour ce programme. Demande à Claude de l&apos;importer, ou ajoute-en à la main.
            </p>
          )}

          {propositions.length > 0 && (
            <>
              <BarreSuiviLecture
                ref={barreRef}
                lues={lues}
                total={propositions.length}
                filtre={filtre}
                onFiltre={setFiltre}
                themes={statsThemes}
                onTheme={(theme: Theme) => defiler(`${idPanneau}-theme-${theme}`)}
                onProchaine={prochaineNonLue}
              />
              <BoutonRetourBarre barreRef={barreRef} panneauRef={panneauRef} onClick={remonterALaBarre} />

              <div className="flex flex-col gap-3">
                <h3 className="text-small font-semibold uppercase tabular-nums tracking-wide text-ink-3">
                  Ses positions ({propositions.length} proposition{propositions.length > 1 ? "s" : ""})
                </h3>
                <ul className="flex flex-col gap-5">
                  {moyennesParAxe(propositions).map((profil) => (
                    <AxeBarre key={profil.axe.id} profil={profil} unite="proposition" qualificatif="" />
                  ))}
                </ul>
              </div>

              {visibles.length === 0 && (
                <div className="flex flex-col items-start gap-2">
                  <p className="text-small text-ink-2">Aucune proposition ne correspond à ces filtres.</p>
                  <button
                    type="button"
                    className={ghostButton}
                    onClick={() => setFiltre({ nonLues: false, favoris: false })}
                  >
                    Réinitialiser les filtres
                  </button>
                </div>
              )}

              {parTheme.map(({ theme, items }) => (
                <div key={theme} className="flex flex-col gap-3">
                  <h3 id={`${idPanneau}-theme-${theme}`} className={`flex ${MARGE_DEFILEMENT}`}>
                    <EtiquetteTheme theme={theme} />
                  </h3>
                  <ul className="flex flex-col gap-3">
                    {items.map((proposition) => (
                      <li
                        key={proposition.id}
                        id={`${idPanneau}-prop-${proposition.id}`}
                        className={`flex flex-col gap-2 border-t border-line pt-3 first:border-t-0 first:pt-0 ${MARGE_DEFILEMENT}`}
                      >
                        <TexteProposition id={`${idPanneau}-texte-${proposition.id}`} texte={proposition.position} termes={proposition.termes} theme={proposition.theme} />
                        <ul className="flex flex-wrap gap-1.5">
                          {AXES.flatMap((axe) => {
                            const score = proposition.scores[axe.id];
                            return score === null
                              ? []
                              : [
                                  <li key={axe.id} className={pillTag}>
                                    {axe.label} {formaterScore(score)}
                                  </li>,
                                ];
                          })}
                        </ul>
                        <ExplicationProposition explication={proposition.explication} />
                        <div className="flex items-center gap-1">
                          <div className="min-w-0 flex-1">
                            <SuiviProposition
                              proposition={proposition}
                              decritPar={`${idPanneau}-texte-${proposition.id}`}
                              onBasculer={(champ) => basculerSuivi(proposition, champ)}
                            />
                          </div>
                          <MenuActions
                            libelle="Actions de la proposition"
                            decritPar={`${idPanneau}-texte-${proposition.id}`}
                            actions={[
                              { libelle: "Reprendre dans mes idées", onSelect: () => reprendre(proposition), disabled: enCours },
                              { libelle: "Modifier la proposition", onSelect: () => setPropositionEditee(proposition) },
                            ]}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      <AnimatePresence>
        {formulaire === "parti" && (
          <PartiFormModal key="parti" parti={parti} onClose={() => setFormulaire(null)} onSaved={apresEcriture} />
        )}
        {formulaire === "programme-nouveau" && (
          <ProgrammeFormModal
            key="programme-nouveau"
            partiId={parti.id}
            // Sans date, le nouveau programme se range après les autres : on l'affiche,
            // sinon la proposition suivante irait dans l'ancien.
            onCree={setChoix}
            onClose={() => setFormulaire(null)}
            onSaved={apresEcriture}
          />
        )}
        {formulaire === "programme-modifier" && programme && (
          <ProgrammeFormModal
            key="programme-modifier"
            partiId={parti.id}
            programme={programme}
            onClose={() => setFormulaire(null)}
            onSaved={apresEcriture}
          />
        )}
        {propositionEditee !== null && programme && (
          <PropositionFormModal
            key="proposition"
            programmeId={programme.id}
            proposition={propositionEditee === "nouvelle" ? null : propositionEditee}
            onClose={() => setPropositionEditee(null)}
            onSaved={apresEcriture}
            onSupprimer={
              propositionEditee === "nouvelle"
                ? undefined
                : () => supprimerLaProposition(propositionEditee)
            }
          />
        )}
      </AnimatePresence>
    </section>
  );
}
