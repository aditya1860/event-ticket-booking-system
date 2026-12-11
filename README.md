# EventBook — Full-Stack Event Ticket Booking System

EventBook is a full-stack event ticket booking application developed for the Incubyte software engineering assessment. Users can discover upcoming events, reserve tickets and manage their bookings, while administrators can manage events, prices and ticket inventory.

The application uses an iterative Red-Green-Refactor TDD approach, with an emphasis on maintainability, security, transaction integrity and reproducible testing.

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS |
| Backend | Node.js, TypeScript, Express |
| Database | PostgreSQL 16, Prisma ORM |
| Security and validation | JWT, bcryptjs, Zod, Helmet, CORS, express-rate-limit |
| Backend testing | Jest, Supertest |
| Frontend testing | Vitest, React Testing Library, MSW |
| Browser verification | Playwright |
| Infrastructure | Docker, Docker Compose |

## Features

- **Authentication & Authorization:** JWT-based authentication, password hashing, rate-limited authentication routes and `USER` / `ADMIN` access control.
- **Event Management:** Administrators can create, update, delete eligible events and add seats. Event codes are normalized and unique.
- **Event Discovery:** Paginated upcoming events sorted by date, with debounced, URL-synced search and filters for name, venue, category, date and price.
- **Ticket Booking:** Transactional seat reservation, conditional inventory decrement and immutable booking prices.
- **My Bookings & Cancellation:** Personal booking history, ownership checks, cancellation before event start and atomic seat restoration.
- **Responsive UI:** Dark/light themes, loading skeletons, empty and error states, keyboard-navigable booking modal, live price calculation and toast notifications.

## Architecture

```mermaid
flowchart LR
  UI["React 18 SPA (Vite + Tailwind)"] -->|REST JSON + JWT| API["Express Routes"]
  API --> MW["Auth & Error Middleware"]
  MW --> CTRL["Controllers (HTTP + Zod)"]
  CTRL --> SVC["Services (Business Rules + Clock DI)"]
  SVC --> REPO["Repositories (Interfaces)"]
  REPO --> PRISMA["Prisma ORM"]
  PRISMA --> PG[("PostgreSQL")]
```

Controllers handle HTTP requests and validation; services implement business rules; repositories encapsulate database operations. Repository interfaces and an injected `Clock` support isolated unit tests and deterministic time-dependent testing.

## Technical Decisions

- **PostgreSQL and Prisma:** Relational integrity, typed database queries, migrations, transactions and row-level locks. Database constraints include `CHECK (seats_available >= 0)` and `UNIQUE (event_code)`.
- **Layered architecture:** Separation of HTTP handling, business logic and persistence supports maintainability and dependency injection.
- **Integer monetary values:** Prices are stored in minor units (cents), avoiding floating-point rounding errors. Booking totals use PostgreSQL `BIGINT` and remain within JavaScript's safe integer range under supported limits.
- **Concurrency control:** Transactions, row locks and conditional updates protect inventory during simultaneous bookings and cancellations.

## API Reference

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | API responsiveness check |
| `POST` | `/api/auth/register` | Public | Register a `USER` account |
| `POST` | `/api/auth/login` | Public | Authenticate and receive `{ token, user }` |
| `GET` | `/api/events` | JWT | List paginated upcoming events |
| `GET` | `/api/events/search` | JWT | Search and filter upcoming events |
| `POST` | `/api/events` | Admin | Create an event |
| `PUT` | `/api/events/:id` | Admin | Update event details |
| `DELETE` | `/api/events/:id` | Admin | Delete an event without booking history |
| `POST` | `/api/events/:id/add-seats` | Admin | Add a positive integer number of seats |
| `POST` | `/api/events/:id/book` | JWT | Atomically book `{ tickets }` |
| `GET` | `/api/bookings/me` | JWT | Retrieve personal bookings, newest first |
| `POST` | `/api/bookings/:id/cancel` | JWT (Owner) | Cancel an eligible confirmed booking |

Protected endpoints require the header `Authorization: Bearer <token>`.

Search parameters: `q`, `category`, `dateFrom`, `dateTo`, `minPrice`, `maxPrice`.

