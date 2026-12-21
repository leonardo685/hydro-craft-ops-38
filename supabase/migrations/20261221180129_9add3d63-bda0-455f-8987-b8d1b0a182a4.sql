-- 1. has_role: callers may only check their own role (policies always pass auth.uid()).
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
      AND (
        _user_id = auth.uid()
        OR nullif(current_setting('request.jwt.claims', true), '') IS NULL
        OR coalesce(auth.jwt() ->> 'role', '') = 'service_role'
      )
  )
$function$;
-- Execute stays as it is (existing policies call it for every role); the function now answers only about the caller.

-- 2. Invoice status recalculation runs only from its trigger.
REVOKE EXECUTE ON FUNCTION public.atualizar_status_nota_fiscal(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atualizar_status_nota_fiscal(uuid) TO service_role;

-- 3. Duplicate quote items: owners/admins only, inside their own companies.
CREATE OR REPLACE FUNCTION public.limpar_itens_duplicados()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  itens_removidos integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.user_empresas ue
    WHERE ue.user_id = auth.uid() AND (ue.is_owner OR public.has_role(auth.uid(), 'admin'::app_role))
  ) THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;

  WITH empresas_permitidas AS (
    SELECT ue.empresa_id FROM public.user_empresas ue
    WHERE ue.user_id = auth.uid() AND (ue.is_owner OR public.has_role(auth.uid(), 'admin'::app_role))
  ), duplicados AS (
    SELECT i.id,
           ROW_NUMBER() OVER (PARTITION BY i.orcamento_id, i.tipo, i.descricao, i.quantidade ORDER BY i.created_at) AS rn
    FROM public.itens_orcamento i
    JOIN public.orcamentos o ON o.id = i.orcamento_id
    WHERE o.empresa_id IN (SELECT empresa_id FROM empresas_permitidas)
  )
  DELETE FROM public.itens_orcamento
  WHERE id IN (SELECT id FROM duplicados WHERE rn > 1);

  GET DIAGNOSTICS itens_removidos = ROW_COUNT;
  RETURN itens_removidos;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.limpar_itens_duplicados() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.limpar_itens_duplicados() TO authenticated, service_role;

