create table vidage_passkey (
  id integer primary key default 1 check (id = 1),
  credential_id text not null,
  public_key text not null,
  counter bigint not null default 0,
  transports text[],
  created_at timestamptz not null default now()
);

alter table vidage_passkey enable row level security;
