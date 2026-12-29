CREATE OR REPLACE FUNCTION public.customer_portal_report(p_email text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT coalesce(jsonb_agg(jsonb_build_object('customer',jsonb_build_object('id',c.id,'nome',c.nome),'company',jsonb_build_object('id',e.id,'nome',e.nome,'logo_url',e.logo_url,'email',e.email,'telefone',e.telefone),'orders',coalesce((SELECT jsonb_agg(jsonb_build_object('id',o.id,'work_order_id',o.id,'quote_id',q.id,'numero_ordem',o.numero_ordem,'equipamento',o.equipamento,'numero_serie',o.numero_serie,'status',o.status,'data_entrada',o.data_entrada,'data_analise',o.data_analise,'data_finalizacao',o.data_finalizacao,'data_documento_entrega',o.data_documento_entrega,'data_assinatura_entrega',o.data_assinatura_entrega,'delivery_method',o.delivery_method,'tempo_estimado',o.tempo_estimado,'descricao_problema',o.descricao_problema,'solucao_proposta',o.solucao_proposta,'laudo_tecnico',o.laudo_tecnico,'laudo_tecnico_en',o.laudo_tecnico_en,'quote_status',q.status,'numero_pedido',q.numero_pedido,'quote_numero',q.numero,'camisa',o.camisa,'haste_comprimento',o.haste_comprimento,'curso',o.curso,'pressao_trabalho',o.pressao_trabalho,'pecas_necessarias',o.pecas_necessarias,'servicos_necessarios',o.servicos_necessarios,'usinagem_necessaria',o.usinagem_necessaria,'observacoes_tecnicas',o.observacoes_tecnicas) ORDER BY o.data_entrada DESC) FROM public.ordens_servico o LEFT JOIN public.recebimentos r ON r.id=o.recebimento_id AND r.empresa_id=o.empresa_id LEFT JOIN LATERAL (SELECT b.* FROM public.orcamentos b WHERE b.empresa_id=o.empresa_id AND b.cliente_id=c.id AND (b.id=o.orcamento_id OR b.ordem_servico_id=o.id) ORDER BY (b.id=o.orcamento_id) DESC NULLS LAST,b.created_at DESC LIMIT 1) q ON true WHERE o.empresa_id=c.empresa_id AND (o.cliente_id=c.id OR (o.cliente_id IS NULL AND r.cliente_id=c.id) OR (o.cliente_id IS NULL AND r.cliente_id IS NULL AND q.cliente_id=c.id))), '[]'::jsonb))), '[]'::jsonb)
 FROM public.clientes c JOIN public.empresas e ON e.id=c.empresa_id
 WHERE p_email IS NOT NULL AND EXISTS(SELECT 1 FROM public.customer_portal_access a WHERE a.cliente_id=c.id AND a.empresa_id=c.empresa_id AND a.ativo AND lower(a.email)=lower(p_email));
$function$;

CREATE OR REPLACE FUNCTION public.customer_portal_report_for_customer(p_empresa_id uuid, p_cliente_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT coalesce(jsonb_agg(jsonb_build_object('customer',jsonb_build_object('id',c.id,'nome',c.nome),'company',jsonb_build_object('id',e.id,'nome',e.nome,'logo_url',e.logo_url,'email',e.email,'telefone',e.telefone),'orders',coalesce((SELECT jsonb_agg(jsonb_build_object('id',o.id,'work_order_id',o.id,'quote_id',q.id,'numero_ordem',o.numero_ordem,'equipamento',o.equipamento,'numero_serie',o.numero_serie,'status',o.status,'data_entrada',o.data_entrada,'data_analise',o.data_analise,'data_finalizacao',o.data_finalizacao,'data_documento_entrega',o.data_documento_entrega,'data_assinatura_entrega',o.data_assinatura_entrega,'delivery_method',o.delivery_method,'tempo_estimado',o.tempo_estimado,'descricao_problema',o.descricao_problema,'solucao_proposta',o.solucao_proposta,'laudo_tecnico',o.laudo_tecnico,'laudo_tecnico_en',o.laudo_tecnico_en,'quote_status',q.status,'numero_pedido',q.numero_pedido,'quote_numero',q.numero,'camisa',o.camisa,'haste_comprimento',o.haste_comprimento,'curso',o.curso,'pressao_trabalho',o.pressao_trabalho,'pecas_necessarias',o.pecas_necessarias,'servicos_necessarios',o.servicos_necessarios,'usinagem_necessaria',o.usinagem_necessaria,'observacoes_tecnicas',o.observacoes_tecnicas) ORDER BY o.data_entrada DESC) FROM public.ordens_servico o LEFT JOIN public.recebimentos r ON r.id=o.recebimento_id AND r.empresa_id=o.empresa_id LEFT JOIN LATERAL (SELECT b.* FROM public.orcamentos b WHERE b.empresa_id=o.empresa_id AND b.cliente_id=c.id AND (b.id=o.orcamento_id OR b.ordem_servico_id=o.id) ORDER BY (b.id=o.orcamento_id) DESC NULLS LAST,b.created_at DESC LIMIT 1) q ON true WHERE o.empresa_id=c.empresa_id AND (o.cliente_id=c.id OR (o.cliente_id IS NULL AND r.cliente_id=c.id) OR (o.cliente_id IS NULL AND r.cliente_id IS NULL AND q.cliente_id=c.id))), '[]'::jsonb))), '[]'::jsonb)
 FROM public.clientes c JOIN public.empresas e ON e.id=c.empresa_id
 WHERE p_empresa_id IS NOT NULL AND p_cliente_id IS NOT NULL AND c.id=p_cliente_id AND c.empresa_id=p_empresa_id;
$function$;

-- MEC HYDRO (US) only: orders and quotes saved without their customer, when the name matches exactly one saved customer.
UPDATE public.ordens_servico o SET cliente_id=(SELECT c.id FROM public.clientes c WHERE c.empresa_id=o.empresa_id AND lower(trim(c.nome))=lower(trim(o.cliente_nome)))
WHERE o.empresa_id='75a36c77-793a-4f0f-b939-a2d79f5383b3' AND o.cliente_id IS NULL
  AND NOT EXISTS(SELECT 1 FROM public.recebimentos r WHERE r.id=o.recebimento_id AND r.cliente_id IS NOT NULL)
  AND (SELECT count(*) FROM public.clientes c WHERE c.empresa_id=o.empresa_id AND lower(trim(c.nome))=lower(trim(o.cliente_nome)))=1;

UPDATE public.orcamentos q SET cliente_id=(SELECT c.id FROM public.clientes c WHERE c.empresa_id=q.empresa_id AND lower(trim(c.nome))=lower(trim(q.cliente_nome)))
WHERE q.empresa_id='75a36c77-793a-4f0f-b939-a2d79f5383b3' AND q.cliente_id IS NULL
  AND (SELECT count(*) FROM public.clientes c WHERE c.empresa_id=q.empresa_id AND lower(trim(c.nome))=lower(trim(q.cliente_nome)))=1;