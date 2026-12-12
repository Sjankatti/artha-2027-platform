'use client';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts';

const COLORS = ['#0B2A5B', '#E8A317', '#2F6FB3', '#4C9F70', '#B5534C', '#7A5EA8', '#3A8FA3', '#C27C2C'];

export function StatsCharts({ stats }: { stats: Record<string, unknown> }) {
  const byTrack = (stats.by_track ?? []) as { track: string; count: number }[];
  const byCat = (stats.by_category ?? []) as { category: string; count: number }[];
  const byCountry = (stats.by_country ?? []) as { country: string; count: number }[];
  const daily = (stats.daily_registrations ?? []) as { day: string; count: number }[];
  const box = 'rounded-lg border border-border p-4';
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className={box}><h3 className="mb-3 text-sm font-semibold">Daily registrations (60 days)</h3>
        <ResponsiveContainer width="100%" height={220}><LineChart data={daily}><CartesianGrid strokeDasharray="3 3" opacity={0.3} /><XAxis dataKey="day" fontSize={11} /><YAxis allowDecimals={false} fontSize={11} /><Tooltip /><Line type="monotone" dataKey="count" stroke="#0B2A5B" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div>
      <div className={box}><h3 className="mb-3 text-sm font-semibold">Submissions by track</h3>
        <ResponsiveContainer width="100%" height={220}><BarChart data={byTrack} layout="vertical" margin={{ left: 20 }}><CartesianGrid strokeDasharray="3 3" opacity={0.3} /><XAxis type="number" allowDecimals={false} fontSize={11} /><YAxis type="category" dataKey="track" width={160} fontSize={10} /><Tooltip /><Bar dataKey="count" fill="#E8A317" /></BarChart></ResponsiveContainer></div>
      <div className={box}><h3 className="mb-3 text-sm font-semibold">Registration categories</h3>
        <ResponsiveContainer width="100%" height={240}><PieChart><Pie data={byCat.filter((x) => x.count > 0)} dataKey="count" nameKey="category" outerRadius={80}>{byCat.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip /><Legend wrapperStyle={{ fontSize: 11 }} /></PieChart></ResponsiveContainer></div>
      <div className={box}><h3 className="mb-3 text-sm font-semibold">Participants by country</h3>
        <ResponsiveContainer width="100%" height={240}><BarChart data={byCountry}><CartesianGrid strokeDasharray="3 3" opacity={0.3} /><XAxis dataKey="country" fontSize={10} /><YAxis allowDecimals={false} fontSize={11} /><Tooltip /><Bar dataKey="count" fill="#2F6FB3" /></BarChart></ResponsiveContainer></div>
    </div>
  );
}
