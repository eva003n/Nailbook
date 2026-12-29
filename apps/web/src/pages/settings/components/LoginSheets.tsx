import { useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import BottomSheet from "@/components/ui/BottomSheet";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import { TextButton } from "@/components/ui/TextButton";
import { useAddMember, useNewLink, useUpdateMember } from "@/hooks/useTeam";
import { apiErrorMessage } from "@/lib/apiError";
import { firstName, formatWhen } from "@/lib/format";
import { ROLE_NAMES } from "@/lib/roles";
import type { NewLink, TeamMember, Technician } from "@/lib/schemas";
import { useUiStore } from "@/store/ui.store";

const Hint = ({ children }: { children: React.ReactNode }) => <p className="mt-1.5 text-sm text-ink-2">{children}</p>;
const Problem = ({ children }: { children: React.ReactNode }) => (
  <p role="alert" className="rounded-(--radius-md) bg-error-bg px-4 py-3 text-[0.9375rem] text-error">{children}</p>
);

/** The only time the link is shown. The part after # never reaches a server log. */
function SendLink({ link: { member, token }, onDone }: { link: NewLink; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const name = firstName(member.name);
  const url = `${window.location.origin}/admin/set-password#${token}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Some browsers refuse. Select it, so the owner can copy it by hand.
      box.current?.select();
    }
  };

  return (
    <>
      <p>
        {name} opens it and chooses a password. It works once{member.linkExpiresAt ? `, until ${formatWhen(member.linkExpiresAt)}` : ""}.
      </p>
      <div className="mt-4">
        <Input ref={box} label="One-time link" readOnly value={url} onFocus={(e) => e.target.select()} />
        <Hint>Send it only to {name}, because anyone who opens it can set the password. It isn't shown again, but you can make a new one.</Hint>
      </div>
      <div className="mt-5 flex flex-col gap-2">
        <Button onClick={() => void copy()}>{copied ? "Copied" : "Copy link"}</Button>
        {"share" in navigator && (
          // Closing the share menu counts as an error; there is nothing to tell the owner.
          <Button variant="secondary" fullWidth onClick={() => void navigator.share({ url }).catch(() => undefined)}>Share</Button>
        )}
        <Button variant="ghost" onClick={onDone}>Done</Button>
      </div>
    </>
  );
}

const email = z.string().trim().pipe(z.email("Enter their email address"));
const NewLoginSchema = z
  .object({ role: z.enum(["STAFF", "RECEPTIONIST"]), technicianId: z.string(), name: z.string().trim().max(60), email })
  .refine((v) => v.role !== "STAFF" || v.technicianId !== "", { path: ["technicianId"], message: "Choose a technician" })
  .refine((v) => v.role !== "RECEPTIONIST" || v.name.length >= 2, { path: ["name"], message: "Enter their name" });
type NewLoginFields = z.infer<typeof NewLoginSchema>;

const ROLES = [
  { value: "STAFF", title: "Technician", text: "Sees My day and their own clients" },
  { value: "RECEPTIONIST", title: "Receptionist", text: "Works with every client and booking. Can't see income, prices or settings" },
] as const;

interface AddLoginProps {
  /** Technicians who have no login yet */
  technicians: Pick<Technician, "id" | "name">[];
  /** Opened from one technician's page, so the login can only be theirs */
  onlyTechnician?: boolean;
  onAdded?: (member: TeamMember) => void;
  onClose: () => void;
}

export function AddLogin({ technicians, onlyTechnician = false, onAdded, onClose }: AddLoginProps) {
  const add = useAddMember();
  const [link, setLink] = useState<NewLink | null>(null);
  const { register, handleSubmit, watch, setError, formState: { errors } } = useForm<NewLoginFields>({
    resolver: zodResolver(NewLoginSchema),
    defaultValues: { role: technicians.length > 0 ? "STAFF" : "RECEPTIONIST", technicianId: technicians[0]?.id ?? "", name: "", email: "" },
  });
  const role = watch("role");

  const onSubmit = (fields: NewLoginFields) => {
    const technician = technicians.find((t) => t.id === fields.technicianId);
    const input = fields.role === "STAFF" && technician
      ? { role: "STAFF" as const, technicianId: technician.id, name: technician.name, email: fields.email }
      : { role: "RECEPTIONIST" as const, name: fields.name, email: fields.email };
    add.mutate(input, {
      onSuccess: (result) => {
        setLink(result);
        onAdded?.(result.member);
      },
      onError: (error) => setError("root", { message: apiErrorMessage(error, "Couldn't add the login. Check your connection and try again.") }),
    });
  };

  return (
    <BottomSheet open title={link ? `Send ${firstName(link.member.name)} this link` : "Add a login"} onClose={onClose}>
      {link ? (
        <SendLink link={link} onDone={onClose} />
      ) : (
        <form noValidate onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="flex flex-col gap-4">
          {!onlyTechnician && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-semibold text-ink">What do they do?</legend>
              {ROLES.map((r) => (
                <label key={r.value} className="flex cursor-pointer items-start gap-3 rounded-(--radius-md) border border-border-strong px-3.5 py-3">
                  <input type="radio" value={r.value} className="mt-0.5 h-5 w-5 shrink-0 accent-plum-strong" {...register("role")} />
                  <span>
                    <span className="block font-semibold text-ink">{r.title}</span>
                    <span className="block text-[0.9375rem] text-ink-2">{r.text}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {role === "STAFF" && technicians.length === 0 && <Hint>Every technician has a login. To add another, first add the person under Team.</Hint>}
          {role === "STAFF" && technicians.length > 0 && (
            <div>
              <Select label="Who is it for?" error={errors.technicianId?.message} {...register("technicianId")}>
                {technicians.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
              {!onlyTechnician && <Hint>Only technicians without a login are listed.</Hint>}
            </div>
          )}
          {role === "RECEPTIONIST" && <Input label="Their name" maxLength={60} error={errors.name?.message} {...register("name")} />}
          <div>
            <Input label="Their email" type="email" autoComplete="off" error={errors.email?.message} {...register("email")} />
            <Hint>They log in with this. You don't choose their password, they do.</Hint>
          </div>
          {errors.root && <Problem>{errors.root.message}</Problem>}
          <div className="mt-1 flex flex-col gap-2">
            <Button type="submit" loading={add.isPending} disabled={role === "STAFF" && technicians.length === 0}>Create login</Button>
            <Button variant="secondary" fullWidth type="button" onClick={onClose}>Cancel</Button>
          </div>
        </form>
      )}
    </BottomSheet>
  );
}

const EmailSchema = z.object({ email });

export function ManageLogin({ member, onClose }: { member: TeamMember; onClose: () => void }) {
  const update = useUpdateMember();
  const newLink = useNewLink();
  const showToast = useUiStore((s) => s.showToast);
  const [link, setLink] = useState<NewLink | null>(null);
  const [problem, setProblem] = useState("");
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(EmailSchema), defaultValues: { email: member.email } });
  const name = firstName(member.name);
  const failed = (error: unknown) => setProblem(apiErrorMessage(error, "Couldn't save. Check your connection and try again."));

  const save = ({ email: next }: { email: string }) => {
    if (next.toLowerCase() === member.email) return onClose();
    update.mutate({ id: member.id, email: next }, {
      onSuccess: () => {
        showToast({ type: "success", message: "Saved." });
        onClose();
      },
      onError: failed,
    });
  };

  return (
    <BottomSheet open title={link ? `Send ${name} this link` : `${name}'s login`} onClose={onClose}>
      {link ? (
        <SendLink link={link} onDone={onClose} />
      ) : (
        <form noValidate onSubmit={(e) => void handleSubmit(save)(e)} className="flex flex-col gap-3.5">
          <p className="text-ink-2">{ROLE_NAMES[member.role]}</p>
          <Input label="Email" type="email" autoComplete="off" error={errors.email?.message} {...register("email")} />
          {member.isActive && (
            <div className="border-t border-line pt-3.5">
              <Button
                type="button" variant="secondary" fullWidth loading={newLink.isPending}
                onClick={() => newLink.mutate(member.id, { onSuccess: setLink, onError: failed })}
              >
                Make a new password link
              </Button>
              <Hint>
                {member.hasPassword
                  ? "For a forgotten password. The old password works until a new one is chosen."
                  : `${name} hasn't chosen a password yet. A new link replaces the last one.`}
              </Hint>
            </div>
          )}
          <div className="border-t border-line pt-3.5">
            <Button
              type="button" variant={member.isActive ? "destructive" : "secondary"} fullWidth loading={update.isPending}
              onClick={() => update.mutate({ id: member.id, isActive: !member.isActive }, { onSuccess: () => setProblem(""), onError: failed })}
            >
              {member.isActive ? "Turn this login off" : "Turn this login on"}
            </Button>
            <Hint>
              {member.isActive
                ? `${name} is logged out on every device at once. Bookings and history are kept.`
                : `${name} can't log in. Bookings and history are kept.`}
            </Hint>
          </div>
          {problem && <Problem>{problem}</Problem>}
          <div className="mt-1 flex flex-col gap-2">
            <Button type="submit" disabled={update.isPending}>Save</Button>
            <Button variant="secondary" fullWidth type="button" onClick={onClose}>Close</Button>
          </div>
        </form>
      )}
    </BottomSheet>
  );
}

interface TechnicianLoginProps {
  technician: Technician | undefined;
  team: TeamMember[];
  /** The login chosen in the form, not saved yet */
  userId: string;
  onChange: (userId: string) => void;
}

/** Who logs in as this technician. An owner who does nails links their own login. */
export function TechnicianLogin({ technician, team, userId, onChange }: TechnicianLoginProps) {
  const [open, setOpen] = useState<"add" | "manage" | "existing" | null>(null);
  const member = team.find((m) => m.id === userId);
  const free = team.filter((m) => !m.technician || m.technician.id === technician?.id);

  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold text-ink">Login</p>
      {member ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <span className="min-w-0 [overflow-wrap:anywhere]">{member.email}{!member.isActive && " (turned off)"}</span>
          {member.role === "OWNER"
            ? <TextButton onClick={() => onChange("")}>Unlink</TextButton>
            : <TextButton onClick={() => setOpen("manage")}>Manage</TextButton>}
        </div>
      ) : (
        <>
          <p className="mb-2 text-[0.9375rem] text-ink-2">
            {technician ? `With a login, ${technician.name} gets My day and booking alerts.` : "Save this person first, then give them a login."}
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {technician && <Button type="button" variant="secondary" onClick={() => setOpen("add")}>Give them a login</Button>}
            {free.length > 0 && open !== "existing" && <TextButton onClick={() => setOpen("existing")}>Use an existing login</TextButton>}
          </div>
          {open === "existing" && (
            <div className="mt-2">
              <Select label="Existing login" value="" onChange={(e) => { onChange(e.target.value); setOpen(null); }}>
                <option value="">Choose a login</option>
                {free.map((m) => <option key={m.id} value={m.id}>{m.name}, {ROLE_NAMES[m.role].toLowerCase()}</option>)}
              </Select>
            </div>
          )}
        </>
      )}
      {open === "add" && technician && (
        <AddLogin onlyTechnician technicians={[technician]} onAdded={(added) => onChange(added.id)} onClose={() => setOpen(null)} />
      )}
      {open === "manage" && member && <ManageLogin member={member} onClose={() => setOpen(null)} />}
    </div>
  );
}
