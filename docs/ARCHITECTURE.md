# Architecture — ARTHA Conference Platform (Dayananda Sagar University)

## 1. System overview

```
 Browser (public site · participant · reviewer · admin)
        │  HTTPS
 ┌──────▼──────────────────────────────────────────────────────────┐
 │ Next.js 15 App Router (Vercel / Node)                           │
 │  • Server Components  → read with the USER's Supabase session   │
 │  • Server Actions     → mutations (validated with zod)          │
 │  • Route Handlers     → PDFs, exports, AI, payments, cron       │
 │  • Middleware         → session refresh + route protection      │
 └──────┬─────────────────────────┬────────────────┬───────────────┘
        │ anon key + user JWT     │ service role    │ HTTPS
 ┌──────▼─────────────┐   (server-only, after   ┌───▼───────────────────────┐
 │ Supabase           │    explicit authz)      │ OpenAI · Gemini · Ollama   │
 │  Postgres + RLS    │◄────────────────────────│ Resend / SMTP · Razorpay   │
 │  Auth · Storage    │                         └───────────────────────────┘
 └────────────────────┘
```

**Security principle:** the database is the source of truth for authorization. Every table has RLS; every workflow transition (submit, assign, review, decide, publish, issue certificate) is a `SECURITY DEFINER` function that re-checks the caller's role. The service-role key is used only server-side for background jobs (email queue, certificate file storage, payment webhooks, PDF text extraction) and always after an explicit permission check.

## 2. Folder structure

```
supabase/
  migrations/0001_core_schema.sql      69 tables, enums, indexes, conference_id on every scoped table
  migrations/0002_functions.sql        role helpers, atomic IDs, workflow RPCs, stats, RAG search, audit triggers
  migrations/0003_rls_policies.sql     RLS for every table
  migrations/0004_storage.sql          11 buckets + object policies (path = {conference_id}/{paper|registration}/…)
  migrations/0005_certificates_publication.sql  issue_certificate, publish_paper, queue_review_reminders
  seed.sql                             ARTHA 2027 content
  tests/workflow_test.sql              end-to-end workflow + RLS tests
  scripts/create_super_admin.sql
src/
  middleware.ts
  app/
    c/[slug]/…                         public conference website (all DB-driven)
    (auth)/login|signup|forgot-password|reset-password
    dashboard/…                        participant/author: profile, registration+payment, submit, paper detail, certificates
    reviewer/…                         assigned papers, review form, COI, AI assist
    admin/…                            conference selector, create conference (super admin)
    admin/c/[id]/…                     settings, website CRUD, registrations, papers, roles, publication,
                                       agenda, attendance, certificates, email, AI, audit
    api/…                              chat, ai/*, certificates/*, papers/*/letters, registrations/*/receipt,
                                       payments/razorpay/*, export/[kind], agenda/ics|pdf, proceedings/*, notifications/process
  components/ui/*                      shadcn-style primitives
  components/admin/crud-manager.tsx    declarative CRUD for 17 content entities (src/lib/crud-config.ts)
  lib/
    supabase/{server,client,admin,middleware}.ts
    auth.ts · conference.ts · resolve.ts
    ai/{llm,prompts}.ts                provider abstraction + guarded prompts
    pdf/{certificate,letter,common}.ts certificate renderer (JSON layout) + letterhead letters
    certificates.ts · email.ts · payments.ts · export.ts · paper-text.ts · letters.ts · rate-limit.ts
```

## 3. Data model (by domain)

| Domain | Tables |
|---|---|
| Platform & conference | profiles, user_roles, conferences, conference_admins, conference_pages, conference_settings, conference_tracks, conference_dates, conference_announcements, conference_contacts, conference_committees, committee_members |
| Speakers & events | speakers, conference_guests, conference_rooms, conference_sessions, session_tracks, session_speakers, session_papers, conference_agenda |
| Registration | registration_categories, registrations, registration_payments, payment_transactions, invoices, attendance_records, workshops, workshop_registrations |
| Papers & review | papers, paper_authors, paper_affiliations, paper_files, paper_versions, paper_tracks, paper_status_history, paper_decisions, paper_reviewer_assignments, paper_reviews, reviewer_profiles, reviewer_expertise, reviewer_conflicts, camera_ready_submissions, copyright_forms |
| Publication | proceedings, publication_volumes, publication_sections, published_papers, publication_files, publication_metadata |
| Certificates | certificate_templates, certificate_eligibility_rules, certificates, certificate_signatories, certificate_verification_logs |
| Notifications | email_templates, notification_queue, email_delivery_logs, announcements |
| AI & RAG | ai_provider_settings (no keys), ai_prompts, ai_usage_logs, conference_knowledge_documents, knowledge_chunks (tsvector), ai_screening_reports, ai_reviewer_recommendations, chatbot_conversations |
| Audit | audit_logs (trigger-based row diffs), admin_activity_logs, system_events |

