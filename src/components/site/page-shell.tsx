export function PageShell({ title, eyebrow, children, intro }: { title: string; eyebrow?: string; intro?: string; children: React.ReactNode }) {
  return (
    <>
      <section className="hero-pattern text-white">
        <div className="mx-auto max-w-7xl px-4 py-12">
          {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.25em] text-accent">{eyebrow}</p>}
          <h1 className="mt-2 text-3xl font-bold md:text-4xl">{title}</h1>
          {intro && <p className="mt-3 max-w-3xl text-white/80">{intro}</p>}
        </div>
      </section>
      <div className="mx-auto max-w-7xl px-4 py-10">{children}</div>
    </>
  );
}
