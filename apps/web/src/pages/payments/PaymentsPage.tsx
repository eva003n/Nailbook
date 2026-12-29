import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { CreditCard } from "lucide-react";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import ErrorState from "@/components/ui/ErrorState";
import Pagination from "@/components/ui/Pagination";
import Skeleton from "@/components/ui/Skeleton";
import { FilterChips } from "@/components/ui/FilterChips";
import { Panel } from "@/components/ui/Panel";
import { SearchField } from "@/components/ui/SearchField";
import { StatCards } from "@/components/ui/StatCards";
import { useDebounced } from "@/hooks/useDebounced";
import { useAuthStore } from "@/store/auth.store";
import { formatDayName, formatKes, formatPhone, formatTime, isToday } from "@/lib/format";
import type { PaymentRecord } from "@/lib/schemas";
import { useDashboardStats } from "@/hooks/useDashboard";
import { RefundsDue } from "./components/RefundsDue";
import { RefundDialog } from "@/components/RefundDialog";
import { usePayments } from "@/hooks/usePayments";

const VIEWS = [
  { value: "all", label: "All" },
  { value: "review", label: "To review", status: "IN_REVIEW" },
  { value: "paid", label: "Paid", status: "SUCCESS" },
  { value: "deposit", label: "Deposit paid", status: "SUCCESS", kind: "DEPOSIT" },
  { value: "unpaid", label: "Unpaid", status: "PENDING,FAILED,CANCELLED,EXPIRED" },
  { value: "refunded", label: "Refunded", status: "REFUNDED" },
] as const;

function when(p: PaymentRecord): string {
  const at = p.completedAt ?? p.createdAt;
  return isToday(at) ? formatTime(at) : formatDayName(at);
}

const badge = (p: PaymentRecord) => (p.kind === "DEPOSIT" && p.status === "SUCCESS" ? "DEPOSIT_PAID" : p.status);

function method(p: PaymentRecord): string {
  if (p.metadata?.method === "CASH") return "Cash";
  return p.mpesaReceiptNumber || p.phoneNumber ? "M-Pesa" : "Not yet";
}

/** Owner only. The API refuses everyone else too. */
export function PaymentsPage() {
  const isOwner = useAuthStore((s) => s.user?.role === "OWNER");
  return isOwner ? <Payments /> : <Navigate to="/admin/dashboard" replace />;
}

