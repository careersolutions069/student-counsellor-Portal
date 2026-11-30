import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/fields";
import {
  MODE_LABEL, QUEUES, RANGES, change, formatDay, formatPeriod, percent,
  type Analytics, type BranchAnalytics, type Metrics, type QueueKind, type Range,
} from "@/lib/analytics";

const num = (n: number) => new Intl.NumberFormat("en-IN").format(n);

export function AnalyticsFilters({ range, from, to, branch, branches, invalid }: {
  range: Range; from: string; to: string; branch?: string; branches?: { id: string; name: string; is_active: boolean }[]; invalid?: boolean;
}) {
  return (
    <form method="get" className="panel space-y-4">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink">Dates (India time)</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(RANGES) as Range[]).map((key) => (
            <label key={key} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border-[1.5px] px-3.5 text-sm font-semibold ${range === key ? "border-primary bg-teal-soft text-navy" : "border-line bg-white text-[#3E4F59]"}`}>
              <input type="radio" name="range" value={key} defaultChecked={range === key} className="size-4 accent-primary" />
              {RANGES[key]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr_auto] lg:items-end">
        <Field label="From (custom)" name="from" type="date" defaultValue={from} />
        <Field label="To (custom)" name="to" type="date" defaultValue={to} />
        {branches ? (
          <Select label="Branch" name="branch" defaultValue={branch || ""}>
            <option value="">All branches</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}{b.is_active ? "" : " (inactive)"}</option>)}
          </Select>
        ) : <span className="hidden lg:block" />}
        <Button type="submit">Show</Button>
      </div>
      {invalid && <p role="alert" className="text-sm text-danger-text">Those custom dates aren’t valid (up to one year, not in the future), so the last 7 days are shown.</p>}
    </form>
  );
}

function Card({ label, value, detail, delta }: { label: string; value: string; detail: string; delta: string }) {
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <p className="text-[13px] text-muted">{label}</p>
      <p className="num mt-0.5 text-[28px] font-bold text-navy">{value}</p>
      <p className="text-sm text-[#3E4F59]">{detail}</p>
      <p className="mt-1 text-xs text-muted">{delta}</p>
    </div>
  );
}
export function SummaryCards({ current: c, previous: p }: { current: Metrics; previous: Metrics }) {
  return (
    <section aria-label="Summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Card label="Calls logged (activity)" value={num(c.attempts)} detail={`${num(c.students_called)} students called · ${num(c.students_reached)} reached (${percent(c.students_reached, c.students_called)})`} delta={change(c.attempts, p.attempts)} />
      <Card label="Visits attended (activity)" value={num(c.attended_activity)} detail={`${num(c.invited_activity)} students invited in the period`} delta={change(c.attended_activity, p.attended_activity)} />
      <Card label="New enquiries" value={num(c.enquiries)} detail={`Of these, ${num(c.registered)} registered (${percent(c.registered, c.enquiries)})`} delta={change(c.enquiries, p.enquiries)} />
      <Card label="Confirmed admissions (of these enquiries)" value={num(c.confirmed)} detail={`${percent(c.confirmed, c.enquiries)} of ${num(c.enquiries)} enquiries`} delta={change(c.confirmed, p.confirmed)} />
    </section>
  );
}

/** Calls logged per day (bars) with new enquiries per day (dots). A table carries the same numbers for screen readers. */
export function TrendChart({ trend }: { trend: Analytics["trend"] }) {
  const max = Math.max(1, ...trend.map((d) => Math.max(d.attempts, d.enquiries)));
  const w = 640, h = 180, pad = 24, step = (w - pad * 2) / Math.max(1, trend.length), bar = Math.max(3, Math.min(28, step * 0.6));
  const y = (v: number) => h - pad - (v / max) * (h - pad * 2);
  return (
    <section aria-labelledby="trend-title" className="panel space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="trend-title" className="section-title">Calls logged per day</h2>
        <p className="flex items-center gap-4 text-xs text-muted">
          <span className="flex items-center gap-1.5"><span className="inline-block size-3 rounded-sm bg-primary" aria-hidden="true" />Calls logged</span>
          <span className="flex items-center gap-1.5"><span className="inline-block size-3 rounded-full bg-marigold" aria-hidden="true" />New enquiries</span>
        </p>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label={`Calls logged per day, highest ${max}`}>
        <line x1={pad} x2={w - pad} y1={h - pad} y2={h - pad} stroke="#E4DDD0" />
        <text x={pad} y={14} fontSize="11" fill="#56656F">{max}</text>
        {trend.map((d, i) => {
          const x = pad + i * step + (step - bar) / 2;
          return (
            <g key={d.day}>
              <rect x={x} y={y(d.attempts)} width={bar} height={h - pad - y(d.attempts)} rx="2" fill="#0F766E" />
              {d.enquiries > 0 && <circle cx={x + bar / 2} cy={y(d.enquiries)} r="3.5" fill="#E8A317" />}
              {(trend.length <= 10 || i % Math.ceil(trend.length / 8) === 0) && (
                <text x={x + bar / 2} y={h - 6} fontSize="10" textAnchor="middle" fill="#56656F">{formatDay(d.day, false)}</text>
              )}
            </g>
          );
        })}
      </svg>
      {/* The global table width rule would override sr-only on the table itself, so hide a wrapper instead. */}
      <div className="sr-only">
        <table>
          <caption>Calls logged and new enquiries per day</caption>
          <thead><tr><th>Day</th><th>Calls logged</th><th>New enquiries</th></tr></thead>
          <tbody>{trend.map((d) => <tr key={d.day}><td>{formatDay(d.day)}</td><td>{d.attempts}</td><td>{d.enquiries}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}

function Pair({ n, of }: { n: number; of: number }) {
  return <><span className="num font-semibold">{num(n)}</span> <span className="num text-xs text-muted">{percent(n, of)}</span></>;
}
export function BranchTable({ branches, total, single }: { branches: BranchAnalytics[]; total: Metrics; single: boolean }) {
  const rows: { key: string; name: React.ReactNode; m: Metrics }[] = branches.map((b) => ({
    key: b.id,
    name: <><span className="font-semibold text-navy">{b.name}</span>{!b.is_active && <span className="ml-1.5 rounded-full bg-neutral-bg px-2 py-0.5 text-xs text-neutral">Inactive</span>}<span className="block text-xs text-muted">{MODE_LABEL[b.mode]}</span></>,
    m: b.current,
  }));
  if (!single) rows.push({ key: "total", name: <span className="font-bold text-navy">All branches</span>, m: total });
  return (
    <section aria-labelledby="branch-table-title" className="panel space-y-3">
      <h2 id="branch-table-title" className="section-title">{single ? "Branch figures" : "Branch comparison"}</h2>
      <div className="table-scroll -mx-5 px-5">
        <table className="min-w-[860px]">
          <thead>
            <tr>
              <th rowSpan={2} className="sticky left-0 bg-[#FBF9F4]">Branch</th>
              <th colSpan={5} className="text-center">This period’s enquiries · how far they’ve got</th>
              <th colSpan={4} className="text-center">Activity in the period</th>
            </tr>
            <tr>
              <th>Enquiries</th><th>Invited</th><th>Attended</th><th>Registered</th><th>Confirmed</th>
              <th>Students called</th><th>Calls logged</th><th>Reached</th><th>Visits attended</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ key, name, m }) => (
              <tr key={key} className={key === "total" ? "bg-[#FBF9F4]" : ""}>
                <td className="sticky left-0 bg-inherit">{name}</td>
                <td className="num font-semibold">{num(m.enquiries)}</td>
                <td><Pair n={m.invited} of={m.enquiries} /></td>
                <td><Pair n={m.attended} of={m.enquiries} /></td>
                <td><Pair n={m.registered} of={m.enquiries} /></td>
                <td><Pair n={m.confirmed} of={m.enquiries} /></td>
                <td className="num">{num(m.students_called)}</td>
                <td className="num">{num(m.attempts)}</td>
                <td><Pair n={m.students_reached} of={m.students_called} /></td>
                <td className="num">{num(m.attended_activity)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">Percentages in the enquiry columns are of that branch’s enquiries; Reached is of students called. “—” means there was nothing to divide by.</p>
    </section>
  );
}

export function CallerTable({ callers, to }: { callers: Analytics["callers"]; to: string }) {
  return (
    <section aria-labelledby="caller-title" className="panel space-y-3">
      <h2 id="caller-title" className="section-title">Tele-counsellors</h2>
      {!callers.length ? <p className="text-muted">No tele-counsellors in this branch.</p> : (
        <div className="table-scroll -mx-5 px-5">
          <table className="min-w-[760px]">
            <thead><tr><th>Caller</th><th>Calls logged</th><th>Students called</th><th>Reached</th><th>Interested</th><th>Visits booked</th><th>Callbacks due now</th><th>Daily Report</th></tr></thead>
            <tbody>
              {callers.map((c) => (
                <tr key={c.id}>
                  <td><span className="font-semibold text-navy">{c.full_name}</span>{!c.is_active && <span className="ml-1.5 text-xs text-muted">(inactive)</span>}</td>
                  <td className="num">{num(c.attempts)}</td>
                  <td className="num">{num(c.students_called)}</td>
                  <td><Pair n={c.students_reached} of={c.students_called} /></td>
                  <td className="num">{num(c.interested)}</td>
                  <td className="num">{num(c.visits_booked)}</td>
                  <td className="num">{num(c.callbacks_due)}</td>
                  <td><Link className="font-semibold text-primary" href={`/calling-report?caller=${c.id}&date=${to}`}>{formatDay(to, false)} →</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-muted">One student called three times counts as 3 calls and 1 student. “Reached” uses the outcome the caller recorded; it does not confirm the call connected.</p>
    </section>
  );
}

const ACTION_TEXT: Record<QueueKind, (n: number) => string> = {
  overdue_callbacks: (n) => `${n} student${n === 1 ? "" : "s"} ${n === 1 ? "has" : "have"} a callback time that has passed.`,
  interested_waiting: (n) => `${n} interested student${n === 1 ? " is" : "s are"} waiting for a visit to be booked.`,
  missed_visits: (n) => `${n} student${n === 1 ? "" : "s"} missed a visit and ${n === 1 ? "hasn’t" : "haven’t"} been re-invited.`,
};
const ACTION_WHY: Record<QueueKind, string> = {
  overdue_callbacks: "Calling back when promised keeps interested students warm.",
  interested_waiting: "A booked visit is the next step for an interested student.",
  missed_visits: "A quick call can offer another visit time.",
};
export function ActionsToday({ actions, queueHref, followupsHref }: {
  actions: Analytics["actions"]; queueHref: (kind: QueueKind) => string; followupsHref?: string;
}) {
  const items = (Object.keys(QUEUES) as QueueKind[]).filter((k) => actions[k] > 0);
  return (
    <section aria-labelledby="actions-title" className="panel space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="actions-title" className="section-title">Actions for today</h2>
        <span className="text-xs text-muted">As of now · not affected by the dates above</span>
      </div>
      {!items.length ? <p className="text-muted">Nothing is waiting right now.</p> : (
        <ul className="space-y-2.5">
          {items.map((k) => (
            <li key={k} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3.5">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-navy"><span className="num text-lg">{actions[k]}</span> · {QUEUES[k]}</p>
                <p className="text-sm text-[#3E4F59]">{ACTION_TEXT[k](actions[k])} {ACTION_WHY[k]}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm"><Link href={queueHref(k)}>Open list</Link></Button>
                {k === "interested_waiting" && followupsHref && <Button asChild size="sm" variant="outline"><Link href={followupsHref}>Open interested follow-ups</Link></Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function Definitions() {
  return (
    <details className="panel text-sm">
      <summary className="font-semibold text-primary">How these numbers are counted</summary>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[#3E4F59]">
        <li><strong>Calls logged</strong>: every recorded call outcome in the period. Manual desk entries count on their India date, exactly as in Daily Reports. Undone entries are not counted, and a Manual desk entry is never counted twice.</li>
        <li><strong>Students called</strong>: distinct students with at least one call. <strong>Reached</strong>: distinct students whose recorded outcome means someone spoke (not Busy, No answer, Switched off, Not reachable, Incoming not available, Invalid or Wrong number).</li>
        <li><strong>This period’s enquiries</strong>: students who enquired between the dates, and how many of them have since been invited, attended a visit, registered or confirmed admission. Same as Conversion &amp; Revenue Reports. Transferred students count in their current branch.</li>
        <li><strong>Visits attended (activity)</strong>: distinct students whose visit date fell in the period and was marked attended or completed.</li>
        <li>Registration and confirmation dates were never recorded, so these appear only for the enquiry group.</li>
        <li>Direct-calls branches log a call only when the caller saves an outcome; Manual desk branches log every outcome click.</li>
      </ul>
    </details>
  );
}

export function ScopeBar({ label, period }: { label: string; period: string }) {
  return (
    <p className="sticky top-0 z-20 -mx-4 border-b border-line bg-staff/95 px-4 py-2.5 text-sm font-semibold text-navy backdrop-blur md:-mx-8 md:px-8">
      Showing: {label} · {period} <span className="font-normal text-muted">(India time)</span>
    </p>
  );
}
export { formatPeriod };
