"use client";

import type { Tables } from "@/lib/supabase/types";
import { input, label as labelClass } from "@/lib/ui";

export function TacheTagsFields({
  uid,
  tags,
  tagIds,
  onToggle,
  nouveauxTagsParDefaut,
}: {
  uid: string;
  tags: Tables<"tags">[];
  tagIds: string[];
  onToggle: (id: string) => void;
  nouveauxTagsParDefaut: string;
}) {
  return (
    <>
      {tags.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className={labelClass}>Tags</span>
          <div className="flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <button
                key={tag.id}
                type="button"
                aria-pressed={tagIds.includes(tag.id)}
                onClick={() => onToggle(tag.id)}
                className={`relative inline-flex min-h-9 max-w-full items-center break-all text-left rounded-full px-3 text-caption font-semibold transition-colors after:absolute after:inset-x-0 after:-inset-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 ${
                  tagIds.includes(tag.id) ? "bg-kcal text-on-kcal" : "bg-surface-alt text-ink-2"
                }`}
              >
                #{tag.nom}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-nouveaux_tags`} className={labelClass}>
          Nouveaux tags (optionnel, séparés par une virgule)
        </label>
        <input
          id={`${uid}-nouveaux_tags`}
          name="nouveaux_tags"
          defaultValue={nouveauxTagsParDefaut}
          placeholder="urgent, maison"
          className={input}
        />
      </div>
    </>
  );
}
