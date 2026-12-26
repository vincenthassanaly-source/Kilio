"use client";

import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { MenuActions } from "@/components/MenuActions";
import { Modal } from "@/components/Modal";
import { TransitionLink } from "@/components/TransitionLink";
import { showToast } from "@/components/toast/toast-store";
import { useBackClose } from "@/hooks/useBackClose";
import { supprimerFiche } from "@/app/actions/memo";
import { useViewTransitionNavigate } from "@/hooks/useViewTransitionNavigate";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { useMasques } from "@/lib/actions/elementsMasques";
import { calculer, choixDe, concerne, lirePoids, nombre, presentationsDe, tranche, unites, type Choix } from "@/lib/memo/posologie";
import { categoriesDe } from "@/lib/memo/recherche";
import type { Concentration, Fiche, LigneDose, MemoSnapshot } from "@/lib/memo/types";
import { modifierMemo } from "@/lib/memo/useMemoSnapshot";
import { queryKeys } from "@/lib/query/keys";
import { AvecMemo } from "../EtatMemo";
import { FicheForm } from "../FicheForm";
import { TYPE_MASQUE } from "../MemoView";

const ANNEAU = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--m-encre) focus-visible:ring-offset-2 focus-visible:ring-offset-(--m-fond)";

export function FicheView({ ficheId }: { ficheId: string }) {
  return (
    <div className="memo-fiche fixed inset-0 z-30 overflow-y-auto overscroll-contain bg-(--m-fond) text-(--m-encre)">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col px-5 pt-[calc(env(safe-area-inset-top)+10px)] pb-[calc(env(safe-area-inset-bottom)+20px)]">
        <AvecMemo>{(snapshot) => <Contenu snapshot={snapshot} ficheId={ficheId} />}</AvecMemo>
      </div>
    </div>
  );
}

