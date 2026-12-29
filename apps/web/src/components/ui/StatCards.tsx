import Skeleton from "@/components/ui/Skeleton";

/** Up to four figures in one card, two by two on a phone. */
export function StatCards({ items, loading }: { items: { label: string; value: string }[]; loading?: boolean }) {
  return (
    <dl className="grid grid-cols-2 gap-y-4 rounded-(--radius-panel) border border-line bg-surface p-5 md:flex md:gap-y-0">
      {items.map((item) => (
        <div key={item.label} className="min-w-0 border-line pr-3 even:border-l even:pl-5 md:flex-1 md:border-l md:pl-5 md:first:border-l-0 md:first:pl-0">
          <dt className="text-sm text-ink-2 md:text-[0.9375rem]">{item.label}</dt>
          <dd className="mt-0.5 font-display text-[1.375rem] leading-8 font-bold tracking-[-0.02em] text-ink tabular-nums lg:text-[1.75rem] lg:leading-9">
            {loading ? <Skeleton width={90} height={26} className="mt-1" /> : item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
