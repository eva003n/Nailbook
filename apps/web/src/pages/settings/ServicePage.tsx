import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import ErrorState from "@/components/ui/ErrorState";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Skeleton from "@/components/ui/Skeleton";
import { Checkbox } from "@/components/ui/Checkbox";
import { Panel } from "@/components/ui/Panel";
import { TextButton } from "@/components/ui/TextButton";
import { useCreateService, useDeleteService, useServices, useUpdateService } from "@/hooks/useServices";
import { useSaveTechnician, useTechnicians } from "@/hooks/useTechnicians";
import { useAuthStore } from "@/store/auth.store";
import { useUiStore } from "@/store/ui.store";
import { apiErrorMessage } from "@/lib/apiError";
import { ServiceCategorySchema, type Service, type Technician } from "@/lib/schemas";
import { SERVICE_CATEGORY_META } from "@/lib/serviceCategory";
import { AffectedBookings, affectedBookings, type AffectedBooking } from "./components/AffectedBookings";

const toShillings = (value: string) => Number(value.replace(/[,\s]/g, "") || NaN);

const ServiceFormSchema = z.object({
  name: z.string().trim().min(2, "Enter a name").max(100),
  description: z.string().trim().max(72),
  category: ServiceCategorySchema,
  price: z.string().refine((v) => Number.isInteger(toShillings(v)) && toShillings(v) > 0, "Use whole shillings"),
  minutes: z.string().refine((v) => /^\d+$/.test(v) && Number(v) >= 15 && Number(v) <= 480, "Use 15 to 480 minutes"),
  isActive: z.boolean(),
  who: z.array(z.string()),
});
type ServiceFields = z.infer<typeof ServiceFormSchema>;

/** Add or edit one service. Owner only. */
export function ServicePage() {
  const { id } = useParams<{ id: string }>();
  const isOwner = useAuthStore((s) => s.user?.role === "OWNER");
  const services = useServices(true, true);
  const team = useTechnicians(false, true);
  if (!isOwner) return <Navigate to="/admin/settings" replace />;

  const service = services.data?.find((s) => s.id === id);
  const ready = services.isFetchedAfterMount && team.isFetchedAfterMount;
  if (ready && services.data && id && !service) return <Navigate to="/admin/settings" replace />;
  if (!ready || !services.data || !team.data) {
    const error = services.error ?? team.error;
    return (
      <StaffPage>
        <PageHeader title={id ? "Edit service" : "Add a service"} backTo="/admin/settings" backLabel="Back to settings" />
        {error ? (
          <ErrorState
            heading="Couldn't open this page"
            message="Check your connection and try again."
            onRetry={() => {
              void services.refetch();
              void team.refetch();
            }}
          />
        ) : (
          <Skeleton height={320} />
        )}
      </StaffPage>
    );
  }
  return <ServiceForm key={id ?? "new"} service={service} team={team.data} />;
}

