ALTER TABLE public.sport_exercices
  ADD COLUMN IF NOT EXISTS poses jsonb;
