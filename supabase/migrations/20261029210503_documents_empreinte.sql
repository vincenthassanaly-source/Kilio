alter table document_fichiers add column if not exists empreinte text;

create index if not exists document_fichiers_empreinte_idx on document_fichiers (empreinte) where empreinte is not null;
