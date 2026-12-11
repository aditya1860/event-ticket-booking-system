# EventBook — Full-Stack Event Ticket Booking System

A full-stack Event Ticket Booking System built with **Node.js + TypeScript + Express + PostgreSQL (Prisma)** on the backend and **React 18 + TypeScript + Vite + Tailwind CSS** on the frontend, developed following **strict Red-Green-Refactor TDD**.

## Features

- **Authentication & Authorization**: JWT-based auth (`USER` / `ADMIN`), `bcrypt` password hashing, rate-limited auth routes, and role-based access control.
- **Event Management (Admin)**: Create, update, delete (blocked if any booking history exists), and add seats to events. Normalized unique `eventCode`.
- **Event Discovery**: Paginated upcoming events sorted by date, plus debounced, URL-synced search & filtering (`q`, `category`, `dateFrom`, `dateTo`, `minPrice`, `maxPrice`).
- **Atomic Ticket Booking**: Transactional booking with conditional seat decrement (`seatsAvailable >= tickets`) preventing overbooking under concurrent load, plus frozen `unitPriceAtBooking` and `totalPrice`.
- **My Bookings & Cancellation**: View personal bookings newest-first; cancel `CONFIRMED` bookings before the event starts, atomically returning seats.
- **Polished Responsive UI**: Dark/light mode, loading skeletons, empty/error states, keyboard-navigable booking modal with live total, and toast notifications.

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

## Tech Choices & Why

- **PostgreSQL + Prisma**: Real relational DB with `CHECK (seats_available >= 0)` and `UNIQUE (event_code)` constraints to enforce invariants at the storage layer.
- **Layered Architecture + DI**: Services depend on repository interfaces and an injected `Clock`, enabling fast unit tests with fakes alongside real-DB integration tests.
- **Integer Minor Units for Prices**: `ticketPrice`, `unitPriceAtBooking`, and `totalPrice` are stored as integer cents to avoid floating-point rounding errors.

## API Reference

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register a `USER` account (ignores any `role` in body) |
| `POST` | `/api/auth/login` | Public | Authenticate and receive `{ token, user }` |
| `GET` | `/api/events` | JWT | List upcoming events (`dateTime > now`), paginated |
| `GET` | `/api/events/search` | JWT | Filter upcoming events (`q`, `category`, `dateFrom`, `dateTo`, `minPrice`, `maxPrice`) |
| `POST` | `/api/events` | Admin | Create an event (normalizes `eventCode`) |
| `PUT` | `/api/events/:id` | Admin | Update an event |
| `DELETE` | `/api/events/:id` | Admin | Delete an event (`409 EVENT_HAS_BOOKINGS` if any booking history exists) |
| `POST` | `/api/events/:id/add-seats` | Admin | Increment `seatsAvailable` by positive integer `seats` |
| `POST` | `/api/events/:id/book` | JWT | Atomically book `{ tickets }` |
| `GET` | `/api/bookings/me` | JWT | List authenticated user's bookings, newest first |
| `POST` | `/api/bookings/:id/cancel` | JWT (Owner) | Cancel a `CONFIRMED` booking before event start |

### Error Response Format
```json
{
  "error": {
    "code": "SEATS_EXCEEDED",
    "message": "Not enough seats available"
  }
}
```

## Business-Rule Decisions

- **Public Registration**: `POST /api/auth/register` always creates a `USER` account. Local demo seeding (`backend/prisma/seed.ts`) is strictly disabled in `production` and never overwrites existing users' passwords or roles.
- **Deleting Events with Bookings**: `DELETE /api/events/:id` protects **all** booking history (`CONFIRMED` and `CANCELLED`) by returning `409 EVENT_HAS_BOOKINGS`.
- **Concurrency & Inventory Policy**:
  - `bookTicketsAtomic`, `cancelBookingAtomic`, `addSeats`, and explicit `seatsAvailable` updates acquire a PostgreSQL `SELECT ... FOR UPDATE` row lock on the `events` row and evaluate `Clock.now()` *inside* the transaction.
  - `cancelBookingAtomic` uses an atomic conditional `updateMany` (`WHERE id = ? AND status = 'CONFIRMED'`) so concurrent cancellations cannot restore seats twice.
  - Explicit `PUT /api/events/:id` inventory updates enforce `seatsAvailable + confirmedTickets <= 1,000,000` and support `expectedSeatsAvailable` optimistic conflict detection (`409 STALE_INVENTORY`).
  - `bookings.total_price` is stored as PostgreSQL `BIGINT` and safely converted to JS `number` (max `10^13 < Number.MAX_SAFE_INTEGER`).

## Local Setup

### Prerequisites
- Node.js 20+
- Docker & Docker Compose

### 1. Environment Variables
Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env` (adjust if needed).

### 2. Start Databases, Migrate & Seed Admin
```bash
npm ci
npm --prefix backend ci
npm --prefix frontend ci
npm run db:up
npm run migrate
npm run migrate:test
npm run seed
```

Generate a strong `JWT_SECRET` and insert it into `backend/.env` before starting the application:
```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

**Default Demo Admin Credentials** (from `.env.example` / `seed.ts`):
- Email: `admin@eventbook.local`
- Password: `AdminPassword123!`

### 3. Run Development Servers
```bash
npm run dev
```
- Backend: `http://localhost:4000`
- Frontend: `http://localhost:5173`

### 4. Run Tests & Coverage
```bash
npm test
npm run test:coverage
npm run lint
```

## Test Report Summary

- **Backend (`Jest + Supertest` against `db_test` Postgres + unit tests with fakes)**:
  - **10 test suites passed, 49 tests passed, 0 failed**
  - **Coverage**: 93.69% statements, 93.67% lines, 97.46% functions, 72.02% branches (services at 100%; global 90% branch threshold not met)
  - JUnit XML report: `docs/test-report/backend/junit.xml`
- **Frontend (`Vitest + React Testing Library + MSW`)**:
  - **2 test files passed, 7 tests passed, 0 failed**
  - **Coverage**: 86.51% statements/lines, 71.3% branches
  - Coverage report: `docs/test-report/frontend/index.html`

## Git Bundle Verification

To package and verify the repository with full commit history:
```bash
git bundle create event-booking.bundle --all
git bundle verify event-booking.bundle
```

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

> **[HUMAN REVIEW REQUIRED]**: Please confirm, edit, and expand this section with your own personal reflection before final submission.

- **Tools Used**:
  - **Antigravity (Gemini)**: Used for scaffolding, Red-Green-Refactor TDD implementation, PostgreSQL row-locking concurrency fixes, React/Tailwind UI, and Playwright E2E/screenshot automation.
  - **ChatGPT**: Used for independent technical evaluation, adversarial QA audits, defect identification, and hardening prompt creation.
- **How AI Was Used**:
  - Architecture, Prisma schema/migrations, layered Express API, and React 18 SPA.
  - Writing failing regression tests (RED) before implementing fixes (GREEN) across concurrency, BigInt overflow, stale transactional clock, and admin edit inventory protection.
  - Independent verification via Jest + Supertest against real PostgreSQL, Vitest + RTL + MSW, and Playwright E2E.
