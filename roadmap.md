# Current tasks

## Service Updates link correction — 24 Dec
- [x] Confirm missing access keys in QR emails and staff technical-report actions; legacy keyless links are intentionally restricted.
- [x] Add server-generated keys to MEC HYDRO QR emails and authenticated report previews; preserve Brazil.
- [x] 12 app tests and 4 service tests passed; email function deployed, invalid caller rejected, and live unkeyed updates remain locked. Running public report checked with simulated data: keyed updates visible, legacy report opens without private updates.
- [ ] Real QR email receipt awaits a signed-in owner and mailbox; no email was sent for testing.

## Supplier PDF — 24 Dec
- [ ] Confirm whether the owner wants to download the supplier list, import a PDF, or both (awaits answer).

## MEC HYDRO employee invitation — 22 Dec
- [ ] Create an email-bound invitation for Leonardo with the requested Gestor role (blocked: no authenticated authorized issuer session; no MEC HYDRO owner membership found). Use the existing invitation screen rather than inventing created_by attribution.
- [ ] Leonardo accepts the invitation and sets his own password (awaits employee).

## Customer dashboard navigation
- [x] Document, photo and signature previews and linked service details stay inside the customer dashboard with Home and Back to service details.
- [x] 24 focused tests passed; running portal exercised on desktop/mobile with sample account data, Home without reauthentication, and unknown order rejection.
- [ ] Real customer session verification awaits the owner (external Supabase).

## Income categories inside quotes
- [x] Add category creation beside Service Type, using the active company's existing category save and selecting the result without leaving the quote.
- [x] Focused category creation/failure tests passed; preview compilation verified.
- [ ] Real category creation in a signed-in session awaits the owner; no live categories created for testing.

## Production attachments
- [x] Add direct technical-document attachments to production cards, including cylinders, without changing order status.
- [x] Check company/order ownership and retain failed files for retry; 3 tests passed.
- [x] Running Production screen exercised with a sample drawing and mocked requests.
- [ ] Real upload from a signed-in session awaits the owner; external Supabase cannot provide an agent session.

## Customer technical documents — MEC HYDRO
- [x] Load all saved technical documents of authorized customer orders, with temporary links; deployed and service read privilege verified.
- [x] Show documents in each expanded job and shared staff dashboard preview; preserve Brazil.
- [x] 19 service tests and 6 app tests passed; running portal checked on desktop/mobile with example data.
- [ ] Real file opening in a signed-in customer session awaits the owner; no real customer credentials supplied.

## Brazilian entry invoice corrections — requested 16 Dec
- [x] Correct MH-091-26 to entry invoice 996232 in its receipt and linked quote; verified saved data.
- [x] Created receipt 775 from MH-034-25's existing data, linked entry invoice 991308 and updated quote 0024/25; order status and values preserved (owner approved).
- [x] Verified both Brazilian orders and their linked quote invoice numbers in saved data.

## Purchasing: ask the supplier when an order has parts — requested 16 Dec
- [x] Saving an order with parts (new, direct or edited) opens "Which supplier will quote these parts?" with the parts ticked; parts already requested stay unticked and are not asked again.
- [x] After the order is saved, each chosen supplier gets a separate price-free email and the request is recorded in Purchasing → Quotations.
- [x] MEC HYDRO only for now (question open: both companies?). 5 app tests, 4 service tests; unauthenticated and invalid calls refused.
- [ ] Real send from a signed-in session not exercised (it would email a real supplier).

## AI check for duplicate incomes — requested 15 Dec
- [x] "Check duplicate incomes" in Cash Flow: AI reviews all incomes, flags double entries and non-income transfers; removal only after confirmation.
- [x] One company-scoped operation removes the extra entry and passes payment date and bank match to the entry kept; exercised in a rolled-back trial.
- [x] AI run on a read-only copy of the real incomes (2 double entries, 23 card payments/transfers flagged); 6 tests.
- [ ] The owner runs the review in the app and decides what to remove (not viewed in a signed-in browser session).

