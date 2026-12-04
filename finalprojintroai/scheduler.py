
def isoffered(course, term):
    return term in course["typical_terms"]

def hasreccomendedbackground(course, completed_courses):
    options = course["recommended_background"]
    if not options:
        return True
    return any(code in completed_courses for code in options)

def findpreparedcourses(courses, remaining_courses, completed_courses, term):
    suitablecourses =[]
    for course in courses:
        if course["code"] not in remaining_courses:
            continue
        if course["code"] in completed_courses:
            continue
        if (isoffered(course, term) and hasreccomendedbackground(course, completed_courses)):
            suitablecourses.append(course["code"])
    return suitablecourses

def buildterms(start_year, start_Term, end_year, end_term):
    termorder = ["A", "B", "C", "D"]
    if start_Term not in termorder or end_term not in termorder:
        raise ValueError("Terms must be A, B, C, or D")
    start = start_year * 4 + termorder.index(start_Term)
    end = end_year * 4 + termorder.index(end_term)
    if end < start:
        raise ValueError("the ending term must not precede the starting term")
    terms = []
    for position in range(start, end + 1):
        year, term_index = divmod(position, 4)
        terms.append((year, termorder[term_index]))
    return terms

def canplacecourse(course, term, scheduled_courses, max_courses):
    return(isoffered(course, term) and len(scheduled_courses) < max_courses and course["code"] not in scheduled_courses)

def generateschedule(courses, remaining_courses, completed_courses, terms, max_courses, enforce_background=True):
    catalog = {course["code"]: course for course in courses}
    completed = set(completed_courses)
    if max_courses < 1:
        raise ValueError("Maximum courses must be at least 1")
    remaining = list(dict.fromkeys(code for code in remaining_courses if code not in completed))
    for code in remaining:
        if code not in catalog:
            raise ValueError(f"Unknown course: {code}")
        schedule = {term: [] for term in terms}
        assignedterms = {}
        def backgroundissatisfied():
            for code, term_index in assignedterms.items():
                prepared = set(completed)
                for othercode, otherindex in assignedterms.items():
                    if otherindex < term_index:
                        prepared.add(othercode)
                if not hasreccomendedbackground(catalog[code], prepared):
                    return False
            return True
        def backtrack(index):
            if index == len(remaining):
                return(not enforce_background or backgroundissatisfied())
            code = remaining[index]
            course = catalog[code]
            for term_index, term_key in enumerate(terms):
                year, term = term_key
                if canplacecourse(course, term, schedule[term_key], max_courses):
                    schedule[term_key].append(code)
                    assignedterms[code] = term_index
                    if backtrack(index + 1):
                        return True
                    schedule[term_key].pop()
                    del assignedterms[code]
            return False
        if backtrack(0):
            return schedule
        return None


