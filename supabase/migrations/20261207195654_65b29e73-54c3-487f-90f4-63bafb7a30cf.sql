CREATE TABLE public.customer_portal_tokens (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL, token_hash text NOT NULL UNIQUE, kind text NOT NULL, expires_at timestamptz NOT NULL, consumed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.customer_portal_tokens TO service_role;
ALTER TABLE public.customer_portal_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY portal_tokens_deny_clients ON public.customer_portal_tokens FOR ALL TO authenticated USING(false) WITH CHECK(false);
CREATE INDEX customer_portal_tokens_email_time ON public.customer_portal_tokens(email,created_at);
CREATE TRIGGER customer_portal_tokens_updated BEFORE UPDATE ON public.customer_portal_tokens FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE OR REPLACE FUNCTION public.create_customer_portal_link(p_email text,p_token_hash text) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$ BEGIN
PERFORM pg_advisory_xact_lock(hashtext(lower(p_email)));
IF NOT EXISTS(SELECT 1 FROM public.customer_portal_access WHERE email=lower(p_email) AND ativo) THEN RETURN false; END IF;
IF EXISTS(SELECT 1 FROM public.customer_portal_tokens WHERE email=lower(p_email) AND kind='link' AND created_at>now()-interval '60 seconds') OR (SELECT count(*) FROM public.customer_portal_tokens WHERE email=lower(p_email) AND kind='link' AND created_at>now()-interval '1 day')>=10 THEN RETURN false; END IF;
INSERT INTO public.customer_portal_tokens(email,token_hash,kind,expires_at) VALUES(lower(p_email),p_token_hash,'link',now()+interval '15 minutes'); RETURN true; END $$;
REVOKE ALL ON FUNCTION public.create_customer_portal_link(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_customer_portal_link(text,text) TO service_role;
DO $$ DECLARE definition text; BEGIN SELECT pg_get_functiondef('public.customer_portal_report(uuid)'::regprocedure) INTO definition; definition=replace(definition,'customer_portal_report(p_user_id uuid)','customer_portal_report(p_email text)'); definition=replace(definition,'p_user_id IS NOT NULL','p_email IS NOT NULL'); definition=replace(definition,' JOIN auth.users u ON u.id=p_user_id AND u.email_confirmed_at IS NOT NULL',''); definition=replace(definition,'lower(u.email)','lower(p_email)'); EXECUTE definition; END $$;
REVOKE ALL ON FUNCTION public.customer_portal_report(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.customer_portal_report(text) TO service_role;
DROP FUNCTION public.customer_portal_report(uuid);