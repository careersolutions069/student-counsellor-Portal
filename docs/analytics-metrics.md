# Analytics metric dictionary

All dates are India dates (Asia/Kolkata). A period runs from 00:00 IST on the first day to 00:00 IST after the last day. “Previous period” is the same number of days immediately before. Percentages show “—” when the denominator is 0. All figures come from `public.management_analytics`, which scopes every query to the Owner’s chosen branch (or all) or to the Centre Head’s own branch.

## Two kinds of figures

- **Activity in the period** counts what staff did between the dates, whenever the student enquired.
- **This period’s enquiries** follows the students who enquired between the dates, and shows how far that group has got *today*. It matches the Conversion & Revenue Reports for the same dates and branch.

“Visits attended in the period” (activity) and “of this period’s enquiries, attended” (enquiry group) answer different questions and are labelled separately.

## Calls

A call record is either one Manual desk entry (`private.manual_calls`, not undone) or one other call log (`public.call_logs` that has no Manual desk entry with the same id). The Manual desk writes both rows with the same id, so this never counts one call twice. Undoing a Manual desk entry removes it from every figure.

| Metric | Source | Date used | Counts | Branch |
|---|---|---|---|---|
| Calls logged (call attempts) | call records | Manual desk: the entry’s India day (same as Daily Reports). Other desks: the log’s time in IST | Every record. One student called three times = 3 | Manual desk: branch where the call was logged. Other desks: the student’s branch on the call log (moves with a transfer) |
| Students called | call records | as above | Distinct students. One student called three times = 1 | as above |
| Students reached | call records whose recorded outcome means someone spoke: Manual desk Appearing, Interested, Call back, Not interested, Taken admission, Next year; other desks Agreed to Meet, Call Back Later, Not Interested / Dropped, Do Not Contact, Connected | as above | Distinct students | as above |
| Interested outcomes | Manual desk Interested; other desks Agreed to Meet | as above | Records | as above |
| Reached rate | Students reached ÷ Students called | | | |

A recorded outcome is what the caller entered. The portal does not independently confirm a call connected. On the Manual desk, “Busy”, “No answer”, “Switched off”, “Not reachable”, “Incoming not available”, “Invalid number” and “Wrong number” are attempts but not reached.

**Calling-mode coverage.** Direct calling logs a call only when the caller saves an outcome. The Manual desk logs every outcome click. Company calling logs outcomes (provider attempts are not counted here). Each branch shows its current mode; a branch that changed mode mid-period mixes both.

**Reconciles with Daily Reports:** for one caller, one Manual-desk branch and one day, Calls logged equals the Daily Report total, and each outcome count matches.

## Visits

| Metric | Source | Date used | Counts | Branch |
|---|---|---|---|---|
| Students invited (activity) | `appointments` | when the visit was booked (`created_at`) | Distinct students. Re-invites count once | appointment branch (moves with a transfer) |
| Visits attended (activity) | `appointments` with status attended or completed | the visit date (`scheduled_at`) | Distinct students | appointment branch |
| Visits booked (caller) | `appointments` created by the caller | when booked | Distinct students | appointment branch |

## This period’s enquiries (matches Conversion & Revenue Reports)

| Metric | Source | Counts | Denominator |
|---|---|---|---|
| Enquiries | `students.created_at` in the period | Students. A repeat import does not create a new student, so it is not a new enquiry | — |
| Invited | any appointment, ever | Students | Enquiries |
| Attended | any appointment attended or completed (portal attendance definition) | Students | Enquiries |
| Registered | `registration_number` set | Students | Enquiries |
| Confirmed admissions | stage Admitted, or a shortlist with admission status “Admission Confirmed” (dashboard definition) | Students | Enquiries |

Branch: the student’s current branch, so a transferred student moves to the new branch, as in the Conversion report. Registration and confirmation dates were never recorded, so there is no “registered during the period” figure.

## Actions for today (as of now, whatever dates are selected)

| Queue | Rule | Opens |
|---|---|---|
| Overdue callbacks | callable student (not Do not call or held; not Dropped, Closed or Admitted), callback time already passed, at least one call logged, no upcoming visit | the exact list of those students |
| Interested students waiting for a visit | Manual-desk Interested follow-up still pending (cleared when any visit is booked) | the exact list, and the Interested follow-ups page for Centre Heads |
| Missed visits awaiting re-invitation | latest visit marked missed, not Do not call, not Dropped, Closed or Admitted | the exact list |

Each count and its list use the same database rule (`private.analytics_queue_ids`), so the list always holds exactly the counted students.

## Caller table (single branch)

Per tele-counsellor with activity in the branch or currently in it, including those with zero calls: Calls logged, Students called, Students reached, Interested outcomes, Visits booked (in the period), Callbacks due now (as of now), and a link to their Daily Report for the last selected day.
