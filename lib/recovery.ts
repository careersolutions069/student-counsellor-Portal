/** What signing out achieved after a password reset. */
export type SignOutOutcome = "everywhere" | "this_browser" | "not_confirmed";
type SignOutClient = { signOut(options: { scope: "global" | "local" }): Promise<{ error: unknown }> };

/**
 * End every session after a password reset. If that fails, at least end this browser's session.
 * Reports only what Supabase confirmed, so the page never claims more than happened.
 */
export async function endSessionsAfterReset(auth: SignOutClient): Promise<SignOutOutcome> {
  try {
    if (!(await auth.signOut({ scope: "global" })).error) return "everywhere";
  } catch {}
  console.error("Password reset: signing out all devices failed");
  try {
    if (!(await auth.signOut({ scope: "local" })).error) return "this_browser";
  } catch {}
  console.error("Password reset: signing out this browser failed");
  return "not_confirmed";
}

/**
 * Plain wording for each outcome. In every case the password is already saved, and Supabase Auth has ended
 * the other devices' sessions as part of the password change (verified locally), so they cannot renew their sign-in.
 * A device that is already open keeps its current sign-in token until it expires (JWT expiry, 1 hour).
 */
export function resetDoneMessage(outcome: SignOutOutcome) {
  switch (outcome) {
    case "everywhere":
      return "You’re signed out on all devices. Any device that was already open will ask for the new password within an hour. Sign in with your work email and the new password to open your workspace.";
    case "this_browser":
      return "You’re signed out on this browser. We couldn’t confirm the final sign-out on your other devices, but they will ask for the new password when their sign-in renews, within an hour. Sign in with your work email and the new password. If you think someone else used your account, tell the portal owner.";
    case "not_confirmed":
      return "We couldn’t sign you out on this browser, so it may still be signed in. Close this browser window, then sign in with your work email and the new password. Your other devices will ask for the new password when their sign-in renews, within an hour.";
  }
}
