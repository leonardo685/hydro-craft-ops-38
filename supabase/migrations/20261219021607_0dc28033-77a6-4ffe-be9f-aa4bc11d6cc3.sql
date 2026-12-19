DO $$ DECLARE d text; f text; BEGIN FOREACH f IN ARRAY ARRAY['public.customer_portal_report(text)','public.customer_portal_report_for_customer(uuid,uuid)'] LOOP SELECT pg_get_functiondef(f::regprocedure) INTO d; d := replace(d,'''id'',o.id,''numero_ordem''','''id'',o.id,''work_order_id'',o.id,''quote_id'',q.id,''numero_ordem'''); EXECUTE d; END LOOP; END $$;
CREATE OR REPLACE FUNCTION public.customer_portal_approve_saved_quote(p_email text, p_quote_id uuid, p_numero_pedido text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE s record; q public.orcamentos%ROWTYPE; v_os jsonb; v_final numeric; v_due date;
 v_po text := NULLIF(btrim(left(coalesce(p_numero_pedido, ''), 60)), '');
BEGIN
 SELECT c.empresa_id,c.id AS cliente_id,c.nome AS cliente_nome INTO s
 FROM public.orcamentos b JOIN public.clientes c ON c.id=b.cliente_id AND c.empresa_id=b.empresa_id JOIN public.empresas e ON e.id=c.empresa_id
 WHERE b.id=p_quote_id AND p_email IS NOT NULL AND upper(e.nome) LIKE '%MEC HYDRO%'
 AND EXISTS(SELECT 1 FROM public.customer_portal_access a WHERE a.empresa_id=c.empresa_id AND a.cliente_id=c.id AND a.ativo AND lower(a.email)=lower(p_email));
 IF NOT FOUND THEN RAISE EXCEPTION 'Quote not available' USING ERRCODE='42501'; END IF;
 SELECT * INTO q FROM public.orcamentos WHERE id=p_quote_id AND empresa_id=s.empresa_id AND cliente_id=s.cliente_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Quote not available' USING ERRCODE='42501'; END IF;
 IF q.status <> 'pendente' THEN RAISE EXCEPTION 'Quote is not awaiting approval' USING ERRCODE='P0002'; END IF;
 v_final := round(coalesce(q.valor,0)*(1-coalesce(q.desconto_percentual,0)/100),2);
 v_due := current_date + coalesce(q.prazo_pagamento,30);
 SELECT jsonb_build_object('id',o.id,'status',o.status,'valor_estimado',o.valor_estimado,'orcamento_id',o.orcamento_id,'numero_ordem',o.numero_ordem) INTO v_os FROM public.ordens_servico o WHERE o.id=q.ordem_servico_id AND o.empresa_id=q.empresa_id;
 UPDATE public.orcamentos SET status='aprovado',data_aprovacao=now(),data_vencimento=v_due,numero_pedido=coalesce(v_po,numero_pedido),descricao=btrim(coalesce(descricao,'') || E'\n\nDetalhes da Aprovação:\n- Aprovado pelo cliente no portal: ' || lower(p_email) || CASE WHEN v_po IS NOT NULL THEN E'\n- Número do Pedido: ' || v_po ELSE '' END) WHERE id=q.id AND empresa_id=q.empresa_id;
 UPDATE public.ordens_servico o SET status=CASE WHEN o.status IN ('pendente','em_andamento') THEN 'aprovada' ELSE o.status END,orcamento_id=q.id,valor_estimado=CASE WHEN o.id=q.ordem_servico_id THEN v_final ELSE o.valor_estimado END
 WHERE o.empresa_id=q.empresa_id AND (o.id=q.ordem_servico_id OR o.orcamento_id=q.id) AND (o.cliente_id IS NULL OR o.cliente_id=q.cliente_id);
 INSERT INTO public.acoes_reversiveis(empresa_id,user_nome,user_email,tipo,descricao,entidade_principal_tipo,entidade_principal_id,estado_anterior,estado_novo)
 VALUES(q.empresa_id,'Customer portal - ' || s.cliente_nome,lower(p_email),'orcamento_aprovado','Cliente aprovou orçamento ' || q.numero || ' (' || s.cliente_nome || ') pelo portal','orcamento',q.id::text,
 jsonb_build_object('orcamento',jsonb_build_object('status',q.status,'data_aprovacao',q.data_aprovacao,'valor',q.valor,'prazo_pagamento',q.prazo_pagamento,'data_vencimento',q.data_vencimento,'numero_pedido',q.numero_pedido,'po_grupo_id',q.po_grupo_id,'descricao',q.descricao),'ordem_servico',v_os),
 jsonb_build_object('orcamento',jsonb_build_object('status','aprovado','numero_pedido',coalesce(v_po,q.numero_pedido),'po_grupo_id',q.po_grupo_id),'ordem_servico',CASE WHEN v_os IS NULL THEN NULL ELSE jsonb_build_object('id',v_os->>'id','status','aprovada') END));
 RETURN jsonb_build_object('empresa_id',q.empresa_id,'cliente_nome',s.cliente_nome,'equipamento',q.assunto_proposta,'quote_numero',q.numero,'numero_pedido',coalesce(v_po,q.numero_pedido));
END $$;
REVOKE ALL ON FUNCTION public.customer_portal_approve_saved_quote(text,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.customer_portal_approve_saved_quote(text,uuid,text) TO service_role;