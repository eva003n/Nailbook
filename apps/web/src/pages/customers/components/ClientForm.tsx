import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import BottomSheet from "@/components/ui/BottomSheet";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { PhoneField } from "@/components/ui/PhoneField";
import { useCreateCustomer, useUpdateCustomer } from "@/hooks/useCustomerMutations";
import { apiErrorMessage } from "@/lib/apiError";
import { optionalEmail, phoneField, tidyPhone, toKenyanPhone } from "@/lib/phone";
import type { Customer } from "@/lib/schemas";

interface ClientFormProps {
  /** Leave out to add a client */
  client?: Customer;
  onClose: () => void;
  onSaved: (client: Customer) => void;
}

const ClientSchema = z.object({
  name: z.string().trim().min(2, "Enter the client's name").max(100),
  phone: phoneField,
  email: optionalEmail,
});
type ClientFields = z.infer<typeof ClientSchema>;

export function ClientForm({ client, onClose, onSaved }: ClientFormProps) {
  const create = useCreateCustomer();
  const update = useUpdateCustomer();
  const { register, handleSubmit, setError, formState: { errors } } = useForm<ClientFields>({
    resolver: zodResolver(ClientSchema),
    defaultValues: { name: client?.name ?? "", phone: client ? tidyPhone(client.phone) : "", email: client?.email ?? "" },
  });

  const onSubmit = ({ name, phone, email }: ClientFields) => {
    const input = { name, phone: toKenyanPhone(phone) ?? phone, email: email || undefined };
    const result = {
      onSuccess: onSaved,
      onError: (error: unknown) => setError("root", { message: apiErrorMessage(error, "Couldn't save. Check your connection and try again.") }),
    };
    if (client) update.mutate({ id: client.id, ...input }, result);
    else create.mutate(input, result);
  };

  return (
    <BottomSheet open title={client ? "Edit client" : "Add client"} onClose={onClose}>
      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="flex flex-col gap-4" noValidate>
        <Input label="Name" autoComplete="off" error={errors.name?.message} {...register("name")} />
        <PhoneField label="Phone" autoComplete="off" error={errors.phone?.message} {...register("phone")} />
        <Input label="Email (optional)" type="email" autoComplete="off" error={errors.email?.message} {...register("email")} />
        {!client && <p className="text-sm text-ink-2">Ask the client if they agree to SMS about their bookings before you save their number.</p>}
        {errors.root && <p role="alert" className="rounded-(--radius-md) bg-error-bg px-4 py-3 text-[0.9375rem] text-error">{errors.root.message}</p>}
        <div className="grid grid-cols-2 gap-2.5">
          <Button type="submit" loading={create.isPending || update.isPending}>Save</Button>
          <Button variant="secondary" fullWidth onClick={onClose} type="button">Cancel</Button>
        </div>
      </form>
    </BottomSheet>
  );
}
