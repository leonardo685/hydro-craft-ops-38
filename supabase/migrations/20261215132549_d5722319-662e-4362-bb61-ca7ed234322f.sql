CREATE OR REPLACE FUNCTION public.customer_portal_auth_user(p_email text)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT u.id FROM auth.users u WHERE p_email IS NOT NULL AND lower(u.email)=lower(p_email) ORDER BY u.created_at LIMIT 1;
$function$;
REVOKE ALL ON FUNCTION public.customer_portal_auth_user(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.customer_portal_auth_user(text) TO service_role;
CREATE INDEX IF NOT EXISTS customer_portal_tokens_expires_idx ON public.customer_portal_tokens (expires_at);