import { ClassToTake, CourseOffering, Day, DAYS, MeetingType, MEETING_TYPES, Term, TERMS } from "../model/SchedulerModel"

export type Catalog = Map<string, ClassToTake>

export interface CatalogLoadResult {
    catalog: Catalog
    warnings: string[] // problems in the data that were skipped, for the team to fix
    timesFrom?: string // academic year the meeting times were taken from, e.g. "2026-2027"
}

export function isTerm(value: unknown): value is Term {
    return typeof value === "string" && (TERMS as readonly string[]).includes(value)
}

export function isDay(value: unknown): value is Day {
    return typeof value === "string" && (DAYS as readonly string[]).includes(value)
}

export function isMeetingType(value: unknown): value is MeetingType {
    return typeof value === "string" && (MEETING_TYPES as readonly string[]).includes(value)
}

// " cs 1101 " -> "CS1101"
export function normalizeCode(text: string): string {
    return text.trim().toUpperCase().replace(/\s+/g, "")
}

// "09:00" -> 540
function parseTime(text: unknown, where: string): number {
    const match = typeof text === "string" ? /^(\d{1,2}):(\d{2})$/.exec(text) : null
    if (!match) throw new Error(`${where}: bad time ${JSON.stringify(text)}`)
    const hours = Number(match[1])
    const minutes = Number(match[2])
    if (hours > 23 || minutes > 59) throw new Error(`${where}: bad time ${JSON.stringify(text)}`)
    return hours * 60 + minutes
}

// Turns the parsed courses.json into linked ClassToTake objects.
//
// Each course may have an optional "offerings" list:
//   { "term": "A", "type": "Lecture", "days": ["M","T","TH","F"], "start": "09:00", "end": "09:50",
//     "section": "CS 1101-AL01", "section_group": "..." }
// an optional "discussion_offerings" list in the same shape (type "Discussion"),
// and an optional "lab_required": true. Other fields are ignored.
//
// "recommended_background" is a list where every item is required:
//   "CS2022"               this class
//   ["CS2102", "CS2103"]   any ONE of these classes
// so ["CS2022", ["CS2102", "CS2103"]] means "CS2022 and (CS2102 or CS2103)".
//
// A course WITHOUT "offerings" gets one placeholder lecture per typical term,
// with no days, so it never clashes with anything. That keeps the scheduler
// usable until real meeting times are entered.
export function loadCatalog(raw: unknown): CatalogLoadResult {
    const warnings: string[] = []
    const catalog: Catalog = new Map()
    const backgroundCodes = new Map<string, string[][]>()

    const entries = (raw as { courses?: unknown })?.courses
    if (!Array.isArray(entries))
        throw new Error('Catalog file must look like { "courses": [ ... ] }')

    // Pass 1: build every class
    for (const entry of entries as Record<string, unknown>[]) {
        if (typeof entry?.code !== "string" || entry.code.trim() === "") {
            warnings.push("Skipped a course with no code")
            continue
        }
        const code = normalizeCode(entry.code)
        if (catalog.has(code)) {
            warnings.push(`${code} appears more than once; kept the first entry`)
            continue
        }

        const creditUnits = Number(entry.credit_units)
        if (!Number.isFinite(creditUnits)) warnings.push(`${code}: credit_units is not a number`)

        const typicalTerms: Term[] = []
        for (const t of Array.isArray(entry.typical_terms) ? entry.typical_terms : []) {
            if (isTerm(t)) { if (!typicalTerms.includes(t)) typicalTerms.push(t) }
            else warnings.push(`${code}: unknown term ${JSON.stringify(t)}`)
        }

        const course: ClassToTake = {
            classCode: code,
            title: typeof entry.title === "string" ? entry.title : code,
            offerings: [],
            labReq: entry.lab_required === true,
            creditUnits: Number.isFinite(creditUnits) ? creditUnits : 0,
            recommendedBackground: [],
            backgroundNote: typeof entry.background_note === "string" ? entry.background_note : "",
            typicalTerms
        }

        if (Array.isArray(entry.offerings)) {
            const listed = [
                ...entry.offerings,
                ...(Array.isArray(entry.discussion_offerings) ? entry.discussion_offerings : [])
            ] as Record<string, unknown>[]

            for (const o of listed) {
                const where = `${code} offering`
                if (!isTerm(o.term)) throw new Error(`${where}: bad term ${JSON.stringify(o.term)}`)
                if (!isMeetingType(o.type)) throw new Error(`${where}: bad type ${JSON.stringify(o.type)}`)
                const days = Array.isArray(o.days) ? o.days : []
                const badDay = days.find(d => !isDay(d))
                if (badDay !== undefined) throw new Error(`${where}: bad day ${JSON.stringify(badDay)}`)
                const offering: CourseOffering = {
                    parentClass: course,
                    term: o.term,
                    type: o.type,
                    days: days as Day[],
                    startMinute: parseTime(o.start, where),
                    endMinute: parseTime(o.end, where),
                    section: typeof o.section === "string" ? o.section : undefined,
                    sectionGroup: typeof o.section_group === "string" ? o.section_group : ""
                }
                if (offering.endMinute <= offering.startMinute) throw new Error(`${where}: end is not after start`)
                course.offerings.push(offering)
            }
        } else {
            // Placeholder: meeting times unknown
            for (const term of typicalTerms) {
                course.offerings.push({ parentClass: course, term, type: "Lecture", days: [], startMinute: 0, endMinute: 0 })
            }
        }

        if (course.offerings.length === 0) warnings.push(`${code}: has no terms or offerings, so it can never be scheduled`)

        // A term that cannot work as listed: no lecture, or a required lab that is missing
        for (const term of new Set(course.offerings.map(o => o.term))) {
            const inTerm = course.offerings.filter(o => o.term === term)
            if (!inTerm.some(o => o.type === "Lecture"))
                warnings.push(`${code}: ${term} term has no lecture, so it cannot be scheduled then`)
            else if (course.labReq && !inTerm.some(o => o.type === "Lab"))
                warnings.push(`${code}: lab is required but ${term} term lists no lab, so it cannot be scheduled then`)
        }

        // recommended_background is sometimes "" in the data instead of []
        const background: unknown[] = Array.isArray(entry.recommended_background) ? entry.recommended_background : []
        const groups: string[][] = []
        for (const item of background) {
            const members = (Array.isArray(item) ? item : [item])
                .filter((b): b is string => typeof b === "string" && b.trim() !== "")
                .map(normalizeCode)
            const group = [...new Set(members)]
            if (group.length === 0) continue
            const key = [...group].sort().join("|")
            if (!groups.some(g => [...g].sort().join("|") === key)) groups.push(group)
        }
        backgroundCodes.set(code, groups)

        catalog.set(code, course)
    }

    // Pass 2: link recommended background to the actual class objects
    for (const [code, groups] of backgroundCodes) {
        const course = catalog.get(code)!
        for (const codes of groups) {
            const group: ClassToTake[] = []
            for (const b of codes) {
                const background = catalog.get(b)
                if (b === code) warnings.push(`${code}: lists itself as background`)
                else if (background === undefined) warnings.push(`${code}: background ${b} is not in the catalog`)
                else group.push(background)
            }
            if (group.length > 0) course.recommendedBackground.push(group)
        }
    }

    const year = (raw as { schedule_metadata?: { academic_year?: unknown } }).schedule_metadata?.academic_year
    return { catalog, warnings, timesFrom: typeof year === "string" ? year : undefined }
}
