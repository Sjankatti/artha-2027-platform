-- =====================================================================
-- 0003 Row Level Security
-- Principle: deny by default; every table has RLS enabled.
-- Workflow state changes (submit, assign, review, decide) run through
-- SECURITY DEFINER RPCs in 0002 that perform their own authorization.
-- The service-role key (server only) bypasses RLS for background jobs.
-- =====================================================================

do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Extra helpers
-- ---------------------------------------------------------------------
create or replace function staff_can_view_user(target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super_admin() or exists (
    select 1 from user_roles ur
    where ur.user_id = auth.uid() and ur.role in ('conference_admin','editor')
      and (exists (select 1 from registrations r where r.user_id = target and r.conference_id = ur.conference_id)
        or exists (select 1 from papers p where p.submitter_id = target and p.conference_id = ur.conference_id)
        or exists (select 1 from user_roles u2 where u2.user_id = target and u2.conference_id = ur.conference_id))
  );
$$;

create or replace function owns_registration(reg uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from registrations where id = reg and user_id = auth.uid());
$$;

create or replace function paper_editable_by_author(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from papers where id = p and submitter_id = auth.uid()
                 and status in ('draft','submitted','revision_required'));
$$;

-- ---------------------------------------------------------------------
-- PROFILES & ROLES
-- ---------------------------------------------------------------------
create policy profiles_self_select on profiles for select using (id = auth.uid() or staff_can_view_user(id));
create policy profiles_self_update on profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_super on profiles for all using (is_super_admin()) with check (is_super_admin());

create policy roles_self_select on user_roles for select
  using (user_id = auth.uid() or is_super_admin() or (conference_id is not null and is_conf_admin(conference_id)));
create policy roles_conf_admin_manage on user_roles for insert
  with check (is_super_admin() or (conference_id is not null and role <> 'super_admin' and is_conf_admin(conference_id)));
create policy roles_conf_admin_delete on user_roles for delete
  using (is_super_admin() or (conference_id is not null and role <> 'super_admin' and is_conf_admin(conference_id)));

-- ---------------------------------------------------------------------
-- CONFERENCES
-- ---------------------------------------------------------------------
create policy conf_public_select on conferences for select
  using ((is_public and status = 'active') or is_conf_staff(id) or has_conf_role(id, array['reviewer','author','participant']::app_role[]));
create policy conf_super_insert on conferences for insert with check (is_super_admin());
create policy conf_admin_update on conferences for update using (is_conf_admin(id)) with check (is_conf_admin(id));
create policy conf_super_delete on conferences for delete using (is_super_admin());

create policy conf_admins_select on conference_admins for select using (is_conf_staff(conference_id));
create policy conf_admins_super on conference_admins for all using (is_super_admin()) with check (is_super_admin());

-- ---------------------------------------------------------------------
-- PUBLIC CONTENT TABLES (readable when conference is public; admin-managed)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['conference_tracks','conference_contacts','conference_committees','committee_members',
    'speakers','conference_guests','conference_rooms','conference_agenda','registration_categories','workshops',
    'conference_settings']
  loop
    execute format($f$create policy %1$s_public_select on %1$s for select
      using (conference_is_public(conference_id) or is_conf_staff(conference_id))$f$, t);
    execute format($f$create policy %1$s_admin_all on %1$s for all
      using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id))$f$, t);
  end loop;
end $$;

create policy pages_public_select on conference_pages for select
  using ((status = 'published' and conference_is_public(conference_id)) or is_conf_staff(conference_id));
create policy pages_admin_all on conference_pages for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));

create policy dates_public_select on conference_dates for select
  using ((is_public and conference_is_public(conference_id)) or is_conf_staff(conference_id));
create policy dates_admin_all on conference_dates for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));

create policy ann_public_select on conference_announcements for select
  using ((status = 'published' and conference_is_public(conference_id) and (expires_at is null or expires_at > now()))
         or is_conf_staff(conference_id));
create policy ann_admin_all on conference_announcements for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));

