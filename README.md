# ARTHA Conference Platform
### Dayananda Sagar University · AI First University

A full-stack, multi-conference platform for academic conferences: dynamic website builder, registration and payments, paper submission, double-blind peer review, decisions, camera-ready and proceedings, certificates with QR verification, attendance, email automation, analytics, and AI (OpenAI / Gemini / Ollama) for content, screening, reviewer matching, review assistance and a RAG chatbot.

Seeded for **ARTHA 2027: International Conference on Economics, Innovation and Sustainable Global Growth**, but every conference is configured entirely from the admin dashboard.

**Stack:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS · shadcn-style UI · Lucide · Supabase (Postgres, Auth, Storage, RLS) · pdf-lib · QR codes · Recharts.

---

## 1. Quick start (local)

```bash
npm install
cp .env.example .env.local        # fill in Supabase keys (section 2)
npm run dev                        # http://localhost:3000  →  redirects to /c/artha-2027
```

## 2. Supabase setup

1. Create a project at supabase.com (region: Mumbai `ap-south-1` recommended).
2. **Run the migrations in order** (SQL editor, or `supabase link` + `npm run db:push`):
   `supabase/migrations/0001_core_schema.sql` → `0002_functions.sql` → `0003_rls_policies.sql` → `0004_storage.sql` → `0005_certificates_publication.sql`
3. Run `supabase/seed.sql` (ARTHA 2027 tracks, dates, fees, pages, email templates, certificate template). **Seed dates, fees and speaker entries are samples — edit them in Admin before launch.**
4. Copy keys into `.env.local`: Project URL, `anon` key, `service_role` key (server only).
5. Auth → URL configuration: Site URL = your domain; add `https://your-domain/auth/callback` to Redirect URLs. Keep "Confirm email" ON.
6. Optional: Auth → Providers → Google; then set `NEXT_PUBLIC_ENABLE_GOOGLE_LOGIN=true`. Institutional SSO uses Supabase SAML (Pro plan).

## 3. Create the first administrator

1. Sign up on the website with your DSU email and verify it.
2. Edit the email in `supabase/scripts/create_super_admin.sql` and run it in the SQL editor.
3. Open `/admin`. From there you can create conferences and grant `conference_admin`, `editor` (publication team) and `reviewer` roles by email — unknown emails receive an invitation automatically.

## 4. DSU logo

`public/brand/dsu-logo.svg` is a **placeholder emblem**. Either replace that file with the official logo (same filename), or upload the official PNG in **Admin → Conference settings → Institution logo** — the uploaded PNG is also used on certificates, receipts and letters (PDFs cannot embed SVG, so a PNG is recommended).

## 5. Environment variables

See `.env.example`. Secrets (`SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_*`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `RESEND_API_KEY`, `SMTP_*`, `CRON_SECRET`) are read **only on the server** and never stored in the database or sent to the browser.

| Feature | Variables | Without them |
|---|---|---|
| Email | `EMAIL_PROVIDER=resend\|smtp\|console`, `RESEND_API_KEY` or `SMTP_*`, `EMAIL_FROM` | Emails are logged to the server console |
| Payments | `PAYMENT_PROVIDER=razorpay`, `RAZORPAY_KEY_ID/SECRET/WEBHOOK_SECRET` | Manual bank/UPI payment with proof upload and admin verification |
| AI | `AI_DEFAULT_PROVIDER`, `OPENAI_API_KEY` / `GEMINI_API_KEY` / `OLLAMA_BASE_URL` | AI buttons return a clear "not configured" message; reviewer matching falls back to keyword similarity |
| Cron | `CRON_SECRET` | Use "Process queue now" in Admin → Email |

## 6. Deployment (Vercel)

1. Push to GitHub → import in Vercel → add all env vars → deploy.
2. `vercel.json` schedules `/api/notifications/process` every 10 minutes (review reminders + email queue). On other hosts call it with `Authorization: Bearer $CRON_SECRET`.
3. Razorpay dashboard → Webhooks → `https://your-domain/api/payments/razorpay/webhook`, event `payment.captured`.
4. Point your domain; update Supabase Site URL/redirects; set `NEXT_PUBLIC_SITE_URL`.

## 7. Tests

```bash
npm run typecheck      # TypeScript
npm test               # unit tests: templating/escaping, CSV injection guard, CSV import, PDF certificate + letter rendering
npm run build          # production build
psql "$DISPOSABLE_DB_URL" -f supabase/tests/workflow_test.sql   # end-to-end DB workflow + RLS tests (see supabase/tests/README.md)
```

## 8. Documentation

- `docs/ARCHITECTURE.md` — architecture, folder structure, data model, security model, development plan & phase status
- `docs/API.md` — route handlers, server actions and database RPCs
- `docs/TEST_CASES.md` — manual acceptance test checklist per role

## 9. Known limitations (honest status)

- Verified: TypeScript, production build, unit tests, and the full SQL workflow/RLS test suite on PostgreSQL 16 (with Supabase `auth`/`storage` stubbed). **Not yet exercised against a live Supabase project** — do a staging run with the checklist in `docs/TEST_CASES.md` before going live.
- Stripe is not wired (Razorpay + manual payments are). The payment layer is isolated in `src/lib/payments.ts` for adding Stripe.
- ORCID is captured and format-validated, not OAuth-verified. Crossref: metadata export (Excel/CSV) is provided; automated DOI deposit XML is not.
- RAG uses PostgreSQL full-text search over approved documents (provider-agnostic). Swap in pgvector embeddings in `search_knowledge()` if desired.
- The chat rate limiter is in-memory per instance; use Redis/Upstash for multi-region deployments.
- Never state Scopus/Web of Science indexing on the website unless confirmed in writing by the publisher.
