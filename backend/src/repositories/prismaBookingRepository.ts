import { PrismaClient } from '@prisma/client';
import { ConflictError, ForbiddenError, NotFoundError } from '../errors/AppError';
import { BookingRecord, BookingWithEvent, IBookingRepository } from './interfaces';

export class PrismaBookingRepository implements IBookingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async bookTicketsAtomic(params: {
    userId: string;
    eventId: string;
    tickets: number;
    now: Date;
  }): Promise<BookingRecord> {
    return this.prisma.$transaction(async (tx) => {
      const event = await tx.event.findUnique({ where: { id: params.eventId } });
      if (!event) {
        throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
      }

      if (event.dateTime <= params.now) {
        throw new ConflictError('Cannot book an event that has already started', 'EVENT_ALREADY_STARTED');
      }

      // Atomic conditional decrement prevents race-condition overbooking
      const updated = await tx.event.updateMany({
        where: {
          id: params.eventId,
          seatsAvailable: { gte: params.tickets },
        },
        data: {
          seatsAvailable: { decrement: params.tickets },
        },
      });

      if (updated.count === 0) {
        throw new ConflictError('Not enough seats available', 'SEATS_EXCEEDED');
      }

      const unitPriceAtBooking = event.ticketPrice;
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

  async cancelBookingAtomic(params: {
    bookingId: string;
    userId: string;
    now: Date;
  }): Promise<BookingRecord> {
    return this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: params.bookingId },
        include: { event: true },
      });

      if (!booking) {
        throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
      }
      if (booking.userId !== params.userId) {
        throw new ForbiddenError('You can only cancel your own bookings');
      }
      if (booking.status === 'CANCELLED') {
        throw new ConflictError('Booking is already cancelled', 'ALREADY_CANCELLED');
      }
      if (booking.event.dateTime <= params.now) {
        throw new ConflictError(
          'Cannot cancel a booking after the event has started',
          'EVENT_ALREADY_STARTED',
        );
      }

      await tx.event.update({
        where: { id: booking.eventId },
        data: { seatsAvailable: { increment: booking.tickets } },
      });

      return tx.booking.update({
        where: { id: booking.id },
        data: {
          status: 'CANCELLED',
          cancelledAt: params.now,
        },
      });
    });
  }
}
