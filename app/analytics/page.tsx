export const dynamic = "force-dynamic";
import { requireStaff } from "@/lib/auth";
import { Shell, PageTitle } from "@/components/shell";
import { managementNav } from "@/lib/management-nav";
import { analyticsPeriod, formatPeriod, type Analytics, type QueueKind } from "@/lib/analytics";
import { ActionsToday, AnalyticsFilters, BranchTable, CallerTable, Definitions, ScopeBar, SummaryCards, TrendChart } from "@/components/analytics-view";
import Link from "next/link";
import { z } from "zod";

export default async function Page({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string; branch?: string }> }) {
  // Management only: tele-counsellors are sent to their own desk by requireStaff.
  const { client, staff } = await requireStaff(["owner", "centre_head"]);
  const owner = staff.role === "owner";
  const params = await searchParams;
  const period = analyticsPeriod(params);
  // A Centre Head always sees their own branch, whatever the address says; the database enforces the same.
  const requested = z.uuid().safeParse(params.branch);
  const branch = owner ? (requested.success ? requested.data : undefined) : staff.branch_id!;
  const [result, branchList] = await Promise.all([
    client.rpc("management_analytics", { from_day: period.from, to_day: period.to, selected_branch: branch ?? null }),
    client.from("branches").select("id,name,is_active").order("is_active", { ascending: false }).order("name"),
  ]);
  if (result.error || !result.data) throw new Error("Unable to load analytics.");
  const data = result.data as Analytics;
  const single = data.branches.length === 1 && Boolean(data.scope);
  const scopeLabel = data.scope ? data.branches[0]?.name || "Branch" : "All branches";
  const queueHref = (kind: QueueKind) => `/analytics/queue?kind=${kind}${owner && branch ? `&branch=${branch}` : ""}`;
  return (
    <Shell name={staff.full_name} role={owner ? "Owner" : "Centre Head"} branch={owner ? undefined : scopeLabel} nav={managementNav(owner ? "owner" : "centre_head", "analytics")}>
      <PageTitle eyebrow={owner ? "Owner" : scopeLabel} title="Analytics" text="How enquiries, calls and visits are moving, with what needs doing today." />
      <ScopeBar label={scopeLabel} period={formatPeriod(period.from, period.to)} />
      <AnalyticsFilters range={period.range} from={period.from} to={period.to} branch={branch} branches={owner ? branchList.data || [] : undefined} invalid={"invalid" in period} />
      <SummaryCards current={data.total.current} previous={data.total.previous} />
      <p className="-mt-2 text-xs text-muted">Compared with {formatPeriod(data.previous_from, data.previous_to)}.</p>
      <ActionsToday actions={data.actions} queueHref={queueHref} followupsHref={owner ? undefined : "/branch/calling"} />
      <TrendChart trend={data.trend} />
      <BranchTable branches={data.branches} total={data.total.current} single={single} />
      {single && <CallerTable callers={data.callers} to={period.to} />}
      <p className="text-sm">
        More detail:{" "}
        <Link className="font-semibold text-primary" href="/calling-report">Daily Reports</Link>
        {owner && <> · <Link className="font-semibold text-primary" href={`/owner?tab=reports&period=custom&from=${period.from}&to=${period.to}${branch ? `&branch=${branch}` : ""}`}>Conversion &amp; Revenue Reports for these dates</Link></>}
      </p>
      <Definitions />
    </Shell>
  );
}