## Customer dashboard: comments, quote approval, quote number — requested 15 Dec
- [x] Dashboard, search and PDF report identify each job by quote number; the internal order number is no longer sent to customers.
- [x] Customers comment on their own orders; staff read the comments on the customer page; every comment emails the login-alert address.
- [x] Customers approve their own pending quote (optional P.O.): approved right away (owner's choice), linked waiting orders move to Approved, recorded in the admin undo history, email sent.
- [x] Rules exercised in a rolled-back database trial, 15 service tests, 25 app tests, browser check with example data.
- [ ] Real run by a signed-in customer (comment email and live approval) — needs a real customer session and mailbox after publishing.

## Better bank statement import — MEC HYDRO USA (Plaid rejected for cost)
- [x] Removed Plaid UI, sources, deployed functions and encryption secret; revoked unused review RPC grants. No bank connected.
- [x] Strict US CSV/XLSX and OFX/QFX/QBO readers, preserving dates, amounts and signed entries. Brazilian import unchanged.
- [x] Adapted checking + credit-card PDF tables to all ten supplied Wells Fargo statements; extracted totals match each statement's summary. Card payments/transfers unselected by default.
- [x] Review screen, duplicate checks, free category/contact suggestions from earlier entries and optional AI suggestions; approved standard expense categories retained.
- [x] 18 focused tests, Deno check, deployed authenticated category function, browser check with actual November credit PDF (mocked account/session data; no financial writes).
- [x] All 565 lines of the ten supplied statements saved as pending reconciliation (totals equal the statements); card lines under the new "Wells Fargo Credit Card" account. Nothing reached the ledger.
- [x] Reconciliation panel in Cash Flow → Account Statement: record in a category, match an existing entry, ignore or restore; statement import now saves to this queue.
- [ ] The user reconciles the saved lines in the app (their decision per line).

## QuickBooks integration — requested 15 Dec (expenses only)
- [x] Secure connection service (sign-in at Intuit, sealed tokens, reconnect/disconnect) deployed; forged return and unauthenticated calls rejected.
- [x] Purchases and paid bills arrive in the reconciliation queue with a suggested category and supplier; re-syncs add nothing twice.
- [x] QuickBooks panel in Cash Flow → Account Statement; purchases found on both a statement and QuickBooks are recorded once.
- [x] 7 service tests, 11 app tests, browser check with example data (no writes).
- [x] "QuickBooks expenses" button on Cash Flow and the Financial Dashboard: connect, Sync now and approve QuickBooks expenses in one window, with the number waiting.
- [x] "Suggest categories with AI" on the reconciliation and QuickBooks approval lists: fills categories for uncategorized lines on click only; real AI reply not exercised (needs a signed-in session).
- [x] Create a main expense category or subcategory beside each pending line; select it immediately without approving the expense.
- [ ] (waiting on the user) Add the Intuit Client ID and Client Secret, register the Redirect URI, then connect; first real sync not exercised.

## Customer dashboard link, password sign-up and login alerts
- [x] Personalized, replaceable dashboard link per customer, with Send/Copy on the customer page.
- [x] Customer registers email + password through the link (email confirmed), signs in and resets password; each customer sees only their dashboard.
- [x] Staff can open each customer's dashboard from the customer page and see recent logins.
- [x] Login alert email to bruno.forte@mechydro.com (answer to the question) on every customer login.
- [x] Tests, deploy, and verify the public page.
- [ ] Real end-to-end run (send link, register, confirm, sign in, alert email) — needs a signed-in staff session and a real mailbox; the user must try it after publishing.

## Quote zeroing fix, invoice PDF layout, and example customer portal login
- [x] Identify root cause of quote 0069/26 price zeroing and protect quote editing/saving from stale state, duplicate clicks, and accidental zeroing.
- [x] Move parts list back to Technical Scope in modern quote/invoice PDFs so price appears first, showing unit price + quantity before total only when quantity > 1.
- [x] Activate example customer portal login for bruno.forte@mechydro.com (Optimus Steel).

## Remote signature visibility and invoice link — MEC HYDRO USA
- [x] Show received remote signatures on Commercial cards and open the signed service order.
- [x] Display the saved signature and date on the order, with confirmation of its invoice link.
- [x] Verify that the same remotely saved signature joins the invoice immediately, while delivery photos still require finalization.

## Financial dashboard improvements
- [x] Add actual cash, open receivables, overdue amounts, upcoming payments and a 30-day projection.
- [x] Add profit comparison, discounted sales metrics and sales by customer.
- [x] Show monthly Texas sales tax collected and link to the detailed report.
- [x] Use company-specific language/currency, run focused financial tests and verify the dashboard.

## Manual P.O. grouping and scoped editing — MEC HYDRO USA
- [x] Stop automatic quote/invoice grouping merely because P.O. text matches, including verbal P.O.s.
- [x] Require an explicit user choice to attach quotes to a P.O. group.
- [x] When editing a P.O., ask whether changes apply to all attached orders or only the current one; detach the current order for a single-order change.
- [x] Add focused grouping/editing tests and verify the preview build.

## Remote delivery signature — MEC HYDRO USA
- [x] Replace Save signature text with a floppy icon and place an email-link icon beside it.
- [x] Send a secure single-use signing link by email and open a public phone-identified signing page.
- [x] Save remote signatures to the existing order/invoice flow and offer unsigned or signed PDF download and printing.
- [x] Run focused tests, deploy the edge function and verify the public signing flow; signed-in internal preview and real email/signature submission were not exercised.

## Customer hub and customer portal
- [x] Explain secure email-link delivery signing for a customer who forgot to sign; keep signature timestamp separate from delivery date.
- [x] Add searchable customer directory, editing and customer-scoped order history with status filters.
- [x] Add customer-facing PDF order report and customer links on service orders.
- [x] Add revocable customer-only login access without employee company membership.
- [x] Test status, ownership, PDF and portal access; verify preview and commit.

- [x] Add a company-scoped transaction to delete quotes in any status only when no financial records depend on them, while preserving linked service orders.
- [x] Add visible delete actions and confirmation to Commercial cards and quote editing.
- [x] Run focused deletion tests, check the preview build, and commit the changes.

## Follow Up — MEC HYDRO USA

- [x] Analyze existing order creation, public QR tracking, Technical Reports, recipient selection and email delivery.
- [x] Approve the implementation plan before structural changes.
- [x] Confirm which existing button should be renamed Follow Up.
- [x] Add per-order activation, recipients and initial equipment-received notification without changing Brazil.
- [x] Add reviewed English updates, voice/text AI, photos/videos, drafts and publication.
- [x] Add published Service Updates to the existing QR page with private drafts and company isolation.
- [x] Add notification history, duplicate prevention and failed-notification retry.
- [x] Allow the public QR client to load published updates/media and place Service Updates below Equipment in production.
- [ ] (blocked: no signed-in test session on this Supabase) Validate creation, activation, publication, public tracking, emails and service completion end to end.

## Supplier directory and quote parts email
- [x] Add supplier directory, creation/editing and multiple saved contact emails.
- [x] Add quote action to select parts, suppliers and contact emails; send separate emails with descriptions and quantities only.
- [x] Verify selection/privacy rules, email endpoint rejects unauthenticated requests, and supplier route remains protected in preview.
- [ ] (blocked: no signed-in test session available for this external Supabase) Verify supplier directory and real email receipt end to end with the owner.

## Customer portal media and delivery evidence
- [x] Load company/customer-authorized photos, test videos and published follow-up media with temporary URLs.
- [x] Show photos, videos, delivery photo, signature and separate dates in the portal order details.
- [x] Test customer/company isolation and the order display; deploy and check portal sign-in.
- [ ] (blocked: no signed-in customer test session available for this external Supabase) Verify real customer photos, video playback and signature loading in the authenticated portal.

## MEC HYDRO English-only audit and automatic text translation
- [x] Audit and translate static visible Portuguese UI copy without changing Brazil (2,897 occurrences).
- [x] Translate eligible shared Input/Textarea free text automatically on blur, preserving proper names and numerical values.
- [x] Test company locking, field exclusions and translation safety; deploy and verify public preview, 284 app tests and real AI translation.
- [ ] (blocked: authenticated session unavailable for user-managed Supabase) Verify every internal screen and real saved record; full coverage of historical free text, imports and all PDF/email paths is not confirmed.

## Brazilian quote commercial first page
- [x] Reproduce quote 0370/26 pagination and bound the printed subject without changing saved data or US layout.
- [x] Verify first-page totals and terms with long subjects, discounts and quantities; visually inspect generated PDF.

## Delivery by quote number (MEC HYDRO)
- [x] Quote number field on the QR screen; photo, signature, emailed signing link and receipt saved on quotes without a service order and shown on the invoice.
- [ ] (blocked: no signed-in test session on this Supabase) Confirm a real quote delivery, remote signature and invoice PDF with the owner.

## All customer quotes — MEC HYDRO
- [x] Include every company/customer-owned quote, with or without a work order, in customer and staff dashboard views; customer service deployed.
- [x] Keep linked order details, documents and Home navigation; 28 app tests, 12 service tests and desktop/mobile browser checks passed with sample sessions.
- [ ] Real customer session and approval/email check awaits the owner; no live quote changed for testing.

## Purchasing quotation management — 19 Dec
- [x] Select all parts and suppliers, create/edit saved RFQs atomically, and confirm deletion.
- [x] Generate supplier-specific emails asking for price and delivery time, with explicit send and failed-recipient retry reporting; deployed.
- [x] 13 app tests, 5 service tests, service typecheck and running Purchasing screen checks passed with sample data; invalid authentication refused.
- [ ] Real supplier mailbox delivery awaits a signed-in owner session; no live email sent for tests.

## Selected security findings — 19 Dec
- [x] Verify the 63 selected findings and group their affected functions, database rules and browser logs.
- [x] Protect backend actions, invitation roles, payment records, reconciliation, document downloads and application links.
- [x] Test and deploy the safe changes; 52 selected findings marked fixed. 13 app tests, 14 backend tests, thirteen function typechecks, ten database checks, stranger role-probe check, invitation browser check and four live denied requests passed.
- [x] Sharing-policy findings resolved on 22 Dec after the owner selected them: keyed Follow Up links, saved-contact-only customer emails with fixed text, no free text in supplier emails, dashboard files re-checked on every open, gated company info, append-only visit log, validated undo history, staff-only file listing. 49 backend tests, 239 app tests, live denied requests, a rolled-back database rule test and a browser check of the public page passed.
- [ ] Leaked-password protection must be switched on by the owner in the Supabase dashboard (Authentication settings); it cannot be changed from here.
- [ ] Labels and QR codes printed before 22 Dec show no Service Updates until reprinted; real customer email delivery with the new links awaits a signed-in owner session.

## Employee access without prices and per-user permissions — 22 Dec
- [x] Per-user permissions saved per company, changed only by the company owner (support@mechydro.com for MEC HYDRO); roles and membership limited to the same company.
- [x] Employee access (receiving and orders, no prices) in the permissions screen and in invitations; price screens closed for users without prices.
- [ ] Quote totals and the ledger remain readable through the data service for a technical user without prices, because order and delivery screens read those records; closing it needs those screens reworked (awaits owner decision).
- [ ] Real sign-in as an invited employee awaits the owner; no account was created for tests.

## Preencher ordem com texto colado
- [x] Colar e conferir texto em Nova Ordem Direta e Nova Análise, preservando informações e idioma da empresa.
- [x] Nove testes passaram; conferência nas duas telas com sessão e tradução simuladas, sem criar ordem real. O exemplo preenche medidas, quatro vedações, usinagem e observações. Tradução real e salvamento em conta real não foram exercitados.

## Texto colado na ordem — documento em seções
- [x] Reconhecer seções numeradas, peças com ×, medidas em polegadas/mm, serviços, usinagem e notas
- [x] Preços do texto como "preço sugerido" nas observações

## Texto colado na ordem — relatório com títulos simples e peças em blocos — 24 Dec
- [x] Ler títulos sem número, medidas em polegadas/mm fora de seção, uma peça por bloco (Part Number, Quantity, List Price), resumo de custos como preços sugeridos e Technical Requirements nas observações.
- [x] Testes do leitor e da janela passaram; o relatório enviado preenche 10 peças, 16 serviços, 1 usinagem. Não foi conferido na tela nem com tradução real.

## Texto colado na ordem — títulos numerados e "1x" na frente das peças — 24 Dec
- [x] Ler relatórios com títulos numerados em escrita normal, quantidade na frente da peça ("1xPart Number", "4x Part Number", "1x O-Ring:") e vários detalhes na mesma linha.
- [x] 24 testes do leitor passaram; as duas versões do relatório enviado foram coladas na tela de nova ordem (sessão e tradução simuladas): camisa, haste, curso, 10 vedações, 16 serviços, usinagem e observações preenchidos. Tradução real e salvamento em conta real não foram exercitados.

## Customer dashboard PDF redesign — 29 Dec
- [x] Improve MEC HYDRO report with the existing logo, brand colors, larger text and clear sections; preserve Brazil and report data rules.
- [x] Generate a two-page illustrative sample from the same report generator; visually inspect both pages, fix long quote heading overflow and singular record wording. 23 focused tests passed. Real signed-in customer download was not exercised.


## Customer portal report styling and publication — 29 Dec
- [x] Match the MEC HYDRO on-screen order report to the approved PDF: logo, red accents, dark quote headings and readable technical sections; preserve Brazil and all existing actions.
- [x] 28 focused tests passed; desktop/mobile portal, service details, Home navigation and the two-page branded PDF download checked with sample customer data.
- [x] Publication requested for the saved portal and PDF updates at https://fixzys.lovable.app; deployment completion not verified.
- [ ] Real customer-account verification unavailable: user-managed Supabase cannot mint an agent session.
