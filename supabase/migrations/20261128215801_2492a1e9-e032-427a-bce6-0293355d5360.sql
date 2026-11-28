CREATE POLICY "Company members upload follow up media" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'follow-up-media' AND EXISTS (
  SELECT 1 FROM public.follow_up_updates u
  WHERE u.empresa_id::text = (storage.foldername(name))[1] AND u.id::text = (storage.foldername(name))[2]
    AND u.status = 'draft' AND public.user_belongs_to_empresa(u.empresa_id)));
CREATE POLICY "Company members read follow up media" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'follow-up-media' AND EXISTS (
  SELECT 1 FROM public.follow_up_updates u
  WHERE u.empresa_id::text = (storage.foldername(name))[1] AND u.id::text = (storage.foldername(name))[2]
    AND public.user_belongs_to_empresa(u.empresa_id)));
CREATE POLICY "Company members delete draft follow up media" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'follow-up-media' AND EXISTS (
  SELECT 1 FROM public.follow_up_updates u
  WHERE u.empresa_id::text = (storage.foldername(name))[1] AND u.id::text = (storage.foldername(name))[2]
    AND u.status = 'draft' AND public.user_belongs_to_empresa(u.empresa_id)));