"use client";
import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/password-field";
import { resetPassword, type ResetState } from "@/app/forgot-password/actions";
import { resetDoneMessage } from "@/lib/recovery";
export function ResetPasswordForm() {
  // The one-time token arrives after "#" so it never reaches the server until the form is submitted.
  const router = useRouter();
  const [token, setToken] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const value = params.get("type") === "recovery" ? params.get("token_hash") : null;
    // Keep the first token read; a second run (after the address is cleaned) must not discard it.
    setToken((previous) => previous || value);
    // Remove the token from the address through the router, so it never restores the old address.
    if (value) router.replace(window.location.pathname, { scroll: false });
  }, [router]);
  const [state, action, pending] = useActionState<ResetState, FormData>(resetPassword, {});
  if (token === undefined) return <p className="text-muted">Checking your link…</p>;
  if (state.done)
    return (
      <div role="status" className={`space-y-3 rounded-xl p-4 text-[15px] ${state.signedOut === "everywhere" ? "bg-success-bg text-success" : "border border-[#FFC9B8] bg-marigold-50 text-marigold-text"}`}>
        <p className="font-semibold">Your password has been updated.</p>
        <p>{resetDoneMessage(state.signedOut ?? "not_confirmed")}</p>
        <Button asChild className="w-full"><Link href="/login?tab=staff">Go to Staff Login</Link></Button>
      </div>
    );
  if (!token || state.expired)
    return (
      <div role="alert" className="space-y-3 rounded-xl border border-[#FFC9B8] bg-marigold-50 p-4 text-[15px] text-marigold-text">
        <p className="font-semibold">{state.expired ? "This link can’t be used" : "Open the link from your email"}</p>
        <p>{state.error || "This page needs the link from your password reset email. Links work once and expire after 1 hour."}</p>
        <Button asChild variant="outline" className="w-full"><Link href="/forgot-password">Request a new link</Link></Button>
      </div>
    );
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token_hash" value={token} />
      <PasswordField label="New password" name="password" autoComplete="new-password" minLength={8} />
      <PasswordField label="Confirm new password" name="confirm" autoComplete="new-password" minLength={8} />
      {state.error && <p role="alert" className="rounded-xl border border-[#F4C7C1] bg-danger-bg p-3 text-sm text-danger-text">{state.error}</p>}
      <Button type="submit" disabled={pending} aria-busy={pending} className="h-[52px] w-full rounded-xl text-base">
        {pending && <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {pending ? "Saving…" : "Save new password"}
      </Button>
    </form>
  );
}
