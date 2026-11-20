// A titled list on the Stats page. `empty`, if given, is shown instead of the list.
export default function StatsSection({ title, empty, children }: { title: string; empty?: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-sm font-medium tracking-wide text-neutral-500 uppercase">{title}</h2>
      {empty ? <p className="text-sm text-neutral-500">{empty}</p> : <div className="space-y-2">{children}</div>}
    </section>
  );
}
