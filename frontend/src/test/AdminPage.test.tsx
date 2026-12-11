import { describe, expect, it, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { AdminPage } from '../pages/AdminPage';

const futureDate = '2027-05-15T18:30:00.000Z';

const server = setupServer(
  http.get('/api/events', ({ request }) => {
    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') ?? '1');
    return HttpResponse.json({
      events: [
        {
          id: 'e-1',
          eventCode: 'ROCK-27',
          name: 'Rock Night',
          venue: 'Main Arena',
          category: 'CONCERT',
          dateTime: futureDate,
          ticketPrice: 4500,
          seatsAvailable: 50,
        },
      ],
      pagination: { page, limit: 12, total: 25, totalPages: 3 },
    });
  }),
  http.put('/api/events/e-1', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({
      event: {
        id: 'e-1',
        eventCode: body.eventCode ?? 'ROCK-27',
        name: body.name ?? 'Rock Night',
        venue: body.venue ?? 'Main Arena',
        category: body.category ?? 'CONCERT',
        dateTime: body.dateTime ?? futureDate,
        ticketPrice: body.ticketPrice ?? 4500,
        seatsAvailable: body.seatsAvailable ?? 50,
      },
    });
  }),
  http.post('/api/events/e-1/add-seats', async ({ request }) => {
    const body = (await request.json()) as { seats: number };
    return HttpResponse.json({
      event: {
        id: 'e-1',
        eventCode: 'ROCK-27',
        name: 'Rock Night',
        venue: 'Main Arena',
        category: 'CONCERT',
        dateTime: futureDate,
        ticketPrice: 4500,
        seatsAvailable: 50 + body.seats,
      },
    });
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderAdmin() {
  sessionStorage.setItem('auth_token', 'mock-admin-token');
  sessionStorage.setItem(
    'auth_user',
    JSON.stringify({ id: 'a-1', name: 'Admin', email: 'admin@test.com', role: 'ADMIN' }),
  );
  return render(
    <AuthProvider>
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('AdminPage — Edit, Custom Add Seats, Pagination', () => {
  it('opens Edit modal prefilled with event data and omits unchanged seatsAvailable from PUT payload', async () => {
    let capturedPutBody: Record<string, unknown> | null = null;
    server.use(
      http.put('/api/events/e-1', async ({ request }) => {
        capturedPutBody = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({
          event: {
            id: 'e-1',
            eventCode: 'ROCK-27',
            name: capturedPutBody.name ?? 'Rock Night',
            venue: 'Main Arena',
            category: 'CONCERT',
            dateTime: futureDate,
            ticketPrice: 4500,
            seatsAvailable: 50,
          },
        });
      }),
    );

    const user = userEvent.setup();
    renderAdmin();

    await waitFor(() => {
      expect(screen.getByText('Rock Night')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /edit/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();

    const nameInput = screen.getByLabelText(/edit event name/i);
    expect(nameInput).toHaveValue('Rock Night');

    await user.clear(nameInput);
    await user.type(nameInput, 'Rock Night Deluxe');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(capturedPutBody).not.toBeNull();
    expect(capturedPutBody).toMatchObject({ name: 'Rock Night Deluxe' });
    expect(capturedPutBody).not.toHaveProperty('seatsAvailable');
  });

  it('supports custom Add Seats quantity and pagination controls', async () => {
    const user = userEvent.setup();
    renderAdmin();

    await waitFor(() => {
      expect(screen.getByText('Rock Night')).toBeInTheDocument();
    });

    const seatsInput = screen.getByLabelText(/custom seats to add/i);
    await user.clear(seatsInput);
    await user.type(seatsInput, '25');
    await user.click(screen.getByRole('button', { name: /^add seats$/i }));

    await waitFor(() => {
      expect(screen.getByText(/added 25 seat\(s\)/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/page 1 of 3/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /next/i }));
    await waitFor(() => {
      expect(screen.getByText(/page 2 of 3/i)).toBeInTheDocument();
    });
  });
});
