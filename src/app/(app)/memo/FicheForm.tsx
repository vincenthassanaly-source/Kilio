"use client";

import { useId, useState } from "react";
import { enregistrerFiche } from "@/app/actions/memo";
import { runAction } from "@/lib/actions/runAction";
import { lireNombre } from "@/lib/memo/posologie";
import { FICHE_VIDE, LONGUEURS, nettoyerFiche } from "@/lib/memo/saisie";
import type { Fiche, FicheSaisie, LigneDose, QuestionLibre } from "@/lib/memo/types";
import { errorText, ghostButton, input, label, primaryButton, secondaryButton } from "@/lib/ui";

// Les nombres restent des chaînes pendant la saisie (« 0, » doit pouvoir
// s'écrire) ; ils sont lus à l'enregistrement.
const CHAMPS_NOMBRE = ["poids_min", "poids_max", "dose_mg", "mg_par_kg", "mg_par_kg_max", "prises_par_jour", "max_mg_prise", "max_mg_jour"] as const;
type ChampNombre = (typeof CHAMPS_NOMBRE)[number];
type LigneForm = Omit<LigneDose, ChampNombre> & Record<ChampNombre, string>;
type ConcentrationForm = { nom: string; mg: string; ml: string; pour: string };

const ecrire = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

function versForm(l: LigneDose): LigneForm {
  return { ...l, ...(Object.fromEntries(CHAMPS_NOMBRE.map((c) => [c, ecrire(l[c])])) as Record<ChampNombre, string>) };
}

const nouvelId = () => crypto.randomUUID().slice(0, 8);

const ligneVide = (): LigneForm => ({
  id: nouvelId(),
  libelle: "",
  type: "fixe",
  dose: "",
  base: "jour",
  note: "",
  ...(Object.fromEntries(CHAMPS_NOMBRE.map((c) => [c, ""])) as Record<ChampNombre, string>),
});

function Champ({
  titre,
  valeur,
  onChange,
  nombre = false,
  multiligne = false,
  max = LONGUEURS.court,
  liste,
}: {
  titre: string;
  valeur: string;
  onChange: (v: string) => void;
  nombre?: boolean;
  multiligne?: boolean;
  max?: number;
  liste?: string;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className={label}>
        {titre}
      </label>
      {multiligne ? (
        <textarea id={id} value={valeur} maxLength={max} rows={3} onChange={(e) => onChange(e.target.value)} className={`${input} w-full`} />
      ) : (
        <input
          id={id}
          value={valeur}
          maxLength={max}
          list={liste}
          inputMode={nombre ? "decimal" : undefined}
          autoComplete="off"
          onChange={(e) => onChange(e.target.value)}
          className={`${input} w-full min-w-0`}
        />
      )}
    </div>
  );
}

