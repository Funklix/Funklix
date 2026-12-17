BEGIN;

CREATE TABLE public.brand_kit_media (
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  uploader text NOT NULL,
  mime_type text NOT NULL CHECK (mime_type IN ('image/png','image/jpeg','image/webp','image/gif')),
  content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 2097152),
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  PRIMARY KEY (brand_id, id)
);

ALTER TABLE public.brand_kit_media ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.brand_kit_media FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.brand_kit_media TO brand_knowledge_runtime;
CREATE POLICY bw51_brand_kit_backend ON public.brand_kit_media
  FOR ALL TO brand_knowledge_runtime
  USING (SESSION_USER = 'tendra_app_runtime'::name)
  WITH CHECK (SESSION_USER = 'tendra_app_runtime'::name);

CREATE INDEX bw51_brand_kit_expiry ON public.brand_kit_media (created_at) WHERE approved_at IS NULL;

COMMIT;
