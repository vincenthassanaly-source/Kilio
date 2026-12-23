-- Jour du mois voulu par une tâche mensuelle dont l'échéance a dû être calée sur un mois
-- plus court : « le 31 » coché fin janvier tombe le 28 février, puis doit revenir au 31 mars
-- (et non rester au 28). Vide dans tous les autres cas.
-- Additif uniquement : colonne facultative, aucune ligne modifiée. Le code fonctionne aussi
-- sans elle (la tâche reste alors au 28). Retour arrière : supprimer la colonne.
ALTER TABLE public.taches
  ADD COLUMN IF NOT EXISTS recurrence_jour smallint
  CONSTRAINT taches_recurrence_jour_check CHECK (recurrence_jour BETWEEN 29 AND 31);
