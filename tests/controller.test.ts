import { describe, expect, it } from "vitest"
import realCatalog from "../src/data/courses.json"
import { loadCatalog } from "../src/controller/CatalogLoader"
import { courseOptions, planSchedule, PlanRequest, searchCourses } from "../src/controller/SchedulerController"
import { fixtureCatalog } from "./fixture"

// Everything except the last describe block runs on the made-up fixture catalog.
const { catalog, warnings, timesFrom } = loadCatalog(fixtureCatalog)
const base: PlanRequest = { completed: ["CS1101"], remaining: ["CS2223"], startYear: 2026, startTerm: "A", endYear: 2027, endTerm: "D", maxCourses: 3 }
const plan = (change: Partial<PlanRequest>) => planSchedule(catalog, { ...base, ...change })
const error = (change: Partial<PlanRequest>) => { const r = plan(change); return r.ok ? "OK" : r.error }
const good = (change: Partial<PlanRequest>) => { const r = plan(change); if (!r.ok) throw new Error(r.error); return r }
type Good = ReturnType<typeof good>
const termOf = (r: Good, code: string) => r.rows.findIndex(row => row.courses.some(c => c.classCode === code))
const course = (r: Good, code: string) => r.rows.flatMap(row => row.courses).find(c => c.classCode === code)!

describe("catalog loader", () => {
    it("loads courses, warnings and the source year", () => {
        expect(catalog.size).toBe(11)
        expect(warnings).toEqual(["CS4099: has no terms or offerings, so it can never be scheduled"])
        expect(timesFrom).toBe("2026-2027")
    })
    it("reads groups: every item required, inner lists are alternatives", () => {
        const groups = catalog.get("CS2223")!.recommendedBackground.map(g => g.map(c => c.classCode))
        expect(groups).toEqual([["CS2102", "CS2103"], ["CS2022"]])
        expect(catalog.get("CS2223")!.recommendedBackground[0][0]).toBe(catalog.get("CS2102"))
    })
    it("reads sections, section groups and discussion_offerings", () => {
        const cs3733 = catalog.get("CS3733")!
        expect(cs3733.labReq).toBe(true)
        expect(cs3733.offerings.map(o => [o.type, o.section, o.sectionGroup])).toEqual([
            ["Lecture", "CS 3733-CL01", "g3733"], ["Lecture", "CS 3733-CL02", ""], ["Lab", "CS 3733-CX01", "g3733"], ["Lab", "CS 3733-CX02", ""]])
        expect(catalog.get("CS2022")!.offerings.filter(o => o.type === "Discussion").map(o => [o.term, o.days.join(""), o.startMinute]))
            .toEqual([["C", "M", 600], ["C", "M", 720], ["D", "W", 600]])
    })
    it("gives a course without offerings one placeholder per typical term", () => {
        expect(catalog.get("CS4120")!.offerings.map(o => [o.term, o.type, o.days.length])).toEqual([["A", "Lecture", 0], ["B", "Lecture", 0]])
    })
    it("still accepts the old flat form and messy values", () => {
        const { catalog: old, warnings: notes } = loadCatalog({ courses: [
            { code: "cs 1", title: "One", credit_units: "0.33", recommended_background: "", typical_terms: ["A"] },
            { code: "CS2", title: "Two", credit_units: 0.33, recommended_background: ["CS1", "CS1", "CS9"], typical_terms: ["B", "Z"] },
            { code: "CS2", title: "Again", credit_units: 0.33, recommended_background: [], typical_terms: ["A"] }
        ] })
        expect([...old.keys()]).toEqual(["CS1", "CS2"])
        expect(old.get("CS1")!.creditUnits).toBe(0.33)
        expect(old.get("CS2")!.recommendedBackground.map(g => g.map(c => c.classCode))).toEqual([["CS1"]])
        expect(notes.length).toBe(3) // unknown term Z, duplicate CS2, unknown background CS9
    })
    it("warns about a term that cannot work as listed", () => {
        const { warnings: notes } = loadCatalog({ courses: [
            { code: "CS1", credit_units: 0.33, typical_terms: ["A"], lab_required: true, offerings: [{ term: "A", type: "Lecture", days: ["M"], start: "09:00", end: "09:50" }] },
            { code: "CS2", credit_units: 0.33, typical_terms: ["B"], offerings: [{ term: "B", type: "Lab", days: ["W"], start: "09:00", end: "09:50" }] }
        ] })
        expect(notes).toEqual([
            "CS1: lab is required but A term lists no lab, so it cannot be scheduled then",
            "CS2: B term has no lecture, so it cannot be scheduled then"])
    })
    it("rejects bad offerings by naming the course", () => {
        const bad = (offering: object) => () => loadCatalog({ courses: [{ code: "CS1", typical_terms: ["A"], offerings: [offering] }] })
        expect(bad({ term: "A", type: "Lecture", days: ["R"], start: "09:00", end: "09:50" })).toThrow(/CS1 offering: bad day "R"/)
        expect(bad({ term: "A", type: "Seminar", days: ["M"], start: "09:00", end: "09:50" })).toThrow(/bad type/)
        expect(bad({ term: "A", type: "Lecture", days: ["M"], start: "9am", end: "09:50" })).toThrow(/bad time/)
        expect(bad({ term: "A", type: "Lecture", days: ["M"], start: "10:00", end: "09:50" })).toThrow(/end is not after start/)
        expect(() => loadCatalog({})).toThrow()
    })
})

