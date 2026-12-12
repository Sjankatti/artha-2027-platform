# Acceptance test checklist (run on staging)

Create four accounts: **SA** (super admin), **CA** (conference admin), **AU** (author), **RV** (reviewer), plus **AU2** (second author, unrelated).

## Public website
- [ ] `/` redirects to `/c/artha-2027`; DSU logo, "AI First University", hero, countdown, dates, tracks render; dark mode toggles.
- [ ] CA edits title, dates, a speaker (with photo) and a page in Admin → changes appear on the public site immediately.
- [ ] Change `submission_deadline` to the past → "Submit Paper" button becomes "Call for Papers"; `/dashboard/submit` says closed.
- [ ] AI content assistant generates a draft; status becomes *pending approval*; page appears publicly only after setting *Published*.

## Registration & payment
- [ ] AU registers as "Indian Faculty Author" before early-bird deadline → fee shows early-bird amount (try to tamper the fee in devtools → DB recomputes it).
- [ ] Manual payment with UTR + proof → CA verifies → registration *confirmed*, confirmation email queued/sent, receipt PDF shows payment and QR.
- [ ] (If Razorpay test keys) online payment confirms automatically; webhook replay is idempotent.
- [ ] AU2 cannot see AU's registration (open `/api/registrations/<AU reg id>/receipt` as AU2 → 404).

## Submission
- [ ] AU creates draft with 3 authors, reorders them, marks corresponding author; uploads PDF; submits → receives `ARTHA2027-00n` and email; receipt PDF downloads.
- [ ] Submit without PDF → blocked with a clear message. Non-PDF manuscript → rejected.
- [ ] Two authors submitting simultaneously never receive the same Paper ID.
- [ ] AU can edit until the deadline; after a decision the paper is locked.

## Review
- [ ] CA grants RV the reviewer role with keywords; "AI reviewer suggestions" lists RV; CA assigns RV with a due date → invitation email.
- [ ] Assigning AU as reviewer of own paper → refused. RV declares COI on another paper → excluded from that paper's list.
- [ ] RV sees only assigned papers, sees no author names, downloads manuscript, submits scores/recommendation/confidential comments.
- [ ] RV cannot call decide (no UI; RPC returns "Admins only").
- [ ] CA records *Accept* against a *Reject* majority without justification → blocked; with justification → saved as override in audit log.
- [ ] AU sees released reviews labelled "Reviewer 1/2" without confidential comments.
- [ ] *Revision required* → AU starts revision with response → uploads revised PDF → submits → status *Revised paper submitted*.

## Camera-ready & publication
- [ ] AU downloads acceptance letter; uploads camera-ready PDF, source, copyright form; submits with consent.
- [ ] Editor tries to publish before verification → blocked; verifies files/metadata/copyright → publishes with DOI and pages.
- [ ] Proceedings page shows paper, BibTeX and APA work; no indexing claim appears unless typed by admin.

## Agenda, attendance, certificates
- [ ] Create rooms and sessions; schedule the paper; ICS and PDF agenda download; public agenda updates.
- [ ] Check-in desk accepts the registration ID from the receipt QR; duplicate check-in is reported; correction works.
- [ ] Mark the paper *presented*; generate *Participation* and *Paper presentation* certificates → only eligible recipients get them; ZIP downloads.
- [ ] Scan the certificate QR → verification page shows *Valid*; revoke → shows *Revoked*; reissue → new number, old revoked.

## Email, AI, analytics, audit
- [ ] Bulk email preview lists recipients; send queues and delivers; failures appear in the log with errors.
- [ ] Chatbot answers dates/fees from DB; "Is my paper accepted?" signed out → asks to sign in; signed in → database answer.
- [ ] Analytics cards and charts match counts; CSV and Excel exports open correctly in Excel (no formula injection).
- [ ] Audit log shows decisions, payment verifications, role grants, and data diffs.

## Security
- [ ] As anon, REST calls to `papers`, `registrations`, `paper_reviews` return empty.
- [ ] Service-role key absent from the browser bundle (`grep -r service_role .next/static` → nothing).
- [ ] Run a DAST scan (HawkScan/ZAP) against staging.