create policy sessions_public_select on conference_sessions for select
  using ((is_public and conference_is_public(conference_id)) or is_conf_staff(conference_id));
create policy sessions_admin_all on conference_sessions for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));

create policy session_tracks_select on session_tracks for select using (exists (
  select 1 from conference_sessions s where s.id = session_id and (s.is_public and conference_is_public(s.conference_id) or is_conf_staff(s.conference_id))));
create policy session_tracks_admin on session_tracks for all using (exists (
  select 1 from conference_sessions s where s.id = session_id and is_conf_admin(s.conference_id)))
  with check (exists (select 1 from conference_sessions s where s.id = session_id and is_conf_admin(s.conference_id)));
create policy session_speakers_select on session_speakers for select using (exists (
  select 1 from conference_sessions s where s.id = session_id and (s.is_public and conference_is_public(s.conference_id) or is_conf_staff(s.conference_id))));
create policy session_speakers_admin on session_speakers for all using (exists (
  select 1 from conference_sessions s where s.id = session_id and is_conf_admin(s.conference_id)))
  with check (exists (select 1 from conference_sessions s where s.id = session_id and is_conf_admin(s.conference_id)));
create policy session_papers_select on session_papers for select using (conference_is_public(conference_id) or is_conf_staff(conference_id));
create policy session_papers_admin on session_papers for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));

create policy platform_ann_select on announcements for select using (is_active or is_super_admin());
create policy platform_ann_super on announcements for all using (is_super_admin()) with check (is_super_admin());

-- ---------------------------------------------------------------------
-- REGISTRATION & PAYMENTS (restricted)
-- ---------------------------------------------------------------------
create policy reg_own_select on registrations for select using (user_id = auth.uid() or is_conf_staff(conference_id));
create policy reg_own_insert on registrations for insert
  with check (user_id = auth.uid() and status in ('draft','pending_payment') and payment_status = 'pending');
create policy reg_own_update on registrations for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy reg_admin_all on registrations for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));

-- Fee is computed server-side from the category; users cannot set status/payment/fee themselves.
create or replace function trg_registration_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare cat registration_categories; eb timestamptz;
begin
  if is_conf_admin(new.conference_id) or auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' or new.category_id is distinct from old.category_id then
    select * into cat from registration_categories where id = new.category_id and conference_id = new.conference_id and is_active;
    if cat.id is null then raise exception 'Invalid registration category'; end if;
    select date_value into eb from conference_dates where conference_id = new.conference_id and date_key = 'early_bird_deadline';
    new.fee_amount := case when cat.early_bird_fee is not null and eb is not null and now() <= eb then cat.early_bird_fee else cat.fee_amount end;
    new.currency := cat.currency;
  end if;
  if tg_op = 'UPDATE' then
    if new.status is distinct from old.status and not (old.status in ('pending_payment','confirmed') and new.status = 'refund_requested')
       and not (new.status = 'cancelled') then
      raise exception 'Registration status is managed by the organizers';
    end if;
    if new.payment_status is distinct from old.payment_status or new.registration_code is distinct from old.registration_code then
      raise exception 'Protected field';
    end if;
  end if;
  return new;
end $$;
create trigger registrations_guard before insert or update on registrations
for each row execute function trg_registration_guard();

create policy pay_own_select on registration_payments for select using (owns_registration(registration_id) or is_conf_staff(conference_id));
create policy pay_own_insert on registration_payments for insert
  with check (owns_registration(registration_id) and status in ('pending','submitted') and method <> 'waiver' and verified_by is null);
create policy pay_admin_all on registration_payments for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));

create policy txn_admin_select on payment_transactions for select using (is_conf_admin(conference_id));

create policy inv_own_select on invoices for select using (owns_registration(registration_id) or is_conf_staff(conference_id));
create policy inv_admin_all on invoices for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));

create policy att_own_select on attendance_records for select using (owns_registration(registration_id) or is_conf_staff(conference_id));
create policy att_admin_all on attendance_records for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));

