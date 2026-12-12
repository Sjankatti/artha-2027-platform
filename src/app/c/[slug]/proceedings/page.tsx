import { getConference } from '@/lib/conference';
import { createClient } from '@/lib/supabase/server';
import { PageShell } from '@/components/site/page-shell';
import { Badge } from '@/components/ui/badge';

export default async function Proceedings({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getConference((await params).slug);
  const supabase = await createClient();
  const [{ data: procs }, { data: papers }] = await Promise.all([
    supabase.from('proceedings').select('*').eq('conference_id', c.id).eq('is_published', true),
    supabase.from('published_papers').select('*, papers(track_id, conference_tracks(title))').eq('conference_id', c.id).eq('is_public', true).order('page_start'),
  ]);
  const p = procs?.[0];
  return (
    <PageShell title="Conference Proceedings" eyebrow={c.acronym}>
      {!p ? <p className="text-muted-foreground">Proceedings have not been published yet.</p> : (
        <div className="mb-10 rounded-xl border border-border bg-muted/40 p-6">
          <h2 className="text-xl font-semibold text-brand">{p.title}</h2>
          <dl className="mt-3 grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
            {[['Publisher', p.publisher], ['ISBN', p.isbn], ['ISSN', p.issn], ['Year', p.publication_year], ['DOI prefix', p.doi_prefix]].filter(([, v]) => v).map(([k, v]) => <div key={k as string}><dt className="inline font-medium">{k}: </dt><dd className="inline">{v}</dd></div>)}
          </dl>
          {p.indexing_statement && <p className="mt-3 text-sm">{p.indexing_statement}</p>}
          {p.full_pdf_path && <a href={`/api/proceedings/download?proceedings=${p.id}`} className="mt-4 inline-block text-sm font-medium text-brand underline">Download full proceedings (PDF)</a>}
        </div>
      )}
      <div className="space-y-5">
        {(papers ?? []).map((pp) => (
          <article key={pp.id} className="rounded-xl border border-border p-5">
            <div className="flex flex-wrap items-center gap-2">{pp.papers?.conference_tracks?.title && <Badge tone="blue">{pp.papers.conference_tracks.title}</Badge>}
              {pp.page_start && <span className="text-xs text-muted-foreground">pp. {pp.page_start}–{pp.page_end}</span>}</div>
            <h3 className="mt-2 font-serif text-lg font-semibold">{pp.title}</h3>
            <p className="text-sm text-muted-foreground">{pp.authors_display}</p>
            {pp.abstract && <details className="mt-2 text-sm"><summary className="cursor-pointer text-brand">Abstract</summary><p className="mt-1">{pp.abstract}</p></details>}
            {pp.keywords?.length > 0 && <p className="mt-2 text-xs"><b>Keywords:</b> {pp.keywords.join(', ')}</p>}
            <div className="mt-3 flex flex-wrap gap-4 text-sm">
              {pp.doi && <a className="text-brand underline" href={pp.doi_url ?? `https://doi.org/${pp.doi}`} rel="noopener noreferrer" target="_blank">DOI: {pp.doi}</a>}
              {pp.pdf_path && <a className="text-brand underline" href={`/api/proceedings/download?paper=${pp.id}`}>PDF</a>}
              <a className="text-brand underline" href={`/api/proceedings/cite?paper=${pp.id}&format=bibtex`}>BibTeX</a>
              <a className="text-brand underline" href={`/api/proceedings/cite?paper=${pp.id}&format=apa`}>Cite (APA)</a>
            </div>
          </article>
        ))}
      </div>
    </PageShell>
  );
}
