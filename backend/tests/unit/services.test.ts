import { AuthService } from '../../src/services/authService';
import { EventService } from '../../src/services/eventService';
import { BookingService } from '../../src/services/bookingService';
import {
  BookingRecord,
  BookingWithEvent,
  CreateEventData,
  CreateUserInput,
  EventRecord,
  EventSearchFilters,
  IBookingRepository,
  IEventRepository,
  IUserRepository,
  PaginatedEvents,
  UpdateEventData,
  UserRecord,
} from '../../src/repositories/interfaces';
import { Clock } from '../../src/utils/clock';
import { ConflictError, NotFoundError, ValidationError } from '../../src/errors/AppError';

class FakeClock implements Clock {
  constructor(private current: Date) {}
  now(): Date {
    return this.current;
  }
}

class FakeUserRepo implements IUserRepository {
  public users: UserRecord[] = [];
  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.users.find((u) => u.email === email) ?? null;
  }
  async findById(id: string): Promise<UserRecord | null> {
    return this.users.find((u) => u.id === id) ?? null;
  }
  async create(data: CreateUserInput): Promise<UserRecord> {
    const user: UserRecord = { id: `u-${this.users.length + 1}`, ...data, createdAt: new Date() };
    this.users.push(user);
    return user;
  }
}

class FakeEventRepo implements IEventRepository {
  public events: EventRecord[] = [];
  public confirmedEventIds = new Set<string>();

