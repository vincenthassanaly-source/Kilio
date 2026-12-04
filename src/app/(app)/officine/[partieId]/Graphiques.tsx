import { dateCourte, dateLongue, eurosEntiers, insecables, milliersEuros } from "@/lib/officine/format";
import { joursFeries } from "@/lib/officine/calendrier";
import { metaText } from "@/lib/ui";

const INITIALES_JOURS = ["L", "M", "M", "J", "V", "S", "D"];

/**
 * Courbe d'une série de valeurs, sur une échelle HONNÊTE : le zéro est toujours dans le cadre (une hausse de 1 %
 * ne ressemble plus à une envolée, et une trésorerie basse n'est plus dessinée comme une caisse vide). Le zéro est
 * tracé : ligne de base pleine en bas du cadre, ou pointillée quand la série passe sous zéro ; l'échelle est écrite à
 * droite (haut du cadre, et « 0 € » ou le plus bas négatif). Les valeurs (début, fin, plus bas et plus haut datés) sont
 * écrites sous la courbe et reprises dans son nom accessible : la courbe n'est plus la seule source d'information.
 */
export function Sparkline({
  valeurs,
  ariaLabel,
  formater = String,
  dates,
}: {
  valeurs: readonly number[];
  ariaLabel: string;
  /** Mise en forme des valeurs écrites (par défaut le nombre brut). */
  formater?: (valeur: number) => string;
  /** Date de début de chaque valeur (ISO), pour dire de quand à quand va la courbe. */
  dates?: readonly string[];
}) {
  if (valeurs.length < 2) return <p className={metaText}>Pas encore assez de semaines jouées.</p>;
  const min = Math.min(0, ...valeurs);
  const max = Math.max(0, ...valeurs);
  const ecart = max - min || 1;
  const y = (v: number) => 27 - ((v - min) / ecart) * 26;
  const points = valeurs.map((v, i) => `${((i / (valeurs.length - 1)) * 100).toFixed(2)},${y(v).toFixed(2)}`).join(" ");
  // Surface sous la courbe, jusqu'à la ligne du zéro : elle donne du poids au tracé sans ajouter d'information (voir les valeurs écrites dessous).
  const aire = `0,${y(0).toFixed(2)} ${points} 100,${y(0).toFixed(2)}`;

  const debut = valeurs[0];
  const fin = valeurs[valeurs.length - 1];
  const plusBas = Math.min(...valeurs);
  const plusHaut = Math.max(...valeurs);
  const quand = (indice: number, defaut: string) => (dates?.[indice] ? `semaine du ${dateCourte(dates[indice])}` : defaut);
  const date = (indice: number) => (dates?.[indice] ? ` (semaine du ${dateCourte(dates[indice])})` : "");
  const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);
  const ligneDebutFin = majuscule(`${quand(0, "début")} : ${formater(debut)} → ${quand(valeurs.length - 1, "fin")} : ${formater(fin)}`);
  const ligneExtremes = `Plus bas ${formater(plusBas)}${date(valeurs.indexOf(plusBas))} · plus haut ${formater(plusHaut)}${date(valeurs.indexOf(plusHaut))}`;

  return (
    <>
      <div className="flex items-stretch gap-2">
        <svg
          role="img"
          aria-label={`${ariaLabel}. ${ligneDebutFin}. ${ligneExtremes}`}
          viewBox="0 0 100 28"
          preserveAspectRatio="none"
          className="h-24 min-w-0 flex-1 text-[var(--accent-officine)]"
        >
          {min < 0 ? (
            <line x1="0" x2="100" y1={y(0)} y2={y(0)} stroke="currentColor" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
          ) : (
            // Ligne de base : le bas du cadre vaut zéro (contour de contrôle, ≥ 3:1 sur la surface).
            <line x1="0" x2="100" y1={y(0)} y2={y(0)} stroke="var(--control-border)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          )}
          <polygon points={aire} fill="currentColor" fillOpacity="0.1" stroke="none" />
          <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
        {/* Échelle : le haut et le bas du cadre (le zéro, ou le plus bas quand il est négatif). */}
        <p data-testid="echelle" aria-hidden="true" className="relative flex shrink-0 flex-col justify-between text-right text-caption tabular-nums text-ink-3">
          <span>{formater(max)}</span>
          {/* Série de part et d'autre de zéro : le zéro est écrit au niveau de la ligne pointillée (sauf s'il collerait à un bord). */}
          {min < 0 && max > 0 && y(0) > 6 && y(0) < 22 ? (
            <span className="absolute right-0 -translate-y-1/2" style={{ top: `${(y(0) / 28) * 100}%` }}>
              {formater(0)}
            </span>
          ) : null}
          <span>{formater(min)}</span>
        </p>
      </div>
      <div className={`${metaText} tabular-nums`} aria-hidden="true">
        <p>{insecables(ligneDebutFin)}</p>
        <p>{insecables(ligneExtremes)}</p>
      </div>
    </>
  );
}

/**
 * Ventes de la semaine par jour. Le moteur répartit le chiffre d'affaires selon un profil fixe (`POIDS_JOURS`) :
 * des barres identiques chaque semaine ne racontent rien. Semaine ordinaire : une phrase dit le profil. Semaine qui
 * s'en écarte (un jour du lundi au samedi fermé, jour férié le plus souvent) : la phrase nomme le jour, et les barres
 * (valeurs écrites, base zéro) montrent l'effet.
 */
export function VentesParJour({ jours }: { jours: readonly { date: string; chiffreAffaires: number }[] }) {
  const fermes = jours.slice(0, 6).filter((j) => j.chiffreAffaires === 0);
  if (fermes.length === 0) {
    return (
      <p className="text-body text-ink-2">
        Semaine ordinaire : le chiffre d&apos;affaires suit le profil habituel, lundi et vendredi les plus forts, samedi le plus faible, dimanche fermé.
        Le détail par jour s&apos;affiche les semaines qui s&apos;en écartent, quand un jour férié ferme l&apos;officine.
      </p>
    );
  }
  const ouverts = jours.filter((j) => j.chiffreAffaires > 0).length;
  const nommer = (date: string) => {
    const ferie = joursFeries(Number(date.slice(0, 4))).get(date);
    return ferie ? `${dateLongue(date)} (${ferie})` : dateLongue(date);
  };
  return (
    <>
      <p className="text-body text-ink-2">
        Semaine particulière : officine fermée {fermes.map((j) => nommer(j.date)).join(" et ")}, {ouverts} jour{ouverts > 1 ? "s" : ""} d&apos;ouverture
        au lieu de 6. Le chiffre d&apos;affaires de ce{fermes.length > 1 ? "s" : ""} jour{fermes.length > 1 ? "s" : ""} est perdu.
      </p>
      <BarresJours jours={jours} />
    </>
  );
}

/** Chiffre d'affaires de chaque jour de la semaine (lundi à dimanche). */
export function BarresJours({ jours }: { jours: readonly { date: string; chiffreAffaires: number }[] }) {
  const max = Math.max(...jours.map((j) => j.chiffreAffaires), 1);
  // Montants écrits au-dessus du jour le plus fort et du plus faible des jours ouverts (les autres se lisent par comparaison).
  const ouverts = jours.filter((j) => j.chiffreAffaires > 0);
  const plusFort = ouverts.reduce<(typeof jours)[number] | undefined>((a, j) => (!a || j.chiffreAffaires > a.chiffreAffaires ? j : a), undefined);
  const plusFaible = ouverts.reduce<(typeof jours)[number] | undefined>((a, j) => (!a || j.chiffreAffaires < a.chiffreAffaires ? j : a), undefined);
  const etiquetes = new Set([plusFort?.date, plusFaible?.date]);
  // Plus fort et plus faible voisins : leurs étiquettes (≈ 40 px pour des colonnes de ≈ 29 px à 320 px) se chevaucheraient ;
  // celle de gauche s'étend alors vers la gauche, celle de droite vers la droite.
  const iFort = jours.findIndex((j) => j.date === plusFort?.date);
  const iFaible = jours.findIndex((j) => j.date === plusFaible?.date);
  const voisins = Math.abs(iFort - iFaible) === 1;
  const placement = (i: number) => (!voisins ? "left-1/2 -translate-x-1/2" : i === Math.min(iFort, iFaible) ? "right-0" : "left-0");
  return (
    <ul aria-label="Chiffre d'affaires par jour" className="flex h-28 items-end gap-2">
      {jours.map((jour, i) => (
        <li key={jour.date} className="flex h-full flex-1 flex-col items-center gap-1">
          {/* La barre se mesure en % de CE conteneur (hauteur définie par flex-1), pas de la colonne qui contient aussi la lettre :
              sinon la colonne flex écrase toutes les barres à la même hauteur. */}
          {/* `pt-4` : place de l'étiquette au-dessus de la barre la plus haute (la hauteur en % se mesure sans ce rembourrage). */}
          <div className="flex min-h-0 w-full flex-1 items-end pt-4">
            <div
              role="img"
              aria-label={`${dateLongue(jour.date)} : ${jour.chiffreAffaires === 0 ? "fermé" : eurosEntiers(jour.chiffreAffaires)}`}
              className="relative w-full rounded-t-md bg-[var(--accent-officine)]"
              style={{ height: `${jour.chiffreAffaires === 0 ? 2 : Math.max(6, (jour.chiffreAffaires / max) * 100)}%`, opacity: jour.chiffreAffaires === 0 ? 0.25 : 1 }}
            >
              {etiquetes.has(jour.date) ? (
                <span data-montant aria-hidden="true" className={`absolute bottom-full mb-0.5 ${placement(i)} whitespace-nowrap text-micro font-medium tabular-nums text-ink-2`}>
                  {milliersEuros(jour.chiffreAffaires)}
                </span>
              ) : null}
            </div>
          </div>
          <span className="text-caption text-ink-3" aria-hidden="true">
            {INITIALES_JOURS[i]}
          </span>
        </li>
      ))}
    </ul>
  );
}
