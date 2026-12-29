import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/cn";

const classes =
  "-mx-2 inline-flex min-h-11 items-center gap-1.5 rounded-(--radius-md) px-2 text-[0.9375rem] font-semibold text-plum-deep hover:bg-petal disabled:cursor-not-allowed disabled:opacity-50";

export function TextButton({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={cn(classes, className)} {...props} />;
}

export function TextLink({ to, children, className, label }: { to: string; children: ReactNode; className?: string; label?: string }) {
  return (
    <Link to={to} className={cn(classes, className)} aria-label={label}>
      {children}
    </Link>
  );
}
