# supabase/functions — project security rules

- Public Follow Up data needs the `k` key from `_shared/follow-key.ts` (HMAC of company + order number); build order links with `publicOrderQuery`/`followUpKey` in `src/lib/follow-up.ts` so the key survives every public redirect, since order numbers are guessable.
- Customer emails (Follow Up, delivery signature) accept only recipients from `_shared/contacts.ts` (saved customer contacts) and fixed text; supplier emails carry no request text, so no endpoint can mail arbitrary people or content in the company's name.
- Customer dashboard files are served as tickets (`customer-portal/files.ts`) that the function re-checks on each GET before redirecting to a one-minute storage link; never return long-lived signed URLs from the portal.
- `acoes_reversiveis` rows are validated and author-stamped by the `validar_acao_reversivel` trigger and immutable except the undo mark; app-file buckets are listable only by company staff.
