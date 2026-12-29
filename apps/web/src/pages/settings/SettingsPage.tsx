import PageHeader, { StaffPage } from "@/components/layout/PageHeader";
import { useAuthStore } from "@/store/auth.store";
import { BookingRules } from "./sections/BookingRules";
import { Device } from "./sections/Device";
import { Logins } from "./sections/Logins";
import { Messages } from "./sections/Messages";
import { OpeningHours } from "./sections/OpeningHours";
import { Services } from "./sections/Services";
import { Team } from "./sections/Team";

/** The owner sets up the salon. Everyone else only sees their own account and device. */
export function SettingsPage() {
  const isOwner = useAuthStore((s) => s.user?.role === "OWNER");
  return (
    <StaffPage>
      <PageHeader title="Settings" />
      {isOwner ? (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-5">
            <OpeningHours />
            <BookingRules />
            <Messages />
            <Device />
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            <Team />
            <Logins />
            <Services />
          </div>
        </div>
      ) : (
        <div className="max-w-xl"><Device /></div>
      )}
    </StaffPage>
  );
}
