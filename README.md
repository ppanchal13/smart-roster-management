# RosterFlow — Smart Roster Management System

**Datastraw AI + Tech Internship Assessment · Parth Panchal**

RosterFlow assists operations managers with monthly, multi-brand staffing plans. It generates a draft, independently validates resource availability and process coverage, and identifies explicit conflicts before publication.

- Live demo: https://rosterflow-parth.chicsky32768.chatgpt.site
- LinkedIn: https://www.linkedin.com/in/parth-panchal-914b3141a/
- Demo data: 32 fictional employees, 25 brands, 4 pods, 50 processes.

## Quick start

No credentials, external APIs, npm packages or environment variables are required. Run with Python 3 and open http://localhost:8000:

```bash
python3 -m http.server 8000 --directory dist
```

Run automated tests with Node.js 20+:

```bash
node --test tests/*.test.mjs
```

The deployed static demo persists an isolated editable workspace in browser localStorage. Do not enter real personnel information. Each reviewer gets the same starting dataset and can reset it. An organization-wide database and authenticated multi-user operation are not part of this deployed prototype.

## Reviewer walkthrough (3 minutes)

1. Open **Overview**. The January 2027 sample starts at 91.8% required staff-day coverage (1,223 of 1,332) with 109 explicit coverage gaps. These are genuine infeasibilities, not fabricated success metrics.
2. Open **Monthly roster**, switch between Company, Pod, Brand, Process and Employee views. Click a cell to inspect or edit staff allocations.
3. Return to Overview and choose **Simulate absence**. This records approved leave for the single dedicated operator of Bloom & Birch on an operating day. Both affected processes are recalculated. A gap is shown without silently assigning an unqualified operator.
4. Inspect the conflict's qualified resources. If one has capacity, allocate that person; otherwise add a trained backup in Team & allocation or revise coverage with the responsible manager. Regenerate only the affected day.
5. Open **Rules & absence** to edit client calendars, minimum staffing, holidays or planned leave. Existing schedules are revalidated. Full month generation is available when large changes are made.
6. Export a draft roster as CSV. Publication stays disabled while hard issues exist. Reset the demo to replay.

## Architecture

```text
Browser UI (HTML/CSS/ES modules)
       |
       v
Normalized master data  <-->  Browser persistence adapter (localStorage)
       |
       v
Deterministic roster generator  -->  Independent validator
       |                                  |
       v                                  v
Monthly status + process allocations   Coverage report + issues
       |                                  |
       +-------- Manual review / day repair+
                          |
                   Publish gate / CSV
```

### Data model

| Record | Key fields and relationships |
| --- | --- |
| Employee | ID, pod ID, mandatory and preferred weekly-off days, holiday-duty flag |
| Pod | ID, name, lead employee ID |
| Brand | ID, owning pod ID |
| Process | ID, brand ID, calendar rule, AM/PM/FULL shift, hours, minimum staffing, day overrides |
| Allocation | Employee ID and process ID; primary or backup; many-to-many |
| Absence | Employee ID, start/end dates and leave/comp-off/unavailable status |
| Holiday | Date, name |
| Roster | Month, one status per employee/date, process allocation records, publish state |

Every employee is mapped to a pod; pod leads are represented as employee relationships. A brand is owned by a pod but its qualified operators can be drawn across pods. There are 20 single-primary brands, three two-primary brands and two three-primary brands. A separate cross-brand backup assignment demonstrates secondary coverage.

### Scheduling and validation

Hard rules: process calendar, unique qualified employees, minimum staffing, mandatory weekly off, approved absence, holiday availability, and a four-hour AM/PM capacity. FULL reserves both blocks. Multiple processes can share a block only when their combined workload does not exceed four hours. Client operating calendars and employee schedules are separate. Preferences are advisory.

The scheduler initializes employee-day statuses from approved absences, off days and holiday policy. It sorts required processes by scarcity of qualified operators and staffing demand, then allocates feasible candidates based on preference, primary/backup priority, daily workload, and stable ID tie-breaks. It does not invent qualified employees. The independent validator recomputes coverage from valid unique allocations, detects missing statuses, off/leave conflicts, duplicate and deleted references, capacity overlap and closed-process assignments. Hard issues block publication; preferences do not.

