-- =====================================================================
-- ARTHA Conference Platform — 0001 Core Schema
-- Dayananda Sagar University (AI First University)
-- Normalized PostgreSQL schema for Supabase. Every conference-scoped
-- table carries conference_id. UUID primary keys throughout.
-- =====================================================================

create extension if not exists "pgcrypto";
create extension if not exists "citext";

-- ---------------------------------------------------------------------
-- Enumerations
-- ---------------------------------------------------------------------
create type app_role as enum (
  'super_admin', 'conference_admin', 'editor', 'reviewer', 'author', 'participant'
);

create type conference_status as enum ('draft', 'active', 'archived', 'inactive');

create type paper_status as enum (
  'draft', 'submitted', 'initial_screening', 'under_review', 'reviewer_assigned',
  'review_in_progress', 'revision_required', 'revised_submitted', 're_review',
  'accepted', 'conditionally_accepted', 'rejected', 'withdrawn',
  'camera_ready_pending', 'camera_ready_submitted', 'publication_verification',
  'publication_ready', 'published'
);

create type review_recommendation as enum ('accept', 'minor_revision', 'major_revision', 'reject');
create type assignment_status as enum ('invited', 'accepted', 'declined', 'in_progress', 'completed', 'withdrawn');
create type payment_status as enum ('pending', 'submitted', 'verified', 'failed', 'refunded', 'waived');
create type registration_status as enum ('draft', 'pending_payment', 'confirmed', 'cancelled', 'refund_requested', 'refunded');
create type attendance_mode as enum ('in_person', 'online', 'hybrid');
create type certificate_type as enum (
  'participation', 'paper_presentation', 'best_paper', 'keynote_speaker', 'invited_speaker',
  'reviewer', 'session_chair', 'organizing_committee', 'volunteer', 'workshop'
);
create type certificate_status as enum ('issued', 'revoked', 'reissued');
create type notification_status as enum ('queued', 'sending', 'sent', 'failed', 'cancelled');
create type ai_provider as enum ('openai', 'gemini', 'ollama');
create type content_status as enum ('draft', 'pending_approval', 'published');

