alter table feuilles_vidage
  add column transcription text
    check (transcription is null or length(transcription) <= 50000),
  add column transcription_modifiee boolean not null default false;
