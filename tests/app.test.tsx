// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

// The form is tested against the made-up fixture catalog, not the real data.
vi.mock("../src/data/courses.json", async () => ({ default: (await import("./fixture")).fixtureCatalog }))
import App from "../src/boundary/App"

afterEach(cleanup)

async function pick(user: ReturnType<typeof userEvent.setup>, label: string, search: string, optionName: RegExp) {
    const box = screen.getByRole("combobox", { name: label })
    await user.click(box)
    await user.type(box, search)
    await user.click(within(screen.getByRole("listbox", { name: label })).getByRole("option", { name: optionName }))
}
async function setWindow(user: ReturnType<typeof userEvent.setup>, startTerm: string, endYear: string) {
    await user.selectOptions(screen.getByLabelText("Start term"), startTerm)
    const end = screen.getByLabelText("Final year")
    await user.clear(end); await user.type(end, endYear)
}

describe("App", () => {
    it("plans a schedule from picked courses and shows meeting times", async () => {
        const user = userEvent.setup()
        render(<App />)

        await pick(user, "Courses already passed", "1101", /CS1101/)
        await pick(user, "Courses to schedule", "algo", /CS2223/)
        expect(screen.getByRole("button", { name: "Remove CS1101" })).toBeTruthy()
        expect(screen.getByRole("button", { name: "Remove CS2223" })).toBeTruthy()

        await setWindow(user, "A", "2027")
        await user.click(screen.getByRole("button", { name: "Create schedule" }))

        const plan = screen.getByRole("region", { name: "Suggested schedule" })
        expect(within(plan).getByText("CS2223")).toBeTruthy()
        expect(within(plan).getByText(/Added as recommended background/).textContent).toContain("CS2022, CS2102")
        expect(within(plan).queryByText("CS2103")).toBeNull()
        expect(within(plan).queryByText("CS1101")).toBeNull()
        expect(within(plan).getAllByText("Lecture").length).toBe(3)
        expect(within(plan).getAllByText("Lab").length).toBe(1)        // CS2102
        expect(within(plan).getAllByText("Discussion").length).toBe(1) // CS2022
        expect(plan.textContent).toContain("2026-2027 course listings")
    })

    it("labels a course whose times are unknown", async () => {
        const user = userEvent.setup()
        render(<App />)
        await pick(user, "Courses already passed", "algo", /CS2223/)
        await pick(user, "Courses to schedule", "analysis", /CS4120/)
        await setWindow(user, "A", "2027")
        await user.click(screen.getByRole("button", { name: "Create schedule" }))
        expect(within(screen.getByRole("region", { name: "Suggested schedule" })).getByText("Times not published")).toBeTruthy()
    })

    it("hides a picked course from both dropdowns and can remove it", async () => {
        const user = userEvent.setup()
        render(<App />)
        await pick(user, "Courses already passed", "1101", /CS1101/)

        const other = screen.getByRole("combobox", { name: "Courses to schedule" })
        await user.click(other)
        await user.type(other, "1101")
        expect(within(screen.getByRole("listbox", { name: "Courses to schedule" })).getByText("No matching course")).toBeTruthy()

        await user.click(screen.getByRole("button", { name: "Remove CS1101" }))
        await user.click(other) // focus the search box again to reopen the list
        expect(within(screen.getByRole("listbox", { name: "Courses to schedule" })).getByRole("option", { name: /CS1101/ })).toBeTruthy()
    })

    it("adds the highlighted course with the keyboard", async () => {
        const user = userEvent.setup()
        render(<App />)
        const box = screen.getByRole("combobox", { name: "Courses to schedule" })
        await user.click(box)
        await user.type(box, "cs2{ArrowDown}{Enter}")
        expect(screen.getByRole("button", { name: "Remove CS2102" })).toBeTruthy() // matches: CS2022, CS2102, ...
    })

    it("shows an error when nothing is picked or no schedule exists", async () => {
        const user = userEvent.setup()
        render(<App />)
        await user.click(screen.getByRole("button", { name: "Create schedule" }))
        expect(screen.getByRole("alert").textContent).toBe("Pick at least one course to schedule.")

        await pick(user, "Courses to schedule", "special", /CS4099/)
        expect(screen.queryByRole("alert")).toBeNull() // changing the input clears the old result
        await user.click(screen.getByRole("button", { name: "Create schedule" }))
        expect(screen.getByRole("alert").textContent).toMatch(/No schedule found/)
    })
})
