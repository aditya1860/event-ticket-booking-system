import { ValidationError } from '../errors/AppError';
import { BookingRecord, BookingWithEvent, IBookingRepository } from '../repositories/interfaces';
import { Clock } from '../utils/clock';

export class BookingService {
  constructor(
    private readonly bookingRepo: IBookingRepository,
    private readonly clock: Clock,
  ) {}

  /**
   * Books a whole number of tickets (>= 1) for an upcoming event atomically,
   * freezing unitPriceAtBooking and totalPrice at booking time.
   */
  async bookTickets(userId: string, eventId: string, tickets: number): Promise<BookingRecord> {
    if (!Number.isInteger(tickets) || tickets < 1) {
      throw new ValidationError('tickets must be a whole number >= 1');
    }

    return this.bookingRepo.bookTicketsAtomic({
      userId,
      eventId,
      tickets,
      getNow: () => this.clock.now(),
    });
  }

  /**
   * Lists the authenticated user's bookings with event details, newest first.
   */
  async getMyBookings(userId: string): Promise<BookingWithEvent[]> {
    return this.bookingRepo.findByUserId(userId);
  }

  /**
   * Cancels a CONFIRMED booking owned by the user before the event starts
   * and returns the tickets to seatsAvailable in the same transaction.
   */
  async cancelBooking(userId: string, bookingId: string): Promise<BookingRecord> {
    return this.bookingRepo.cancelBookingAtomic({
      bookingId,
      userId,
      getNow: () => this.clock.now(),
    });
  }
}
