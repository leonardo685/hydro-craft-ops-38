CREATE OR REPLACE FUNCTION public.salvar_cotacao_compra(p_empresa_id uuid, p_id uuid, p_observacoes text, p_prazo date, p_itens jsonb, p_fornecedores uuid[]) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE v_id uuid; v_item jsonb; v_fornecedor uuid; v_numero text;
BEGIN
IF auth.uid() IS NULL OR NOT public.user_belongs_to_empresa(p_empresa_id) THEN RAISE EXCEPTION 'Company access required'; END IF;
IF jsonb_typeof(p_itens) <> 'array' OR jsonb_array_length(p_itens) NOT BETWEEN 1 AND 200 OR coalesce(cardinality(p_fornecedores),0) NOT BETWEEN 1 AND 30 THEN RAISE EXCEPTION 'Choose 1–200 items and 1–30 suppliers'; END IF;
IF EXISTS (SELECT 1 FROM unnest(p_fornecedores) f WHERE NOT EXISTS(SELECT 1 FROM public.fornecedores s WHERE s.id=f AND s.empresa_id=p_empresa_id)) THEN RAISE EXCEPTION 'Supplier unavailable'; END IF;
IF p_id IS NULL THEN
v_numero:=public.gerar_proximo_numero_cotacao(p_empresa_id);
INSERT INTO public.cotacoes(empresa_id,numero,status,observacoes,prazo_resposta,criado_por) VALUES(p_empresa_id,v_numero,'aberta',p_observacoes,p_prazo,auth.uid()) RETURNING id INTO v_id;
ELSE
SELECT id INTO v_id FROM public.cotacoes WHERE id=p_id AND empresa_id=p_empresa_id FOR UPDATE;
IF v_id IS NULL THEN RAISE EXCEPTION 'Quotation unavailable'; END IF;
UPDATE public.cotacoes SET observacoes=p_observacoes,prazo_resposta=p_prazo WHERE id=v_id AND empresa_id=p_empresa_id;
END IF;
FOR v_item IN SELECT value FROM jsonb_array_elements(p_itens) LOOP
IF length(trim(coalesce(v_item->>'descricao',''))) NOT BETWEEN 1 AND 2000 OR (v_item->>'quantidade')::numeric <= 0 THEN RAISE EXCEPTION 'Items require description and positive quantity'; END IF;
IF nullif(v_item->>'ordem_servico_id','') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.ordens_servico WHERE id=(v_item->>'ordem_servico_id')::uuid AND empresa_id=p_empresa_id) THEN RAISE EXCEPTION 'Order unavailable'; END IF;
IF nullif(v_item->>'id','') IS NOT NULL THEN
UPDATE public.cotacao_itens SET descricao=v_item->>'descricao',quantidade=(v_item->>'quantidade')::numeric,unidade=coalesce(v_item->>'unidade','un') WHERE id=(v_item->>'id')::uuid AND cotacao_id=v_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Item unavailable'; END IF;
ELSE
INSERT INTO public.cotacao_itens(cotacao_id,descricao,quantidade,unidade,ordem_servico_id) VALUES(v_id,v_item->>'descricao',(v_item->>'quantidade')::numeric,coalesce(v_item->>'unidade','un'),nullif(v_item->>'ordem_servico_id','')::uuid) RETURNING id INTO v_fornecedor;
v_item:=jsonb_set(v_item,'{id}',to_jsonb(v_fornecedor::text));
p_itens:=p_itens || jsonb_build_array(v_item);
END IF;
END LOOP;
DELETE FROM public.cotacao_itens WHERE cotacao_id=v_id AND id NOT IN(SELECT (value->>'id')::uuid FROM jsonb_array_elements(p_itens) WHERE nullif(value->>'id','') IS NOT NULL);
DELETE FROM public.cotacao_fornecedores WHERE cotacao_id=v_id AND fornecedor_id <> ALL(p_fornecedores);
FOREACH v_fornecedor IN ARRAY p_fornecedores LOOP
IF NOT EXISTS(SELECT 1 FROM public.cotacao_fornecedores WHERE cotacao_id=v_id AND fornecedor_id=v_fornecedor) THEN
INSERT INTO public.cotacao_fornecedores(cotacao_id,fornecedor_id,fornecedor_nome,fornecedor_email,fornecedor_whatsapp,prazo_pagamento_dias) SELECT v_id,id,nome,coalesce(email_cotacao,email),coalesce(whatsapp,telefone),coalesce(prazo_pagamento_padrao_dias,28) FROM public.fornecedores WHERE id=v_fornecedor AND empresa_id=p_empresa_id;
END IF;
END LOOP;
RETURN v_id;
END; $$;
REVOKE ALL ON FUNCTION public.salvar_cotacao_compra(uuid,uuid,text,date,jsonb,uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.salvar_cotacao_compra(uuid,uuid,text,date,jsonb,uuid[]) TO authenticated;