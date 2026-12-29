import { cn } from "@/lib/cn";

interface AvatarProps {
  name: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

const TINTS = [
  "bg-avatar-1-bg text-avatar-1-fg",
  "bg-avatar-2-bg text-avatar-2-fg",
  "bg-avatar-3-bg text-avatar-3-fg",
  "bg-avatar-4-bg text-avatar-4-fg",
  "bg-avatar-5-bg text-avatar-5-fg",
];

function tintForName(name: string) {
  const hash = name.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return TINTS[hash % TINTS.length];
}

const sizeClasses = {
  sm: "h-9 w-9 text-sm",
  md: "h-10.5 w-10.5 text-[0.9375rem]",
  lg: "h-13.5 w-13.5 text-lg",
  xl: "h-15 w-15 text-xl",
};

/** A nail with the person's initial: round top, flat base. */
export default function Avatar({ name, size = "md", className }: AvatarProps) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-t-full rounded-b-[4px] font-bold",
        tintForName(name),
        sizeClasses[size],
        className,
      )}
      aria-hidden="true"
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