function ServiceForm({ service, team }: { service: Service | undefined; team: Technician[] }) {
  const navigate = useNavigate();
  const showToast = useUiStore((s) => s.showToast);
  const create = useCreateService();
  const update = useUpdateService();
  const remove = useDeleteService();
  const saveTechnician = useSaveTechnician();

  const before = service ? team.filter((t) => t.serviceIds.includes(service.id)).map((t) => t.id) : [];
  const [affected, setAffected] = useState<AffectedBooking[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { register, handleSubmit, setValue, watch, formState: { errors } } = useForm<ServiceFields>({
    resolver: zodResolver(ServiceFormSchema),
    defaultValues: {
      name: service?.name ?? "",
      description: service?.description ?? "",
      category: service?.category ?? "MANICURE",
      price: service ? String(service.priceKes) : "",
      minutes: service ? String(service.durationMinutes) : "",
      isActive: service?.isActive ?? true,
      who: before,
    },
  });
  const { isActive, who } = watch();

  const onSave = async ({ name, description, category, price, minutes, isActive: bookable, who: people }: ServiceFields, confirm = false) => {
    setSaving(true);
    const fields = { name, description, priceKes: toShillings(price), durationMinutes: Number(minutes) };
    try {
      if (service) {
        // The team first: a refusal there must leave the service unchanged.
        for (const t of team.filter((person) => before.includes(person.id) !== people.includes(person.id))) {
          const serviceIds = people.includes(t.id) ? [...t.serviceIds, service.id] : t.serviceIds.filter((x) => x !== service.id);
          await saveTechnician.mutateAsync({ id: t.id, serviceIds, confirm });
        }
        await update.mutateAsync({ id: service.id, ...fields, isActive: bookable });
      } else {
        await create.mutateAsync({ ...fields, category });
      }
      showToast({ type: "success", message: "Saved." });
      navigate("/admin/settings");
    } catch (error) {
      const bookings = affectedBookings(error);
      setAffected(bookings);
      if (!bookings) showToast({ type: "error", message: apiErrorMessage(error, "Couldn't save. Check your connection and try again.") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <StaffPage>
      <PageHeader
        title={service ? "Edit service" : "Add a service"}
        backTo="/admin/settings"
        backLabel="Back to settings"
        action={<Button fullWidth={false} loading={saving} onClick={() => void handleSubmit((f) => onSave(f))()}>Save</Button>}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Panel title="Service">
          <div className="flex flex-col gap-4">
            <Input label="Name" maxLength={100} error={errors.name?.message} {...register("name")} />
            <Input label="Description" maxLength={72} error={errors.description?.message} {...register("description")} />
            {!service && (
              <Select label="Group" {...register("category")}>
                {ServiceCategorySchema.options.map((c) => <option key={c} value={c}>{SERVICE_CATEGORY_META[c].label}</option>)}
              </Select>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Input label="Price, KSh" inputMode="numeric" error={errors.price?.message} {...register("price")} />
              <Input label="Minutes" inputMode="numeric" error={errors.minutes?.message} {...register("minutes")} />
            </div>
            <p className="text-sm text-ink-2">15 minutes for clean-up are kept free after each booking, before the next client.</p>
          </div>
        </Panel>
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Who does it?">
            {service ? (
              team.map((t) => (
                <div key={t.id} className="border-t border-line first:border-t-0">
                  <Checkbox checked={who.includes(t.id)} onChange={(on) => setValue("who", on ? [...who, t.id] : who.filter((x) => x !== t.id))}>{t.name}</Checkbox>
                </div>
              ))
            ) : (
              <p className="text-[0.9375rem] text-ink-2">Everyone on the team, to start with. You can change this after you save.</p>
            )}
          </Panel>
          {service && (
            <Panel title="On the website">
              <Checkbox checked={isActive} onChange={(on) => setValue("isActive", on)}>Clients can book this</Checkbox>
              <p className="mt-1 text-[0.9375rem] text-ink-2">Price changes apply to new bookings only.</p>
              <TextButton className="mt-2 text-error" onClick={() => setDeleting(true)}>Delete this service</TextButton>
            </Panel>
          )}
        </div>
      </div>
      <AffectedBookings bookings={affected} isSaving={saving} onConfirm={() => void handleSubmit((f) => onSave(f, true))()} onCancel={() => setAffected(null)} />
      <Dialog
        open={deleting}
        title={`Delete ${service?.name ?? "this service"}?`}
        description="Clients can't book it any more. Past bookings keep it."
        confirmLabel="Delete service"
        cancelLabel="Keep it"
        destructive
        isConfirming={remove.isPending}
        onConfirm={() => {
          if (!service) return;
          remove.mutate(service.id, {
            onSuccess: () => navigate("/admin/settings", { replace: true }),
            onError: (error) => {
              setDeleting(false);
              showToast({ type: "error", message: apiErrorMessage(error, "Couldn't delete it. Try again.") });
            },
          });
        }}
        onCancel={() => setDeleting(false)}
      />
    </StaffPage>
  );
}
