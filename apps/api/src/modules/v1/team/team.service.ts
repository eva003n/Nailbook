/**
 * Logins for the people who work at the salon. The owner adds them; each person
 * chooses their own password from a one-time link. Why: docs/PRODUCT_REQUIREMENTS.md, section 3.
 */
import { newLoginLink } from "@nailbook/core";
import { prisma, type Prisma } from "../../../shared/lib/index.js";
import { publishEvent } from "../../../shared/lib/events.js";
import { endSessions } from "../../../shared/lib/sessions.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../../../shared/types/errors.js";

const FIELDS = {
  id: true, name: true, email: true, role: true, isActive: true, passwordHash: true, loginLinkExpiresAt: true,
  technician: { select: { id: true, name: true } },
} satisfies Prisma.UserSelect;

type Row = Prisma.UserGetPayload<{ select: typeof FIELDS }>;

const view = ({ passwordHash, loginLinkExpiresAt, ...user }: Row) => ({
  ...user,
  hasPassword: passwordHash !== null,
  linkExpiresAt: loginLinkExpiresAt && loginLinkExpiresAt > new Date() ? loginLinkExpiresAt : null,
});

const audit = (action: string, entityId: string, actorId: string, after: Prisma.InputJsonObject = {}): Prisma.AuditLogUncheckedCreateInput => ({
  entityType: "User", entityId, action, actorType: "OWNER", actorId, after,
});

const isTaken = (error: unknown) => (error as { code?: string }).code === "P2002";
const emailTaken = () => new ConflictError("EMAIL_ALREADY_EXISTS", "Another login already uses this email");

/** Owner accounts are out of reach here, so nobody can take one over from this page. */
async function findMember(id: string) {
  const user = await prisma.user.findUnique({ where: { id }, select: { ...FIELDS, deletedAt: true } });
  if (!user || user.deletedAt) throw new NotFoundError("Login");
  if (user.role === "OWNER") throw new ForbiddenError("An owner's login can't be changed here");
  return user;
}

export interface NewMember {
  name: string;
  email: string;
  role: "STAFF" | "RECEPTIONIST";
  technicianId?: string | undefined;
}

export const teamService = {
  async list() {
    const rows = await prisma.user.findMany({ where: { deletedAt: null }, select: FIELDS, orderBy: { name: "asc" } });
    return rows.map(view);
  },

  /** The token is returned once and never stored. */
  async create({ technicianId, ...input }: NewMember, ownerId: string) {
    const { token, data } = newLoginLink();
    const id = await prisma
      .$transaction(async (tx) => {
        const user = await tx.user.create({ data: { ...input, ...data }, select: { id: true } });
        if (technicianId) {
          const linked = await tx.technician.updateMany({ where: { id: technicianId, userId: null }, data: { userId: user.id } });
          if (linked.count === 0) throw new ConflictError("LOGIN_IN_USE", "This technician already has a login");
        }
        await tx.auditLog.create({ data: audit("login.created", user.id, ownerId, { role: input.role, technicianId: technicianId ?? null }) });
        return user.id;
      })
      .catch((error: unknown) => {
        throw isTaken(error) ? emailTaken() : error;
      });
    if (technicianId) await publishEvent("technicians.changed", { technicianId });
    return { member: await this.get(id), token };
  },

  async get(id: string) {
    return view(await prisma.user.findUniqueOrThrow({ where: { id }, select: FIELDS }));
  },

  /** A new link replaces the last one. A password they already have works until they choose another. */
  async createLink(id: string, ownerId: string) {
    const member = await findMember(id);
    if (!member.isActive) throw new ConflictError("LOGIN_OFF", "Turn this login on first");
    const { token, data } = newLoginLink();
    await prisma.$transaction([
      prisma.user.update({ where: { id }, data }),
      prisma.auditLog.create({ data: audit("login.link_created", id, ownerId) }),
    ]);
    return { member: await this.get(id), token };
  },

  async update(id: string, input: { email?: string | undefined; isActive?: boolean | undefined }, ownerId: string) {
    const before = await findMember(id);
    const { email = before.email, isActive = before.isActive } = input;
    // A link sent to the old address, or to someone who left, must stop working.
    const dropLink = !isActive || email !== before.email;
    await prisma
      .$transaction(async (tx) => {
        await tx.user.update({
          where: { id },
          data: { email, isActive, ...(dropLink ? { loginLinkHash: null, loginLinkExpiresAt: null } : {}) },
        });
        if (!isActive) await tx.pushSubscription.deleteMany({ where: { userId: id } });
        if (isActive !== before.isActive) await tx.auditLog.create({ data: audit(isActive ? "login.turned_on" : "login.turned_off", id, ownerId) });
        if (email !== before.email) await tx.auditLog.create({ data: audit("login.email_changed", id, ownerId) });
      })
      .catch((error: unknown) => {
        throw isTaken(error) ? emailTaken() : error;
      });
    if (!isActive) await endSessions(id);
    return this.get(id);
  },
};
