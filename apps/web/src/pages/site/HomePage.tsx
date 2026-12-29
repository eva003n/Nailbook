import { Link } from "react-router-dom";
import { SiteButtonLink, SiteContainer } from "@/components/site/SiteLayout";
import ErrorState from "@/components/ui/ErrorState";
import NailSwatch from "@/components/ui/NailSwatch";
import Skeleton from "@/components/ui/Skeleton";
import { formatKes } from "@/lib/format";
import { usePublicBookingRules, usePublicServices } from "./hooks/usePublic";
import { PHOTOS, SALON, bookingRules, bookingSteps, groupServices } from "./siteContent";

const heading = "font-display text-[1.875rem] leading-tight font-bold tracking-[-0.03em] md:text-[2.625rem]";

export function HomePage() {
  const services = usePublicServices();
  const rules = usePublicBookingRules().data;
  return (
    <>
      <section className="bg-ground text-on-ground">
        <SiteContainer className="grid items-center gap-9 pt-6 md:grid-cols-[1fr_0.9fr] md:gap-14 md:pt-9">
          <div className="md:pb-14">
            <h1 className="max-w-115 font-display text-[2.75rem] leading-[1.05] font-bold tracking-[-0.03em] lg:text-[4.125rem]">
              Beautiful nails, at a time kept for you
            </h1>
            <p className="mt-4 max-w-105 text-lg leading-relaxed text-on-ground-2">
              Choose your service, your technician and a time in {SALON.area}.
              {rules && (rules.depositsEnabled ? ` A ${rules.depositPercent}% M-Pesa deposit holds your place.` : " Pay with M-Pesa or at the salon.")}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <SiteButtonLink to="/book" variant="light">Book now</SiteButtonLink>
              <SiteButtonLink to="/#services" variant="outline-light">See prices</SiteButtonLink>
            </div>
            <p className="mt-6 text-[0.9375rem] text-on-ground-2">Open {SALON.hours}</p>
          </div>
          <img
            src={PHOTOS.hero.src}
            alt={PHOTOS.hero.alt}
            style={{ objectPosition: PHOTOS.hero.position }}
            className="aspect-[0.92] w-full rounded-t-full object-cover max-md:mx-auto max-md:max-w-90"
          />
        </SiteContainer>
      </section>

      <section id="services">
        <SiteContainer className="py-14 md:py-20">
          <h2 className={heading}>Services and prices</h2>
          <p className="mt-2 max-w-130 text-[1.0625rem] text-ink-2">The price you see is the price you pay. You can combine services in one visit.</p>
          {services.isError ? (
            <ErrorState heading="We couldn't load the prices" message="Check your connection and try again." onRetry={() => void services.refetch()} />
          ) : services.isLoading ? (
            <Skeleton height={360} className="mt-9" />
          ) : (
            <div className="mt-9 grid gap-x-6.5 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {groupServices(services.data ?? []).map((g) => (
                <div key={g.category}>
                  <img src={g.photo.src} alt={g.photo.alt} loading="lazy" style={{ objectPosition: g.photo.position }} className="aspect-[0.89] w-full rounded-t-full object-cover" />
                  <h3 className="mt-6 flex items-center gap-2.5 font-display text-[1.375rem] font-semibold">
                    <NailSwatch color={g.color} width={13} height={19} />
                    {g.label}
                  </h3>
                  <p className="mt-1.5 mb-3 text-[0.9375rem] text-ink-2">{g.blurb}</p>
                  <ul>
                    {g.services.map((s) => (
                      <li key={s.id} className="border-t border-line">
                        <Link to={`/book?service=${s.id}`} className="flex min-h-11.5 items-center justify-between gap-3 text-[0.9375rem] hover:text-plum-deep">
                          <span className="hover:underline">{s.name}</span>
                          <strong className="font-semibold whitespace-nowrap">{formatKes(s.priceKes)}</strong>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </SiteContainer>
      </section>

      <section id="how" className="bg-petal">
        <SiteContainer className="py-14 md:py-18">
          <h2 className={heading}>Booked in under three minutes</h2>
          <ol className="mt-9 grid gap-7 sm:grid-cols-2 lg:grid-cols-4">
            {bookingSteps(rules).map((step) => (
              <li key={step.title}>
                <h3 className="font-display text-xl font-semibold">{step.title}</h3>
                <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-2">{step.text}</p>
              </li>
            ))}
          </ol>
        </SiteContainer>
      </section>

      <section>
        <SiteContainer className="grid items-center gap-9 py-14 md:grid-cols-[0.93fr_1fr] md:gap-16 md:py-20">
          <img src={PHOTOS.technician.src} alt={PHOTOS.technician.alt} loading="lazy" className="aspect-[1.18] w-full rounded-(--radius-panel) object-cover" />
          <div>
            <h2 className={heading}>{rules?.depositsEnabled ? "Deposit rules, before you pay" : "Good to know, before you book"}</h2>
            <dl className="mt-5">
              {bookingRules(rules).map((r) => (
                <div key={r.label} className="grid gap-x-4 border-t border-line py-4 sm:grid-cols-[10.5rem_1fr]">
                  <dt className="font-semibold">{r.label}</dt>
                  <dd className="text-ink-2">{r.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </SiteContainer>
      </section>
    </>
  );
}
