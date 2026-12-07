ALTER TABLE public.ordens_servico ADD COLUMN IF NOT EXISTS cliente_id uuid REFERENCES public.clientes(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS ordens_servico_cliente_empresa_idx ON public.ordens_servico(empresa_id,cliente_id);
UPDATE public.ordens_servico o SET cliente_id=r.cliente_id FROM public.recebimentos r JOIN public.clientes c ON c.id=r.cliente_id AND c.empresa_id=r.empresa_id WHERE o.recebimento_id=r.id AND o.empresa_id=r.empresa_id AND o.cliente_id IS NULL;
UPDATE public.ordens_servico o SET cliente_id=q.cliente_id FROM public.orcamentos q JOIN public.clientes c ON c.id=q.cliente_id AND c.empresa_id=q.empresa_id WHERE o.orcamento_id=q.id AND o.empresa_id=q.empresa_id AND o.cliente_id IS NULL;
CREATE TABLE public.customer_portal_access (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), empresa_id uuid NOT NULL REFERENCES public.empresas(id), cliente_id uuid NOT NULL REFERENCES public.clientes(id) ON DELETE CASCADE, email text NOT NULL, ativo boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(empresa_id,cliente_id,email)
);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.customer_portal_access TO authenticated;
GRANT ALL ON public.customer_portal_access TO service_role;
ALTER TABLE public.customer_portal_access ENABLE ROW LEVEL SECURITY;
CREATE POLICY portal_access_staff ON public.customer_portal_access FOR ALL TO authenticated USING(public.user_belongs_to_empresa(empresa_id)) WITH CHECK(public.user_belongs_to_empresa(empresa_id) AND EXISTS(SELECT 1 FROM public.clientes c WHERE c.id=cliente_id AND c.empresa_id=customer_portal_access.empresa_id));
CREATE TRIGGER customer_portal_access_updated BEFORE UPDATE ON public.customer_portal_access FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE OR REPLACE FUNCTION public.validate_customer_ownership() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
IF NEW.cliente_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.clientes WHERE id=NEW.cliente_id AND empresa_id=NEW.empresa_id) THEN RAISE EXCEPTION 'Customer must belong to the same company'; END IF;
IF TG_TABLE_NAME='customer_portal_access' THEN NEW.email=lower(trim(NEW.email)); IF NEW.email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'Invalid email'; END IF; END IF;
RETURN NEW; END $$;
CREATE TRIGGER portal_customer_scope BEFORE INSERT OR UPDATE ON public.customer_portal_access FOR EACH ROW EXECUTE FUNCTION public.validate_customer_ownership();
CREATE TRIGGER order_customer_scope BEFORE INSERT OR UPDATE OF cliente_id,empresa_id ON public.ordens_servico FOR EACH ROW EXECUTE FUNCTION public.validate_customer_ownership();
CREATE OR REPLACE FUNCTION public.customer_portal_report() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('customer',jsonb_build_object('id',c.id,'nome',c.nome),'company',jsonb_build_object('id',e.id,'nome',e.nome,'logo_url',e.logo_url,'email',e.email,'telefone',e.telefone),'orders',coalesce((SELECT jsonb_agg(jsonb_build_object('id',o.id,'numero_ordem',o.numero_ordem,'equipamento',o.equipamento,'numero_serie',o.numero_serie,'status',o.status,'data_entrada',o.data_entrada,'data_analise',o.data_analise,'data_finalizacao',o.data_finalizacao,'data_documento_entrega',o.data_documento_entrega,'data_assinatura_entrega',o.data_assinatura_entrega,'tempo_estimado',o.tempo_estimado,'laudo_tecnico',o.laudo_tecnico,'laudo_tecnico_en',o.laudo_tecnico_en,'quote_status',q.status,'numero_pedido',q.numero_pedido,'quote_numero',q.numero) ORDER BY o.data_entrada DESC) FROM public.ordens_servico o LEFT JOIN public.recebimentos r ON r.id=o.recebimento_id AND r.empresa_id=o.empresa_id LEFT JOIN public.orcamentos q ON q.id=o.orcamento_id AND q.empresa_id=o.empresa_id WHERE o.empresa_id=c.empresa_id AND (o.cliente_id=c.id OR (o.cliente_id IS NULL AND r.cliente_id=c.id) OR (o.cliente_id IS NULL AND r.cliente_id IS NULL AND q.cliente_id=c.id))), '[]'::jsonb))), '[]'::jsonb)
 FROM public.clientes c JOIN public.empresas e ON e.id=c.empresa_id
 WHERE auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM public.customer_portal_access a JOIN auth.users u ON u.id=auth.uid() AND u.email_confirmed_at IS NOT NULL WHERE a.cliente_id=c.id AND a.empresa_id=c.empresa_id AND a.ativo AND lower(a.email)=lower(u.email));
$$;
REVOKE ALL ON FUNCTION public.customer_portal_report() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.customer_portal_report() TO authenticated;
