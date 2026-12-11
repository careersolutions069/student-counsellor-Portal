import { Button } from "@/components/ui/button";
import type { CallSheet } from "@/lib/call-sheet-export";

const day = (value: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }).format(new Date(value));

export function CallSheets({ sheets, owner, failed }: { sheets: CallSheet[]; owner: boolean; failed: boolean }) {
  return <section className="panel space-y-3 max-sm:p-3!" aria-labelledby="sheet-report-title">
    <div>
      <h2 id="sheet-report-title" className="section-title">Uploaded sheets</h2>
      <p className="text-sm text-muted">Progress of each uploaded lead sheet. Download the sheet report to see every student, who called them and the final outcome.</p>
    </div>
    {failed && <p role="alert">Uploaded sheets couldn’t load. Refresh the page to try again.</p>}
    {!failed && sheets.length === 0 && <p>No uploaded lead sheets yet.</p>}
    <ul className="space-y-2">
      {sheets.map(sheet => {
        const percent = sheet.students ? Math.round((sheet.called / sheet.students) * 100) : 0;
        const query = new URLSearchParams({ branch: sheet.branchId, file: sheet.file, campaign: sheet.campaign });
        return <li key={`${sheet.branchId}|${sheet.file}|${sheet.campaign}`}
          className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line p-3 [overflow-wrap:anywhere]">
          <div className="min-w-0 flex-1 basis-64">
            <p className="font-semibold text-navy">{sheet.file}{sheet.campaign && ` · ${sheet.campaign}`}</p>
            <p className="text-sm text-muted">{owner && `${sheet.branch} · `}Uploaded {day(sheet.uploaded)} · {sheet.calls} calls</p>
          </div>
          <div className="basis-48">
            <p className="text-sm tabular-nums">{sheet.called} of {sheet.students} students called</p>
            <div className="mt-1 h-2 rounded-full bg-line" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
              aria-label={`${sheet.file} progress`}>
              <div className="h-2 rounded-full bg-primary" style={{ width: `${percent}%` }} />
            </div>
          </div>
          <Button asChild variant="outline" size="sm">
            <a href={`/calling-report/sheet-export?${query}`} download>
              Download sheet report <span className="sr-only">for {sheet.file}</span>
            </a>
          </Button>
        </li>;
      })}
    </ul>
  </section>;
}
