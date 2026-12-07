import { describe, expect, it } from "vitest"
import { ClassToTake, CourseOffering, Day, MeetingType, Schedule, SchedulerModel, Term, W_DEPTH, W_HOURS, W_LEVEL } from "../src/model/SchedulerModel"

const helper = new SchedulerModel()
const MTRF: Day[] = ["M", "T", "TH", "F"]
const LECTURE_HOURS = 4 * 50 / 60

function mk(code: string, background: ClassToTake[][] = [], labReq = false): ClassToTake {
    return { classCode: code, title: code, offerings: [], labReq, creditUnits: 1 / 3,
        recommendedBackground: background, backgroundNote: "", typicalTerms: [] }
}
function offer(c: ClassToTake, term: Term, type: MeetingType, days: Day[], start: string, end: string): CourseOffering {
    const o: CourseOffering = { parentClass: c, term, type, days, startMinute: helper.parseTime(start), endMinute: helper.parseTime(end) }
    c.offerings.push(o)
    return o
}
const score = (level: number, depth: number, hours: number) => W_LEVEL * level + W_DEPTH * depth + W_HOURS * hours
const termOf = (s: Schedule, code: string) => s.findIndex(t => t.offerings.some(o => o.parentClass.classCode === code))
const codes = (s: Schedule) => s.map(t => [...new Set(t.offerings.map(o => o.parentClass.classCode))].join("+"))

// CS1101 -> (CS2102 or CS2103) + CS2022 -> CS2223 -> CS3013 (needs a lab)
function chain() {
    const cs1101 = mk("CS1101")
    const cs2102 = mk("CS2102", [[cs1101]])
    const cs2103 = mk("CS2103", [[cs1101]])
    const cs2022 = mk("CS2022")
    const cs2223 = mk("CS2223", [[cs2102, cs2103], [cs2022]])
    const cs3013 = mk("CS3013", [[cs2223]], true)
    offer(cs1101, "A", "Lecture", MTRF, "09:00", "09:50")
    offer(cs2102, "B", "Lecture", MTRF, "10:00", "10:50")
    offer(cs2103, "B", "Lecture", MTRF, "12:00", "12:50")
    offer(cs2022, "B", "Lecture", MTRF, "10:00", "10:50") // clashes with CS2102 in B
    offer(cs2022, "C", "Lecture", MTRF, "13:00", "13:50")
    offer(cs2223, "D", "Lecture", MTRF, "11:00", "11:50")
    offer(cs2223, "A", "Lecture", MTRF, "11:00", "11:50")
    offer(cs3013, "A", "Lecture", MTRF, "14:00", "14:50")
    offer(cs3013, "A", "Lab", ["W"], "14:00", "14:50")
    offer(cs3013, "B", "Lecture", MTRF, "14:00", "14:50")  // no lab in B
    return { cs1101, cs2102, cs2103, cs2022, cs2223, cs3013 }
}

describe("time helpers", () => {
    it("parses and formats", () => {
        expect(helper.parseTime("09:00")).toBe(540)
        expect(helper.formatTime(540)).toBe("9:00 AM")
        expect(helper.formatTime(13 * 60 + 5)).toBe("1:05 PM")
        expect(helper.formatTime(0)).toBe("12:00 AM")
        expect(() => helper.parseTime("25:00")).toThrow()
        expect(() => helper.parseTime("nine")).toThrow()
    })
    it("detects overlap only on a shared day", () => {
        const a = mk("A1"), b = mk("B1")
        const x = offer(a, "A", "Lecture", ["M"], "09:00", "09:50")
        expect(helper.meetingsOverlap(x, offer(b, "A", "Lecture", ["M"], "09:30", "10:20"))).toBe(true)
        expect(helper.meetingsOverlap(x, offer(b, "A", "Lecture", ["T"], "09:30", "10:20"))).toBe(false)
        expect(helper.meetingsOverlap(x, offer(b, "A", "Lecture", ["M"], "09:50", "10:40"))).toBe(false)
    })
})

