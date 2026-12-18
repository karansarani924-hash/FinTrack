"use client";
import { useState } from "react";
import { money } from "../lib/core";

type Category = {
  name: string;
  before: number;
  current: number;
  change: number;
};
type Comparison = {
  start: string;
  end: string;
  previousStart: string;
  previousEnd: string;
  previousTotal: number;
  categories: Category[];
};

const date = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const paise = (amount: number) => Math.round(amount * 100);

export function SpendingLab({
  comparison,
  expenses,
  savings,
}: {
  comparison: Comparison;
  expenses: number;
  savings: number;
}) {
  const [cuts, setCuts] = useState(new Map<string, number>());
  const [expanded, setExpanded] = useState(false);
  const { categories, previousTotal, start, end, previousStart, previousEnd } =
    comparison;
  const difference = paise(expenses) - paise(previousTotal);
  const scale = Math.max(
    1,
    ...categories.map((c) => Math.max(c.before, c.current)),
  );
  const reduction = (c: Category) =>
    Math.round((paise(c.current) * (cuts.get(c.name) ?? 0)) / 100);
  const saved = categories.reduce((sum, c) => sum + reduction(c), 0);
  return (
    <article className="spending-lab" aria-label="Spending comparison">
      <div className="between">
        <h3>What changed?</h3>
        <strong>
          {difference === 0
            ? "No change in spending"
            : money(Math.abs(difference) / 100) +
              (difference > 0 ? " more spent" : " less spent")}
        </strong>
      </div>
      <div className="row my-3">
        <small>
          <i className="period-now" />
          {date(start)} – {date(end)} · {money(expenses)}
        </small>
        <small>
          <i className="period-before" />
          {date(previousStart)} – {date(previousEnd)} · {money(previousTotal)}
        </small>
      </div>
      {!categories.length ? (
        <p>No expenses recorded in either period.</p>
      ) : (
        <>
          {!previousTotal && <p>No expenses recorded in the earlier period.</p>}
          <p>
            Categories are ranked by the size of the change. Try reducing
            spending with the sliders. Your records stay unchanged.
          </p>
          {(expanded ? categories : categories.slice(0, 4)).map((c) => (
            <div className="spending-item" key={c.name}>
              <div>
                <div className="between">
                  <strong>{c.name}</strong>
                  <span className={c.change > 0 ? "negative" : ""}>
                    {c.change > 0 ? "+" : ""}
                    {money(c.change)}
                  </span>
                </div>
                <div className="spending-bars" aria-hidden="true">
                  <div
                    className="period-now"
                    style={{ width: (c.current / scale) * 100 + "%" }}
                  />
                  <div
                    className="period-before"
                    style={{ width: (c.before / scale) * 100 + "%" }}
                  />
                </div>
                <small>
                  {money(c.current)} now · {money(c.before)} previously
                </small>
              </div>
              {c.current > 0 ? (
                <label>
                  <span className="between">
                    <span>Reduce by {cuts.get(c.name) ?? 0}%</span>
                    <strong>Save {money(reduction(c) / 100)}</strong>
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    aria-label={"Reduce " + c.name}
                    value={cuts.get(c.name) ?? 0}
                    onChange={(e) => {
                      const percent = e.currentTarget.valueAsNumber;
                      setCuts((old) => new Map(old).set(c.name, percent));
                    }}
                  />
                </label>
              ) : (
                <small>No spending this period</small>
              )}
            </div>
          ))}
          {categories.length > 4 && (
            <button
              className="outline-btn my-2"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded
                ? "Show fewer"
                : "Show all " + categories.length + " categories"}
            </button>
          )}
          <div className="scenario between">
            <div aria-live="polite">
              <small>Simulated savings for this period</small>
              <h3>{money((paise(savings) + saved) / 100)}</h3>
              <span>
                Actual {money(savings)} · Extra {money(saved / 100)}
              </span>
            </div>
            <button className="outline-btn" onClick={() => setCuts(new Map())}>
              Reset scenario
            </button>
          </div>
        </>
      )}
    </article>
  );
}
