export const TERMS = ["A", "B", "C", "D"] as const
export type Term = (typeof TERMS)[number]

export const DAYS = ["M", "T", "W", "TH", "F"] as const
export type Day = (typeof DAYS)[number]

export const MEETING_TYPES = ["Lecture", "Lab", "Discussion"] as const
export type MeetingType = (typeof MEETING_TYPES)[number]

export interface ClassTaken {
    classCode: string
    title: string
    creditUnits: number
}

export interface ClassToTake {
    classCode: string
    title: string
    offerings: CourseOffering[]
    labReq: boolean
    creditUnits: number
    // Every group must be satisfied. A group is satisfied by ANY ONE class in it.
    // [[CS2102, CS2103], [CS2022]] means "(CS2102 or CS2103) and CS2022".
    recommendedBackground: ClassToTake[][]
    backgroundNote: string
    typicalTerms: readonly Term[]
    heuristicScore?: number
}

export interface CourseOffering {
    parentClass: ClassToTake
    term: Term
    type: MeetingType
    days: readonly Day[]   // empty = meeting time not known (placeholder)
    startMinute: number
    endMinute: number
    section?: string       // "CS 3733-CL01"
    sectionGroup?: string  // labs and discussions belong with a lecture of the same group
}

export interface CalendarTerm {
    year: number // starting year of the academic year: 2026 means 2026-27
    term: Term
    offerings: CourseOffering[]
    load: number // sum of heuristicScore of the classes placed here
}

export type Schedule = CalendarTerm[]

// Weights of the difficulty score. Tune these.
export const W_LEVEL = 1     // per course level: CS2223 -> 2
export const W_DEPTH = 1.5   // per step of untaken background below the class
export const W_HOURS = 0.25  // per hour of class meetings in a week

export class SchedulerModel {
    classesTaken: ClassTaken[] = []
    classesToTake: ClassToTake[] = []

    // ---------- time helpers ----------

    // "09:00" -> 540
    parseTime(text: string): number {
        const match = /^(\d{1,2}):(\d{2})$/.exec(text)
        if (!match) throw new Error(`Bad time: ${text}`)
        const hours = Number(match[1])
        const minutes = Number(match[2])
        if (hours > 23 || minutes > 59) throw new Error(`Bad time: ${text}`)
        return hours * 60 + minutes
    }

