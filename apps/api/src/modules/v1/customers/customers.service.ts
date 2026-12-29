import { prisma } from "../../../shared/lib/index.js";
import { ownBookings, seesAllClients, type Viewer } from "../bookings/bookings.access.js";
import { BOOKING_INCLUDE, withPayment } from "../bookings/bookings.service.js";

import {
  CustomerNotFoundError,
  PhoneAlreadyExistsError,
  EmailAlreadyExistsError,
} from "../../../shared/types/errors.js";
import {
  parseSort,
  parseCsvFilter,
} from "../../../shared/utils/pagination.js";

export const customersService = {
  async list(params: {
    page: number;
    limit: number;
    sort: string | undefined;
    search: string | undefined;
    viewer: Viewer;
  }) {
    const { page, limit, sort, search, viewer } = params;
    const skip = (page - 1) * limit;
    const own = ownBookings(viewer);

    const where: Record<string, unknown> =
      seesAllClients(viewer) ? {} : { bookings: { some: { deletedAt: null, ...own } } };
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { phone: { contains: search, mode: "insensitive" } },
      ];
    }

    const { orderBy } = parseSort(sort, ["name", "createdAt"], "createdAt:desc");

    const [customers, total] = await Promise.all([
      prisma.customer.findMany({
        where,
        skip,
        take: limit,
        orderBy,
      }),
      prisma.customer.count({ where }),
    ]);

    const customerId = { in: customers.map((c) => c.id) };
    const [visits, spent] = await Promise.all([
      prisma.booking.groupBy({
        by: ["customerId"],
        where: { ...own, customerId, status: "COMPLETED", deletedAt: null },
        _count: true,
        _max: { appointmentAt: true },
      }),
      prisma.payment.findMany({
        where: { status: "SUCCESS", booking: { ...own, customerId, deletedAt: null } },
        select: { amountKes: true, booking: { select: { customerId: true } } },
      }),
    ]);

    return {
      customers: customers.map((c) => {
        const visit = visits.find((v) => v.customerId === c.id);
        return {
          ...c,
          visits: visit?._count ?? 0,
          lastVisitAt: visit?._max.appointmentAt ?? null,
          totalSpentKes: spent.filter((p) => p.booking.customerId === c.id).reduce((sum, p) => sum + p.amountKes, 0),
        };
      }),
      total,
      page,
      limit,
    };
  },

  /** Technicians find only clients they have a booking with, and only those visits are counted. */
  async getById(id: string, viewer: Viewer) {
    const customer = await prisma.customer.findUnique({ where: { id } });
    if (!customer || customer.deletedAt) {
      throw new CustomerNotFoundError(id);
    }
    const mine = { ...ownBookings(viewer), customerId: id };
    if (!seesAllClients(viewer) && (await prisma.booking.count({ where: { ...mine, deletedAt: null } })) === 0) {
      throw new CustomerNotFoundError(id);
    }

    // Compute stats
    const [
      totalBookings,
      completedBookings,
      cancelledBookings,
      noShowCount,
      totalSpent,
      lastBooking,
    ] = await Promise.all([
      prisma.booking.count({ where: mine }),
      prisma.booking.count({ where: { ...mine, status: "COMPLETED" } }),
      prisma.booking.count({ where: { ...mine, status: "CANCELLED" } }),
      prisma.booking.count({ where: { ...mine, status: "NO_SHOW" } }),
      prisma.payment.aggregate({
        where: { booking: mine, status: "SUCCESS" },
        _sum: { amountKes: true },
      }),
      prisma.booking.findFirst({
        where: mine,
        orderBy: { appointmentAt: "desc" },
        select: { appointmentAt: true },
      }),
    ]);

    const totalSpentKes = totalSpent._sum.amountKes ?? 0;
    const averageBookingValueKes =
      totalBookings > 0 ? Math.round(totalSpentKes / totalBookings) : 0;

    return {
      ...customer,
      stats: {
        totalBookings,
        completedBookings,
        cancelledBookings,
        noShowCount,
        totalSpentKes,
        averageBookingValueKes,
        lastBookingAt: lastBooking?.appointmentAt ?? null,
      },
    };
  },

  async assertExists(id: string) {
    const customer = await prisma.customer.findUnique({ where: { id }, select: { deletedAt: true } });
    if (!customer || customer.deletedAt) throw new CustomerNotFoundError(id);
  },

  async getByPhone(phone: string) {
    return prisma.customer.findUnique({ where: { phone } });
  },

  async create(data: {
    name: string;
    phone: string;
    email: string | undefined;
  }) {
    // Check phone uniqueness
    const existingPhone = await prisma.customer.findUnique({
      where: { phone: data.phone },
    });
    const isDeleted = existingPhone?.deletedAt;

    if (existingPhone && !isDeleted) {
      throw new PhoneAlreadyExistsError();
    }

    // Check email uniqueness if provided
    if (data.email) {
      const existingEmail = await prisma.customer.findFirst({
        where: { email: data.email },
      });
      if (!isDeleted && existingEmail) {
        throw new EmailAlreadyExistsError();
      }
    }
    // restore deleted customer
    if (isDeleted) {
      return prisma.customer.update({
        where: { phone: data.phone },
        data: { deletedAt: null, name: data.name, ...(data.email ? { email: data.email } : {}) },
      });
    }

    return prisma.customer.create({
      data: {
        name: data.name,
        phone: data.phone,
        email: data.email ?? null,
        consentGiven: true,
        consentAt: new Date(),
      },
    });
  },

  /**
   * For website bookings. Nobody is signed in, so details already on file are
   * never overwritten; an email is only added when there is none.
   */
  async findOrCreate(phone: string, name: string, email?: string) {
    const existing = await this.getByPhone(phone);
    if (!existing) {
      return prisma.customer.create({
        data: { phone, name, email: email ?? null, consentGiven: true, consentAt: new Date() },
      });
    }
    if (!existing.deletedAt && (existing.email || !email)) return existing;
    return prisma.customer.update({
      where: { id: existing.id },
      data: { deletedAt: null, ...(!existing.email && email ? { email } : {}) },
    });
  },

  async update(
    id: string,
    data: { name?: string | undefined; email?: string | undefined },
  ) {
    await this.assertExists(id);
    return prisma.customer.update({
      where: { id },
      data: data as Record<string, unknown>,
    });
  },

  async softDelete(id: string) {
    await this.assertExists(id);
    return prisma.customer.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  },

  async getBookings(
    customerId: string,
    params: { page: number; limit: number; status: string | undefined; viewer: Viewer },
  ) {
    const { page, limit, status, viewer } = params;
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = { ...ownBookings(viewer), customerId };
    if (status) {
      const statuses = parseCsvFilter(status);
      if (statuses) {
        where.status = { in: statuses };
      }
    }

    const [bookings, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        include: BOOKING_INCLUDE,
        orderBy: { appointmentAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.booking.count({ where }),
    ]);

    return { bookings: bookings.map(withPayment), total, page, limit };
  },

  async getPayments(
    customerId: string,
    params: { page: number; limit: number; status: string | undefined; viewer: Viewer },
  ) {
    const { page, limit, status, viewer } = params;
    const skip = (page - 1) * limit;

    const bookingWhere: Record<string, unknown> = { ...ownBookings(viewer), customerId };
    if (status) {
      const statuses = parseCsvFilter(status);
      if (statuses) {
        bookingWhere.status = { in: statuses };
      }
    }

    const [payments, total] = await Promise.all([
      prisma.payment.findMany({
        where: { booking: bookingWhere },
        include: {
          booking: {
            include: {
              customer: { select: { name: true } },
              services: { select: { serviceName: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.payment.count({ where: { booking: bookingWhere } }),
    ]);

    return { payments, total, page, limit };
  },
};
