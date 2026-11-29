-- Module Officine, jalon 4 : persistance des parties de simulation. Déjà appliquée
-- au projet Supabase « kilio » le 2026-11-29 (migration `officine_parties_et_fonctions`).
-- Pas de user_id (app mono-utilisateur) ; RLS activée sans politique, comme les autres
-- tables : l'app passe par la clé service role.
--
-- `semaine` = nombre de semaines jouées. L'état 0 est l'état initial ; la semaine
-- n°k jouée produit l'état k, le rapport k et les écritures de semaine k. Les
-- écritures d'ouverture sont de semaine 0.
--
-- Les fonctions rendent les opérations atomiques :
--   officine_creer_partie     : partie + état initial + bilan d'ouverture
--   officine_avancer_semaine  : refuse un rejeu (garde de concurrence sur la semaine) et
--                               toute pièce déséquilibrée
--   officine_revenir_semaine  : supprime les semaines postérieures
--   officine_forker_partie    : copie une partie jusqu'à une semaine, pour comparer des stratégies

begin;

create table officine_parties (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (length(btrim(nom)) > 0),
  typologie text not null check (typologie in ('urbain', 'rural', 'petite_ville', 'centre_commercial')),
  graine bigint not null,
  date_debut date not null,
  semaine integer not null default 0 check (semaine >= 0),
  parent_id uuid references officine_parties(id) on delete set null,
  version_moteur integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_officine_parties_updated on officine_parties (updated_at desc);

create table officine_etats (
  partie_id uuid not null references officine_parties(id) on delete cascade,
  semaine integer not null check (semaine >= 0),
  etat jsonb not null,
  primary key (partie_id, semaine)
);

create table officine_rapports (
  partie_id uuid not null references officine_parties(id) on delete cascade,
  semaine integer not null check (semaine >= 1),
  rapport jsonb not null,
  primary key (partie_id, semaine)
);

create table officine_ecritures (
  id bigint generated always as identity primary key,
  partie_id uuid not null references officine_parties(id) on delete cascade,
  semaine integer not null check (semaine >= 0),
  piece text not null,
  date date not null,
  journal text not null check (journal in ('AC', 'VE', 'BQ', 'PAIE', 'OD', 'AN')),
  libelle text not null,
  compte text not null,
  debit_cts bigint not null default 0 check (debit_cts >= 0),
  credit_cts bigint not null default 0 check (credit_cts >= 0),
  check ((debit_cts > 0) <> (credit_cts > 0))
);
create index idx_officine_ecritures_semaine on officine_ecritures (partie_id, semaine);
create index idx_officine_ecritures_compte on officine_ecritures (partie_id, compte);

alter table officine_parties enable row level security;
alter table officine_etats enable row level security;
alter table officine_rapports enable row level security;
alter table officine_ecritures enable row level security;

create function officine_verifier_ecritures(p_ecritures jsonb) returns void
language plpgsql set search_path = public as $$
declare
  v_piece text;
begin
  select e.piece into v_piece
  from jsonb_to_recordset(p_ecritures) as e(piece text, debit_cts bigint, credit_cts bigint)
  group by e.piece
  having sum(e.debit_cts) <> sum(e.credit_cts)
  limit 1;
  if found then
    raise exception 'Pièce comptable déséquilibrée : %', v_piece;
  end if;
end;
$$;

create function officine_creer_partie(
  p_nom text, p_typologie text, p_graine bigint, p_date_debut date, p_etat jsonb, p_ecritures jsonb
) returns uuid
language plpgsql set search_path = public as $$
declare
  v_id uuid;
begin
  perform officine_verifier_ecritures(p_ecritures);
  insert into officine_parties (nom, typologie, graine, date_debut)
  values (p_nom, p_typologie, p_graine, p_date_debut)
  returning id into v_id;
  insert into officine_etats (partie_id, semaine, etat) values (v_id, 0, p_etat);
  insert into officine_ecritures (partie_id, semaine, piece, date, journal, libelle, compte, debit_cts, credit_cts)
  select v_id, 0, e.piece, e.date, e.journal, e.libelle, e.compte, e.debit_cts, e.credit_cts
  from jsonb_to_recordset(p_ecritures) as e(piece text, date date, journal text, libelle text, compte text, debit_cts bigint, credit_cts bigint);
  return v_id;
end;
$$;

create function officine_avancer_semaine(
  p_partie uuid, p_semaine_attendue integer, p_etat jsonb, p_rapport jsonb, p_ecritures jsonb
) returns void
language plpgsql set search_path = public as $$
declare
  v_semaine integer;
begin
  select semaine into v_semaine from officine_parties where id = p_partie for update;
  if not found then
    raise exception 'Partie introuvable';
  end if;
  if v_semaine <> p_semaine_attendue then
    raise exception 'Conflit : la partie est déjà à la semaine %', v_semaine;
  end if;
  perform officine_verifier_ecritures(p_ecritures);
  insert into officine_etats (partie_id, semaine, etat) values (p_partie, v_semaine + 1, p_etat);
  insert into officine_rapports (partie_id, semaine, rapport) values (p_partie, v_semaine + 1, p_rapport);
  insert into officine_ecritures (partie_id, semaine, piece, date, journal, libelle, compte, debit_cts, credit_cts)
  select p_partie, v_semaine + 1, e.piece, e.date, e.journal, e.libelle, e.compte, e.debit_cts, e.credit_cts
  from jsonb_to_recordset(p_ecritures) as e(piece text, date date, journal text, libelle text, compte text, debit_cts bigint, credit_cts bigint);
  update officine_parties set semaine = v_semaine + 1, updated_at = now() where id = p_partie;
end;
$$;

create function officine_revenir_semaine(p_partie uuid, p_semaine integer) returns void
language plpgsql set search_path = public as $$
declare
  v_semaine integer;
begin
  select semaine into v_semaine from officine_parties where id = p_partie for update;
  if not found then
    raise exception 'Partie introuvable';
  end if;
  if p_semaine < 0 or p_semaine > v_semaine then
    raise exception 'Semaine % hors de la partie (0 à %)', p_semaine, v_semaine;
  end if;
  delete from officine_etats where partie_id = p_partie and semaine > p_semaine;
  delete from officine_rapports where partie_id = p_partie and semaine > p_semaine;
  delete from officine_ecritures where partie_id = p_partie and semaine > p_semaine;
  update officine_parties set semaine = p_semaine, updated_at = now() where id = p_partie;
end;
$$;

create function officine_forker_partie(p_source uuid, p_semaine integer, p_nom text) returns uuid
language plpgsql set search_path = public as $$
declare
  v_source officine_parties%rowtype;
  v_id uuid;
begin
  select * into v_source from officine_parties where id = p_source;
  if not found then
    raise exception 'Partie introuvable';
  end if;
  if p_semaine < 0 or p_semaine > v_source.semaine then
    raise exception 'Semaine % hors de la partie (0 à %)', p_semaine, v_source.semaine;
  end if;
  insert into officine_parties (nom, typologie, graine, date_debut, semaine, parent_id, version_moteur)
  values (p_nom, v_source.typologie, v_source.graine, v_source.date_debut, p_semaine, p_source, v_source.version_moteur)
  returning id into v_id;
  insert into officine_etats (partie_id, semaine, etat)
  select v_id, semaine, etat from officine_etats where partie_id = p_source and semaine <= p_semaine;
  insert into officine_rapports (partie_id, semaine, rapport)
  select v_id, semaine, rapport from officine_rapports where partie_id = p_source and semaine <= p_semaine;
  insert into officine_ecritures (partie_id, semaine, piece, date, journal, libelle, compte, debit_cts, credit_cts)
  select v_id, semaine, piece, date, journal, libelle, compte, debit_cts, credit_cts
  from officine_ecritures where partie_id = p_source and semaine <= p_semaine order by id;
  return v_id;
end;
$$;

revoke execute on function officine_verifier_ecritures(jsonb) from public, anon, authenticated;
revoke execute on function officine_creer_partie(text, text, bigint, date, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function officine_avancer_semaine(uuid, integer, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function officine_revenir_semaine(uuid, integer) from public, anon, authenticated;
revoke execute on function officine_forker_partie(uuid, integer, text) from public, anon, authenticated;

commit;
