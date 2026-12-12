export type AppRole = 'super_admin' | 'conference_admin' | 'editor' | 'reviewer' | 'author' | 'participant';

export const PAPER_STATUSES = [
  'draft', 'submitted', 'initial_screening', 'under_review', 'reviewer_assigned', 'review_in_progress',
  'revision_required', 'revised_submitted', 're_review', 'accepted', 'conditionally_accepted', 'rejected',
  'withdrawn', 'camera_ready_pending', 'camera_ready_submitted', 'publication_verification', 'publication_ready', 'published',
] as const;
export type PaperStatus = (typeof PAPER_STATUSES)[number];

export const CERT_TYPES = [
  'participation', 'paper_presentation', 'best_paper', 'keynote_speaker', 'invited_speaker',
  'reviewer', 'session_chair', 'organizing_committee', 'volunteer', 'workshop',
] as const;
export type CertType = (typeof CERT_TYPES)[number];

export interface Conference {
  id: string; slug: string; acronym: string; title: string; subtitle: string | null; theme: string | null;
  description: string | null; start_date: string | null; end_date: string | null; timezone: string;
  venue_name: string | null; venue_address: string | null; map_embed_url: string | null; online_meeting_url: string | null;
  logo_url: string | null; institution_name: string | null; institution_tagline: string | null; institution_logo_url: string | null;
  banner_url: string | null; primary_color: string | null; accent_color: string | null; paper_code_prefix: string;
  status: string; is_public: boolean;
}

export interface ConferenceDate { id: string; date_key: string; label: string; date_value: string; is_extended: boolean; display_order: number }
export interface Track { id: string; code: string | null; title: string; description: string | null; chair_name: string | null; keywords: string[]; submission_category: string | null; display_order: number }
export interface Speaker { id: string; category: string; name: string; designation: string | null; institution: string | null; country: string | null; biography: string | null; talk_title: string | null; talk_abstract: string | null; photo_url: string | null; speaking_at: string | null; show_on_homepage: boolean }
export interface Guest { id: string; guest_role: string; name: string; designation: string | null; institution: string | null; photo_url: string | null; biography: string | null; event_role: string | null; event_date: string | null }

export interface Paper {
  id: string; conference_id: string; paper_code: string | null; submitter_id: string; track_id: string | null;
  title: string; abstract: string | null; keywords: string[]; paper_type: string; status: PaperStatus;
  current_version: number; submitted_at: string | null; decided_at: string | null; reviews_released: boolean;
  funding_details: string | null; coi_declaration: string | null; originality_declared: boolean; copyright_declared: boolean;
  created_at: string;
}