describe("background groups", () => {
    it("adds one class per group, not every alternative", () => {
        const m = new SchedulerModel()
        const c = chain()
        m.addClassToTake(c.cs3013)
        expect(m.classesToTake.map(x => x.classCode).sort()).toEqual(["CS1101", "CS2022", "CS2102", "CS2223", "CS3013"])
    })
    it("does not add background for a group covered by a taken class", () => {
        const m = new SchedulerModel()
        const c = chain()
        m.addClassTaken({ classCode: "CS2103", title: "", creditUnits: 1 / 3 })
        m.addClassToTake(c.cs2223)
        expect(m.classesToTake.map(x => x.classCode).sort()).toEqual(["CS2022", "CS2223"])
    })
    it("lets a picked alternative cover the group", () => {
        const m = new SchedulerModel()
        const c = chain()
        m.addClassToTake(c.cs2223, false)
        m.addClassToTake(c.cs2103, false)
        expect(m.addMissingBackground().sort()).toEqual(["CS1101", "CS2022"])
        expect(m.getClassToTake("CS2102")).toBeUndefined()
    })
    it("prefers the alternative that needs less background", () => {
        const m = new SchedulerModel()
        const deep = mk("CS2900", [[mk("CS1900")]])
        const shallow = mk("CS2901")
        for (const x of [deep, shallow]) offer(x, "A", "Lecture", ["M"], "09:00", "09:50")
        const top = mk("CS3900", [[deep, shallow]])
        expect(m.chooseFromGroup(top.recommendedBackground[0])).toBe(shallow)
    })
    it("does not loop on circular data", () => {
        const m = new SchedulerModel()
        const p = mk("CS9001"), q = mk("CS9002", [[p]])
        p.recommendedBackground.push([q])
        m.addClassToTake(p)
        expect(() => m.orderClasses(m.classesToTake)).toThrow(/Circular/)
    })
})

describe("difficulty score", () => {
    it("combines level, depth and weekly hours", () => {
        const m = new SchedulerModel()
        const c = chain()
        m.addClassToTake(c.cs3013)
        expect(c.cs1101.heuristicScore).toBeCloseTo(score(1, 0, LECTURE_HOURS))
        expect(c.cs2102.heuristicScore).toBeCloseTo(score(2, 1, LECTURE_HOURS))
        expect(c.cs2223.heuristicScore).toBeCloseTo(score(2, 2, LECTURE_HOURS))
        expect(c.cs3013.heuristicScore).toBeCloseTo(score(3, 3, LECTURE_HOURS + 50 / 60)) // lecture + lab
        expect(c.cs3013.offerings[0].parentClass.heuristicScore).toBe(c.cs3013.heuristicScore)
    })
    it("counts placeholder offerings as zero hours", () => {
        const c = mk("CS1500")
        c.offerings.push({ parentClass: c, term: "A", type: "Lecture", days: [], startMinute: 0, endMinute: 0 })
        expect(helper.weeklyHours(c)).toBe(0)
    })
    it("rescores when a class is marked taken", () => {
        const m = new SchedulerModel()
        const c = chain()
        m.addClassToTake(c.cs3013)
        m.addClassTaken({ classCode: "CS1101", title: "", creditUnits: 1 / 3 })
        expect(m.getClassToTake("CS1101")).toBeUndefined()
        expect(c.cs2102.heuristicScore).toBeCloseTo(score(2, 0, LECTURE_HOURS))
    })
})

describe("building blocks", () => {
    it("builds calendar terms across years", () => {
        expect(helper.buildTerms(2026, "C", 2027, "B").map(t => `${t.year}${t.term}`)).toEqual(["2026C", "2026D", "2027A", "2027B"])
        expect(() => helper.buildTerms(2027, "A", 2026, "D")).toThrow()
    })
    it("orders background before the classes that need it", () => {
        const m = new SchedulerModel()
        m.addClassToTake(chain().cs3013)
        const order = m.orderClasses(m.classesToTake).map(c => c.classCode)
        const at = (code: string) => order.indexOf(code)
        expect(at("CS1101")).toBeLessThan(at("CS2102"))
        expect(at("CS2102")).toBeLessThan(at("CS2223"))
        expect(at("CS2022")).toBeLessThan(at("CS2223"))
        expect(at("CS2223")).toBeLessThan(at("CS3013"))
    })
    it("requires background strictly earlier, respects labs, clashes and the cap", () => {
        const m = new SchedulerModel()
        const c = chain()
        m.addClassToTake(c.cs3013)
        const s = m.buildTerms(2026, "A", 2027, "D")
        const place = (x: ClassToTake, i: number) => { s[i].offerings.push(...m.findFittingOfferings(x, s[i])!) }

        expect(m.allowedTerms(c.cs1101, s, 3)).toEqual([0, 4])
        expect(m.allowedTerms(c.cs2102, s, 3)).toEqual([])
        place(c.cs1101, 0)
        expect(m.allowedTerms(c.cs2102, s, 3)).toEqual([1, 5])
        expect(m.prereqsSatisfied(c.cs2102, s, 0)).toBe(false)
        place(c.cs2102, 1)
        expect(m.allowedTerms(c.cs2022, s, 3)).toEqual([2, 5, 6]) // 2026 B clashes with CS2102
        place(c.cs2022, 2)
        expect(m.allowedTerms(c.cs2223, s, 3)).toEqual([3, 4, 7])
        place(c.cs2223, 3)
        expect(m.allowedTerms(c.cs3013, s, 3)).toEqual([4])       // B term has no lab
        expect(m.findFittingOfferings(c.cs3013, s[4])!.map(o => o.type)).toEqual(["Lecture", "Lab"])
        place(c.cs3013, 4)
        expect(m.classCodesInTerm(s[4]).size).toBe(1)             // lecture + lab = one class

        const extra = mk("CS1004"); offer(extra, "A", "Lecture", ["W"], "09:00", "09:50")
        expect(m.allowedTerms(extra, s, 1)).toEqual([])
        expect(m.allowedTerms(extra, s, 2)).toEqual([0, 4])       // both A terms hold one class
    })
})

