CREATE TABLE public.customer_portal_comments (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  cliente_id uuid NOT NULL REFERENCES public.clientes(id) ON DELETE CASCADE,
  ordem_servico_id uuid NOT NULL REFERENCES public.ordens_servico(id) ON DELETE CASCADE,
  author_email text NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  notified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customer_portal_comments_order_idx ON public.customer_portal_comments (empresa_id, ordem_servico_id, created_at);
CREATE INDEX customer_portal_comments_cliente_idx ON public.customer_portal_comments (cliente_id);
CREATE INDEX customer_portal_comments_ordem_idx ON public.customer_portal_comments (ordem_servico_id);
GRANT SELECT ON public.customer_portal_comments TO authenticated;
GRANT ALL ON public.customer_portal_comments TO service_role;
ALTER TABLE public.customer_portal_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "portal_comments_staff_read" ON public.customer_portal_comments FOR SELECT TO authenticated USING (public.user_belongs_to_empresa(empresa_id));

-- The order, customer and quote a verified portal email may act on (same ownership rule as the report).
CREATE OR REPLACE FUNCTION public.customer_portal_order_scope(p_email text, p_ordem_id uuid)
RETURNS TABLE(empresa_id uuid, cliente_id uuid, cliente_nome text, empresa_nome text, equipamento text, orcamento_id uuid, quote_numero text, quote_status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT c.empresa_id, c.id, c.nome, e.nome, o.equipamento, q.id, q.numero, q.status
  FROM public.ordens_servico o
  JOIN public.clientes c ON c.empresa_id = o.empresa_id
  JOIN public.empresas e ON e.id = c.empresa_id
  LEFT JOIN public.recebimentos r ON r.id = o.recebimento_id AND r.empresa_id = o.empresa_id
  LEFT JOIN LATERAL (SELECT b.* FROM public.orcamentos b WHERE b.empresa_id = o.empresa_id AND b.cliente_id = c.id AND (b.id = o.orcamento_id OR b.ordem_servico_id = o.id) ORDER BY (b.id = o.orcamento_id) DESC NULLS LAST, b.created_at DESC LIMIT 1) q ON true
  WHERE o.id = p_ordem_id AND p_email IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.customer_portal_access a WHERE a.cliente_id = c.id AND a.empresa_id = c.empresa_id AND a.ativo AND lower(a.email) = lower(p_email))
    AND (o.cliente_id = c.id OR (o.cliente_id IS NULL AND r.cliente_id = c.id) OR (o.cliente_id IS NULL AND r.cliente_id IS NULL AND q.cliente_id = c.id))
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.customer_portal_add_comment(p_email text, p_ordem_id uuid, p_body text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE s record; v_body text := btrim(coalesce(p_body, '')); v_id uuid; v_at timestamptz;
BEGIN
  IF char_length(v_body) = 0 OR char_length(v_body) > 2000 THEN RAISE EXCEPTION 'Invalid comment' USING ERRCODE = '22023'; END IF;
  SELECT * INTO s FROM public.customer_portal_order_scope(p_email, p_ordem_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not available' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.customer_portal_comments (empresa_id, cliente_id, ordem_servico_id, author_email, body)
  VALUES (s.empresa_id, s.cliente_id, p_ordem_id, lower(p_email), v_body)
  RETURNING id, created_at INTO v_id, v_at;
  RETURN jsonb_build_object('id', v_id, 'created_at', v_at, 'body', v_body, 'author_email', lower(p_email),
    'empresa_id', s.empresa_id, 'cliente_nome', s.cliente_nome, 'equipamento', s.equipamento, 'quote_numero', s.quote_numero);
END $$;

CREATE OR REPLACE FUNCTION public.customer_portal_approve_quote(p_email text, p_ordem_id uuid, p_numero_pedido text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE s record; q public.orcamentos%ROWTYPE; v_os jsonb; v_final numeric; v_due date;
  v_po text := NULLIF(btrim(left(coalesce(p_numero_pedido, ''), 60)), '');
BEGIN
  SELECT * INTO s FROM public.customer_portal_order_scope(p_email, p_ordem_id);
  IF NOT FOUND OR s.orcamento_id IS NULL THEN RAISE EXCEPTION 'Quote not available' USING ERRCODE = '42501'; END IF;
  SELECT * INTO q FROM public.orcamentos WHERE id = s.orcamento_id AND empresa_id = s.empresa_id AND cliente_id = s.cliente_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quote not available' USING ERRCODE = '42501'; END IF;
  IF q.status <> 'pendente' THEN RAISE EXCEPTION 'Quote is not awaiting approval' USING ERRCODE = 'P0002'; END IF;
  v_final := round(coalesce(q.valor, 0) * (1 - coalesce(q.desconto_percentual, 0) / 100), 2);
  v_due := current_date + coalesce(q.prazo_pagamento, 30);
  SELECT jsonb_build_object('id', o.id, 'status', o.status, 'valor_estimado', o.valor_estimado, 'orcamento_id', o.orcamento_id, 'numero_ordem', o.numero_ordem)
    INTO v_os FROM public.ordens_servico o WHERE o.id = coalesce(q.ordem_servico_id, p_ordem_id) AND o.empresa_id = q.empresa_id;
  UPDATE public.orcamentos SET status = 'aprovado', data_aprovacao = now(), data_vencimento = v_due,
    numero_pedido = coalesce(v_po, numero_pedido),
    descricao = btrim(coalesce(descricao, '') || E'\n\nDetalhes da Aprovação:\n- Aprovado pelo cliente no portal: ' || lower(p_email)
      || CASE WHEN v_po IS NOT NULL THEN E'\n- Número do Pedido: ' || v_po ELSE '' END)
  WHERE id = q.id;
  -- Orders already in production or later keep their stage.
  UPDATE public.ordens_servico o SET
    status = CASE WHEN o.status IN ('pendente', 'em_andamento') THEN 'aprovada' ELSE o.status END,
    orcamento_id = q.id,
    valor_estimado = CASE WHEN o.id = q.ordem_servico_id THEN v_final ELSE o.valor_estimado END
  WHERE o.empresa_id = q.empresa_id AND (o.id = q.ordem_servico_id OR o.orcamento_id = q.id);
  INSERT INTO public.acoes_reversiveis (empresa_id, user_nome, user_email, tipo, descricao, entidade_principal_tipo, entidade_principal_id, estado_anterior, estado_novo)
  VALUES (q.empresa_id, 'Customer portal - ' || s.cliente_nome, lower(p_email), 'orcamento_aprovado',
    'Cliente aprovou orçamento ' || q.numero || ' (' || s.cliente_nome || ') pelo portal', 'orcamento', q.id::text,
    jsonb_build_object('orcamento', jsonb_build_object('status', q.status, 'data_aprovacao', q.data_aprovacao, 'valor', q.valor, 'prazo_pagamento', q.prazo_pagamento,
      'data_vencimento', q.data_vencimento, 'numero_pedido', q.numero_pedido, 'po_grupo_id', q.po_grupo_id, 'descricao', q.descricao), 'ordem_servico', v_os),
    jsonb_build_object('orcamento', jsonb_build_object('status', 'aprovado', 'numero_pedido', coalesce(v_po, q.numero_pedido), 'po_grupo_id', q.po_grupo_id),
      'ordem_servico', CASE WHEN v_os IS NULL THEN NULL ELSE jsonb_build_object('id', v_os->>'id', 'status', 'aprovada') END));
  RETURN jsonb_build_object('empresa_id', q.empresa_id, 'cliente_nome', s.cliente_nome, 'equipamento', s.equipamento,
    'quote_numero', q.numero, 'numero_pedido', coalesce(v_po, q.numero_pedido));
END $$;

REVOKE ALL ON FUNCTION public.customer_portal_order_scope(text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.customer_portal_add_comment(text, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.customer_portal_approve_quote(text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.customer_portal_order_scope(text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.customer_portal_add_comment(text, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.customer_portal_approve_quote(text, uuid, text) TO service_role;