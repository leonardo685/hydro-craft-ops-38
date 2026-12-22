# Project architecture rules

- Customer hub and portal share status/report helpers in `src/lib/customer-orders.ts` and `src/lib/customer-report-pdf.ts`; delivery evidence, not early signatures or invoice status, determines delivery so customer reports remain accurate.
- Customer portal access uses revocable company/customer email grants and a service-role-only report RPC behind the `customer-portal` edge function's verified Auth user; never grant customers employee company membership or expose internal order costs.
- Pass only the email returned by server-side Auth verification as `p_email` to `customer_portal_report`; its email-based contract must not accept caller-supplied identities.

- Delete rejected quotes through the company-scoped, security-invoker `excluir_orcamento_rejeitado` transaction; preserve linked service orders and block financial dependencies to prevent partial or destructive financial changes.

- Centralize company-specific capabilities — fiscal workflows, completion routing and which document fields each company prints — in `src/lib/company-features.ts`, based on the active company rather than language, to isolate US changes from Brazil.
- Keep visual quote fee and tax totals, including approval dialog amounts, in `src/lib/quote-card-values.ts`, derived from persisted quote values and active company; `valor` is always the gross/original amount and `desconto_percentual` the effective discount, so cards, PDF and approval dialog derive the discounted base from that pair exactly once and never apply it twice; never use manual technician amounts as tax.

- Keep public technical-report PDF layout in `src/lib/laudo-moderno-pdf.ts`; the public page only gathers data and invokes it, so presentation changes remain isolated and reusable.
- Keep modern quote PDF tax calculation in `src/lib/orcamento-modern-pdf.ts`, using the budget's persisted tax selection so every export path stays consistent.
- Resolve delivery photos in the shared modern invoice PDF generator and filter ownership through `src/lib/invoice-delivery-photos.ts` so every export path uses only finalized orders belonging to that invoice and company.
- Resolve the modern quote's reference QR inside its shared PDF generator, accepting only a unique existing order scoped to the active company, so all export paths omit missing or ambiguous references consistently.
- Resolve commercial email eligibility and document type in `src/lib/commercial-email.ts`; explicit P.O. attachments use `po_grupo_id` and the rules in `src/lib/po-groups.ts`, never matching P.O. text alone. The shared modal passes explicit invoice IDs to the modern PDF generator, and ordinary downloads combine only the same manually selected group.
- Store delivery signatures as private order-owned files with a separate timestamp; save independently of commercial status and resolve them through the shared invoice ownership filter so later linking never mixes companies.
- Handle remote delivery signing in the `delivery-signature` edge function with hashed, expiring, company/order-scoped links; keep token records server-only and complete signatures through `complete_delivery_signature` so they enter the existing order and invoice flow without public storage or table privileges.
- Print generated document bytes through `src/lib/print-pdf.ts`, reserving the window on click; reuse the existing PDF generators so printed and downloaded documents stay identical.
- Record separate Quote/Invoice last-sent timestamps in the email edge function only after SMTP accepts the message; validate company-owned document IDs first and mark every selected invoice, so sent badges persist without confusing prior Quote sends with Invoice sends.
- Compose commercial email subjects in the edge function's subject helper from company-scoped saved quotes; gate Shipping Order by the company capability in both frontend and edge helpers so entry invoices cannot be mislabeled and quote prefixes cannot duplicate it.- Follow Up is gated by `supportsFollowUp` and handled server-side by the `follow-up` edge function: it validates membership/company, publishes through the service-role-only `publicar_follow_up` transaction, claims notifications before SMTP, and serves the public timeline with published-only signed URLs from the private `follow-up-media` bucket, so drafts, recipients and other companies never leak.
- Reuse the SMTP transport and logo in `supabase/functions/_shared/`.

- The MEC HYDRO seal assistant (`vedacoes-chat` edge function) reads the Hercules catalog from its bundled `catalog.json` (parsed from the uploaded PDF), gated by `supportsSealAssistant`; regenerate the JSON when the catalog changes instead of storing it in tables. Resolve chat profile previews through `src/lib/seal-profile.ts` and its asset map using exact style and catalog page, so continuation pages and shared-page styles use the correct index-column drawing without falling back to product photos.
- Customer open-invoice statements reuse `src/lib/open-invoices.ts`, matching Commercial's To Be Received rule (finalized, invoice entry not paid) so totals agree.
- Keep customer statement PDF generation in `src/lib/open-invoices-pdf.ts`; use only a uniquely linked company-scoped order's recorded delivery date, never approval or signature dates, to avoid falsely reporting delivery.
- Keep dashboard cash, forecast and customer-sales calculations in `src/lib/dashboard-finance.ts`, using DFC bank-balance rules and `quoteCardValues`, so dashboard totals match finance and Commercial.

