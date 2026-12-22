CREATE OR REPLACE FUNCTION public.permissoes_validas(p jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT p IS NULL OR (
    jsonb_typeof(p) = 'object'
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_each(p) e
      WHERE jsonb_typeof(e.value) <> 'boolean'
         OR e.key NOT IN ('recebimentos','analise','aprovados','orcamentos','compras','faturamento','cadastros',
                          'financeiro','financeiro_dashboard','financeiro_dre','financeiro_dfc','financeiro_metas','precos')
    )
  )
$$;

CREATE TABLE public.user_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  menu_item text NOT NULL CHECK (menu_item IN ('recebimentos','analise','aprovados','orcamentos','compras','faturamento','cadastros',
    'financeiro','financeiro_dashboard','financeiro_dre','financeiro_dfc','financeiro_metas','precos')),
  can_access boolean NOT NULL,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, user_id, menu_item)
);
CREATE INDEX user_permissions_user_idx ON public.user_permissions (user_id);

GRANT SELECT ON public.user_permissions TO authenticated;
GRANT ALL ON public.user_permissions TO service_role;
ALTER TABLE public.user_permissions ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_empresa_owner(_empresa_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_empresas
    WHERE user_id = auth.uid() AND empresa_id = _empresa_id AND is_owner = true)
$$;
REVOKE EXECUTE ON FUNCTION public.is_empresa_owner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_empresa_owner(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.empresa_sem_membros(_empresa_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.user_empresas WHERE empresa_id = _empresa_id)
$$;
REVOKE EXECUTE ON FUNCTION public.empresa_sem_membros(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.empresa_sem_membros(uuid) TO authenticated, service_role;

-- An administrator manages only users who share a company with them.
CREATE OR REPLACE FUNCTION public.pode_gerenciar_usuario(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
    AND EXISTS (SELECT 1 FROM public.user_empresas me
      JOIN public.user_empresas alvo ON alvo.empresa_id = me.empresa_id
      WHERE me.user_id = auth.uid() AND alvo.user_id = _user_id)
$$;
REVOKE EXECUTE ON FUNCTION public.pode_gerenciar_usuario(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pode_gerenciar_usuario(uuid) TO authenticated, service_role;

-- Companies where the signed-in user was explicitly denied prices.
CREATE OR REPLACE FUNCTION public.empresas_sem_precos()
RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(array_agg(empresa_id), '{}'::uuid[]) FROM public.user_permissions
  WHERE user_id = auth.uid() AND menu_item = 'precos' AND can_access = false
$$;
REVOKE EXECUTE ON FUNCTION public.empresas_sem_precos() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.empresas_sem_precos() TO authenticated, service_role;

CREATE POLICY "Usuário vê suas permissões e o proprietário as da empresa" ON public.user_permissions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_empresa_owner(empresa_id));

CREATE OR REPLACE FUNCTION public.definir_permissoes_usuario(p_empresa_id uuid, p_user_id uuid, p_permissoes jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_count integer := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_empresa_owner(p_empresa_id) THEN
    RAISE EXCEPTION 'Only the company owner can change user permissions' USING ERRCODE = '42501';
  END IF;
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot change your own permissions' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_empresas
      WHERE user_id = p_user_id AND empresa_id = p_empresa_id AND is_owner = false) THEN
    RAISE EXCEPTION 'This user does not belong to the company or is its owner' USING ERRCODE = '42501';
  END IF;
  IF p_permissoes IS NOT NULL AND jsonb_typeof(p_permissoes) <> 'null' AND NOT public.permissoes_validas(p_permissoes) THEN
    RAISE EXCEPTION 'Invalid permissions' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.user_permissions WHERE empresa_id = p_empresa_id AND user_id = p_user_id;
  IF p_permissoes IS NULL OR jsonb_typeof(p_permissoes) = 'null' THEN
    RETURN 0;
  END IF;
  INSERT INTO public.user_permissions (empresa_id, user_id, menu_item, can_access, updated_by)
  SELECT p_empresa_id, p_user_id, e.key, (e.value)::text::boolean, auth.uid()
  FROM jsonb_each(p_permissoes) e;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END $$;
REVOKE EXECUTE ON FUNCTION public.definir_permissoes_usuario(uuid, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.definir_permissoes_usuario(uuid, uuid, jsonb) TO authenticated;

-- Leaving a company removes the permissions held there.
CREATE OR REPLACE FUNCTION public.limpar_permissoes_ao_sair()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  DELETE FROM public.user_permissions WHERE empresa_id = OLD.empresa_id AND user_id = OLD.user_id;
  RETURN OLD;
END $$;
REVOKE EXECUTE ON FUNCTION public.limpar_permissoes_ao_sair() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER user_empresas_limpar_permissoes AFTER DELETE ON public.user_empresas
  FOR EACH ROW EXECUTE FUNCTION public.limpar_permissoes_ao_sair();

-- Invitations may carry the starting permissions.
ALTER TABLE public.convites_empresa ADD COLUMN permissoes jsonb;
ALTER TABLE public.convites_empresa ADD CONSTRAINT convites_empresa_permissoes_validas CHECK (public.permissoes_validas(permissoes));

-- Roles: only an administrator who shares a company with the user.
DROP POLICY "Admins podem atualizar roles" ON public.user_roles;
DROP POLICY "Admins podem deletar roles" ON public.user_roles;
DROP POLICY "Admins podem inserir roles" ON public.user_roles;
DROP POLICY "Admins podem ver todas as roles" ON public.user_roles;
CREATE POLICY "Admins veem roles da sua empresa" ON public.user_roles FOR SELECT TO authenticated
  USING (public.pode_gerenciar_usuario(user_id));
CREATE POLICY "Admins inserem roles da sua empresa" ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK (public.pode_gerenciar_usuario(user_id));
CREATE POLICY "Admins atualizam roles da sua empresa" ON public.user_roles FOR UPDATE TO authenticated
  USING (public.pode_gerenciar_usuario(user_id)) WITH CHECK (public.pode_gerenciar_usuario(user_id));
CREATE POLICY "Admins removem roles da sua empresa" ON public.user_roles FOR DELETE TO authenticated
  USING (public.pode_gerenciar_usuario(user_id));

-- Company membership: the owner, or an administrator of that same company (or of a company just created).
DROP POLICY "Owners podem adicionar usuários" ON public.user_empresas;
DROP POLICY "Owners podem remover usuários" ON public.user_empresas;
CREATE POLICY "Owners podem adicionar usuários" ON public.user_empresas FOR INSERT TO authenticated
  WITH CHECK (public.is_empresa_owner(empresa_id)
    OR (public.has_role(auth.uid(), 'admin'::app_role)
        AND (public.user_belongs_to_empresa(empresa_id) OR public.empresa_sem_membros(empresa_id))));
CREATE POLICY "Owners podem remover usuários" ON public.user_empresas FOR DELETE TO authenticated
  USING (public.is_empresa_owner(empresa_id)
    OR (public.has_role(auth.uid(), 'admin'::app_role) AND public.user_belongs_to_empresa(empresa_id)));

-- Users denied prices cannot read price records.
CREATE POLICY "Sem permissão de preços" ON public.itens_orcamento AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((empresa_id = ANY ((SELECT public.empresas_sem_precos())::uuid[])) IS NOT TRUE);
CREATE POLICY "Sem permissão de preços" ON public.historico_itens_orcamento AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((empresa_id = ANY ((SELECT public.empresas_sem_precos())::uuid[])) IS NOT TRUE);
CREATE POLICY "Sem permissão de preços" ON public.historico_orcamentos AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((empresa_id = ANY ((SELECT public.empresas_sem_precos())::uuid[])) IS NOT TRUE);
CREATE POLICY "Sem permissão de preços" ON public.precificacoes AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((empresa_id = ANY ((SELECT public.empresas_sem_precos())::uuid[])) IS NOT TRUE);
CREATE POLICY "Sem permissão de preços" ON public.historico_precificacao AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((empresa_id = ANY ((SELECT public.empresas_sem_precos())::uuid[])) IS NOT TRUE);
CREATE POLICY "Sem permissão de preços" ON public.contas_receber AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((empresa_id = ANY ((SELECT public.empresas_sem_precos())::uuid[])) IS NOT TRUE);
CREATE POLICY "Sem permissão de preços" ON public.pagamentos_stripe AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((empresa_id = ANY ((SELECT public.empresas_sem_precos())::uuid[])) IS NOT TRUE);
CREATE POLICY "Sem permissão de preços" ON public.extrato_transacoes AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((empresa_id = ANY ((SELECT public.empresas_sem_precos())::uuid[])) IS NOT TRUE);
CREATE POLICY "Sem permissão de preços" ON public.metas_gastos AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((empresa_id = ANY ((SELECT public.empresas_sem_precos())::uuid[])) IS NOT TRUE);

-- support@mechydro.com is the owner of Mec Hydro Hydraulics.
UPDATE public.user_empresas SET is_owner = true
WHERE empresa_id = '75a36c77-793a-4f0f-b939-a2d79f5383b3' AND user_id = 'e34ca0e0-fdee-4f51-8133-6cce96d5fd94';