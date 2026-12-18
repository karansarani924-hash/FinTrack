// @vitest-environment jsdom
import React from "react";
import { expect, test, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SpendingLab } from "../components/spending-lab";
import { money } from "../lib/core";

afterEach(cleanup);
const period = {
  start: "2024-03-01",
  end: "2024-03-02",
  previousStart: "2024-02-28",
  previousEnd: "2024-02-29",
  previousTotal: 0,
  categories: [
    { name: "Groceries", before: 0, current: 100.25, change: 100.25 },
    { name: "Travel", before: 0, current: 50, change: 50 },
  ],
};
test("combines cuts in paise and resets a deficit", () => {
  render(<SpendingLab comparison={period} savings={-60} expenses={150.25} />);
  for (const name of ["Groceries", "Travel"]) {
    fireEvent.change(screen.getByLabelText("Reduce " + name), {
      target: { value: "50" },
    });
  }
  expect(screen.getByText(money(15.13))).toBeTruthy();
  fireEvent.click(screen.getByText("Reset scenario"));
  expect(screen.getByText(money(-60))).toBeTruthy();
  expect(period.categories[0].current).toBe(100.25);
});
test("empty history has no adjustable scenario", () => {
  render(
    <SpendingLab
      comparison={{ ...period, categories: [] }}
      savings={0}
      expenses={0}
    />,
  );
  expect(screen.getByText(/No expenses recorded in either/)).toBeTruthy();
  expect(screen.queryByRole("slider")).toBeNull();
});
