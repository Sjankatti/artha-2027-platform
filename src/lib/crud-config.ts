/** Declarative admin CRUD definitions. Shared by server actions (allowlist) and the client CrudManager. */
export type FieldType = 'text' | 'textarea' | 'number' | 'date' | 'datetime' | 'boolean' | 'select' | 'tags' | 'image' | 'email' | 'url' | 'color';
export interface FieldDef { name: string; label: string; type: FieldType; required?: boolean; options?: string[] | { value: string; label: string }[]; hint?: string; bucket?: string }
export interface EntityDef { table: string; title: string; singular: string; order: string; columns: string[]; fields: FieldDef[] }

const order = { name: 'display_order', label: 'Display order', type: 'number' as const };

export const ENTITIES: Record<string, EntityDef> = {
  tracks: { table: 'conference_tracks', title: 'Tracks', singular: 'track', order: 'display_order', columns: ['code', 'title', 'chair_name', 'is_active'], fields: [
    { name: 'code', label: 'Code', type: 'text' }, { name: 'title', label: 'Title', type: 'text', required: true },
    { name: 'description', label: 'Description', type: 'textarea' }, { name: 'chair_name', label: 'Track chair', type: 'text' },
    { name: 'keywords', label: 'Keywords', type: 'tags' }, { name: 'submission_category', label: 'Submission category', type: 'text' },
    { name: 'is_active', label: 'Active', type: 'boolean' }, order] },
  dates: { table: 'conference_dates', title: 'Important dates', singular: 'date', order: 'display_order', columns: ['label', 'date_key', 'date_value', 'is_extended', 'is_public'], fields: [
    { name: 'date_key', label: 'Key', type: 'select', required: true, hint: 'Drives automation: submission window, early-bird fees, countdown, reminders',
      options: ['announcement', 'submission_open', 'submission_deadline', 'first_notification', 'revision_deadline', 'camera_ready_deadline', 'registration_deadline', 'early_bird_deadline', 'conference_start', 'conference_end', 'proceedings_publication', 'other_1', 'other_2'] },
    { name: 'label', label: 'Label', type: 'text', required: true }, { name: 'date_value', label: 'Date & time (IST)', type: 'datetime', required: true },
    { name: 'is_extended', label: 'Show as extended', type: 'boolean' }, { name: 'is_public', label: 'Public', type: 'boolean' }, order] },
  speakers: { table: 'speakers', title: 'Speakers', singular: 'speaker', order: 'display_order', columns: ['name', 'category', 'institution', 'show_on_homepage'], fields: [
    { name: 'name', label: 'Name', type: 'text', required: true },
    { name: 'category', label: 'Category', type: 'select', options: ['Keynote Speaker', 'Invited Speaker', 'Guest Speaker', 'Industry Speaker', 'Panelist'] },
    { name: 'photo_url', label: 'Photo', type: 'image', bucket: 'speaker-images' }, { name: 'designation', label: 'Designation', type: 'text' },
    { name: 'institution', label: 'Institution', type: 'text' }, { name: 'country', label: 'Country', type: 'text' },
    { name: 'biography', label: 'Biography', type: 'textarea' }, { name: 'talk_title', label: 'Talk title', type: 'text' },
    { name: 'talk_abstract', label: 'Talk abstract', type: 'textarea' }, { name: 'speaking_at', label: 'Speaking date & time', type: 'datetime' },
    { name: 'show_on_homepage', label: 'Show on homepage', type: 'boolean' }, order] },
  guests: { table: 'conference_guests', title: 'Chief guests & dignitaries', singular: 'guest', order: 'display_order', columns: ['name', 'guest_role', 'designation', 'event_role'], fields: [
    { name: 'guest_role', label: 'Role', type: 'select', required: true, options: ['Chief Guest', 'Guest of Honour', 'Conference Inaugurator', 'University Chancellor', 'Vice Chancellor', 'Pro-Chancellor', 'Dean', 'Department Chairperson', 'Special Invitee'] },
    { name: 'name', label: 'Name', type: 'text', required: true }, { name: 'photo_url', label: 'Photo', type: 'image', bucket: 'speaker-images' },
    { name: 'designation', label: 'Designation', type: 'text' }, { name: 'institution', label: 'Institution', type: 'text' },
    { name: 'biography', label: 'Biography', type: 'textarea' }, { name: 'event_role', label: 'Event role', type: 'text' },
    { name: 'event_date', label: 'Event date', type: 'datetime' }, { name: 'show_on_homepage', label: 'Show on homepage', type: 'boolean' }, order] },
  committees: { table: 'conference_committees', title: 'Committees', singular: 'committee', order: 'display_order', columns: ['name'], fields: [
    { name: 'name', label: 'Committee name', type: 'text', required: true }, { name: 'description', label: 'Description', type: 'textarea' }, order] },
  members: { table: 'committee_members', title: 'Committee members', singular: 'member', order: 'display_order', columns: ['name', 'role_title', 'institution'], fields: [
    { name: 'committee_id', label: 'Committee', type: 'select', required: true }, { name: 'name', label: 'Name', type: 'text', required: true },
    { name: 'role_title', label: 'Role (e.g. Chair, Convener)', type: 'text' }, { name: 'designation', label: 'Designation', type: 'text' },
    { name: 'institution', label: 'Institution', type: 'text' }, { name: 'country', label: 'Country', type: 'text' },
    { name: 'photo_url', label: 'Photo', type: 'image', bucket: 'speaker-images' }, order] },
  announcements: { table: 'conference_announcements', title: 'Announcements', singular: 'announcement', order: 'published_at', columns: ['title', 'status', 'is_pinned', 'published_at'], fields: [
    { name: 'title', label: 'Title', type: 'text', required: true }, { name: 'body', label: 'Body', type: 'textarea' }, { name: 'link_url', label: 'Link', type: 'url' },
    { name: 'status', label: 'Status', type: 'select', options: ['draft', 'published'] }, { name: 'is_pinned', label: 'Pinned', type: 'boolean' },
    { name: 'published_at', label: 'Publish at', type: 'datetime' }, { name: 'expires_at', label: 'Expires at', type: 'datetime' }] },
  contacts: { table: 'conference_contacts', title: 'Contacts', singular: 'contact', order: 'display_order', columns: ['name', 'role', 'email', 'phone'], fields: [
    { name: 'name', label: 'Name', type: 'text', required: true }, { name: 'role', label: 'Role', type: 'text' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'phone', label: 'Phone', type: 'text' }, order] },
  categories: { table: 'registration_categories', title: 'Registration categories', singular: 'category', order: 'display_order', columns: ['name', 'fee_amount', 'early_bird_fee', 'currency', 'is_active'], fields: [
    { name: 'name', label: 'Name', type: 'text', required: true }, { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'is_author', label: 'Author category', type: 'boolean' }, { name: 'fee_amount', label: 'Regular fee', type: 'number', required: true },
    { name: 'early_bird_fee', label: 'Early-bird fee', type: 'number' }, { name: 'currency', label: 'Currency', type: 'select', options: ['INR', 'USD', 'EUR'] },
    { name: 'is_international', label: 'International', type: 'boolean' }, { name: 'max_papers', label: 'Papers covered', type: 'number' },
    { name: 'is_active', label: 'Active', type: 'boolean' }, order] },
  workshops: { table: 'workshops', title: 'Workshops', singular: 'workshop', order: 'starts_at', columns: ['title', 'starts_at', 'fee_amount', 'capacity'], fields: [
    { name: 'title', label: 'Title', type: 'text', required: true }, { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'starts_at', label: 'Starts', type: 'datetime' }, { name: 'ends_at', label: 'Ends', type: 'datetime' },
    { name: 'fee_amount', label: 'Fee', type: 'number' }, { name: 'capacity', label: 'Capacity', type: 'number' }, { name: 'is_active', label: 'Active', type: 'boolean' }] },
  rooms: { table: 'conference_rooms', title: 'Rooms', singular: 'room', order: 'name', columns: ['name', 'capacity', 'online_url'], fields: [
    { name: 'name', label: 'Name', type: 'text', required: true }, { name: 'capacity', label: 'Capacity', type: 'number' }, { name: 'online_url', label: 'Online URL', type: 'url' }] },
  sessions: { table: 'conference_sessions', title: 'Sessions', singular: 'session', order: 'starts_at', columns: ['title', 'session_type', 'starts_at', 'chair_name'], fields: [
    { name: 'title', label: 'Title', type: 'text', required: true },
    { name: 'session_type', label: 'Type', type: 'select', options: ['inauguration', 'keynote', 'paper', 'panel', 'break', 'workshop', 'valedictory', 'award', 'other'] },
    { name: 'room_id', label: 'Room', type: 'select' }, { name: 'starts_at', label: 'Starts', type: 'datetime', required: true }, { name: 'ends_at', label: 'Ends', type: 'datetime', required: true },
    { name: 'chair_name', label: 'Session chair', type: 'text' }, { name: 'presentation_minutes', label: 'Minutes per presentation', type: 'number' },
    { name: 'description', label: 'Description', type: 'textarea' }, { name: 'is_public', label: 'Public', type: 'boolean' }] },
  signatories: { table: 'certificate_signatories', title: 'Certificate signatories', singular: 'signatory', order: 'display_order', columns: ['name', 'designation'], fields: [
    { name: 'name', label: 'Name', type: 'text', required: true }, { name: 'designation', label: 'Designation', type: 'text' },
    { name: 'signature_path', label: 'Signature image (PNG, transparent)', type: 'image', bucket: 'conference-assets' }, order] },
  emails: { table: 'email_templates', title: 'Email templates', singular: 'template', order: 'template_key', columns: ['template_key', 'subject', 'is_active'], fields: [
    { name: 'template_key', label: 'Key', type: 'text', required: true, hint: 'e.g. acceptance_notification, review_reminder' },
    { name: 'subject', label: 'Subject', type: 'text', required: true },
    { name: 'body_html', label: 'Body (HTML)', type: 'textarea', required: true, hint: 'Placeholders: {{participant_name}} {{paper_id}} {{paper_title}} {{conference_name}} {{conference_dates}} {{acceptance_status}} {{certificate_link}} {{registration_id}} {{due_date}}' },
    { name: 'is_active', label: 'Active', type: 'boolean' }] },
  knowledge: { table: 'conference_knowledge_documents', title: 'Chatbot knowledge base', singular: 'document', order: 'created_at', columns: ['title', 'source_type', 'is_approved'], fields: [
    { name: 'title', label: 'Title', type: 'text', required: true }, { name: 'source_type', label: 'Type', type: 'select', options: ['faq', 'guideline', 'upload', 'page'] },
    { name: 'content', label: 'Content (plain text / Markdown)', type: 'textarea', required: true }, { name: 'is_approved', label: 'Approved for chatbot', type: 'boolean' }] },
  pages: { table: 'conference_pages', title: 'Website pages', singular: 'page', order: 'display_order', columns: ['page_key', 'title', 'status', 'ai_generated'], fields: [
    { name: 'page_key', label: 'Page key', type: 'select', required: true, options: ['about', 'theme', 'cfp', 'guidelines', 'publication', 'venue', 'accommodation', 'travel', 'fees', 'faq'] },
    { name: 'title', label: 'Title', type: 'text', required: true }, { name: 'body_md', label: 'Content (Markdown)', type: 'textarea', required: true },
    { name: 'status', label: 'Status', type: 'select', options: ['draft', 'pending_approval', 'published'] }, order] },
};
