import { BookingStatus, EventCategory, Role } from '@prisma/client';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: Date;
}

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}

export interface IUserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  create(data: CreateUserInput): Promise<UserRecord>;
}

export interface EventRecord {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  dateTime: Date;
  ticketPrice: number;
  seatsAvailable: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateEventData {
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  dateTime: Date;
  ticketPrice: number;
  seatsAvailable: number;
}

export interface UpdateEventData {
  eventCode?: string;
  name?: string;
  venue?: string;
  category?: EventCategory;
  dateTime?: Date;
  ticketPrice?: number;
  seatsAvailable?: number;
  expectedSeatsAvailable?: number;
}

export interface EventSearchFilters {
  q?: string;
  category?: EventCategory;
  dateFrom?: Date;
  dateTo?: Date;
  minPrice?: number;
  maxPrice?: number;
  now: Date;
  page: number;
  limit: number;
}

export interface PaginatedEvents {
  events: EventRecord[];
  total: number;
}

export interface IEventRepository {
  findById(id: string): Promise<EventRecord | null>;
  findByCode(eventCode: string): Promise<EventRecord | null>;
  create(data: CreateEventData): Promise<EventRecord>;
  update(id: string, data: UpdateEventData): Promise<EventRecord>;
  delete(id: string): Promise<void>;
  hasConfirmedBookings(eventId: string): Promise<boolean>;
  addSeats(id: string, seats: number): Promise<EventRecord>;
  findUpcoming(now: Date, page: number, limit: number): Promise<PaginatedEvents>;
  search(filters: EventSearchFilters): Promise<PaginatedEvents>;
}

export interface BookingRecord {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  unitPriceAtBooking: number;
  totalPrice: number;
  bookedAt: Date;
  status: BookingStatus;
  cancelledAt: Date | null;
}

export interface BookingWithEvent extends BookingRecord {
  event: EventRecord;
}

export interface IBookingRepository {
  bookTicketsAtomic(params: {
    userId: string;
    eventId: string;
    tickets: number;
    getNow: () => Date;
  }): Promise<BookingRecord>;
  findByUserId(userId: string): Promise<BookingWithEvent[]>;
  cancelBookingAtomic(params: {
    bookingId: string;
    userId: string;
    getNow: () => Date;
  }): Promise<BookingRecord>;
}
