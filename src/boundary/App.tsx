import { useMemo, useState } from "react"
import coursesJson from "../data/courses.json"
import { Catalog, loadCatalog } from "../controller/CatalogLoader"
import { courseOptions, planSchedule, PlanResult } from "../controller/SchedulerController"
import { TERMS } from "../model/SchedulerModel"
import CoursePicker from "./CoursePicker"
import ScheduleView from "./ScheduleView"

// Load the catalog once, when the page loads.
function loadOnce(): { catalog: Catalog, warnings: string[], timesFrom?: string, error?: string } {
    try {
        return loadCatalog(coursesJson)
    } catch (error) {
        return { catalog: new Map(), warnings: [], error: error instanceof Error ? error.message : String(error) }
    }
}
const loaded = loadOnce()

// Boundary: the whole page. It only collects input and shows results;
// every decision is made by the controller.
export default function App() {
    const { catalog, warnings } = loaded

    const [completed, setCompleted] = useState<string[]>([])
    const [remaining, setRemaining] = useState<string[]>([])
    const [startYear, setStartYear] = useState("2026")
    const [startTerm, setStartTerm] = useState("C")
    const [endYear, setEndYear] = useState("2027")
    const [endTerm, setEndTerm] = useState("D")
    const [maxCourses, setMaxCourses] = useState("3")
    const [result, setResult] = useState<PlanResult | undefined>(undefined)

    // Any change to the input makes the shown plan out of date, so clear it.
    function change<T>(setter: (value: T) => void) {
        return (value: T) => { setter(value); setResult(undefined) }
    }

    const allOptions = useMemo(() => courseOptions(catalog), [catalog])
    const picked = (codes: string[]) => allOptions.filter(option => codes.includes(option.classCode))
    const taken = [...completed, ...remaining]

    function onSubmit(event: React.FormEvent) {
        event.preventDefault()
        setResult(planSchedule(catalog, {
            completed,
            remaining,
            startYear: Number(startYear),
            startTerm,
            endYear: Number(endYear),
            endTerm,
            maxCourses: Number(maxCourses)
        }))
    }

    if (loaded.error !== undefined) {
        return (
            <main>
                <h1>WPI CS Course Planner</h1>
                <p className="error" role="alert">Could not load the course catalog: {loaded.error}</p>
            </main>
        )
    }

    return (
        <main>
            <h1>WPI CS Course Planner</h1>
            <p className="lead">Pick what you have passed and what you still need. The planner spreads the hard courses across your terms.</p>

            <form onSubmit={onSubmit}>
                <CoursePicker
                    id="completed"
                    label="Courses already passed"
                    hint="Leave empty if you have not completed any."
                    options={courseOptions(catalog, taken)}
                    selected={picked(completed)}
                    onAdd={code => change(setCompleted)([...completed, code])}
                    onRemove={code => change(setCompleted)(completed.filter(c => c !== code))}
                />

                <CoursePicker
                    id="remaining"
                    label="Courses to schedule"
                    hint="Missing recommended background is added for you."
                    options={courseOptions(catalog, taken)}
                    selected={picked(remaining)}
                    onAdd={code => change(setRemaining)([...remaining, code])}
                    onRemove={code => change(setRemaining)(remaining.filter(c => c !== code))}
                />

                <fieldset>
                    <legend>Planning window</legend>
                    <p className="hint">Use the starting year of the academic year: 2026 means 2026-27. Summer is not included.</p>
                    <div className="row">
                        <label>
                            Start year
                            <input type="number" value={startYear} onChange={e => change(setStartYear)(e.target.value)} />
                        </label>
                        <label>
                            Start term
                            <select value={startTerm} onChange={e => change(setStartTerm)(e.target.value)}>
                                {TERMS.map(term => <option key={term} value={term}>{term}</option>)}
                            </select>
                        </label>
                        <label>
                            Final year
                            <input type="number" value={endYear} onChange={e => change(setEndYear)(e.target.value)} />
                        </label>
                        <label>
                            Final term
                            <select value={endTerm} onChange={e => change(setEndTerm)(e.target.value)}>
                                {TERMS.map(term => <option key={term} value={term}>{term}</option>)}
                            </select>
                        </label>
                        <label>
                            Max courses per term
                            <input type="number" min={1} value={maxCourses} onChange={e => change(setMaxCourses)(e.target.value)} />
                        </label>
                    </div>
                </fieldset>

                <button type="submit" className="primary">Create schedule</button>
            </form>

            {result !== undefined && !result.ok && <p className="error" role="alert">{result.error}</p>}
            {result !== undefined && result.ok && <ScheduleView plan={result} timesFrom={loaded.timesFrom} />}

            {warnings.length > 0 && (
                <details className="warnings">
                    <summary>Catalog notes ({warnings.length})</summary>
                    <ul>{warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>
                </details>
            )}
        </main>
    )
}
