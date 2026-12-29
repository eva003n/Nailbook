import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Users } from "lucide-react";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import ErrorState from "@/components/ui/ErrorState";
import Pagination from "@/components/ui/Pagination";
import Skeleton from "@/components/ui/Skeleton";
import { SearchField } from "@/components/ui/SearchField";
import { useDebounced } from "@/hooks/useDebounced";
import { seesAllClients } from "@/lib/roles";
import { useAuthStore } from "@/store/auth.store";
import { formatDayName, formatKes, formatPhone, plural } from "@/lib/format";
import { ClientForm } from "./components/ClientForm";
import { useCustomers } from "@/hooks/useCustomers";

export function CustomersPage() {
  const navigate = useNavigate();
  const isOwner = useAuthStore((s) => s.user?.role === "OWNER");
  const isFrontDesk = useAuthStore((s) => seesAllClients(s.user?.role));
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const search = useDebounced(query.trim());
  const { data, isLoading, error, refetch } = useCustomers(search, page);
  const clients = data?.data ?? [];

  return (
    <StaffPage>
      <PageHeader
        title={isFrontDesk ? "Clients" : "My clients"}
        action={
          isFrontDesk && (
            <Button fullWidth={false} onClick={() => setAdding(true)}>
              <Plus size={18} aria-hidden="true" />
              Add client
            </Button>
          )
        }
      />
      <div className="max-w-md">
        <SearchField
          label="Search by name or phone"
          value={query}
          onChange={(value) => {
            setQuery(value);
            setPage(1);
          }}
        />
      </div>

      {error ? (
        <ErrorState heading="Couldn't load clients" message="Check your connection and try again." onRetry={() => void refetch()} />
      ) : isLoading ? (
        <Skeleton height={320} />
      ) : clients.length === 0 ? (
        <EmptyState
          icon={Users}
          heading={search ? "Nobody matches" : "No clients yet"}
          description={search ? "Try part of a name or phone number." : isFrontDesk ? "Clients are added when they book, or you can add one." : "People show here once they have a booking with you."}
        />
      ) : (
        <>
          <ul className="rounded-(--radius-panel) border border-line bg-surface px-4 md:hidden">
            {clients.map((c) => (
              <li key={c.id} className="border-b border-line last:border-b-0">
                <Link to={`/admin/customers/${c.id}`} className="flex items-center gap-3 py-3">
                  <Avatar name={c.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{c.name}</span>
                    <span className="block text-[0.9375rem] text-ink-2">{formatPhone(c.phone)}</span>
                  </span>
                  <span className="text-right text-[0.9375rem]">
                    <span className="block">{plural(c.visits ?? 0, "visit")}</span>
                    {c.lastVisitAt && <span className="block text-ink-2">{formatDayName(c.lastVisitAt)}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden rounded-(--radius-panel) border border-line bg-surface px-5.5 py-2 md:block">
            <table className="w-full text-left text-[0.9375rem]">
              <thead className="text-sm text-ink-2">
                <tr>
                  <th scope="col" className="py-3 font-medium">Client</th>
                  <th scope="col" className="py-3 font-medium">Phone</th>
                  <th scope="col" className="py-3 pr-8 text-right font-medium">Visits</th>
                  <th scope="col" className="py-3 font-medium">Last visit</th>
                  {isOwner && <th scope="col" className="py-3 text-right font-medium">Spent</th>}
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => (
                  <tr key={c.id} onClick={() => navigate(`/admin/customers/${c.id}`)} className="cursor-pointer border-t border-line hover:bg-paper">
                    <td className="py-3 pr-4">
                      <Link to={`/admin/customers/${c.id}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-3 font-semibold hover:underline">
                        <Avatar name={c.name} />
                        {c.name}
                      </Link>
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">{formatPhone(c.phone)}</td>
                    <td className="py-3 pr-8 text-right tabular-nums">{c.visits ?? 0}</td>
                    <td className="py-3 whitespace-nowrap">{c.lastVisitAt ? formatDayName(c.lastVisitAt) : "Not yet"}</td>
                    {isOwner && <td className="py-3 text-right whitespace-nowrap tabular-nums">{formatKes(c.totalSpentKes ?? 0)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data?.meta && <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onPageChange={setPage} />}
        </>
      )}

      {adding && <ClientForm onClose={() => setAdding(false)} onSaved={(client) => navigate(`/admin/customers/${client.id}`)} />}
    </StaffPage>
  );
}
