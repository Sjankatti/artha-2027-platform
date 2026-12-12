-- =====================================================================
-- 0002 Functions: role helpers, atomic IDs, workflow RPCs, audit
-- =====================================================================

-- ---------------------------------------------------------------------
-- Auto-create profile on sign-up
-- ---------------------------------------------------------------------
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
after insert on auth.users for each row execute function handle_new_user();

-- ---------------------------------------------------------------------
-- Role helpers (SECURITY DEFINER so RLS policies can call them without recursion)
-- ---------------------------------------------------------------------
create or replace function is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_roles where user_id = auth.uid() and role = 'super_admin' and conference_id is null);
$$;

create or replace function has_conf_role(conf uuid, roles app_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super_admin() or exists (
    select 1 from user_roles
    where user_id = auth.uid() and conference_id = conf and role = any(roles)
  );
$$;

create or replace function is_conf_admin(conf uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select has_conf_role(conf, array['conference_admin']::app_role[]);
$$;

create or replace function is_conf_staff(conf uuid) returns boolean   -- admin or editorial team
language sql stable security definer set search_path = public as $$
  select has_conf_role(conf, array['conference_admin','editor']::app_role[]);
$$;

create or replace function is_paper_author(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from papers where id = p and submitter_id = auth.uid())
      or exists (select 1 from paper_authors pa
                 join profiles pr on pr.id = auth.uid()
                 where pa.paper_id = p and (pa.user_id = auth.uid() or pa.email = pr.email));
$$;

create or replace function is_assigned_reviewer(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from paper_reviewer_assignments
                 where paper_id = p and reviewer_id = auth.uid()
                   and status in ('invited','accepted','in_progress','completed'));
$$;

create or replace function conference_is_public(conf uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from conferences where id = conf and is_public and status = 'active');
$$;

-- ---------------------------------------------------------------------
-- Atomic code generators (row-level lock via UPDATE ... RETURNING)
-- ---------------------------------------------------------------------
create or replace function next_paper_code(conf uuid) returns text
language plpgsql security definer set search_path = public as $$
declare n int; prefix text;
begin
  update conferences set paper_seq = paper_seq + 1 where id = conf
  returning paper_seq, paper_code_prefix into n, prefix;
  if n is null then raise exception 'Conference not found'; end if;
  return prefix || '-' || lpad(n::text, 3, '0');
end $$;

create or replace function next_registration_code(conf uuid) returns text
language plpgsql security definer set search_path = public as $$
declare n int; prefix text;
begin
  update conferences set registration_seq = registration_seq + 1 where id = conf
  returning registration_seq, paper_code_prefix into n, prefix;
  return prefix || '-REG-' || lpad(n::text, 4, '0');
end $$;

create or replace function next_certificate_serial(conf uuid) returns text
language plpgsql security definer set search_path = public as $$
declare n int; prefix text;
begin
  update conferences set certificate_seq = certificate_seq + 1 where id = conf
  returning certificate_seq, paper_code_prefix into n, prefix;
  return prefix || '-CERT-' || lpad(n::text, 6, '0');
end $$;

-- Registration code on insert
create or replace function trg_registration_code() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.registration_code is null then
    new.registration_code := next_registration_code(new.conference_id);
  end if;
  return new;
end $$;
create trigger registrations_code before insert on registrations
for each row execute function trg_registration_code();

-- ---------------------------------------------------------------------
-- Paper status history + guarded transitions
-- ---------------------------------------------------------------------
create or replace function trg_paper_status_history() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into paper_status_history (paper_id, conference_id, from_status, to_status, changed_by)
    values (new.id, new.conference_id, case when tg_op='UPDATE' then old.status end, new.status, auth.uid());
  end if;
  return new;
end $$;
create trigger papers_status_history after insert or update of status on papers
for each row execute function trg_paper_status_history();

-- Authors may only edit their papers while in draft/revision states; status changes go via RPCs.
create or replace function trg_paper_author_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_conf_staff(old.conference_id) then return new; end if;
  if current_setting('app.workflow_rpc', true) = 'on' then return new; end if;
  if new.status is distinct from old.status then
    raise exception 'Status changes must go through workflow functions';
  end if;
  if new.paper_code is distinct from old.paper_code or new.reviews_released is distinct from old.reviews_released then
    raise exception 'Protected field';
  end if;
  if old.status not in ('draft','submitted','revision_required') then
    raise exception 'Paper is locked for editing in status %', old.status;
  end if;
  return new;
end $$;
create trigger papers_author_guard before update on papers
for each row execute function trg_paper_author_guard();

-- Submit (or resubmit) a paper. Assigns paper code atomically on first submission.
create or replace function submit_paper(p_paper uuid) returns papers
language plpgsql security definer set search_path = public as $$
declare pr papers; deadline timestamptz; open_flag boolean; n_authors int; n_files int;
begin
  select * into pr from papers where id = p_paper for update;
  if pr.id is null then raise exception 'Paper not found'; end if;
  if pr.submitter_id <> auth.uid() then raise exception 'Only the submitting author can submit'; end if;
  if pr.status not in ('draft','revision_required') then raise exception 'Paper cannot be submitted from status %', pr.status; end if;
  if not pr.originality_declared or not pr.copyright_declared then raise exception 'Declarations are required'; end if;

  select submission_open into open_flag from conference_settings where conference_id = pr.conference_id;
  select date_value into deadline from conference_dates
   where conference_id = pr.conference_id
     and date_key = case when pr.status = 'revision_required' then 'revision_deadline' else 'submission_deadline' end;
  if pr.status = 'draft' and (coalesce(open_flag, true) = false or (deadline is not null and now() > deadline)) then
    raise exception 'Submission window is closed';
  end if;

  select count(*) into n_authors from paper_authors where paper_id = p_paper;
  if n_authors = 0 then raise exception 'At least one author is required'; end if;
  if not exists (select 1 from paper_authors where paper_id = p_paper and is_corresponding) then
    raise exception 'A corresponding author is required';
  end if;
  select count(*) into n_files from paper_files where paper_id = p_paper and file_role = 'manuscript'
    and version_id = (select id from paper_versions where paper_id = p_paper order by version_number desc limit 1);
  if n_files = 0 then raise exception 'Upload a manuscript for the current version first'; end if;

  perform set_config('app.workflow_rpc', 'on', true);
  update papers set
    paper_code = coalesce(paper_code, next_paper_code(conference_id)),
    status = case when status = 'revision_required' then 'revised_submitted'::paper_status else 'submitted'::paper_status end,
    submitted_at = coalesce(submitted_at, now())
  where id = p_paper returning * into pr;
  perform set_config('app.workflow_rpc', 'off', true);

  insert into notification_queue (conference_id, template_key, to_email, to_name, subject, body_html, variables, created_by)
  select pr.conference_id, 'submission_confirmation', p.email, p.full_name,
         'Submission received: ' || pr.paper_code,
         '', jsonb_build_object('paper_id', pr.paper_code, 'paper_title', pr.title, 'participant_name', p.full_name),
         auth.uid()
  from profiles p where p.id = auth.uid();
  return pr;
end $$;

-- Create a new version (for initial upload or revision) and return its id
create or replace function create_paper_version(p_paper uuid, p_kind text default 'submission', p_response text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare pr papers; v_id uuid; next_v int;
begin
  select * into pr from papers where id = p_paper for update;
  if not (pr.submitter_id = auth.uid() or is_conf_staff(pr.conference_id)) then raise exception 'Not allowed'; end if;
  next_v := pr.current_version + 1;
  insert into paper_versions (paper_id, conference_id, version_number, kind, response_to_reviewers, created_by)
  values (p_paper, pr.conference_id, next_v, p_kind, p_response, auth.uid()) returning id into v_id;
  perform set_config('app.workflow_rpc', 'on', true);
  update papers set current_version = next_v where id = p_paper;
  perform set_config('app.workflow_rpc', 'off', true);
  return v_id;
end $$;

create or replace function withdraw_paper(p_paper uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from papers where id = p_paper and submitter_id = auth.uid()
                 and status not in ('published','withdrawn','rejected')) then
    raise exception 'Cannot withdraw';
  end if;
  perform set_config('app.workflow_rpc', 'on', true);
  update papers set status = 'withdrawn' where id = p_paper;
  update paper_status_history set note = p_reason
   where id = (select id from paper_status_history where paper_id = p_paper order by created_at desc limit 1);
end $$;

-- Admin: assign reviewer (checks conflicts)
create or replace function assign_reviewer(p_paper uuid, p_reviewer uuid, p_due timestamptz, p_round int default 1, p_ai boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare pr papers; a_id uuid;
begin
  select * into pr from papers where id = p_paper;
  if not is_conf_admin(pr.conference_id) then raise exception 'Admins only'; end if;
  if exists (select 1 from reviewer_conflicts where paper_id = p_paper and reviewer_id = p_reviewer) then
    raise exception 'Reviewer has a declared conflict of interest with this paper';
  end if;
  if exists (select 1 from papers p join profiles r on r.id = p_reviewer
             where p.id = p_paper and (p.submitter_id = p_reviewer
               or exists (select 1 from paper_authors pa where pa.paper_id = p.id and pa.email = r.email))) then
    raise exception 'Reviewer is an author of this paper';
  end if;
  insert into paper_reviewer_assignments (conference_id, paper_id, reviewer_id, round, due_at, assigned_by, ai_recommended)
  values (pr.conference_id, p_paper, p_reviewer, p_round, p_due, auth.uid(), p_ai)
  on conflict (paper_id, reviewer_id, round) do update set status = 'invited', due_at = excluded.due_at
  returning id into a_id;
  insert into user_roles (user_id, conference_id, role, granted_by)
  values (p_reviewer, pr.conference_id, 'reviewer', auth.uid()) on conflict do nothing;
  perform set_config('app.workflow_rpc', 'on', true);
  update papers set status = 'reviewer_assigned'
   where id = p_paper and status in ('submitted','initial_screening','under_review','revised_submitted');
  insert into notification_queue (conference_id, template_key, to_email, to_name, subject, body_html, variables, created_by)
  select pr.conference_id, 'reviewer_assignment', r.email, r.full_name, 'Review invitation: ' || pr.paper_code, '',
         jsonb_build_object('participant_name', r.full_name, 'paper_id', pr.paper_code, 'paper_title', pr.title,
                            'due_date', to_char(p_due, 'DD Mon YYYY')), auth.uid()
  from profiles r where r.id = p_reviewer;
  return a_id;
end $$;

-- Reviewer: submit review
create or replace function submit_review(p_assignment uuid, p_scores jsonb, p_overall numeric,
  p_rec review_recommendation, p_to_author text, p_confidential text, p_used_ai boolean)
returns void language plpgsql security definer set search_path = public as $$
declare a paper_reviewer_assignments;
begin
  select * into a from paper_reviewer_assignments where id = p_assignment;
  if a.reviewer_id <> auth.uid() then raise exception 'Not your assignment'; end if;
  if a.status in ('declined','withdrawn') then raise exception 'Assignment inactive'; end if;
  insert into paper_reviews (assignment_id, conference_id, paper_id, reviewer_id, scores, overall_score, recommendation,
     comments_to_author, confidential_comments, used_ai_assistance, is_submitted, submitted_at)
  values (a.id, a.conference_id, a.paper_id, a.reviewer_id, p_scores, p_overall, p_rec, p_to_author, p_confidential, p_used_ai, true, now())
  on conflict (assignment_id) do update set scores = excluded.scores, overall_score = excluded.overall_score,
     recommendation = excluded.recommendation, comments_to_author = excluded.comments_to_author,
     confidential_comments = excluded.confidential_comments, used_ai_assistance = excluded.used_ai_assistance,
     is_submitted = true, submitted_at = now();
  update paper_reviewer_assignments set status = 'completed' where id = a.id;
  perform set_config('app.workflow_rpc', 'on', true);
  update papers set status = 'review_in_progress' where id = a.paper_id and status = 'reviewer_assigned';
end $$;

-- Admin: final decision (reviewers cannot call this)
create or replace function decide_paper(p_paper uuid, p_decision paper_status, p_justification text,
  p_release_reviews boolean default true) returns uuid
language plpgsql security definer set search_path = public as $$
declare pr papers; d_id uuid; majority review_recommendation; overrides boolean := false; tmpl text;
begin
  select * into pr from papers where id = p_paper for update;
  if not is_conf_admin(pr.conference_id) then raise exception 'Admins only'; end if;
  if p_decision not in ('accepted','conditionally_accepted','rejected','revision_required') then
    raise exception 'Invalid decision';
  end if;
  select recommendation into majority from paper_reviews where paper_id = p_paper and is_submitted
   group by recommendation order by count(*) desc limit 1;
  if majority is not null then
    overrides := (p_decision = 'accepted' and majority in ('reject','major_revision'))
              or (p_decision = 'rejected' and majority in ('accept','minor_revision'));
  end if;
  insert into paper_decisions (conference_id, paper_id, round, decision, overrides_reviewers, justification, decided_by)
  values (pr.conference_id, p_paper, coalesce((select max(round) from paper_reviewer_assignments where paper_id = p_paper),1),
          p_decision, overrides, p_justification, auth.uid()) returning id into d_id;
  perform set_config('app.workflow_rpc', 'on', true);
  update papers set status = case when p_decision = 'accepted' then 'camera_ready_pending'::paper_status else p_decision end,
                    decided_at = now(), reviews_released = p_release_reviews
   where id = p_paper;
  if p_decision = 'accepted' then
    insert into camera_ready_submissions (conference_id, paper_id) values (pr.conference_id, p_paper) on conflict do nothing;
  end if;
  tmpl := case p_decision when 'accepted' then 'acceptance_notification' when 'rejected' then 'rejection_notification'
          when 'revision_required' then 'revision_required' else 'acceptance_notification' end;
  insert into notification_queue (conference_id, template_key, to_email, to_name, subject, body_html, variables, created_by)
  select pr.conference_id, tmpl, pa.email, pa.full_name, 'Decision on ' || pr.paper_code, '',
         jsonb_build_object('participant_name', pa.full_name, 'paper_id', pr.paper_code, 'paper_title', pr.title,
                            'acceptance_status', replace(p_decision::text,'_',' ')), auth.uid()
  from paper_authors pa where pa.paper_id = p_paper and pa.is_corresponding;
  insert into admin_activity_logs (conference_id, actor_id, action, target_type, target_id, details)
  values (pr.conference_id, auth.uid(), 'paper_decision', 'paper', p_paper::text,
          jsonb_build_object('decision', p_decision, 'overrides', overrides, 'justification', p_justification));
  return d_id;
end $$;

-- Admin/editor: move publication workflow forward
create or replace function set_paper_status(p_paper uuid, p_status paper_status, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare conf uuid;
begin
  select conference_id into conf from papers where id = p_paper;
  if not is_conf_staff(conf) then raise exception 'Staff only'; end if;
  perform set_config('app.workflow_rpc', 'on', true);
  update papers set status = p_status where id = p_paper;
  update paper_status_history set note = p_note
   where id = (select id from paper_status_history where paper_id = p_paper order by created_at desc limit 1);
  insert into admin_activity_logs (conference_id, actor_id, action, target_type, target_id, details)
  values (conf, auth.uid(), 'paper_status', 'paper', p_paper::text, jsonb_build_object('status', p_status, 'note', p_note));
end $$;

-- Authors: reviews released to them (no confidential comments, no reviewer identity)
create or replace function get_author_reviews(p_paper uuid)
returns table (reviewer_label text, scores jsonb, overall_score numeric, recommendation review_recommendation, comments_to_author text, submitted_at timestamptz)
language sql stable security definer set search_path = public as $$
  select 'Reviewer ' || row_number() over (order by r.submitted_at), r.scores, r.overall_score, r.recommendation,
         r.comments_to_author, r.submitted_at
  from paper_reviews r join papers p on p.id = r.paper_id
  where r.paper_id = p_paper and r.is_submitted and p.reviews_released and is_paper_author(p_paper);
$$;

-- Camera-ready submit by author
create or replace function submit_camera_ready(p_paper uuid, p_title text, p_abstract text, p_keywords text[],
  p_authors jsonb, p_funding text, p_consent boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from papers where id = p_paper and submitter_id = auth.uid()
                 and status in ('camera_ready_pending','conditionally_accepted')) then
    raise exception 'Camera-ready not open for this paper';
  end if;
  if not p_consent then raise exception 'Publication consent is required'; end if;
  update camera_ready_submissions set final_title = p_title, final_abstract = p_abstract, final_keywords = p_keywords,
    final_authors = p_authors, funding_declaration = p_funding, publication_consent = p_consent,
    status = case when exists (select 1 from copyright_forms where paper_id = p_paper) then 'camera_ready_received' else 'copyright_pending' end,
    submitted_at = now()
  where paper_id = p_paper;
  perform set_config('app.workflow_rpc', 'on', true);
  update papers set status = 'camera_ready_submitted' where id = p_paper;
end $$;

-- ---------------------------------------------------------------------
-- Certificates: eligibility + public verification
-- ---------------------------------------------------------------------
create or replace function check_certificate_eligibility(p_reg uuid, p_type certificate_type, p_paper uuid default null)
returns table (eligible boolean, reasons text[])
language plpgsql stable security definer set search_path = public as $$
declare r registrations; rule certificate_eligibility_rules; why text[] := '{}';
begin
  select * into r from registrations where id = p_reg;
  if r.id is null then return query select false, array['Registration not found']; return; end if;
  if not (r.user_id = auth.uid() or is_conf_admin(r.conference_id)) then raise exception 'Not allowed'; end if;
  select * into rule from certificate_eligibility_rules where conference_id = r.conference_id and cert_type = p_type;
  if rule.id is null then rule.require_registration_confirmed := true; rule.require_payment_verified := true; rule.require_attendance := true; end if;
  if rule.require_registration_confirmed and r.status <> 'confirmed' then why := why || 'Registration not confirmed'; end if;
  if rule.require_payment_verified and r.payment_status not in ('verified','waived') then why := why || 'Payment not verified'; end if;
  if rule.require_attendance and not exists (select 1 from attendance_records where registration_id = p_reg and is_present) then
    why := why || 'Attendance not verified'; end if;
  if (rule.require_paper_accepted or rule.require_presentation_done) and (p_paper is null or not exists (
      select 1 from papers where id = p_paper and status in ('accepted','camera_ready_pending','camera_ready_submitted','publication_verification','publication_ready','published'))) then
    why := why || 'Paper not accepted'; end if;
  if rule.require_presentation_done and (p_paper is null or not exists (
      select 1 from attendance_records ar join session_papers sp on sp.session_id = ar.session_id
      where ar.registration_id = p_reg and sp.paper_id = p_paper and sp.presented)) then
    why := why || 'Presentation not recorded'; end if;
  if rule.require_review_completed and not exists (
      select 1 from paper_reviewer_assignments where reviewer_id = r.user_id and conference_id = r.conference_id and status = 'completed') then
    why := why || 'No completed review'; end if;
  return query select cardinality(why) = 0, why;
end $$;

create or replace function verify_certificate(p_value text)
returns table (serial_number text, recipient_name text, cert_type certificate_type, conference_title text,
               conference_acronym text, issued_at timestamptz, status certificate_status, paper_code text)
language plpgsql security definer set search_path = public as $$
declare c certificates; found_flag boolean;
begin
  select * into c from certificates where certificates.serial_number = p_value or verification_token = p_value limit 1;
  found_flag := c.id is not null;
  insert into certificate_verification_logs (certificate_id, queried_value, found) values (c.id, left(p_value, 64), found_flag);
  if not found_flag then return; end if;
  return query select c.serial_number, c.recipient_name, c.cert_type, cf.title, cf.acronym, c.issued_at, c.status, p.paper_code
    from conferences cf left join papers p on p.id = c.paper_id where cf.id = c.conference_id;
end $$;

-- ---------------------------------------------------------------------
-- Dashboard statistics
-- ---------------------------------------------------------------------
create or replace function conference_stats(conf uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if not is_conf_staff(conf) then raise exception 'Staff only'; end if;
  select jsonb_build_object(
    'registrations', (select count(*) from registrations where conference_id = conf and status <> 'cancelled'),
    'authors', (select count(distinct email) from paper_authors where conference_id = conf),
    'participants', (select count(*) from registrations where conference_id = conf and participant_type <> 'author'),
    'papers', (select count(*) from papers where conference_id = conf and status <> 'draft'),
    'under_review', (select count(*) from papers where conference_id = conf and status in ('under_review','reviewer_assigned','review_in_progress','re_review')),
    'awaiting_assignment', (select count(*) from papers where conference_id = conf and status in ('submitted','initial_screening','revised_submitted')),
    'accepted', (select count(*) from papers where conference_id = conf and status in ('accepted','conditionally_accepted','camera_ready_pending','camera_ready_submitted','publication_verification','publication_ready','published')),
    'rejected', (select count(*) from papers where conference_id = conf and status = 'rejected'),
    'revision_pending', (select count(*) from papers where conference_id = conf and status = 'revision_required'),
    'camera_ready_pending', (select count(*) from papers where conference_id = conf and status = 'camera_ready_pending'),
    'published', (select count(*) from papers where conference_id = conf and status = 'published'),
    'payments_received', (select coalesce(sum(amount),0) from registration_payments where conference_id = conf and status = 'verified'),
    'payments_pending', (select count(*) from registrations where conference_id = conf and payment_status in ('pending','submitted')),
    'certificates', (select count(*) from certificates where conference_id = conf and status <> 'revoked'),
    'reviewers_active', (select count(distinct reviewer_id) from paper_reviewer_assignments where conference_id = conf and status in ('accepted','in_progress','invited')),
    'review_completion', (select round(100.0 * count(*) filter (where status='completed') / nullif(count(*),0), 1) from paper_reviewer_assignments where conference_id = conf),
    'by_track', (select coalesce(jsonb_agg(jsonb_build_object('track', t.title, 'count', c)),'[]') from (
        select ct.title, count(p.id) c from conference_tracks ct left join papers p on p.track_id = ct.id and p.status <> 'draft'
        where ct.conference_id = conf group by ct.title, ct.display_order order by ct.display_order) t(title, c)),
    'by_category', (select coalesce(jsonb_agg(jsonb_build_object('category', n, 'count', c)),'[]') from (
        select rc.name, count(r.id) from registration_categories rc left join registrations r on r.category_id = rc.id
        where rc.conference_id = conf group by rc.name) x(n, c)),
    'by_country', (select coalesce(jsonb_agg(jsonb_build_object('country', k, 'count', c)),'[]') from (
        select coalesce(country,'Unknown'), count(*) from registrations where conference_id = conf group by 1 order by 2 desc limit 15) x(k, c)),
    'daily_registrations', (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'count', c) order by d),'[]') from (
        select created_at::date, count(*) from registrations where conference_id = conf and created_at > now() - interval '60 days' group by 1) x(d, c)),
    'attendance', (select count(distinct registration_id) from attendance_records where conference_id = conf and is_present)
  ) into out;
  return out;
end $$;

-- ---------------------------------------------------------------------
-- RAG retrieval (full-text; swap for pgvector if desired)
-- ---------------------------------------------------------------------
create or replace function search_knowledge(conf uuid, q text, k int default 6)
returns table (content text, title text, rank real)
language sql stable security definer set search_path = public as $$
  select kc.content, d.title, ts_rank(kc.tsv, websearch_to_tsquery('english', q)) as rank
  from knowledge_chunks kc join conference_knowledge_documents d on d.id = kc.document_id
  where kc.conference_id = conf and d.is_approved
    and kc.tsv @@ websearch_to_tsquery('english', q)
  order by rank desc limit k;
$$;

-- ---------------------------------------------------------------------
-- Generic audit trigger
-- ---------------------------------------------------------------------
create or replace function trg_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare conf uuid; rec jsonb;
begin
  rec := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  conf := nullif(rec->>'conference_id','')::uuid;
  insert into audit_logs (conference_id, actor_id, table_name, record_id, action, old_data, new_data)
  values (conf, auth.uid(), tg_table_name, rec->>'id', tg_op,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['conferences','papers','paper_decisions','paper_reviewer_assignments','registrations',
    'registration_payments','certificates','published_papers','user_roles','conference_dates','camera_ready_submissions']
  loop
    execute format('create trigger trg_audit_%1$s after insert or update or delete on %1$s for each row execute function trg_audit()', t);
  end loop;
end $$;
