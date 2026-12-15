# customer-portal

- Customer comments and quote approval go only through `customer-portal` actions and the service-role-only `customer_portal_add_comment`/`customer_portal_approve_quote`, which re-derive ownership from the verified email via `customer_portal_order_scope`; the function strips `numero_ordem` because customers identify work by quote number.
