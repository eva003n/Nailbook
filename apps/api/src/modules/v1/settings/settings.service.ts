import { DEFAULT_RULES, loadRules, SETTINGS_ID, type SalonRules } from "@nailbook/core";
import { prisma } from "../../../shared/lib/index.js";

export const settingsService = {
  async get(): Promise<SalonRules> {
    return loadRules(prisma);
  },

  /** Bookings keep the rules they were made with, so a change only affects new ones. */
  async update(changes: { [K in keyof SalonRules]?: SalonRules[K] | undefined }, userId: string): Promise<SalonRules> {
    // Leave out what wasn't sent.
    const data = Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)) as Partial<SalonRules>;
    return prisma.$transaction(async (tx) => {
      const before = await loadRules(tx);
      await tx.salonSettings.upsert({
        where: { id: SETTINGS_ID }, update: data, create: { id: SETTINGS_ID, ...DEFAULT_RULES, ...data },
      });
      const after = await loadRules(tx);
      await tx.auditLog.create({
        data: {
          entityType: "SalonSettings", entityId: SETTINGS_ID, action: "settings.updated", actorType: "OWNER", actorId: userId,
          before: { ...before }, after: { ...after },
        },
      });
      return after;
    });
  },
};