- Supplier parts requests use `enviar-pecas-fornecedores` with authenticated RLS-scoped saved quote items and saved supplier contacts; construct price-free emails server-side and send suppliers separately so internal prices and recipient lists are not shared.
- Order-save supplier requests: `useSupplierRequest`, gated by `supportsOrderSupplierRequest`; rules in the function's AGENTS.md.
- Supplier contacts live only in company-owned supplier rows (`src/lib/supplier-emails.ts`).

- Customer portal media is enriched server-side only from the verified-email report’s authorized company/order IDs; sign stored media references, exclude unpublished follow-up files and mismatched signature paths, and never accept caller-supplied scopes.

- MEC HYDRO language is company-locked by LanguageContext; static audited copy uses CompanyText/companyUiText and companyUiFormat inserts identity values after translation, preserving Brazilian copy and proper names.
- Shared Input/Textarea translate eligible free text on blur through authenticated, membership-scoped translate-company-text; exclude identities/contact data, preserve numerical values, reject stale responses and block saves during pending/failed translation to avoid untranslated or overwritten records.

- Bound the Brazilian printed proposal subject and multi-unit heading in the shared modern PDF generator; reserve page 1 for commercial totals and terms without mutating saved text or changing US pagination.

- Customer dashboard links are `<link row id>.<HMAC>` signed in `customer-portal/links.ts` with a server-only key; nothing secret is stored, replacing the row revokes the URL, and emailed links pass through `safeOrigin` so they only point at the app's own addresses.
- Customer password accounts never use admin-minted sign-in links: the `customer-portal` function emails its own hashed one-time tokens (`customer_portal_tokens`) to confirm an email or reset a password, typed passwords apply only to brand-new accounts, and access is granted (`claim`) only to a signed-in email with `email_confirmed_at`, so a link holder can never take over or impersonate another email.
- Staff dashboard preview, link and send actions verify `user_empresas` membership server-side and use the service-role-only `customer_portal_report_for_customer`; customer login alerts are recorded in `customer_portal_logins` only on real sign-ins and emailed to `empresas.configuracoes.customer_portal_notify_email`, falling back to the company email.


- US statement import uses `USStatementImport` and strict readers in `src/lib/us-statement.ts`; `UploadExtratoModal` dispatches by company, leaving the Brazilian reader unchanged. Reject ambiguous dates/amounts, preserve PDF row/column positions and never substitute the current date; reconcile Wells Fargo checking/card PDF totals against the printed activity summary and leave card payments/transfers unselected to avoid recording purchases twice.
- Statement categories reuse company history for free; `statement-categories` uses AI only on click with verified membership and company category IDs. `StatementReconciliation` creates company-scoped main/subcategories in place without reconciling. Bank files and balances stay in the browser.
- Statement imports save lines to `extrato_transacoes` (unique key per company from `statementLines`), never straight to the ledger; only the security-invoker `conciliar_extrato` transaction creates or matches ledger entries, so re-uploads cannot duplicate and unreviewed lines never change balances. `StatementReconciliation` is gated by `supportsStatementReconciliation`.
- QuickBooks is read only by the `quickbooks` edge function (OAuth callback on GET with an HMAC-signed, expiring state; member + company checks on POST); tokens live sealed in service-role-only `quickbooks_segredos`, and expenses are inserted into `extrato_transacoes` with `quickbooks|<entity>|<id>` keys and never updated, so the ledger still changes only through `conciliar_extrato` and user choices survive re-syncs.
- Statement/QuickBooks double entries are resolved at display time by `quickbooksPairs` in `src/lib/quickbooks.ts` (same direction, exact amount, within 4 days, one-to-one), so the result does not depend on which source arrived first; gate the feature with `supportsQuickBooks`.
- App-origin allowlisting for links and redirects lives in `supabase/functions/_shared/origin.ts`; never redirect to a caller-supplied origin.
- Check edge functions from a `/tmp` copy; `deno check --node-modules-dir=auto` here rewrites `node_modules`.
- Duplicate incomes: AI findings never write the ledger; remove only via `corrigir_entrada_duplicada`.

- Public Follow Up data needs the `k` key from `_shared/follow-key.ts` (HMAC of company + order number); build order links with `publicOrderQuery`/`followUpKey` in `src/lib/follow-up.ts` so the key survives every public redirect, since order numbers are guessable.
- Customer emails (Follow Up, delivery signature) accept only recipients from `_shared/contacts.ts` (saved customer contacts) and fixed text; supplier emails carry no request text, so no endpoint can mail arbitrary people or content in the company's name.
- Customer dashboard files are served as tickets (`customer-portal/files.ts`) that the function re-checks on each GET before redirecting to a one-minute storage link; never return long-lived signed URLs from the portal.
- `acoes_reversiveis` rows are validated and author-stamped by the `validar_acao_reversivel` trigger and immutable except the undo mark; app-file buckets are listable only by company staff.
