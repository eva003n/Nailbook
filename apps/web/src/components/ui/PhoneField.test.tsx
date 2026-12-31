import { zodResolver } from "@hookform/resolvers/zod";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { phoneField } from "@/lib/phone";
import { PhoneField } from "./PhoneField";

function Controlled() {
  const [phone, setPhone] = useState("");
  return <PhoneField label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />;
}

function Registered({ start = "", onSave }: { start?: string; onSave: (phone: string) => void }) {
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(z.object({ phone: phoneField })), defaultValues: { phone: start } });
  return (
    <form noValidate onSubmit={(e) => void handleSubmit(({ phone }) => onSave(phone))(e)}>
      <PhoneField label="Phone" error={errors.phone?.message} {...register("phone")} />
      <button type="submit">Save</button>
    </form>
  );
}

const field = () => screen.getByLabelText<HTMLInputElement>("Phone");
const message = () => screen.queryByRole("alert")?.textContent ?? null;

describe.each([
  ["value and onChange", () => <Controlled />],
  ["register", () => <Registered onSave={vi.fn()} />],
])("a phone field used with %s", (_kind, form) => {
  it.each([
    ["712555014", "712 555 014"],
    ["0712 555 014", "712 555 014"],
    ["0112555014", "112 555 014"],
    ["254712555014", "712 555 014"],
    ["+254 712 555 014", "712 555 014"],
  ])("typing %s gives %s", async (typed, expected) => {
    render(form());
    await userEvent.type(field(), typed);
    await userEvent.tab();
    expect(field().value).toBe(expected);
    expect(message()).toBeNull();
  });

  it.each(["0712 555 014", "+254 712 555 014", "+254 0712 555 014", "254712555014"])("pasting %s works", async (pasted) => {
    render(form());
    await userEvent.click(field());
    await userEvent.paste(pasted);
    expect(field().value).toBe("712 555 014");
  });

  it("explains a mistake only after they leave, and hides it while they fix it", async () => {
    render(form());
    await userEvent.type(field(), "71255");
    expect(message()).toBeNull();
    await userEvent.tab();
    expect(message()).toBe("Enter all 9 digits after +254.");
    expect(field().getAttribute("aria-invalid")).toBe("true");
    await userEvent.type(field(), "5");
    expect(message()).toBeNull();
    await userEvent.type(field(), "014");
    await userEvent.tab();
    expect(message()).toBeNull();
  });

  it.each([
    ["812555014", "812 555 014", "Kenyan mobile numbers start with 7 or 1."],
    ["7125550145", "712 555 0145", "Enter all 9 digits after +254."],
    ["+1 202 555 0123", "+1 202 555 0123", "Only Kenyan mobile numbers work here."],
  ])("keeps %s as %s and says why", async (pasted, kept, why) => {
    render(form());
    await userEvent.click(field());
    await userEvent.paste(pasted);
    await userEvent.tab();
    expect(field().value).toBe(kept);
    expect(message()).toBe(why);
  });

  it("doesn't move the cursor when they fix the middle", async () => {
    render(form());
    await userEvent.type(field(), "712555014");
    await userEvent.type(field(), "9", { initialSelectionStart: 1, initialSelectionEnd: 2 });
    expect(field().value).toBe("792 555 014");
    expect(field().selectionStart).toBe(2);
    await userEvent.type(field(), "{Backspace}", { initialSelectionStart: 2, initialSelectionEnd: 2 });
    expect(field().value).toBe("72 555 014");
    await userEvent.tab();
    expect(field().value).toBe("725 550 14");
  });

  it("checks a number the browser filled in", () => {
    render(form());
    fireEvent.change(field(), { target: { value: "+254712555014" } });
    expect(field().value).toBe("712 555 014");
    expect(message()).toBeNull();
    fireEvent.change(field(), { target: { value: "0712" } });
    expect(message()).toBe("Enter all 9 digits after +254.");
  });

  it("says nothing about an empty field they pass through", async () => {
    render(form());
    await userEvent.click(field());
    await userEvent.tab();
    expect(message()).toBeNull();
  });
});

describe("in a form that is sent", () => {
  it("shows the message when Enter is pressed too early", async () => {
    const onSave = vi.fn();
    render(<Registered onSave={onSave} />);
    await userEvent.type(field(), "7125{Enter}");
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("asks for a number when it is empty", async () => {
    render(<Registered onSave={vi.fn()} />);
    await userEvent.click(screen.getByText("Save"));
    expect((await screen.findByRole("alert")).textContent).toBe("Enter all 9 digits after +254.");
  });

  it("saves a number fixed in the middle", async () => {
    const onSave = vi.fn();
    render(<Registered start="712 555 01" onSave={onSave} />);
    await userEvent.type(field(), "4", { initialSelectionStart: 0, initialSelectionEnd: 0 });
    await userEvent.type(field(), "{Backspace}7", { initialSelectionStart: 1, initialSelectionEnd: 1 });
    await userEvent.click(screen.getByText("Save"));
    expect(onSave).toHaveBeenCalledWith("771 255 501");
  });
});
