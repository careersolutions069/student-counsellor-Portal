"use server";
import { after } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { adminClient, configured, staffClient } from "@/lib/supabase/server";
import { hash } from "@/lib/session";
import { requestIp } from "@/lib/request-ip";
import type { ActionState } from "@/app/actions";
import { endSessionsAfterReset, type SignOutOutcome } from "@/lib/recovery";

/** Shown for every valid request, so the page never reveals whether an account exists or is active. */
const RESET_SENT =
  "If this email belongs to an active staff account, we’ve sent a link to choose a new password. It works once and expires in 1 hour. Check your inbox and spam folder.";
const UNAVAILABLE = "Password reset is unavailable right now. Please try again in a few minutes.";

export async function requestPasswordReset(_: ActionState, form: FormData): Promise<ActionState> {
  if (!configured()) return { error: UNAVAILABLE };
  const email = z.email().max(254).safeParse(String(form.get("email") || "").trim().toLowerCase());
  if (!email.success) return { error: "Enter your work email address." };
  const emailKey = hash(`recovery-email:${email.data}`);
  const ipKey = hash(`recovery-ip:${await requestIp()}`);
  // Decide and send after the response, so known and unknown addresses take the same time to answer.
  after(async () => {
    try {
      const { data: allowed, error } = await adminClient().rpc("allow_recovery_request", {
        email: email.data,
        email_key: emailKey,
        ip_key: ipKey,
      });
      if (error || !allowed) return;
      const auth = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
        auth: { persistSession: false, autoRefreshToken: false, flowType: "implicit" },
      });
      const sent = await auth.auth.resetPasswordForEmail(email.data);
      if (sent.error) console.error("Password reset email could not be sent", sent.error.status ?? "");
    } catch {
      console.error("Password reset request could not be processed");
    }
  });
  return { success: RESET_SENT };
}

export type ResetState = { error?: string; expired?: boolean; done?: boolean; signedOut?: SignOutOutcome };
const resetSchema = z
  .object({
    token_hash: z.string().regex(/^[A-Za-z0-9_-]{20,200}$/, "This reset link is incomplete. Open the link from your email again."),
    password: z.string().min(8, "Use at least 8 characters.").max(72, "Use 72 characters or fewer."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "The two passwords don’t match.", path: ["confirm"] });

export async function resetPassword(_: ResetState, form: FormData): Promise<ResetState> {
  if (!configured()) return { error: UNAVAILABLE };
  const parsed = resetSchema.safeParse(Object.fromEntries(form.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const client = await staffClient();
  const verified = await client.auth.verifyOtp({ token_hash: parsed.data.token_hash, type: "recovery" });
  if (verified.error || !verified.data.user)
    return { error: "This reset link has expired or has already been used. Request a new link to try again.", expired: true };
  // Recovery only changes the password. It never creates, reactivates or moves a staff account.
  const { data: staff } = await client.from("staff_profiles").select("id").eq("id", verified.data.user.id).eq("is_active", true).maybeSingle();
  if (!staff) {
    await client.auth.signOut({ scope: "local" });
    return { error: "This account can’t be reset here. Contact the owner of your portal.", expired: true };
  }
  const updated = await client.auth.updateUser({ password: parsed.data.password });
  if (updated.error) {
    await client.auth.signOut({ scope: "local" });
    return {
      error:
        updated.error.code === "same_password"
          ? "Choose a password that is different from your current one, then request a new link."
          : updated.error.code === "weak_password"
            ? "Choose a stronger password, then request a new link."
            : "Your password could not be updated. Request a new link and try again.",
      expired: true,
    };
  }
  // End every session, including any on another device, so the new password is needed everywhere.
  // The page reports only the sign-out Supabase confirmed.
  return { done: true, signedOut: await endSessionsAfterReset(client.auth) };
}
