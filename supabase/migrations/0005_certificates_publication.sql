-- =====================================================================
-- 0005 Certificate issuing + publication RPCs + reviewer reminders
-- =====================================================================

-- Issue a certificate (admin only). Serial is generated atomically.
create or replace function issue_certificate(p_conf uuid, p_type certificate_type, p_template uuid, p_name text,
  p_institution text, p_user uuid, p_registration uuid, p_paper uuid, p_data jsonb, p_replaces uuid default null)
returns certificates language plpgsql security definer set search_path = public as $$
declare c certificates;
begin
  if not is_conf_admin(p_conf) then raise exception 'Admins only'; end if;
  insert into certificates (conference_id, template_id, cert_type, serial_number, recipient_user_id, registration_id, paper_id,
    recipient_name, recipient_institution, data, issued_by, replaces_id, status)
  values (p_conf, p_template, p_type, next_certificate_serial(p_conf), p_user, p_registration, p_paper, p_name, p_institution,
    coalesce(p_data, '{}'::jsonb), auth.uid(), p_replaces, case when p_replaces is null then 'issued' else 'reissued' end::certificate_status)
  returning * into c;
  if p_replaces is not null then
    update certificates set status = 'revoked', revoked_reason = coalesce(revoked_reason, 'Superseded by ' || c.serial_number) where id = p_replaces;
  end if;
  return c;
end $$;

-- Publish an accepted paper into the proceedings (editor/admin)
create or replace function publish_paper(p_paper uuid, p_section uuid, p_identifier text, p_doi text,
  p_page_start int, p_page_end int, p_pdf_path text, p_published_on date, p_public boolean default true)
returns uuid language plpgsql security definer set search_path = public as $$
declare pr papers; cr camera_ready_submissions; authors text; pid uuid;
begin
  select * into pr from papers where id = p_paper;
  if not is_conf_staff(pr.conference_id) then raise exception 'Staff only'; end if;
  select * into cr from camera_ready_submissions where paper_id = p_paper;
  if cr.id is null or not cr.files_verified or not cr.metadata_verified then
    raise exception 'Camera-ready files and metadata must be verified before publishing';
  end if;
  if not exists (select 1 from copyright_forms where paper_id = p_paper and verified) then
    raise exception 'A verified copyright form is required';
  end if;
  select coalesce(
    (select string_agg(a->>'full_name', ', ' order by ord) from jsonb_array_elements(cr.final_authors) with ordinality as t(a, ord)),
    (select string_agg(full_name, ', ' order by author_order) from paper_authors where paper_id = p_paper)) into authors;
  insert into published_papers (conference_id, paper_id, section_id, publication_identifier, doi, doi_url, page_start, page_end,
    title, authors_display, abstract, keywords, pdf_path, published_on, is_public)
  values (pr.conference_id, p_paper, p_section, p_identifier, nullif(p_doi,''), case when coalesce(p_doi,'') <> '' then 'https://doi.org/' || p_doi end,
    p_page_start, p_page_end, coalesce(cr.final_title, pr.title), authors, coalesce(cr.final_abstract, pr.abstract),
    coalesce(cr.final_keywords, pr.keywords), p_pdf_path, coalesce(p_published_on, current_date), p_public)
  on conflict (paper_id) do update set section_id = excluded.section_id, publication_identifier = excluded.publication_identifier,
    doi = excluded.doi, doi_url = excluded.doi_url, page_start = excluded.page_start, page_end = excluded.page_end,
    title = excluded.title, authors_display = excluded.authors_display, abstract = excluded.abstract, keywords = excluded.keywords,
    pdf_path = coalesce(excluded.pdf_path, published_papers.pdf_path), published_on = excluded.published_on, is_public = excluded.is_public
  returning id into pid;
  update camera_ready_submissions set status = 'published' where paper_id = p_paper;
  perform set_config('app.workflow_rpc', 'on', true);
  update papers set status = 'published' where id = p_paper;
  return pid;
end $$;

-- Queue reminders for reviews due within N days (called by cron with service role)
create or replace function queue_review_reminders(days_ahead int default 3) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with due as (
    update paper_reviewer_assignments a set reminder_count = reminder_count + 1, last_reminded_at = now()
    where a.status in ('invited','accepted','in_progress') and a.due_at is not null
      and a.due_at < now() + make_interval(days => days_ahead)
      and (a.last_reminded_at is null or a.last_reminded_at < now() - interval '2 days')
    returning a.*
  )
  insert into notification_queue (conference_id, template_key, to_email, to_name, subject, body_html, variables)
  select d.conference_id, 'review_reminder', r.email, r.full_name, 'Review reminder', '',
         jsonb_build_object('participant_name', r.full_name, 'paper_id', p.paper_code, 'paper_title', p.title, 'due_date', to_char(d.due_at, 'DD Mon YYYY'))
  from due d join profiles r on r.id = d.reviewer_id join papers p on p.id = d.paper_id;
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function queue_review_reminders(int) from public, anon, authenticated;
