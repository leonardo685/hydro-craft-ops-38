ALTER TABLE public.customer_portal_comments ADD COLUMN IF NOT EXISTS from_staff boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.customer_portal_comments.from_staff IS 'True when the company team wrote the comment for the customer; inserted only by the customer-portal edge function.';
GRANT ALL ON public.customer_portal_comments TO service_role;