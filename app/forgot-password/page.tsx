import { AuthCard } from "@/components/auth-card";
import { ForgotPasswordForm } from "@/components/forgot-password-form";
export const metadata = { title: "Reset your password | The Career Solutions" };
export default function Page() {
  return (
    <AuthCard
      title="Reset your staff password"
      intro="For the owner, centre heads and tele-counsellors. Enter your work email and we’ll send a link to choose a new password."
    >
      <ForgotPasswordForm />
      <p className="text-sm text-muted">Students sign in with a registration number and date of birth, not a password. Ask your branch to resend your login slip.</p>
    </AuthCard>
  );
}
