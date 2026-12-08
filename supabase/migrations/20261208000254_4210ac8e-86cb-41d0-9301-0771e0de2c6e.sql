CREATE TABLE public.delivery_signature_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  ordem_id uuid NOT NULL REFERENCES public.ordens_servico(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  recipient_email text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  consumed_at timestamptz,
  signer_name text,
  signer_phone text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.delivery_signature_links TO service_role;

ALTER TABLE public.delivery_signature_links ENABLE ROW LEVEL SECURITY;

CREATE INDEX delivery_signature_links_order_idx
  ON public.delivery_signature_links (empresa_id, ordem_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.complete_delivery_signature(
  p_token_hash text,
  p_signature_path text,
  p_signer_name text,
  p_signer_phone text
)
RETURNS TABLE (ordem_id uuid, signed_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_link public.delivery_signature_links%ROWTYPE;
  v_now timestamptz := now();
BEGIN
  SELECT * INTO v_link
  FROM public.delivery_signature_links
  WHERE token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND OR v_link.consumed_at IS NOT NULL OR v_link.expires_at <= v_now THEN
    RAISE EXCEPTION 'Signing link is invalid, expired or already used';
  END IF;

  IF p_signature_path IS NULL OR p_signature_path NOT LIKE
    v_link.empresa_id::text || '/' || v_link.ordem_id::text || '/%.png' THEN
    RAISE EXCEPTION 'Signature path does not belong to this order';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.ordens_servico
    WHERE id = v_link.ordem_id
      AND empresa_id = v_link.empresa_id
      AND assinatura_entrega_path IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'This delivery has already been signed';
  END IF;

  UPDATE public.ordens_servico
  SET assinatura_entrega_path = p_signature_path,
      data_assinatura_entrega = v_now
  WHERE id = v_link.ordem_id
    AND empresa_id = v_link.empresa_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found in this company';
  END IF;

  UPDATE public.delivery_signature_links
  SET consumed_at = v_now,
      signer_name = p_signer_name,
      signer_phone = p_signer_phone
  WHERE id = v_link.id;

  RETURN QUERY SELECT v_link.ordem_id, v_now;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_delivery_signature(text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_delivery_signature(text, text, text, text) TO service_role;