describe("sections: labs, groups and discussions", () => {
    const term = (offerings: CourseOffering[] = []) => ({ year: 2026, term: "A" as Term, offerings, load: 0 })
    const withGroup = (o: CourseOffering, section: string, sectionGroup: string) => { o.section = section; o.sectionGroup = sectionGroup; return o }

    it("pairs a lab with the lecture from the same section group", () => {
        const c = mk("CS3000", [], true)
        withGroup(offer(c, "A", "Lecture", MTRF, "09:00", "09:50"), "L1", "g1")
        withGroup(offer(c, "A", "Lecture", MTRF, "11:00", "11:50"), "L2", "g2")
        withGroup(offer(c, "A", "Lab", ["W"], "09:00", "09:50"), "X1", "g1")
        withGroup(offer(c, "A", "Lab", ["W"], "11:00", "11:50"), "X2", "g2")
        expect(helper.findFittingOfferings(c, term())!.map(o => o.section)).toEqual(["L1", "X1"])

        // Something already sits on the first lecture's slot, so it must use L2 and L2's own lab
        const blocker = offer(mk("CS1000"), "A", "Lecture", ["M"], "09:00", "09:50")
        expect(helper.findFittingOfferings(c, term([blocker]))!.map(o => o.section)).toEqual(["L2", "X2"])

        // L2's only lab is blocked too: X1 is free but belongs to the other group, so nothing fits
        const labBlocker = offer(mk("CS1001"), "A", "Lecture", ["W"], "11:00", "11:50")
        expect(helper.findFittingOfferings(c, term([blocker, labBlocker]))).toBeUndefined()
    })
    it("falls back to any lab in the term when the lecture's group has none", () => {
        const c = mk("CS3001", [], true)
        withGroup(offer(c, "A", "Lecture", MTRF, "09:00", "09:50"), "L1", "g1")
        withGroup(offer(c, "A", "Lab", ["W"], "09:00", "09:50"), "X9", "")
        expect(helper.findFittingOfferings(c, term())!.map(o => o.section)).toEqual(["L1", "X9"])
    })
    it("needs a lab only when labReq is true, and fails when a required lab is missing", () => {
        const optional = mk("CS3002"); offer(optional, "A", "Lecture", MTRF, "09:00", "09:50"); offer(optional, "A", "Lab", ["W"], "09:00", "09:50")
        expect(helper.findFittingOfferings(optional, term())!.map(o => o.type)).toEqual(["Lecture"])
        const missing = mk("CS3003", [], true); offer(missing, "A", "Lecture", MTRF, "09:00", "09:50")
        expect(helper.findFittingOfferings(missing, term())).toBeUndefined()
    })
    it("adds a discussion when the term lists them, avoiding clashes", () => {
        const c = mk("CS2022")
        offer(c, "A", "Lecture", MTRF, "16:00", "16:50")
        withGroup(offer(c, "A", "Discussion", ["M"], "10:00", "10:50"), "D1", "")
        withGroup(offer(c, "A", "Discussion", ["M"], "12:00", "12:50"), "D2", "")
        offer(c, "B", "Lecture", MTRF, "16:00", "16:50") // B term lists no discussion

        expect(helper.findFittingOfferings(c, term())!.map(o => o.type)).toEqual(["Lecture", "Discussion"])
        const blocker = offer(mk("CS1000"), "A", "Lecture", ["M"], "10:00", "10:50")
        expect(helper.findFittingOfferings(c, term([blocker]))![1].section).toBe("D2")
        const blocker2 = offer(mk("CS1001"), "A", "Lecture", ["M"], "12:00", "12:50")
        expect(helper.findFittingOfferings(c, term([blocker, blocker2]))).toBeUndefined()
        expect(helper.findFittingOfferings(c, { year: 2026, term: "B", offerings: [], load: 0 })!.map(o => o.type)).toEqual(["Lecture"])
    })
    it("counts lecture, required lab and discussion in weekly hours, skipping placeholder terms", () => {
        const c = mk("CS2500", [], true)
        c.offerings.push({ parentClass: c, term: "A", type: "Lecture", days: [], startMinute: 0, endMinute: 0 }) // placeholder
        offer(c, "B", "Lecture", ["T", "F"], "10:00", "11:50")
        offer(c, "B", "Lab", ["W"], "09:00", "09:50")
        offer(c, "B", "Discussion", ["M"], "09:00", "09:50")
        expect(helper.weeklyHours(c)).toBeCloseTo(2 * 110 / 60 + 50 / 60 + 50 / 60)
    })
})

