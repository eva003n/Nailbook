import type { UserRole } from "@/lib/schemas";

export const ROLE_NAMES: Record<UserRole, string> = { OWNER: "Owner", STAFF: "Technician", RECEPTIONIST: "Receptionist" };

/** The owner and the front desk work with every client. A technician only with their own. The API enforces this. */
export const seesAllClients = (role: UserRole | undefined): boolean => role === "OWNER" || role === "RECEPTIONIST";
