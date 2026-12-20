update public.pharma_ref_ligne_items set role = 'association' where role = 'ajout';

alter table public.pharma_ref_ligne_items drop constraint pharma_ref_ligne_items_role_check;
alter table public.pharma_ref_ligne_items
  add constraint pharma_ref_ligne_items_role_check
  check (role in ('traitement', 'association', 'eviter'));

alter table public.pharma_ref_ligne_items
  add column ou_precedent boolean not null default false;