describe("scheduler", () => {
    it("finds the chain schedule that pure greedy misses", () => {
        const m = new SchedulerModel()
        m.addClassToTake(chain().cs3013)
        const s = m.schedule(2026, "A", 2027, "D", 3)
        for (const code of ["CS1101", "CS2102", "CS2022", "CS2223", "CS3013"]) {
            expect(s.filter(t => t.offerings.some(o => o.parentClass.classCode === code)).length).toBe(1)
        }
        expect(termOf(s, "CS1101")).toBeLessThan(termOf(s, "CS2102"))
        expect(termOf(s, "CS2102")).toBeLessThan(termOf(s, "CS2223"))
        expect(termOf(s, "CS2022")).toBeLessThan(termOf(s, "CS2223"))
        expect(termOf(s, "CS2223")).toBeLessThan(termOf(s, "CS3013"))
        expect(s.every(t => t.offerings.every((a, i) => t.offerings.every((b, j) => i >= j || !m.meetingsOverlap(a, b))))).toBe(true)
        const total = m.classesToTake.reduce((sum, c) => sum + (c.heuristicScore ?? 0), 0)
        expect(s.reduce((sum, t) => sum + t.load, 0)).toBeCloseTo(total)
    })
    it("reports the class it could not place", () => {
        const m = new SchedulerModel()
        m.addClassToTake(chain().cs3013)
        expect(() => m.schedule(2026, "A", 2026, "D", 3)).toThrow(/No schedule found: could not place CS\d{4}/)
    })
    it("balances independent classes", () => {
        const m = new SchedulerModel()
        for (const code of ["CS4100", "CS4200", "CS3300", "CS2400", "CS1500", "CS1600"]) {
            const c = mk(code)
            for (const term of ["A", "B", "C", "D"] as Term[]) c.offerings.push({ parentClass: c, term, type: "Lecture", days: [], startMinute: 0, endMinute: 0 })
            m.addClassToTake(c)
        }
        const s = m.schedule(2026, "A", 2026, "D", 3)
        expect(s.map(t => t.load)).toEqual([4, 4, 4, 3])
        expect(m.loadSummary(s)).toEqual({ heaviest: 4, target: 3.75 })
        expect(m.schedule(2026, "A", 2026, "B", 3).map(t => m.classCodesInTerm(t).size)).toEqual([3, 3])
        expect(() => m.schedule(2026, "A", 2026, "B", 2)).toThrow(/No schedule found/)
    })
    it("handles edge cases and is repeatable", () => {
        const empty = new SchedulerModel()
        expect(codes(empty.schedule(2026, "A", 2026, "B", 3))).toEqual(["", ""])
        expect(() => empty.schedule(2026, "A", 2026, "B", 0)).toThrow()
        const m = new SchedulerModel()
        m.addClassToTake(chain().cs3013)
        expect(codes(m.schedule(2026, "A", 2027, "D", 3))).toEqual(codes(m.schedule(2026, "A", 2027, "D", 3)))
    })
})
