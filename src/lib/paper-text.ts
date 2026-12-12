import 'server-only';
import { extractText, getDocumentProxy } from 'unpdf';
import { createAdminClient } from '@/lib/supabase/admin';

/** Extracts text from the latest manuscript PDF of a paper. Caller MUST have authorized access first. */
export async function getManuscriptText(paperId: string, maxChars = 60_000): Promise<string> {
  const db = createAdminClient();
  const { data: f } = await db.from('paper_files').select('bucket, storage_path').eq('paper_id', paperId)
    .in('file_role', ['manuscript', 'camera_ready_pdf']).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!f) throw new Error('No manuscript PDF uploaded yet');
  const { data } = await db.storage.from(f.bucket).download(f.storage_path);
  if (!data) throw new Error('Could not read the manuscript file');
  const pdf = await getDocumentProxy(new Uint8Array(await data.arrayBuffer()));
  const { text } = await extractText(pdf, { mergePages: true });
  return (Array.isArray(text) ? text.join('\n') : text).slice(0, maxChars);
}