**Atomic identifiers:** `UPDATE conferences SET paper_seq = paper_seq + 1 … RETURNING` (row lock) produces `ARTHA2027-001`, `ARTHA2027-REG-0001`, `ARTHA2027-CERT-000001` with no gaps or duplicates under concurrency. Paper IDs are assigned at first submission, not at draft.

**Status workflow:** draft → submitted → reviewer_assigned → review_in_progress → (revision_required → revised_submitted → re_review) → accepted / conditionally_accepted / rejected → camera_ready_pending → camera_ready_submitted → publication_verification → publication_ready → published; withdrawn at any point before publication. Every change is written to `paper_status_history`; decisions to `paper_decisions` (override of reviewer majority requires justification, enforced by a CHECK constraint).

## 4. Role & access model

| Role | Scope | Can | Cannot |
|---|---|---|---|
| super_admin | platform | everything, create conferences, assign any role | — |
| conference_admin | one conference | all content, registrations, payments, review assignment, decisions, certificates, email, AI settings | other conferences |
| editor (publication team) | one conference | view papers, camera-ready verification, publish, proceedings | decisions, payments, roles |
| reviewer | assigned papers | read assigned manuscript, submit own review, declare COI, AI assist | see authors (double-blind), other reviewers' comments, decisions |
| author / participant | own records | profile, register, pay, submit/revise/withdraw, camera-ready, copyright, receipts, letters, own certificates | other users' data, status changes outside RPCs |
| anonymous | public | published pages, published proceedings, certificate verification (minimal fields) | anything else |

Storage: manuscripts, revisions, camera-ready, copyright, payment proofs, certificates, proceedings and AI documents live in **private** buckets; downloads use short-lived signed URLs created with the requester's own session (so storage RLS decides). Speaker images, conference assets and profile photos are public buckets.

## 5. AI design

- Provider abstraction (`lib/ai/llm.ts`): OpenAI, Gemini, Ollama; per-conference override in `ai_provider_settings`; usage, latency and errors logged to `ai_usage_logs`.
- **Guardrails:** content drafts need human approval before publishing; screening is advisory and never changes status; metadata extraction is shown for comparison, not saved as authoritative; review assistance is labelled and disclosed on the review; reviewer suggestions require manual assignment; prompts forbid inventing dates, fees, references or indexing claims.
- **Chatbot (RAG):** context = live structured facts (dates, fees, tracks, speakers, guests) + top-k approved knowledge chunks (full-text search). Personal questions ("is my paper accepted?") bypass the LLM and are answered from the database for the signed-in user only.

## 6. Development plan & phase status

| Phase | Scope | Status in this codebase |
|---|---|---|
| 1 | Setup, Supabase, auth, roles, conference creation, dynamic website | Implemented |
| 2 | Registration, categories, fees (early-bird), payments (manual + Razorpay), participant dashboard | Implemented (Stripe not wired) |
| 3 | Paper submission, multiple authors/affiliations, uploads, versions, tracking | Implemented |
| 4 | Reviewer dashboard, assignment, configurable review forms, COI, decisions, notifications | Implemented |
| 5 | Camera-ready, copyright, publication workflow, proceedings page, BibTeX/APA | Implemented (no Crossref deposit XML) |
| 6 | Certificate templates, eligibility rules, PDF+QR, bulk + ZIP, revoke/reissue, verification | Implemented |
| 7 | Agenda, rooms, sessions, paper scheduling, attendance (desk/QR/import/correction), ICS/PDF/Excel | Implemented |
| 8 | LLM integration, RAG chatbot, screening, metadata extraction, reviewer recommendation, review assist | Implemented |
| 9 | Analytics, email automation + cron, audit, tests, deployment docs | Implemented; live-environment security scan pending |

Recommended next steps: staging deployment and run `docs/TEST_CASES.md`; generate typed DB definitions (`npm run db:types`); add Playwright E2E tests on staging; run a DAST scan (e.g. OWASP ZAP/HawkScan) against staging; Stripe adapter if international card payments are needed.