Coverage = sum of capped valid staff per required process-day / sum of minimum staff across open process-days. Surplus staff on one process never hides a shortage on another.

## Tell us how you think

1. **How did you model employees, brands, processes, pods and their relationships?** Normalized identity records and explicitly linked allocation records avoid duplicating employee data in every brand. Each process owns its operating policy and coverage minimum. Pods organize teams and lead responsibility; the allocation table permits many-to-many work and distinguishes primary and backup resources.
2. **How does the system generate and validate a roster?** It determines each employee's eligible status per calendar date, derives process demand, processes scarce assignments first, and greedily selects qualified operators with available shift capacity. Validation is separate from generation and checks all hard constraints. A deterministically produced plan is only a draft until it passes validation.
3. **How are single-resource and multi-resource brands handled?** Both use the same allocation model. Single-resource brands have one employee qualified for all their processes. Multi-resource brands may assign separate operators per process or share qualified operators for processes with higher minimums. Backup resources may cross brand boundaries.
4. **What if the dedicated operator is unavailable?** All affected process-days are checked independently. If a qualified backup is available and within capacity, that operator can cover; otherwise coverage gaps explicitly identify the brand, process, date and shortage. The manager can arrange trained backup coverage, renegotiate demand or leave the draft blocked.
5. **How are conflicts or insufficient staffing handled?** Availability, qualification and capacity constraints are never automatically relaxed. The validator lists exact shortfalls and incompatible allocations, shows eligible backup candidates, and prevents publication until hard conflicts are resolved. Greedy scheduling can also leave gaps even if a global feasible solution exists; the manager can try manual reallocation.
6. **What is automated and what remains human-controlled?** Date expansion, demand calculation, candidate ranking, assignment, revalidation, day repair and export are automated. Humans approve leave, certify qualification, make policy exceptions, choose manual overrides and publish. Decisions that affect people or client contractual coverage should remain accountable.
7. **How would the system scale to twice the staff and brands?** Index allocation and jobs by employee/process/date; compute validation incrementally over affected days; paginate roster views; move records to a shared relational database with versioned transactions and server-side validation. Replace the greedy core with OR-Tools CP-SAT or a mixed-integer model if global feasibility/fairness becomes necessary.
8. **What would you improve with one additional week?** First add a shared relational database and authenticated operations-manager/pod-lead roles, concurrency-safe roster versions and audit trail. Then add optimized scheduling, scenario comparisons and more varied tests; prioritize correct coverage rather than an opaque AI-generated calendar.

## Project structure

- `dist/index.html` — application entry point
- `dist/style.css` — responsive operations dashboard
- `dist/app.mjs` — UI, master-data editing and persistence
- `dist/engine.mjs` — pure scheduling and validation functions, fictional sample data
- `tests/engine.test.mjs` — automated checks for core constraints

## Assumptions and limitations

- The sample uses an upcoming planning month and illustrative holiday data, not an authoritative holiday calendar.
- Weekly offs are fixed by the manager; preferences influence selection but are not globally optimized. The engine cannot guarantee a mathematically optimal or fully feasible plan.
- Staffing is modeled with two four-hour windows rather than arbitrary start/end times. Hours are workload within a window; no minute-level task sequence is generated.
- Persistence and publication state are browser-local in this public prototype, not a multi-user database or an organization-wide approval workflow. No real employee records, authentication configuration or secrets are included.
- The rule-based scheduling logic is intentionally deterministic and explainable; it does not require an LLM. AI coding assistance was used in developing the prototype and tests.

## Submission approach note

RosterFlow models employees, brand processes, calendars and qualifications independently, then generates a deterministic constraint-aware draft and validates it before publication. The application makes infeasible coverage visible, supports manual correction and day-level regeneration, and uses a reproducible fictional dataset to demonstrate the operational trade-offs.