export function FicheForm({
  fiche,
  categories,
  onFerme,
  onEnregistre,
}: {
  /** `null` : nouvelle fiche. */
  fiche: Fiche | null;
  categories: readonly string[];
  onFerme: () => void;
  onEnregistre: (fiche: Fiche) => void;
}) {
  const uid = useId();
  const depart: FicheSaisie = fiche ?? FICHE_VIDE;
  const [champs, setChamps] = useState(depart);
  const [lignes, setLignes] = useState<LigneForm[]>(() => depart.lignes.map(versForm));
  const [concentrations, setConcentrations] = useState<ConcentrationForm[]>(() =>
    depart.concentrations.map((c) => ({ nom: c.nom, mg: ecrire(c.mg), ml: ecrire(c.ml), pour: c.pour ?? "" }))
  );
  const [questions, setQuestions] = useState<QuestionLibre[]>(depart.questions);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const poser = <C extends keyof FicheSaisie>(cle: C, valeur: FicheSaisie[C]) => setChamps((c) => ({ ...c, [cle]: valeur }));
  const changerLigne = (id: string, partiel: Partial<LigneForm>) =>
    setLignes((l) => l.map((x) => (x.id === id ? { ...x, ...partiel } : x)));

  function saisie(): FicheSaisie | string {
    // Un nombre mal écrit disparaîtrait en silence : on le refuse.
    for (const [i, l] of lignes.entries()) {
      if (CHAMPS_NOMBRE.some((c) => l[c].trim() !== "" && lireNombre(l[c]) === null)) {
        return `Ligne ${i + 1} : un des nombres est mal écrit.`;
      }
    }
    return {
      ...champs,
      lignes: lignes.map((l) => ({
        ...l,
        ...(Object.fromEntries(CHAMPS_NOMBRE.map((c) => [c, lireNombre(l[c])])) as Record<ChampNombre, number | null>),
      })),
      concentrations: concentrations.map((c) => ({ nom: c.nom, mg: lireNombre(c.mg) ?? 0, ml: lireNombre(c.ml) ?? 0, pour: c.pour })),
      questions,
    };
  }

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    if (envoi) return;
    const brute = saisie();
    if (typeof brute === "string") return setErreur(brute);
    const nettoyage = nettoyerFiche(brute);
    if (!nettoyage.ok) return setErreur(nettoyage.erreur);
    setErreur(null);
    setEnvoi(true);
    const resultat = await runAction(() => enregistrerFiche(nettoyage.fiche, fiche?.id), {
      erreur: "Impossible d'enregistrer la fiche. Réessaie.",
      silencieux: true,
    });
    setEnvoi(false);
    if (!resultat.ok) return setErreur(resultat.error);
    onEnregistre(resultat.data);
    onFerme();
  }

  return (
    <form onSubmit={enregistrer} className="flex flex-col gap-4" noValidate>
      <Champ titre="Titre" valeur={champs.titre} max={LONGUEURS.titre} onChange={(v) => poser("titre", v)} />
      <Champ titre="Nom de marque" valeur={champs.marque ?? ""} max={LONGUEURS.titre} onChange={(v) => poser("marque", v)} />
      <Champ titre="Catégorie" valeur={champs.categorie} max={LONGUEURS.categorie} liste={`${uid}-categories`} onChange={(v) => poser("categorie", v)} />
      <datalist id={`${uid}-categories`}>
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <Champ titre="Notes" valeur={champs.contenu} multiligne max={LONGUEURS.contenu} onChange={(v) => poser("contenu", v)} />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-body font-semibold text-ink">Posologie selon le poids</legend>
        {lignes.map((l, i) => (
          <div key={l.id} role="group" aria-label={`Ligne ${i + 1}`} className="flex flex-col gap-2.5 rounded-row border border-line p-3">
            <Champ titre="Forme ou indication" valeur={l.libelle} onChange={(v) => changerLigne(l.id, { libelle: v })} />
            <div className="grid grid-cols-2 gap-2">
              <Champ titre="De (kg)" nombre valeur={l.poids_min} onChange={(v) => changerLigne(l.id, { poids_min: v })} />
              <Champ titre="À (kg)" nombre valeur={l.poids_max} onChange={(v) => changerLigne(l.id, { poids_max: v })} />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${uid}-type-${l.id}`} className={label}>
                Type de dose
              </label>
              <select
                id={`${uid}-type-${l.id}`}
                value={l.type}
                onChange={(e) => changerLigne(l.id, { type: e.target.value === "par_kg" ? "par_kg" : "fixe" })}
                className={`${input} w-full`}
              >
                <option value="fixe">Dose écrite (ex. 1 suppositoire)</option>
                <option value="par_kg">Calculée en mg par kg</option>
              </select>
            </div>
            {l.type === "fixe" ? (
              <>
                <Champ titre="Dose" valeur={l.dose} onChange={(v) => changerLigne(l.id, { dose: v })} />
                <Champ titre="mg par prise (pour les mL)" nombre valeur={l.dose_mg} onChange={(v) => changerLigne(l.id, { dose_mg: v })} />
              </>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <Champ titre="mg/kg" nombre valeur={l.mg_par_kg} onChange={(v) => changerLigne(l.id, { mg_par_kg: v })} />
                  <Champ titre="jusqu'à" nombre valeur={l.mg_par_kg_max} onChange={(v) => changerLigne(l.id, { mg_par_kg_max: v })} />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor={`${uid}-base-${l.id}`} className={label}>
                    Ces mg/kg sont
                  </label>
                  <select
                    id={`${uid}-base-${l.id}`}
                    value={l.base}
                    onChange={(e) => changerLigne(l.id, { base: e.target.value === "prise" ? "prise" : "jour" })}
                    className={`${input} w-full`}
                  >
                    <option value="jour">par jour</option>
                    <option value="prise">par prise</option>
                  </select>
                </div>
              </>
            )}
            <Champ titre="Prises par jour" nombre valeur={l.prises_par_jour} onChange={(v) => changerLigne(l.id, { prises_par_jour: v })} />
            <div className="grid grid-cols-2 gap-2">
              <Champ titre="Max mg/prise" nombre valeur={l.max_mg_prise} onChange={(v) => changerLigne(l.id, { max_mg_prise: v })} />
              <Champ titre="Max mg/jour" nombre valeur={l.max_mg_jour} onChange={(v) => changerLigne(l.id, { max_mg_jour: v })} />
            </div>
            <Champ titre="Précision" valeur={l.note} onChange={(v) => changerLigne(l.id, { note: v })} />
            <button type="button" onClick={() => setLignes((x) => x.filter((y) => y.id !== l.id))} className={`${ghostButton} self-end`}>
              Retirer la ligne {i + 1}
            </button>
          </div>
        ))}
        <button type="button" onClick={() => setLignes((x) => [...x, ligneVide()])} className={`${secondaryButton} text-label`}>
          Ajouter une ligne de dose
        </button>
      </fieldset>

      {lignes.length > 0 && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-body font-semibold text-ink">Sirop ou suspension (conversion en mL)</legend>
          {concentrations.map((c, i) => {
            const changer = (partiel: Partial<ConcentrationForm>) =>
              setConcentrations((x) => x.map((y, j) => (j === i ? { ...y, ...partiel } : y)));
            return (
              <div key={i} role="group" aria-label={`Présentation ${i + 1}`} className="flex flex-col gap-2.5 rounded-row border border-line p-3">
                <Champ titre="Nom" valeur={c.nom} onChange={(v) => changer({ nom: v })} />
                <div className="grid grid-cols-2 gap-2">
                  <Champ titre="mg" nombre valeur={c.mg} onChange={(v) => changer({ mg: v })} />
                  <Champ titre="pour (mL)" nombre valeur={c.ml} onChange={(v) => changer({ ml: v })} />
                </div>
                <Champ titre="Seulement pour (forme ou indication)" valeur={c.pour} onChange={(v) => changer({ pour: v })} />
                <button type="button" onClick={() => setConcentrations((x) => x.filter((_, j) => j !== i))} className={`${ghostButton} self-end`}>
                  Retirer la présentation {i + 1}
                </button>
              </div>
            );
          })}
          <button type="button" onClick={() => setConcentrations((x) => [...x, { nom: "", mg: "", ml: "", pour: "" }])} className={`${secondaryButton} text-label`}>
            Ajouter une présentation
          </button>
        </fieldset>
      )}

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-body font-semibold text-ink">Cartes de révision en plus</legend>
        {questions.map((q, i) => {
          const changer = (partiel: Partial<QuestionLibre>) => setQuestions((x) => x.map((y) => (y.id === q.id ? { ...y, ...partiel } : y)));
          return (
            <div key={q.id} role="group" aria-label={`Carte ${i + 1}`} className="flex flex-col gap-2.5 rounded-row border border-line p-3">
              <Champ titre="Question" valeur={q.question} onChange={(v) => changer({ question: v })} />
              <Champ titre="Réponse" valeur={q.reponse} multiligne max={2000} onChange={(v) => changer({ reponse: v })} />
              <button type="button" onClick={() => setQuestions((x) => x.filter((y) => y.id !== q.id))} className={`${ghostButton} self-end`}>
                Retirer la carte {i + 1}
              </button>
            </div>
          );
        })}
        <button type="button" onClick={() => setQuestions((x) => [...x, { id: nouvelId(), question: "", reponse: "" }])} className={`${secondaryButton} text-label`}>
          Ajouter une question
        </button>
      </fieldset>

      <Champ titre="Source" valeur={champs.source_libelle} onChange={(v) => poser("source_libelle", v)} />
      <Champ titre="Lien de la source" valeur={champs.source_url} max={LONGUEURS.url} onChange={(v) => poser("source_url", v)} />

      {erreur && (
        <p role="alert" className={errorText}>
          {erreur}
        </p>
      )}
      <button type="submit" disabled={envoi} className={primaryButton}>
        {envoi ? "Enregistrement…" : fiche ? "Enregistrer" : "Ajouter"}
      </button>
    </form>
  );
}
