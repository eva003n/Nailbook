import { SiteContainer } from "@/components/site/SiteLayout";
import { usePublicBookingRules } from "./hooks/usePublic";
import { questions } from "./siteContent";

export function FaqPage() {
  const rules = usePublicBookingRules();
  return (
    <SiteContainer className="pt-12 pb-20">
      <h1 className="mb-8 font-display text-[2.25rem] leading-tight font-bold tracking-[-0.03em] md:text-[2.875rem]">Questions people ask</h1>
      {questions(rules.data).map((group) => (
        <section key={group.title} className="grid gap-5 border-t border-line py-7 md:grid-cols-[1fr_2fr]">
          <h2 className="font-display text-xl font-semibold">{group.title}</h2>
          <dl className="flex flex-col gap-6">
            {group.items.map((item) => (
              <div key={item.q}>
                <dt className="font-semibold">{item.q}</dt>
                <dd className="mt-1 leading-relaxed text-ink-2">{item.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </SiteContainer>
  );
}
