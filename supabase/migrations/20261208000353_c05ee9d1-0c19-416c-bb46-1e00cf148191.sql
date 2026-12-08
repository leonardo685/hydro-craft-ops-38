CREATE POLICY "No direct client access to delivery signature links"
ON public.delivery_signature_links
FOR ALL
TO anon, authenticated
USING (false)
WITH CHECK (false);

CREATE INDEX delivery_signature_links_ordem_fkey_idx
  ON public.delivery_signature_links (ordem_id);

CREATE INDEX delivery_signature_links_created_by_fkey_idx
  ON public.delivery_signature_links (created_by);