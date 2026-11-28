DROP FUNCTION public.publicar_follow_up(uuid);
CREATE OR REPLACE FUNCTION public.publicar_follow_up(p_update_id uuid, p_user_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE u record; f record; v_notif uuid; v_nome text;
BEGIN
  SELECT * INTO u FROM public.follow_up_updates WHERE id = p_update_id FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.user_empresas WHERE user_id = p_user_id AND empresa_id = u.empresa_id) THEN
    RAISE EXCEPTION 'Update not found';
  END IF;
  SELECT * INTO f FROM public.follow_ups WHERE id = u.follow_up_id;
  IF u.status = 'draft' THEN
    IF length(trim(u.texto)) = 0 THEN RAISE EXCEPTION 'Update text is required'; END IF;
    SELECT nome INTO v_nome FROM public.profiles WHERE id = p_user_id;
    UPDATE public.follow_up_updates SET status = 'published', published_at = now(), published_by = p_user_id, published_by_nome = v_nome
     WHERE id = p_update_id;
  END IF;
  IF f.ativo AND coalesce(array_length(f.destinatarios, 1), 0) > 0 THEN
    INSERT INTO public.follow_up_notifications (follow_up_id, update_id, empresa_id, tipo, destinatarios)
    VALUES (f.id, p_update_id, u.empresa_id, 'update', f.destinatarios)
    ON CONFLICT (update_id) WHERE update_id IS NOT NULL DO NOTHING;
  END IF;
  SELECT id INTO v_notif FROM public.follow_up_notifications WHERE update_id = p_update_id;
  RETURN v_notif;
END $$;
REVOKE ALL ON FUNCTION public.publicar_follow_up(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.publicar_follow_up(uuid, uuid) TO service_role;
CREATE INDEX ON public.follow_up_media(empresa_id);
CREATE INDEX ON public.follow_up_notifications(empresa_id);
CREATE INDEX ON public.follow_up_updates(empresa_id);
CREATE INDEX ON public.follow_ups(cliente_id);
CREATE INDEX ON public.follow_ups(empresa_id);