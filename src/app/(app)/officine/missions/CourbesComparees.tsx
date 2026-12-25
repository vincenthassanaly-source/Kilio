import type { ReactNode } from "react";
import { insecables } from "@/lib/officine/format";

/** L'objectif semaine par semaine, avec les choix du joueur et sans rien changer. Traits distincts (plein, tirets) : jamais la couleur seule. */
export function CourbesComparees({
  toi,
  temoin,
  seuil,
  bornes,
  formater,
  libelle,
}: {
  toi: readonly number[];
  temoin: readonly number[];
  seuil: number;
  bornes: { min: number; max: number };
  formater: (valeur: number) => string;
  /** Grandeur tracée, pour le nom accessible. */
  libelle: string;
}) {
  if (toi.length < 2) return null;
  const min = Math.min(bornes.min, ...toi, ...temoin);
  const max = Math.max(bornes.max, ...toi, ...temoin);
  const y = (v: number) => 59 - ((v - min) / (max - min)) * 58;
  const points = (serie: readonly number[]) => serie.map((v, i) => `${((i / (serie.length - 1)) * 100).toFixed(2)},${y(v).toFixed(2)}`).join(" ");
  const fin = (serie: readonly number[]) => formater(serie[serie.length - 1]);
  const cadre = { viewBox: "0 0 100 60", preserveAspectRatio: "none", className: "absolute inset-0 h-full w-full" } as const;
  const trait = { fill: "none", vectorEffect: "non-scaling-stroke", strokeLinejoin: "round", strokeLinecap: "round" } as const;
  return (
    <figure className="flex flex-col gap-2">
      <div
        role="img"
        aria-label={`${libelle} sur ${toi.length} semaines. Avec tes choix : ${fin(toi)} à la fin. Sans rien changer : ${fin(temoin)}. Objectif : ${formater(seuil)}.`}
        className="relative h-32"
      >
        <svg {...cadre} aria-hidden="true">
          {min < 0 ? <line x1="0" x2="100" y1={y(0)} y2={y(0)} stroke="var(--control-border)" strokeWidth="1" vectorEffect="non-scaling-stroke" /> : null}
          <line x1="0" x2="100" y1={y(seuil)} y2={y(seuil)} stroke="var(--ink)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <polyline points={points(temoin)} stroke="var(--ink-3)" strokeWidth="1.8" strokeDasharray="5 5" {...trait} />
        </svg>
        <svg {...cadre} aria-hidden="true" className={`${cadre.className} kl-trace text-[var(--accent-officine)]`}>
          <polyline points={points(toi)} stroke="currentColor" strokeWidth="2.4" {...trait} />
        </svg>
      </div>
      <figcaption aria-hidden="true" className="flex flex-col gap-1 text-small tabular-nums text-ink-2">
        <Legende trait={<path d="M0 5h20" stroke="var(--accent-officine)" strokeWidth="2.4" />}>Avec tes choix : {insecables(fin(toi))}</Legende>
        <Legende trait={<path d="M0 5h20" stroke="var(--ink-3)" strokeWidth="1.8" strokeDasharray="5 3" />}>Sans rien changer : {insecables(fin(temoin))}</Legende>
        <Legende trait={<path d="M0 5h20" stroke="var(--ink)" strokeWidth="1" />}>Objectif : {insecables(formater(seuil))}</Legende>
      </figcaption>
    </figure>
  );
}

function Legende({ trait, children }: { trait: ReactNode; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      <svg width="20" height="10" viewBox="0 0 20 10" fill="none" className="shrink-0">
        {trait}
      </svg>
      <span>{children}</span>
    </span>
  );
}
