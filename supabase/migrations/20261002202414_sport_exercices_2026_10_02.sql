CREATE TABLE IF NOT EXISTS public.sport_exercices (
  id                  text PRIMARY KEY,
  nom_fr              text NOT NULL,
  nom_en              text NOT NULL,
  muscle_principal    text NOT NULL,
  muscles_secondaires text[] NOT NULL DEFAULT '{}',
  equipement          text,
  categorie           text NOT NULL,
  niveau              text,
  mecanique           text,
  type_mesure         text NOT NULL DEFAULT 'poids_reps'
    CHECK (type_mesure IN ('poids_reps', 'reps', 'duree', 'poids_duree')),
  instructions_fr     text[] NOT NULL DEFAULT '{}',
  images              text[] NOT NULL DEFAULT '{}',
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sport_exercices_muscle_idx ON public.sport_exercices (muscle_principal);

ALTER TABLE public.sport_exercices ENABLE ROW LEVEL SECURITY;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('sport-exercices', 'sport-exercices', true, 2097152, ARRAY['image/webp', 'image/jpeg'])
ON CONFLICT (id) DO NOTHING;
