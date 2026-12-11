import { Prisma, PrismaClient } from '@prisma/client';
import { ConflictError, NotFoundError, ValidationError } from '../errors/AppError';
import {
  CreateEventData,
  EventRecord,
  EventSearchFilters,
  IEventRepository,
  PaginatedEvents,
  UpdateEventData,
} from './interfaces';

export class PrismaEventRepository implements IEventRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string): Promise<EventRecord | null> {
    return this.prisma.event.findUnique({ where: { id } });
  }

  async findByCode(eventCode: string): Promise<EventRecord | null> {
    return this.prisma.event.findUnique({ where: { eventCode } });
  }

  async create(data: CreateEventData): Promise<EventRecord> {
    try {
      return await this.prisma.event.create({ data });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictError('Event code already exists', 'EVENT_CODE_EXISTS');
      }
      throw err;
    }
  }

  async update(id: string, data: UpdateEventData): Promise<EventRecord> {
    const { expectedSeatsAvailable, ...prismaData } = data;
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (prismaData.seatsAvailable !== undefined || expectedSeatsAvailable !== undefined) {
          const rows = await tx.$queryRaw<{ id: string; seats_available: number }[]>`
            SELECT id, seats_available FROM events WHERE id = ${id} FOR UPDATE
          `;
          const row = rows[0];
          if (!row) {
            throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
          }
          if (
            expectedSeatsAvailable !== undefined &&
            row.seats_available !== expectedSeatsAvailable
          ) {
            throw new ConflictError(
              'Event inventory was modified by another operation',
              'STALE_INVENTORY',
            );
          }
          if (prismaData.seatsAvailable !== undefined) {
            const agg = await tx.booking.aggregate({
              where: { eventId: id, status: 'CONFIRMED' },
              _sum: { tickets: true },
            });
            const confirmedTickets = agg._sum.tickets ?? 0;
            if (prismaData.seatsAvailable + confirmedTickets > 1_000_000) {
              throw new ValidationError(
                'Total capacity (available + confirmed) cannot exceed 1000000',
              );
            }
          }
        }
        return tx.event.update({ where: { id }, data: prismaData });
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError) {
        if (err.code === 'P2002') {
          throw new ConflictError('Event code already exists', 'EVENT_CODE_EXISTS');
        }
        if (err.code === 'P2025') {
          throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
        }
      }
      throw err;
    }
  }

  async delete(id: string): Promise<void> {
    try {
      await this.prisma.event.delete({ where: { id } });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
        throw new ConflictError(
          'Cannot delete an event with existing booking history',
          'EVENT_HAS_BOOKINGS',
        );
      }
      throw err;
    }
  }

  async hasConfirmedBookings(eventId: string): Promise<boolean> {
    const count = await this.prisma.booking.count({
      where: { eventId },
    });
    return count > 0;
  }

  async addSeats(id: string, seats: number): Promise<EventRecord> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string; seats_available: number }[]>`
        SELECT id, seats_available FROM events WHERE id = ${id} FOR UPDATE
      `;
      const row = rows[0];
      if (!row) {
        throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
      }
      const agg = await tx.booking.aggregate({
        where: { eventId: id, status: 'CONFIRMED' },
        _sum: { tickets: true },
      });
      const confirmedTickets = agg._sum.tickets ?? 0;
      if (row.seats_available + confirmedTickets + seats > 1_000_000) {
        throw new ValidationError('Total capacity (available + confirmed) cannot exceed 1000000');
      }
      return tx.event.update({
        where: { id },
        data: { seatsAvailable: { increment: seats } },
      });
    });
  }

  async findUpcoming(now: Date, page: number, limit: number): Promise<PaginatedEvents> {
    const where: Prisma.EventWhereInput = { dateTime: { gt: now } };
    const [events, total] = await Promise.all([
      this.prisma.event.findMany({
        where,
        orderBy: [{ dateTime: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.event.count({ where }),
    ]);
    return { events, total };
  }

  async search(filters: EventSearchFilters): Promise<PaginatedEvents> {
    const where: Prisma.EventWhereInput = {
      dateTime: { gt: filters.now },
    };

    if (filters.q) {
      where.OR = [
        { name: { contains: filters.q, mode: 'insensitive' } },
        { venue: { contains: filters.q, mode: 'insensitive' } },
      ];
    }
    if (filters.category) {
      where.category = filters.category;
    }
    if (filters.dateFrom || filters.dateTo) {
      where.dateTime = {
        gt: filters.now,
        ...(filters.dateFrom ? { gte: filters.dateFrom } : {}),
        ...(filters.dateTo ? { lte: filters.dateTo } : {}),
      };
    }
    if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
      where.ticketPrice = {
        ...(filters.minPrice !== undefined ? { gte: filters.minPrice } : {}),
        ...(filters.maxPrice !== undefined ? { lte: filters.maxPrice } : {}),
      };
    }

    const [events, total] = await Promise.all([
      this.prisma.event.findMany({
        where,
        orderBy: [{ dateTime: 'asc' }, { id: 'asc' }],
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      this.prisma.event.count({ where }),
    ]);
    return { events, total };
  }
}
