export const names: Record<string, string> = {
  dashboard: "Overview",
  transactions: "Transactions",
  accounts: "Accounts",
  budgets: "Budgets",
  goals: "Savings goals",
  investments: "Investments",
  ipos: "IPO tracker",
  subscriptions: "Subscriptions",
  reports: "Reports",
  calculators: "Calculators",
  receipts: "Scan receipt",
  statements: "Import statement",
  ai: "AI assistant",
  notifications: "Notifications",
  settings: "Settings",
  profile: "Profile",
  categories: "Categories",
  transfers: "Transfers",
  contributions: "Contributions",
  prices: "Price history",
  sales: "Sales",
  login: "Welcome back",
  register: "Create account",
  forgot: "Forgot password",
  reset: "Reset password",
  privacy: "Privacy policy",
};
export const pages = ["", ...Object.keys(names)];
export type Row = Record<string, any>;
export const money = (x: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(Number(x || 0));
export const day = (d = new Date()) =>
  d.toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
export function range(mode: string) {
  const end = day(),
    [y, m, d] = end.split("-").map(Number),
    at = (month: number, n = 1) => day(new Date(Date.UTC(y, month, n)));
  return [
    mode === "This week"
      ? at(m - 1, d - ((new Date(end).getUTCDay() + 6) % 7))
      : mode === "This year"
        ? at(0)
        : at(
            m -
              ({ "Last month": 2, "Last 3 months": 3, "Last 6 months": 6 }[
                mode
              ] || 1),
          ),
    mode === "Last month" ? at(m - 1, 0) : end,
  ];
}
let refreshing: Promise<any> | undefined;
export async function api(
  path: string,
  method = "GET",
  body?: any,
  retry = true,
): Promise<any> {
  const file = body instanceof FormData;
  const r = await fetch("/api/v1/" + path, {
    method,
    headers: {
      "X-FinTrack": "1",
      ...(!file && body ? { "Content-Type": "application/json" } : {}),
    },
    body: file ? body : JSON.stringify(body),
    cache: "no-store",
  });
  if (r.status === 401 && retry && !path.startsWith("auth/")) {
    refreshing ??= api("auth/refresh", "POST", undefined, false).finally(() => {
      refreshing = undefined;
    });
    try {
      await refreshing;
    } catch {
      location.assign("/login");
      throw Error("Please sign in");
    }
    return api(path, method, body, false);
  }
  const v = await r.json().catch(() => null);
  if (!r.ok)
    throw Error(
      Array.isArray(v?.detail)
        ? v.detail.map((x: Row) => x.loc.at(-1) + " " + x.msg).join(", ")
        : v?.detail || "Could not reach FinTrack",
    );
  return v;
}
export async function all(k: string) {
  let out: Row[] = [];
  for (;;) {
    const page = await api(k + "?limit=500&offset=" + out.length);
    out = out.concat(page);
    if (page.length < 500) return out;
  }
}
export const cats = [
  "Food and dining",
  "Groceries",
  "Shopping",
  "Transportation",
  "Housing and rent",
  "Electricity and utilities",
  "Entertainment",
  "Healthcare",
  "Education",
  "Subscriptions",
  "Travel",
  "Salary",
  "Freelance",
  "Business",
  "Interest",
  "Dividends",
  "Gifts",
  "Other",
];
