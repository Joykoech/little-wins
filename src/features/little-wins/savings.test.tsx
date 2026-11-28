import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SAVINGS_BASELINE, dayKey, formatKes, parseKesAmount, savingsTotals } from "./data";
import { TodaySaving } from "./linked-pages";
import { AuthProvider } from "./auth";
import { WinsProvider, useWins } from "./store";

describe("KES savings helpers", () => {
  it("formats amounts in Kenyan shillings", () => {
    expect(formatKes(14800)).toBe("KES 14,800");
  });

  it.each([
    ["200", 200],
    ["1,500", 1500],
    ["KES 300", 300],
    [" 50 ", 50],
  ])("reads %j as %d shillings", (input, expected) => {
    expect(parseKesAmount(input)).toBe(expected);
  });

  it.each(["", "0", "-20", "12.5", "abc", "2000000"])("rejects %j", (input) => {
    expect(parseKesAmount(input)).toBeNull();
  });

  it("adds each saved day on top of the sample baseline", () => {
    expect(savingsTotals({})).toEqual({
      savedDays: SAVINGS_BASELINE.days,
      amountSaved: SAVINGS_BASELINE.amount,
    });
    expect(savingsTotals({ "2026-11-27": 100, "2026-11-28": 250 })).toEqual({
      savedDays: SAVINGS_BASELINE.days + 2,
      amountSaved: SAVINGS_BASELINE.amount + 350,
    });
  });

  it("keys days by local calendar date", () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });
});

function Totals() {
  const { savedDays, amountSaved } = useWins();
  return (
    <p data-testid="totals">
      {savedDays} days · {amountSaved}
    </p>
  );
}

function renderTodaySaving() {
  render(
    <AuthProvider>
      <WinsProvider>
        <TodaySaving />
        <Totals />
      </WinsProvider>
    </AuthProvider>,
  );
  const totals = () => screen.getByTestId("totals").textContent;
  return { totals };
}

const base = SAVINGS_BASELINE;

describe("Today I saved ___ KES", () => {
  it("saves a typed amount and adds it to the totals", () => {
    const { totals } = renderTodaySaving();
    fireEvent.change(screen.getByLabelText("Today I saved"), { target: { value: "350" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByText("KES 350")).toBeInTheDocument();
    expect(totals()).toBe(`${base.days + 1} days · ${base.amount + 350}`);
  });

  it("fills the amount from a quick pick", () => {
    renderTodaySaving();
    fireEvent.click(screen.getByRole("button", { name: "200" }));
    expect(screen.getByLabelText("Today I saved")).toHaveValue("200");
  });

  it("explains an invalid amount instead of saving it", () => {
    const { totals } = renderTodaySaving();
    fireEvent.change(screen.getByLabelText("Today I saved"), { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("alert")).toHaveTextContent(/whole amount/i);
    expect(totals()).toBe(`${base.days} days · ${base.amount}`);
  });

  it("edits today's amount without counting the day twice", () => {
    const { totals } = renderTodaySaving();
    fireEvent.change(screen.getByLabelText("Today I saved"), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    fireEvent.click(screen.getByRole("button", { name: /edit/i }));
    expect(screen.getByLabelText("Today I saved")).toHaveValue("100");
    fireEvent.change(screen.getByLabelText("Today I saved"), { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: "Update" }));

    expect(screen.getByText("KES 500")).toBeInTheDocument();
    expect(totals()).toBe(`${base.days + 1} days · ${base.amount + 500}`);
  });

  it("undoes today's saving", () => {
    const { totals } = renderTodaySaving();
    fireEvent.change(screen.getByLabelText("Today I saved"), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(screen.getByRole("button", { name: /undo/i }));

    expect(screen.getByLabelText("Today I saved")).toBeInTheDocument();
    expect(totals()).toBe(`${base.days} days · ${base.amount}`);
  });
});