-- 4. Next numbers: company members only.
CREATE OR REPLACE FUNCTION public.gerar_proximo_numero_ordem(p_empresa_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  ano_atual text;
  maior_numero integer;
  proximo_numero integer;
BEGIN
  IF nullif(current_setting('request.jwt.claims', true), '') IS NOT NULL
     AND coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
     AND NOT public.user_belongs_to_empresa(p_empresa_id) THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;

  ano_atual := to_char(now(), 'YY');

  SELECT COALESCE(MAX(
    CASE
      WHEN numero_ordem ~ ('^MH-\d+-' || ano_atual || '$')
      THEN (regexp_match(numero_ordem, 'MH-(\d+)-'))[1]::integer
      ELSE 0
    END
  ), 0)
  INTO maior_numero
  FROM (
    SELECT numero_ordem FROM recebimentos
    WHERE numero_ordem LIKE 'MH-%-' || ano_atual AND empresa_id = p_empresa_id
    UNION ALL
    SELECT numero_ordem FROM ordens_servico
    WHERE numero_ordem LIKE 'MH-%-' || ano_atual AND empresa_id = p_empresa_id
  ) AS ordens_empresa;

  proximo_numero := maior_numero + 1;

  RETURN 'MH-' || lpad(proximo_numero::text, 3, '0') || '-' || ano_atual;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.gerar_proximo_numero_ordem(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gerar_proximo_numero_ordem(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.gerar_proximo_numero_cotacao(p_empresa_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  ano_atual text;
  maior integer;
BEGIN
  IF nullif(current_setting('request.jwt.claims', true), '') IS NOT NULL
     AND coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
     AND NOT public.user_belongs_to_empresa(p_empresa_id) THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;

  ano_atual := to_char(now(), 'YY');
  SELECT COALESCE(MAX(
    CASE WHEN numero ~ ('^COT-\d+-' || ano_atual || '$')
      THEN (regexp_match(numero, 'COT-(\d+)-'))[1]::integer
      ELSE 0 END
  ), 0) INTO maior
  FROM public.cotacoes
  WHERE empresa_id = p_empresa_id AND numero LIKE 'COT-%-' || ano_atual;
  RETURN 'COT-' || lpad((maior + 1)::text, 3, '0') || '-' || ano_atual;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.gerar_proximo_numero_cotacao(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gerar_proximo_numero_cotacao(uuid) TO authenticated, service_role;

-- 5. Public order access: the phone lookup no longer reveals a name, and visitors cannot rewrite saved contacts.
CREATE OR REPLACE FUNCTION public.buscar_cliente_marketing_por_telefone(p_telefone text)
 RETURNS TABLE(id uuid, nome text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT c.id, NULL::text AS nome FROM public.clientes_marketing c
  WHERE length(regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g')) >= 10
    AND right(regexp_replace(c.telefone, '\D', '', 'g'), 10) = right(regexp_replace(p_telefone, '\D', '', 'g'), 10)
  LIMIT 1
$function$;

CREATE OR REPLACE FUNCTION public.registrar_acesso_publico(p_numero_ordem text, p_telefone text, p_nome text DEFAULT NULL::text, p_empresa text DEFAULT NULL::text, p_ip text DEFAULT NULL::text, p_user_agent text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ordem_id uuid;
  v_cliente_id uuid;
  v_telefone_norm text;
BEGIN
  IF p_numero_ordem IS NULL OR length(p_numero_ordem) > 50 THEN
    RAISE EXCEPTION 'numero_ordem inválido';
  END IF;
  IF p_telefone IS NULL OR length(p_telefone) > 30 THEN
    RAISE EXCEPTION 'telefone inválido';
  END IF;
  IF p_nome IS NOT NULL AND length(p_nome) > 100 THEN
    RAISE EXCEPTION 'nome muito longo';
  END IF;
  IF p_empresa IS NOT NULL AND length(p_empresa) > 100 THEN
    RAISE EXCEPTION 'empresa muito longa';
  END IF;

  v_telefone_norm := right(regexp_replace(p_telefone, '\D', '', 'g'), 10);
  IF length(v_telefone_norm) < 10 THEN
    RAISE EXCEPTION 'telefone inválido';
  END IF;

  SELECT id INTO v_ordem_id FROM public.ordens_servico
  WHERE numero_ordem = p_numero_ordem
  LIMIT 1;
  IF v_ordem_id IS NULL THEN
    RAISE EXCEPTION 'ordem não encontrada';
  END IF;

  SELECT id INTO v_cliente_id FROM public.clientes_marketing
  WHERE right(regexp_replace(telefone, '\D', '', 'g'), 10) = v_telefone_norm
  LIMIT 1;

  IF v_cliente_id IS NOT NULL THEN
    -- A returning visitor only records the visit; the saved name and company are never rewritten from here.
    UPDATE public.clientes_marketing
    SET numero_ordem = p_numero_ordem,
        ordem_servico_id = v_ordem_id,
        data_acesso = now(),
        ip_acesso = COALESCE(left(p_ip, 100), ip_acesso),
        user_agent = COALESCE(left(p_user_agent, 500), user_agent)
    WHERE id = v_cliente_id;
  ELSE
    INSERT INTO public.clientes_marketing (
      ordem_servico_id, numero_ordem, nome, empresa, telefone, ip_acesso, user_agent, data_acesso
    ) VALUES (
      v_ordem_id, p_numero_ordem, COALESCE(p_nome,''), COALESCE(p_empresa,''),
      p_telefone, left(p_ip, 100), left(p_user_agent, 500), now()
    )
    RETURNING id INTO v_cliente_id;
  END IF;

  RETURN v_cliente_id;
END;
$function$;

-- 6. Stripe payments are written only by the payment functions (service role).
DROP POLICY IF EXISTS pagamentos_stripe_insert ON public.pagamentos_stripe;
DROP POLICY IF EXISTS pagamentos_stripe_update ON public.pagamentos_stripe;
REVOKE INSERT, UPDATE ON public.pagamentos_stripe FROM authenticated, anon;

-- 7. Statement lines become reconciled only through the reconciliation transactions.
CREATE OR REPLACE FUNCTION public.extrato_transacoes_protege_conciliacao()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR coalesce(current_setting('app.extrato_conciliacao', true), '') = '1' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'conciliado' OR NEW.lancamento_id IS NOT NULL THEN
      RAISE EXCEPTION 'Statement lines can only be reconciled through the reconciliation screen' USING ERRCODE = '42501';
    END IF;
  ELSIF (NEW.status = 'conciliado' AND OLD.status IS DISTINCT FROM 'conciliado')
     OR (NEW.lancamento_id IS NOT NULL AND NEW.lancamento_id IS DISTINCT FROM OLD.lancamento_id) THEN
    RAISE EXCEPTION 'Statement lines can only be reconciled through the reconciliation screen' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS extrato_transacoes_protege_conciliacao ON public.extrato_transacoes;
CREATE TRIGGER extrato_transacoes_protege_conciliacao
  BEFORE INSERT OR UPDATE ON public.extrato_transacoes
  FOR EACH ROW EXECUTE FUNCTION public.extrato_transacoes_protege_conciliacao();

CREATE OR REPLACE FUNCTION public.conciliar_extrato(p_empresa_id uuid, p_itens jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
  PERFORM set_config('app.extrato_conciliacao', '1', true);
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
  PERFORM set_config('app.extrato_conciliacao', '', true);
  RETURN v_total;
END;
$function$;

CREATE OR REPLACE FUNCTION public.corrigir_entrada_duplicada(p_empresa_id uuid, p_remover uuid, p_manter uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
  PERFORM set_config('app.extrato_conciliacao', '1', true);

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
  PERFORM set_config('app.extrato_conciliacao', '', true);
END;
$function$;