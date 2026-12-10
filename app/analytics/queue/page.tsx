export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { Shell, PageTitle } from "@/components/shell";
import { managementNav } from "@/lib/management-nav";
import { QUEUES, type QueueKind } from "@/lib/analytics";
import { dateTime, displayPhone } from "@/lib/utils";

type Row = {
  id: string; full_name: string; registration_number: string | null; student_phone: string; branch_id: string; branch: string;
  caller: string | null; next_call_at: string | null; pipeline_stage: string; latest_visit: { scheduled_at: string; status: string } | null; interested_at: string | null;
};
export default async function Page({ searchParams }: { searchParams: Promise<{ kind?: string; branch?: string }> }) {
  const { client, staff } = await requireStaff(["owner", "centre_head"]);
  const owner = staff.role === "owner";
  const params = await searchParams;
  const kind = z.enum(Object.keys(QUEUES) as [QueueKind, ...QueueKind[]]).safeParse(params.kind);
  if (!kind.success) notFound();
  const requested = z.uuid().safeParse(params.branch);
  const { data, error } = await client.rpc("analytics_queue", { kind: kind.data, selected_branch: owner && requested.success ? requested.data : null });
  if (error) throw new Error("Unable to load this list.");
  const rows = (data || []) as Row[];
  // Open by internal ID: phone numbers must never appear in a URL (history, logs, referrers).
  const record = (r: Row) => `${owner ? "/owner" : "/branch"}?tab=students&page=1&student=${r.id}${owner ? `&branch=${r.branch_id}` : ""}`;
  return (
    <Shell name={staff.full_name} role={owner ? "Owner" : "Centre Head"} branch={owner ? undefined : rows[0]?.branch} nav={managementNav(owner ? "owner" : "centre_head", "analytics")}>
      <Link href="/analytics" className="font-semibold text-primary">← Back to Analytics</Link>
      <PageTitle eyebrow="Actions for today · as of now" title={QUEUES[kind.data]} text={`${rows.length} student${rows.length === 1 ? "" : "s"}. These are exactly the students counted on Analytics.`} />
      {!rows.length ? <p className="panel text-muted">Nothing is waiting right now.</p> : (
        <ul className="space-y-2.5">
          {rows.map((r) => (
            <li key={r.id} className="panel flex flex-wrap items-center justify-between gap-3 !p-4">
              <div className="min-w-0">
                <p className="font-semibold text-navy">{r.full_name}</p>
                <p className="text-sm text-muted">
                  {[r.registration_number, displayPhone(r.student_phone), owner ? r.branch : null, r.caller ? `Caller: ${r.caller}` : "Unassigned"].filter(Boolean).join(" · ")}
                </p>
                <p className="text-sm text-[#44425C]">
                  {kind.data === "overdue_callbacks" && r.next_call_at && `Callback was due ${dateTime(r.next_call_at)}`}
                  {kind.data === "interested_waiting" && r.interested_at && `Marked interested ${dateTime(r.interested_at)}`}
                  {kind.data === "missed_visits" && r.latest_visit && `Missed visit on ${dateTime(r.latest_visit.scheduled_at)}`}
                </p>
              </div>
              <Link href={record(r)} className="inline-flex min-h-11 items-center font-semibold text-primary">Open record →</Link>
            </li>
          ))}
        </ul>
      )}
    </Shell>
  );
}