-- ---------------------------------------------------------------------
-- Generic updated_at trigger
-- ---------------------------------------------------------------------
create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- =====================================================================
-- PLATFORM & CONFERENCE
-- =====================================================================
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email citext unique,
  full_name text,
  salutation text,
  phone text,
  gender text,
  institution text,
  department text,
  designation text,
  country text,
  state text,
  city text,
  orcid text,
  bio text,
  photo_url text,
  research_interests text[] default '{}',
  is_platform_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table conferences (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  acronym text not null,
  title text not null,
  subtitle text,
  theme text,
  description text,
  start_date date,
  end_date date,
  timezone text not null default 'Asia/Kolkata',
  venue_name text,
  venue_address text,
  map_embed_url text,
  online_meeting_url text,
  logo_url text,
  institution_name text default 'Dayananda Sagar University',
  institution_tagline text default 'AI First University',
  institution_logo_url text default '/brand/dsu-logo.svg',
  banner_url text,
  primary_color text default '#0B2A5B',
  accent_color text default '#E8A317',
  paper_code_prefix text not null,          -- e.g. ARTHA2027
  paper_seq integer not null default 0,     -- atomic counter for paper IDs
  registration_seq integer not null default 0,
  certificate_seq integer not null default 0,
  status conference_status not null default 'draft',
  is_public boolean not null default false,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  conference_id uuid references conferences(id) on delete cascade, -- null = platform-wide
  role app_role not null,
  granted_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
create unique index user_roles_unique on user_roles (user_id, coalesce(conference_id, '00000000-0000-0000-0000-000000000000'::uuid), role);
create index user_roles_conf on user_roles (conference_id, role);

create table conference_admins (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  permissions text[] not null default '{all}',
  created_at timestamptz not null default now(),
  unique (conference_id, user_id)
);

create table conference_pages (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  page_key text not null,           -- about, theme, cfp, guidelines, publication, venue, accommodation, travel, fees, faq_intro ...
  title text not null,
  body_md text not null default '',
  status content_status not null default 'draft',
  ai_generated boolean not null default false,
  approved_by uuid references profiles(id),
  approved_at timestamptz,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (conference_id, page_key)
);

create table conference_settings (
  conference_id uuid primary key references conferences(id) on delete cascade,
  submission_open boolean not null default true,
  registration_open boolean not null default true,
  allowed_file_types text[] not null default '{pdf,docx}',
  max_file_size_mb integer not null default 20,
  allow_latex_zip boolean not null default false,
  reviewers_per_paper integer not null default 2,
  blind_review boolean not null default true,
  review_criteria jsonb not null default '[
    {"key":"originality","label":"Originality","max":10},
    {"key":"technical_contribution","label":"Technical contribution","max":10},
    {"key":"methodology","label":"Research methodology","max":10},
    {"key":"literature_review","label":"Literature review","max":10},
    {"key":"experimental_validation","label":"Experimental validation","max":10},
    {"key":"results_discussion","label":"Results and discussion","max":10},
    {"key":"writing_quality","label":"Writing quality","max":10},
    {"key":"relevance","label":"Relevance to conference","max":10}
  ]'::jsonb,
  currency text not null default 'INR',
  payment_provider text default 'razorpay',
  gst_number text,
  email_from_name text,
  email_from_address text,
  chatbot_enabled boolean not null default true,
  social_links jsonb not null default '{}'::jsonb,
  extra jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table conference_tracks (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  code text,
  title text not null,
  description text,
  chair_name text,
  chair_user_id uuid references profiles(id),
  keywords text[] not null default '{}',
  submission_category text default 'Full Paper',
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on conference_tracks (conference_id, display_order);

create table conference_dates (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  date_key text not null,  -- announcement, submission_open, submission_deadline, first_notification, revision_deadline, camera_ready_deadline, registration_deadline, early_bird_deadline, conference_start, conference_end, proceedings_publication
  label text not null,
  date_value timestamptz not null,
  is_extended boolean not null default false,
  original_value timestamptz,
  display_order integer not null default 0,
  is_public boolean not null default true,
  unique (conference_id, date_key)
);

create table conference_announcements (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  title text not null,
  body text,
  link_url text,
  is_pinned boolean not null default false,
  status content_status not null default 'draft',
  published_at timestamptz,
  expires_at timestamptz,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table conference_contacts (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  name text not null,
  role text,
  email text,
  phone text,
  display_order integer not null default 0
);

create table conference_committees (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  name text not null,   -- Advisory, Organizing, Technical Program, Publication, Review, Finance, Student Volunteer
  description text,
  display_order integer not null default 0
);

create table committee_members (
  id uuid primary key default gen_random_uuid(),
  committee_id uuid not null references conference_committees(id) on delete cascade,
  conference_id uuid not null references conferences(id) on delete cascade,
  name text not null,
  role_title text,
  designation text,
  institution text,
  country text,
  photo_url text,
  user_id uuid references profiles(id),
  display_order integer not null default 0
);

-- =====================================================================
-- SPEAKERS & EVENTS
-- =====================================================================
create table speakers (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  category text not null default 'Keynote Speaker'
    check (category in ('Keynote Speaker','Invited Speaker','Guest Speaker','Industry Speaker','Panelist')),
  name text not null,
  designation text,
  institution text,
  country text,
  biography text,
  talk_title text,
  talk_abstract text,
  photo_url text,
  speaking_at timestamptz,
  show_on_homepage boolean not null default true,
  display_order integer not null default 0,
  user_id uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table conference_guests (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  guest_role text not null, -- Chief Guest, Guest of Honour, Inaugurator, Chancellor, Vice Chancellor, Pro-Chancellor, Dean, Chairperson, Special Invitee
  name text not null,
  designation text,
  institution text,
  photo_url text,
  biography text,
  event_role text,
  event_date timestamptz,
  show_on_homepage boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table conference_rooms (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  name text not null,
  capacity integer,
  online_url text
);

create table conference_sessions (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  session_type text not null default 'paper'
    check (session_type in ('inauguration','keynote','paper','panel','break','workshop','valedictory','award','other')),
  title text not null,
  description text,
  room_id uuid references conference_rooms(id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  chair_name text,
  chair_user_id uuid references profiles(id),
  presentation_minutes integer default 15,
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index on conference_sessions (conference_id, starts_at);

create table session_tracks (
  session_id uuid references conference_sessions(id) on delete cascade,
  track_id uuid references conference_tracks(id) on delete cascade,
  primary key (session_id, track_id)
);

create table session_speakers (
  session_id uuid references conference_sessions(id) on delete cascade,
  speaker_id uuid references speakers(id) on delete cascade,
  primary key (session_id, speaker_id)
);

-- session_papers is created after papers (see PAPER MANAGEMENT section)

-- conference_agenda: free-form agenda items (days/headers) complementing sessions
create table conference_agenda (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  day_number integer not null,
  day_date date not null,
  day_title text,
  notes text
);

-- =====================================================================
-- REGISTRATION
-- =====================================================================
create table registration_categories (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  name text not null,
  description text,
  is_author boolean not null default false,
  fee_amount numeric(12,2) not null default 0,
  early_bird_fee numeric(12,2),
  currency text not null default 'INR',
  is_international boolean not null default false,
  max_papers integer default 1,
  is_active boolean not null default true,
  display_order integer not null default 0
);

create table workshops (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  title text not null,
  description text,
  starts_at timestamptz,
  ends_at timestamptz,
  fee_amount numeric(12,2) not null default 0,
  capacity integer,
  is_active boolean not null default true
);

create table registrations (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  registration_code text unique,
  category_id uuid not null references registration_categories(id),
  participant_type text not null default 'attendee'
    check (participant_type in ('author','attendee','student','faculty','invited_speaker','industry')),
  full_name text not null,
  email citext not null,
  mobile text,
  gender text,
  institution text,
  department text,
  designation text,
  country text,
  state text,
  city text,
  attendance_mode attendance_mode not null default 'in_person',
  paper_ids uuid[] not null default '{}',
  gst_number text,
  invoice_name text,
  invoice_address text,
  fee_amount numeric(12,2) not null default 0,
  currency text not null default 'INR',
  status registration_status not null default 'pending_payment',
  payment_status payment_status not null default 'pending',
  attendance_confirmed boolean not null default false,
  cancellation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (conference_id, user_id)
);
create index on registrations (conference_id, status);

create table workshop_registrations (
  workshop_id uuid references workshops(id) on delete cascade,
  registration_id uuid references registrations(id) on delete cascade,
  conference_id uuid not null references conferences(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (workshop_id, registration_id)
);

create table registration_payments (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  registration_id uuid not null references registrations(id) on delete cascade,
  amount numeric(12,2) not null,
  currency text not null default 'INR',
  method text not null default 'gateway' check (method in ('gateway','bank_transfer','upi','dd','waiver','other')),
  reference_number text,
  proof_path text,              -- storage path in payment-documents
  status payment_status not null default 'pending',
  verified_by uuid references profiles(id),
  verified_at timestamptz,
  refund_amount numeric(12,2),
  refund_reference text,
  notes text,
  created_at timestamptz not null default now()
);

create table payment_transactions (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  payment_id uuid references registration_payments(id) on delete set null,
  provider text not null,
  provider_order_id text,
  provider_payment_id text,
  provider_signature text,
  amount numeric(12,2),
  currency text,
  raw_payload jsonb,
  status text not null,
  created_at timestamptz not null default now(),
  unique (provider, provider_payment_id)
);

create table invoices (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  registration_id uuid not null references registrations(id) on delete cascade,
  invoice_number text not null unique,
  amount numeric(12,2) not null,
  tax_amount numeric(12,2) not null default 0,
  currency text not null default 'INR',
  pdf_path text,
  issued_at timestamptz not null default now()
);

create table attendance_records (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  registration_id uuid not null references registrations(id) on delete cascade,
  session_id uuid references conference_sessions(id) on delete cascade,
  method text not null default 'admin' check (method in ('admin','qr','registration_id','online','import')),
  marked_by uuid references profiles(id),
  marked_at timestamptz not null default now(),
  is_present boolean not null default true,
  correction_note text
);
create unique index attendance_unique on attendance_records (registration_id, coalesce(session_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- =====================================================================
-- PAPER MANAGEMENT
-- =====================================================================
create or replace function immutable_join(arr text[]) returns text
language sql immutable parallel safe as $$ select array_to_string(arr, ' ') $$;

create table papers (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  paper_code text unique,                     -- ARTHA2027-001, assigned atomically on submission
  submitter_id uuid not null references profiles(id),
  track_id uuid references conference_tracks(id),
  title text not null,
  abstract text,
  keywords text[] not null default '{}',
  paper_type text not null default 'Full Paper',
  funding_details text,
  coi_declaration text,
  originality_declared boolean not null default false,
  copyright_declared boolean not null default false,
  status paper_status not null default 'draft',
  current_version integer not null default 0,
  submitted_at timestamptz,
  decided_at timestamptz,
  reviews_released boolean not null default false,
  search_tsv tsvector generated always as (
    to_tsvector('english', coalesce(title,'') || ' ' || coalesce(abstract,'') || ' ' || coalesce(immutable_join(keywords),''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on papers (conference_id, status);
create index on papers (submitter_id);
create index papers_tsv on papers using gin (search_tsv);

create table session_papers (
  session_id uuid references conference_sessions(id) on delete cascade,
  paper_id uuid references papers(id) on delete cascade,
  conference_id uuid not null references conferences(id) on delete cascade,
  slot_order integer not null default 0,
  presenter_name text,
  presented boolean not null default false,
  primary key (session_id, paper_id)
);

create table paper_tracks ( -- secondary track tags
  paper_id uuid references papers(id) on delete cascade,
  track_id uuid references conference_tracks(id) on delete cascade,
  primary key (paper_id, track_id)
);

create table paper_authors (
  id uuid primary key default gen_random_uuid(),
  paper_id uuid not null references papers(id) on delete cascade,
  conference_id uuid not null references conferences(id) on delete cascade,
  author_order integer not null,
  full_name text not null,
  email citext not null,
  orcid text,
  country text,
  is_corresponding boolean not null default false,
  is_presenting boolean not null default false,
  user_id uuid references profiles(id),
  unique (paper_id, author_order) deferrable initially deferred
);
create index on paper_authors (email);

create table paper_affiliations (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references paper_authors(id) on delete cascade,
  paper_id uuid not null references papers(id) on delete cascade,
  institution text not null,
  department text,
  city text,
  country text,
  display_order integer not null default 0
);

create table paper_versions (
  id uuid primary key default gen_random_uuid(),
  paper_id uuid not null references papers(id) on delete cascade,
  conference_id uuid not null references conferences(id) on delete cascade,
  version_number integer not null,
  kind text not null default 'submission' check (kind in ('submission','revision','camera_ready')),
  response_to_reviewers text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  unique (paper_id, version_number)
);

create table paper_files (
  id uuid primary key default gen_random_uuid(),
  paper_id uuid not null references papers(id) on delete cascade,
  conference_id uuid not null references conferences(id) on delete cascade,
  version_id uuid references paper_versions(id) on delete cascade,
  file_role text not null default 'manuscript'
    check (file_role in ('manuscript','source_docx','latex_zip','supplementary','figures','dataset','ethics','camera_ready_pdf','camera_ready_source','copyright')),
  bucket text not null,
  storage_path text not null,
  original_name text,
  mime_type text,
  size_bytes bigint,
  uploaded_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table paper_status_history (
  id uuid primary key default gen_random_uuid(),
  paper_id uuid not null references papers(id) on delete cascade,
  conference_id uuid not null references conferences(id) on delete cascade,
  from_status paper_status,
  to_status paper_status not null,
  changed_by uuid references profiles(id),
  note text,
  created_at timestamptz not null default now()
);
create index on paper_status_history (paper_id, created_at);

create table reviewer_profiles (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  max_load integer not null default 5,
  is_active boolean not null default true,
  notes text,
  unique (conference_id, user_id)
);

create table reviewer_expertise (
  id uuid primary key default gen_random_uuid(),
  reviewer_profile_id uuid not null references reviewer_profiles(id) on delete cascade,
  conference_id uuid not null references conferences(id) on delete cascade,
  keyword text not null,
  track_id uuid references conference_tracks(id) on delete set null,
  level smallint not null default 3 check (level between 1 and 5)
);

create table reviewer_conflicts (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  paper_id uuid not null references papers(id) on delete cascade,
  reviewer_id uuid not null references profiles(id) on delete cascade,
  reason text,
  declared_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  unique (paper_id, reviewer_id)
);

create table paper_reviewer_assignments (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  paper_id uuid not null references papers(id) on delete cascade,
  reviewer_id uuid not null references profiles(id) on delete cascade,
  round integer not null default 1,
  status assignment_status not null default 'invited',
  due_at timestamptz,
  assigned_by uuid references profiles(id),
  ai_recommended boolean not null default false,
  reminder_count integer not null default 0,
  last_reminded_at timestamptz,
  created_at timestamptz not null default now(),
  unique (paper_id, reviewer_id, round)
);
create index on paper_reviewer_assignments (reviewer_id, status);

create table paper_reviews (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null unique references paper_reviewer_assignments(id) on delete cascade,
  conference_id uuid not null references conferences(id) on delete cascade,
  paper_id uuid not null references papers(id) on delete cascade,
  reviewer_id uuid not null references profiles(id),
  scores jsonb not null default '{}'::jsonb,
  overall_score numeric(5,2),
  recommendation review_recommendation,
  comments_to_author text,
  confidential_comments text,     -- editors/admins only
  used_ai_assistance boolean not null default false,
  is_submitted boolean not null default false,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table paper_decisions (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  paper_id uuid not null references papers(id) on delete cascade,
  round integer not null default 1,
  decision paper_status not null check (decision in ('accepted','conditionally_accepted','rejected','revision_required')),
  overrides_reviewers boolean not null default false,
  justification text,
  letter_path text,
  decided_by uuid not null references profiles(id),
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  check (not overrides_reviewers or coalesce(length(justification),0) >= 10)
);

create table camera_ready_submissions (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  paper_id uuid not null unique references papers(id) on delete cascade,
  final_title text,
  final_abstract text,
  final_keywords text[],
  final_authors jsonb,
  funding_declaration text,
  publication_consent boolean not null default false,
  status text not null default 'camera_ready_pending'
    check (status in ('camera_ready_pending','camera_ready_received','copyright_pending','publication_verification','publication_ready','published','returned')),
  files_verified boolean not null default false,
  metadata_verified boolean not null default false,
  verifier_notes text,
  submitted_at timestamptz,
  verified_by uuid references profiles(id),
  verified_at timestamptz
);

create table copyright_forms (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  paper_id uuid not null references papers(id) on delete cascade,
  storage_path text not null,
  signed_by_name text,
  verified boolean not null default false,
  verified_by uuid references profiles(id),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

-- =====================================================================
-- PUBLICATION
-- =====================================================================
create table proceedings (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  title text not null,
  publisher text,
  isbn text,
  issn text,
  doi_prefix text,
  publication_year integer,
  publication_date date,
  indexing_statement text,     -- only verified statements; never auto-claim Scopus/WoS
  full_pdf_path text,
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);

create table publication_volumes (
  id uuid primary key default gen_random_uuid(),
  proceedings_id uuid not null references proceedings(id) on delete cascade,
  conference_id uuid not null references conferences(id) on delete cascade,
  volume text not null,
  issue text,
  title text
);

create table publication_sections (
  id uuid primary key default gen_random_uuid(),
  volume_id uuid not null references publication_volumes(id) on delete cascade,
  conference_id uuid not null references conferences(id) on delete cascade,
  title text not null,
  track_id uuid references conference_tracks(id),
  display_order integer not null default 0
);

create table published_papers (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  paper_id uuid not null unique references papers(id) on delete cascade,
  section_id uuid references publication_sections(id) on delete set null,
  publication_identifier text,
  doi text,
  doi_url text,
  page_start integer,
  page_end integer,
  title text not null,
  authors_display text not null,
  abstract text,
  keywords text[],
  pdf_path text,
  published_on date,
  is_public boolean not null default false
);

create table publication_files (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  proceedings_id uuid references proceedings(id) on delete cascade,
  label text not null,
  storage_path text not null,
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

create table publication_metadata (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  published_paper_id uuid not null references published_papers(id) on delete cascade,
  scheme text not null,     -- crossref, bibtex, dublin_core
  payload jsonb not null,
  created_at timestamptz not null default now()
);

-- =====================================================================
-- CERTIFICATES
-- =====================================================================
create table certificate_signatories (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  name text not null,
  designation text,
  signature_path text,
  display_order integer not null default 0
);

create table certificate_templates (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  name text not null,
  cert_type certificate_type not null,
  page_size text not null default 'A4' check (page_size in ('A4','Letter')),
  orientation text not null default 'landscape' check (orientation in ('landscape','portrait')),
  background_path text,
  -- layout: [{ "kind":"text","value":"Certificate of {{certificate_category}}","x":0.5,"y":0.2,"size":32,"align":"center","font":"serif-bold","color":"#0B2A5B" }, {"kind":"qr","x":0.88,"y":0.82,"size":80}, {"kind":"image","src":"logo","x":..}]
  layout jsonb not null default '[]'::jsonb,
  signatory_ids uuid[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table certificate_eligibility_rules (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  cert_type certificate_type not null,
  require_registration_confirmed boolean not null default true,
  require_payment_verified boolean not null default true,
  require_attendance boolean not null default true,
  require_paper_accepted boolean not null default false,
  require_presentation_done boolean not null default false,
  require_review_completed boolean not null default false,
  unique (conference_id, cert_type)
);

create table certificates (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  template_id uuid references certificate_templates(id),
  cert_type certificate_type not null,
  serial_number text not null unique,         -- ARTHA2027-CERT-000123
  verification_token text not null unique default encode(gen_random_bytes(12), 'hex'),
  recipient_user_id uuid references profiles(id),
  registration_id uuid references registrations(id),
  paper_id uuid references papers(id),
  recipient_name text not null,
  recipient_institution text,
  data jsonb not null default '{}'::jsonb,
  pdf_path text,
  status certificate_status not null default 'issued',
  revoked_reason text,
  replaces_id uuid references certificates(id),
  issued_by uuid references profiles(id),
  issued_at timestamptz not null default now(),
  emailed_at timestamptz
);
create index on certificates (conference_id, cert_type);
create index on certificates (recipient_user_id);

create table certificate_verification_logs (
  id uuid primary key default gen_random_uuid(),
  certificate_id uuid references certificates(id) on delete set null,
  queried_value text,
  found boolean not null,
  ip_hash text,
  created_at timestamptz not null default now()
);

-- =====================================================================
-- NOTIFICATIONS
-- =====================================================================
create table email_templates (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  template_key text not null,  -- registration_confirmation, payment_confirmation, submission_confirmation, ...
  subject text not null,
  body_html text not null,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (conference_id, template_key)
);

create table notification_queue (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid references conferences(id) on delete cascade,
  template_key text,
  to_email citext not null,
  to_name text,
  subject text not null,
  body_html text not null,
  variables jsonb not null default '{}'::jsonb,
  status notification_status not null default 'queued',
  attempts integer not null default 0,
  send_after timestamptz not null default now(),
  last_error text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
create index on notification_queue (status, send_after);

create table email_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  queue_id uuid references notification_queue(id) on delete set null,
  conference_id uuid references conferences(id) on delete cascade,
  provider text,
  provider_message_id text,
  to_email citext,
  status text not null,
  error text,
  created_at timestamptz not null default now()
);

create table announcements ( -- platform-wide (cross-conference) notices
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text,
  audience text not null default 'all',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- =====================================================================
-- AI & RAG
-- =====================================================================
create table ai_provider_settings (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid references conferences(id) on delete cascade, -- null = platform default
  provider ai_provider not null default 'openai',
  chat_model text not null default 'gpt-4o-mini',
  embedding_model text,
  ollama_base_url text,
  temperature numeric(3,2) not null default 0.2,
  -- API keys are NEVER stored here; they live in server environment variables.
  is_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
create unique index ai_provider_settings_conf on ai_provider_settings (coalesce(conference_id, '00000000-0000-0000-0000-000000000000'::uuid));

create table ai_prompts (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid references conferences(id) on delete cascade,
  prompt_key text not null,
  system_prompt text not null,
  user_template text not null,
  version integer not null default 1,
  updated_at timestamptz not null default now()
);

create table ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid references conferences(id) on delete cascade,
  user_id uuid references profiles(id),
  feature text not null,
  provider text,
  model text,
  input_tokens integer,
  output_tokens integer,
  latency_ms integer,
  success boolean not null default true,
  error text,
  created_at timestamptz not null default now()
);

create table conference_knowledge_documents (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  title text not null,
  source_type text not null default 'upload' check (source_type in ('upload','page','faq','guideline','auto')),
  storage_path text,
  content text,
  is_approved boolean not null default false,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references conference_knowledge_documents(id) on delete cascade,
  conference_id uuid not null references conferences(id) on delete cascade,
  chunk_index integer not null,
  content text not null,
  tsv tsvector generated always as (to_tsvector('english', content)) stored,
  created_at timestamptz not null default now()
);
create index knowledge_chunks_tsv on knowledge_chunks using gin (tsv);

create table ai_screening_reports (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  paper_id uuid not null references papers(id) on delete cascade,
  kind text not null default 'screening' check (kind in ('screening','metadata','review_assist')),
  provider text,
  model text,
  report jsonb not null,
  advisory_notice text not null default 'AI-generated, advisory only. Not a decision.',
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table ai_reviewer_recommendations (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  paper_id uuid not null references papers(id) on delete cascade,
  reviewer_id uuid not null references profiles(id) on delete cascade,
  similarity numeric(5,4),
  matching_keywords text[],
  explanation text,
  approved boolean,
  created_at timestamptz not null default now()
);

create table chatbot_conversations (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  user_id uuid references profiles(id) on delete set null,
  session_key text,
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- =====================================================================
-- AUDIT
-- =====================================================================
create table audit_logs (
  id bigint generated always as identity primary key,
  conference_id uuid,
  actor_id uuid,
  table_name text not null,
  record_id text,
  action text not null,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index on audit_logs (conference_id, created_at desc);

create table admin_activity_logs (
  id bigint generated always as identity primary key,
  conference_id uuid references conferences(id) on delete set null,
  actor_id uuid references profiles(id),
  action text not null,
  target_type text,
  target_id text,
  details jsonb,
  created_at timestamptz not null default now()
);

create table system_events (
  id bigint generated always as identity primary key,
  level text not null default 'info',
  source text,
  message text not null,
  context jsonb,
  created_at timestamptz not null default now()
);

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['profiles','conferences','conference_pages','conference_tracks','speakers',
    'registrations','papers','paper_reviews','certificate_templates','conference_settings','chatbot_conversations']
  loop
    execute format('create trigger trg_%1$s_updated before update on %1$s for each row execute function set_updated_at()', t);
  end loop;
end $$;