create policy wreg_own on workshop_registrations for select using (owns_registration(registration_id) or is_conf_staff(conference_id));
create policy wreg_own_insert on workshop_registrations for insert with check (owns_registration(registration_id));
create policy wreg_own_delete on workshop_registrations for delete using (owns_registration(registration_id));
create policy wreg_admin on workshop_registrations for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));

-- ---------------------------------------------------------------------
-- PAPERS
-- ---------------------------------------------------------------------
create policy papers_select on papers for select
  using (submitter_id = auth.uid() or is_paper_author(id) or is_assigned_reviewer(id) or is_conf_staff(conference_id));
create policy papers_insert on papers for insert
  with check (submitter_id = auth.uid() and status = 'draft' and paper_code is null);
create policy papers_author_update on papers for update using (submitter_id = auth.uid()) with check (submitter_id = auth.uid());
create policy papers_author_delete on papers for delete using (submitter_id = auth.uid() and status = 'draft');
create policy papers_staff_all on papers for all using (is_conf_staff(conference_id)) with check (is_conf_staff(conference_id));

-- Author lists are hidden from reviewers (double-blind). Staff see everything.
create policy authors_select on paper_authors for select using (is_paper_author(paper_id) or is_conf_staff(conference_id));
create policy authors_author_write on paper_authors for all
  using (paper_editable_by_author(paper_id)) with check (paper_editable_by_author(paper_id));
create policy authors_staff on paper_authors for all using (is_conf_staff(conference_id)) with check (is_conf_staff(conference_id));

create policy aff_select on paper_affiliations for select using (is_paper_author(paper_id) or exists (
  select 1 from papers p where p.id = paper_id and is_conf_staff(p.conference_id)));
create policy aff_author_write on paper_affiliations for all
  using (paper_editable_by_author(paper_id)) with check (paper_editable_by_author(paper_id));
create policy aff_staff on paper_affiliations for all using (exists (select 1 from papers p where p.id = paper_id and is_conf_staff(p.conference_id)))
  with check (exists (select 1 from papers p where p.id = paper_id and is_conf_staff(p.conference_id)));

create policy ptracks_select on paper_tracks for select using (is_paper_author(paper_id) or exists (
  select 1 from papers p where p.id = paper_id and is_conf_staff(p.conference_id)));
create policy ptracks_author on paper_tracks for all using (paper_editable_by_author(paper_id)) with check (paper_editable_by_author(paper_id));

create policy versions_select on paper_versions for select
  using (is_paper_author(paper_id) or is_assigned_reviewer(paper_id) or is_conf_staff(conference_id));
create policy versions_staff on paper_versions for all using (is_conf_staff(conference_id)) with check (is_conf_staff(conference_id));

create policy files_select on paper_files for select
  using (is_paper_author(paper_id) or is_conf_staff(conference_id)
         or (is_assigned_reviewer(paper_id) and file_role in ('manuscript','supplementary','figures','dataset')));
create policy files_author_insert on paper_files for insert
  with check (uploaded_by = auth.uid() and exists (select 1 from papers p where p.id = paper_id and p.submitter_id = auth.uid()
    and p.status in ('draft','submitted','revision_required','camera_ready_pending','conditionally_accepted')));
create policy files_author_delete on paper_files for delete using (uploaded_by = auth.uid() and paper_editable_by_author(paper_id));
create policy files_staff on paper_files for all using (is_conf_staff(conference_id)) with check (is_conf_staff(conference_id));

create policy hist_select on paper_status_history for select using (is_paper_author(paper_id) or is_conf_staff(conference_id));

-- ---------------------------------------------------------------------
-- REVIEW
-- ---------------------------------------------------------------------
create policy rprof_select on reviewer_profiles for select using (user_id = auth.uid() or is_conf_staff(conference_id));
create policy rprof_self_update on reviewer_profiles for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy rprof_admin on reviewer_profiles for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));

