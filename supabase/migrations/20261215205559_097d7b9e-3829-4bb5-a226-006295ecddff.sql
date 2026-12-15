CREATE OR REPLACE FUNCTION public.corrigir_entrada_duplicada(p_empresa_id uuid, p_remover uuid, p_manter uuid DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  v_rem public.lancamentos_financeiros;
  v_man public.lancamentos_financeiros;
BEGIN
  IF auth.uid() IS NULL OR p_empresa_id IS DISTINCT FROM public.get_user_empresa_id() THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  SELECT * INTO v_rem FROM public.lancamentos_financeiros
    WHERE id = p_remover AND empresa_id = p_empresa_id AND tipo = 'entrada' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'The income entry to remove was not found'; END IF;
  IF EXISTS (SELECT 1 FROM public.lancamentos_financeiros WHERE lancamento_pai_id = p_remover) THEN
    RAISE EXCEPTION 'This entry has installments or repetitions and cannot be removed here';
  END IF;

  IF p_manter IS NULL THEN
    -- Not real income: its statement line must not return to the reconciliation queue.
    UPDATE public.extrato_transacoes SET status = 'ignorado', lancamento_id = NULL, conciliado_por = NULL, conciliado_em = NULL
      WHERE lancamento_id = p_remover AND empresa_id = p_empresa_id;
  ELSE
    IF p_manter = p_remover THEN RAISE EXCEPTION 'Choose two different entries'; END IF;
    SELECT * INTO v_man FROM public.lancamentos_financeiros
      WHERE id = p_manter AND empresa_id = p_empresa_id AND tipo = 'entrada' FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'The income entry to keep was not found'; END IF;
    IF abs(v_man.valor - v_rem.valor) >= 0.01 THEN RAISE EXCEPTION 'The two entries do not have the same amount'; END IF;
    IF EXISTS (SELECT 1 FROM public.extrato_transacoes WHERE lancamento_id = p_remover) THEN
      IF EXISTS (SELECT 1 FROM public.extrato_transacoes WHERE lancamento_id = p_manter) THEN
        RAISE EXCEPTION 'Both entries are confirmed by different bank statement lines, so they are two real deposits';
      END IF;
      UPDATE public.extrato_transacoes SET lancamento_id = p_manter
        WHERE lancamento_id = p_remover AND empresa_id = p_empresa_id;
    END IF;
    -- The money arrived once: the kept entry inherits the payment recorded on the removed one.
    IF v_rem.pago AND NOT v_man.pago THEN
      UPDATE public.lancamentos_financeiros
        SET pago = true, data_realizada = COALESCE(v_rem.data_realizada, v_rem.data_esperada), conta_bancaria = v_rem.conta_bancaria
        WHERE id = p_manter;
    END IF;
  END IF;

  DELETE FROM public.lancamentos_financeiros WHERE id = p_remover AND empresa_id = p_empresa_id;
END;
$$;
REVOKE ALL ON FUNCTION public.corrigir_entrada_duplicada(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.corrigir_entrada_duplicada(uuid, uuid, uuid) TO authenticated, service_role;