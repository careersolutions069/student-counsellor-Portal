import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireStaff } from '@/lib/auth';
import { callSheetWorkbook, MAX_SHEET_CALLS, sheetFileName, type SheetExport } from '@/lib/call-sheet-export';

export const dynamic = 'force-dynamic';

const query = z.object({
  branch: z.uuid(),
  file: z.string().min(1).max(300),
  campaign: z.string().max(150).default(''),
});
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const fail = (message: string, status: number) =>
  new NextResponse(message, { status, headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' } });

export async function GET(request: NextRequest) {
  const { client } = await requireStaff(['owner', 'centre_head']);
  const parsed = query.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return fail('Choose an uploaded sheet from Daily Reports.', 400);
  const { branch, file, campaign } = parsed.data;
  // Branch scope is enforced again in call_sheet_export.
  const { data, error } = await client.rpc('call_sheet_export', { target_branch: branch, sheet_file: file, sheet_campaign: campaign });
  if (error) {
    console.error('call_sheet_export failed', error.code);
    const denied = error.code === '42501';
    return fail(denied ? 'This sheet isn’t available to you.' : 'Couldn’t prepare the Excel file. Please try again.', denied ? 403 : 500);
  }
  const sheet = data as SheetExport;
  if (sheet.calls.length > MAX_SHEET_CALLS) return fail('This sheet has too many calls for one file.', 413);
  return new NextResponse(new Uint8Array(callSheetWorkbook(sheet, file, campaign)), {
    headers: {
      ...headers,
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${sheetFileName(file, campaign)}"`,
    },
  });
}
