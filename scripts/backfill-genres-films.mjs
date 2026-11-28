// Renseigne `films_watchlist.genres` et `films_watchlist.note` pour les titres de la liste qui n'en ont pas
// encore (ajoutés avant les migrations, ou par chat, ou quand TMDB ne répondait pas).
// Idempotent : ne touche que les lignes où `genres` ou `note` est NULL.
//
//   NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… TMDB_API_KEY=… node scripts/backfill-genres-films.mjs [--dry-run]
const { NEXT_PUBLIC_SUPABASE_URL: base, SUPABASE_SERVICE_ROLE_KEY: service, TMDB_API_KEY: cleTmdb } = process.env;
const essai = process.argv.includes("--dry-run");
if (!base || !service || !cleTmdb) {
  console.error("Variables requises : NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TMDB_API_KEY.");
  process.exit(1);
}

const SEGMENT = { film: "movie", serie: "tv" };
const supabase = (chemin, init = {}) =>
  fetch(`${base}/rest/v1/${chemin}`, {
    ...init,
    headers: { apikey: service, Authorization: `Bearer ${service}`, "Content-Type": "application/json", ...init.headers },
  });

async function ficheTmdb(media, id) {
  const url = new URL(`https://api.themoviedb.org/3/${SEGMENT[media]}/${id}`);
  const headers = { Accept: "application/json" };
  if (cleTmdb.length > 40) headers.Authorization = `Bearer ${cleTmdb}`;
  else url.searchParams.set("api_key", cleTmdb);
  const reponse = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
  if (!reponse.ok) throw new Error(`TMDB ${reponse.status}`);
  const corps = await reponse.json();
  const genres = (Array.isArray(corps.genres) ? corps.genres : []).map((g) => g?.id).filter((g) => Number.isInteger(g) && g > 0);
  const note = typeof corps.vote_average === "number" && corps.vote_average > 0 && corps.vote_average <= 10 ? Math.round(corps.vote_average * 10) / 10 : null;
  return { genres, note };
}

const lecture = await supabase("films_watchlist?select=tmdb_id,media,titre,genres,note&or=(genres.is.null,note.is.null)");
if (!lecture.ok) {
  console.error("Lecture impossible :", lecture.status, await lecture.text());
  process.exit(1);
}
const titres = await lecture.json();
console.log(`${titres.length} titre(s) à compléter${essai ? " (essai à blanc)" : ""}.`);

let faits = 0;
let echecs = 0;
for (const t of titres) {
  try {
    const { genres, note } = await ficheTmdb(t.media, t.tmdb_id);
    // Une valeur déjà renseignée n'est jamais écrasée ; la note reste NULL si TMDB n'en a pas.
    const maj = {};
    if (t.genres === null) maj.genres = genres;
    if (t.note === null && note !== null) maj.note = note;
    console.log(`  ${t.media} ${t.tmdb_id} « ${t.titre} » → ${JSON.stringify(maj)}`);
    if (!essai && Object.keys(maj).length > 0) {
      const reponseMaj = await supabase(`films_watchlist?tmdb_id=eq.${t.tmdb_id}&media=eq.${t.media}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify(maj),
      });
      if (!reponseMaj.ok) throw new Error(`Supabase ${reponseMaj.status} ${await reponseMaj.text()}`);
    }
    faits++;
  } catch (err) {
    echecs++;
    console.error(`  ✗ ${t.media} ${t.tmdb_id} « ${t.titre} » : ${err.message}`);
  }
}
console.log(`Terminé : ${faits} ${essai ? "à mettre à jour" : "mis à jour"}, ${echecs} échec(s).`);
process.exit(echecs > 0 ? 1 : 0);
