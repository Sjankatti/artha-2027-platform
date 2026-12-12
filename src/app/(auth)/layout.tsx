import { InstitutionBrand } from '@/components/site/brand';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hero-pattern hidden flex-col justify-between p-12 text-white lg:flex">
        <div className="rounded-lg bg-white/95 p-3 self-start"><InstitutionBrand /></div>
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-accent">Conference Management Platform</p>
          <h1 className="mt-3 text-4xl font-bold">Submit, review, publish and certify — in one place.</h1>
          <p className="mt-4 max-w-md text-white/75">Authors, reviewers, editors and organisers of Dayananda Sagar University conferences sign in here.</p>
        </div>
        <p className="text-xs text-white/50">Dayananda Sagar University · AI First University</p>
      </div>
      <div className="flex items-center justify-center p-6"><div className="w-full max-w-md">{children}</div></div>
    </div>
  );
}
