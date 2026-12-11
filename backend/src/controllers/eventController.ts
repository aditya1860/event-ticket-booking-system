import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { EventService, MAX_SEATS, MAX_TICKET_PRICE } from '../services/eventService';

const categoryEnum = z.enum(['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE']);

const createEventSchema = z.object({
  eventCode: z.string().trim().min(1, 'eventCode is required').max(50),
  name: z.string().trim().min(1, 'name is required').max(200),
  venue: z.string().trim().min(1, 'venue is required').max(200),
  category: categoryEnum,
  dateTime: z
    .string({ required_error: 'dateTime must be an ISO-8601 string with timezone' })
    .datetime({ offset: true, message: 'dateTime must be an ISO-8601 string with timezone' })
    .transform((s) => new Date(s)),
  ticketPrice: z.number().int().nonnegative().max(MAX_TICKET_PRICE),
  seatsAvailable: z.number().int().nonnegative().max(MAX_SEATS),
});

const updateEventSchema = createEventSchema.partial().extend({
  expectedSeatsAvailable: z.number().int().nonnegative().max(MAX_SEATS).optional(),
});

const addSeatsSchema = z.object({
  seats: z.number().int().positive('seats must be a positive integer'),
});

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
});

const searchSchema = paginationSchema.extend({
  q: z.string().trim().optional(),
  category: categoryEnum.optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  minPrice: z.coerce.number().int().nonnegative().optional(),
  maxPrice: z.coerce.number().int().nonnegative().optional(),
});

export class EventController {
  constructor(private readonly eventService: EventService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = createEventSchema.parse(req.body);
      const event = await this.eventService.createEvent(parsed);
      res.status(201).json({ event });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = updateEventSchema.parse(req.body);
      const event = await this.eventService.updateEvent(String(req.params.id), parsed);
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.eventService.deleteEvent(String(req.params.id));
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  addSeats = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { seats } = addSeatsSchema.parse(req.body);
      const event = await this.eventService.addSeats(String(req.params.id), seats);
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { page, limit } = paginationSchema.parse(req.query);
      const result = await this.eventService.listUpcoming(page, limit);
      res.status(200).json({
        events: result.events,
        pagination: {
          page,
          limit,
          total: result.total,
          totalPages: Math.ceil(result.total / limit),
        },
      });
    } catch (err) {
      next(err);
    }
  };

  search = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const params = searchSchema.parse(req.query);
      const result = await this.eventService.searchEvents(params);
      res.status(200).json({
        events: result.events,
        pagination: {
          page: params.page,
          limit: params.limit,
          total: result.total,
          totalPages: Math.ceil(result.total / params.limit),
        },
      });
    } catch (err) {
      next(err);
    }
  };
}
