import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { callSheetWorkbook, sheetFileName, type SheetExport } from '../lib/call-sheet-export';

const student = (id: string, name: string, assigned: string, last: SheetExport['students'][number]['last'], attempts: number) => ({
  id, name, phone: '0000922042', parentPhone: null, course: 'MBBS', stream: 'PCB', city: 'Patna', state: 'Bihar',
  source: 'School', received: '2026-12-01', stage: 'Contacted', assigned, attempts, visit: null, last,
});

const data: SheetExport = {
  branch: 'Patna',
  students: [
    student('s1', 'Asha', 'Neha', { status: 'not_interested', day: '2026-12-09', time: '2026-12-09T06:31:00Z', caller: 'Neha', remarks: '=1+1', callback: null }, 2),
    student('s2', 'Bina', 'Neha', null, 0),
    student('s3', 'Chetan', 'Ravi', { status: 'callback', day: '2026-12-09', time: '2026-12-09T07:00:00Z', caller: 'Ravi', remarks: null, callback: '2026-12-10T12:00:00Z' }, 1),
  ],
  hidden: [{ status: 'appearing', day: '2026-12-09', time: '2026-12-09T08:00:00Z', caller: 'Neha', attempts: 1 }],
  calls: [
    { time: '2026-12-09T05:00:00Z', day: '2026-12-09', status: 'busy', caller: 'Neha', ref: 'a', student: { id: 's1', name: 'Asha', phone: '0000922042', remarks: 'In class', callback: null } },
    { time: '2026-12-09T06:31:00Z', day: '2026-12-09', status: 'not_interested', caller: 'Neha', ref: 'a', student: { id: 's1', name: 'Asha', phone: '0000922042', remarks: '=1+1', callback: null } },
    { time: '2026-12-09T07:00:00Z', day: '2026-12-09', status: 'callback', caller: 'Ravi', ref: 'c', student: { id: 's3', name: 'Chetan', phone: '0000922042', remarks: null, callback: '2026-12-10T12:00:00Z' } },
    { time: '2026-12-09T08:00:00Z', day: '2026-12-09', status: 'appearing', caller: 'Neha', ref: 'h', student: null },
  ],
};

test('sheet report lists every student, every call and each caller', () => {
  const book = XLSX.read(callSheetWorkbook(data, 'Leads.xlsx', 'Round 1'), { type: 'buffer', cellFormula: true });
  assert.deepEqual(book.SheetNames, ['Students', 'All calls', 'By tele-counsellor']);
  const students = XLSX.utils.sheet_to_json<Record<string, string | number>>(book.Sheets.Students, { defval: '' });
  assert.equal(students.length, 4);
  assert.equal(students[0]['Final outcome'], 'Not interested');
  assert.equal(students[0]['Final call by'], 'Neha');
  assert.equal(students[0].Attempts, 2);
  assert.equal(students[0]['Excel/CSV file'], 'Leads.xlsx');
  assert.equal(students[1]['Call status'], 'Not called yet');
  assert.equal(students[2]['Callback time (IST)'], '10 Dec 2026, 5:30 pm');
  assert.equal(students[3]['Student name'], 'Not available to this branch');
  assert.equal(students[3]['Student phone'], '');
  assert.equal(students[3]['Final outcome'], 'Appearing 2026');
  assert.equal(book.Sheets.Students.Q2.t, 's');
  assert.equal(book.Sheets.Students.Q2.f, undefined);
  const calls = XLSX.utils.sheet_to_json<Record<string, string>>(book.Sheets['All calls'], { defval: '' });
  assert.equal(calls.length, 4);
  assert.equal(calls[0].Remarks, 'In class');
  assert.equal(calls[1].Remarks, '=1+1');
  const callers = XLSX.utils.sheet_to_json<Record<string, string | number>>(book.Sheets['By tele-counsellor']);
  const neha = callers.find(c => c['Tele-counsellor'] === 'Neha')!;
  assert.equal(neha['Students assigned'], 2);
  assert.equal(neha['Students called'], 2);
  assert.equal(neha['Not called yet'], 1);
  assert.equal(neha['Total calls'], 3);
  assert.equal(neha.Busy, 1);
});

test('sheet report file name drops unsafe characters', () => {
  assert.equal(sheetFileName('Med "leads"/<x>.xlsx', 'Round 1'), 'sheet-report-Med leadsx - Round 1.xlsx');
});
