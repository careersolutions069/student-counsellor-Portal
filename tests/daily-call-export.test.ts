import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { dailyCallWorkbook, type ExportCall } from '../lib/daily-call-export';

const student = (name: string, remarks: string | null) => ({
  id: '3e320ad3-45e8-41d3-8aae-95d6d407b4d9', name, phone: '0000922042', source: 'School',
  file: 'Leads.xlsx', campaign: 'Round 2', remarks, callback: null, visit: null,
});

test('daily call workbook has every column, text-only remarks and per-caller totals', () => {
  const calls: ExportCall[] = [
    { time: '2026-12-09T06:31:00Z', status: 'not_interested', caller: 'Neha', branch: 'Patna', student: student('Demo A', '=HYPERLINK("http://x")') },
    { time: '2026-12-09T06:32:00Z', status: 'callback', caller: 'Neha', branch: 'Patna',
      student: { ...student('Demo B', null), callback: '2026-12-10T12:00:00Z' } },
    { time: '2026-12-09T06:33:00Z', status: 'appearing', caller: 'Neha', branch: 'Patna', student: null },
  ];
  const book = XLSX.read(dailyCallWorkbook(calls, '2026-12-09'), { type: 'buffer', cellFormula: true });
  assert.deepEqual(book.SheetNames, ['Summary', 'Calls']);
  const rows = XLSX.utils.sheet_to_json<Record<string, string>>(book.Sheets.Calls, { defval: '' });
  assert.deepEqual(Object.keys(rows[0]), ['Date', 'Call time (IST)', 'Tele-counsellor', 'Branch', 'Outcome', 'Student name',
    'Student phone', 'Remarks', 'Lead source', 'Excel/CSV file', 'Campaign', 'Callback time (IST)', 'Upcoming visit (IST)', 'Student ID']);
  assert.equal(rows[0]['Call time (IST)'], '9 Dec 2026, 12:01 pm');
  assert.equal(rows[0]['Student phone'], '0000922042');
  assert.equal(rows[1]['Callback time (IST)'], '10 Dec 2026, 5:30 pm');
  assert.equal(rows[2].Outcome, 'Appearing 2026');
  assert.equal(rows[2]['Student name'], 'Not available to this branch');
  assert.equal(rows[2]['Student phone'], '');
  const remark = book.Sheets.Calls.H2;
  assert.equal(remark.t, 's');
  assert.equal(remark.f, undefined);
  const summary = XLSX.utils.sheet_to_json<Record<string, number | string>>(book.Sheets.Summary);
  assert.equal(summary[0]['Not interested'], 1);
  assert.equal(summary[0]['Next year 2027'], 0);
  assert.equal(summary[0]['Total calls'], 3);
});

test('an empty day still has the column headers', () => {
  const book = XLSX.read(dailyCallWorkbook([], '2026-12-09'), { type: 'buffer' });
  const header = XLSX.utils.sheet_to_json<string[]>(book.Sheets.Calls, { header: 1 })[0];
  assert.equal(header.length, 14);
});
