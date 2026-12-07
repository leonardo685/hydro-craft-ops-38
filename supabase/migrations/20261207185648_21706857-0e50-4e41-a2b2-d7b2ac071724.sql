DO $$ DECLARE definition text; BEGIN SELECT pg_get_functiondef('public.customer_portal_report()'::regprocedure) INTO definition; definition=replace(definition,'customer_portal_report()','customer_portal_report(p_user_id uuid)'); definition=replace(definition,'auth.uid()','p_user_id'); EXECUTE definition; END $$;
REVOKE ALL ON FUNCTION public.customer_portal_report(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.customer_portal_report(uuid) TO service_role;
DROP FUNCTION public.customer_portal_report();
CREATE INDEX IF NOT EXISTS customer_portal_access_customer_idx ON public.customer_portal_access(cliente_id);
CREATE INDEX IF NOT EXISTS ordens_servico_cliente_idx ON public.ordens_servico(cliente_id);