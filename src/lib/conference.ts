import 'server-only';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { Conference, ConferenceDate } from '@/lib/types';

export const getConference = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from('conferences').select('*').eq('slug', slug).maybeSingle();
  if (!data) notFound();
  return data as Conference;
});

export const getDates = cache(async (conferenceId: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from('conference_dates').select('*').eq('conference_id', conferenceId).order('display_order');
  return (data ?? []) as ConferenceDate[];
});

export const getSettings = cache(async (conferenceId: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from('conference_settings').select('*').eq('conference_id', conferenceId).maybeSingle();
  return data;
});

export const getPage = cache(async (conferenceId: string, key: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from('conference_pages').select('*').eq('conference_id', conferenceId).eq('page_key', key).maybeSingle();
  return data as { title: string; body_md: string; status: string } | null;
});

/** Derived submission/registration state from configured dates + flags. */
export function windowState(dates: ConferenceDate[], settings: { submission_open?: boolean; registration_open?: boolean } | null) {
  const get = (k: string) => dates.find((d) => d.date_key === k)?.date_value;
  const now = Date.now();
  const subOpen = get('submission_open'), subClose = get('submission_deadline'), regClose = get('registration_deadline');
  const submissionOpen = (settings?.submission_open ?? true) && (!subOpen || now >= +new Date(subOpen)) && (!subClose || now <= +new Date(subClose));
  const registrationOpen = (settings?.registration_open ?? true) && (!regClose || now <= +new Date(regClose));
  const next = dates.filter((d) => +new Date(d.date_value) > now).sort((a, b) => +new Date(a.date_value) - +new Date(b.date_value))[0];
  return { submissionOpen, registrationOpen, nextDate: next ?? null, conferenceStart: get('conference_start') ?? null };
}
