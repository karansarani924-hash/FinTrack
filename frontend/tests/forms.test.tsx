// @vitest-environment jsdom
import React from "react";
import { test, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { money, range } from "../lib/core";
import { Auth, Numbers } from "../components/forms";
import { Toaster } from "sonner";
test("Indian formatting", () => {
  render(<Numbers items={{ amount: 123456 }} />);
  expect(screen.getByText("₹1,23,456")).toBeTruthy();
  expect(money(-5)).toContain("5");
});
test("month boundaries", () => {
  const [a, b] = range("Last month");
  expect(a.endsWith("-01")).toBeTruthy();
  expect(a < b).toBeTruthy();
});
test("registration rejects short passwords", async () => {
  const spy = vi.spyOn(global, "fetch");
  render(
    <>
      <Toaster />
      <Auth page="register" config={{}} />
    </>,
  );
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "short" },
  });
  fireEvent.submit(screen.getByLabelText("Password").closest("form")!);
  expect(await screen.findByText(/10–128/)).toBeTruthy();
  expect(spy).not.toHaveBeenCalled();
});

test("new transactions require an active financial account", async () => {
  const { Editor } = await import("../components/forms");
  HTMLDialogElement.prototype.showModal = vi.fn();
  const props = {
    edit: { k: "transactions" },
    config: {
      fields: {
        accounts: "name;archived:bool",
        transactions: "account:accounts;amount:money",
      },
    },
    close: vi.fn(),
    save: vi.fn(),
    onAccountCreated: vi.fn(),
  };
  const { container, rerender } = render(
    <Editor {...props} data={{ accounts: [{ archived: true }] }} />,
  );
  expect(screen.getByText("Create account and continue")).toBeTruthy();
  expect(container.querySelector("[name=archived]")).toBeNull();
  expect(container.querySelector("[name=amount]")).toBeNull();
  rerender(
    <Editor {...props} data={{ accounts: [{ id: "a", name: "Wallet" }] }} />,
  );
  expect(container.querySelector("select")?.value).toBe("a");
  expect(container.querySelector("[name=amount]")).toBeTruthy();
});