### Error Response Format

```json
{
  "error": {
    "code": "SEATS_EXCEEDED",
    "message": "Not enough seats available"
  }
}
```

## Business Rules and Data Integrity

- Public registration always creates a `USER` account, even if a role is supplied in the request.
- The local demo seed is disabled in production and does not overwrite existing users' passwords or roles.
- Events with any booking history (confirmed or cancelled) cannot be deleted: `409 EVENT_HAS_BOOKINGS`.
- Booking requires a positive integer ticket quantity, an upcoming event and sufficient seats. The seat decrement and booking creation occur in a single transaction.
- `unitPriceAtBooking` and `totalPrice` preserve historical prices when an administrator changes an event's ticket price.
- Only the owner may cancel a `CONFIRMED` booking before the event starts. The conditional status transition and inventory restoration are atomic.
- `bookTicketsAtomic`, `cancelBookingAtomic`, `addSeats` and explicit inventory updates use a PostgreSQL `SELECT ... FOR UPDATE` row lock on the event. Time-sensitive decisions sample `Clock.now()` inside the transaction after lock acquisition.
- Cancellation uses a conditional update requiring `status = 'CONFIRMED'`, preventing seats from being restored twice.
- Explicit inventory updates enforce `seatsAvailable + confirmedTickets <= 1,000,000` and support optimistic conflict detection using `expectedSeatsAvailable` (`409 STALE_INVENTORY`).

## Local Setup

### Prerequisites

- Node.js 20+
- npm and Git
- Docker and Docker Compose

### 1. Clone the repository

```bash
git clone https://github.com/aditya1860/event-ticket-booking-system.git
cd event-ticket-booking-system
```

Run the remaining commands from the project root unless stated otherwise.

### 2. Configure environment variables

Copy the environment templates if local configuration files do not already exist.

**Windows Command Prompt:**

```cmd
if not exist backend\.env copy backend\.env.example backend\.env
if not exist frontend\.env copy frontend\.env.example frontend\.env
```

**Linux, macOS or Git Bash:**

```bash
[ -f backend/.env ] || cp backend/.env.example backend/.env
[ -f frontend/.env ] || cp frontend/.env.example frontend/.env
```

Generate a strong JWT secret:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Replace the `JWT_SECRET` placeholder in `backend/.env` with this value. Keep real credentials and `.env` files out of source control.

### 3. Install dependencies

```bash
npm ci
npm --prefix backend ci
npm --prefix frontend ci
```

### 4. Start the databases

Start Docker Desktop or the Docker engine.

```bash
npm run db:up
docker compose ps
```

Wait until both PostgreSQL containers are healthy.

| Database | Port | Purpose |
| --- | --- | --- |
| `event_booking` | 5432 | Local development |
| `event_booking_test` | 5433 | Automated integration tests |

### 5. Generate Prisma Client, migrate and seed

```bash
cd backend
npx prisma generate
cd ..
npm run migrate
npm run migrate:test
npm run seed
```

The `migrate:test` script is defined in the root `package.json`, not the backend package.

**Default local demonstration administrator:**

- Email: `admin@eventbook.local`
- Password: `AdminPassword123!`

Use these credentials only for local demonstrations. If the administrator already exists with a different password, use its existing password.

### 6. Run the application

```bash
npm run dev
```

| Service | URL |
| --- | --- |
| Frontend | http://localhost:5173 |
| Backend | http://localhost:4000 |
| API health | http://localhost:4000/api/health |

Open **http://localhost:5173** in a browser. The backend does not serve a webpage at `/`; `Cannot GET /` on port 4000 is expected. The health endpoint checks API responsiveness, not full database health.

## Testing and Verification

With the databases running and migrations applied, open another terminal in the project root.

```bash
npm run verify
```

This runs lint, production builds and both ordinary test suites.

| Task | Command |
| --- | --- |
| All tests | `npm test` |
| Backend tests | `npm --prefix backend test` |
| Frontend tests | `npm --prefix frontend test` |
| Backend coverage | `npm --prefix backend run test:coverage` |
| Frontend coverage | `npm --prefix frontend run test:coverage` |
| Lint | `npm run lint` |
| Build | `npm run build` |

