# EventBook — Full-Stack Event Ticket Booking System

A full-stack Event Ticket Booking System built with **Node.js + TypeScript + Express + PostgreSQL (Prisma)** on the backend and **React 18 + TypeScript + Vite + Tailwind CSS** on the frontend, developed following **strict Red-Green-Refactor TDD**.

## Features

- **Authentication & Authorization**: JWT-based auth (`USER` / `ADMIN`), `bcrypt` password hashing, rate-limited auth routes, and role-based access control.
- **Event Management (Admin)**: Create, update, delete (blocked if confirmed bookings exist), and add seats to events. Normalized unique `eventCode`.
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
| `DELETE` | `/api/events/:id` | Admin | Delete an event (`409 EVENT_HAS_BOOKINGS` if confirmed bookings exist) |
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

- **Public Registration**: `POST /api/auth/register` always creates a `USER` account. Admins are provisioned via the idempotent seed script (`backend/prisma/seed.ts`) using environment variables.
- **Deleting Events with Bookings**: `DELETE /api/events/:id` returns `409 EVENT_HAS_BOOKINGS` if any `CONFIRMED` bookings exist, preserving ticket history.

## Local Setup

### Prerequisites
- Node.js 20+
- Docker & Docker Compose

### 1. Environment Variables
Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env` (adjust if needed).

### 2. Start Databases, Migrate & Seed Admin
```bash
npm install
npm --prefix backend install
npm --prefix frontend install
npm run db:up
npm run migrate
npm run seed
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
  - **5 test suites passed, 27 tests passed, 0 failed**
  - **Coverage**: 93.62% statements, 93.62% lines, 96.96% functions, 66.33% branches (services at 100% statements/lines, 94.87% branches)
  - JUnit XML report: `docs/test-report/backend/junit.xml`
- **Frontend (`Vitest + React Testing Library + MSW`)**:
  - **1 test file passed, 2 tests passed, 0 failed**
  - Coverage report: `docs/test-report/frontend/`

## Git Bundle Verification

To package and verify the repository with full commit history:
```bash
git bundle create event-booking.bundle --all
git bundle verify event-booking.bundle
```

## My AI Usage

> **[HUMAN REVIEW REQUIRED]**: Please confirm, edit, and expand this section with your own observations before final submission.

- **Tools Used**: Antigravity (Gemini)
- **How AI Was Used**:
  - Scaffolding root/backend/frontend configuration, Docker Compose, and Prisma schema.
  - Writing Red-Green-Refactor TDD commits across Auth, Events, Bookings, and Frontend SPA.
  - Debugging ESLint non-null assertion rules and Jest coverage gaps.
- **Candid Reflection**:
  - AI accelerated boilerplate and test-suite creation, but required careful verification of database connectivity, ESLint strictness, and branch coverage thresholds.
