# WPI CS Course Planner

Pick the courses you have passed and the ones you still need; the planner
builds a term-by-term schedule that keeps the hardest term as light as possible.

## Run it

```bash
npm install
npm run dev      # open the printed http://localhost:5173 address
npm test         # model, controller, and form tests
npm run build    # type-check and build into dist/
```

## Structure (Entity - Boundary - Controller)

| Folder | Role |
|---|---|
| `src/model/SchedulerModel.ts` | Entities and the scheduler: classes, offerings, calendar terms, difficulty score, backtracking search |
| `src/controller/CatalogLoader.ts` | Turns `courses.json` into linked class objects and reports data problems |
| `src/controller/SchedulerController.ts` | Use cases: fill a dropdown, search it, generate a schedule |
| `src/boundary/` | React components: `App`, `CoursePicker`, `ScheduleView` |
| `src/data/courses.json` | The catalog the app reads |

## How the schedule is made

1. **Difficulty score per course** = `1 x level` + `1.5 x background depth` + `0.25 x weekly class hours`.
   Level is the first digit of the code. Depth is how many terms of untaken
   background sit below the course. The weights are constants at the top of the model.
2. **Term load** = sum of the scores of the courses in a term.
3. **Search**: courses are ordered background-first. Each is tried in its allowed
   terms from lightest to heaviest; when a later course has nowhere to go the
   search backtracks. It keeps the schedule whose heaviest term is lightest and
   prunes branches that cannot beat it.
4. **A term is allowed** when the course is offered then, its background is taken
   or placed in an earlier term, the term is under the course limit, and its
   meetings do not overlap what is already there.

## Catalog format

```json
{
  "code": "CS3733",
  "title": "Software Engineering",
  "credit_units": 0.333333333,
  "recommended_background": [["CS2102", "CS2103", "CS2119"]],
  "background_note": "",
  "typical_terms": ["B", "C", "D"],
  "lab_required": true,
  "offerings": [
    { "term": "C", "type": "Lecture", "days": ["M", "T", "TH", "F"], "start": "14:00", "end": "14:50",
      "section": "CS 3733-CL01", "section_group": "2027 Spring C Term: CS 3733 - Software Engineering ()" },
    { "term": "C", "type": "Lab", "days": ["W"], "start": "14:00", "end": "15:50",
      "section": "CS 3733-CX01", "section_group": "2027 Spring C Term: CS 3733 - Software Engineering ()" }
  ],
  "discussion_offerings": []
}
```

- `recommended_background`: every item is required; an inner list means "any one of".
- `offerings`: `term` is A-D, `type` is `Lecture`, `Lab` or `Discussion`, `days` use
  `M T W TH F`, times are 24-hour `HH:MM`. A bad value stops the catalog from
  loading and names the course. Other fields (dates, academic year) are ignored.
- Once a course has `offerings`, it is scheduled only in the terms they cover;
  `typical_terms` is used only for a course with no `offerings`, which gets a
  placeholder lecture with unknown times in each typical term.
- What a course needs in a term: one lecture; one lab if `lab_required`; one
  discussion if `discussion_offerings` lists any for that term.
- `section_group`: a lab or discussion is taken from the same group as the
  lecture when that group has any; otherwise any section in the term is used.
- `schedule_metadata.academic_year` is shown on the page as the source of the times.

## Tests

`tests/fixture.ts` is a small made-up catalog. The controller and form tests run
on it, so they keep passing when `courses.json` changes. Only the "real catalog"
block in `tests/controller.test.ts` reads the real file, and it checks general
properties: the file loads with no warnings and every course can be planned.
