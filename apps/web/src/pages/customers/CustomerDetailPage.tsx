import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Phone } from "lucide-react";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Avatar from "@/components/ui/Avatar";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import ErrorState from "@/components/ui/ErrorState";
import Skeleton from "@/components/ui/Skeleton";
import { Panel, PanelRow } from "@/components/ui/Panel";
import { TextButton } from "@/components/ui/TextButton";
import { useDeleteCustomer } from "@/hooks/useCustomerMutations";
import { useOnline } from "@/hooks/useOnline";
import { seesAllClients } from "@/lib/roles";
import { useAuthStore } from "@/store/auth.store";
import { useUiStore } from "@/store/ui.store";
import { apiErrorMessage } from "@/lib/apiError";
import { firstName, formatDayName, formatKes, formatMonth, formatPhone, phoneHref } from "@/lib/format";
import { bookingServiceLabel, bookingTechnician } from "@/lib/serviceCategory";
import { isOpen } from "@/lib/status";
import { ClientForm } from "./components/ClientForm";
import { useCustomer, useCustomerBookings } from "@/hooks/useCustomers";

export function CustomerDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isOnline } = useOnline();
  const isOwner = useAuthStore((s) => s.user?.role === "OWNER");
  const isFrontDesk = useAuthStore((s) => seesAllClients(s.user?.role));
  const showToast = useUiStore((s) => s.showToast);
  const client = useCustomer(id);
  const visits = useCustomerBookings(id);
  const remove = useDeleteCustomer();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const header = <PageHeader title="Client" backTo="/admin/customers" backLabel="Back to clients" />;
  if (client.error) {
    return (
      <StaffPage>
        {header}
        <ErrorState heading="Couldn't open this client" message={apiErrorMessage(client.error, "Check your connection and try again.")} onRetry={() => void client.refetch()} />
      </StaffPage>
    );
  }
  if (!client.data) {
    return (
      <StaffPage>
        {header}
        <Skeleton height={120} />
        <Skeleton height={260} />
      </StaffPage>
    );
  }

  const { name, phone, email, createdAt, noShowCount = 0, visits: visitCount = 0, totalSpentKes } = client.data;
  const hasOpenBooking = (visits.data ?? []).some((b) => isOpen(b.status));

  return (
    <StaffPage>
      {header}
      <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel>
            <div className="flex flex-wrap items-center gap-4">
              <Avatar name={name} size="lg" />
              <div className="min-w-0 flex-1 basis-48">
                <h2 className="font-display text-2xl font-bold tracking-[-0.02em]">{name}</h2>
                <p className="text-ink-2">{formatPhone(phone)}, client since {formatMonth(createdAt)}</p>
              </div>
              <div className="flex w-full gap-2.5 sm:w-auto">
                <a href={phoneHref(phone)} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-(--radius-md) border border-border-strong px-4.5 text-[0.9375rem] font-semibold hover:bg-petal">
                  <Phone size={18} aria-hidden="true" />
                  Call
                </a>
                <Button className="flex-1" fullWidth={false} onClick={() => navigate(`/admin/bookings/new?client=${id}`)}>Book again</Button>
              </div>
            </div>
          </Panel>

          <Panel title="Visits" flush>
            {visits.error ? (
              <ErrorState heading="Couldn't load visits" message="Check your connection and try again." onRetry={() => void visits.refetch()} />
            ) : visits.isLoading ? (
              <Skeleton height={160} className="mt-3" />
            ) : visits.data?.length === 0 ? (
              <p className="mt-3 text-[0.9375rem] text-ink-2">No visits yet.</p>
            ) : (
              <ul className="mt-1.5">
                {visits.data?.map((b) => (
                  <li key={b.id} className="border-t border-line">
                    <Link to={`/admin/bookings/${b.id}`} className="flex items-center justify-between gap-4 py-3.5 hover:bg-paper">
                      <span className="min-w-0">
                        <span className="block font-semibold">{bookingServiceLabel(b)}</span>
                        <span className="block text-[0.9375rem] text-ink-2">
                          {formatDayName(b.appointmentAt)}
                          {bookingTechnician(b) ? ` with ${bookingTechnician(b)?.name}` : ""}
                        </span>
                      </span>
                      {b.status === "COMPLETED" ? <span className="tabular-nums">{formatKes(b.priceKes)}</span> : <Badge kind="booking" status={b.status} />}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Details" action={isFrontDesk && <TextButton onClick={() => setEditing(true)}>Edit</TextButton>}>
            <PanelRow label="Email">{email ?? "None"}</PanelRow>
            <PanelRow label="Visits">{visitCount}</PanelRow>
            <PanelRow label="No-shows">{noShowCount}</PanelRow>
            {isOwner && <PanelRow label="Spent">{formatKes(totalSpentKes ?? 0)}</PanelRow>}
          </Panel>
          {isOwner && (
            <TextButton className="self-start text-error" disabled={!isOnline || hasOpenBooking} onClick={() => setDeleting(true)}>
              {hasOpenBooking ? "Can't delete a client with a booking" : "Delete this client"}
            </TextButton>
          )}
        </div>
      </div>

      {editing && <ClientForm client={client.data} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />}
      <Dialog
        open={deleting}
        title={`Delete ${firstName(name)}?`}
        description={`${name} disappears from your clients. Past bookings and payments stay in your records.`}
        confirmLabel="Delete client"
        cancelLabel="Keep the client"
        destructive
        isConfirming={remove.isPending}
        onConfirm={() =>
          remove.mutate(id, {
            onSuccess: () => {
              showToast({ type: "success", message: "Client deleted." });
              navigate("/admin/customers", { replace: true });
            },
            onError: (error) => {
              setDeleting(false);
              showToast({ type: "error", message: apiErrorMessage(error, "Couldn't delete the client. Try again.") });
            },
          })
        }
        onCancel={() => setDeleting(false)}
      />
    </StaffPage>
  );
}
