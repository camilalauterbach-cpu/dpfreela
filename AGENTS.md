- Public event registration: anonymous submissions go only through the `public-event-registration` edge function (service role, zod-validated, CORS allow-list) into `worker_registration_submissions`; workers are created only by the `review_registration_submission` RPC after staff approval. Why: no anonymous writes to workers.

- Automatic review of event pre-registrations runs in the legacy-named `registration-ai-review` edge function (staff JWT + has_any_role), using deterministic duplicate/divergence rules with no AI calls, no credit spend and no run limit; it stores only the advisory result and never changes worker data. Why: repeatable comparisons without usage cost while validation remains human.

- NR catalog: NRs live in `document_types` (category `sst_nr`), managed by `SettingsNrCatalog` in Settings → Documents (`/nrs` redirects there); trigger `trg_a_canonical_sst_nr_code` forces `worker_sst_qualifications.nr_code` to the catalog code. Why: one spelling per NR so chains and panels never split.

- Worker CNPJ declarations use an explicit confirmation flag distinct from `has_cnpj`; approved public submissions and manual forms populate it. Why: legacy missing data must not be mistaken for an explicit no.

- Manual worker payments use shared modality validation and canonical key comparison; changed current methods are soft-deleted with active duplicates before a single batch insert, inherit the replaced preference, and are restored if insertion fails. Retain a newly created worker ID for retries. Why: PF/PJ edits take effect without duplicate active methods or duplicate workers after a failure.

- Version enforcement runs only for production bundle IDs and uses same-origin credentials; development previews bypass polling and version broadcasts. Why: previews update live and do not serve the generated production version asset.

- CNPJ lookups use BrasilAPI on demand without AI, reuse successful responses in page memory, and store a bounded company-only snapshot separately from personal address; public approvals fill only missing snapshots for the same CNPJ. Why: avoid repeat costs, stale identity matches, and overwriting prior registrations.

- Approval-integrity changes require explicit production authorization and incremental Cloud migrations; regression tests run only against the guarded loopback PostgreSQL instance. Why: preview and production share the database, while destructive test fixtures must remain isolated.

- Pre-registration approval validates PF/PJ before writes, serializes CPF/company/payment identities, preserves filled fields and current documents, and uses a separate staff-only pending-answer correction RPC with original snapshots. Why: a failed or divergent approval must not leave partial records or change financial history.

- Certificate previews use authenticated private downloads and lazy-loaded pdfjs-dist with its bundled matching worker; render PDFs in-app, not browser iframes. Why: current access checks and reliable mobile viewing.

- Selected receipt/event/link previews fetch private files with authenticated Storage downloads and revoke local object URLs on close/unmount; never mint bearer links in these flows. Why: removed members must pass current access checks on every new file fetch.
- SST import CSV serializes every field through formula-neutralizing quoted cells. Why: stored operator input must not execute spreadsheet formulas or escape cell boundaries.
- Document usage totals enforce current staff roles inside the elevated RPC and deny anonymous execution. Why: aggregate workforce information must not bypass role-scoped access.

- Worker payment data: PF and PJ are edited in separate owner-locked forms (WorkerPaymentAccounts); PJ only when has_cnpj and not no_pj_account. Why: prevent mixing PF/PJ accounts.
- CEP autofill uses BrasilAPI via src/lib/cep-lookup.ts and only fills empty fields. Why: free lookup without overwriting typed data.
- Worker photo = current `photo` worker_document, shown/uploaded via WorkerPhoto with authenticated download; non-image files (e.g. scanned PDFs) keep the download button but show the placeholder instead of a broken picture. Why: one stored photo reused for credentialing.
- Worker list avatars batch photo metadata for displayed workers and download private images only near the viewport, revoking object URLs on unmount. Why: recognition without per-row metadata requests or public file links.
- Worker contact validation is shared by the manual form and regression tests; field completeness flags missing contact data without rewriting legacy records. Why: consistent required-field feedback while preserving existing registrations.
- Visual identity People Premium: colors only via HSL tokens (grafite, uva, lavanda, menta, pessego, primary azul) in index.css; Plus Jakarta Sans headings / Inter body via @fontsource; logo and icons from CDN asset pointers in src/assets. Why: approved direction, restyle without touching logic.
- People Premium Signature: cards use `shadow-card`/`shadow-raised` and `border-hairline` tokens; status color accents are thin bars/edges, never heavy fills. Why: subtle, consistent luxury finish across screens.
- Painel de SST (`/sst`): type membership, expiry bands, link pendencies and the summary numbers come only from `src/lib/nr-panel.ts`, read through `useNrPanel`; screen, export, Dashboard SST cards and the report base share them. Missing-document flags exist only for allocations in `active` link groups (`linkPendencies`). Certificates are uploaded only on the worker page. Why: one selection everywhere, no double upload, closed links never raise pendencies.
- Reports (`/reports`): fields per base are declared in `src/lib/reports.ts` and files are written by `src/lib/table-export.ts` from the same table as the preview; templates are per-user rows in `saved_filters` with `table_name` `report:<base>`. Why: preview and files never diverge.
- Numbers in operational screens use the `tabular` class, never `font-mono`. Why: uniform typography.
- Long worker names in lists and report previews use `WorkerName`: one truncated line and a full-name popover; both trigger and portaled content stop click propagation. Detail pages retain the full name. Why: preserve profile shortcuts inside clickable allocation rows.
- Payroll batch status values are `draft`, `approved`, `completed` and `cancelled`; a paid batch is stored as `completed` with `paid_at`, never `paid`. Why: the table check constraint and the role guard trigger only know these values.
- Payroll import amounts come from `linkAmount` in `ImportLinksDialog`, which reads the group allocation (`link_group_workers`) before the employment link. Why: agreed values are saved on the allocation, so the link alone imports zero.
- SST evidence state is read the same way in dashboard counts, pendencies ranking and the NR panel: a pending record without a file counts as no document. Why: a number on one screen must open the same number on the next.
- Dashboard status shortcuts pass `status` (and `de`/`ate` for link groups) in the URL, and Links/Events read them as initial filters. Why: a clicked count opens the matching list.
- Painel de SST: pendência de vínculo usa a situação efetiva da alocação (`allocationStatus`): grupo ativo e participação da própria pessoa ativa. Why: quem saiu de um vínculo aberto não deve ser cobrado.
- SST hard delete and the storage cleanup queue are admin/manager only; queue rows change only through the definer RPCs, bucket/path are immutable and limited to `worker-documents`, and the cleanup function skips any path still referenced. Why: privileged file removal must never follow a caller-edited destination.
- Worker "active link" status (Workers list badge/filter, worker report base, SST pendencies "Vínculo atual") comes only from `src/lib/active-links.ts`: an active `link_group_workers` row in an `active` `link_groups` row, via `allocationStatus`; never from `employment_links.status`; status badges of an allocation (worker page, link detail, link reports) show `allocationStatus(group, own)`, and the DB context resolver `resolve_worker_operational_contexts` requires an open group too. Why: legacy links and allocations stay `active` after their group is closed.
