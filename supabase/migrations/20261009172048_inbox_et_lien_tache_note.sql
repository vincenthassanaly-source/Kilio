create table public.inbox_items (
  id uuid primary key default gen_random_uuid(),
  texte text not null,
  created_at timestamptz not null default now(),
  constraint inbox_items_texte_check check (length(btrim(texte)) > 0)
);

create index inbox_items_created_at_idx on public.inbox_items (created_at);

alter table public.inbox_items enable row level security;

-- Lien conservé quand une note (ou un item de checklist) devient une tâche.
-- Supprimer la note ne supprime pas la tâche : le lien est simplement perdu.
alter table public.taches
  add column if not exists note_id uuid references public.notes(id) on delete set null;

create index if not exists taches_note_id_idx on public.taches (note_id) where note_id is not null;
