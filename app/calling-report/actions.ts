"use server";

import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { CALL_LABELS, type ManualOutcome } from "@/lib/daily-call-report";

export type CallDetail = {
  id: string;
  time: string;
  student: null | {
    id: string;
    branchId: string;
    name: string;
    phone: string;
    source: string | null;
    file: string;
    campaign: string;
    remarks: string | null;
    callback: string | null;
    visit: string | null;
  };
};

const querySchema = z.object({
  callerId: z.uuid(),
  branchId: z.uuid().optional(),
  day: z.iso.date(),
  status: z.enum(Object.keys(CALL_LABELS) as [ManualOutcome, ...ManualOutcome[]]),
  cursor: z.object({ id: z.uuid(), time: z.iso.datetime({ offset: true }) }).optional(),
});

export async function loadCallDetails(input: z.infer<typeof querySchema>) {
  const { client, staff } = await requireStaff(["centre_head", "owner"]);
  const parsed = querySchema.safeParse(input);
  if (!parsed.success) return null;
  const { callerId, branchId, day, status, cursor } = parsed.data;
  if (staff.role === "centre_head" && branchId && branchId !== staff.branch_id) return null;
  const { data, error } = await client.rpc("daily_call_details", {
    target: callerId,
    selected_branch: branchId ?? null,
    report_day: day,
    outcome: status,
    before_time: cursor?.time ?? null,
    before_id: cursor?.id ?? null,
  });
  if (error || !data) return null;
  return { entries: data.slice(0, 25) as CallDetail[], hasMore: data.length > 25 };
}
