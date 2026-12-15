REVOKE ALL ON FUNCTION public.aprovar_transacoes_plaid(uuid, jsonb) FROM authenticated;
REVOKE ALL ON FUNCTION public.ignorar_transacoes_plaid(uuid, uuid[], boolean) FROM authenticated;
REVOKE ALL ON FUNCTION public.vincular_conta_plaid(uuid, uuid, uuid) FROM authenticated;