# API reference

All routes are same-origin and use the Supabase session cookie. "Staff" = conference admin/editor (or super admin); "Admin" = conference admin. Errors return `{ "error": string }` with an appropriate HTTP status.

## Route handlers (`src/app/api`)

| Method & path | Who | Purpose |
|---|---|---|
| POST `/api/chat` `{conferenceId, message, history?}` | anyone (rate-limited 20/min/IP) | RAG chatbot. Personal questions answered from DB for signed-in user |
| POST `/api/ai/content` `{conferenceId, instruction, pageKey}` | Admin | Draft website content (Markdown) for approval |
| POST `/api/ai/screen` `{paperId}` | Staff | Advisory initial screening → `ai_screening_reports` |
| POST `/api/ai/metadata` `{paperId}` | Submitter or Staff | Extract metadata from PDF (not auto-saved) |
| POST `/api/ai/recommend-reviewers` `{paperId}` | Admin | Keyword similarity + optional LLM re-rank, excludes conflicts/authors/overloaded |
| POST `/api/ai/review-assist` `{assignmentId}` | Assigned reviewer | Summary, objectives, contributions, gaps, questions |
| POST `/api/certificates/generate` `{conferenceId, templateId, email}` | Admin | Bulk issue to eligible recipients; skips existing |
| GET `/api/certificates/:id/download` | Recipient or Admin | PDF |
| POST `/api/certificates/:id/reissue` | Admin | Revoke + reissue with current name |
| GET `/api/certificates/preview?template=` | Admin | Sample-data PDF |
| GET `/api/certificates/zip?conference=` | Admin | ZIP of all valid certificates |
| GET `/api/papers/:id/receipt` · `/acceptance-letter` · `/publication-letter` | Author or Staff | Letterhead PDFs |
| GET `/api/registrations/:id/receipt` | Registrant or Admin | Receipt PDF with check-in QR |
| POST `/api/payments/razorpay/order` `{registrationId}` | Registrant | Creates order from server-computed fee |
| POST `/api/payments/razorpay/verify` | Registrant | HMAC signature check → confirms registration |
| POST `/api/payments/razorpay/webhook` | Razorpay (signed) | `payment.captured`, idempotent |
| GET/POST `/api/notifications/process` | Cron (`Bearer CRON_SECRET`) | Queue review reminders, send email queue |
| GET `/api/export/:kind?conference=&format=csv\|xlsx` | Admin (Staff for papers/accepted/publication/summary) | kinds: registrations, papers, accepted, reviews, attendance, payments, certificates, publication, agenda, summary (PDF) |
| GET `/api/agenda/ics?conference=` · `/api/agenda/pdf?conference=` | public (public sessions only via RLS) | Calendar / programme |
| GET `/api/proceedings/cite?paper=&format=bibtex\|apa` | public (published only) | Citation export |
| GET `/api/proceedings/download?paper=\|proceedings=` | public (published only) | Redirect to 5-minute signed URL |
| GET `/api/health` | public | Liveness |
| GET `/auth/callback` · POST `/auth/signout` | — | Supabase auth |

## Server actions

- `src/app/(auth)/actions.ts`: signIn, signUp, forgotPassword, resetPassword, signInWithGoogle
- `src/app/dashboard/actions.ts`: updateProfile, createRegistration, submitManualPayment, cancelRegistration, confirmAttendance, createPaperDraft, updatePaper, registerPaperFile, submitPaper, startRevision, withdrawPaper, submitCameraReady
- `src/app/reviewer/actions.ts`: respondToAssignment, declareConflict, submitReview
- `src/app/admin/actions.ts`: saveEntity/deleteEntity (17 entities), updateConference, updateSettings, createConference, grantRole/revokeRole, verifyPayment, setRegistrationStatus, importRegistrations, assignReviewer, removeAssignment, decidePaper, setPaperStatus, toggleReviewsReleased, saveProceedings, verifyCameraReady, publishPaper, saveCertificateTemplate, saveEligibilityRule, revokeCertificate, markAttendance, importAttendance, correctAttendance, addPaperToSession, markPresented, linkSpeakerToSession, sendBulkEmail, runQueueNow, saveAiSettings, reindexKnowledge

## Database RPCs (Postgres functions)

| Function | Caller | Notes |
|---|---|---|
| `submit_paper(p_paper)` | submitter | validates declarations, authors, corresponding author, manuscript for current version, deadline; assigns paper code atomically; queues email |
| `create_paper_version(p_paper, p_kind, p_response)` | submitter/staff | new version for initial upload or revision |
| `withdraw_paper(p_paper, p_reason)` | submitter | |
| `assign_reviewer(p_paper, p_reviewer, p_due, p_round, p_ai)` | admin | blocks declared COI and authors; grants reviewer role; queues invitation |
| `submit_review(...)` | assigned reviewer | upserts review, completes assignment |
| `decide_paper(p_paper, p_decision, p_justification, p_release_reviews)` | admin | computes override vs reviewer majority, logs, notifies |
| `set_paper_status(p_paper, p_status, p_note)` | staff | manual transitions, logged |
| `get_author_reviews(p_paper)` | author | anonymised, no confidential comments, only when released |
| `submit_camera_ready(...)` | submitter | requires consent |
| `publish_paper(...)` | staff | requires verified files, metadata and copyright |
| `issue_certificate(...)` | admin | atomic serial; reissue revokes the old one |
| `check_certificate_eligibility(p_reg, p_type, p_paper)` | registrant/admin | applies conference rules |
| `verify_certificate(p_value)` | public | minimal fields + verification log |
| `conference_stats(conf)` | staff | dashboard analytics JSON |
| `search_knowledge(conf, q, k)` | any | full-text RAG retrieval over approved documents |
| `queue_review_reminders(days_ahead)` | service role (cron) | |
