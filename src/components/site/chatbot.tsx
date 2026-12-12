'use client';
import { useRef, useState } from 'react';
import { Bot, Send, X, Loader2 } from 'lucide-react';

type Msg = { role: 'user' | 'assistant'; content: string };

export function Chatbot({ conferenceId, acronym }: { conferenceId: string; acronym: string }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([{ role: 'assistant', content: `Hello! I can answer questions about ${acronym}: dates, registration, submission, tracks, speakers and certificates. Signed-in users can ask "What is the status of my paper?"` }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  async function send() {
    const q = input.trim(); if (!q || busy) return;
    const next = [...msgs, { role: 'user' as const, content: q }];
    setMsgs(next); setInput(''); setBusy(true);
    try {
      const r = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conferenceId, message: q, history: next.slice(-8) }) });
      const j = await r.json();
      setMsgs([...next, { role: 'assistant', content: j.answer ?? j.error ?? 'Sorry, something went wrong.' }]);
    } catch { setMsgs([...next, { role: 'assistant', content: 'Network error. Please try again.' }]); }
    setBusy(false);
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  }

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {open ? (
        <div className="flex h-[480px] w-[340px] flex-col overflow-hidden rounded-xl border border-border bg-background shadow-2xl sm:w-[380px]">
          <div className="flex items-center justify-between bg-brand px-4 py-3 text-white">
            <span className="flex items-center gap-2 font-medium"><Bot className="h-4 w-4" />{acronym} Assistant</span>
            <button onClick={() => setOpen(false)} aria-label="Close chat"><X className="h-4 w-4" /></button>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto p-3 text-sm">
            {msgs.map((m, i) => (
              <div key={i} className={m.role === 'user' ? 'ml-8 rounded-lg bg-brand px-3 py-2 text-white' : 'mr-8 whitespace-pre-wrap rounded-lg bg-muted px-3 py-2'}>{m.content}</div>
            ))}
            {busy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
            <div ref={endRef} />
          </div>
          <form className="flex gap-2 border-t border-border p-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <input value={input} onChange={(e) => setInput(e.target.value)} maxLength={500} placeholder="Ask a question…" aria-label="Your question"
              className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]" />
            <button className="rounded-md bg-brand px-3 text-white disabled:opacity-50" disabled={busy} aria-label="Send"><Send className="h-4 w-4" /></button>
          </form>
          <p className="px-3 pb-2 text-[10px] text-muted-foreground">AI assistant — answers come from official conference information. Verify critical details with the secretariat.</p>
        </div>
      ) : (
        <button onClick={() => setOpen(true)} className="flex items-center gap-2 rounded-full bg-brand px-4 py-3 text-sm font-medium text-white shadow-xl hover:opacity-90">
          <Bot className="h-5 w-5" /> Ask {acronym}
        </button>
      )}
    </div>
  );
}