    // 540 -> "9:00 AM"
    formatTime(minute: number): string {
        const h = Math.floor(minute / 60)
        const m = minute % 60
        const suffix = h < 12 ? "AM" : "PM"
        return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${suffix}`
    }

    // Do two offerings clash? Only meaningful for offerings in the same calendar term.
    meetingsOverlap(a: CourseOffering, b: CourseOffering): boolean {
        const shareDay = a.days.some(d => b.days.includes(d))
        return shareDay && a.startMinute < b.endMinute && b.startMinute < a.endMinute
    }

    // ---------- lookups ----------

    getClassToTake(classCode: string): ClassToTake | undefined {
        return this.classesToTake.find(c => c.classCode === classCode)
    }

    getClassTaken(classCode: string): ClassTaken | undefined {
        return this.classesTaken.find(c => c.classCode === classCode)
    }

    isTaken(classCode: string): boolean {
        return this.getClassTaken(classCode) !== undefined
    }

    // ---------- difficulty score ----------

    // How many terms of untaken background sit below this class.
    // Per group it follows the class the plan will actually use: one already
    // in classesToTake if there is one, otherwise the shortest alternative.
    // The hardest group decides.
    prereqDepth(c: ClassToTake, visiting: Set<string> = new Set()): number {
        if (visiting.has(c.classCode)) return 0 // circular data: do not loop forever
        visiting.add(c.classCode)

        let depth = 0
        for (const group of c.recommendedBackground) {
            if (group.length === 0 || group.some(b => this.isTaken(b.classCode))) continue

            const planned = group.filter(b => this.getClassToTake(b.classCode) !== undefined)
            const candidates = planned.length > 0 ? planned : group
            const shortest = Math.min(...candidates.map(b => 1 + this.prereqDepth(b, visiting)))
            depth = Math.max(depth, shortest)
        }

        visiting.delete(c.classCode)
        return depth
    }

    courseLevel(classCode: string): number {
        const digit = classCode.match(/\d/) // "CS2223" -> "2"
        return digit ? Number(digit[0]) : 1
    }

    // Hours of class meetings per week: one lecture section, plus one lab
    // section when a lab is required, plus one discussion when the term has
    // them. Uses the first term that has a lecture with known times.
    // A class with only placeholder offerings counts as 0 hours.
    weeklyHours(c: ClassToTake): number {
        const hours = (o: CourseOffering | undefined) =>
            o === undefined ? 0 : o.days.length * (o.endMinute - o.startMinute) / 60

        for (const term of TERMS) {
            const inTerm = c.offerings.filter(o => o.term === term)
            const lecture = inTerm.find(o => o.type === "Lecture" && o.days.length > 0)
            if (lecture === undefined) continue

            const lab = c.labReq ? inTerm.find(o => o.type === "Lab") : undefined
            const discussion = inTerm.find(o => o.type === "Discussion")
            return hours(lecture) + hours(lab) + hours(discussion)
        }

        return 0
    }

    // Sets the score on the same object (no copy), so every
    // offering.parentClass still points at the scored class.
    // Always recomputes, because the score depends on classesTaken.
    addHeuristicScore(classToTake: ClassToTake): ClassToTake {
        classToTake.heuristicScore =
            W_LEVEL * this.courseLevel(classToTake.classCode) +
            W_DEPTH * this.prereqDepth(classToTake) +
            W_HOURS * this.weeklyHours(classToTake)

        return classToTake
    }

    rescoreAll(): void {
        for (const c of this.classesToTake) this.addHeuristicScore(c)
    }

    // ---------- building the two lists ----------

    addClassTaken(classTaken: ClassTaken): boolean {
        if (this.isTaken(classTaken.classCode))
            return false

        this.classesTaken.push(classTaken)

        // A taken class no longer needs scheduling, and it changes the
        // prerequisite depth of everything that depended on it.
        this.classesToTake = this.classesToTake.filter(c => c.classCode !== classTaken.classCode)
        this.rescoreAll()

        return true
    }

    // Is this group already covered by a class that is taken or planned?
    groupCovered(group: ClassToTake[]): boolean {
        return group.length === 0 ||
            group.some(b => this.isTaken(b.classCode) || this.getClassToTake(b.classCode) !== undefined)
    }

    // Which class of an uncovered group to add: the one that can be scheduled
    // and needs the least background of its own, then the lowest level, then
    // the one listed first.
    chooseFromGroup(group: ClassToTake[]): ClassToTake {
        const ranked = group.map((c, position) => ({
            c,
            unschedulable: c.offerings.length === 0 ? 1 : 0,
            depth: this.prereqDepth(c),
            level: this.courseLevel(c.classCode),
            position
        }))
        ranked.sort((a, b) =>
            a.unschedulable - b.unschedulable || a.depth - b.depth || a.level - b.level || a.position - b.position)
        return ranked[0].c
    }

    // The classes this class still needs: one per group that is not covered yet.
    findRecommenedBackgroundToTake(parentClass: ClassToTake): ClassToTake[] {
        const backgroundToTake: ClassToTake[] = []
        for (const group of parentClass.recommendedBackground) {
            if (this.groupCovered(group)) continue
            if (group.some(b => backgroundToTake.includes(b))) continue
            backgroundToTake.push(this.chooseFromGroup(group))
        }

        return backgroundToTake
    }

    // Adds background until every group of every planned class is covered.
    // Returns the codes it added.
    addMissingBackground(): string[] {
        const added: string[] = []

        let changed = true
        while (changed) {
            changed = false
            for (const c of [...this.classesToTake]) {
                for (const background of this.findRecommenedBackgroundToTake(c)) {
                    if (this.getClassToTake(background.classCode) !== undefined) continue
                    this.classesToTake.push(background)
                    added.push(background.classCode)
                    changed = true
                }
            }
        }

        this.rescoreAll()
        return added
    }

    // Pass addBackground = false when adding several classes in a row, then
    // call addMissingBackground() once, so a class the user picked can cover a
    // group before a different alternative is added for it.
    addClassToTake(classToAdd: ClassToTake, addBackground = true): boolean {
        // Check that it hasn't been added
        if (this.isTaken(classToAdd.classCode) || this.getClassToTake(classToAdd.classCode) !== undefined)
            return false

        this.classesToTake.push(classToAdd)

        if (addBackground) this.addMissingBackground()
        else this.rescoreAll()

        return true
    }

    findAvailableOfferings(classes: ClassToTake[]): Record<Term, CourseOffering[]> {
        const available: Record<Term, CourseOffering[]> = { A: [], B: [], C: [], D: [] }

        for (const course of classes) {
            for (const offering of course.offerings) {
                available[offering.term].push(offering)
            }
        }

        return available
    }

    // ---------- scheduling building blocks ----------

    // The empty calendar terms from start to end, in order.
    // Summer is excluded. buildTerms(2026, "C", 2027, "B") -> 2026 C, 2026 D, 2027 A, 2027 B
    buildTerms(startYear: number, startTerm: Term, endYear: number, endTerm: Term): Schedule {
        const start = startYear * 4 + TERMS.indexOf(startTerm)
        const end = endYear * 4 + TERMS.indexOf(endTerm)
        if (end < start)
            throw new Error("The ending term must not come before the starting term")

        const terms: Schedule = []
        for (let position = start; position <= end; position++) {
            terms.push({
                year: Math.floor(position / 4),
                term: TERMS[position % 4],
                offerings: [],
                load: 0
            })
        }

        return terms
    }

    // Background comes before the classes that need it; among the classes
    // that are ready, the highest score goes first.
    orderClasses(classes: ClassToTake[]): ClassToTake[] {
        const inList = new Set(classes.map(c => c.classCode))
        const done = new Set<string>()
        const remaining = [...classes]
        const ordered: ClassToTake[] = []

        // A group stops blocking once a member is taken or already ordered.
        // A group with no member in the list cannot be satisfied by ordering,
        // so it does not block here (prereqsSatisfied still checks it).
        const groupReady = (group: ClassToTake[]) =>
            group.length === 0 ||
            group.some(b => this.isTaken(b.classCode) || done.has(b.classCode)) ||
            !group.some(b => inList.has(b.classCode))

        while (remaining.length > 0) {
            const ready = remaining.filter(c => c.recommendedBackground.every(groupReady))

            if (ready.length === 0) {
                const stuck = remaining.map(c => c.classCode).join(", ")
                throw new Error(`Circular recommended background among: ${stuck}`)
            }

            ready.sort((a, b) => (b.heuristicScore ?? 0) - (a.heuristicScore ?? 0))
            const next = ready[0]

            ordered.push(next)
            done.add(next.classCode)
            remaining.splice(remaining.indexOf(next), 1)
        }

        return ordered
    }

    // The class codes already placed in one calendar term.
    // A class with a lecture and a lab has two offerings but counts once.
    classCodesInTerm(calendarTerm: CalendarTerm): Set<string> {
        return new Set(calendarTerm.offerings.map(o => o.parentClass.classCode))
    }

    // Does every group have a class that is taken, or placed in a term before termIndex?
    prereqsSatisfied(course: ClassToTake, schedule: Schedule, termIndex: number): boolean {
        const placedEarlier = new Set<string>()
        for (let i = 0; i < termIndex; i++) {
            for (const code of this.classCodesInTerm(schedule[i])) placedEarlier.add(code)
        }

        return course.recommendedBackground.every(group =>
            group.length === 0 ||
            group.some(b => this.isTaken(b.classCode) || placedEarlier.has(b.classCode)))
    }

    // The offerings this class would use in that calendar term:
    //   - one lecture
    //   - one lab, when labReq is true
    //   - one discussion, when the class lists discussions in that term
    // The lab and discussion come from the lecture's section group when that
    // group has any; otherwise any section in the term will do.
    // Nothing may overlap anything else in the term.
    // Returns undefined when the class cannot fit.
    findFittingOfferings(course: ClassToTake, calendarTerm: CalendarTerm): CourseOffering[] | undefined {
        const fits = (candidate: CourseOffering, others: CourseOffering[]) =>
            !others.some(o => this.meetingsOverlap(candidate, o))
        const group = (o: CourseOffering) => o.sectionGroup ?? ""

        const inTerm = course.offerings.filter(o => o.term === calendarTerm.term)
        const lectures = inTerm.filter(o => o.type === "Lecture")
        const labs = inTerm.filter(o => o.type === "Lab")
        const discussions = inTerm.filter(o => o.type === "Discussion")

        const partners = (lecture: CourseOffering, candidates: CourseOffering[]) => {
            const sameGroup = candidates.filter(o => group(o) === group(lecture))
            return sameGroup.length > 0 ? sameGroup : candidates
        }

        for (const lecture of lectures) {
            if (!fits(lecture, calendarTerm.offerings)) continue

            // undefined = "this part is not needed"
            const labChoices: (CourseOffering | undefined)[] = course.labReq ? partners(lecture, labs) : [undefined]
            const discussionChoices: (CourseOffering | undefined)[] = discussions.length > 0 ? partners(lecture, discussions) : [undefined]

            for (const lab of labChoices) {
                if (lab !== undefined && !fits(lab, [...calendarTerm.offerings, lecture])) continue
                const chosen = lab === undefined ? [lecture] : [lecture, lab]

                for (const discussion of discussionChoices) {
                    if (discussion === undefined) return chosen
                    if (fits(discussion, [...calendarTerm.offerings, ...chosen])) return [...chosen, discussion]
                }
            }
        }

        return undefined
    }

    // The indexes of the calendar terms where this class may go.
    allowedTerms(course: ClassToTake, schedule: Schedule, maxCourses: number): number[] {
        const allowed: number[] = []

        for (let i = 0; i < schedule.length; i++) {
            const placed = this.classCodesInTerm(schedule[i])
            if (placed.has(course.classCode)) continue
            if (placed.size >= maxCourses) continue
            if (!this.prereqsSatisfied(course, schedule, i)) continue
            if (this.findFittingOfferings(course, schedule[i]) === undefined) continue

            allowed.push(i)
        }

        return allowed
    }

    // ---------- the scheduler ----------

    // Takes the classes in orderClasses order. For each class it tries the
    // allowed terms from lowest load to highest (earlier term on a tie), which
    // is the greedy choice. When a later class has nowhere to go, it undoes the
    // last placement and tries the next term (backtracking). It keeps the
    // complete schedule with the lightest "heaviest term" and skips any branch
    // that is already at least as heavy as that one.
    // Throws when no schedule exists for these terms and this course limit.
    schedule(startYear: number, startTerm: Term, endYear: number, endTerm: Term, maxCourses: number): Schedule {
        if (maxCourses < 1)
            throw new Error("Maximum courses per term must be at least 1")

        const MAX_STEPS = 20000 // stop improving after this many placements tried

        const schedule = this.buildTerms(startYear, startTerm, endYear, endTerm)
        const coursesToTake = this.orderClasses(this.classesToTake)

        // The heaviest term can never be lighter than either of these
        const scores = coursesToTake.map(c => c.heuristicScore ?? 0)
        const total = scores.reduce((sum, score) => sum + score, 0)
        const lowerBound = Math.max(total / schedule.length, ...scores)

        let best: Schedule | undefined = undefined
        let bestHeaviest = Infinity
        let steps = 0
        let furthest = 0 // how far down the class list any attempt got

        const place = (index: number, heaviest: number): void => {
            if (index === coursesToTake.length) {
                // Complete schedule, and lighter than the best so far (heavier ones were pruned)
                best = schedule.map(t => ({ ...t, offerings: [...t.offerings] }))
                bestHeaviest = heaviest
                return
            }

            furthest = Math.max(furthest, index)
            const course = coursesToTake[index]
            const score = course.heuristicScore ?? 0

            const allowed = this.allowedTerms(course, schedule, maxCourses)
            allowed.sort((a, b) => schedule[a].load - schedule[b].load || a - b)

            for (const i of allowed) {
                if (steps >= MAX_STEPS || bestHeaviest <= lowerBound) return // out of budget, or already ideal

                const newHeaviest = Math.max(heaviest, schedule[i].load + score)
                if (newHeaviest >= bestHeaviest) continue // cannot beat the best schedule found

                const chosen = this.findFittingOfferings(course, schedule[i])
                if (chosen === undefined) continue // allowedTerms already checked this

                steps++
                const loadBefore = schedule[i].load
                schedule[i].offerings.push(...chosen)
                schedule[i].load = loadBefore + score

                place(index + 1, newHeaviest)

                // undo
                schedule[i].offerings.length -= chosen.length
                schedule[i].load = loadBefore
            }
        }

        place(0, 0)

        if (best === undefined) {
            const stuck = coursesToTake[furthest].classCode
            throw new Error(`No schedule found: could not place ${stuck}. Try more terms or a higher course limit.`)
        }

        return best
    }

    // The heaviest term load, and the ideal one (total load spread evenly).
    // The heaviest term can never be below the target.
    loadSummary(schedule: Schedule): { heaviest: number, target: number } {
        const loads = schedule.map(t => t.load)
        const total = loads.reduce((sum, load) => sum + load, 0)
        return {
            heaviest: loads.length === 0 ? 0 : Math.max(...loads),
            target: loads.length === 0 ? 0 : total / loads.length
        }
    }
}
