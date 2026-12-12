import 'server-only';
import nodemailer from 'nodemailer';
import { createAdminClient } from '@/lib/supabase/admin';
import { renderTemplate, escapeHtml } from '@/lib/utils';

export interface OutgoingEmail { to: string; toName?: string | null; subject: string; html: string }

export async function sendEmail(msg: OutgoingEmail): Promise<{ id?: string; provider: string }> {
  const provider = process.env.EMAIL_PROVIDER ?? 'console';
  const from = process.env.EMAIL_FROM ?? 'no-reply@example.edu';
  if (provider === 'resend') {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, html: msg.html }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Resend ${res.status}: ${JSON.stringify(body)}`);
    return { id: body.id, provider };
  }
  if (provider === 'smtp') {
    const t = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT ?? 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    const info = await t.sendMail({ from, to: msg.to, subject: msg.subject, html: msg.html });
    return { id: info.messageId, provider };
  }
  console.info(`[email:console] to=${msg.to} subject=${msg.subject}`);
  return { provider: 'console' };
}

function wrap(html: string, conferenceName: string) {
  return `<div style="font-family:Georgia,serif;max-width:640px;margin:auto;border-top:4px solid #0B2A5B;padding:24px">
  <div style="font-size:13px;color:#E8A317;letter-spacing:1px">DAYANANDA SAGAR UNIVERSITY · AI FIRST UNIVERSITY</div>
  <h2 style="color:#0B2A5B;margin:6px 0 18px">${escapeHtml(conferenceName)}</h2>${html}
  <p style="color:#777;font-size:12px;margin-top:28px">This is an automated message from the ${escapeHtml(conferenceName)} conference system.</p></div>`;
}

/**
 * Process the notification queue: render templates, send, log. Called by a cron job
 * (POST /api/notifications/process with CRON_SECRET) and opportunistically after admin actions.
 */
export async function processQueue(limit = 50) {
  const db = createAdminClient();
  const { data: items } = await db.from('notification_queue').select('*')
    .eq('status', 'queued').lte('send_after', new Date().toISOString()).order('created_at').limit(limit);
  let sent = 0, failed = 0;
  for (const item of items ?? []) {
    await db.from('notification_queue').update({ status: 'sending', attempts: item.attempts + 1 }).eq('id', item.id).eq('status', 'queued');
    try {
      const { data: conf } = await db.from('conferences').select('title, acronym, start_date, end_date').eq('id', item.conference_id).maybeSingle();
      const vars = { conference_name: conf?.acronym ?? '', conference_dates: `${conf?.start_date ?? ''} – ${conf?.end_date ?? ''}`, ...item.variables };
      let subject = item.subject, body = item.body_html;
      if (item.template_key && !body) {
        const { data: tpl } = await db.from('email_templates').select('subject, body_html, is_active')
          .eq('conference_id', item.conference_id).eq('template_key', item.template_key).maybeSingle();
        if (tpl && !tpl.is_active) { await db.from('notification_queue').update({ status: 'cancelled' }).eq('id', item.id); continue; }
        subject = renderTemplate(tpl?.subject ?? subject, vars);
        body = renderTemplate(tpl?.body_html ?? `<p>${escapeHtml(subject)}</p>`, vars, true);
      } else {
        subject = renderTemplate(subject, vars);
        body = renderTemplate(body, vars, true);
      }
      const r = await sendEmail({ to: item.to_email, toName: item.to_name, subject, html: wrap(body, conf?.title ?? 'Conference') });
      await db.from('notification_queue').update({ status: 'sent', subject, last_error: null }).eq('id', item.id);
      await db.from('email_delivery_logs').insert({ queue_id: item.id, conference_id: item.conference_id, provider: r.provider, provider_message_id: r.id, to_email: item.to_email, status: 'sent' });
      sent++;
    } catch (e) {
      const err = e instanceof Error ? e.message : String(e);
      await db.from('notification_queue').update({ status: item.attempts + 1 >= 3 ? 'failed' : 'queued', last_error: err,
        send_after: new Date(Date.now() + 5 * 60_000).toISOString() }).eq('id', item.id);
      await db.from('email_delivery_logs').insert({ queue_id: item.id, conference_id: item.conference_id, to_email: item.to_email, status: 'failed', error: err });
      failed++;
    }
  }
  return { processed: items?.length ?? 0, sent, failed };
}
