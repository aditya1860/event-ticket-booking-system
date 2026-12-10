import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { BookingService } from '../services/bookingService';

const bookSchema = z.object({
  tickets: z.number().int('tickets must be a whole number').min(1, 'tickets must be at least 1'),
});

export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  book = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { tickets } = bookSchema.parse(req.body);
      const booking = await this.bookingService.bookTickets(
        req.user?.userId ?? '',
        String(req.params.id),
        tickets,
      );
      res.status(201).json({ booking });
    } catch (err) {
      next(err);
    }
  };

  myBookings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const bookings = await this.bookingService.getMyBookings(req.user?.userId ?? '');
      res.status(200).json({ bookings });
    } catch (err) {
      next(err);
    }
  };

  cancel = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const booking = await this.bookingService.cancelBooking(
        req.user?.userId ?? '',
        String(req.params.id),
      );
      res.status(200).json({ booking });
    } catch (err) {
      next(err);
    }
  };
}
