-- End-to-end RLS + workflow test. Run against a fresh database after migrations + seed.
-- Simulates Supabase auth by setting request.jwt.claim.sub and switching to the authenticated role.
\set ON_ERROR_STOP 1
\set conf '''a7a00000-0000-4000-8000-000000002027'''
insert into auth.users (id, email) values
 ('11111111-1111-4111-8111-111111111111','admin@dsu.test'),
 ('22222222-2222-4222-8222-222222222222','author@uni.test'),
 ('33333333-3333-4333-8333-333333333333','reviewer@uni.test'),
 ('44444444-4444-4444-8444-444444444444','other@uni.test');
insert into user_roles (user_id, conference_id, role) values ('11111111-1111-4111-8111-111111111111', :conf, 'conference_admin');
-- open the submission window for the test
update conference_dates set date_value = now() + interval '30 days' where date_key = 'submission_deadline';

-- ---------- AUTHOR ----------
set role authenticated; select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
insert into papers (id, conference_id, submitter_id, title, abstract, keywords, originality_declared, copyright_declared, track_id)
select '55555555-5555-4555-8555-555555555555', :conf, auth.uid(), 'AI for inclusive growth', 'Abstract text', '{AI,growth}', true, true, id
from conference_tracks where code='T3';
insert into paper_authors (paper_id, conference_id, author_order, full_name, email, is_corresponding)
values ('55555555-5555-4555-8555-555555555555', :conf, 1, 'Author One', 'author@uni.test', true);
select create_paper_version('55555555-5555-4555-8555-555555555555') as vid \gset
insert into paper_files (paper_id, conference_id, version_id, file_role, bucket, storage_path, uploaded_by)
values ('55555555-5555-4555-8555-555555555555', :conf, :'vid', 'manuscript', 'manuscript-submissions', 'x/y/v1/m.pdf', auth.uid());
select paper_code, status from submit_paper('55555555-5555-4555-8555-555555555555');
do $$ begin
  update papers set status = 'accepted' where id = '55555555-5555-4555-8555-555555555555';
  raise exception 'FAIL: author changed status';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'OK author cannot change status (%).', sqlerrm; end $$;
insert into registrations (conference_id, user_id, category_id, full_name, email, fee_amount, participant_type)
select :conf, auth.uid(), id, 'Author One', 'author@uni.test', 1, 'author' from registration_categories where name='Indian Faculty Author';
select registration_code, fee_amount as fee_computed_server_side from registrations;

-- ---------- OTHER USER cannot see the paper ----------
select set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',false);
select 'other user sees papers: ' || count(*) from papers;
select 'other user sees registrations: ' || count(*) from registrations;

-- ---------- ADMIN assigns reviewer ----------
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select assign_reviewer('55555555-5555-4555-8555-555555555555','33333333-3333-4333-8333-333333333333', now() + interval '14 days') as aid \gset

-- ---------- REVIEWER ----------
select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',false);
select 'reviewer sees papers: ' || count(*) from papers;
select 'reviewer sees author list (blind): ' || count(*) from paper_authors;
select submit_review(:'aid', '{"originality":8}', 8, 'accept', 'Solid work.', 'Confidential note to chair', false);
do $$ begin
  perform decide_paper('55555555-5555-4555-8555-555555555555','accepted','x');
  raise exception 'FAIL: reviewer decided';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'OK reviewer cannot decide (%).', sqlerrm; end $$;

-- ---------- ADMIN decides ----------
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select decide_paper('55555555-5555-4555-8555-555555555555','accepted','Strong reviews', true) is not null as decided;
select (conference_stats(:conf))->>'accepted' as accepted_count;

-- ---------- AUTHOR sees released review without confidential comments ----------
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
select status from papers;
select reviewer_label, recommendation, comments_to_author from get_author_reviews('55555555-5555-4555-8555-555555555555');
select 'author can read paper_reviews table directly: ' || count(*) from paper_reviews;

-- ---------- ANON public content ----------
reset role; set role anon; select set_config('request.jwt.claim.sub','',false);
select 'anon sees tracks: ' || count(*) from conference_tracks;
select 'anon sees papers: ' || count(*) from papers;
select 'anon verify bogus cert rows: ' || count(*) from verify_certificate('NOPE');
reset role;
select to_status from paper_status_history order by created_at;

-- ---------- Camera-ready → publish → certificate ----------
set role authenticated; select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
insert into copyright_forms (conference_id, paper_id, storage_path) values (:conf, '55555555-5555-4555-8555-555555555555', 'copyright-forms:x');
select submit_camera_ready('55555555-5555-4555-8555-555555555555','AI for inclusive growth (final)','Final abstract','{AI}','[{"full_name":"Author One","email":"author@uni.test"}]','None',true);
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $$ begin
  perform publish_paper('55555555-5555-4555-8555-555555555555', null, 'P-1', '', 1, 8, null, null, true);
  raise exception 'FAIL: published without verification';
exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'OK publish blocked until verified (%).', sqlerrm; end $$;
update camera_ready_submissions set files_verified = true, metadata_verified = true where paper_id = '55555555-5555-4555-8555-555555555555';
update copyright_forms set verified = true where paper_id = '55555555-5555-4555-8555-555555555555';
select publish_paper('55555555-5555-4555-8555-555555555555', null, 'ARTHA2027-P001', '10.0000/artha.2027.001', 1, 8, null, null, true) is not null as published;
select serial_number from issue_certificate(:conf, 'participation', null, 'Author One', 'Uni', '22222222-2222-4222-8222-222222222222', null, null, '{}');
reset role; set role anon; select set_config('request.jwt.claim.sub','',false);
select 'anon sees published papers: ' || count(*) from published_papers;
select 'anon verify real cert: ' || recipient_name || ' / ' || status from verify_certificate('ARTHA2027-CERT-000001');
reset role;
