-- Run in the Supabase SQL editor AFTER the person has signed up (and verified their email) on the website.
-- Replace the email address below.
insert into public.user_roles (user_id, conference_id, role)
select id, null, 'super_admin' from public.profiles where email = 'your.name@dsu.edu.in'
on conflict do nothing;

-- Optional: make the same person conference admin of ARTHA 2027
insert into public.user_roles (user_id, conference_id, role)
select p.id, c.id, 'conference_admin' from public.profiles p, public.conferences c
where p.email = 'your.name@dsu.edu.in' and c.slug = 'artha-2027'
on conflict do nothing;