Run coverage commands independently because the combined coverage script stops if backend coverage fails.

### End-to-End Browser Verification

Stop the running development servers first. Keep PostgreSQL running.

```bash
npx playwright install chromium
npm run test:e2e
```

The browser verification script starts its own application servers, uses the local development database and regenerates application screenshots in `docs/screenshots/`.

### Test Report Summary

Results recorded in the existing test reports:

| Test suite | Suites / files | Passed | Failed |
| --- | ---: | ---: | ---: |
| Backend | 10 | 49 | 0 |
| Frontend | 2 | 7 | 0 |
| **Total** | **12** | **56** | **0** |

| Coverage | Backend | Frontend |
| --- | ---: | ---: |
| Statements | 93.69% | 86.51% |
| Lines | 93.67% | 86.51% |
| Functions | 97.46% | — |
| Branches | 72.02% | 71.30% |

- [Backend JUnit report](docs/test-report/backend/junit.xml)
- [Frontend coverage report](docs/test-report/frontend/index.html)

The recorded backend branch coverage does not meet the configured global 90% threshold. The ordinary passing tests and the failing coverage gate are separate results.

### Manual Verification

**User:** Register, log in, search events, book tickets, confirm the seat decrement and historical total, cancel a booking and verify that seats are restored exactly once. Try booking a sold-out event and cancelling another user's booking.

**Administrator:** Create and update an event, add seats, test duplicate event codes, delete an event without booking history and verify rejection when booking history exists.

### Known Limitations

- Backend branch coverage is below the configured threshold.
- npm installation reported dependency audit findings that require further review. Inspect production dependencies using `npm --prefix backend audit --omit=dev` and `npm --prefix frontend audit --omit=dev`.
- Local demonstration credentials are not production credentials.

## Git Bundle Verification

After committing all required deliverables, create and verify a bundle containing the complete Git history:

```bash
git bundle create ../Aditya-Joshi.bundle --all
git bundle verify ../Aditya-Joshi.bundle
```

Keep the bundle outside the repository; do not commit it.

## Screenshots

| Login | Upcoming Events Dashboard |
| --- | --- |
| ![Login](docs/screenshots/01-login.png) | ![Dashboard](docs/screenshots/03-dashboard.png) |

| Booking Modal | My Bookings |
| --- | --- |
| ![Booking Modal](docs/screenshots/05-booking-modal.png) | ![My Bookings](docs/screenshots/06-my-bookings.png) |

| Admin Management | Mobile Dashboard (360px) |
| --- | --- |
| ![Admin](docs/screenshots/07-admin-dashboard.png) | ![Mobile](docs/screenshots/09-mobile-dashboard.png) |

## My AI Usage

EventBook was developed through an iterative AI-assisted engineering workflow for this assessment.

- **ChatGPT:** Technical guidance, architectural review, database design discussions, authentication, concurrency, cancellation, debugging, testing methodology and conceptual learning.
- **Antigravity (Gemini):** AI-assisted implementation, refactoring, formatting, validation, automated testing and documentation.

### Reflection

The development and review process highlighted the importance of transaction boundaries, meaningful regression tests, database consistency and authorization. Passing tests alone does not establish correctness: concurrent requests, invalid inputs and failure scenarios must also be considered. AI-generated suggestions and implementations require verification against the assessment requirements.

### Conversation Records

[ChatGPT technical learning and review conversation](https://chatgpt.com/share/6b1be39c-79b4-83ec-80a6-1d37a355df34)

Original AI development and review records are required in addition to this supplementary conversation. See [AI conversation history](prompts/README.md).

### Contributor Attribution

The earlier AI co-author email `AI@users.noreply.github.com` appears to have been associated with an unrelated GitHub account (`ai`). The intended attribution was to AI assistance rather than the individual associated with that account. The original commit history is preserved.

## Author

**Aditya Joshi** — B.Tech Computer Science and Engineering, VIT Bhopal University.

[GitHub](https://github.com/aditya1860)