function Payments() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const view = VIEWS.find((v) => v.value === params.get("view")) ?? VIEWS[0];
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [refunding, setRefunding] = useState<PaymentRecord | null>(null);
  const search = useDebounced(query.trim());

  const stats = useDashboardStats();
  const review = usePayments({ status: "IN_REVIEW", limit: 5 });
  const list = usePayments({ status: "status" in view ? view.status : undefined, kind: "kind" in view ? view.kind : undefined, search: search || undefined, page, limit: 20 });
  const payments = list.data?.data ?? [];
  const toReview = review.data?.data ?? [];
  const received = stats.data?.todayRevenueKes ?? 0;
  const cash = stats.data?.todayCashKes ?? 0;

  return (
    <StaffPage>
      <PageHeader title="Payments" />
      <StatCards
        loading={!stats.data}
        items={[
          { label: "Received today", value: formatKes(received) },
          { label: "M-Pesa", value: formatKes(received - cash) },
          { label: "Cash", value: formatKes(cash) },
          { label: "To collect", value: formatKes(stats.data?.unpaidKes ?? 0) },
        ]}
      />

      {toReview.length > 0 && (
        <section aria-labelledby="to-review" className="rounded-(--radius-panel) border border-warning/30 bg-warning-bg p-5 md:p-5.5">
          <div className="flex items-center justify-between gap-3">
            <h2 id="to-review" className="font-display text-xl font-semibold">Payment to review</h2>
            <span className="text-sm font-semibold text-warning">{review.data?.meta?.total ?? toReview.length} waiting</span>
          </div>
          <ul>
            {toReview.map((p) => (
              <li key={p.id} className="border-t border-warning/20 py-3.5 first:border-t-0 last:pb-0">
                <p>
                  <strong>
                    {formatKes(p.amountKes ?? 0)} expected from {p.booking.customer.name}
                    {p.phoneNumber ? `, ${formatPhone(p.phoneNumber)}` : ""}.
                  </strong>{" "}
                  {p.failureReason ?? "It didn't match the booking."}
                  {p.mpesaReceiptNumber ? ` M-Pesa receipt ${p.mpesaReceiptNumber}.` : ""}
                </p>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  <Button fullWidth={false} onClick={() => navigate(`/admin/bookings/${p.booking.id}`)}>Open booking</Button>
                  <Button variant="secondary" onClick={() => setRefunding(p)}>Record a refund</Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <RefundsDue />

      <div className="max-w-md">
        <SearchField
          label="Search by client, receipt or reference"
          value={query}
          onChange={(value) => {
            setQuery(value);
            setPage(1);
          }}
        />
      </div>
      <FilterChips
        label="Which payments"
        options={VIEWS.map(({ value, label }) => ({ value, label }))}
        value={view.value}
        onChange={(value) => {
          setPage(1);
          setParams(value === "all" ? {} : { view: value }, { replace: true });
        }}
      />

      {list.error ? (
        <ErrorState heading="Couldn't load payments" message="Check your connection and try again." onRetry={() => void list.refetch()} />
      ) : list.isLoading ? (
        <Skeleton height={320} />
      ) : payments.length === 0 ? (
        <EmptyState icon={CreditCard} heading="No payments here" description={search ? "Try another name, receipt or reference." : "Payments show here once a booking is made."} />
      ) : (
        <Panel title="Payments" flush>
          <ul className="mt-1.5 lg:hidden">
            {payments.map((p) => (
              <li key={p.id} className="border-t border-line">
                <Link to={`/admin/bookings/${p.booking.id}`} className="flex items-center justify-between gap-3 py-3.5">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{p.booking.customer.name}</span>
                    <span className="block text-[0.9375rem] text-ink-2">
                      {when(p)}, {method(p)}
                      {p.mpesaReceiptNumber ? ` ${p.mpesaReceiptNumber}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="mb-1 block font-semibold tabular-nums">{formatKes(p.amountKes ?? 0)}</span>
                    <Badge kind="payment" status={badge(p)} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <table className="mt-1 hidden w-full text-left text-[0.9375rem] lg:table">
            <thead className="text-sm text-ink-2">
              <tr>
                {["Client", "When", "Method", "Receipt", "Status"].map((h) => <th key={h} scope="col" className="py-3 pr-4 font-medium">{h}</th>)}
                <th scope="col" className="py-3 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} onClick={() => navigate(`/admin/bookings/${p.booking.id}`)} className="cursor-pointer border-t border-line hover:bg-paper">
                  <td className="py-3.5 pr-4 font-semibold">
                    <Link to={`/admin/bookings/${p.booking.id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">{p.booking.customer.name}</Link>
                  </td>
                  <td className="py-3.5 pr-4 whitespace-nowrap">{when(p)}</td>
                  <td className="py-3.5 pr-4">{method(p)}</td>
                  <td className="py-3.5 pr-4">{p.mpesaReceiptNumber ?? ""}</td>
                  <td className="py-3.5 pr-4"><Badge kind="payment" status={badge(p)} /></td>
                  <td className="py-3.5 text-right whitespace-nowrap tabular-nums">{formatKes(p.amountKes ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.data?.meta && <Pagination page={list.data.meta.page} totalPages={list.data.meta.totalPages} onPageChange={setPage} />}
        </Panel>
      )}

      <RefundDialog payment={refunding} clientName={refunding?.booking.customer.name ?? ""} onClose={() => setRefunding(null)} />
    </StaffPage>
  );
}
