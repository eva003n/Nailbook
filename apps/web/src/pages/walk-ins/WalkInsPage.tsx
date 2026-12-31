import { useNavigate, useSearchParams } from "react-router-dom";
import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import { FilterChips } from "@/components/ui/FilterChips";
import { useWalkIns } from "@/hooks/useWalkIns";
import { AddWalkIn } from "./components/AddWalkIn";
import { WaitingList } from "./components/WaitingList";

type Tab = "add" | "waiting" | "later";

/** People who come without a booking. `?tab=waiting` opens the list. */
export function WalkInsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { data } = useWalkIns();
  const tab: Tab = params.get("tab") === "waiting" ? "waiting" : "add";
  const openList = () => setParams({ tab: "waiting" });

  return (
    <StaffPage>
      <PageHeader title="Walk-ins" />
      <FilterChips<Tab>
        label="Walk-ins"
        options={[
          { value: "add", label: <>Add<span className="hidden md:inline"> a walk-in</span></> },
          { value: "waiting", label: data ? `Waiting list, ${data.waiting.length}` : "Waiting list" },
          { value: "later", label: "Book for later" },
        ]}
        value={tab}
        onChange={(next) => {
          if (next === "later") navigate("/admin/bookings/new");
          else if (next === "waiting") openList();
          else setParams({});
        }}
      />
      {tab === "add" ? <AddWalkIn onDone={openList} /> : <WaitingList />}
    </StaffPage>
  );
}
