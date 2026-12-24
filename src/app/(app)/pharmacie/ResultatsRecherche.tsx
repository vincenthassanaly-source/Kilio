"use client";

import { TransitionLink } from "@/components/TransitionLink";
import { eyebrow, pillTag } from "@/lib/ui";
import { enTexteBrut } from "@/lib/pharmacie/contenu";
import { cheminDeNotion, rechercherNotions } from "@/lib/pharmacie/selecteurs";
import type { PharmaSnapshot } from "@/lib/pharmacie/types";
import { AnnonceResultats } from "./AnnonceResultats";
import { carteLien } from "./styles";

export function ResultatsRecherche({ snapshot, requete }: { snapshot: PharmaSnapshot; requete: string }) {
  const resultats = rechercherNotions(snapshot, requete);

  return (
    <>
      <AnnonceResultats nombre={resultats.length} vide={`Aucune notion ne correspond à « ${requete.trim()} ».`} />
      {resultats.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="Résultats de recherche">
          {resultats.map(({ notion }) => {
            const chemin = cheminDeNotion(snapshot, notion);
            if (!chemin) return null;
            return (
              <li key={notion.id}>
                <TransitionLink
                  href={`/pharmacie/${chemin.matiere.id}/${chemin.chapitre.id}#notion-${notion.id}`}
                  className={`${carteLien} flex flex-col gap-1`}
                >
                  <span className={`${eyebrow} [overflow-wrap:anywhere]`}>
                    {chemin.matiere.nom} › {chemin.chapitre.nom}
                  </span>
                  <span className="text-body font-semibold text-ink [overflow-wrap:anywhere]">{notion.titre}</span>
                  <span className="line-clamp-2 text-small text-ink-2">{enTexteBrut(notion.contenu)}</span>
                  {notion.tags.length > 0 && (
                    <span className="mt-1 flex flex-wrap gap-1.5">
                      {notion.tags.map((tag) => (
                        <span key={tag} className={pillTag}>
                          {tag}
                        </span>
                      ))}
                    </span>
                  )}
                </TransitionLink>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
