-- Captures : photos (lot 3 de la saisie rapide). Additif : les captures texte ne
-- changent pas. Demande scripts/migration-captures-2026-12-25.sql.
--
-- Avant ou après le déploiement, au choix : sans ces colonnes et ce bucket, la
-- saisie texte marche comme avant et les photos attendent sur le téléphone.
--
-- `photo_path` : fichier de la photo dans le bucket (`<id de la capture>.jpg`) ;
--   null pour un texte, ou une fois la photo effacée.
-- `photo_gardee` : { "module": "documents" | "collection", "id": uuid, … } quand
--   la photo a été copiée dans un module (voir src/lib/captures/compute.ts).
--
-- Le bucket est PRIVÉ (une ordonnance peut y passer) : jamais d'URL publique,
-- seulement des URL signées d'une heure. Aucune politique sur storage.objects :
-- l'app passe par la clé service role.

begin;

alter table public.captures
  add column photo_path text,
  add column photo_gardee jsonb,
  add constraint captures_photo_gardee_check check (photo_gardee is null or jsonb_typeof(photo_gardee) = 'object');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('captures-photos', 'captures-photos', false, 4194304, array['image/jpeg'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

commit;
