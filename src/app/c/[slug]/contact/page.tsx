import { Mail, Phone, MapPin } from 'lucide-react';
import { getConference, getSettings } from '@/lib/conference';
import { createClient } from '@/lib/supabase/server';
import { PageShell } from '@/components/site/page-shell';

export default async function Contact({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getConference((await params).slug);
  const [{ data }, settings] = await Promise.all([(await createClient()).from('conference_contacts').select('*').eq('conference_id', c.id).order('display_order'), getSettings(c.id)]);
  const social = (settings?.social_links ?? {}) as Record<string, string>;
  return (
    <PageShell title="Contact" eyebrow={c.acronym}>
      <div className="grid gap-8 md:grid-cols-2">
        <div className="space-y-4">
          {(data ?? []).map((p) => (
            <div key={p.id} className="rounded-xl border border-border p-5">
              <p className="font-semibold">{p.name}</p>{p.role && <p className="text-sm text-muted-foreground">{p.role}</p>}
              {p.email && <p className="mt-2 flex items-center gap-2 text-sm"><Mail className="h-4 w-4 text-accent" /><a href={`mailto:${p.email}`} className="text-brand hover:underline">{p.email}</a></p>}
              {p.phone && <p className="flex items-center gap-2 text-sm"><Phone className="h-4 w-4 text-accent" />{p.phone}</p>}
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-border p-5">
          <p className="flex items-start gap-2"><MapPin className="mt-1 h-4 w-4 text-accent" /><span><b>{c.venue_name}</b><br />{c.venue_address}</span></p>
          {Object.entries(social).length > 0 && <div className="mt-4 space-y-1 text-sm">{Object.entries(social).map(([k, v]) => <p key={k}><span className="capitalize">{k}:</span> <a className="text-brand hover:underline" href={v} rel="noopener noreferrer" target="_blank">{v}</a></p>)}</div>}
        </div>
      </div>
    </PageShell>
  );
}
