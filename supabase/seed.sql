-- =====================================================================
-- Seed data — ARTHA 2027 (development / first-run content)
-- Everything below is editable from the Admin dashboard. Dates, fees,
-- speakers and committee entries are SAMPLE values: replace before launch.
-- =====================================================================

insert into conferences (id, slug, acronym, title, subtitle, theme, description, start_date, end_date,
  venue_name, venue_address, institution_name, institution_tagline, institution_logo_url,
  primary_color, accent_color, paper_code_prefix, status, is_public)
values ('a7a00000-0000-4000-8000-000000002027', 'artha-2027', 'ARTHA 2027',
  'ARTHA 2027: International Conference on Economics, Innovation and Sustainable Global Growth',
  'Organised by Dayananda Sagar University, Bengaluru',
  'Economics, Innovation and Sustainable Global Growth',
  'ARTHA 2027 brings together economists, technologists, policy makers and industry leaders to examine how innovation, artificial intelligence and sustainable practice can drive inclusive global growth.',
  '2027-03-18', '2027-03-19',
  'Dayananda Sagar University', 'Bengaluru, Karnataka, India',
  'Dayananda Sagar University', 'AI First University', '/brand/dsu-logo.svg',
  '#0B2A5B', '#E8A317', 'ARTHA2027', 'active', true)
on conflict (id) do nothing;

insert into conference_settings (conference_id, email_from_name, social_links)
values ('a7a00000-0000-4000-8000-000000002027', 'ARTHA 2027 Secretariat', '{"website":"https://dsu.edu.in"}')
on conflict do nothing;

insert into conference_tracks (conference_id, code, title, description, keywords, display_order) values
('a7a00000-0000-4000-8000-000000002027','T1','Economics, Policy and Inclusive Growth','Macroeconomics, development economics, public policy and inclusive growth models.','{macroeconomics,public policy,development,inclusive growth}',1),
('a7a00000-0000-4000-8000-000000002027','T2','Digital Economy and Innovation','Platforms, digital markets, entrepreneurship and innovation ecosystems.','{digital economy,innovation,entrepreneurship,platforms}',2),
('a7a00000-0000-4000-8000-000000002027','T3','Artificial Intelligence and Machine Learning','AI/ML methods and their application to economic and business problems.','{machine learning,deep learning,forecasting,AI}',3),
('a7a00000-0000-4000-8000-000000002027','T4','Generative AI and Agentic AI','LLMs, agents and generative systems in business, finance and governance.','{LLM,agentic AI,generative AI,automation}',4),
('a7a00000-0000-4000-8000-000000002027','T5','Data Science, FinTech and Analytics','Financial technology, econometrics, big data and analytics.','{fintech,econometrics,analytics,big data}',5),
('a7a00000-0000-4000-8000-000000002027','T6','Sustainable Development and Green Computing','Climate economics, ESG, green technology and the SDGs.','{sustainability,ESG,climate,green computing}',6),
('a7a00000-0000-4000-8000-000000002027','T7','Cybersecurity and Digital Trust','Security, privacy and trust in digital economic systems.','{cybersecurity,privacy,digital trust}',7),
('a7a00000-0000-4000-8000-000000002027','T8','Emerging Computing Technologies','IoT, smart systems, blockchain and quantum-era technologies.','{IoT,blockchain,smart systems,quantum}',8);

insert into conference_dates (conference_id, date_key, label, date_value, display_order) values
('a7a00000-0000-4000-8000-000000002027','announcement','Conference announcement','2026-12-15 09:00+05:30',1),
('a7a00000-0000-4000-8000-000000002027','submission_open','Paper submission opens','2026-12-20 09:00+05:30',2),
('a7a00000-0000-4000-8000-000000002027','submission_deadline','Paper submission deadline','2027-01-31 23:59+05:30',3),
('a7a00000-0000-4000-8000-000000002027','first_notification','First notification of acceptance','2027-02-15 18:00+05:30',4),
('a7a00000-0000-4000-8000-000000002027','revision_deadline','Revised paper deadline','2027-02-25 23:59+05:30',5),
('a7a00000-0000-4000-8000-000000002027','early_bird_deadline','Early-bird registration deadline','2027-02-20 23:59+05:30',6),
('a7a00000-0000-4000-8000-000000002027','camera_ready_deadline','Camera-ready deadline','2027-03-03 23:59+05:30',7),
('a7a00000-0000-4000-8000-000000002027','registration_deadline','Registration deadline','2027-03-08 23:59+05:30',8),
('a7a00000-0000-4000-8000-000000002027','conference_start','Conference begins','2027-03-18 09:00+05:30',9),
('a7a00000-0000-4000-8000-000000002027','conference_end','Conference ends','2027-03-19 17:30+05:30',10),
('a7a00000-0000-4000-8000-000000002027','proceedings_publication','Proceedings publication (expected)','2027-06-30 18:00+05:30',11);