describe("dropdown helpers", () => {
    const options = courseOptions(catalog)
    it("lists and excludes", () => {
        expect(options.map(o => o.classCode)).toEqual(["CS1101", "CS1102", "CS2022", "CS2102", "CS2103", "CS2223", "CS3133", "CS3733", "CS4099", "CS4120", "CS4341"])
        expect(options.find(o => o.classCode === "CS2223")!.label).toBe("CS2223 - Algorithms")
        expect(courseOptions(catalog, ["cs 1101", "CS2223"]).some(o => o.classCode === "CS1101" || o.classCode === "CS2223")).toBe(false)
    })
    it("searches by code or title", () => {
        expect(searchCourses(options, "algo").map(o => o.classCode)).toEqual(["CS2223", "CS4120"])
        expect(searchCourses(options, "cs 22").map(o => o.classCode)).toEqual(["CS2223"])
        expect(searchCourses(options, "4341").map(o => o.classCode)).toEqual(["CS4341"])
        expect(searchCourses(options, "  ").length).toBe(11)
        expect(searchCourses(options, "zzz")).toEqual([])
    })
})

describe("planSchedule", () => {
    it("returns errors instead of throwing", () => {
        expect(error({ remaining: [] })).toBe("Pick at least one course to schedule.")
        expect(error({ remaining: ["CS2223", "FAKE1"] })).toBe("Not in the catalog: FAKE1. Check the codes.")
        expect(error({ completed: ["CS2223"] })).toBe("Courses cannot be both completed and remaining: CS2223.")
        expect(error({ startTerm: "E" })).toBe("Terms must be A, B, C, or D.")
        expect(error({ startYear: NaN })).toBe("Start and end years must be whole numbers.")
        expect(error({ maxCourses: 0 })).toBe("Maximum courses per term must be a whole number of at least 1.")
        expect(error({ endYear: 2025 })).toBe("The ending term must not come before the starting term")
        expect(error({ remaining: ["CS4099"] })).toMatch(/could not place CS4099/)
        expect(error({ endYear: 2026, endTerm: "B" })).toMatch(/No schedule found/)
        expect(error({ completed: [] })).toBe("OK")
    })
    it("adds one alternative per group, not all of them", () => {
        const r = good({})
        expect(r.addedBackground).toEqual(["CS2022", "CS2102"])
        expect(termOf(r, "CS2102")).toBeLessThan(termOf(r, "CS2223"))
        expect(termOf(r, "CS2022")).toBeLessThan(termOf(r, "CS2223"))
        expect(course(r, "CS2102").requested).toBe(false)
        expect(course(r, "CS2223").requested).toBe(true)
    })
    it("adds nothing when completed classes cover every group", () => {
        expect(good({ completed: ["CS1102", "CS2103", "CS2022"] }).addedBackground).toEqual([])
    })
    it("uses the alternative the user picked", () => {
        expect(good({ remaining: ["CS2223", "CS2103"] }).addedBackground).toEqual(["CS2022"])
    })
    it("plans a long chain in order", () => {
        const r = good({ completed: [], remaining: ["CS4341"], endYear: 2029 })
        expect(r.addedBackground).toEqual(["CS1101", "CS2022", "CS2102", "CS2223", "CS3133"])
        const order = ["CS1101", "CS2102", "CS2223", "CS3133", "CS4341"].map(code => termOf(r, code))
        expect(order).toEqual([...order].sort((a, b) => a - b))
        expect(new Set(order).size).toBe(5)
        expect(r.heaviest).toBeGreaterThanOrEqual(r.target)
    })
    it("only uses terms a course is offered and respects the cap", () => {
        const r = good({ completed: [], remaining: ["CS4341", "CS3733", "CS4120"], endYear: 2029, maxCourses: 2 })
        for (const row of r.rows) {
            expect(row.courses.length).toBeLessThanOrEqual(2)
            for (const c of row.courses) expect(catalog.get(c.classCode)!.offerings.map(o => o.term)).toContain(row.term)
        }
    })
    it("shows lecture, lab and discussion with their sections", () => {
        const r = good({ completed: ["CS1101", "CS2102"], remaining: ["CS3733", "CS2022"], startTerm: "C", endYear: 2026, endTerm: "C" })
        expect(course(r, "CS3733").meetings).toEqual([
            { type: "Lecture", when: "M T TH F 2:00 PM-2:50 PM", section: "CS 3733-CL01" },
            { type: "Lab", when: "W 2:00 PM-3:50 PM", section: "CS 3733-CX01" }])
        expect(course(r, "CS2022").meetings.map(m => m.type)).toEqual(["Lecture", "Discussion"])
    })
    it("leaves meetings empty when the times are not known", () => {
        const r = good({ completed: ["CS2223"], remaining: ["CS4120"] })
        expect(course(r, "CS4120").meetings).toEqual([])
    })
})

// The only test that reads the real catalog. It checks properties that should
// hold for ANY valid catalog, not specific courses.
describe("real catalog", () => {
    const real = loadCatalog(realCatalog)
    it("loads without data problems", () => {
        expect(real.catalog.size).toBeGreaterThan(0)
        expect(real.warnings).toEqual([])
    })
    it("can plan every course on its own, with background, in five years", () => {
        const failed: string[] = []
        for (const code of real.catalog.keys()) {
            const r = planSchedule(real.catalog, { completed: [], remaining: [code], startYear: 2026, startTerm: "A", endYear: 2030, endTerm: "D", maxCourses: 3 })
            if (!r.ok) failed.push(`${code}: ${r.error}`)
        }
        expect(failed).toEqual([])
    })
})
