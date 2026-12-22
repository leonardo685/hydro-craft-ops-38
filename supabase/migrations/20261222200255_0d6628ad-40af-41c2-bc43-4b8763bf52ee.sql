-- 1. Company contact details only for members or holders of a valid order / supplier link of that company
CREATE OR REPLACE FUNCTION public.get_empresa_public_info(p_empresa_id uuid)
 RETURNS TABLE(logo_url text, razao_social text, nome text, cnpj text, telefone text, email text, tipo_identificacao text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT e.logo_url, e.razao_social, e.nome, e.cnpj, e.telefone, e.email, e.tipo_identificacao
  FROM public.empresas e
  WHERE e.id = p_empresa_id
    AND (
      public.user_belongs_to_empresa(e.id)
      OR EXISTS (SELECT 1 FROM public.ordens_servico o WHERE o.empresa_id = e.id AND o.numero_ordem = public.ordem_publica_numero())
      OR EXISTS (SELECT 1 FROM public.recebimentos r WHERE r.empresa_id = e.id AND r.numero_ordem = public.ordem_publica_numero())
      OR EXISTS (SELECT 1 FROM public.cotacoes c WHERE c.id = public.cotacao_id_por_token() AND c.empresa_id = e.id)
    )
  LIMIT 1
$function$;

-- 2. Public visit log is append-only: an existing record is never rewritten by a visitor
CREATE OR REPLACE FUNCTION public.registrar_acesso_publico(p_numero_ordem text, p_telefone text, p_nome text DEFAULT NULL::text, p_empresa text DEFAULT NULL::text, p_ip text DEFAULT NULL::text, p_user_agent text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ordem_id uuid;
  v_empresa_id uuid;
  v_cliente_id uuid;
  v_telefone_norm text;
  v_nome text;
  v_empresa text;
  v_conhecido boolean := false;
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

  SELECT id, empresa_id INTO v_ordem_id, v_empresa_id FROM public.ordens_servico
  WHERE numero_ordem = p_numero_ordem
  LIMIT 1;
  IF v_ordem_id IS NULL THEN
    RAISE EXCEPTION 'ordem não encontrada';
  END IF;

  -- The same phone visiting the same order again changes nothing.
  SELECT id INTO v_cliente_id FROM public.clientes_marketing
  WHERE right(regexp_replace(telefone, '\D', '', 'g'), 10) = v_telefone_norm
    AND ordem_servico_id = v_ordem_id
  ORDER BY created_at
  LIMIT 1;
  IF v_cliente_id IS NOT NULL THEN
    RETURN v_cliente_id;
  END IF;

  -- A known phone keeps the name and company first saved for it; nothing saved is rewritten.
  SELECT true, nome, empresa INTO v_conhecido, v_nome, v_empresa FROM public.clientes_marketing
  WHERE right(regexp_replace(telefone, '\D', '', 'g'), 10) = v_telefone_norm
  ORDER BY created_at
  LIMIT 1;

  INSERT INTO public.clientes_marketing (
    ordem_servico_id, numero_ordem, nome, empresa, telefone, ip_acesso, user_agent, data_acesso, empresa_id
  ) VALUES (
    v_ordem_id, p_numero_ordem,
    CASE WHEN coalesce(v_conhecido, false) THEN coalesce(v_nome, '') ELSE coalesce(p_nome, '') END,
    CASE WHEN coalesce(v_conhecido, false) THEN coalesce(v_empresa, '') ELSE coalesce(p_empresa, '') END,
    p_telefone, left(p_ip, 100), left(p_user_agent, 500), now(), v_empresa_id
  )
  RETURNING id INTO v_cliente_id;

  RETURN v_cliente_id;
END;
$function$;

-- 3. Undo history: only a real approval of the caller's company, stamped by the server and immutable
CREATE OR REPLACE FUNCTION public.validar_acao_reversivel()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  q public.orcamentos%ROWTYPE;
  v_os jsonb;
  v_prev text;
BEGIN
  -- Server-side writers (customer portal approvals) validate inside their own transaction.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF (NEW.empresa_id, NEW.user_id, NEW.user_nome, NEW.user_email, NEW.tipo, NEW.descricao, NEW.entidade_principal_tipo,
        NEW.entidade_principal_id, NEW.estado_anterior, NEW.estado_novo, NEW.created_at)
       IS DISTINCT FROM
       (OLD.empresa_id, OLD.user_id, OLD.user_nome, OLD.user_email, OLD.tipo, OLD.descricao, OLD.entidade_principal_tipo,
        OLD.entidade_principal_id, OLD.estado_anterior, OLD.estado_novo, OLD.created_at) THEN
      RAISE EXCEPTION 'A recorded action cannot be changed; it can only be marked as undone' USING ERRCODE = '42501';
    END IF;
    IF NEW.desfeita AND NOT OLD.desfeita THEN
      NEW.desfeita_por := auth.uid();
      NEW.desfeita_em := now();
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.tipo <> 'orcamento_aprovado' OR NEW.entidade_principal_tipo IS DISTINCT FROM 'orcamento'
     OR NEW.entidade_principal_id IS NULL
     OR NEW.entidade_principal_id !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
    RAISE EXCEPTION 'Unsupported action record' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO q FROM public.orcamentos
   WHERE id = NEW.entidade_principal_id::uuid AND empresa_id = NEW.empresa_id;
  IF NOT FOUND OR q.status <> 'aprovado' THEN
    RAISE EXCEPTION 'Only an approved quote of this company can be recorded' USING ERRCODE = '42501';
  END IF;

  v_prev := NEW.estado_anterior -> 'orcamento' ->> 'status';
  IF v_prev IS NULL OR v_prev NOT IN ('pendente', 'rejeitado', 'finalizado') THEN
    RAISE EXCEPTION 'Invalid previous quote status' USING ERRCODE = '42501';
  END IF;

  v_os := NEW.estado_anterior -> 'ordem_servico';
  IF v_os IS NOT NULL AND jsonb_typeof(v_os) = 'object' THEN
    IF coalesce(v_os ->> 'id', '') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
       OR NOT EXISTS (
         SELECT 1 FROM public.ordens_servico o
          WHERE o.id = (v_os ->> 'id')::uuid AND o.empresa_id = NEW.empresa_id
            AND (o.orcamento_id = q.id OR q.ordem_servico_id = o.id)
       ) THEN
      RAISE EXCEPTION 'The service order does not belong to this quote' USING ERRCODE = '42501';
    END IF;
  ELSE
    NEW.estado_anterior := jsonb_set(coalesce(NEW.estado_anterior, '{}'::jsonb), '{ordem_servico}', 'null'::jsonb);
  END IF;

  -- Who did it is taken from the session, never from the request.
  NEW.user_id := auth.uid();
  SELECT p.nome, p.email INTO NEW.user_nome, NEW.user_email FROM public.profiles p WHERE p.id = auth.uid();
  NEW.desfeita := false;
  NEW.desfeita_em := NULL;
  NEW.desfeita_por := NULL;
  NEW.created_at := now();
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS validar_acao_reversivel ON public.acoes_reversiveis;
CREATE TRIGGER validar_acao_reversivel
  BEFORE INSERT OR UPDATE ON public.acoes_reversiveis
  FOR EACH ROW EXECUTE FUNCTION public.validar_acao_reversivel();

-- 4. App files: visitors can no longer list them; direct public links keep working
DROP POLICY IF EXISTS "Qualquer um pode visualizar documentos técnicos" ON storage.objects;
DROP POLICY IF EXISTS "Allow public read access to documentos-tecnicos" ON storage.objects;
DROP POLICY IF EXISTS "Vídeos de teste são visíveis para todos" ON storage.objects;
DROP POLICY IF EXISTS "Fotos de equipamentos são publicamente acessíveis" ON storage.objects;
DROP POLICY IF EXISTS "Public read access for documentos" ON storage.objects;
DROP POLICY IF EXISTS "Documentos são visíveis para todos" ON storage.objects;

CREATE POLICY "Company staff read app files" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = ANY (ARRAY['equipamentos'::text, 'documentos'::text, 'documentos-tecnicos'::text, 'videos-teste'::text])
    AND (
      owner_id = (SELECT auth.uid()::text)
      OR EXISTS (SELECT 1 FROM public.user_empresas ue WHERE ue.user_id = (SELECT auth.uid()))
    )
  );