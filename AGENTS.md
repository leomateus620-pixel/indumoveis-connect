<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

## Sistema Indumóveis — decisões de arquitetura

- All data access goes through `src/lib/api.ts` (React Query hooks + `useDbMutation`); pages never query the backend directly — keeps one source of truth and uniform invalidation.
- Authorization lives in the database: RLS uses `can_read/can_write(module)` driven by `user_roles` + `role_permissions`; UI checks via `useCan` are only cosmetic.
- Multi-step operations (deal+spaces, transitions, contract creation/versions/status, installments, payments, inspections) are SECURITY DEFINER SQL functions that re-check permissions — guarantees atomicity and server-side conflict checks.
- Space commercial status is derived (`space_status_v`) from deals, never stored — map, dashboard and lists can't diverge.
- Map-only lot enrichment delegates validation and sensitive-field masking to `get_commercial_lots` and adds opaque sold-deal grouping only from same-edition facts — preserves commercial privacy and the existing write paths.
- Deal/contract/installment reconciliation (signature→contracted, cancellation cascade, unpaid-installment cancellation, edit locks, version checks) lives only in the SQL transition functions; the client mirrors rules in `src/lib/journey.ts` for display only — one write path, no divergent states.
- Contracts store a `deal_snapshot` taken at preparation/refresh; divergence is computed by comparing it with the live deal — emitted/signed text is never rewritten.
- Files are stored once in the private `documents` bucket; links live on the chain's root document (`document_links`, polymorphic incl. `activity`) so every version shares them — the central and modules show the same file.
- Document access requires reading Documentos AND every linked source module (`can_read_document`), applied equally to rows, links and Storage objects — a less restricted link can never expose a sensitive file.
- Document uploads are two-phase (`begin_document_upload`/`begin_document_version` → Storage → `finalize_document_upload`, with own-pending compensation) and the next version number is computed and locked server-side — no orphans, no client-side versioning.
- Agenda merges activities with dates already stored in inspections/installments instead of copying them.
- Agenda uses `activities.start_at` as its canonical timestamp in the edition timezone; `due_at` is a synchronized compatibility field, while inspection and installment dates remain civil dates in their source tables.
- Activity content, assignees, commissions, status, version history, and catalog maintenance are persisted through atomic database functions with permission and concurrency checks.
- Every edition-scoped table carries `edition_id`; the active edition comes from `editions.is_active`, never hardcoded dates.
- `ensure_profile()` creates only the caller's profile; `provision_initial_admin(uuid)` accepts only the service role and an explicitly selected existing account when no admin exists — prevents automatic privilege escalation from sign-in.
- The last admin role is protected by a transaction-level database guard — simultaneous demotions cannot leave the system without administration.
- Secret-bearing integrations run in TanStack server code (`*.server.ts` + server functions/routes), never Supabase Edge Functions; external callers use `/api/public/*` with their own verification (OAuth state hash, cron auth).
- Agenda notifications are trigger-fed outboxes (`notification_events`, `google_sync_outbox`) drained by one managed cron route; the Google worker decides upsert vs delete from live eligibility — `save_activity` recreating assignees cannot drop or duplicate work (txid marks detect real inclusions).
- Google OAuth tokens live only AES-GCM encrypted in `google_calendar_connections` (service-role only); clients read status via `get_my_google_calendar_status()` — tokens never reach `authenticated`.
- Push device registration goes through `register_push_device`/`revoke_push_device` RPCs so a shared device token moves to the current user safely.
- Internal menus share presentation primitives in `src/components/app/ui.tsx` and semantic surface tokens in `src/styles.css` — keeps desktop tables, mobile lists, and accessible controls consistent without changing data flows.
- Commercial unit names (Módulo/Lote) come from `unit_terminology` per edition via `UnitTermsProvider`/`useUnitTerms` and `src/lib/terminology.ts` (segment via `space_segment_key`); never hardcode them — the admin can rename per segment without code changes.
- Companies show acquired units from `get_company_units`/`get_company_unit_totals` (SECURITY DEFINER, masks prices without comercial and contracts without contratos, includes P8 collective occupants) — `company_participation_occupations` stays historical only.
- Sale attachments carry `guided_sale_attachments.kind` ('contrato' | 'nota_fiscal'); every signature/document-state path filters `kind='contrato'` and the 10-per-sale-per-kind limit lives in `begin/attach_guided_sale_document` under an advisory lock — an invoice can never count as the signed contract.
- Document summaries (`document_summaries`) are written only by `document-summary.server.ts` with the service client after downloading the file with the user's token; NF-e XML is parsed without a DOM/entities, other files via the AI Gateway, and cross-checks only produce warnings.
- The main Dashboard (`src/features/dashboard`) derives every number from the Commercial Dashboard RPC hooks (admin with mapa+comercial) or from `useSpaces` (other profiles) plus `src/lib/agenda.ts`; rules live in `model.ts`, the dark surface is scoped to `.dx`, and `motion` is imported only there — the two dashboards can never show diverging totals.
- Guided-sale charges: `deals.total_cents`/`deal_spaces.price_cents` hold only the space value, official fees live in `commercial_contract_terms` (once per contract), and `contracts.total_cents` = space + fees, enforced by `guard_guided_sale_signature`; `guided_sale_payment` is the only place that computes fees, grand total and schedule — fees can never be mixed into or duplicated per unit.
- A unit leaves commerce through `commercial_space_retirements` plus a new immutable plan revision, never by deleting or renumbering `spaces`; `space_status_v` hides it and a trigger on `deal_spaces`/`contract_spaces` refuses new links — old URLs with the UUID cannot sell it.
- An explicit per-space price (`commercial_fixed_prices`, `pricing_basis='fixed'`) outranks corner classification in `commercial_sale_block`/`preview_guided_sale`; the client mirrors it only through `hasOfficialSpacePrice` — corner review exists to pick a per-m² tariff, so it must not block a confirmed price.
- Exhibitor origin (`/empresas/origem`): `get_exhibitor_origin_sales` authorizes in the database (empresas + comercial, guided-sale privacy) and returns per-sale facts; classification, dedup and aggregation live in `src/features/exhibitor-origin/model.ts` and run only inside server functions, origin links are written only by `record_exhibitor_origin`, and road routes are cached server-side in `origin_route_cache` — the browser gets compact points/KPIs and never a CNPJ it did not ask for.
- Lot edge dimensions are drawn only from one confirmed frontage and one confirmed side in `external_measurements` plus the documented frontage street; edge choice, readable angle and collision live in `src/features/commercial-map/lotDimensions.ts`, shared by `Map2D` and the SVG overlay above the 3D canvas — a schematic or unmeasured lot can never get an inferred dimension and the two maps cannot diverge.
- `CommercialEvidence` renders `variant="audit"` (full reconciliation, admin screens) or `variant="map"` (map and floor-plan records: values only) — document names, rows, cells, pages and hashes never reach the common map UI while the audit trail stays intact.
