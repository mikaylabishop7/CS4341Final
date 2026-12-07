import { CourseOffering, Schedule, SchedulerModel } from "../model/SchedulerModel"
import { Catalog, isTerm, normalizeCode } from "./CatalogLoader"

// What the boundary (the form) sends.
export interface PlanRequest {
    completed: string[]     // class codes picked in the "completed" dropdown
    remaining: string[]     // class codes picked in the "to schedule" dropdown
    startYear: number       // starting year of the academic year: 2026 means 2026-27
    startTerm: string
    endYear: number
    endTerm: string
    maxCourses: number
}

export interface PlanMeeting {
    type: string            // "Lecture", "Lab" or "Discussion"
    when: string            // "M T TH F 9:00 AM-9:50 AM"
    section: string         // "CS 1101-AL01", or "" when the data has none
}

export interface PlanCourse {
    classCode: string
    title: string
    score: number
    requested: boolean      // false = added as recommended background
    meetings: PlanMeeting[] // empty when the meeting times are not known
}

// One row per calendar term, ready to display.
export interface PlanRow {
    label: string           // "2026-2027 A"
    year: number
    term: string
    courses: PlanCourse[]
    load: number
}

export type PlanResult =
    | {
        ok: true
        schedule: Schedule
        rows: PlanRow[]
        addedBackground: string[] // classes the user did not ask for, added as recommended background
        heaviest: number          // load of the hardest term
        target: number            // load per term if it were spread perfectly evenly
    }
    | { ok: false, error: string }

// One entry in a course dropdown.
export interface CourseOption {
    classCode: string
    title: string
    label: string           // "CS2223 - Algorithms"
}

// Use case: fill a dropdown.
// Every course in the catalog, sorted by code, minus the ones in `exclude`.
// Pass the other list's picks as `exclude` so a course cannot be chosen as
// both completed and remaining.
export function courseOptions(catalog: Catalog, exclude: string[] = []): CourseOption[] {
    const hidden = new Set(exclude.map(normalizeCode))
    return [...catalog.values()]
        .filter(c => !hidden.has(c.classCode))
        .map(c => ({ classCode: c.classCode, title: c.title, label: `${c.classCode} - ${c.title}` }))
        .sort((a, b) => a.classCode.localeCompare(b.classCode))
}

// Use case: search inside a dropdown.
// Matches the code or the title, ignoring case and spaces: "cs 22", "algo", "2223".
export function searchCourses(options: CourseOption[], query: string): CourseOption[] {
    const squash = (text: string) => text.toLowerCase().replace(/\s+/g, "")
    const wanted = squash(query)
    if (wanted === "") return options
    return options.filter(o => squash(o.classCode).includes(wanted) || squash(o.title).includes(wanted))
}

// Cleans a list of picked codes: normalizes, drops blanks and repeats.
function cleanCodes(codes: string[]): string[] {
    return [...new Set(codes.map(normalizeCode).filter(code => code !== ""))]
}

function describeMeeting(model: SchedulerModel, offering: CourseOffering): PlanMeeting | undefined {
    if (offering.days.length === 0) return undefined // placeholder: times unknown
    return {
        type: offering.type,
        when: `${offering.days.join(" ")} ${model.formatTime(offering.startMinute)}-${model.formatTime(offering.endMinute)}`,
        section: offering.section ?? ""
    }
}

// Use case: generate a schedule.
// Builds a fresh model on every call, so nothing is left over from the last attempt.
// Never throws: every problem comes back as { ok: false, error }.
export function planSchedule(catalog: Catalog, request: PlanRequest): PlanResult {
    const completed = cleanCodes(request.completed)
    const remaining = cleanCodes(request.remaining)

    // ---- validate the input (the dropdowns should prevent most of this, but never trust the boundary) ----
    if (remaining.length === 0)
        return { ok: false, error: "Pick at least one course to schedule." }

    const unknown = [...completed, ...remaining].filter(code => !catalog.has(code))
    if (unknown.length > 0)
        return { ok: false, error: `Not in the catalog: ${[...new Set(unknown)].join(", ")}. Check the codes.` }

    const overlap = remaining.filter(code => completed.includes(code))
    if (overlap.length > 0)
        return { ok: false, error: `Courses cannot be both completed and remaining: ${overlap.join(", ")}.` }

    const { startYear, startTerm, endYear, endTerm, maxCourses } = request
    if (!Number.isInteger(startYear) || !Number.isInteger(endYear))
        return { ok: false, error: "Start and end years must be whole numbers." }
    if (!isTerm(startTerm) || !isTerm(endTerm))
        return { ok: false, error: "Terms must be A, B, C, or D." }
    if (!Number.isInteger(maxCourses) || maxCourses < 1)
        return { ok: false, error: "Maximum courses per term must be a whole number of at least 1." }

    // ---- fill the model ----
    const model = new SchedulerModel()

    // Completed first, so their background is not pulled in.
    for (const code of completed) {
        const course = catalog.get(code)!
        model.addClassTaken({ classCode: course.classCode, title: course.title, creditUnits: course.creditUnits })
    }
    // Then everything the user picked, and only then the missing background,
    // so a picked class can cover an "any one of" group.
    for (const code of remaining) {
        model.addClassToTake(catalog.get(code)!, false)
    }
    const addedBackground = model.addMissingBackground().sort()

    // ---- schedule ----
    let schedule: Schedule
    try {
        schedule = model.schedule(startYear, startTerm, endYear, endTerm, maxCourses)
    } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }

    // ---- shape the result for display ----
    const rows: PlanRow[] = schedule.map(calendarTerm => {
        const courses: PlanCourse[] = []
        for (const offering of calendarTerm.offerings) {
            const c = offering.parentClass
            let row = courses.find(existing => existing.classCode === c.classCode)
            if (row === undefined) {
                row = {
                    classCode: c.classCode,
                    title: c.title,
                    score: c.heuristicScore ?? 0,
                    requested: remaining.includes(c.classCode),
                    meetings: []
                }
                courses.push(row)
            }
            const meeting = describeMeeting(model, offering)
            if (meeting !== undefined) row.meetings.push(meeting)
        }
        return {
            label: `${calendarTerm.year}-${calendarTerm.year + 1} ${calendarTerm.term}`,
            year: calendarTerm.year,
            term: calendarTerm.term,
            courses,
            load: calendarTerm.load
        }
    })

    return { ok: true, schedule, rows, addedBackground, ...model.loadSummary(schedule) }
}
