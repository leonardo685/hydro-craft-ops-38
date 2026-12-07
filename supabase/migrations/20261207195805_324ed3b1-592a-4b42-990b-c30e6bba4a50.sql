ALTER TABLE public.customer_portal_tokens ADD COLUMN user_id uuid;
CREATE INDEX customer_portal_tokens_user_idx ON public.customer_portal_tokens(user_id);