  async findById(id: string): Promise<EventRecord | null> {
    return this.events.find((e) => e.id === id) ?? null;
  }
  async findByCode(eventCode: string): Promise<EventRecord | null> {
    return this.events.find((e) => e.eventCode === eventCode) ?? null;
  }
  async create(data: CreateEventData): Promise<EventRecord> {
    const ev: EventRecord = {
      id: `e-${this.events.length + 1}`,
      ...data,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.events.push(ev);
    return ev;
  }
  async update(id: string, data: UpdateEventData): Promise<EventRecord> {
    const idx = this.events.findIndex((e) => e.id === id);
    this.events[idx] = { ...this.events[idx], ...data, updatedAt: new Date() };
    return this.events[idx];
  }
  async delete(id: string): Promise<void> {
    this.events = this.events.filter((e) => e.id !== id);
  }
  async hasConfirmedBookings(eventId: string): Promise<boolean> {
    return this.confirmedEventIds.has(eventId);
  }
  async addSeats(id: string, seats: number): Promise<EventRecord> {
    const ev = this.events.find((e) => e.id === id);
    if (!ev) throw new Error('Not found');
    ev.seatsAvailable += seats;
    return ev;
  }
  async findUpcoming(now: Date, page: number, limit: number): Promise<PaginatedEvents> {
    const filtered = this.events.filter((e) => e.dateTime > now);
    return { events: filtered.slice((page - 1) * limit, page * limit), total: filtered.length };
  }
  async search(filters: EventSearchFilters): Promise<PaginatedEvents> {
    const filtered = this.events.filter((e) => e.dateTime > filters.now);
    return {
      events: filtered.slice((filters.page - 1) * filters.limit, filters.page * filters.limit),
      total: filtered.length,
    };
  }
}

class FakeBookingRepo implements IBookingRepository {
  async bookTicketsAtomic(params: {
    userId: string;
    eventId: string;
    tickets: number;
    getNow: () => Date;
  }): Promise<BookingRecord> {
    return {
      id: 'b-1',
      userId: params.userId,
      eventId: params.eventId,
      tickets: params.tickets,
      unitPriceAtBooking: 1000,
      totalPrice: 1000 * params.tickets,
      bookedAt: params.getNow(),
      status: 'CONFIRMED',
      cancelledAt: null,
    };
  }
  async findByUserId(): Promise<BookingWithEvent[]> {
    return [];
  }
  async cancelBookingAtomic(params: {
    bookingId: string;
    userId: string;
    getNow: () => Date;
  }): Promise<BookingRecord> {
    return {
      id: params.bookingId,
      userId: params.userId,
      eventId: 'e-1',
      tickets: 1,
      unitPriceAtBooking: 1000,
      totalPrice: 1000,
      bookedAt: params.getNow(),
      status: 'CANCELLED',
      cancelledAt: params.getNow(),
    };
  }
}

describe('Unit tests: Services with fakes', () => {
  const now = new Date('2026-12-01T00:00:00.000Z');
  const clock = new FakeClock(now);

  describe('EventService', () => {
    it('throws NotFoundError when updating, deleting, or adding seats to missing event', async () => {
      const service = new EventService(new FakeEventRepo(), clock);
      await expect(service.updateEvent('missing', { name: 'X' })).rejects.toThrow(NotFoundError);
      await expect(service.deleteEvent('missing')).rejects.toThrow(NotFoundError);
      await expect(service.addSeats('missing', 5)).rejects.toThrow(NotFoundError);
    });

    it('throws ValidationError for negative seatsAvailable on update or non-positive addSeats', async () => {
      const repo = new FakeEventRepo();
      const ev = await repo.create({
        eventCode: 'EV-1',
        name: 'Show',
        venue: 'Hall',
        category: 'CONCERT',
        dateTime: new Date('2026-12-10T00:00:00.000Z'),
        ticketPrice: 1000,
        seatsAvailable: 10,
      });
      const service = new EventService(repo, clock);

      await expect(service.updateEvent(ev.id, { seatsAvailable: -1 })).rejects.toThrow(
        ValidationError,
      );
      await expect(service.addSeats(ev.id, 0)).rejects.toThrow(ValidationError);
      await expect(service.addSeats(ev.id, 1.5)).rejects.toThrow(ValidationError);
    });

    it('throws ConflictError when updating eventCode to another existing event code', async () => {
      const repo = new FakeEventRepo();
      const ev1 = await repo.create({
        eventCode: 'EV-1',
        name: 'Show 1',
        venue: 'Hall',
        category: 'CONCERT',
        dateTime: new Date('2026-12-10T00:00:00.000Z'),
        ticketPrice: 1000,
        seatsAvailable: 10,
      });
      const ev2 = await repo.create({
        eventCode: 'EV-2',
        name: 'Show 2',
        venue: 'Hall',
        category: 'CONCERT',
        dateTime: new Date('2026-12-10T00:00:00.000Z'),
        ticketPrice: 1000,
        seatsAvailable: 10,
      });
      const service = new EventService(repo, clock);

      await expect(service.updateEvent(ev2.id, { eventCode: ' ev-1 ' })).rejects.toThrow(
        ConflictError,
      );
      const updatedSelf = await service.updateEvent(ev1.id, { eventCode: 'ev-1', venue: 'New Hall' });
      expect(updatedSelf.venue).toBe('New Hall');
    });

    it('deletes an event when no confirmed bookings exist and validates dateFrom > dateTo', async () => {
      const repo = new FakeEventRepo();
      const ev = await repo.create({
        eventCode: 'DEL-1',
        name: 'Temp',
        venue: 'Hall',
        category: 'THEATRE',
        dateTime: new Date('2026-12-10T00:00:00.000Z'),
        ticketPrice: 1000,
        seatsAvailable: 10,
      });
      const service = new EventService(repo, clock);

      await expect(
        service.searchEvents({
          dateFrom: new Date('2026-12-20T00:00:00.000Z'),
          dateTo: new Date('2026-12-10T00:00:00.000Z'),
          page: 1,
          limit: 10,
        }),
      ).rejects.toThrow(ValidationError);

      await service.deleteEvent(ev.id);
      expect(await repo.findById(ev.id)).toBeNull();
    });
  });

  describe('BookingService', () => {
    it('rejects non-integer or < 1 ticket counts', async () => {
      const service = new BookingService(new FakeBookingRepo(), clock);
      await expect(service.bookTickets('u-1', 'e-1', 0)).rejects.toThrow(ValidationError);
      await expect(service.bookTickets('u-1', 'e-1', 1.5)).rejects.toThrow(ValidationError);
    });
  });

  describe('AuthService', () => {
    it('registers and logs in a user via fake repository', async () => {
      const service = new AuthService(new FakeUserRepo());
      const user = await service.register({
        name: 'Fake User',
        email: 'Fake@Test.com',
        password: 'Password123!',
      });
      expect(user.email).toBe('fake@test.com');

      const login = await service.login({ email: 'fake@test.com', password: 'Password123!' });
      expect(login.token).toBeDefined();
    });
  });
});
