"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { useState, useEffect } from "react";
import { Toaster, toast } from "sonner";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  ArrowLeftRight,
  Landmark,
  ChartPie,
  Target,
  TrendingUp,
  Layers,
  Repeat,
  ChartColumn,
  Calculator,
  ScanLine,
  FileInput,
  Sparkles,
  Settings,
  Bell,
  Menu,
  Moon,
  Sun,
  LogOut,
  Plus,
  Pencil,
  Trash2,
  CalendarDays,
  ShoppingBag,
  Utensils,
  Car,
  Wallet,
  PanelLeft,
} from "lucide-react";
import { Row, names, day, money, api, all, range } from "../lib/core";
import { Graph, Ring, Stats, Insights } from "./graphs";
import { SpendingLab } from "./spending-lab";
import { Auth, Brand, Editor, Progress, Numbers } from "./forms";
import { Special } from "./special";
import { Button } from "./ui/button";
const nav = [
  LayoutDashboard,
  ArrowLeftRight,
  Landmark,
  ChartPie,
  Target,
  TrendingUp,
  Layers,
  Repeat,
  ChartColumn,
  Calculator,
  ScanLine,
  FileInput,
  Sparkles,
];
const links: Row = {
  transactions: ["categories", "receipts", "statements"],
  accounts: ["transfers", "transactions"],
  goals: ["contributions"],
  investments: ["prices", "sales"],
  transfers: ["accounts"],
  prices: ["investments"],
  sales: ["investments"],
  contributions: ["goals"],
  categories: ["transactions"],
};
export default function Workspace({ page }: { page: string }) {
  const router = useRouter();
  const guest = [
    "",
    "login",
    "register",
    "forgot",
    "reset",
    "privacy",
  ].includes(page);
  const [config, C] = useState<Row>(),
    [user, U] = useState<Row>(),
    [data, D] = useState<Row>(),
    [error, E] = useState(""),
    [edit, M] = useState<Row>(),
    [dark, T] = useState(false),
    [fold, F] = useState(false),
    [open, O] = useState(false),
    [bell, B] = useState(false);
  const [mode, V] = useState("This month"),
    [[start, end], R] = useState(
      range(page === "investments" ? "Last 6 months" : "This month"),
    ),
    [account, A] = useState(""),
    [filters, H] = useState<Row>({});
  const query = new URLSearchParams({ start, end, account }).toString();
  async function load() {
    try {
      E("");
      const cfg = await api("config");
      C(cfg);
      if (guest) return;
      const me = await api("users");
      U(me);
      const keys = Array.from(
        new Set([
          "accounts",
          "categories",
          "goals",
          "investments",
          ...(cfg.fields[page] ? [page] : []),
        ]),
      );
      const entries = await Promise.all(
        keys.map(async (k) => [k, await all(k)]),
      );
      const [s, notifications, ai, forecast] = await Promise.all([
        api("dashboard?" + query + (page === "reports" ? "&compare=true" : "")),
        api("notifications"),
        page === "ai" ? api("ai") : [],
        page === "reports" ? api("predictions") : null,
      ]);
      D({ ...Object.fromEntries(entries), s, notifications, ai, forecast });
    } catch (e: any) {
      E(e.message);
    }
  }
  useEffect(() => {
    T(localStorage.theme === "dark");
    const id = new URLSearchParams(location.search).get("account");
    if (page === "transactions" && id && !account && !data) {
      A(id);
      return;
    }
    load();
  }, [query]);
  function reload() {
    toast.success("Changes saved");
    load();
  }
  const toasts = <Toaster richColors position="top-center" />;
  if (error)
    return (
      <main>
        <h3>{error}</h3>
        <Button
          onClick={() => {
            R(range("This month"));
            load();
          }}
        >
          Retry
        </Button>
        <Link href="/">Home</Link>
      </main>
    );
  if (config && guest)
    return (
      <>
        {toasts}
        <Auth config={config} page={page} />
      </>
    );
  if (!data || !user || !config)
    return (
      <main aria-label="Loading" className="animate-pulse">
        <article className="h-32" />
        <article className="h-96" />
      </main>
    );
  const { s, notifications, forecast } = data;
  const dashboard = page === "dashboard",
    reports = page === "reports",
    tx = page === "transactions",
    period = dashboard || reports || tx || page === "budgets";
  const add = dashboard ? "transactions" : page;
  const action = async (path: string, method = "DELETE") => {
    if (method === "DELETE" && !confirm("Permanently delete this record?"))
      return;
    try {
      await api(path, method);
      reload();
    } catch (e: any) {
      toast.error(e.message);
    }
  };
  const list: Row[] = tx
    ? data.transactions
        .filter(
          (x: Row) =>
            x.date >= start &&
            x.date <= end &&
            (!account || x.account === account) &&
            ["category", "method", "kind"].every(
              (k) => !filters[k] || x[k] === filters[k],
            ) &&
            [x.description, x.notes, x.tags]
              .join(" ")
              .toLowerCase()
              .includes((filters.search || "").toLowerCase()) &&
            +x.amount >= +(filters.min || 0) &&
            +x.amount <= +(filters.max || Infinity),
        )
        .sort((a: Row, b: Row) =>
          filters.sort === "Amount"
            ? b.amount - a.amount
            : filters.sort === "Oldest"
              ? a.date.localeCompare(b.date)
              : b.date.localeCompare(a.date),
        )
    : data[page] || [];
  const allocation: Row = {};
  s.holdings.forEach(
    (h: Row) =>
      (allocation[h.kind] = (allocation[h.kind] || 0) + Number(h.value)),
  );
  function lines(items: Row[]) {
    if (!data) return null;
    return items.length ? (
      items.map((x) => {
        const Icon =
          (
            {
              "Food and dining": Utensils,
              Shopping: ShoppingBag,
              Transportation: Car,
            } as Row
          )[x.category] || Wallet;
        const detail = (
          page === "budgets"
            ? s.budgets
            : page === "goals"
              ? s.goals
              : page === "investments"
                ? s.holdings
                : []
        ).find((v: Row) => v.id === x.id);
        return (
          <div key={x.id} className="record">
            <div className="line">
              <span
                className={
                  "tile t" +
                  (x.kind === "Income" ? 1 : x.category === "Shopping" ? 3 : 2)
                }
              >
                <Icon size={18} />
              </span>
              <div className="grow">
                <b>
                  {x.description ||
                    x.name ||
                    x.category ||
                    x.kind ||
                    names[page]}
                </b>
                <small>
                  {tx || dashboard || reports
                    ? [x.category, x.date || x.next, x.method]
                        .filter(Boolean)
                        .join(" · ")
                    : Object.entries(x)
                        .filter(
                          ([k, v]) =>
                            ![
                              "id",
                              "created_at",
                              "updated_at",
                              "name",
                              "amount",
                            ].includes(k) &&
                            v !== null &&
                            v !== "",
                        )
                        .map(
                          ([k, v]) =>
                            k +
                            " " +
                            (data.accounts
                              .concat(data.goals, data.investments)
                              .find((a: Row) => a.id === v)?.name ?? String(v)),
                        )
                        .join(" · ")}
                </small>
                {tx && (
                  <small>
                    {x.tags} {x.notes}{" "}
                    {x.receipt && (
                      <a href={"/api/v1/receipts/" + x.receipt}>Receipt</a>
                    )}
                  </small>
                )}
              </div>
              {x.amount && (
                <b className={x.kind === "Income" ? "positive" : ""}>
                  {x.kind === "Expense" ? "−" : x.kind === "Income" ? "+" : ""}
                  {money(x.amount)}
                </b>
              )}
              {page === "accounts" && (
                <div>
                  <b>{money(s.balances[x.id])}</b>
                  {x.kind === "Credit card" && (
                    <small>Due {money(Math.max(0, -s.balances[x.id]))}</small>
                  )}
                  <a href={"/transactions?account=" + x.id}>Activity</a>
                </div>
              )}
              {page === "subscriptions" && !x.inactive && x.next <= day() && (
                <button
                  onClick={() =>
                    confirm("Record this expense?") &&
                    action(
                      "subscriptions/" + x.id + "/confirm?due=" + x.next,
                      "POST",
                    )
                  }
                >
                  Confirm
                </button>
              )}
              {config!.fields[page] && (
                <>
                  <button
                    aria-label="Edit"
                    onClick={() => M({ k: page, item: x })}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    aria-label="Delete"
                    onClick={() => action(page + "/" + x.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </>
              )}
            </div>
            {detail && page !== "investments" && <Goal x={detail} />}
            {detail && page === "investments" && (
              <>
                <Numbers
                  items={{
                    cost: detail.cost,
                    value: detail.value,
                    realized: detail.realized,
                    unrealized: detail.unrealized,
                    gain: detail.gain,
                  }}
                />
                <small>
                  {Number(detail.percent).toFixed(2)}% · Manual price{" "}
                  {detail.asof || "unavailable, using cost"}{" "}
                  {detail.asof && detail.asof < day() ? " · Stale" : ""}
                </small>
              </>
            )}
            {page === "ipos" && (
              <small>
                Listing gain at full allotment ·{" "}
                {x.listing_price > 0
                  ? money((x.listing_price - x.issue) * x.lots * x.lot_size)
                  : "Unavailable"}
              </small>
            )}
          </div>
        );
      })
    ) : (
      <p>No records yet. Add an entry or change the date range.</p>
    );
  }
  return (
    <div
      className={
        (dark ? "dark " : "") +
        (fold ? "fold " : "") +
        (open ? "open " : "") +
        "shell"
      }
    >
      {toasts}
      {open && (
        <button
          aria-label="Close menu"
          className="scrim"
          onClick={() => O(false)}
        />
      )}
      <aside>
        <Brand />
        <nav>
          {nav.map((Icon, i) => {
            const k = Object.keys(names)[i];
            return (
              <div key={k}>
                {[0, 5, 9].includes(i) && (
                  <small>
                    {i === 0 ? "Workspace" : i === 5 ? "Planning" : "Tools"}
                  </small>
                )}
                <a
                  title={names[k]}
                  href={"/" + k}
                  className={page === k ? "active" : ""}
                >
                  <Icon size={18} />
                  <span>{names[k]}</span>
                </a>
              </div>
            );
          })}
        </nav>
        <Link href="/settings">
          <Settings size={18} />
          <span>Settings</span>
        </Link>
        <button
          title="Sign out"
          onClick={async () => {
            await api("auth/logout", "POST");
            router.replace("/login");
          }}
        >
          <LogOut size={18} />
          <span>Sign out</span>
        </button>
      </aside>
      <div className="body">
        <header>
          <button aria-label="Menu" className="mobile" onClick={() => O(true)}>
            <Menu />
          </button>
          <button
            aria-label="Collapse"
            className="desktop"
            onClick={() => F(!fold)}
          >
            <PanelLeft size={19} />
          </button>
          <b className="grow">{names[page]}</b>
          {user.demo && <small className="badge">Demo</small>}
          <button
            aria-label="Theme"
            onClick={() => {
              localStorage.theme = dark ? "light" : "dark";
              T(!dark);
            }}
          >
            {dark ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          <button
            aria-label="Alerts"
            className="relative"
            onClick={() => B(!bell)}
          >
            <Bell size={20} />
            {notifications.some((n: Row) => !n.seen) && <i className="dot" />}
          </button>
          {bell && (
            <article className="popup">
              {notifications.slice(0, 4).map((n: Row) => (
                <p key={n.id}>{n.body}</p>
              ))}
              <Link href="/notifications">See all notifications →</Link>
            </article>
          )}
          <Link href="/profile" className="row">
            {user.avatar ? (
              <img src={user.avatar} alt="" className="avatar" />
            ) : (
              <span className="avatar">{user.name[0]}</span>
            )}
            <b className="desktop">{user.name}</b>
          </Link>
        </header>
        <motion.main initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <div className="between toolbar">
            <div>
              <h1>
                {dashboard
                  ? "Welcome back, " + user.name.split(" ")[0]
                  : names[page]}
              </h1>
              {dashboard && <small>Here’s your financial overview.</small>}
            </div>
            <div className="row">
              {period && (
                <label className="period">
                  <CalendarDays size={16} />
                  <select
                    aria-label="Period"
                    value={mode}
                    onChange={(e) => {
                      V(e.target.value);
                      if (e.target.value !== "Custom") R(range(e.target.value));
                    }}
                  >
                    {[
                      "This week",
                      "This month",
                      "Last month",
                      "Last 3 months",
                      "Last 6 months",
                      "This year",
                      "Custom",
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
              )}
              {config.fields[add] && (
                <Button onClick={() => M({ k: add })}>
                  <Plus size={17} />{" "}
                  {add === "transactions" ? "Add transaction" : "Add new"}
                </Button>
              )}
            </div>
          </div>
          {mode === "Custom" && (
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                const v = new FormData(e.currentTarget);
                R([String(v.get("from")), String(v.get("to"))]);
              }}
            >
              <input
                aria-label="From"
                type="date"
                name="from"
                required
                defaultValue={start}
              />
              <input
                aria-label="To"
                name="to"
                type="date"
                defaultValue={end}
                required
              />
              <Button>Apply</Button>
            </form>
          )}
          {links[page] && (
            <div className="row">
              {links[page].map((k: string) => (
                <a className="outline-btn" key={k} href={"/" + k}>
                  {names[k]}
                </a>
              ))}
            </div>
          )}
          {(reports || tx) && (
            <div className="row">
              <select
                aria-label="Account"
                value={account}
                onChange={(e) => A(e.target.value)}
              >
                <option value="">All accounts</option>
                {data.accounts.map((x: Row) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
              {["csv", "xlsx"].map((k) => (
                <a
                  key={k}
                  className="outline-btn"
                  href={"/api/v1/reports/" + k + "?" + query}
                >
                  Export period · {k.toUpperCase()}
                </a>
              ))}
              {reports && (
                <Button onClick={() => window.print()}>Print / PDF</Button>
              )}
            </div>
          )}
          {(dashboard || reports) && (
            <>
              <Stats s={s} />
              {reports && s.comparison && (
                <SpendingLab key={query} comparison={s.comparison} savings={s.savings} expenses={s.expenses} />
              )}
              <div className="split">
                <Graph data={s.series} />
                <Ring items={s.categories} />
              </div>
              <Insights s={s} />
              <div className="split">
                <article>
                  <div className="between">
                    <h3>Recent transactions</h3>
                    <Link href="/transactions">View all →</Link>
                  </div>
                  {lines(s.recent)}
                </article>
                <article>
                  <h3>Budget usage</h3>
                  {s.budgets.map((x: Row) => (
                    <Goal key={x.id} x={x} />
                  ))}
                  {!s.budgets.length && (
                    <Link href="/budgets">Set a budget →</Link>
                  )}
                </article>
              </div>
              <Numbers
                items={{
                  "Net worth": s.worth,
                  Investments: s.investments,
                  "Monthly bills": s.monthly,
                  "IPO holds": s.blocked,
                }}
              />
              <div className="split">
                <article>
                  <h3>Savings goals</h3>
                  {s.goals.map((x: Row) => (
                    <Goal key={x.id} x={x} />
                  ))}
                  <Link href="/goals">Manage goals →</Link>
                </article>
                <article>
                  <h3>Upcoming payments</h3>
                  {lines(s.bills.slice(0, 5))}
                </article>
              </div>
            </>
          )}
          {(reports || page === "investments") && (
            <>
              <p>
                Manual holdings · Historical values use purchase cost until a
                dated price is recorded. Holdings are separate from ledger
                accounts.
              </p>
              <div className="split">
                <Graph data={s.series} initial="Portfolio" fixed />
                <Ring items={allocation} title="Asset allocation" />
              </div>
              {s.holdings.map((x: Row) => (
                <article key={x.id}>
                  {x.name}
                  <Numbers
                    items={{ cost: x.cost, value: x.value, gain: x.gain }}
                  />
                </article>
              ))}
            </>
          )}
          {reports && (
            <>
              <h3>
                {start} – {end} · Goals, subscriptions and forecasts are current
                across the workspace unless filtered.
              </h3>
              <Graph data={s.series} initial="Net worth" fixed />
              <article>
                <h3>Spending outlook</h3>
                <p>{forecast.message}</p>
                {forecast.metrics && (
                  <>
                    <Numbers
                      items={{
                        "Estimated expenses": forecast.forecast,
                        "Trend per month": forecast.trend,
                        ...forecast.categories,
                      }}
                    />
                    <Numbers plain items={forecast.metrics} />
                    <Graph
                      data={forecast.series}
                      initial="Expense forecast"
                      fixed
                    />
                    {forecast.unusual.map((v: string, i: number) => (
                      <p key={i}>Unusual · {v}</p>
                    ))}
                  </>
                )}
              </article>
            </>
          )}
          {page === "ipos" && (
            <Numbers
              plain
              items={{
                Applications: s.applications,
                Allotted: s.allotted,
                Success: Number(s.success).toFixed(1) + "%",
                Blocked: money(s.blocked),
                Realized: money(s.realized),
              }}
            />
          )}
          {page === "subscriptions" && (
            <Numbers items={{ Monthly: s.monthly, Annual: s.monthly * 12 }} />
          )}
          {page === "accounts" && (
            <Numbers items={{ Available: s.available, Total: s.balance }} />
          )}
          {tx && (
            <div className="row">
              {[
                "search",
                "min",
                "max",
                "category",
                "method",
                "kind",
                "sort",
              ].map((k) => {
                const change = (e: any) =>
                  H({ ...filters, [k]: e.target.value });
                return ["search", "min", "max"].includes(k) ? (
                  <input
                    key={k}
                    aria-label={k}
                    type={k === "search" ? "search" : "number"}
                    placeholder={k}
                    onChange={change}
                  />
                ) : (
                  <select key={k} aria-label={k} onChange={change}>
                    <option value="">{k}</option>
                    {(k === "sort"
                      ? ["Newest", "Oldest", "Amount"]
                      : Array.from(
                          new Set<string>(
                            data.transactions.map((x: Row) => x[k]),
                          ),
                        )
                    ).map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                );
              })}
            </div>
          )}
          {config.fields[page] && <article>{lines(list)}</article>}
          <Special {...{ page, data, user, config, edit: M, reload }} />
        </motion.main>
      </div>
      {edit && (
        <Editor
          onAccountCreated={(created: Row) =>
            D({ ...data, accounts: [...data.accounts, created] })
          }
          {...{ edit, data, config, close: () => M(undefined), save: reload }}
        />
      )}
    </div>
  );
}
function Goal({ x }: { x: Row }) {
  return (
    <div className="goal">
      <div className="between">
        <b>
          {x.name} {x.month}
        </b>
        <b>{Math.round(x.percent)}%</b>
      </div>
      <Progress value={x.percent} />
      <small>
        {money(x.spent ?? x.saved)} of {money(x.amount)} ·{" "}
        {x.completed
          ? "Completed"
          : x.left != null
            ? money(x.left) + " left"
            : money(x.required) + "/mo required"}
      </small>
    </div>
  );
}
