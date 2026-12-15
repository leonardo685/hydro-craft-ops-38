CREATE TABLE public.extrato_transacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  conta_bancaria text NOT NULL,
  origem text NOT NULL,
  chave text NOT NULL,
  data date NOT NULL,
  descricao text NOT NULL,
  valor numeric NOT NULL CHECK (valor > 0),
  tipo text NOT NULL CHECK (tipo IN ('entrada','saida')),
  transferencia boolean NOT NULL DEFAULT false,
  categoria_id uuid REFERENCES public.categorias_financeiras(id) ON DELETE SET NULL,
  fornecedor_cliente text,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','conciliado','ignorado')),
  lancamento_id uuid REFERENCES public.lancamentos_financeiros(id) ON DELETE SET NULL,
  conciliado_por uuid,
  conciliado_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, chave)
);
CREATE INDEX extrato_transacoes_empresa_status_idx ON public.extrato_transacoes (empresa_id, status, data);
CREATE INDEX extrato_transacoes_lancamento_idx ON public.extrato_transacoes (lancamento_id);
CREATE INDEX extrato_transacoes_categoria_idx ON public.extrato_transacoes (categoria_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.extrato_transacoes TO authenticated;
GRANT ALL ON public.extrato_transacoes TO service_role;
ALTER TABLE public.extrato_transacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuários veem extratos da sua empresa" ON public.extrato_transacoes FOR SELECT TO authenticated USING (empresa_id = public.get_user_empresa_id());
CREATE POLICY "Usuários salvam extratos na sua empresa" ON public.extrato_transacoes FOR INSERT TO authenticated WITH CHECK (empresa_id = public.get_user_empresa_id());
CREATE POLICY "Usuários atualizam extratos da sua empresa" ON public.extrato_transacoes FOR UPDATE TO authenticated USING (empresa_id = public.get_user_empresa_id()) WITH CHECK (empresa_id = public.get_user_empresa_id());
CREATE POLICY "Usuários apagam extratos da sua empresa" ON public.extrato_transacoes FOR DELETE TO authenticated USING (empresa_id = public.get_user_empresa_id());

CREATE OR REPLACE FUNCTION public.extrato_transacoes_antes_de_atualizar() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  -- A deleted ledger entry sends its statement line back to the reconciliation queue.
  IF OLD.lancamento_id IS NOT NULL AND NEW.lancamento_id IS NULL AND NEW.status = 'conciliado' THEN
    NEW.status := 'pendente';
    NEW.conciliado_por := NULL;
    NEW.conciliado_em := NULL;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER extrato_transacoes_antes_de_atualizar BEFORE UPDATE ON public.extrato_transacoes
FOR EACH ROW EXECUTE FUNCTION public.extrato_transacoes_antes_de_atualizar();

CREATE OR REPLACE FUNCTION public.conciliar_extrato(p_empresa_id uuid, p_itens jsonb) RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  v_item jsonb;
  v_linha public.extrato_transacoes;
  v_lanc uuid;
  v_cat uuid;
  v_contato text;
  v_quando timestamptz;
  v_total integer := 0;
BEGIN
  IF auth.uid() IS NULL OR p_empresa_id IS DISTINCT FROM public.get_user_empresa_id() THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF p_itens IS NULL OR jsonb_typeof(p_itens) <> 'array' OR jsonb_array_length(p_itens) > 500 THEN
    RAISE EXCEPTION 'Invalid items';
  END IF;
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_itens) LOOP
    SELECT * INTO v_linha FROM public.extrato_transacoes
      WHERE id = (v_item->>'id')::uuid AND empresa_id = p_empresa_id AND status = 'pendente' FOR UPDATE;
    IF NOT FOUND THEN CONTINUE; END IF;
    v_quando := (v_linha.data::text || 'T12:00:00Z')::timestamptz;
    v_contato := NULLIF(btrim(COALESCE(v_item->>'fornecedor_cliente', '')), '');
    IF NULLIF(v_item->>'lancamento_id', '') IS NOT NULL THEN
      SELECT id, categoria_id INTO v_lanc, v_cat FROM public.lancamentos_financeiros
        WHERE id = (v_item->>'lancamento_id')::uuid AND empresa_id = p_empresa_id
          AND tipo = v_linha.tipo AND abs(valor - v_linha.valor) < 0.01 FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'The chosen entry does not match "%"', v_linha.descricao; END IF;
      IF EXISTS (SELECT 1 FROM public.extrato_transacoes WHERE lancamento_id = v_lanc) THEN
        RAISE EXCEPTION 'The chosen entry is already matched to another statement line';
      END IF;
      UPDATE public.lancamentos_financeiros
        SET data_realizada = v_quando, pago = true, conta_bancaria = v_linha.conta_bancaria
        WHERE id = v_lanc AND data_realizada IS NULL;
    ELSE
      v_cat := NULLIF(v_item->>'categoria_id', '')::uuid;
      IF v_cat IS NULL OR NOT EXISTS (SELECT 1 FROM public.categorias_financeiras
          WHERE id = v_cat AND empresa_id = p_empresa_id AND classificacao = v_linha.tipo) THEN
        RAISE EXCEPTION 'Choose a valid category for "%"', v_linha.descricao;
      END IF;
      INSERT INTO public.lancamentos_financeiros (empresa_id, tipo, descricao, valor, categoria_id, conta_bancaria,
        fornecedor_cliente, data_emissao, data_esperada, data_realizada, pago, forma_pagamento)
      VALUES (p_empresa_id, v_linha.tipo, v_linha.descricao, v_linha.valor, v_cat, v_linha.conta_bancaria,
        v_contato, v_quando, v_quando, v_quando, true, 'a_vista')
      RETURNING id INTO v_lanc;
    END IF;
    UPDATE public.extrato_transacoes
      SET status = 'conciliado', lancamento_id = v_lanc, categoria_id = v_cat,
          fornecedor_cliente = COALESCE(v_contato, fornecedor_cliente),
          conciliado_por = auth.uid(), conciliado_em = now()
      WHERE id = v_linha.id;
    v_total := v_total + 1;
  END LOOP;
  RETURN v_total;
END;
$$;
REVOKE ALL ON FUNCTION public.conciliar_extrato(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.conciliar_extrato(uuid, jsonb) TO authenticated, service_role;