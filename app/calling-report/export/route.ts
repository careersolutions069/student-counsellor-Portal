import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireStaff } from '@/lib/auth';
import { dailyCallWorkbook, MAX_EXPORT_ROWS, type ExportCall } from '@/lib/daily-call-export';

export const dynamic = 'force-dynamic';

const query = z.object({
  date: z.iso.date(),
  branch: z.uuid().optional(),
  caller: z.uuid().optional(),
});
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const fail = (message: string, status: number) =>
  new NextResponse(message, { status, headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' } });

export async function GET(request: NextRequest) {
  const { client, staff } = await requireStaff(['owner', 'centre_head']);
  const params = Object.fromEntries([...request.nextUrl.searchParams].filter(([, v]) => v !== ''));
  const parsed = query.safeParse(params);
  if (!parsed.success) return fail('Choose a valid report date.', 400);
  const { date, branch, caller } = parsed.data;
  // Branch and caller scope is enforced again in daily_call_export.
  const { data, error } = await client.rpc('daily_call_export', {
    report_day: date,
    selected_branch: staff.role === 'owner' ? branch ?? null : null,
    target: caller ?? null,
  });
  if (error) {
    console.error('daily_call_export failed', error.code);
    return fail(error.code === '42501' ? 'This report isn’t available to you.' : 'Couldn’t prepare the Excel file. Please try again.', error.code === '42501' ? 403 : 500);
  }
  const calls = data as ExportCall[];
  if (calls.length > MAX_EXPORT_ROWS) return fail('Too many calls for one file. Choose one branch or one tele-counsellor.', 413);
  return new NextResponse(new Uint8Array(dailyCallWorkbook(calls, date)), {
    headers: {
      ...headers,
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="daily-calls-${date}.xlsx"`,
    },
  });
}
