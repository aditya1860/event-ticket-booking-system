import { EventCategory } from '@prisma/client';
import { ConflictError, NotFoundError, ValidationError } from '../errors/AppError';
import {
  CreateEventData,
  EventRecord,
  IEventRepository,
  PaginatedEvents,
  UpdateEventData,
} from '../repositories/interfaces';
import { Clock } from '../utils/clock';

export const MAX_TICKET_PRICE = 10_000_000;
export const MAX_SEATS = 1_000_000;

export interface SearchEventsParams {
  q?: string;
  category?: EventCategory;
  dateFrom?: Date;
  dateTo?: Date;
  minPrice?: number;
  maxPrice?: number;
  page: number;
  limit: number;
}

export class EventService {
  constructor(
    private readonly eventRepo: IEventRepository,
    private readonly clock: Clock,
  ) {}

  /**
   * Creates a new event after normalizing its eventCode (trim + uppercase)
   * and ensuring uniqueness.
   */
  async createEvent(input: CreateEventData): Promise<EventRecord> {
    const normalizedCode = input.eventCode.trim().toUpperCase();
    const existing = await this.eventRepo.findByCode(normalizedCode);
    if (existing) {
      throw new ConflictError('Event code already exists', 'EVENT_CODE_EXISTS');
    }

    return this.eventRepo.create({
      ...input,
      eventCode: normalizedCode,
      name: input.name.trim(),
      venue: input.venue.trim(),
    });
  }

  /**
   * Updates an existing event. Enforces non-negative seatsAvailable and
   * unique normalized eventCode (excluding the event itself).
   */
  async updateEvent(id: string, input: UpdateEventData): Promise<EventRecord> {
    const existing = await this.eventRepo.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
    }

    if (input.seatsAvailable !== undefined && input.seatsAvailable < 0) {
      throw new ValidationError('seatsAvailable cannot be negative');
    }

    let normalizedCode: string | undefined;
    if (input.eventCode !== undefined) {
      normalizedCode = input.eventCode.trim().toUpperCase();
      const byCode = await this.eventRepo.findByCode(normalizedCode);
      if (byCode && byCode.id !== id) {
        throw new ConflictError('Event code already exists', 'EVENT_CODE_EXISTS');
      }
    }

    return this.eventRepo.update(id, {
      ...input,
      ...(normalizedCode !== undefined ? { eventCode: normalizedCode } : {}),
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.venue !== undefined ? { venue: input.venue.trim() } : {}),
    });
  }

  /**
   * Deletes an event if it has no CONFIRMED bookings.
   * Preserving booking history prevents orphaned confirmed tickets.
   */
  async deleteEvent(id: string): Promise<void> {
    const existing = await this.eventRepo.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
    }

    const hasBookings = await this.eventRepo.hasConfirmedBookings(id);
    if (hasBookings) {
      throw new ConflictError(
        'Cannot delete an event with confirmed bookings',
        'EVENT_HAS_BOOKINGS',
      );
    }

    await this.eventRepo.delete(id);
  }

  /**
   * Adds positive integer seats to an event's available capacity.
   */
  async addSeats(id: string, seats: number): Promise<EventRecord> {
    if (!Number.isInteger(seats) || seats <= 0) {
      throw new ValidationError('seats must be a positive integer');
    }

    const existing = await this.eventRepo.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
    }

    if (existing.seatsAvailable + seats > MAX_SEATS) {
      throw new ValidationError(`Total seats cannot exceed ${MAX_SEATS}`);
    }

    return this.eventRepo.addSeats(id, seats);
  }

  /**
   * Lists upcoming events (dateTime > now) sorted by dateTime ascending.
   */
  async listUpcoming(page: number, limit: number): Promise<PaginatedEvents> {
    return this.eventRepo.findUpcoming(this.clock.now(), page, limit);
  }

  /**
   * Searches upcoming events with optional text, category, date range, and price range filters.
   */
  async searchEvents(params: SearchEventsParams): Promise<PaginatedEvents> {
    if (
      params.minPrice !== undefined &&
      params.maxPrice !== undefined &&
      params.minPrice > params.maxPrice
    ) {
      throw new ValidationError('minPrice cannot be greater than maxPrice');
    }
    if (params.dateFrom && params.dateTo && params.dateFrom > params.dateTo) {
      throw new ValidationError('dateFrom cannot be after dateTo');
    }

    return this.eventRepo.search({
      ...params,
      now: this.clock.now(),
    });
  }
}
