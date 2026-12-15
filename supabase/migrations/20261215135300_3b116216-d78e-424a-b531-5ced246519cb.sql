CREATE TABLE public.plaid_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  plaid_item_id text NOT NULL UNIQUE,
  institution_id text,
  institution_name text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','login_required','error')),
  error_code text,
  last_synced_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX plaid_items_empresa_idx ON public.plaid_items (empresa_id);
GRANT SELECT ON public.plaid_items TO authenticated;
GRANT ALL ON public.plaid_items TO service_role;
ALTER TABLE public.plaid_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members view their company bank connections" ON public.plaid_items FOR SELECT TO authenticated USING (public.user_belongs_to_empresa(empresa_id));

CREATE TABLE public.plaid_item_secrets (
  item_id uuid PRIMARY KEY REFERENCES public.plaid_items(id) ON DELETE CASCADE,
  access_token_enc text NOT NULL,
  sync_cursor text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.plaid_item_secrets TO service_role;
ALTER TABLE public.plaid_item_secrets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "plaid_item_secrets_deny_clients" ON public.plaid_item_secrets FOR ALL TO authenticated, anon USING (false) WITH CHECK (false);

CREATE TABLE public.plaid_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.plaid_items(id) ON DELETE CASCADE,
  plaid_account_id text NOT NULL UNIQUE,
  conta_bancaria_id uuid REFERENCES public.contas_bancarias(id) ON DELETE SET NULL,
  name text NOT NULL,
  official_name text,
  mask text,
  type text,
  subtype text,
  current_balance numeric,
  available_balance numeric,
  iso_currency text,
  balance_updated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX plaid_accounts_empresa_idx ON public.plaid_accounts (empresa_id);
CREATE INDEX plaid_accounts_item_idx ON public.plaid_accounts (item_id);
CREATE INDEX plaid_accounts_conta_idx ON public.plaid_accounts (conta_bancaria_id);
GRANT SELECT ON public.plaid_accounts TO authenticated;
GRANT ALL ON public.plaid_accounts TO service_role;
ALTER TABLE public.plaid_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members view their company linked accounts" ON public.plaid_accounts FOR SELECT TO authenticated USING (public.user_belongs_to_empresa(empresa_id));

CREATE TABLE public.plaid_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.plaid_accounts(id) ON DELETE CASCADE,
  plaid_transaction_id text NOT NULL UNIQUE,
  data date NOT NULL,
  descricao text NOT NULL,
  merchant_name text,
  valor numeric NOT NULL CHECK (valor >= 0),
  tipo text NOT NULL CHECK (tipo IN ('entrada','saida')),
  pending boolean NOT NULL DEFAULT false,
  plaid_categoria text,
  plaid_categoria_detalhe text,
  categoria_sugerida_id uuid REFERENCES public.categorias_financeiras(id) ON DELETE SET NULL,
  fornecedor_sugerido text,
  sugestao_origem text,
  status text NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review','approved','ignored')),
  categoria_id uuid REFERENCES public.categorias_financeiras(id) ON DELETE SET NULL,
  fornecedor text,
  lancamento_id uuid REFERENCES public.lancamentos_financeiros(id) ON DELETE SET NULL,
  approved_by uuid,
  approved_at timestamptz,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX plaid_transactions_review_idx ON public.plaid_transactions (empresa_id, status, data DESC);
CREATE INDEX plaid_transactions_account_idx ON public.plaid_transactions (account_id);
CREATE INDEX plaid_transactions_lancamento_idx ON public.plaid_transactions (lancamento_id);
CREATE INDEX plaid_transactions_cat_sug_idx ON public.plaid_transactions (categoria_sugerida_id);
CREATE INDEX plaid_transactions_cat_idx ON public.plaid_transactions (categoria_id);
GRANT SELECT ON public.plaid_transactions TO authenticated;
GRANT ALL ON public.plaid_transactions TO service_role;
ALTER TABLE public.plaid_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members view their company bank transactions" ON public.plaid_transactions FOR SELECT TO authenticated USING (public.user_belongs_to_empresa(empresa_id));

CREATE TRIGGER update_plaid_items_updated_at BEFORE UPDATE ON public.plaid_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_plaid_item_secrets_updated_at BEFORE UPDATE ON public.plaid_item_secrets FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_plaid_accounts_updated_at BEFORE UPDATE ON public.plaid_accounts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_plaid_transactions_updated_at BEFORE UPDATE ON public.plaid_transactions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.aprovar_transacoes_plaid(p_empresa_id uuid, p_itens jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_item jsonb; v_tx public.plaid_transactions%ROWTYPE; v_conta text; v_cat uuid; v_forn text;
  v_lanc uuid; v_count integer := 0; v_ts timestamptz;
BEGIN
  IF auth.uid() IS NULL OR NOT public.user_belongs_to_empresa(p_empresa_id) THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  IF p_itens IS NULL OR jsonb_typeof(p_itens) <> 'array' OR jsonb_array_length(p_itens) = 0 OR jsonb_array_length(p_itens) > 500 THEN
    RAISE EXCEPTION 'Select between 1 and 500 transactions';
  END IF;
  FOR v_item IN SELECT value FROM jsonb_array_elements(p_itens) LOOP
    SELECT * INTO v_tx FROM public.plaid_transactions
      WHERE id = (v_item->>'id')::uuid AND empresa_id = p_empresa_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Transaction not found'; END IF;
    IF v_tx.status = 'approved' THEN CONTINUE; END IF;
    IF v_tx.pending OR v_tx.removed_at IS NOT NULL THEN
      RAISE EXCEPTION 'Transaction "%" has not been posted by the bank yet', v_tx.descricao;
    END IF;
    SELECT cb.nome INTO v_conta FROM public.plaid_accounts pa
      JOIN public.contas_bancarias cb ON cb.id = pa.conta_bancaria_id AND cb.empresa_id = p_empresa_id
      WHERE pa.id = v_tx.account_id AND pa.empresa_id = p_empresa_id;
    IF v_conta IS NULL THEN
      RAISE EXCEPTION 'Choose the system bank account for "%" before approving', v_tx.descricao;
    END IF;
    v_cat := NULLIF(v_item->>'categoria_id', '')::uuid;
    IF v_cat IS NULL OR NOT EXISTS (SELECT 1 FROM public.categorias_financeiras WHERE id = v_cat AND empresa_id = p_empresa_id) THEN
      RAISE EXCEPTION 'Choose a category for "%" before approving', v_tx.descricao;
    END IF;
    v_forn := NULLIF(btrim(left(coalesce(v_item->>'fornecedor', ''), 200)), '');
    v_ts := (v_tx.data::timestamp + interval '12 hours') AT TIME ZONE 'UTC';
    INSERT INTO public.lancamentos_financeiros
      (tipo, descricao, categoria_id, valor, conta_bancaria, fornecedor_cliente, data_esperada, data_realizada, pago, data_emissao, forma_pagamento, empresa_id)
    VALUES
      (v_tx.tipo, left(coalesce(NULLIF(btrim(v_tx.merchant_name), ''), v_tx.descricao), 300), v_cat, v_tx.valor, v_conta, v_forn, v_ts, v_ts, true, v_ts, 'a_vista', p_empresa_id)
    RETURNING id INTO v_lanc;
    UPDATE public.plaid_transactions
      SET status = 'approved', lancamento_id = v_lanc, categoria_id = v_cat, fornecedor = v_forn, approved_by = auth.uid(), approved_at = now()
      WHERE id = v_tx.id;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END $$;

CREATE OR REPLACE FUNCTION public.ignorar_transacoes_plaid(p_empresa_id uuid, p_ids uuid[], p_ignorar boolean)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_count integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.user_belongs_to_empresa(p_empresa_id) THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  UPDATE public.plaid_transactions
    SET status = CASE WHEN p_ignorar THEN 'ignored' ELSE 'pending_review' END
    WHERE empresa_id = p_empresa_id AND id = ANY(p_ids)
      AND status = CASE WHEN p_ignorar THEN 'pending_review' ELSE 'ignored' END;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END $$;

CREATE OR REPLACE FUNCTION public.vincular_conta_plaid(p_empresa_id uuid, p_account_id uuid, p_conta_bancaria_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.user_belongs_to_empresa(p_empresa_id) THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  IF p_conta_bancaria_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.contas_bancarias WHERE id = p_conta_bancaria_id AND empresa_id = p_empresa_id) THEN
    RAISE EXCEPTION 'Bank account not found';
  END IF;
  UPDATE public.plaid_accounts SET conta_bancaria_id = p_conta_bancaria_id WHERE id = p_account_id AND empresa_id = p_empresa_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Linked account not found'; END IF;
END $$;

REVOKE ALL ON FUNCTION public.aprovar_transacoes_plaid(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.ignorar_transacoes_plaid(uuid, uuid[], boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.vincular_conta_plaid(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aprovar_transacoes_plaid(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ignorar_transacoes_plaid(uuid, uuid[], boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.vincular_conta_plaid(uuid, uuid, uuid) TO authenticated;