import { useEffect } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import Logo from "@/components/layout/Logo";
import { cn } from "@/lib/cn";
import { SALON } from "@/pages/site/siteContent";

/** Shared width for every public section. */
export function SiteContainer({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("mx-auto w-full max-w-290 px-4 md:px-8", className)}>{children}</div>;
}

interface SiteButtonLinkProps {
  to: string;
  variant?: "primary" | "light" | "outline-light" | "secondary";
  children: React.ReactNode;
  className?: string;
}

/** A link that looks like a button. */
export function SiteButtonLink({ to, variant = "primary", className, children }: SiteButtonLinkProps) {
  return (
    <Link
      to={to}
      className={cn(
        "inline-flex min-h-12 items-center justify-center rounded-(--radius-lg) px-6 font-semibold transition-colors",
        variant === "primary" && "bg-plum-strong text-white hover:bg-plum-hover",
        variant === "secondary" && "border border-border-strong bg-surface text-ink hover:bg-petal",
        variant === "light" && "bg-white text-ground hover:bg-[#f5e9f0]",
        variant === "outline-light" && "border border-on-ground-2/50 text-on-ground hover:bg-ground-2",
        className,
      )}
    >
      {children}
    </Link>
  );
}

const HOME_LINKS = [
  { to: "/#services", label: "Services" },
  { to: "/#how", label: "How it works" },
  { to: "/#visit", label: "Visit us" },
];

function SiteHeader() {
  const { pathname } = useLocation();
  const link = "flex min-h-11 items-center text-[0.9375rem] font-medium text-on-ground hover:underline";
  return (
    <header className="bg-ground">
      <SiteContainer className="flex min-h-18 items-center justify-between gap-4">
        <Link to="/" aria-label={`${SALON.name} home`}><Logo onDark size={24} /></Link>
        <nav aria-label="Main" className="flex items-center gap-4.5 md:gap-6">
          {pathname === "/" && HOME_LINKS.map((l) => <Link key={l.to} to={l.to} className={cn(link, "hidden lg:flex")}>{l.label}</Link>)}
          <Link to="/faq" className={cn(link, pathname === "/" && "hidden sm:flex")}>Questions</Link>
          {pathname !== "/my-booking" && <Link to="/my-booking" className={cn(link, pathname !== "/" && "hidden sm:flex")}>My booking</Link>}
          {pathname !== "/" && <SiteButtonLink to="/book" variant="light" className="min-h-11 px-4 text-[0.9375rem]">Book now</SiteButtonLink>}
        </nav>
      </SiteContainer>
    </header>
  );
}

function SiteFooter() {
  return (
    <footer id="visit" className="bg-ground text-on-ground">
      <SiteContainer className="grid gap-9 py-12 md:grid-cols-[1.9fr_1fr_1fr] md:py-15">
        <div>
          <p className="mb-4 font-display text-[1.75rem] font-bold tracking-[-0.02em]">Ready when you are</p>
          <SiteButtonLink to="/book" variant="light">Book now</SiteButtonLink>
        </div>
        <address className="leading-relaxed not-italic">
          <strong className="mb-1 block">Find us</strong>
          {SALON.address}
          <br />
          {SALON.area}
          <br />
          {SALON.phone}
        </address>
        <div className="leading-relaxed">
          <strong className="mb-1 block">Opening hours</strong>
          {SALON.hoursLines.map((line) => <span key={line} className="block">{line}</span>)}
        </div>
      </SiteContainer>
      <SiteContainer className="flex flex-wrap gap-x-6 border-t border-ground-line py-4 text-[0.9375rem] text-on-ground-2">
        <Link to="/faq" className="flex min-h-11 items-center hover:underline">Questions</Link>
        <Link to="/my-booking" className="flex min-h-11 items-center hover:underline">My booking</Link>
        <Link to="/admin/login" className="flex min-h-11 items-center hover:underline">Staff login</Link>
      </SiteContainer>
    </footer>
  );
}

/** Public website: header, page, footer. */
export function SiteLayout() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash]);

  return (
    <div className="flex min-h-dvh flex-col bg-surface font-sans text-ink">
      <a href="#site-main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-50 focus:rounded-(--radius-md) focus:bg-surface focus:px-4 focus:py-2">
        Skip to content
      </a>
      <SiteHeader />
      <main id="site-main" className="flex-1"><Outlet /></main>
      <SiteFooter />
    </div>
  );
}
