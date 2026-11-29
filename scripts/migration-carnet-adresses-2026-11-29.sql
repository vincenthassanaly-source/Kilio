-- Module Carnet d'adresses : les contacts utiles (médecin, dentiste, artisan…),
-- classés par rôle libre. Pas de user_id (app mono-utilisateur) ; RLS activée
-- sans politique, comme les autres tables (l'app passe par la clé service role).
--
-- Le rôle est du texte libre (« dentiste », « plombier ») : la liste des rôles
-- proposés et le filtre se déduisent des contacts existants, sans table de
-- catégories à gérer.

begin;

create table contacts (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (length(btrim(nom)) > 0),
  role text check (role is null or length(btrim(role)) > 0),
  telephone text,
  email text,
  adresse text,
  ville text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_contacts_nom on contacts (lower(nom));
create index idx_contacts_role on contacts (lower(role));

alter table contacts enable row level security;

-- Contacts déjà notés ailleurs dans Kilio (titres de tâche, note et rendez-vous) :
-- sans numéro pour l'instant, à compléter depuis le Carnet d'adresses.
insert into contacts (nom, role, ville, note) values
  ('Jules Ferrarini', 'Médecin du sport', null, null),
  ('Lucie Donati', 'Dentiste', 'Port-de-Bouc', null),
  ('Jean Philippe Pain', 'Dentiste', null, null);

commit;
