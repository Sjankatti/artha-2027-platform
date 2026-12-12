import { requireConferenceStaff } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { ActionForm } from '@/components/action-form';
import { PhotoUpload } from '@/components/photo-upload';
import { updateConference, updateSettings } from '../../../actions';

export default async function Settings({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, conference: c } = await requireConferenceStaff(id, true);
  const { data: st } = await supabase.from('conference_settings').select('*').eq('conference_id', id).maybeSingle();
  const v = (k: string) => (c[k] ?? '') as string;
  return (
    <>
      <PageTitle title="Conference settings" description="Every change here updates the public website immediately — no code changes required." />
      <div className="space-y-8">
        <Card><CardHeader><CardTitle>Identity, dates, venue & branding</CardTitle></CardHeader><CardContent>
          <ActionForm action={updateConference.bind(null, id)} submit="Save conference">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full title" className="sm:col-span-2"><Input name="title" defaultValue={v('title')} required /></Field>
              <Field label="Acronym"><Input name="acronym" defaultValue={v('acronym')} required /></Field>
              <Field label="Subtitle"><Input name="subtitle" defaultValue={v('subtitle')} /></Field>
              <Field label="Theme" className="sm:col-span-2"><Input name="theme" defaultValue={v('theme')} /></Field>
              <Field label="Short description" className="sm:col-span-2"><Textarea name="description" defaultValue={v('description')} /></Field>
              <Field label="Start date"><Input type="date" name="start_date" defaultValue={v('start_date')} /></Field>
              <Field label="End date"><Input type="date" name="end_date" defaultValue={v('end_date')} /></Field>
              <Field label="Venue name"><Input name="venue_name" defaultValue={v('venue_name')} /></Field>
              <Field label="Venue address"><Input name="venue_address" defaultValue={v('venue_address')} /></Field>
              <Field label="Google Maps embed URL" hint="Google Maps → Share → Embed a map → copy the src URL"><Input name="map_embed_url" defaultValue={v('map_embed_url')} /></Field>
              <Field label="Online meeting URL"><Input name="online_meeting_url" defaultValue={v('online_meeting_url')} /></Field>
              <Field label="Institution name"><Input name="institution_name" defaultValue={v('institution_name')} /></Field>
              <Field label="Institution tagline"><Input name="institution_tagline" defaultValue={v('institution_tagline')} /></Field>
              <Field label="Primary colour"><Input type="color" name="primary_color" defaultValue={v('primary_color') || '#0B2A5B'} /></Field>
              <Field label="Accent colour"><Input type="color" name="accent_color" defaultValue={v('accent_color') || '#E8A317'} /></Field>
              <Field label="Status"><Select name="status" defaultValue={v('status')}>{['draft', 'active', 'inactive', 'archived'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_public" defaultChecked={c.is_public} />Website is public</label>
            </div>
            <Field label="Institution logo (Dayananda Sagar University)" hint="PNG recommended (also used on certificates and letters). Default: /brand/dsu-logo.svg"><PhotoUpload bucket="conference-assets" pathPrefix={id} name="institution_logo_url" initial={c.institution_logo_url} label="Upload DSU logo" /></Field>
            <Field label="Conference logo"><PhotoUpload bucket="conference-assets" pathPrefix={id} name="logo_url" initial={c.logo_url} label="Upload conference logo" /></Field>
            <Field label="Homepage banner image"><PhotoUpload bucket="conference-assets" pathPrefix={id} name="banner_url" initial={c.banner_url} label="Upload banner" /></Field>
          </ActionForm>
        </CardContent></Card>

        <Card><CardHeader><CardTitle>Workflow settings</CardTitle></CardHeader><CardContent>
          <ActionForm action={updateSettings.bind(null, id)} submit="Save settings">
            <div className="grid gap-3 sm:grid-cols-2">
              {[['submission_open', 'Paper submission open'], ['registration_open', 'Registration open'], ['allow_latex_zip', 'Allow LaTeX ZIP uploads'], ['blind_review', 'Double-blind review'], ['chatbot_enabled', 'AI chatbot on website'], ['publish_accepted_list', 'Publish accepted-papers list']].map(([k, l]) => (
                <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" name={k} defaultChecked={k === 'publish_accepted_list' ? Boolean((st?.extra as Record<string, unknown>)?.publish_accepted_list) : Boolean(st?.[k] ?? true)} />{l}</label>))}
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Allowed file types"><Input name="allowed_file_types" defaultValue={(st?.allowed_file_types ?? ['pdf', 'docx']).join(',')} /></Field>
              <Field label="Max file size (MB)"><Input type="number" name="max_file_size_mb" defaultValue={st?.max_file_size_mb ?? 20} /></Field>
              <Field label="Reviewers per paper"><Input type="number" name="reviewers_per_paper" defaultValue={st?.reviewers_per_paper ?? 2} /></Field>
              <Field label="Currency"><Input name="currency" defaultValue={st?.currency ?? 'INR'} /></Field>
              <Field label="GSTIN"><Input name="gst_number" defaultValue={st?.gst_number ?? ''} /></Field>
              <Field label="Email sender name"><Input name="email_from_name" defaultValue={st?.email_from_name ?? ''} /></Field>
            </div>
            <Field label="Social links (JSON)" hint='{"linkedin":"https://…","x":"https://…"}'><Textarea name="social_links" defaultValue={JSON.stringify(st?.social_links ?? {}, null, 2)} rows={3} /></Field>
            <Field label="Review criteria (JSON)" hint='[{"key":"originality","label":"Originality","max":10}, …]'><Textarea name="review_criteria" className="font-mono text-xs" defaultValue={JSON.stringify(st?.review_criteria ?? [], null, 2)} rows={10} /></Field>
          </ActionForm>
        </CardContent></Card>
      </div>
    </>
  );
}
