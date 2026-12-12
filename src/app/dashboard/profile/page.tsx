import { requireUser } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { Card, CardContent } from '@/components/ui/card';
import { Field, Input, Textarea, Select } from '@/components/ui/input';
import { ActionForm } from '@/components/action-form';
import { PhotoUpload } from '@/components/photo-upload';
import { updateProfile } from '../actions';

export default async function Profile() {
  const { supabase, user } = await requireUser();
  const { data: p } = await supabase.from('profiles').select('*').eq('id', user.id).single();
  const f = (k: string) => (p?.[k] ?? '') as string;
  return (
    <>
      <PageTitle title="My profile" description="Used to pre-fill registrations, submissions and certificates. Your name appears on certificates exactly as entered." />
      <Card><CardContent className="pt-5">
        <ActionForm action={updateProfile} submit="Save profile">
          <PhotoUpload bucket="profile-photos" pathPrefix={user.id} name="photo_url" initial={p?.photo_url} label="Profile photo" />
          <div className="grid gap-4 sm:grid-cols-[120px_1fr]">
            <Field label="Title"><Select name="salutation" defaultValue={f('salutation')}><option value="" />{['Dr.', 'Prof.', 'Mr.', 'Ms.', 'Mrs.', 'Mx.'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
            <Field label="Full name (as on certificate)"><Input name="full_name" defaultValue={f('full_name')} required /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email"><Input value={user.email ?? ''} disabled /></Field>
            <Field label="Mobile"><Input name="phone" defaultValue={f('phone')} /></Field>
            <Field label="Institution"><Input name="institution" defaultValue={f('institution')} /></Field>
            <Field label="Department"><Input name="department" defaultValue={f('department')} /></Field>
            <Field label="Designation"><Input name="designation" defaultValue={f('designation')} /></Field>
            <Field label="Gender (optional)"><Input name="gender" defaultValue={f('gender')} /></Field>
            <Field label="Country"><Input name="country" defaultValue={f('country')} /></Field>
            <Field label="State"><Input name="state" defaultValue={f('state')} /></Field>
            <Field label="City"><Input name="city" defaultValue={f('city')} /></Field>
            <Field label="ORCID iD" hint="Optional, e.g. 0000-0002-1825-0097"><Input name="orcid" defaultValue={f('orcid')} /></Field>
          </div>
          <Field label="Research interests" hint="Comma-separated. Used to match you with papers if you review."><Input name="research_interests" defaultValue={(p?.research_interests ?? []).join(', ')} /></Field>
          <Field label="Short biography"><Textarea name="bio" defaultValue={f('bio')} /></Field>
        </ActionForm>
      </CardContent></Card>
    </>
  );
}
