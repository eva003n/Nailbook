import type { ReactNode } from "react";
import Logo from "@/components/layout/Logo";

/** The picture and column around logging in and choosing a password. */
export function LoginLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-surface text-ink md:grid-cols-2">
      <img src="/images/site/gallery-polish-wall.jpg" alt="" className="hidden h-full max-h-dvh w-full object-cover md:sticky md:top-0 md:block" />
      <main className="flex flex-col justify-center px-6 py-12 md:px-10">
        <div className="mx-auto w-full max-w-95">
          <div className="mb-9"><Logo size={26} /></div>
          {children}
        </div>
      </main>
    </div>
  );
}