create policy rexp_select on reviewer_expertise for select using (is_conf_staff(conference_id) or exists (
  select 1 from reviewer_profiles rp where rp.id = reviewer_profile_id and rp.user_id = auth.uid()));
create policy rexp_self on reviewer_expertise for all using (exists (
  select 1 from reviewer_profiles rp where rp.id = reviewer_profile_id and rp.user_id = auth.uid()))
  with check (exists (select 1 from reviewer_profiles rp where rp.id = reviewer_profile_id and rp.user_id = auth.uid()));
create policy rexp_admin on reviewer_expertise for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));

create policy coi_select on reviewer_conflicts for select using (reviewer_id = auth.uid() or is_conf_staff(conference_id));
create policy coi_self_insert on reviewer_conflicts for insert with check (reviewer_id = auth.uid() and declared_by = auth.uid());
create policy coi_admin on reviewer_conflicts for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));

create policy assign_select on paper_reviewer_assignments for select using (reviewer_id = auth.uid() or is_conf_staff(conference_id));
create policy assign_self_respond on paper_reviewer_assignments for update
  using (reviewer_id = auth.uid() and status in ('invited','accepted','in_progress'))
  with check (reviewer_id = auth.uid() and status in ('accepted','declined','in_progress'));
create policy assign_admin on paper_reviewer_assignments for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));

-- Reviewers see ONLY their own reviews; never other reviewers' confidential comments.
create policy reviews_own_select on paper_reviews for select using (reviewer_id = auth.uid() or is_conf_staff(conference_id));
create policy reviews_own_draft on paper_reviews for insert with check (reviewer_id = auth.uid() and not is_submitted
  and exists (select 1 from paper_reviewer_assignments a where a.id = assignment_id and a.reviewer_id = auth.uid()));
create policy reviews_own_update on paper_reviews for update using (reviewer_id = auth.uid() and not is_submitted)
  with check (reviewer_id = auth.uid());

-- Decisions: staff only (reviewers cannot modify final decisions; authors see status on papers)
create policy decisions_staff_select on paper_decisions for select using (is_conf_staff(conference_id));
create policy decisions_admin on paper_decisions for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));

create policy cr_select on camera_ready_submissions for select using (is_paper_author(paper_id) or is_conf_staff(conference_id));
create policy cr_staff on camera_ready_submissions for all using (is_conf_staff(conference_id)) with check (is_conf_staff(conference_id));

create policy cf_select on copyright_forms for select using (is_paper_author(paper_id) or is_conf_staff(conference_id));
create policy cf_author_insert on copyright_forms for insert with check (exists (
  select 1 from papers p where p.id = paper_id and p.submitter_id = auth.uid()) and not verified);
create policy cf_staff on copyright_forms for all using (is_conf_staff(conference_id)) with check (is_conf_staff(conference_id));

-- ---------------------------------------------------------------------
-- PUBLICATION
-- ---------------------------------------------------------------------
create policy proc_public on proceedings for select using ((is_published and conference_is_public(conference_id)) or is_conf_staff(conference_id));
create policy proc_staff on proceedings for all using (is_conf_staff(conference_id)) with check (is_conf_staff(conference_id));
create policy vol_public on publication_volumes for select using (conference_is_public(conference_id) or is_conf_staff(conference_id));
create policy vol_staff on publication_volumes for all using (is_conf_staff(conference_id)) with check (is_conf_staff(conference_id));
create policy sec_public on publication_sections for select using (conference_is_public(conference_id) or is_conf_staff(conference_id));
create policy sec_staff on publication_sections for all using (is_conf_staff(conference_id)) with check (is_conf_staff(conference_id));
create policy pub_public on published_papers for select using ((is_public and conference_is_public(conference_id)) or is_conf_staff(conference_id) or is_paper_author(paper_id));
create policy pub_staff on published_papers for all using (is_conf_staff(conference_id)) with check (is_conf_staff(conference_id));
create policy pubf_public on publication_files for select using ((is_public and conference_is_public(conference_id)) or is_conf_staff(conference_id));
create policy pubf_staff on publication_files for all using (is_conf_staff(conference_id)) with check (is_conf_staff(conference_id));
create policy pubm_staff on publication_metadata for all using (is_conf_staff(conference_id)) with check (is_conf_staff(conference_id));

