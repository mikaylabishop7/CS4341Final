import { useState } from "react"
import { CourseOption, searchCourses } from "../controller/SchedulerController"

interface CoursePickerProps {
    id: string
    label: string
    hint: string
    options: CourseOption[]   // courses that can still be picked
    selected: CourseOption[]  // courses already picked
    onAdd: (classCode: string) => void
    onRemove: (classCode: string) => void
}

// Boundary: a searchable dropdown that collects several courses.
// The search itself lives in the controller (searchCourses).
export default function CoursePicker({ id, label, hint, options, selected, onAdd, onRemove }: CoursePickerProps) {
    const [query, setQuery] = useState("")
    const [open, setOpen] = useState(false)
    const [active, setActive] = useState(0)

    const matches = searchCourses(options, query)
    const activeIndex = Math.min(active, Math.max(matches.length - 1, 0))
    const listId = `${id}-list`

    function pick(option: CourseOption) {
        onAdd(option.classCode)
        setQuery("")
        setActive(0)
        setOpen(false) // close so the list does not cover the next field; typing or clicking reopens it
    }

    function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
        if (event.key === "ArrowDown") {
            event.preventDefault()
            setOpen(true)
            setActive(Math.min(activeIndex + 1, matches.length - 1))
        } else if (event.key === "ArrowUp") {
            event.preventDefault()
            setActive(Math.max(activeIndex - 1, 0))
        } else if (event.key === "Enter") {
            event.preventDefault() // never submit the form from the search box
            if (open && matches[activeIndex] !== undefined) pick(matches[activeIndex])
        } else if (event.key === "Escape") {
            setOpen(false)
        }
    }

    return (
        <div className="picker">
            <label htmlFor={id}>{label}</label>
            <p className="hint" id={`${id}-hint`}>{hint}</p>

            {selected.length > 0 && (
                <ul className="chips" aria-label={`${label}: selected`}>
                    {selected.map(option => (
                        <li key={option.classCode} className="chip" title={option.title}>
                            <span>{option.classCode}</span>
                            <button type="button" aria-label={`Remove ${option.classCode}`} onClick={() => onRemove(option.classCode)}>
                                ×
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            <div className="combo">
                <input
                    id={id}
                    type="text"
                    role="combobox"
                    aria-expanded={open}
                    aria-controls={listId}
                    aria-autocomplete="list"
                    aria-describedby={`${id}-hint`}
                    aria-activedescendant={open && matches[activeIndex] ? `${id}-${matches[activeIndex].classCode}` : undefined}
                    autoComplete="off"
                    placeholder="Search by code or title"
                    value={query}
                    onChange={event => { setQuery(event.target.value); setOpen(true); setActive(0) }}
                    onFocus={() => setOpen(true)}
                    onClick={() => setOpen(true)}
                    onBlur={() => setOpen(false)}
                    onKeyDown={onKeyDown}
                />
                {open && (
                    <ul className="options" id={listId} role="listbox" aria-label={label}>
                        {matches.length === 0 && <li className="empty">No matching course</li>}
                        {matches.map((option, index) => (
                            <li
                                key={option.classCode}
                                id={`${id}-${option.classCode}`}
                                role="option"
                                aria-selected={index === activeIndex}
                                className={index === activeIndex ? "active" : undefined}
                                // mousedown fires before the input's blur, so the list is still open
                                onMouseDown={event => { event.preventDefault(); pick(option) }}
                                onMouseEnter={() => setActive(index)}
                            >
                                <strong>{option.classCode}</strong> {option.title}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    )
}
