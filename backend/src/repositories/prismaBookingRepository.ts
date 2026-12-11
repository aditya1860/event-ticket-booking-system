import { PrismaClient } from '@prisma/client';
import { ConflictError, ForbiddenError, NotFoundError } from '../errors/AppError';
import { BookingRecord, BookingWithEvent, IBookingRepository } from './interfaces';

interface LockedEventRow {
  id: string;
  date_time: Date;
  ticket_price: number;
  seats_available: number;
}

export class PrismaBookingRepository implements IBookingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Atomically books tickets using a row-level lock (SELECT ... FOR UPDATE) on the event
   * so existence, start time, ticket price, and seat availability are evaluated at a single
   * consistent transactional decision point.
   */
  async bookTicketsAtomic(params: {
    userId: string;
    eventId: string;
    tickets: number;
    now: Date;
  }): Promise<BookingRecord> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<LockedEventRow[]>`
        SELECT id, date_time, ticket_price, seats_available
        FROM events
        WHERE id = ${params.eventId}
        FOR UPDATE
      `;

      const event = rows[0];
      if (!event) {
        throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
      }

      if (event.date_time <= params.now) {
        throw new ConflictError(
          'Cannot book an event that has already started',
          'EVENT_ALREADY_STARTED',
        );
      }

      if (event.seats_available < params.tickets) {
        throw new ConflictError('Not enough seats available', 'SEATS_EXCEEDED');
      }

      await tx.event.update({
        where: { id: params.eventId },
        data: { seatsAvailable: { decrement: params.tickets } },
      });

      const unitPriceAtBooking = event.ticket_price;
      const totalPrice = unitPriceAtBooking * params.tickets;

      return tx.booking.create({
        data: {
          userId: params.userId,
          eventId: params.eventId,
          tickets: params.tickets,
          unitPriceAtBooking,
          totalPrice,
          bookedAt: params.now,
          status: 'CONFIRMED',
        },
      });
    });
  }

  async findByUserId(userId: string): Promise<BookingWithEvent[]> {
    return this.prisma.booking.findMany({
      where: { userId },
      include: { event: true },
      orderBy: { bookedAt: 'desc' },
    });
  }

  /**
   * Atomically cancels a CONFIRMED booking and restores seats.
   * Acquires the event row lock first (consistent with bookTicketsAtomic) and uses a
   * conditional updateMany (status = 'CONFIRMED') so at most one concurrent request succeeds.
   */
  async cancelBookingAtomic(params: {
    bookingId: string;
    userId: string;
    now: Date;
  }): Promise<BookingRecord> {
    return this.prisma.$transaction(async (tx) => {
      const bookingMeta = await tx.booking.findUnique({
        where: { id: params.bookingId },
        select: { id: true, userId: true, eventId: true, tickets: true },
      });

      if (!bookingMeta) {
        throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
      }
      if (bookingMeta.userId !== params.userId) {
        throw new ForbiddenError('You can only cancel your own bookings');
      }

      // Lock event row first to maintain consistent lock order (events -> bookings)
      const eventRows = await tx.$queryRaw<{ id: string; date_time: Date }[]>`
        SELECT id, date_time
        FROM events
        WHERE id = ${bookingMeta.eventId}
        FOR UPDATE
      `;

      const event = eventRows[0];
      if (!event || event.date_time <= params.now) {
        throw new ConflictError(
          'Cannot cancel a booking after the event has started',
          'EVENT_ALREADY_STARTED',
        );
      }

      // Atomic state transition: only one concurrent transaction can match status = 'CONFIRMED'
      const transitioned = await tx.booking.updateMany({
        where: {
          id: params.bookingId,
          status: 'CONFIRMED',
        },
        data: {
          status: 'CANCELLED',
          cancelledAt: params.now,
        },
      });

      if (transitioned.count === 0) {
        throw new ConflictError('Booking is already cancelled', 'ALREADY_CANCELLED');
      }

      await tx.event.update({
        where: { id: bookingMeta.eventId },
        data: { seatsAvailable: { increment: bookingMeta.tickets } },
      });

      const updated = await tx.booking.findUnique({ where: { id: params.bookingId } });
      if (!updated) {
        throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
      }
      return updated;
    });
  }
}
