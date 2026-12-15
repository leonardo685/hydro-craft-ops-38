CREATE TABLE public.quickbooks_conexoes (
  empresa_id uuid PRIMARY KEY REFERENCES public.empresas(id) ON DELETE CASCADE,
  realm_id text NOT NULL,
  nome_empresa text,
  status text NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa','reconectar')),
  sincronizar_desde date NOT NULL,
  conectado_por uuid,
  ultima_sincronizacao timestamptz,
  ultimo_resumo jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.quickbooks_conexoes TO authenticated;
GRANT ALL ON public.quickbooks_conexoes TO service_role;
ALTER TABLE public.quickbooks_conexoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY quickbooks_conexoes_staff_read ON public.quickbooks_conexoes FOR SELECT TO authenticated USING (public.user_belongs_to_empresa(empresa_id));
CREATE TRIGGER quickbooks_conexoes_updated BEFORE UPDATE ON public.quickbooks_conexoes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.quickbooks_segredos (
  empresa_id uuid PRIMARY KEY REFERENCES public.quickbooks_conexoes(empresa_id) ON DELETE CASCADE,
  refresh_token_cifrado text NOT NULL,
  access_token_cifrado text,
  access_expira_em timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.quickbooks_segredos TO service_role;
ALTER TABLE public.quickbooks_segredos ENABLE ROW LEVEL SECURITY;
CREATE POLICY quickbooks_segredos_deny_clients ON public.quickbooks_segredos FOR ALL TO authenticated USING (false) WITH CHECK (false);
CREATE TRIGGER quickbooks_segredos_updated BEFORE UPDATE ON public.quickbooks_segredos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.extrato_transacoes ADD COLUMN categoria_origem text;