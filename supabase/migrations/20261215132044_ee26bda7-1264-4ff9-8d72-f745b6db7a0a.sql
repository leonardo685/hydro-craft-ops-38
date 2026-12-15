CREATE TABLE public.customer_portal_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  cliente_id uuid NOT NULL REFERENCES public.clientes(id) ON DELETE CASCADE,
  created_by uuid,
  last_sent_at timestamptz,
  last_sent_to text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, cliente_id)
);
GRANT ALL ON public.customer_portal_links TO service_role;
ALTER TABLE public.customer_portal_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY portal_links_deny_clients ON public.customer_portal_links FOR ALL TO authenticated USING (false) WITH CHECK (false);
CREATE INDEX customer_portal_links_cliente_idx ON public.customer_portal_links (cliente_id);
CREATE TRIGGER customer_portal_links_updated BEFORE UPDATE ON public.customer_portal_links FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.customer_portal_logins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  cliente_id uuid NOT NULL REFERENCES public.clientes(id) ON DELETE CASCADE,
  email text NOT NULL,
  notified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.customer_portal_logins TO authenticated;
GRANT ALL ON public.customer_portal_logins TO service_role;
ALTER TABLE public.customer_portal_logins ENABLE ROW LEVEL SECURITY;
CREATE POLICY portal_logins_staff_read ON public.customer_portal_logins FOR SELECT TO authenticated USING (public.user_belongs_to_empresa(empresa_id));
CREATE INDEX customer_portal_logins_customer_time ON public.customer_portal_logins (empresa_id, cliente_id, created_at DESC);
CREATE INDEX customer_portal_logins_cliente_idx ON public.customer_portal_logins (cliente_id);

CREATE OR REPLACE FUNCTION public.customer_portal_report_for_customer(p_empresa_id uuid, p_cliente_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT coalesce(jsonb_agg(jsonb_build_object('customer',jsonb_build_object('id',c.id,'nome',c.nome),'company',jsonb_build_object('id',e.id,'nome',e.nome,'logo_url',e.logo_url,'email',e.email,'telefone',e.telefone),'orders',coalesce((SELECT jsonb_agg(jsonb_build_object('id',o.id,'numero_ordem',o.numero_ordem,'equipamento',o.equipamento,'numero_serie',o.numero_serie,'status',o.status,'data_entrada',o.data_entrada,'data_analise',o.data_analise,'data_finalizacao',o.data_finalizacao,'data_documento_entrega',o.data_documento_entrega,'data_assinatura_entrega',o.data_assinatura_entrega,'delivery_method',o.delivery_method,'tempo_estimado',o.tempo_estimado,'descricao_problema',o.descricao_problema,'solucao_proposta',o.solucao_proposta,'laudo_tecnico',o.laudo_tecnico,'laudo_tecnico_en',o.laudo_tecnico_en,'quote_status',q.status,'numero_pedido',q.numero_pedido,'quote_numero',q.numero) ORDER BY o.data_entrada DESC) FROM public.ordens_servico o LEFT JOIN public.recebimentos r ON r.id=o.recebimento_id AND r.empresa_id=o.empresa_id LEFT JOIN LATERAL (SELECT b.* FROM public.orcamentos b WHERE b.empresa_id=o.empresa_id AND b.cliente_id=c.id AND (b.id=o.orcamento_id OR b.ordem_servico_id=o.id) ORDER BY (b.id=o.orcamento_id) DESC NULLS LAST,b.created_at DESC LIMIT 1) q ON true WHERE o.empresa_id=c.empresa_id AND (o.cliente_id=c.id OR (o.cliente_id IS NULL AND r.cliente_id=c.id) OR (o.cliente_id IS NULL AND r.cliente_id IS NULL AND q.cliente_id=c.id))), '[]'::jsonb))), '[]'::jsonb)
 FROM public.clientes c JOIN public.empresas e ON e.id=c.empresa_id
 WHERE p_empresa_id IS NOT NULL AND p_cliente_id IS NOT NULL AND c.id=p_cliente_id AND c.empresa_id=p_empresa_id;
$function$;
REVOKE ALL ON FUNCTION public.customer_portal_report_for_customer(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.customer_portal_report_for_customer(uuid, uuid) TO service_role;