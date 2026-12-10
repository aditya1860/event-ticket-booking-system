import { Router } from 'express';
import { EventController } from '../controllers/eventController';
import { BookingController } from '../controllers/bookingController';
import { authenticate, requireRole } from '../middleware/authMiddleware';

export function createEventRouter(
  controller: EventController,
  bookingController?: BookingController,
): Router {
  const router = Router();

  router.use(authenticate);

  // Define /search before /:id so Express does not treat "search" as an event ID
  router.get('/search', controller.search);
  router.get('/', controller.list);

  if (bookingController) {
    router.post('/:id/book', bookingController.book);
  }

  router.post('/', requireRole('ADMIN'), controller.create);
  router.put('/:id', requireRole('ADMIN'), controller.update);
  router.delete('/:id', requireRole('ADMIN'), controller.remove);
  router.post('/:id/add-seats', requireRole('ADMIN'), controller.addSeats);

  return router;
}
