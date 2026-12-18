alter table opinions_partis
  add column couleur text not null default 'indigo'
    check (couleur in ('indigo','corail','olive','prune','turquoise','ambre','ardoise','rose','vert','violet'));

with numerotes as (
  select id, row_number() over (order by created_at, id) - 1 as rang
  from opinions_partis
)
update opinions_partis p
set couleur = (array['indigo','corail','olive','prune','turquoise','ambre','ardoise','rose','vert','violet'])[(n.rang % 10) + 1]
from numerotes n
where p.id = n.id;

alter table opinions_propositions
  add column termes jsonb not null default '[]'::jsonb
    check (jsonb_typeof(termes) = 'array');
