"use client";
import { useActionState } from "react";
import { LoaderCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { requestPasswordReset } from "@/app/forgot-password/actions";
export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, {});
  if (state.success)
    return (
      <div role="status" className="space-y-2 rounded-xl bg-success-bg p-4 text-[15px] text-success">
        <p className="font-semibold">Check your email</p>
        <p>{state.success}</p>
        <p className="text-sm">Open the link on this device or any device, then choose your new password. After that, sign in with your work email and the new password.</p>
      </div>
    );
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="recovery-email" className="block text-sm font-semibold text-ink">Work email</label>
        <Input id="recovery-email" name="email" type="email" autoComplete="username" required maxLength={254} className="h-[52px]" placeholder="you@careersolution.in" />
      </div>
      {state.error && <p role="alert" className="rounded-xl border border-[#F4C7C1] bg-danger-bg p-3 text-sm text-danger-text">{state.error}</p>}
      <Button type="submit" disabled={pending} aria-busy={pending} className="h-[52px] w-full rounded-xl text-base">
        {pending && <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {pending ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}
