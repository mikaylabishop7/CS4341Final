import json
from pathlib import Path
from scheduler import buildterms, generateschedule

def loadcourses():
    folder = Path(__file__).resolve().parent
    with open(folder / "courses.json", "r", encoding="utf-8") as file:
        data = json.load(file)
    return data["courses"]

def readcoursecodes(prompt):
    text = input(prompt)
    return list(dict.fromkeys(code.strip().upper().replace(" ", "")  for code in text.split(",") if code.strip()))

def main():
    courses = loadcourses()
    print("WPI CS Course Planner")
    print("Enter course codes seperated by commas Ex: CS1101, CS2102")
    print("Leave completed courses blank if you have not completed any courses\n")
    completed = readcoursecodes("Courses already passed: ")
    remaining = readcoursecodes("Courses to schedule: ")
    if not remaining:
        print("Please enter at least one course to schedule")
        return
    print("\nUse the starting year of the academic year. Ex: C term of 2026 - 2027 uses year 2026. Summer terms are excluded\n")
    try:
        startyear = int(input("Starting academic year: "))
        startterm = input("Starting term (A/B/C/D): ").strip().upper()
        endyear = int(input("Ending academic year: "))
        endterm = input("Ending term (A/B/C/D): ").strip().upper()
        maxcourses = int(input("Maximum number of courses per term: "))
        terms = buildterms(startyear, startterm, endyear, endterm)
        schedule = generateschedule(courses=courses, remaining_courses=remaining, completed_courses=completed, terms=terms, max_courses=maxcourses, enforce_background=True)
    except ValueError as error:
        print(f"\nInput error: {error}")
        return
    print("\nSuggested Schedule:")
    print("Based on the catalog's typical offering assumptions")
    print("this version requires listed reccomended preparation.\n")
    if schedule is None:
        print("no schedule meets the selected rules")
        return
    for (year, term), codes in schedule.items():
        courselist = ",".join(codes) if codes else "No courses"
        print(f"{year}-{year + 1}, {term}: {courselist}")

if __name__ == "__main__":
    main()

