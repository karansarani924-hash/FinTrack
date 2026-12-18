"use client";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { toast } from "sonner";
import { Row, api, day, names, cats, money } from "../lib/core";
import { Button } from "./ui/button";
import { X, ArrowRight } from "lucide-react";
import Script from "next/script";
export function Brand() {
  return (
    <Link href="/" className="brand">
      <svg width="35" height="35" viewBox="0 0 36 36">
        <rect width="36" height="36" rx="11" fill="#00b687" />
        <path d="M9 25V15L15 9H28L23 14H15V17H23L18 22H15V25Z" fill="white" />
      </svg>
      FinTrack
    </Link>
  );
}
export function Auth({ page, config }: { page: string; config: Row }) {
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm();
  const login = page === "login",
    reg = page === "register";
  async function auth(data: Row, k = page) {
    try {
      if (
        ["login", "register", "reset"].includes(k) &&
        !z.string().min(10).max(128).safeParse(data.password).success
      )
        throw Error("Use 10–128 characters");
      await api(
        "auth/" + k,
        "POST",
        k === "reset" ? { ...data, token: location.hash.slice(1) } : data,
      );
      if (k === "forgot")
        return toast.success("If registered, check your email.");
      location.assign(k === "reset" ? "/login" : "/dashboard");
    } catch (e: any) {
      toast.error(e.message);
    }
  }
  return (
    <div className="auth">
      <Brand />
      {page === "privacy" ? (
        <article>
          <h1>Privacy policy</h1>
          <p>
            FinTrack stores your profile, ledger, receipts and chats on the
            configured server until deletion. Statements are parsed in memory.
            Only confirmed entries enter the ledger. Email recovery and optional
            alerts use the configured SMTP service. With per-question consent
            the configured AI provider may receive your question and account
            totals. Provider retention policies apply. Session cookies support
            authentication. Theme preference stays in your browser. Avoid
            entering credentials, PINs or card numbers. Account deletion removes
            associated application records. Operator backups may persist.
          </p>
          <Link href="/">Home</Link>
        </article>
      ) : !page ? (
        <section>
          <span className="badge">Personal finance · India</span>
          <h1>
            One clear view of <em>your money.</em>
          </h1>
          <p>
            Track spending, plan savings and follow your investments across all
            your accounts.
          </p>
          <div className="row">
            <Link className="primary" href="/register">
              Get started <ArrowRight size={18} />
            </Link>
            <Link href="/login">Sign in</Link>
          </div>
          {config.demo && (
            <button onClick={() => auth({}, "demo")}>
              Explore fictional demo →
            </button>
          )}
        </section>
      ) : (
        <article>
          <h1>{names[page]}</h1>
          <form onSubmit={handleSubmit((d) => auth(d))}>
            {reg && (
              <label>
                Name
                <input required {...register("name")} />
              </label>
            )}
            {page !== "reset" && (
              <label>
                Email
                <input required type="email" {...register("email")} />
              </label>
            )}
            {page !== "forgot" && (
              <label>
                Password
                <input
                  required
                  type="password"
                  minLength={10}
                  {...register("password")}
                />
              </label>
            )}
            <Button disabled={isSubmitting}>
              {login
                ? "Sign in"
                : page === "forgot"
                  ? "Send reset link"
                  : names[page]}
            </Button>
          </form>
          {login && (
            <>
              <Link href="/forgot">Forgot password?</Link>
              <Link href="/register">Create account</Link>
            </>
          )}
          {!login && <Link href="/login">Sign in</Link>}
          {config.google && login && (
            <>
              <div id="google" />
              <Script
                src="https://accounts.google.com/gsi/client"
                onReady={() => {
                  const g = (window as any).google.accounts.id;
                  g.initialize({
                    client_id: config.google,
                    callback: (d: Row) => auth(d, "google"),
                  });
                  g.renderButton(document.getElementById("google"), {});
                }}
              />
            </>
          )}
        </article>
      )}
      <Link href="/privacy">Privacy policy</Link>
    </div>
  );
}
const labels: Row = {
  opening: "Opening",
  current: "Initial market price (0 if unknown)",
  saved: "Opening savings",
  price: "Unit price",
  blocked: "Currently blocked",
  realized: "Realized profit / loss",
  next: "Next due",
  target: "Target date",
};
export function Editor({
  edit,
  close,
  data,
  config,
  save,
  onAccountCreated,
}: Row) {
  const setup =
    edit.k === "transactions" &&
    !edit.item?.id &&
    !data.accounts.some((account: Row) => !account.archived);
  return (
    <RecordForm
      key={setup ? "setup" : edit.k}
      {...{ close, data, config, save, setup, onAccountCreated }}
      edit={setup ? { k: "accounts" } : edit}
    />
  );
}

