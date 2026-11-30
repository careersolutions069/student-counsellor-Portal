import { AuthCard } from "@/components/auth-card";
import { ResetPasswordForm } from "@/components/reset-password-form";
export const metadata = { title: "Choose a new password | The Career Solutions" };
export default function Page() {
  return (
    <AuthCard title="Choose a new password" intro="Use at least 8 characters. You’ll sign in with this password from now on.">
      <ResetPasswordForm />
    </AuthCard>
  );
}
