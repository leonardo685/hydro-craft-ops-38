ALTER TABLE public.orcamentos
  ADD COLUMN IF NOT EXISTS documento_entrega_url text,
  ADD COLUMN IF NOT EXISTS data_documento_entrega timestamptz,
  ADD COLUMN IF NOT EXISTS assinatura_entrega_path text,
  ADD COLUMN IF NOT EXISTS data_assinatura_entrega timestamptz;

ALTER TABLE public.delivery_signature_links
  ALTER COLUMN ordem_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS orcamento_id uuid REFERENCES public.orcamentos(id) ON DELETE CASCADE;

ALTER TABLE public.delivery_signature_links
  ADD CONSTRAINT delivery_signature_links_one_target CHECK ((ordem_id IS NULL) <> (orcamento_id IS NULL));

DROP POLICY IF EXISTS "Company members read delivery signatures" ON storage.objects;
DROP POLICY IF EXISTS "Company members upload delivery signatures" ON storage.objects;
DROP POLICY IF EXISTS "Company members remove delivery signatures" ON storage.objects;

CREATE POLICY "Company members read delivery signatures" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'delivery-signatures' AND (
  EXISTS (SELECT 1 FROM public.ordens_servico o WHERE o.empresa_id::text = (storage.foldername(name))[1] AND o.id::text = (storage.foldername(name))[2] AND public.user_belongs_to_empresa(o.empresa_id))
  OR EXISTS (SELECT 1 FROM public.orcamentos q WHERE q.empresa_id::text = (storage.foldername(name))[1] AND q.id::text = (storage.foldername(name))[2] AND public.user_belongs_to_empresa(q.empresa_id))
));

CREATE POLICY "Company members upload delivery signatures" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'delivery-signatures' AND (
  EXISTS (SELECT 1 FROM public.ordens_servico o WHERE o.empresa_id::text = (storage.foldername(name))[1] AND o.id::text = (storage.foldername(name))[2] AND public.user_belongs_to_empresa(o.empresa_id))
  OR EXISTS (SELECT 1 FROM public.orcamentos q WHERE q.empresa_id::text = (storage.foldername(name))[1] AND q.id::text = (storage.foldername(name))[2] AND public.user_belongs_to_empresa(q.empresa_id))
));

CREATE POLICY "Company members remove delivery signatures" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'delivery-signatures' AND (
  EXISTS (SELECT 1 FROM public.ordens_servico o WHERE o.empresa_id::text = (storage.foldername(name))[1] AND o.id::text = (storage.foldername(name))[2] AND public.user_belongs_to_empresa(o.empresa_id))
  OR EXISTS (SELECT 1 FROM public.orcamentos q WHERE q.empresa_id::text = (storage.foldername(name))[1] AND q.id::text = (storage.foldername(name))[2] AND public.user_belongs_to_empresa(q.empresa_id))
));

CREATE OR REPLACE FUNCTION public.complete_delivery_signature(p_token_hash text, p_signature_path text, p_signer_name text, p_signer_phone text)
 RETURNS TABLE(ordem_id uuid, signed_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_link public.delivery_signature_links%ROWTYPE;
  v_now timestamptz := now();
  v_target uuid;
BEGIN
  SELECT * INTO v_link
  FROM public.delivery_signature_links
  WHERE token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND OR v_link.consumed_at IS NOT NULL OR v_link.expires_at <= v_now THEN
    RAISE EXCEPTION 'Signing link is invalid, expired or already used';
  END IF;

  v_target := COALESCE(v_link.ordem_id, v_link.orcamento_id);
  IF p_signature_path IS NULL OR p_signature_path NOT LIKE
    v_link.empresa_id::text || '/' || v_target::text || '/%.png' THEN
    RAISE EXCEPTION 'Signature path does not belong to this delivery';
  END IF;

  IF v_link.ordem_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.ordens_servico
      WHERE id = v_link.ordem_id AND empresa_id = v_link.empresa_id AND assinatura_entrega_path IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'This delivery has already been signed';
    END IF;

    UPDATE public.ordens_servico
    SET assinatura_entrega_path = p_signature_path, data_assinatura_entrega = v_now
    WHERE id = v_link.ordem_id AND empresa_id = v_link.empresa_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Order not found in this company';
    END IF;
  ELSE
    IF EXISTS (
      SELECT 1 FROM public.orcamentos
      WHERE id = v_link.orcamento_id AND empresa_id = v_link.empresa_id AND assinatura_entrega_path IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'This delivery has already been signed';
    END IF;

    UPDATE public.orcamentos
    SET assinatura_entrega_path = p_signature_path, data_assinatura_entrega = v_now
    WHERE id = v_link.orcamento_id AND empresa_id = v_link.empresa_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Quote not found in this company';
    END IF;
  END IF;

  UPDATE public.delivery_signature_links
  SET consumed_at = v_now, signer_name = p_signer_name, signer_phone = p_signer_phone
  WHERE id = v_link.id;

  RETURN QUERY SELECT v_link.ordem_id, v_now;
END;
$function$;

REVOKE ALL ON FUNCTION public.complete_delivery_signature(text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_delivery_signature(text, text, text, text) TO service_role;