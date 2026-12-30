import { forwardRef, useId, useState, type ChangeEvent, type FocusEvent, type InputHTMLAttributes } from "react";
import { clsx } from "clsx";
import { COUNTRY_CODE, phoneProblem, tidyPhone } from "@/lib/phone";

interface PhoneFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "inputMode" | "placeholder"> {
  label: string;
  /** From the form, for example when it is submitted empty */
  error?: string;
}

/** A Kenyan mobile number, with +254 fixed in front. Mistakes are explained on leaving, not while typing. */
export const PhoneField = forwardRef<HTMLInputElement, PhoneFieldProps>(
  ({ label, error, id, value, onChange, onBlur, onKeyDown, ...props }, ref) => {
    const ownId = useId();
    const inputId = id ?? ownId;
    const [isTyping, setIsTyping] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const shown = isTyping ? undefined : (error ?? (value === "" ? undefined : (problem ?? undefined)));

    const check = (typed: string) => {
      setIsTyping(false);
      setProblem(typed.trim() ? phoneProblem(typed) : null);
    };

    const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
      const field = e.target;
      // Tidying moves the cursor to the end, so a change in the middle waits until they leave
      const isFocused = document.activeElement === field;
      const isEditingMiddle = isFocused && field.selectionStart !== field.value.length;
      if (!isEditingMiddle) {
        const tidy = tidyPhone(field.value);
        if (tidy !== field.value) field.value = tidy;
      }
      // A browser can fill the field without anyone being in it, so nobody will leave it either
      if (isFocused) setIsTyping(true);
      else check(field.value);
      onChange?.(e);
    };

    const handleBlur = (e: FocusEvent<HTMLInputElement>) => {
      const tidy = tidyPhone(e.target.value);
      if (tidy !== e.target.value) {
        e.target.value = tidy;
        onChange?.(e);
      }
      check(tidy);
      onBlur?.(e);
    };

    return (
      <div className="flex flex-col">
        <label htmlFor={inputId} className="mb-1.5 text-sm font-semibold text-ink">{label}</label>
        <div className={clsx("phone-field", shown && "error")}>
          <span id={`${inputId}-code`} className="flex shrink-0 items-center border-r border-inherit bg-petal px-3.5 font-semibold">{COUNTRY_CODE}</span>
          <input
            ref={ref}
            id={inputId}
            type="tel"
            inputMode="tel"
            placeholder="712 345 678"
            value={value}
            aria-invalid={Boolean(shown)}
            aria-describedby={clsx(`${inputId}-code`, shown && `${inputId}-error`)}
            onChange={handleChange}
            onBlur={handleBlur}
            onKeyDown={(e) => {
              if (e.key === "Enter") check(e.currentTarget.value);
              onKeyDown?.(e);
            }}
            {...props}
          />
        </div>
        {shown && <p id={`${inputId}-error`} role="alert" className="mt-1.5 text-sm font-semibold text-error">{shown}</p>}
      </div>
    );
  },
);
PhoneField.displayName = "PhoneField";