function RecordForm({
  edit,
  close,
  data,
  config,
  save,
  setup,
  onAccountCreated,
}: Row) {
  const { k, item = {} } = edit;
  const [error, setError] = useState("");
  const fields: string[] = config.fields[k].split(";");
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(e.currentTarget);
    const payload: Row = {};
    try {
      for (const field of fields) {
        const [key, t] = field.split(":");
        const v = form.get(key);
        const isRef = ["accounts", "goals", "investments"].includes(t);
        payload[key] =
          t === "bool"
            ? !!v
            : isRef
              ? typeof v === "string"
                ? v
                : ""
              : ["signed", "zero", "money", "qty", "int"].includes(t) &&
                  v !== null
                ? Number(v)
                : v;
        if (key === "receipt") {
          payload[key] = item.receipt || null;
          if (v instanceof File && v.size) {
            const f = new FormData();
            f.append("file", v);
            payload[key] = (await api("receipts", "POST", f)).receipt;
          }
        }
      }
      const record = await api(
        k + (item.id ? "/" + item.id : ""),
        item.id ? "PUT" : "POST",
        payload,
      );
      if (setup) return onAccountCreated(record);
      close();
      save();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog ref={dialog} onCancel={close}>
      <div className="between">
        <h3>
          {item.id ? "Edit" : "Add"} · {names[k]}
        </h3>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {setup && (
        <p>
          Create a financial account to record your transaction. You can use a
          cash wallet.
        </p>
      )}
      <form onSubmit={submit}>
        <div className="fields">
          {fields.map((field) => {
            const [key, t = ""] = field.split(":");
            if (setup && key === "archived") return null;
            const numeric = ["signed", "zero", "money", "qty", "int"].includes(
              t,
            );
            const options = t.includes("|")
              ? t.split("|")
              : t === "cat"
                ? [
                    ...(k === "transactions"
                      ? ["Auto"]
                      : k === "budgets"
                        ? ["All"]
                        : []),
                    ...cats,
                    ...data.categories.map((c: Row) => c.name),
                  ]
                : null;
            const refs = ["accounts", "goals", "investments"].includes(t)
              ? data[t].filter((x: Row) => !x.archived || item[key] === x.id)
              : null;
            const val =
              item[key] ??
              (t === "date"
                ? day()
                : t === "month"
                  ? day().slice(0, 7)
                  : ["signed", "zero"].includes(t)
                    ? 0
                    : undefined);
            return (
              <label key={key}>
                {k === "goals" && key === "amount"
                  ? "Target amount"
                  : labels[key] || key.replace("_", " ")}
                {options ? (
                  <select name={key} defaultValue={val}>
                    {Array.from(new Set(options)).map((v: any) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                ) : refs ? (
                  refs.length ? (
                    <select name={key} required defaultValue={val}>
                      {refs.map((x: Row) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <a href={"/" + t}>Add {names[t]} first →</a>
                  )
                ) : t === "bool" ? (
                  <input type="checkbox" name={key} defaultChecked={val} />
                ) : key === "receipt" ? (
                  <input
                    type="file"
                    name={key}
                    accept="image/png,image/jpeg,image/webp"
                  />
                ) : (
                  <input
                    required={t !== "?"}
                    name={key}
                    defaultValue={val}
                    type={
                      numeric
                        ? "number"
                        : ["date", "month"].includes(t)
                          ? t
                          : "text"
                    }
                    step={t === "int" ? 1 : t === "qty" ? 0.000001 : 0.01}
                    min={
                      t === "int"
                        ? 1
                        : t === "money"
                          ? 0.01
                          : t === "zero"
                            ? 0
                            : undefined
                    }
                  />
                )}
              </label>
            );
          })}
        </div>
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy}>
          {busy
            ? "Saving…"
            : setup
              ? "Create account and continue"
              : "Save changes"}
        </Button>
      </form>
    </dialog>
  );
}
export function Progress({ value }: { value: number }) {
  return (
    <div className="meter">
      <div
        style={{
          width: Math.min(100, value) + "%",
          background:
            value >= 100 ? "#ed6472" : value >= 80 ? "#efa439" : "#00b486",
        }}
      />
    </div>
  );
}
export function Numbers({
  items,
  plain = false,
}: {
  items: Row;
  plain?: boolean;
}) {
  return (
    <div className="numbers">
      {Object.entries(items).map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <b>{v == null ? "—" : plain ? String(v) : money(v)}</b>
        </div>
      ))}
    </div>
  );
}
