import * as XLSX from 'xlsx';
import { CALL_LABELS, outcomeLabel, type ManualOutcome } from '@/lib/daily-call-report';
import { dateTime } from '@/lib/utils';

export const MAX_EXPORT_ROWS = 20000;

export type ExportCall = {
  time: string;
  status: ManualOutcome;
  caller: string;
  branch: string;
  student: null | {
    id: string; name: string; phone: string; source: string | null; file: string; campaign: string;
    remarks: string | null; callback: string | null; visit: string | null;
  };
};

const ist = (value: string | null | undefined) => (value ? dateTime(value) : '');

export function callRows(calls: ExportCall[], day: string) {
  return calls.map(call => ({
    'Date': day,
    'Call time (IST)': ist(call.time),
    'Tele-counsellor': call.caller,
    'Branch': call.branch,
    'Outcome': outcomeLabel(call.status, day),
    'Student name': call.student?.name ?? 'Not available to this branch',
    'Student phone': call.student?.phone ?? '',
    'Remarks': call.student?.remarks ?? '',
    'Lead source': call.student?.source ?? '',
    'Excel/CSV file': call.student?.file ?? '',
    'Campaign': call.student?.campaign ?? '',
    'Callback time (IST)': ist(call.student?.callback),
    'Upcoming visit (IST)': ist(call.student?.visit),
    'Student ID': call.student?.id ?? '',
  }));
}

export function summaryRows(calls: ExportCall[], day: string) {
  const statuses = Object.keys(CALL_LABELS) as ManualOutcome[];
  const byCaller = new Map<string, { caller: string; branch: string; counts: Map<ManualOutcome, number> }>();
  for (const call of calls) {
    const key = call.branch + '\u0000' + call.caller;
    const entry = byCaller.get(key) ?? { caller: call.caller, branch: call.branch, counts: new Map() };
    entry.counts.set(call.status, (entry.counts.get(call.status) ?? 0) + 1);
    byCaller.set(key, entry);
  }
  return Array.from(byCaller.values(), ({ caller, branch, counts }) => ({
    'Tele-counsellor': caller,
    'Branch': branch,
    ...Object.fromEntries(statuses.map(s => [outcomeLabel(s, day), counts.get(s) ?? 0])),
    'Total calls': Array.from(counts.values()).reduce((a, b) => a + b, 0),
  }));
}

// Cells are written as plain text and numbers (no formulas), so remarks starting with "=" stay inert.
export function dailyCallWorkbook(calls: ExportCall[], day: string) {
  const book = XLSX.utils.book_new();
  // Explicit headers keep the columns on an empty day.
  const details = XLSX.utils.json_to_sheet(callRows(calls, day), { header: Object.keys(headerRow(day)) });
  details['!cols'] = [12, 20, 22, 18, 22, 26, 14, 48, 16, 28, 18, 20, 20, 38].map(wch => ({ wch }));
  const summary = XLSX.utils.json_to_sheet(summaryRows(calls, day));
  XLSX.utils.book_append_sheet(book, summary, 'Summary');
  XLSX.utils.book_append_sheet(book, details, 'Calls');
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx', compression: true }) as Buffer;
}

function headerRow(day: string) {
  return callRows([{ time: '', status: 'busy', caller: '', branch: '', student: null }], day)[0];
}
