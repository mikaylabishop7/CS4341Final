import { PlanResult, PlanRow } from "../controller/SchedulerController"

type Plan = Extract<PlanResult, { ok: true }>

const round = (value: number) => Math.round(value * 100) / 100

// Boundary: shows a finished plan, one block per academic year.
export default function ScheduleView({ plan, timesFrom }: { plan: Plan, timesFrom?: string }) {
    const years = new Map<number, PlanRow[]>()
    for (const row of plan.rows) {
        if (!years.has(row.year)) years.set(row.year, [])
        years.get(row.year)!.push(row)
    }

    return (
        <section className="plan" aria-label="Suggested schedule">
            <h2>Suggested schedule</h2>

            <p className="summary">
                Hardest term has a load of <strong>{round(plan.heaviest)}</strong>.
                {" "}Spread perfectly evenly it would be {round(plan.target)} per term.
            </p>

            {plan.addedBackground.length > 0 && (
                <p className="notice">
                    Added as recommended background: <strong>{plan.addedBackground.join(", ")}</strong>.
                    {" "}If you already have that background, add those courses to your completed list.
                </p>
            )}

            {[...years.entries()].map(([year, rows]) => (
                <div key={year} className="year">
                    <h3>{year}-{year + 1}</h3>
                    <div className="terms">
                        {rows.map(row => (
                            <article key={row.label} className="term" aria-label={row.label}>
                                <header>
                                    <span className="term-name">{row.term} term</span>
                                    <span className="term-load">load {round(row.load)}</span>
                                </header>
                                <div className="bar" aria-hidden="true">
                                    <div style={{ width: `${plan.heaviest > 0 ? (row.load / plan.heaviest) * 100 : 0}%` }} />
                                </div>
                                {row.courses.length === 0 && <p className="none">No courses</p>}
                                <ul>
                                    {row.courses.map(course => (
                                        <li key={course.classCode}>
                                            <div className="course-head">
                                                <strong>{course.classCode}</strong>
                                                <span className="score">{round(course.score)}</span>
                                            </div>
                                            <div className="course-title">{course.title}</div>
                                            {!course.requested && <span className="badge">background</span>}
                                            {course.meetings.map(meeting => (
                                                <div key={meeting.type + meeting.section + meeting.when} className="meeting" title={meeting.section}>
                                                    <span className="meeting-type">{meeting.type}</span> {meeting.when}
                                                </div>
                                            ))}
                                            {course.meetings.length === 0 && <div className="meeting unknown">Times not published</div>}
                                        </li>
                                    ))}
                                </ul>
                            </article>
                        ))}
                    </div>
                </div>
            ))}

            <p className="footnote">
                Load is the sum of each course's difficulty score: course level, how much untaken
                background sits below it, and weekly class hours where meeting times are known.
                {timesFrom !== undefined
                    ? ` Terms and meeting times come from the ${timesFrom} course listings. Later years are assumed to repeat them, so treat those times as estimates.`
                    : " The plan is based on the terms each course is typically offered."}
                {" "}A course marked "Times not published" had no listing, so it is placed in its typical term without checking for time conflicts.
            </p>
        </section>
    )
}
