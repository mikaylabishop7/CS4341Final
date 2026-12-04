import tkinter as tk
from tkinter import ttk
from tkinter import messagebox
from tkinter.scrolledtext import ScrolledText
from main import loadcourses
from scheduler import buildterms, generateschedule

def main():
    window = tk.Tk()
    window.title("WPI CS Course Planner")
    window.geometry("900x800")
    heading = ttk.Label(window, text="WPI CS Course Planner", font=("Arial", 20, "bold"))
    heading.pack(pady=20)
    description = ttk.Label(window, text="Plan your future terms based on remaining courses")
    description.pack(pady=5)
    form = ttk.Frame(window, padding=20)
    form.pack(fill="x")
    form.columnconfigure(1, weight=1)
    ttk.Label(form, text="Completed courses:").grid(row=0, column=0, sticky="w", padx=5, pady=10)
    completed_Entry = ttk.Entry(form, width=50)
    completed_Entry.grid(row=0, column=1, sticky="ew", padx=5, pady=10)
    ttk.Label(form, text="Courses to schedule:").grid(row=1, column=0, sticky="w", padx=5, pady=10)
    remaining_entry = ttk.Entry(form, width=50)
    remaining_entry.grid(row=1, column=1, sticky="ew", padx=5, pady=10)
    ttk.Label(form, text="Seperate course codes with commas, Ex: CS1101, CS2102").grid(row=2, column=0, columnspan=2, sticky="w", padx=5)
    ttk.Label(form, text="Starting academic year:").grid(row=3, column=0, sticky="w", padx=5, pady=5)
    startyearentry=ttk.Entry(form)
    startyearentry.grid(row=3, column=1, sticky="ew", padx=5, pady=5)
    startyearentry.insert(0, "2026")
    ttk.Label(form, text="Starting terms:").grid(row=4, column=0, sticky="w", padx=5, pady=5)
    starttermcombo = ttk.Combobox(form, values=["A", "B", "C", "D"], state="readonly")
    starttermcombo.grid(row=4, column=1, sticky="ew", padx=5, pady=5)
    starttermcombo.set("C")
    ttk.Label(form, text="Graduation Year:").grid(row=5, column=0, sticky="w", padx=5, pady=5)
    endyearentry = ttk.Entry(form)
    endyearentry.grid(row=5, column=1, sticky="ew", padx=5, pady=5)
    endyearentry.insert(0, "2026")
    ttk.Label(form, text="Final term:").grid(row=6, column=0, sticky="w", padx=5, pady=5)
    endtermcombo = ttk.Combobox(form, values=["A", "B", "C", "D"], state="readonly")
    endtermcombo.grid(row=6, column=1, sticky="ew", padx=5, pady=5)
    endtermcombo.set("D")
    ttk.Label(form, text="Max Courses per term:").grid(row=7, column=0, sticky="w", padx=5, pady=5)
    maxcoursesentry = ttk.Entry(form)
    maxcoursesentry.grid(row=7, column=1, sticky="ew", padx=5, pady=5)
    maxcoursesentry.insert(0,"3")
    ttk.Label(form, text=("Use the starting year of the academic year: " "Ex: 2026 means 2026-27 \n"), wraplength=650
              ).grid(row=8, column=0, sticky="w", padx=5, pady=5)

    enforcebackgroundvar = tk.BooleanVar(value=True)
    backgroundcheckbox = ttk.Checkbutton(form, text="Require listed recommended background before each course", variable=enforcebackgroundvar)
    backgroundcheckbox.grid(row=9, column=0, columnspan=2, sticky="w", padx=5, pady=5)

    results = ScrolledText(window, height=10, wrap="word")
    results.tag_configure("warning", foreground="red")

    def generateclicked():
        results.delete("1.0", tk.END)

        def parsecodes(text):
            return list(dict.fromkeys(code.strip().upper().replace(" ", "")for code in text.split(",")))
        try:
            completed = parsecodes(completed_Entry.get())
            remaining = parsecodes(remaining_entry.get())
            if not remaining:
                raise ValueError("Enter at least one course to schedule")

            terms = buildterms(int(startyearentry.get()), starttermcombo.get(),int(endyearentry.get()),endtermcombo.get())
            courses = loadcourses()
            catelogcodes={course["code"] for course in courses}
            knowncodes = set(catelogcodes)
            for course in courses:
                knowncodes.update(course["recommended_background"])
            unknowncomplete = set(completed) - knowncodes
            unknownremaining = set(remaining) - catelogcodes
            overlap = set(completed) & set(remaining)
            if unknowncomplete:
                raise ValueError("unknown completed courses: " + ", ".join(sorted(unknowncomplete)) + ". check codes")
            if unknownremaining:
                raise ValueError("tese codes are not in the catalog: " + ", ".join(sorted(unknownremaining)) + ". check codes")
            if overlap:
                raise ValueError("courses can not be both remaining and completed: " + ", ".join(sorted(overlap)) + ". check codes")

            schedule = generateschedule(courses=courses, remaining_courses=remaining, completed_courses=completed, terms=terms, max_courses=int(maxcoursesentry.get()), enforce_background=enforcebackgroundvar.get())
        except ValueError as error:
            messagebox.showerror("Input error", str(error))
            return
        except(OSError, KeyError) as error:
            messagebox.showerror("catalog error", f"could not load course catalog:\n{error}")
            return
        if schedule is None:
            results.insert(tk.END, "no schedule meets rules\n" "try adding more terms or a larger course load per term")
            return
        results.insert(tk.END, "Suggested plan based on typical offerings\n")
        if enforcebackgroundvar.get():
            results.insert(tk.END, "Listed recomended background is enforced")
        else:
            results.insert(tk.END, "Warning: recommended background is not enforced or prioritized in this mode\n", "warning")
        for (year, term), codes in schedule.items():
            course_list = ", ".join(codes) if codes else "no courses"
            results.insert(tk.END, f"{year}-{year + 1}, {term}: {course_list}\n")

    generatebutton = ttk.Button(window, text="Create schedule", command = generateclicked)
    generatebutton.pack(pady=10)

    results.pack(fill="both", expand=True, padx=20, pady=10)


    window.mainloop()
if __name__ == "__main__":
    main()
