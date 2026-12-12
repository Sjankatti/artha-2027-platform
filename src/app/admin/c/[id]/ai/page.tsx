import { requireConferenceStaff } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { ActionForm } from '@/components/action-form';
import { CrudManager } from '@/components/admin/crud-manager';
import { formatDateTime } from '@/lib/utils';
import { saveAiSettings, reindexKnowledge } from '../../../actions';

export default async function Ai({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireConferenceStaff(id, true);
  const [{ data: cfg }, { data: docs }, { data: usage }, { count: chunks }] = await Promise.all([
    supabase.from('ai_provider_settings').select('*').eq('conference_id', id).maybeSingle(),
    supabase.from('conference_knowledge_documents').select('*').eq('conference_id', id).order('created_at'),
    supabase.from('ai_usage_logs').select('*').eq('conference_id', id).order('created_at', { ascending: false }).limit(50),
    supabase.from('knowledge_chunks').select('id', { count: 'exact', head: true }).eq('conference_id', id),
  ]);
  const keys = { openai: !!process.env.OPENAI_API_KEY, gemini: !!process.env.GEMINI_API_KEY, ollama: !!process.env.OLLAMA_BASE_URL };
  return (
    <>
      <PageTitle title="AI & chatbot" description="Provider selection, knowledge base for the RAG chatbot, and usage logs." />
      <Card className="mb-8"><CardHeader><CardTitle>LLM provider</CardTitle><CardDescription>
        API keys are never stored in the database or sent to the browser. Set them as server environment variables: OPENAI_API_KEY, GEMINI_API_KEY, OLLAMA_BASE_URL. Detected: {Object.entries(keys).map(([k, v]) => <Badge key={k} tone={v ? 'green' : 'gray'} className="ml-1">{k} {v ? '✓' : '✗'}</Badge>)}
      </CardDescription></CardHeader><CardContent>
        <ActionForm action={saveAiSettings.bind(null, id)} submit="Save AI settings">
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Provider"><Select name="provider" defaultValue={cfg?.provider ?? process.env.AI_DEFAULT_PROVIDER ?? 'openai'}><option value="openai">OpenAI</option><option value="gemini">Google Gemini</option><option value="ollama">Ollama (local)</option></Select></Field>
            <Field label="Chat model"><Input name="chat_model" defaultValue={cfg?.chat_model ?? ''} placeholder="gpt-4o-mini / gemini-1.5-flash / llama3.1" /></Field>
            <Field label="Ollama base URL"><Input name="ollama_base_url" defaultValue={cfg?.ollama_base_url ?? ''} placeholder="http://localhost:11434" /></Field>
            <Field label="Temperature"><Input type="number" step="0.1" min="0" max="1" name="temperature" defaultValue={cfg?.temperature ?? 0.2} /></Field>
          </div>
          <label className="flex gap-2 text-sm"><input type="checkbox" name="is_enabled" defaultChecked={cfg?.is_enabled ?? true} />AI features enabled for this conference</label>
        </ActionForm></CardContent></Card>

      <div className="mb-3 flex items-end justify-between"><h2 className="text-xl font-semibold text-brand">Chatbot knowledge base</h2>
        <form action={async () => { 'use server'; await reindexKnowledge(id); }}><Button variant="outline" size="sm">Re-index (includes published website pages) · {chunks ?? 0} chunks</Button></form></div>
      <p className="mb-4 text-sm text-muted-foreground">The chatbot answers only from approved documents here plus live database facts (dates, fees, tracks, speakers). Personal questions (“Is my paper accepted?”) are answered from the database for signed-in users, never by the LLM.</p>
      <CrudManager entity="knowledge" conferenceId={id} rows={docs ?? []} defaults={{ source_type: 'faq', is_approved: true }} />

      <h2 className="mb-3 mt-10 text-xl font-semibold text-brand">Recent AI usage</h2>
      <Table><THead><tr><TH>When</TH><TH>Feature</TH><TH>Provider / model</TH><TH>Tokens in/out</TH><TH>Latency</TH><TH>Result</TH></tr></THead>
        <TBody>{(usage ?? []).map((u) => <TR key={u.id}><TD>{formatDateTime(u.created_at)}</TD><TD>{u.feature}</TD><TD>{u.provider}/{u.model}</TD><TD>{u.input_tokens ?? '—'}/{u.output_tokens ?? '—'}</TD><TD>{u.latency_ms} ms</TD><TD>{u.success ? <Badge tone="green">ok</Badge> : <Badge tone="red" className="max-w-xs truncate">{u.error}</Badge>}</TD></TR>)}</TBody></Table>
    </>
  );
}
