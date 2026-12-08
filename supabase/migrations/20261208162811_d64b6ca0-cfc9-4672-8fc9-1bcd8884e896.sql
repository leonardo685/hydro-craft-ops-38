ALTER TABLE public.orcamentos
  ADD COLUMN IF NOT EXISTS data_entrega date;

UPDATE public.orcamentos AS o
SET data_entrega = (
  SELECT MAX(os.data_documento_entrega)::date
  FROM public.ordens_servico AS os
  WHERE os.orcamento_id = o.id
    AND os.empresa_id = o.empresa_id
    AND os.data_documento_entrega IS NOT NULL
)
WHERE o.data_entrega IS NULL
  AND EXISTS (
    SELECT 1
    FROM public.ordens_servico AS os
    WHERE os.orcamento_id = o.id
      AND os.empresa_id = o.empresa_id
      AND os.data_documento_entrega IS NOT NULL
  );

COMMENT ON COLUMN public.orcamentos.data_entrega IS 'Actual customer delivery date for the finalized invoice; independent per quote.';