insert into conference_pages (conference_id, page_key, title, body_md, status, display_order) values
('a7a00000-0000-4000-8000-000000002027','about','About ARTHA 2027',
'**ARTHA** (Sanskrit: *wealth, purpose*) is an international conference hosted by Dayananda Sagar University, Bengaluru.

### Objectives
- Provide a forum for research at the intersection of economics, technology and sustainability
- Showcase AI-driven approaches to economic analysis and policy
- Connect academia, industry and government

### Target audience
Researchers, faculty, doctoral scholars, students, industry practitioners and policy makers.','published',1),
('a7a00000-0000-4000-8000-000000002027','theme','Conference Theme',
'**Economics, Innovation and Sustainable Global Growth** — how innovation, artificial intelligence and responsible practice can be harnessed for inclusive, resilient and sustainable growth.','published',2),
('a7a00000-0000-4000-8000-000000002027','cfp','Call for Papers',
'Original, unpublished research papers are invited across all conference tracks. Submissions must not be under review elsewhere.

- Full papers: 8–12 pages in the conference template
- Short papers: 4–6 pages
- All submissions are double-blind peer reviewed by at least two reviewers.','published',3),
('a7a00000-0000-4000-8000-000000002027','guidelines','Submission Guidelines',
'1. Create an account and complete your profile.
2. Prepare the manuscript in the conference template (PDF; DOCX source optional).
3. Remove author names and affiliations from the PDF for double-blind review.
4. Submit through **Dashboard → Submit Paper**, adding all co-authors in order.
5. You will receive a Paper ID (e.g. ARTHA2027-001) by email.','published',4),
('a7a00000-0000-4000-8000-000000002027','publication','Publication Information',
'Accepted and presented papers will be considered for publication in the conference proceedings. Publisher, ISBN/ISSN and indexing details will be announced here **only after confirmation by the publisher**.','published',5),
('a7a00000-0000-4000-8000-000000002027','venue','Venue',
'Dayananda Sagar University, Bengaluru, Karnataka, India. Detailed directions will be shared with registered participants.','published',6),
('a7a00000-0000-4000-8000-000000002027','accommodation','Accommodation','Information on partner hotels and on-campus guest accommodation will be published soon.','published',7),
('a7a00000-0000-4000-8000-000000002027','faq','FAQs','Q: How do I submit a paper? A: Sign in, open Dashboard, choose Submit Paper, add co-authors, upload the PDF and submit. You receive a Paper ID by email.
Q: Can I edit my paper after submission? A: Yes, until the submission deadline, from your dashboard.
Q: How many authors must register? A: At least one author of each accepted paper must register and present.
Q: How do I get my certificate? A: Certificates are issued after registration is confirmed, payment is verified and attendance is recorded. Download them from your dashboard.
Q: How can I verify a certificate? A: Scan the QR code on the certificate or enter the certificate number on the Certificate Verification page.','published',9),
('a7a00000-0000-4000-8000-000000002027','fees','Registration Fees','Fees are listed by category below. At least one author of each accepted paper must register by the registration deadline.','published',8);

insert into registration_categories (conference_id, name, is_author, fee_amount, early_bird_fee, currency, is_international, display_order) values
('a7a00000-0000-4000-8000-000000002027','Indian Student Author',true,4000,3500,'INR',false,1),
('a7a00000-0000-4000-8000-000000002027','Indian Faculty Author',true,6000,5000,'INR',false,2),
('a7a00000-0000-4000-8000-000000002027','Industry Author',true,8000,7000,'INR',false,3),
('a7a00000-0000-4000-8000-000000002027','International Author',true,150,125,'USD',true,4),
('a7a00000-0000-4000-8000-000000002027','Student Participant',false,1000,800,'INR',false,5),
('a7a00000-0000-4000-8000-000000002027','Faculty Participant',false,2000,1500,'INR',false,6),
('a7a00000-0000-4000-8000-000000002027','Industry Participant',false,3000,2500,'INR',false,7),
('a7a00000-0000-4000-8000-000000002027','Invited Speaker',false,0,null,'INR',false,8),
('a7a00000-0000-4000-8000-000000002027','Non-Presenter Attendee',false,1500,1200,'INR',false,9);

insert into speakers (conference_id, category, name, designation, institution, country, biography, talk_title, display_order) values
('a7a00000-0000-4000-8000-000000002027','Keynote Speaker','Keynote Speaker (to be announced)','','','','Details will be announced soon.','To be announced',1),
('a7a00000-0000-4000-8000-000000002027','Invited Speaker','Invited Speaker (to be announced)','','','','Details will be announced soon.','To be announced',2);

insert into conference_guests (conference_id, guest_role, name, designation, institution, event_role, display_order) values
('a7a00000-0000-4000-8000-000000002027','Chief Guest','To be announced','','','Inaugural address',1);

insert into conference_committees (id, conference_id, name, display_order) values
('c0000000-0000-4000-8000-000000000001','a7a00000-0000-4000-8000-000000002027','Advisory Committee',1),
('c0000000-0000-4000-8000-000000000002','a7a00000-0000-4000-8000-000000002027','Organizing Committee',2),
('c0000000-0000-4000-8000-000000000003','a7a00000-0000-4000-8000-000000002027','Technical Program Committee',3),
('c0000000-0000-4000-8000-000000000004','a7a00000-0000-4000-8000-000000002027','Publication Committee',4),
('c0000000-0000-4000-8000-000000000005','a7a00000-0000-4000-8000-000000002027','Review Committee',5),
('c0000000-0000-4000-8000-000000000006','a7a00000-0000-4000-8000-000000002027','Finance Committee',6),
('c0000000-0000-4000-8000-000000000007','a7a00000-0000-4000-8000-000000002027','Student Volunteer Committee',7);

insert into conference_contacts (conference_id, name, role, email, display_order) values
('a7a00000-0000-4000-8000-000000002027','Conference Secretariat','General enquiries','artha2027@example.edu',1);

insert into certificate_eligibility_rules (conference_id, cert_type, require_registration_confirmed, require_payment_verified, require_attendance, require_paper_accepted, require_presentation_done, require_review_completed) values
('a7a00000-0000-4000-8000-000000002027','participation',true,true,true,false,false,false),
('a7a00000-0000-4000-8000-000000002027','paper_presentation',true,true,true,true,true,false),
('a7a00000-0000-4000-8000-000000002027','reviewer',false,false,false,false,false,true),
('a7a00000-0000-4000-8000-000000002027','keynote_speaker',false,false,false,false,false,false),
('a7a00000-0000-4000-8000-000000002027','workshop',true,true,true,false,false,false);

insert into certificate_templates (conference_id, name, cert_type, layout) values
('a7a00000-0000-4000-8000-000000002027','Participation (default)','participation','[
 {"kind":"logo","x":0.1,"y":0.15,"w":0.085},
 {"kind":"text","value":"{{institution_name}}","x":0.5,"y":0.12,"size":20,"align":"center","font":"serif-bold","color":"#0B2A5B"},
 {"kind":"text","value":"{{institution_tagline}}","x":0.5,"y":0.165,"size":11,"align":"center","font":"sans","color":"#E8A317"},
 {"kind":"text","value":"CERTIFICATE OF {{certificate_category_upper}}","x":0.5,"y":0.28,"size":28,"align":"center","font":"serif-bold","color":"#0B2A5B"},
 {"kind":"text","value":"This is to certify that","x":0.5,"y":0.38,"size":14,"align":"center","font":"serif"},
 {"kind":"text","value":"{{participant_name}}","x":0.5,"y":0.46,"size":30,"align":"center","font":"serif-bold","color":"#111111"},
 {"kind":"text","value":"{{institution}}","x":0.5,"y":0.52,"size":13,"align":"center","font":"serif"},
 {"kind":"text","value":"{{body_line}}","x":0.5,"y":0.6,"size":14,"align":"center","font":"serif","maxWidth":0.75},
 {"kind":"text","value":"{{conference_title}}","x":0.5,"y":0.67,"size":14,"align":"center","font":"serif-bold","maxWidth":0.8},
 {"kind":"text","value":"held on {{conference_dates}}","x":0.5,"y":0.72,"size":13,"align":"center","font":"serif"},
 {"kind":"signatures","y":0.86},
 {"kind":"qr","x":0.9,"y":0.84,"size":72},
 {"kind":"text","value":"Certificate No. {{certificate_serial}}  ·  Verify at {{verify_url}}","x":0.5,"y":0.95,"size":8,"align":"center","font":"sans","color":"#555555"}
]');

insert into email_templates (conference_id, template_key, subject, body_html) values
('a7a00000-0000-4000-8000-000000002027','registration_confirmation','Registration received — {{conference_name}}','<p>Dear {{participant_name}},</p><p>Your registration ({{registration_id}}) for {{conference_name}} has been received. Status: {{registration_status}}.</p>'),
('a7a00000-0000-4000-8000-000000002027','payment_confirmation','Payment verified — {{conference_name}}','<p>Dear {{participant_name}},</p><p>We have verified your payment for registration {{registration_id}}. Thank you.</p>'),
('a7a00000-0000-4000-8000-000000002027','submission_confirmation','Submission received: {{paper_id}}','<p>Dear {{participant_name}},</p><p>Your paper <b>{{paper_title}}</b> has been received with Paper ID <b>{{paper_id}}</b>.</p>'),
('a7a00000-0000-4000-8000-000000002027','reviewer_assignment','Review invitation: {{paper_id}}','<p>Dear {{participant_name}},</p><p>You have been invited to review <b>{{paper_title}}</b> ({{paper_id}}). Please complete the review by {{due_date}}.</p>'),
('a7a00000-0000-4000-8000-000000002027','review_reminder','Reminder: review due for {{paper_id}}','<p>Dear {{participant_name}},</p><p>This is a reminder that your review of {{paper_id}} is due on {{due_date}}.</p>'),
('a7a00000-0000-4000-8000-000000002027','acceptance_notification','Decision on {{paper_id}}: {{acceptance_status}}','<p>Dear {{participant_name}},</p><p>We are pleased to inform you that your paper <b>{{paper_title}}</b> ({{paper_id}}) has been <b>{{acceptance_status}}</b> for {{conference_name}}. Please upload the camera-ready version and copyright form from your dashboard.</p>'),
('a7a00000-0000-4000-8000-000000002027','rejection_notification','Decision on {{paper_id}}','<p>Dear {{participant_name}},</p><p>Thank you for submitting <b>{{paper_title}}</b> ({{paper_id}}). After careful review, we regret that it could not be accepted. Reviewer comments are available in your dashboard.</p>'),
('a7a00000-0000-4000-8000-000000002027','revision_required','Revision requested: {{paper_id}}','<p>Dear {{participant_name}},</p><p>The reviewers have requested revisions to <b>{{paper_title}}</b>. Please upload the revised manuscript with a response to reviewers from your dashboard.</p>'),
('a7a00000-0000-4000-8000-000000002027','camera_ready_reminder','Camera-ready reminder: {{paper_id}}','<p>Dear {{participant_name}},</p><p>Please upload the camera-ready files for {{paper_id}} before the deadline.</p>'),
('a7a00000-0000-4000-8000-000000002027','certificate_available','Your certificate is ready — {{conference_name}}','<p>Dear {{participant_name}},</p><p>Your certificate is available: <a href="{{certificate_link}}">{{certificate_link}}</a></p>');

insert into ai_provider_settings (conference_id, provider, chat_model) values (null, 'openai', 'gpt-4o-mini')
on conflict do nothing;

insert into conference_knowledge_documents (id, conference_id, title, source_type, content, is_approved) values
('d0000000-0000-4000-8000-000000000001','a7a00000-0000-4000-8000-000000002027','Participant FAQ','faq',
'Q: How do I submit a paper? A: Sign in, open Dashboard, choose Submit Paper, add co-authors, upload the PDF and submit. You receive a Paper ID by email.
Q: Can I edit my paper after submission? A: Yes, until the submission deadline, from your dashboard.
Q: How many authors must register? A: At least one author of each accepted paper must register and present.
Q: How do I get my certificate? A: Certificates are issued after registration is confirmed, payment is verified and attendance is recorded. Download them from your dashboard.
Q: Is the conference hybrid? A: Authors may choose in-person or online presentation where the organizers permit.', true);
insert into knowledge_chunks (document_id, conference_id, chunk_index, content)
select id, conference_id, 0, content from conference_knowledge_documents where id = 'd0000000-0000-4000-8000-000000000001';
