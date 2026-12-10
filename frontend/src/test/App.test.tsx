import { describe, expect, it, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { App } from '../App';

const futureDate = new Date(Date.now() + 86400_000 * 5).toISOString();

const server = setupServer(
  http.post('/api/auth/login', async () => {
    return HttpResponse.json({
      token: 'mock-jwt-token',
      user: {
        id: 'u-1',
        name: 'Alice',
        email: 'alice@example.com',
        role: 'USER',
        createdAt: new Date().toISOString(),
      },
    });
  }),
  http.get('/api/events', () => {
    return HttpResponse.json({
      events: [
        {
          id: 'e-1',
          eventCode: 'JAZZ-26',
          name: 'Midnight Jazz',
          venue: 'Blue Note',
          category: 'CONCERT',
          dateTime: futureDate,
          ticketPrice: 2500,
          seatsAvailable: 5,
        },
        {
          id: 'e-2',
          eventCode: 'SOLD-26',
          name: 'Sold Out Show',
          venue: 'Arena',
          category: 'SPORTS',
          dateTime: futureDate,
          ticketPrice: 5000,
          seatsAvailable: 0,
        },
      ],
    });
  }),
  http.post('/api/events/e-1/book', () => {
    return HttpResponse.json(
      {
        booking: {
          id: 'b-1',
          userId: 'u-1',
          eventId: 'e-1',
          tickets: 2,
          unitPriceAtBooking: 2500,
          totalPrice: 5000,
          bookedAt: new Date().toISOString(),
          status: 'CONFIRMED',
          cancelledAt: null,
        },
      },
      { status: 201 },
    );
  }),
  http.get('/api/bookings/me', () => {
    return HttpResponse.json({
      bookings: [
        {
          id: 'b-1',
          userId: 'u-1',
          eventId: 'e-1',
          tickets: 2,
          unitPriceAtBooking: 2500,
          totalPrice: 5000,
          bookedAt: new Date().toISOString(),
          status: 'CONFIRMED',
          cancelledAt: null,
          event: {
            id: 'e-1',
            eventCode: 'JAZZ-26',
            name: 'Midnight Jazz',
            venue: 'Blue Note',
            category: 'CONCERT',
            dateTime: futureDate,
            ticketPrice: 2500,
            seatsAvailable: 3,
          },
        },
      ],
    });
  }),
  http.post('/api/bookings/b-1/cancel', () => {
    return HttpResponse.json({
      booking: {
        id: 'b-1',
        status: 'CANCELLED',
        cancelledAt: new Date().toISOString(),
      },
    });
  }),
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('Frontend SPA flows', () => {
  it('logs in, displays upcoming events, disables sold-out button, and books tickets via modal', async () => {
    const user = userEvent.setup();
    window.history.pushState({}, '', '/login');
    render(<App />);

    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText('Midnight Jazz')).toBeInTheDocument();
    });

    // Sold out button is disabled
    expect(screen.getByRole('button', { name: /sold out/i })).toBeDisabled();

    // Open booking modal
    await user.click(screen.getByRole('button', { name: /^book$/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByTestId('booking-total')).toHaveTextContent('$25.00');

    // Increase ticket count to 2
    await user.click(screen.getByRole('button', { name: /increase tickets/i }));
    expect(screen.getByTestId('booking-total')).toHaveTextContent('$50.00');

    await user.click(screen.getByRole('button', { name: /confirm booking/i }));
    await waitFor(() => {
      expect(screen.getByText(/booked 2 ticket\(s\) successfully/i)).toBeInTheDocument();
    });
  });

  it('navigates to My Bookings and cancels a confirmed booking', async () => {
    const user = userEvent.setup();
    sessionStorage.setItem('auth_token', 'mock-jwt-token');
    sessionStorage.setItem(
      'auth_user',
      JSON.stringify({ id: 'u-1', name: 'Alice', email: 'alice@example.com', role: 'USER' }),
    );
    window.history.pushState({}, '', '/bookings');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Midnight Jazz')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /cancel booking/i }));
    await user.click(screen.getByRole('button', { name: /confirm cancel/i }));

    await waitFor(() => {
      expect(screen.getByText(/booking cancelled and seats returned/i)).toBeInTheDocument();
    });
  });
});
