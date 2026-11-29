BEGIN;

-- A single replaceable research record, independent of canonical Brand writes.
CREATE TABLE public.brand_discoveries (
  brand_id uuid PRIMARY KEY REFERENCES public.brands(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  discovery_id uuid NOT NULL,
  brand_revision bigint NOT NULL CHECK (brand_revision > 0),
  started_at timestamptz NOT NULL,
  researched_at timestamptz NOT NULL DEFAULT now(),
  record jsonb NOT NULL CHECK (jsonb_typeof(record) = 'object' AND octet_length(record::text) <= 262144),
  review jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(review) = 'object')
);

ALTER TABLE public.brand_discoveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.brand_discoveries FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.brand_discoveries TO brand_knowledge_runtime;
CREATE POLICY bw49_discovery_backend ON public.brand_discoveries
  FOR ALL TO brand_knowledge_runtime
  USING (SESSION_USER = 'tendra_app_runtime'::name)
  WITH CHECK (SESSION_USER = 'tendra_app_runtime'::name);

COMMIT;
