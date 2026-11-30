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

/** Shown in every outcome: a session that is already open keeps its current sign-in until that expires. */
export const OPEN_SESSION_NOTE = "An already-open session may remain active until it expires.";

/** Plain wording for each outcome. The password is already saved in every case; this reports only what sign-out confirmed. */
export function resetDoneMessage(outcome: SignOutOutcome) {
  switch (outcome) {
    case "everywhere":
      return `You’ve been signed out on all devices. ${OPEN_SESSION_NOTE} Sign in with your work email and the new password to open your workspace.`;
    case "this_browser":
      return `You’ve been signed out on this browser, but we couldn’t confirm that your other devices were signed out. ${OPEN_SESSION_NOTE} Sign in with your work email and the new password. If you think someone else used your account, tell the portal owner.`;
    case "not_confirmed":
      return `We couldn’t confirm that you were signed out, so this browser may still be signed in. ${OPEN_SESSION_NOTE} Close this browser window, then sign in with your work email and the new password.`;
  }
}
