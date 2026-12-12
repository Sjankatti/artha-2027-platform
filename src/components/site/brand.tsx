/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';

export function InstitutionBrand({ logo, name, tagline, href = '/', compact = false }: {
  logo?: string | null; name?: string | null; tagline?: string | null; href?: string; compact?: boolean;
}) {
  return (
    <Link href={href} className="flex items-center gap-3">
      <img src={logo || '/brand/dsu-logo.svg'} alt={`${name ?? 'Dayananda Sagar University'} logo`} className={compact ? 'h-9 w-auto' : 'h-12 w-auto'} />
      <span className="leading-tight">
        <span className={`block font-serif font-bold text-brand ${compact ? 'text-sm' : 'text-base'}`}>{name ?? 'Dayananda Sagar University'}</span>
        <span className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">{tagline ?? 'AI First University'}</span>
      </span>
    </Link>
  );
}
