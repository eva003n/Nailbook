import { useId, type ComponentProps } from "react";

interface TextAreaProps extends ComponentProps<"textarea"> {
  label: string;
}

export function TextArea({ label, ...props }: TextAreaProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink">{label}</label>
      <textarea
        id={id}
        rows={3}
        className="rounded-(--radius-md) border border-border-strong bg-surface px-4 py-3 text-base text-ink focus:border-plum focus:ring-1 focus:ring-plum focus:outline-none"
        {...props}
      />
    </div>
  );
}