function Contenu({ snapshot, ficheId }: { snapshot: MemoSnapshot; ficheId: string }) {
  const queryClient = useQueryClient();
  const naviguer = useViewTransitionNavigate();
  const masques = useMasques(TYPE_MASQUE);
  const [edition, setEdition] = useState(false);
  useBackClose(edition, () => setEdition(false));

  const fiche = snapshot.fiches.find((f) => f.id === ficheId && !masques.has(f.id));

  function remplacer(nouvelle: Fiche) {
    void queryClient.cancelQueries({ queryKey: queryKeys.memo });
    modifierMemo(queryClient, (s) => ({ ...s, fiches: s.fiches.map((f) => (f.id === nouvelle.id ? nouvelle : f)) }));
    showToast("Fiche enregistrée");
  }

  function supprimer(f: Fiche) {
    supprimerAvecAnnulation({
      texte: `« ${f.titre} » supprimé`,
      ariaLabel: `Annuler la suppression de ${f.titre}`,
      masque: { type: TYPE_MASQUE, id: f.id },
      supprimer: () => supprimerFiche(f.id),
      erreur: `Impossible de supprimer « ${f.titre} ». Réessaie.`,
      onSupprime: () => void queryClient.invalidateQueries({ queryKey: queryKeys.memo }),
    });
    naviguer("/memo");
  }

  return (
    <>
      <div className="flex h-11 items-center justify-between">
        <TransitionLink href="/memo" className={`-ml-2 flex min-h-11 items-center gap-1 rounded-xl pr-3 text-body font-semibold ${ANNEAU}`}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" />
          </svg>
          <span className="sr-only">Retour vers</span> Mémo
        </TransitionLink>
        {fiche && (
          <MenuActions
            libelleMenu="Actions de la fiche"
            classeBouton="-mr-2.5 hover:bg-(--m-bouton) aria-expanded:bg-(--m-bouton) focus-visible:ring-(--m-encre)"
            actions={[
              { libelle: "Modifier", onSelect: () => setEdition(true) },
              { libelle: "Supprimer", onSelect: () => supprimer(fiche) },
            ]}
          />
        )}
      </div>

      {!fiche ? (
        <p className="mt-10 text-center text-body" role="status">
          Cette fiche n&apos;existe plus.
        </p>
      ) : fiche.lignes.length > 0 ? (
        <Dose key={fiche.id} fiche={fiche} />
      ) : (
        <Texte fiche={fiche} />
      )}

      <AnimatePresence>
        {edition && fiche && (
          <Modal key="modifier" title="Modifier la fiche" onClose={() => setEdition(false)}>
            {/* Le formulaire garde les couleurs de l'app, pas celles de la fiche. */}
            <div className="text-ink">
              <FicheForm fiche={fiche} categories={categoriesDe(snapshot.fiches)} onFerme={() => setEdition(false)} onEnregistre={remplacer} />
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </>
  );
}

const titre = "font-display text-[clamp(23px,7.4vw,29px)] leading-[1.1] font-bold tracking-[-0.03em] break-words text-balance";

function Texte({ fiche }: { fiche: Fiche }) {
  return (
    <div className="mt-2 flex flex-col gap-5">
      <h1 className={titre}>{fiche.titre}</h1>
      {fiche.contenu && <p className="text-[19px] leading-relaxed whitespace-pre-wrap break-words">{fiche.contenu}</p>}
      {fiche.questions.length > 0 && (
        <dl className="flex flex-col gap-3">
          {fiche.questions.map((q) => (
            <div key={q.id}>
              <dt className="text-small text-(--m-clair)">{q.question}</dt>
              <dd className="text-body font-semibold whitespace-pre-wrap">{q.reponse}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

function Dose({ fiche }: { fiche: Fiche }) {
  // Vide à chaque ouverture : un poids gardé d'un autre enfant donnerait une mauvaise dose.
  const [saisi, setSaisi] = useState("");
  const choix = choixDe(fiche.lignes);
  const [libelle, setLibelle] = useState<string | null>(null);
  const [ligneId, setLigneId] = useState<string | null>(null);
  const actif = choix.length === 1 ? choix[0] : choix.find((c) => c.libelle === libelle);
  const poids = lirePoids(saisi);
  const possibles = poids === null || !actif ? [] : actif.lignes.filter((l) => concerne(l, poids));
  // Deux dosages conviennent : le premier est montré, le second se choisit à côté.
  const ligne = possibles.find((l) => l.id === ligneId) ?? possibles[0];
  const vide = poids === null;

  return (
    <>
      <div className={vide ? "mt-1.5" : "mt-1.5 flex items-center justify-between gap-3"}>
        <div className="min-w-0">
          <h1 className={titre}>{fiche.titre}</h1>
          {ligne &&
            presentationsDe(ligne, fiche.concentrations)
              .slice(0, 1)
              .map((c) => (
                <p key={c.nom} className="mt-1 text-body text-(--m-clair)">
                  {c.nom}
                </p>
              ))}
        </div>
        <label
          className={`flex shrink-0 bg-(--m-encre) text-(--m-fond) focus-within:outline-3 focus-within:outline-offset-3 focus-within:outline-(--m-focus) ${
            vide ? "relative mt-14 h-43 items-center rounded-[32px] px-6" : "h-15 items-center gap-1 rounded-[20px] px-3"
          }`}
        >
          <span className={vide ? "absolute top-4 left-6 text-[18px] font-semibold" : "sr-only"}>Poids (kg)</span>
          <input
            value={saisi}
            onChange={(e) => setSaisi(e.target.value)}
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            maxLength={5}
            className={`min-w-0 bg-transparent font-display font-bold tracking-[-0.03em] outline-none ${
              vide ? "h-37 w-full flex-1 pt-7 text-[104px]" : "w-13 text-right text-[31px]"
            }`}
          />
          <span aria-hidden="true" className={vide ? "pt-11 font-display text-[44px] font-semibold" : "text-[18px] font-semibold"}>
            kg
          </span>
        </label>
      </div>

      <div aria-live="polite">
        {saisi.trim() !== "" && vide ? (
          <p className="mt-6 text-[20px] font-semibold">Poids entre 1 et 200 kg.</p>
        ) : vide ? (
          <p className="mt-7 text-[20px] font-semibold">Tape le poids pour voir la dose.</p>
        ) : !actif ? (
          <p className="mt-7 text-[20px] font-semibold">Choisis en bas.</p>
        ) : !ligne ? (
          <p className="mt-7 text-[20px] font-semibold">Pas de dose prévue pour {nombre(poids)} kg.</p>
        ) : (
          <Resultat ligne={ligne} poids={poids} concentrations={fiche.concentrations} />
        )}
      </div>

      <div className="mt-auto pt-5">
        {possibles.length > 1 && (
          <div role="group" aria-label="Dosage" className="mb-4 flex flex-wrap gap-2">
            {possibles.map((l) => (
              <button
                key={l.id}
                type="button"
                aria-pressed={l.id === ligne?.id}
                onClick={() => setLigneId(l.id)}
                className={`min-h-11 rounded-full border-2 border-(--m-encre) px-4 text-body font-semibold aria-pressed:bg-(--m-encre) aria-pressed:text-(--m-fond) ${ANNEAU}`}
              >
                {l.dose || resume(l, poids!, fiche.concentrations)}
              </button>
            ))}
          </div>
        )}
        {choix.length > 1 && <Boutons choix={choix} actif={actif?.libelle} choisir={setLibelle} />}
      </div>
    </>
  );
}

const resume = (ligne: LigneDose, poids: number, concentrations: Concentration[]) =>
  calculer(ligne, poids, concentrations)?.parPrise ?? tranche(ligne);

function Boutons({ choix, actif, choisir }: { choix: Choix[]; actif: string | undefined; choisir: (libelle: string) => void }) {
  return (
    <div role="group" aria-label="Forme ou indication" className={`grid gap-2.5 ${choix.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
      {choix.map((c) => (
        <button
          key={c.libelle}
          type="button"
          aria-pressed={c.libelle === actif}
          onClick={() => choisir(c.libelle)}
          className={`min-h-[58px] rounded-[18px] bg-(--m-bouton) px-3 py-2 text-[17px] leading-tight font-semibold break-words transition-transform active:scale-[0.97] aria-pressed:bg-(--m-encre) aria-pressed:font-bold aria-pressed:text-(--m-fond) ${
            choix.length === 3 ? "text-center" : "text-left"
          } ${ANNEAU}`}
        >
          {c.nom}
          {c.condition && <span className="mt-0.5 block text-small font-normal">{c.condition}</span>}
        </button>
      ))}
    </div>
  );
}

/** Un gros chiffre et son unité ; les fourchettes et les textes longs rapetissent. */
function Gros({ valeur, unite }: { valeur: string; unite: string }) {
  const court = valeur.length <= 3;
  const moyen = !court && valeur.length <= 5;
  return (
    <p className={`flex flex-wrap items-baseline gap-x-3 font-display whitespace-nowrap ${court || moyen ? "min-h-[124px]" : "py-2"}`}>
      <b
        className={`leading-[0.95] font-bold tracking-[-0.04em] tabular-nums ${
          court ? "text-[clamp(84px,30vw,132px)]" : moyen ? "text-[clamp(72px,26vw,104px)]" : "text-[clamp(40px,13vw,56px)]"
        }`}
      >
        {valeur}
      </b>
      <span className="text-[44px] font-semibold tracking-[-0.03em]">{unite}</span>
    </p>
  );
}

/** « 560 à 700 mg » → ["560 à 700", "mg"]. */
function separer(texte: string): [string, string] {
  const i = texte.lastIndexOf(" ");
  return [texte.slice(0, i), texte.slice(i + 1)];
}

function Resultat({ ligne, poids, concentrations }: { ligne: LigneDose; poids: number; concentrations: Concentration[] }) {
  const calcul = calculer(ligne, poids, concentrations);
  const [premier, ...autres] = calcul?.volumes ?? [];
  const mg = calcul?.parPrise ?? calcul?.parJour;
  const second = premier ? separer(premier.slice(premier.lastIndexOf(" : ") + 3)) : unites(ligne.dose);
  const prises = ligne.prises_par_jour;
  const regle =
    ligne.type === "par_kg" && ligne.mg_par_kg !== null
      ? [
          `${nombre(ligne.mg_par_kg)}${ligne.mg_par_kg_max && ligne.mg_par_kg_max !== ligne.mg_par_kg ? ` à ${nombre(ligne.mg_par_kg_max)}` : ""} mg/kg/${ligne.base === "jour" ? "j" : "prise"}`,
          ligne.max_mg_prise && `max ${nombre(ligne.max_mg_prise)} mg par prise`,
          ligne.max_mg_jour && `max ${nombre(ligne.max_mg_jour)} mg`,
        ]
          .filter(Boolean)
          .join(", ")
      : tranche(ligne);

  return (
    <div className="mt-5">
      {mg && calcul?.parPrise === null && <p className="text-body text-(--m-clair)">Par jour</p>}
      {mg ? <Gros valeur={separer(mg)[0]} unite={separer(mg)[1]} /> : <p className="font-display text-[34px] leading-tight font-bold">{ligne.dose}</p>}
      {mg && second && (
        <div className="border-t-2 border-(--m-trait) pt-2">
          <Gros valeur={second[0]} unite={second[1]} />
        </div>
      )}
      {mg && !second && ligne.dose && <p className="text-[22px] font-semibold">{ligne.dose}</p>}
      {autres.map((v) => (
        <p key={v} className="text-body font-semibold">
          {v}
        </p>
      ))}
      {calcul?.plafonne && <p className="mt-2 inline-block rounded-full bg-(--m-encre) px-3 py-1 text-small font-bold text-(--m-fond)">Dose maximale atteinte</p>}

      <dl className="mt-5 flex flex-wrap justify-between gap-x-5 gap-y-3">
        {(prises || ligne.note) && (
          <div className="w-full">
            <dt className="text-small text-(--m-clair)">Prises et durée</dt>
            <dd className="text-[17px] leading-snug font-semibold">
              {prises && (
                <span className="block">
                  {ligne.type === "fixe" ? "Jusqu'à " : ""}
                  {nombre(prises)} par jour
                </span>
              )}
              {ligne.note && <span className="block">{ligne.note}</span>}
            </dd>
          </div>
        )}
        {calcul?.parJour && calcul.parPrise && (
          <div>
            <dt className="text-small text-(--m-clair)">Total par jour</dt>
            <dd className="text-[17px] font-semibold">{calcul.parJour}</dd>
          </div>
        )}
        {regle && (
          <div>
            <dt className="text-small text-(--m-clair)">{ligne.type === "par_kg" ? "Calcul" : "Tranche"}</dt>
            <dd className="text-[17px] leading-snug font-semibold">{regle}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}
