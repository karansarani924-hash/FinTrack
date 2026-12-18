import { Row, api, money } from "../lib/core";
import { Numbers } from "./forms";
import { Button } from "./ui/button";
import { useState } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
export function Special({ page, data, user, config, edit, reload }: Row) {
  const router = useRouter();
  const [result, set] = useState<Row>({}),
    [busy, wait] = useState(false),
    [question, ask] = useState(""),
    [avatar, pic] = useState(user.avatar);
  const run = (fn: () => Promise<any>) => async (e: any) => {
    e?.preventDefault();
    wait(true);
    try {
      await fn();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      wait(false);
    }
  };
  const submit = (fn: (v: Row) => Promise<any>) => (e: any) => {
    const v = Object.fromEntries(new FormData(e.currentTarget));
    return run(() => fn(v))(e);
  };
  if (page === "calculators")
    return (
      <article>
        <h3>Interest & projections</h3>
        <p>
          Estimates only. Blocked funds may earn different rates. SIP uses
          end-of-month deposits. EMI and SIP round the term to whole months.
        </p>
        <form
          onSubmit={submit(async (v) =>
            set(
              await api("calculators", "POST", {
                ...v,
                frequency: +v.frequency,
              }),
            ),
          )}
        >
          <div className="fields">
            {Object.entries({
              principal: "Principal / SIP monthly amount",
              rate: "Annual rate or inflation (%)",
              days: "Days",
              target: "Target daily interest",
            }).map(([k, v], i) => (
              <label key={k}>
                {v}
                <input
                  name={k}
                  key={k}
                  required
                  type="number"
                  step={k === "days" ? 1 : 0.01}
                  min={k === "days" ? 1 : 0}
                  defaultValue={[50000, 6, 365, 0][i]}
                />
              </label>
            ))}
            <label>
              Credit frequency
              <select name="frequency">
                <option value="4">Quarterly</option>
                <option value="12">Monthly</option>
                <option value="365">Daily</option>
                <option value="1">Annual</option>
              </select>
            </label>
          </div>
          <Button disabled={busy}>Calculate</Button>
        </form>
        <Numbers items={result} />
      </article>
    );
  if (page === "ai")
    return (
      <article>
        <h3>Ask FinTrack</h3>
        <p>Informational estimates only. The assistant cannot move money.</p>
        {data.ai.map((m: Row) => (
          <div key={m.id} className="chat">
            <b>{m.question}</b>
            <p>{m.answer}</p>
          </div>
        ))}
        <div className="row">
          {[
            "Compare spending with last month",
            "Largest category?",
            "Subscriptions?",
            "Goal savings?",
            "Budget remaining?",
            "Interest on ₹50,000 at 6%?",
          ].map((q) => (
            <button className="outline-btn" key={q} onClick={() => ask(q)}>
              {q}
            </button>
          ))}
        </div>
        <form
          onSubmit={submit(async (v) => {
            await api("ai", "POST", { question, consent: !!v.consent });
            ask("");
            reload();
          })}
        >
          <input
            required
            aria-label="Your question"
            value={question}
            onChange={(e) => ask(e.target.value)}
            placeholder="Ask about your finances…"
          />
          {config.llm && (
            <label>
              <input type="checkbox" name="consent" /> Send this question and my
              financial totals to the configured AI provider
            </label>
          )}
          <Button disabled={busy}>
            {busy ? "Checking your records…" : "Ask FinTrack"}
          </Button>
        </form>
      </article>
    );
  if (["profile", "settings"].includes(page))
    return (
      <article>
        <form
          onSubmit={submit(async (v) => {
            await api("users", "PUT", {
              name: v.name,
              avatar,
              alerts: !!v.alerts,
              mail: !!v.mail,
            });
            reload();
          })}
        >
          <h3>{user.email}</h3>
          <label>
            Name
            <input name="name" defaultValue={user.name} required />
          </label>
          <label>
            Avatar (PNG, JPG or WebP up to 200 KB)
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f || f.size > 200000)
                  return toast.error("Choose a smaller picture");
                const r = new FileReader();
                r.onload = () => pic(String(r.result));
                r.readAsDataURL(f);
              }}
            />
          </label>
          {avatar && <img width={64} src={avatar} alt="Profile" />}
          <label>
            <input type="checkbox" name="alerts" defaultChecked={user.alerts} />{" "}
            Enable reminders
          </label>
          <label>
            <input type="checkbox" name="mail" defaultChecked={user.mail} />{" "}
            Email notifications
          </label>
          <Button>Save profile</Button>
        </form>
        <form
          onSubmit={submit(async (v) => {
            await api("auth/reset", "POST", v);
            router.replace("/login");
          })}
        >
          <h3>Change password</h3>
          <input
            required
            aria-label="Current password"
            placeholder="Current password"
            type="password"
            name="old"
          />
          <input
            required
            aria-label="New password"
            placeholder="New password"
            type="password"
            name="password"
            minLength={10}
          />
          <Button>Change password</Button>
        </form>
        <button
          className="negative"
          onClick={run(async () => {
            if (confirm("Permanently erase your account and all data?")) {
              await api("users", "DELETE");
              router.replace("/");
            }
          })}
        >
          Delete account
        </button>
      </article>
    );
  if (page === "notifications")
    return (
      <article>
        <Button
          onClick={run(async () => {
            await api("notifications", "PUT");
            reload();
          })}
        >
          Mark all read
        </Button>
        {!data.notifications.length && <p>All caught up.</p>}
        {data.notifications.map((n: Row) => (
          <div className="line" key={n.id}>
            <span>
              {!n.seen && "● "}
              {n.body}
            </span>
            <button
              onClick={run(async () => {
                if (confirm("Delete notification?")) {
                  await api("notifications/" + n.id, "DELETE");
                  reload();
                }
              })}
            >
              Delete
            </button>
          </div>
        ))}
      </article>
    );
  if (page === "receipts" || page === "statements") {
    const scan = page === "receipts";
    return (
      <article>
        <h3>
          {scan
            ? "Check receipt details before saving"
            : "Map your statement columns"}
        </h3>
        <p>
          {scan
            ? "JPEG, PNG or WebP"
            : "CSV, XLSX or text PDF (Date Description Amount CR/DR)"}{" "}
          · 5 MB maximum
        </p>
        <form
          onSubmit={(e) => {
            const f = new FormData(e.currentTarget);
            return run(async () => {
              const r = await api(page, "POST", f);
              if (scan) {
                if (r.warning) toast.info(r.warning);
                edit({ k: "transactions", item: r });
              } else set({ table: r });
            })(e);
          }}
        >
          <input required type="file" aria-label="Upload" name="file" />
          <Button disabled={busy}>{busy ? "Processing…" : "Read file"}</Button>
        </form>
        {result.table && (
          <form
            onSubmit={submit(async (v) => {
              const account = v.account;
              delete v.account;
              const items = await api("statements/preview", "POST", {
                mapping: v,
                account,
                records: result.table.slice(1),
              });
              set({
                items: items.map((x: Row) => ({
                  ...x,
                  selected: !x.duplicate,
                })),
              });
            })}
          >
            <div className="fields">
              <label>
                Account
                <select required name="account">
                  {data.accounts.map((x: Row) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
              {["date", "description", "amount", "kind", "debit", "credit"].map(
                (k) => (
                  <label key={k}>
                    {k}
                    <select
                      name={k}
                      defaultValue={result.table[0].findIndex(
                        (h: string) => h.toLowerCase() === k,
                      )}
                    >
                      <option value="-1">Ignore</option>
                      {result.table[0].map((h: string, i: number) => (
                        <option key={i} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                ),
              )}
            </div>
            <Button>Preview</Button>
          </form>
        )}
        {result.items && (
          <>
            <p>
              Selected expenses ·{" "}
              {money(
                result.items.reduce(
                  (s: number, x: Row) =>
                    s +
                    (x.selected && x.record.kind === "Expense"
                      ? +x.record.amount
                      : 0),
                  0,
                ),
              )}
            </p>
            {result.items.map((x: Row, i: number) => (
              <label key={i} className="line">
                <input
                  type="checkbox"
                  checked={x.selected}
                  onChange={() =>
                    set({
                      items: result.items.map((y: Row) =>
                        y === x ? { ...x, selected: !x.selected } : y,
                      ),
                    })
                  }
                />
                {x.record.date} {x.record.description} · {x.record.category} ·{" "}
                {x.record.kind} {money(x.record.amount)}{" "}
                {x.duplicate && " · Possible duplicate"}
                {x.recurring && " · Possibly recurring"}
              </label>
            ))}
            <Button
              disabled={busy}
              onClick={run(async () => {
                await api(
                  "statements/confirm",
                  "POST",
                  result.items
                    .filter((x: Row) => x.selected)
                    .map((x: Row) => x.record),
                );
                router.push("/transactions");
              })}
            >
              Confirm import
            </Button>
          </>
        )}
      </article>
    );
  }
  return null;
}
