import NailSwatch from "@/components/ui/NailSwatch";

interface LogoProps {
  size?: number;
  showWord?: boolean;
  /** On the dark plum menu and website header */
  onDark?: boolean;
}

/** "nailbook" wordmark with the nail-shaped mark. */
export default function Logo({ size = 22, showWord = true, onDark = false }: LogoProps) {
  return (
    <span
      className={`flex items-center gap-2.5 font-display font-bold tracking-[-0.03em] ${onDark ? "text-on-ground" : "text-ink"}`}
      style={{ fontSize: size }}
    >
      <NailSwatch color={onDark ? "var(--color-nail)" : "var(--color-plum)"} width={Math.round(size * 0.7)} height={size} />
      {showWord && <span>nailbook</span>}
    </span>
  );
}
