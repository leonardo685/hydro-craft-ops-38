CREATE TABLE public.follow_ups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id),
  ordem_servico_id uuid REFERENCES public.ordens_servico(id) ON DELETE CASCADE,
  recebimento_id integer REFERENCES public.recebimentos(id) ON DELETE CASCADE,
  cliente_id uuid REFERENCES public.clientes(id) ON DELETE SET NULL,
  ativo boolean NOT NULL DEFAULT true,
  destinatarios text[] NOT NULL DEFAULT '{}',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT follow_up_target CHECK (ordem_servico_id IS NOT NULL OR recebimento_id IS NOT NULL)
);
CREATE UNIQUE INDEX follow_ups_ordem_uniq ON public.follow_ups(ordem_servico_id) WHERE ordem_servico_id IS NOT NULL;
CREATE UNIQUE INDEX follow_ups_receb_uniq ON public.follow_ups(recebimento_id) WHERE recebimento_id IS NOT NULL;

CREATE TABLE public.follow_up_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  follow_up_id uuid NOT NULL REFERENCES public.follow_ups(id) ON DELETE CASCADE,
  empresa_id uuid NOT NULL REFERENCES public.empresas(id),
  titulo text,
  texto text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft',
  published_at timestamptz,
  published_by uuid,
  published_by_nome text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.follow_up_updates(follow_up_id);

CREATE TABLE public.follow_up_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  update_id uuid NOT NULL REFERENCES public.follow_up_updates(id) ON DELETE CASCADE,
  empresa_id uuid NOT NULL REFERENCES public.empresas(id),
  storage_path text NOT NULL,
  tipo text NOT NULL,
  nome_arquivo text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.follow_up_media(update_id);

CREATE TABLE public.follow_up_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  follow_up_id uuid NOT NULL REFERENCES public.follow_ups(id) ON DELETE CASCADE,
  update_id uuid REFERENCES public.follow_up_updates(id) ON DELETE CASCADE,
  empresa_id uuid NOT NULL REFERENCES public.empresas(id),
  tipo text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  destinatarios text[] NOT NULL DEFAULT '{}',
  erro text,
  tentativas integer NOT NULL DEFAULT 0,
  sending_started_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX follow_up_notif_initial_uniq ON public.follow_up_notifications(follow_up_id) WHERE tipo = 'initial';
CREATE UNIQUE INDEX follow_up_notif_update_uniq ON public.follow_up_notifications(update_id) WHERE update_id IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.follow_ups, public.follow_up_updates, public.follow_up_media TO authenticated;
GRANT SELECT ON public.follow_up_notifications TO authenticated;
GRANT ALL ON public.follow_ups, public.follow_up_updates, public.follow_up_media, public.follow_up_notifications TO service_role;

ALTER TABLE public.follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_up_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_up_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_up_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members manage follow ups" ON public.follow_ups FOR ALL TO authenticated
  USING (public.user_belongs_to_empresa(empresa_id)) WITH CHECK (public.user_belongs_to_empresa(empresa_id));
CREATE POLICY "Company members read updates" ON public.follow_up_updates FOR SELECT TO authenticated
  USING (public.user_belongs_to_empresa(empresa_id));
CREATE POLICY "Company members create drafts" ON public.follow_up_updates FOR INSERT TO authenticated
  WITH CHECK (public.user_belongs_to_empresa(empresa_id) AND status = 'draft'
    AND EXISTS (SELECT 1 FROM public.follow_ups f WHERE f.id = follow_up_id AND f.empresa_id = follow_up_updates.empresa_id));
CREATE POLICY "Company members edit drafts" ON public.follow_up_updates FOR UPDATE TO authenticated
  USING (public.user_belongs_to_empresa(empresa_id) AND status = 'draft')
  WITH CHECK (public.user_belongs_to_empresa(empresa_id) AND status = 'draft');
CREATE POLICY "Company members delete drafts" ON public.follow_up_updates FOR DELETE TO authenticated
  USING (public.user_belongs_to_empresa(empresa_id) AND status = 'draft');
CREATE POLICY "Company members manage draft media" ON public.follow_up_media FOR ALL TO authenticated
  USING (public.user_belongs_to_empresa(empresa_id))
  WITH CHECK (public.user_belongs_to_empresa(empresa_id)
    AND EXISTS (SELECT 1 FROM public.follow_up_updates u WHERE u.id = update_id AND u.empresa_id = follow_up_media.empresa_id AND u.status = 'draft'));
CREATE POLICY "Company members read notifications" ON public.follow_up_notifications FOR SELECT TO authenticated
  USING (public.user_belongs_to_empresa(empresa_id));

CREATE TRIGGER follow_ups_updated BEFORE UPDATE ON public.follow_ups FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER follow_up_updates_updated BEFORE UPDATE ON public.follow_up_updates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER follow_up_notif_updated BEFORE UPDATE ON public.follow_up_notifications FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Link a receiving-level follow up to the service order created from it
CREATE OR REPLACE FUNCTION public.vincular_follow_up_ordem() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.recebimento_id IS NOT NULL THEN
    UPDATE public.follow_ups SET ordem_servico_id = NEW.id
     WHERE recebimento_id = NEW.recebimento_id AND empresa_id = NEW.empresa_id AND ordem_servico_id IS NULL
       AND NOT EXISTS (SELECT 1 FROM public.follow_ups x WHERE x.ordem_servico_id = NEW.id);
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.vincular_follow_up_ordem() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER vincular_follow_up_ordem AFTER INSERT OR UPDATE OF recebimento_id ON public.ordens_servico
  FOR EACH ROW EXECUTE FUNCTION public.vincular_follow_up_ordem();

-- Atomic, idempotent publication + notification event
CREATE OR REPLACE FUNCTION public.publicar_follow_up(p_update_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u record; f record; v_notif uuid; v_nome text;
BEGIN
  SELECT * INTO u FROM public.follow_up_updates WHERE id = p_update_id FOR UPDATE;
  IF NOT FOUND OR NOT public.user_belongs_to_empresa(u.empresa_id) THEN RAISE EXCEPTION 'Update not found'; END IF;
  SELECT * INTO f FROM public.follow_ups WHERE id = u.follow_up_id;
  IF u.status = 'draft' THEN
    IF length(trim(u.texto)) = 0 THEN RAISE EXCEPTION 'Update text is required'; END IF;
    SELECT nome INTO v_nome FROM public.profiles WHERE id = auth.uid();
    UPDATE public.follow_up_updates SET status = 'published', published_at = now(), published_by = auth.uid(), published_by_nome = v_nome
     WHERE id = p_update_id;
  END IF;
  IF f.ativo AND array_length(f.destinatarios, 1) > 0 THEN
    INSERT INTO public.follow_up_notifications (follow_up_id, update_id, empresa_id, tipo, destinatarios)
    VALUES (f.id, p_update_id, u.empresa_id, 'update', f.destinatarios)
    ON CONFLICT (update_id) WHERE update_id IS NOT NULL DO NOTHING;
  END IF;
  SELECT id INTO v_notif FROM public.follow_up_notifications WHERE update_id = p_update_id;
  RETURN v_notif;
END $$;
REVOKE ALL ON FUNCTION public.publicar_follow_up(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publicar_follow_up(uuid) TO authenticated;