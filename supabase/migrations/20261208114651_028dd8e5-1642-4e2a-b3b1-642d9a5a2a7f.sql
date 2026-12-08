ALTER TABLE public.orcamentos ADD COLUMN po_grupo_id uuid;

CREATE INDEX orcamentos_po_grupo_empresa_idx
  ON public.orcamentos (empresa_id, po_grupo_id)
  WHERE po_grupo_id IS NOT NULL;

COMMENT ON COLUMN public.orcamentos.po_grupo_id IS 'Explicit user-selected P.O. attachment group; equal P.O. text alone never groups quotes.';