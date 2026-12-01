# Project architecture rules

- Delete rejected quotes through the company-scoped, security-invoker `excluir_orcamento_rejeitado` transaction; preserve linked service orders and block financial dependencies to prevent partial or destructive financial changes.

- Centralize company-specific capabilities — fiscal workflows, completion routing and which document fields each company prints — in `src/lib/company-features.ts`, based on the active company rather than language, to isolate US changes from Brazil.
- Keep visual quote fee and tax totals, including approval dialog amounts, in `src/lib/quote-card-values.ts`, derived from persisted quote values and active company; `valor` is always the gross/original amount and `desconto_percentual` the effective discount, so cards, PDF and approval dialog derive the discounted base from that pair exactly once and never apply it twice; never use manual technician amounts as tax.

- Keep public technical-report PDF layout in `src/lib/laudo-moderno-pdf.ts`; the public page only gathers data and invokes it, so presentation changes remain isolated and reusable.
- Keep modern quote PDF tax calculation in `src/lib/orcamento-modern-pdf.ts`, using the budget's persisted tax selection so every export path stays consistent.
- Resolve delivery photos in the shared modern invoice PDF generator and filter ownership through `src/lib/invoice-delivery-photos.ts` so every export path uses only finalized orders belonging to that invoice and company.
- Resolve the modern quote's reference QR inside its shared PDF generator, accepting only a unique existing order scoped to the active company, so all export paths omit missing or ambiguous references consistently.
- Resolve commercial email eligibility, document type and same-P.O. selection in `src/lib/commercial-email.ts`; the shared modal passes explicit invoice IDs to the modern PDF generator for email, while ordinary downloads retain automatic P.O. grouping.
- Store delivery signatures as private order-owned files with a separate timestamp; save independently of commercial status and resolve them through the shared invoice ownership filter so later linking never mixes companies.
- Print generated document bytes through `src/lib/print-pdf.ts`, reserving the window on click; reuse the existing PDF generators so printed and downloaded documents stay identical.
- Record separate Quote/Invoice last-sent timestamps in the email edge function only after SMTP accepts the message; validate company-owned document IDs first and mark every selected invoice, so sent badges persist without confusing prior Quote sends with Invoice sends.
- Compose commercial email subjects in the edge function's subject helper from company-scoped saved quotes; gate Shipping Order by the company capability in both frontend and edge helpers so entry invoices cannot be mislabeled and quote prefixes cannot duplicate it.- Follow Up is gated by `supportsFollowUp` and handled server-side by the `follow-up` edge function: it validates membership/company, publishes through the service-role-only `publicar_follow_up` transaction, claims notifications before SMTP, and serves the public timeline with published-only signed URLs from the private `follow-up-media` bucket, so drafts, recipients and other companies never leak.
- Shared SMTP transport and logo live in `supabase/functions/_shared/`; reuse them instead of duplicating mail code.

- The MEC HYDRO seal assistant (`vedacoes-chat` edge function) reads the Hercules catalog from its bundled `catalog.json` (parsed from the uploaded PDF, profile drawings as Lovable assets), gated by `supportsSealAssistant`; regenerate the JSON when the catalog changes instead of storing it in tables.
