import { NextResponse } from 'next/server';
export function GET() { return NextResponse.json({ ok: true, service: 'artha-conference-platform', time: new Date().toISOString() }); }
