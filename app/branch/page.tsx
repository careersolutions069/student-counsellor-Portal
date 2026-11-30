export const dynamic = "force-dynamic";
import { StaffDashboard } from "@/components/staff-dashboard";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    branch?: string;
    q?: string;
    stage?: string;
    tab?: string;
    appt?: string;
    student?: string;
  }>;
}) {
  const params = await searchParams;
  const requested = Number(params.page || 1);
  const page =
    Number.isSafeInteger(requested) && requested > 0 && requested <= 1000000
      ? requested
      : 1;
  return <StaffDashboard role="centre_head" page={page} filters={params} />;
}
