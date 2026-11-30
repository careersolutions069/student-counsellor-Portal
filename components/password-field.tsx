"use client";
import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
export function PasswordField({
  label,
  name,
  autoComplete = "current-password",
  aside,
  minLength,
}: {
  label: string;
  name: string;
  autoComplete?: "current-password" | "new-password";
  /** Shown at the end of the label row, e.g. a "Forgot password?" link. */
  aside?: React.ReactNode;
  minLength?: number;
}) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="block text-sm font-semibold text-ink">
          {label}
        </label>
        {aside}
      </div>
      <div className="relative">
        <Input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          minLength={minLength}
          required
          className="h-[52px] pr-20"
        />
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          onClick={() => setVisible((value) => !value)}
          className="absolute right-1 top-1 h-11 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-teal-soft"
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}
