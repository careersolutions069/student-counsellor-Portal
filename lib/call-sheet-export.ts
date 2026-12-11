import * as XLSX from 'xlsx';
import { CALL_LABELS, outcomeLabel, type ManualOutcome } from '@/lib/daily-call-report';
import { dateTime } from '@/lib/utils';

export const MAX_SHEET_CALLS = 50000;

export type CallSheet = {
  branchId: string; branch: string; file: string; campaign: string;
  uploaded: string; students: number; called: number; calls: number;
};
type LastCall = { status: ManualOutcome; day: string; time: string; caller: string | null };
export type SheetExport = {
  branch: string;
  students: {
    id: string; name: string; phone: string; parentPhone: string | null; course: string | null; stream: string | null;
    city: string | null; state: string | null; source: string | null; received: string | null; stage: string;
    assigned: string | null; attempts: number; visit: string | null;
    last: null | (LastCall & { remarks: string | null; callback: string | null });
  }[];
  hidden: (LastCall & { attempts: number })[];
  calls: {
    time: string; day: string; status: ManualOutcome; caller: string | null; ref: string;
    student: null | { id: string; name: string; phone: string; remarks: string | null; callback: string | null };
  }[];
};

const ist = (value: string | null | undefined) => (value ? dateTime(value) : '');
const HIDDEN = 'Not available to this branch';

export function sheetStudentRows(data: SheetExport, file: string, campaign: string) {
  const base = { 'Excel/CSV file': file, 'Campaign': campaign };
  const visible = data.students.map(s => ({
    'Student name': s.name, 'Student phone': s.phone, 'Parent phone': s.parentPhone ?? '',
    'Course': s.course ?? '', 'Stream': s.stream ?? '', 'City': s.city ?? '', 'State': s.state ?? '',
    'Lead source': s.source ?? '', 'Lead received on': s.received ?? '', ...base,
    'Assigned tele-counsellor': s.assigned ?? '',
    'Call status': s.last ? 'Called' : 'Not called yet',
    'Final outcome': s.last ? outcomeLabel(s.last.status, s.last.day) : '',
    'Final call by': s.last?.caller ?? '',
    'Final call time (IST)': ist(s.last?.time),
    'Final call remarks': s.last?.remarks ?? '',
    'Attempts': s.attempts,
    'Callback time (IST)': ist(s.last?.callback),
    'Upcoming visit (IST)': ist(s.visit),
    'Current stage': s.stage,
    'Student ID': s.id,
  }));
  const hidden = data.hidden.map(h => ({
    'Student name': HIDDEN, 'Student phone': '', 'Parent phone': '', 'Course': '', 'Stream': '', 'City': '', 'State': '',
    'Lead source': '', 'Lead received on': '', ...base, 'Assigned tele-counsellor': '', 'Call status': 'Called',
    'Final outcome': outcomeLabel(h.status, h.day), 'Final call by': h.caller ?? '', 'Final call time (IST)': ist(h.time),
    'Final call remarks': '', 'Attempts': h.attempts, 'Callback time (IST)': '', 'Upcoming visit (IST)': '',
    'Current stage': '', 'Student ID': '',
  }));
  return [...visible, ...hidden];
}

export function sheetCallRows(data: SheetExport) {
  return data.calls.map(c => ({
    'Call time (IST)': ist(c.time), 'Tele-counsellor': c.caller ?? '', 'Outcome': outcomeLabel(c.status, c.day),
    'Student name': c.student?.name ?? HIDDEN, 'Student phone': c.student?.phone ?? '',
    'Remarks': c.student?.remarks ?? '', 'Callback time (IST)': ist(c.student?.callback), 'Student ID': c.student?.id ?? '',
  }));
}

export function sheetCallerRows(data: SheetExport) {
  const statuses = Object.keys(CALL_LABELS) as ManualOutcome[];
  type Tally = { assigned: number; pending: number; students: Set<string>; counts: Map<ManualOutcome, number>; total: number };
  const tallies = new Map<string, Tally>();
  const tally = (name: string) => {
    const found = tallies.get(name);
    if (found) return found;
    const fresh: Tally = { assigned: 0, pending: 0, students: new Set(), counts: new Map(), total: 0 };
    tallies.set(name, fresh);
    return fresh;
  };
  for (const s of data.students) {
    const t = tally(s.assigned ?? 'Unassigned');
    t.assigned += 1;
    if (!s.last) t.pending += 1;
  }
  for (const c of data.calls) {
    const t = tally(c.caller ?? 'Unknown');
    t.counts.set(c.status, (t.counts.get(c.status) ?? 0) + 1);
    t.total += 1;
    t.students.add(c.ref);
  }
  // Year-specific labels follow the sheet's latest call (e.g. "Appearing 2026").
  const day = data.calls.at(-1)?.day ?? new Date().toISOString().slice(0, 10);
  return Array.from(tallies, ([name, t]) => ({
    'Tele-counsellor': name, 'Students assigned': t.assigned, 'Students called': t.students.size, 'Not called yet': t.pending,
    ...Object.fromEntries(statuses.map(s => [outcomeLabel(s, day), t.counts.get(s) ?? 0])),
    'Total calls': t.total,
  }));
}

const widths = (sheet: XLSX.WorkSheet, cols: number[]) => { sheet['!cols'] = cols.map(wch => ({ wch })); };

// Cells are plain text and numbers (no formulas), so remarks starting with "=" stay inert.
export function callSheetWorkbook(data: SheetExport, file: string, campaign: string) {
  const book = XLSX.utils.book_new();
  const students = XLSX.utils.json_to_sheet(sheetStudentRows(data, file, campaign), { header: STUDENT_HEADERS });
  widths(students, [24, 14, 14, 16, 14, 14, 14, 16, 14, 26, 18, 22, 14, 20, 22, 20, 44, 9, 20, 20, 16, 38]);
  const calls = XLSX.utils.json_to_sheet(sheetCallRows(data), { header: CALL_HEADERS });
  widths(calls, [20, 22, 20, 24, 14, 44, 20, 38]);
  const callers = XLSX.utils.json_to_sheet(sheetCallerRows(data));
  XLSX.utils.book_append_sheet(book, students, 'Students');
  XLSX.utils.book_append_sheet(book, calls, 'All calls');
  XLSX.utils.book_append_sheet(book, callers, 'By tele-counsellor');
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx', compression: true }) as Buffer;
}

const STUDENT_HEADERS = ['Student name', 'Student phone', 'Parent phone', 'Course', 'Stream', 'City', 'State', 'Lead source',
  'Lead received on', 'Excel/CSV file', 'Campaign', 'Assigned tele-counsellor', 'Call status', 'Final outcome', 'Final call by',
  'Final call time (IST)', 'Final call remarks', 'Attempts', 'Callback time (IST)', 'Upcoming visit (IST)', 'Current stage', 'Student ID'];
const CALL_HEADERS = ['Call time (IST)', 'Tele-counsellor', 'Outcome', 'Student name', 'Student phone', 'Remarks',
  'Callback time (IST)', 'Student ID'];

export function sheetFileName(file: string, campaign: string) {
  const base = [file.replace(/\.(xlsx|xls|csv)$/i, ''), campaign].filter(Boolean).join(' - ');
  return `sheet-report-${base.replace(/[^\w .-]+/g, '').trim().slice(0, 80) || 'sheet'}.xlsx`;
}