-- ---------------------------------------------------------------------
-- CERTIFICATES (public verification via verify_certificate() RPC only)
-- ---------------------------------------------------------------------
create policy cert_own_select on certificates for select
  using ((recipient_user_id = auth.uid() and status <> 'revoked') or is_conf_admin(conference_id));
create policy cert_admin on certificates for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));
create policy ctpl_admin on certificate_templates for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));
create policy crule_admin on certificate_eligibility_rules for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));
create policy csig_admin on certificate_signatories for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));
create policy cvlog_admin on certificate_verification_logs for select using (is_super_admin() or exists (
  select 1 from certificates c where c.id = certificate_id and is_conf_admin(c.conference_id)));

-- ---------------------------------------------------------------------
-- NOTIFICATIONS
-- ---------------------------------------------------------------------
create policy etpl_admin on email_templates for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));
create policy nq_admin on notification_queue for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));
create policy edl_admin on email_delivery_logs for select using (is_conf_admin(conference_id));

-- ---------------------------------------------------------------------
-- AI & RAG  (API keys are never stored in the database)
-- ---------------------------------------------------------------------
create policy aiset_admin on ai_provider_settings for all
  using (is_super_admin() or (conference_id is not null and is_conf_admin(conference_id)))
  with check (is_super_admin() or (conference_id is not null and is_conf_admin(conference_id)));
create policy aiprompt_admin on ai_prompts for all
  using (is_super_admin() or (conference_id is not null and is_conf_admin(conference_id)))
  with check (is_super_admin() or (conference_id is not null and is_conf_admin(conference_id)));
create policy aiusage_admin on ai_usage_logs for select using (is_super_admin() or (conference_id is not null and is_conf_admin(conference_id)));
create policy kdoc_admin on conference_knowledge_documents for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));
create policy kchunk_admin on knowledge_chunks for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));
create policy screen_staff on ai_screening_reports for select using (is_conf_staff(conference_id) or (kind = 'review_assist' and created_by = auth.uid()));
create policy screen_admin on ai_screening_reports for all using (is_conf_staff(conference_id)) with check (is_conf_staff(conference_id));
create policy airec_admin on ai_reviewer_recommendations for all using (is_conf_admin(conference_id)) with check (is_conf_admin(conference_id));
create policy chat_own on chatbot_conversations for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- AUDIT (read-only for admins; written by triggers)
-- ---------------------------------------------------------------------
create policy audit_admin_select on audit_logs for select using (is_super_admin() or (conference_id is not null and is_conf_admin(conference_id)));
create policy activity_admin_select on admin_activity_logs for select using (is_super_admin() or (conference_id is not null and is_conf_admin(conference_id)));
create policy sysevents_super on system_events for select using (is_super_admin());

-- Lock down direct EXECUTE on sensitive internal helpers from anonymous users
revoke execute on function next_paper_code(uuid), next_registration_code(uuid), next_certificate_serial(uuid) from public, anon, authenticated;
grant execute on function verify_certificate(text) to anon, authenticated;

-- Reviewers and authors of a conference can read its settings (review criteria, file rules) even before it is public.
create policy settings_member_select on conference_settings for select
  using (has_conf_role(conference_id, array['reviewer','author','participant']::app_role[])
         or exists (select 1 from paper_reviewer_assignments a where a.conference_id = conference_settings.conference_id and a.reviewer_id = auth.uid()));
create policy screen_reviewer_insert on ai_screening_reports for insert
  with check (kind = 'review_assist' and created_by = auth.uid() and is_assigned_reviewer(paper_id));
create policy screen_author_metadata on ai_screening_reports for insert
  with check (kind = 'metadata' and created_by = auth.uid() and is_paper_author(paper_id));
