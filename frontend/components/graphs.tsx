"use client";
import Link from "next/link";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Area,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { useState } from "react";
import { Row, money } from "../lib/core";
import {
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  PiggyBank,
  Sparkles,
} from "lucide-react";
export const colors = [
  "#00ae82",
  "#6874ea",
  "#ffb04a",
  "#ef799a",
  "#47b6dc",
  "#8d64cd",
  "#4a958d",
  "#b5c34d",
];
const tip = {
  contentStyle: {
    borderRadius: 14,
    background: "var(--panel)",
    border: "1px solid var(--border)",
  },
  formatter: (v: any) => money(v),
};
export function Graph({
  data,
  initial = "Income vs expenses",
  fixed = false,
}: {
  data: Row[];
  initial?: string;
  fixed?: boolean;
}) {
  const [type, set] = useState(initial);
  const showShortfall =
    type === "Savings trend" &&
    data.some((row) => row.savings < 0) &&
    data.every((row) => row.savings <= 0);
  const keys: Record<string, string[]> = {
    "Income vs expenses": ["income", "expenses"],
    "Cash flow": ["flow"],
    "Savings trend": ["savings"],
    "Net worth": ["worth"],
    Portfolio: ["portfolio"],
    "Expense forecast": ["expenses", "forecast"],
  };
  return (
    <article>
      <div className="between">
        <h3>{fixed ? type : "Cash flow"}</h3>
        {!fixed && (
          <select
            aria-label="Chart"
            value={type}
            onChange={(e) => set(e.target.value)}
          >
            {Object.keys(keys)
              .slice(0, -1)
              .map((k) => (
                <option key={k}>{k}</option>
              ))}
          </select>
        )}
      </div>
      <div className="row my-4">
        {keys[type].map((k, i) => (
          <small key={k}>
            <i style={{ background: i ? "#a9b5fa" : colors[0] }} />
            {showShortfall ? "Savings shortfall (higher means a larger deficit)" : k}
          </small>
        ))}
      </div>
      <ResponsiveContainer width="100%" height={235}>
        <ComposedChart
          data={data}
          margin={{ top: 6, right: 10, left: 0, bottom: 0 }}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeDasharray="4 5"
          />
          <XAxis
            dataKey="date"
            tickFormatter={(v) =>
              new Date(v).toLocaleDateString("en-IN", {
                month: "short",
                day: data.length <= 5 ? "numeric" : undefined,
              })
            }
            tickMargin={9}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            reversed={showShortfall}
            width={58}
            tickFormatter={(v) =>
              "₹" + (Math.abs(v) >= 1000 ? v / 1000 + "k" : v)
            }
            axisLine={false}
            tickLine={false}
          />
          <Tooltip {...tip} cursor={{ fill: "#8395ae14" }} />
          {keys[type].map((k, i) =>
            keys[type].length > 1 ? (
              <Bar
                key={k}
                dataKey={k}
                maxBarSize={32}
                fill={i ? "#a9b5fa" : colors[0]}
                radius={[6, 6, 0, 0]}
              />
            ) : k === "savings" ? (
              <Area key={k} dataKey={k} stroke={colors[0]} fill="#00ae8222" />
            ) : (
              <Line key={k} dataKey={k} stroke={colors[0]} strokeWidth={3} />
            ),
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </article>
  );
}
export function Ring({
  items,
  title = "Spending by category",
}: {
  items: Row;
  title?: string;
}) {
  const list = Object.entries(items)
      .sort((a, b) => b[1] - a[1])
      .map(([name, value]) => ({ name, value: +value })),
    total = list.reduce((s, x) => s + x.value, 0);
  return (
    <article>
      <h3>{title}</h3>
      {total ? (
        <>
          <div className="ring">
            <ResponsiveContainer width="100%" height={195}>
              <PieChart>
                <Pie
                  data={list}
                  dataKey="value"
                  innerRadius={69}
                  outerRadius={86}
                  paddingAngle={3}
                  stroke="none"
                  cornerRadius={4}
                >
                  {list.map((x, i) => (
                    <Cell key={i} fill={colors[i % 8]} />
                  ))}
                </Pie>
                <Tooltip {...tip} />
              </PieChart>
            </ResponsiveContainer>
            <div>
              <small>Total</small>
              <h3>{money(total)}</h3>
            </div>
          </div>
          <div className="legend">
            {list.map((x, i) => (
              <small key={x.name}>
                <i style={{ background: colors[i % 8] }} />
                {x.name} · {Math.round((x.value * 100) / total)}%
              </small>
            ))}
          </div>
        </>
      ) : (
        <p>No activity for this period.</p>
      )}
    </article>
  );
}
export function Stats({ s }: { s: Row }) {
  return (
    <div className="stats">
      {[Wallet, ArrowDownLeft, ArrowUpRight, PiggyBank].map((Icon, i) => (
        <article key={i}>
          <div className="row">
            <span className={"tile t" + i}>
              <Icon size={19} />
            </span>
            {["Total balance", "Income", "Expenses", "Savings"][i]}
          </div>
          <strong>
            {money([s.balance, s.income, s.expenses, s.savings][i])}
          </strong>
          <small>
            {
              [
                money(s.available) + " available",
                "For selected period",
                "For selected period",
                Number(s.rate).toFixed(1) + "% savings rate",
              ][i]
            }
          </small>
        </article>
      ))}
    </div>
  );
}
export function Insights({ s }: { s: Row }) {
  const largest = Object.entries(s.categories).sort(
    (a: any, b: any) => b[1] - a[1],
  )[0];
  return (
    <Link className="insight" href="/ai">
      <Sparkles size={20} />
      <b>FinTrack insights</b>
      <span>
        {largest
          ? largest[0] +
            " accounts for " +
            Math.round((Number(largest[1]) * 100) / s.expenses) +
            "% of your spending."
          : "Add expenses to see your spending breakdown."}
      </span>
      <b>Ask AI →</b>
    </Link>
  );
}
