// A small made-up catalog for tests, so they do not break when the real
// courses.json changes. Same shape as src/data/courses.json.
const MTRF = ["M", "T", "TH", "F"]
const lecture = (term: string, start: string, end: string, section: string, group = "", days = MTRF) =>
    ({ term, type: "Lecture", days, start, end, section, section_group: group, academic_year: "2026-2027" })
const lab = (term: string, start: string, end: string, section: string, group = "", days = ["W"]) =>
    ({ term, type: "Lab", days, start, end, section, section_group: group })
const discussion = (term: string, day: string, start: string, end: string, section: string) =>
    ({ term, type: "Discussion", days: [day], start, end, section, section_group: "" })

export const fixtureCatalog = {
    courses: [
        { code: "CS1101", title: "Intro to Program Design", credit_units: 0.333, recommended_background: [], background_note: "",
          typical_terms: ["A"], lab_required: true,
          offerings: [lecture("A", "09:00", "09:50", "CS 1101-AL01", "g1101"), lab("A", "10:00", "10:50", "CS 1101-AX01", "g1101"), lab("A", "11:00", "11:50", "CS 1101-AX02", "g1101")] },
        { code: "CS1102", title: "Accelerated Intro to Program Design", credit_units: 0.333, recommended_background: [], background_note: "",
          typical_terms: ["A"], lab_required: false, offerings: [lecture("A", "09:00", "09:50", "CS 1102-AL01")] },
        { code: "CS2102", title: "Object-Oriented Design", credit_units: 0.333, recommended_background: [["CS1101", "CS1102"]], background_note: "",
          typical_terms: ["B", "D"], lab_required: true,
          offerings: [lecture("B", "12:00", "12:50", "CS 2102-BL01", "g2102b"), lab("B", "12:00", "12:50", "CS 2102-BX01", "g2102b"),
                      lecture("D", "12:00", "12:50", "CS 2102-DL01", "g2102d"), lab("D", "13:00", "13:50", "CS 2102-DX01", "g2102d")] },
        { code: "CS2103", title: "Accelerated Object-Oriented Design", credit_units: 0.333, recommended_background: [["CS1101", "CS1102"]], background_note: "",
          typical_terms: ["B"], lab_required: false, offerings: [lecture("B", "12:00", "12:50", "CS 2103-BL01")] },
        { code: "CS2022", title: "Discrete Math", credit_units: 0.333, recommended_background: [], background_note: "",
          typical_terms: ["C", "D"], lab_required: false,
          offerings: [lecture("C", "16:00", "16:50", "CS 2022-CL01"), lecture("D", "09:00", "09:50", "CS 2022-DL01")],
          discussion_offerings: [discussion("C", "M", "10:00", "10:50", "CS 2022-CD01"), discussion("C", "M", "12:00", "12:50", "CS 2022-CD02"), discussion("D", "W", "10:00", "10:50", "CS 2022-DD01")] },
        { code: "CS2223", title: "Algorithms", credit_units: 0.333, recommended_background: [["CS2102", "CS2103"], "CS2022"], background_note: "",
          typical_terms: ["A", "D"], lab_required: false,
          offerings: [lecture("A", "09:00", "09:50", "CS 2223-A01"), lecture("D", "10:00", "10:50", "CS 2223-D01"), lecture("D", "15:00", "15:50", "CS 2223-D02")] },
        { code: "CS3133", title: "Foundations of Computer Science", credit_units: 0.333, recommended_background: ["CS2022", "CS2223"], background_note: "",
          typical_terms: ["B", "C"], lab_required: false,
          offerings: [lecture("B", "09:00", "09:50", "CS 3133-B01"), lecture("C", "12:00", "12:50", "CS 3133-C01")] },
        { code: "CS3733", title: "Software Engineering", credit_units: 0.333, recommended_background: [["CS2102", "CS2103"]], background_note: "",
          typical_terms: ["C"], lab_required: true,
          offerings: [lecture("C", "14:00", "14:50", "CS 3733-CL01", "g3733"), lecture("C", "09:00", "09:50", "CS 3733-CL02", ""),
                      lab("C", "14:00", "15:50", "CS 3733-CX01", "g3733"), lab("C", "09:00", "10:50", "CS 3733-CX02", "")] },
        { code: "CS4341", title: "Introduction to Artificial Intelligence", credit_units: 0.333, recommended_background: ["CS2102", "CS2223", "CS3133"], background_note: "",
          typical_terms: ["A", "B", "C"], lab_required: false,
          offerings: [lecture("A", "08:00", "09:50", "CS 4341-A01", "", ["M", "TH"]), lecture("B", "10:00", "11:50", "CS 4341-B01", "", ["T", "F"]), lecture("C", "09:00", "10:50", "CS 4341-C01", "", ["T", "F"])] },
        { code: "CS4120", title: "Analysis of Algorithms", credit_units: 0.333, recommended_background: ["CS2223"], background_note: "Some knowledge of probability",
          typical_terms: ["A", "B"] },
        { code: "CS4099", title: "Special Topics", credit_units: 0.333, recommended_background: [], background_note: "", typical_terms: [] }
    ],
    schedule_metadata: { academic_year: "2026-2027" }
}
