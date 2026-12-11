"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { loadCallDetails, type CallDetail } from "@/app/calling-report/actions";
import { Button } from "@/components/ui/button";
import type { ManualOutcome } from "@/lib/daily-call-report";
import { dateTime, displayPhone } from "@/lib/utils";

export type ReportManager = { callerId: string; branchId?: string; owner: boolean };

type Props = {
  manager: ReportManager;
  caller: string;
  day: string;
  row: { status: ManualOutcome; label: string; count: number };
};

export function OutcomeRow({ manager, caller, day, row }: Props) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<CallDetail[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function load(previous: CallDetail[]) {
    const last = previous.at(-1);
    setLoading(true);
    setFailed(false);
    try {
      const result = await loadCallDetails({
        callerId: manager.callerId, branchId: manager.branchId, day, status: row.status,
        cursor: last && { id: last.id, time: last.time },
      });
      if (!result) {
        setFailed(true);
        return;
      }
      setEntries([...previous, ...result.entries]);
      setMore(result.hasMore);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  function toggle() {
    setOpen(!open);
    if (!open && !loading) {
      setEntries([]);
      setMore(false);
      void load([]);
    }
  }

  return <>
    <tr className="border-t border-line">
      <td colSpan={2}>
        <button type="button" aria-expanded={open} aria-controls={panelId} onClick={toggle}
          className="flex min-h-11 w-full items-center gap-2 rounded-md text-left font-semibold text-primary hover:bg-teal-soft">
          <ChevronDown aria-hidden size={16} className={open ? "rotate-180" : ""} />
          {row.label}<span className="ml-auto tabular-nums">{row.count}</span>
        </button>
      </td>
    </tr>
    <tr hidden={!open}>
      <td colSpan={2} id={panelId} aria-busy={loading} className="pb-3">
        <ul className="space-y-2">
          {entries.map(({ id, time, student }) => (
            <li key={id} className="space-y-1 rounded-xl border border-line bg-ivory p-2.5 text-sm [overflow-wrap:anywhere] sm:p-3">
              <p className="text-muted">{caller} · {dateTime(time)} IST</p>
              {student ? <>
                <p className="font-semibold text-navy">{student.name} · {displayPhone(student.phone)}</p>
                <p className="text-muted">{[student.source, student.file, student.campaign].filter(Boolean).join(" · ")}</p>
                {student.remarks ? <Remark text={student.remarks} /> : <p>No remarks recorded.</p>}
                {student.callback && <p>Callback requested for {dateTime(student.callback)} IST</p>}
                {student.visit && <p>Upcoming visit · {dateTime(student.visit)} IST</p>}
                <a href={`${manager.owner ? "/owner" : "/branch"}?tab=students&page=1&source=daily&student=${student.id}${manager.owner ? "&branch=" + student.branchId : ""}`}
                  target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center font-semibold text-primary underline">
                  Open record <span className="sr-only">for {student.name} in a new tab</span> ↗
                </a>
              </> : <p>Student record no longer available to this branch.</p>}
            </li>
          ))}
        </ul>
        {loading && <p role="status">Loading calls…</p>}
        {failed && <p role="alert">Couldn’t load the call details. Please try again.</p>}
        {!loading && !failed && !entries.length && <p>No calls remain. Refresh the report to update the count.</p>}
        {!loading && (more || failed) && <Button type="button" size="sm" variant="outline" className="mt-2"
          onClick={() => load(entries)}>{failed ? "Retry" : "Show more calls"}</Button>}
      </td>
    </tr>
  </>;
}

// Long remarks would turn one card into a full screen of text on phones.
function Remark({ text }: { text: string }) {
  const [full, setFull] = useState(false);
  const long = text.length > 240 || text.split("\n").length > 4;
  return <div>
    <p className={`whitespace-pre-wrap ${long && !full ? "line-clamp-4" : ""}`}>{text}</p>
    {long && <button type="button" aria-expanded={full} onClick={() => setFull(!full)}
      className="min-h-10 font-semibold text-primary underline">
      {full ? "Show less" : "Show full remark"}
    </button>}
  </div>;
}
