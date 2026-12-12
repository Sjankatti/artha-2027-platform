import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

export type Provider = 'openai' | 'gemini' | 'ollama';
export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }
export interface LlmConfig { provider: Provider; model: string; temperature: number; ollamaBaseUrl?: string }

/** Resolve provider config: conference override → platform default → environment. Keys always from env. */
export async function getLlmConfig(conferenceId?: string | null): Promise<LlmConfig> {
  let row: { provider: Provider; chat_model: string; temperature: number; ollama_base_url: string | null; is_enabled: boolean } | null = null;
  try {
    const db = createAdminClient();
    if (conferenceId) row = (await db.from('ai_provider_settings').select('*').eq('conference_id', conferenceId).maybeSingle()).data;
    if (!row) row = (await db.from('ai_provider_settings').select('*').is('conference_id', null).maybeSingle()).data;
  } catch { /* fall back to env */ }
  if (row && !row.is_enabled) throw new Error('AI features are disabled for this conference');
  const provider = (row?.provider ?? process.env.AI_DEFAULT_PROVIDER ?? 'openai') as Provider;
  const defaults: Record<Provider, string> = {
    openai: process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
    gemini: process.env.GEMINI_MODEL ?? 'gemini-1.5-flash',
    ollama: process.env.OLLAMA_MODEL ?? 'llama3.1',
  };
  return {
    provider,
    model: row?.chat_model && row.provider === provider ? row.chat_model : defaults[provider],
    temperature: Number(row?.temperature ?? 0.2),
    ollamaBaseUrl: row?.ollama_base_url ?? process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434',
  };
}

export async function chat(messages: ChatMessage[], opts: { conferenceId?: string | null; userId?: string | null; feature: string; json?: boolean }) {
  const cfg = await getLlmConfig(opts.conferenceId);
  const started = Date.now();
  let text = '', inTok: number | undefined, outTok: number | undefined;
  try {
    if (cfg.provider === 'openai') {
      if (!process.env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is not set');
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: cfg.model, temperature: cfg.temperature, messages,
          ...(opts.json ? { response_format: { type: 'json_object' } } : {}) }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error?.message ?? `OpenAI ${r.status}`);
      text = j.choices?.[0]?.message?.content ?? ''; inTok = j.usage?.prompt_tokens; outTok = j.usage?.completion_tokens;
    } else if (cfg.provider === 'gemini') {
      if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not set');
      const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n');
      const contents = messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({ contents, systemInstruction: system ? { parts: [{ text: system }] } : undefined,
          generationConfig: { temperature: cfg.temperature, ...(opts.json ? { responseMimeType: 'application/json' } : {}) } }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error?.message ?? `Gemini ${r.status}`);
      text = j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
      inTok = j.usageMetadata?.promptTokenCount; outTok = j.usageMetadata?.candidatesTokenCount;
    } else {
      const r = await fetch(`${cfg.ollamaBaseUrl}/api/chat`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: cfg.model, messages, stream: false, options: { temperature: cfg.temperature }, ...(opts.json ? { format: 'json' } : {}) }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? `Ollama ${r.status}`);
      text = j.message?.content ?? ''; inTok = j.prompt_eval_count; outTok = j.eval_count;
    }
    await log(true);
    return text;
  } catch (e) {
    await log(false, e instanceof Error ? e.message : String(e));
    throw e;
  }
  async function log(success: boolean, error?: string) {
    try {
      await createAdminClient().from('ai_usage_logs').insert({
        conference_id: opts.conferenceId ?? null, user_id: opts.userId ?? null, feature: opts.feature,
        provider: cfg.provider, model: cfg.model, input_tokens: inTok, output_tokens: outTok,
        latency_ms: Date.now() - started, success, error,
      });
    } catch { /* logging must never break the request */ }
  }
}

export function parseJson<T>(text: string): T {
  const m = text.match(/\{[\s\S]*\}/);
  return JSON.parse(m ? m[0] : text) as T;
}
