
# EventBook — Full-Stack Event Ticket Booking System

EventBook is a full-stack event ticket booking application developed specifically for the Incubyte software engineering assessment.

The platform enables users to discover upcoming events, reserve tickets, manage bookings, and cancel reservations, while providing administrators with tools to manage events and ticket inventory.

Built using **Node.js, TypeScript, Express, PostgreSQL, Prisma, React 18, Vite, and Tailwind CSS**, the project follows an iterative **Red-Green-Refactor TDD approach**, emphasizing correctness, maintainability, security, and database consistency.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS |
| Backend | Node.js, TypeScript, Express.js |
| Database | PostgreSQL 16 |
| ORM | Prisma |
| Authentication | JWT, bcryptjs |
| Validation | Zod |
| Backend Testing | Jest, Supertest |
| Frontend Testing | Vitest, React Testing Library, MSW |
| Browser Testing | Playwright |
| Infrastructure | Docker, Docker Compose |
| Version Control | Git, GitHub |

## Features

### User Features

- Secure user registration and login.
- JWT-based authentication.
- Browse paginated upcoming events.
- Search events by name and venue.
- Filter events by category, date range, and price.
- Book multiple tickets with real-time price calculation.
- View personal booking history.
- Cancel eligible bookings.
- Automatic inventory restoration after cancellation.
- Responsive interface with dark and light modes.

### Administrator Features

- Create, update, and delete events.
- Manage event pricing and inventory.
- Add additional seats.
- Prevent duplicate event codes.
- Protect events containing booking history.
- Detect stale inventory updates.
- Role-based access control for administrative operations.

### Reliability and Security

- Transactional ticket booking.
- PostgreSQL row-level locking.
- Protection against concurrent overselling.
- Atomic cancellation and inventory restoration.
- Historical booking price preservation.
- Password hashing and authentication rate limiting.
- Runtime input validation.
- Database-level integrity constraints.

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

The application follows a layered architecture that separates HTTP handling, business logic, and database access.

- **Controllers:** Handle HTTP requests, input validation, and responses.
- **Services:** Implement business rules and application logic.
- **Repositories:** Encapsulate persistence and database operations.
- **Middleware:** Handles authentication, authorization, and centralized errors.
- **Database:** Enforces relational integrity and important business invariants.

Repository interfaces and dependency injection allow business logic to be tested independently of database implementations.

## Technical Decisions

### PostgreSQL and Prisma

PostgreSQL provides relational integrity, transactions, row-level locking, and database constraints required for reliable inventory management.

Prisma provides typed database access, schema management, and reproducible migrations.

Database constraints include:

- `CHECK (seats_available >= 0)`
- `UNIQUE (event_code)`

### Layered Architecture and Dependency Injection

Services depend on repository interfaces rather than concrete implementations.

An injected `Clock` abstraction enables deterministic testing of time-dependent booking and cancellation behavior.

### Integer-Based Monetary Values

Ticket prices and booking totals are stored using integer minor units to avoid floating-point rounding errors.

Booking totals use PostgreSQL `BIGINT` to prevent 32-bit integer overflow.

### Concurrency Control

Ticket booking and inventory updates use PostgreSQL transactions and row-level locks to protect shared inventory against concurrent modifications.

## API Reference

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | API responsiveness check |
| `POST` | `/api/auth/register` | Public | Register a USER account |
| `POST` | `/api/auth/login` | Public | Authenticate and receive JWT |
| `GET` | `/api/events` | JWT | List paginated upcoming events |
| `GET` | `/api/events/search` | JWT | Search and filter upcoming events |
| `POST` | `/api/events` | Admin | Create an event |
| `PUT` | `/api/events/:id` | Admin | Update event details |
| `DELETE` | `/api/events/:id` | Admin | Delete an eligible event |
| `POST` | `/api/events/:id/add-seats` | Admin | Add available seats |
| `POST` | `/api/events/:id/book` | JWT | Atomically book tickets |
| `GET` | `/api/bookings/me` | JWT | Retrieve personal bookings |
| `POST` | `/api/bookings/:id/cancel` | JWT (Owner) | Cancel an eligible booking |

### Authentication Header

Protected endpoints require:

```http
Authorization: Bearer <token>
```

### Search Parameters

| Parameter | Description |
| --- | --- |
| `q` | Search event name or venue |
| `category` | Filter by event category |
| `dateFrom` | Minimum event date |
| `dateTo` | Maximum event date |
| `minPrice` | Minimum ticket price |
| `maxPrice` | Maximum ticket price |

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

### Registration and Authorization

Public registration always creates a `USER` account, regardless of any role supplied in the request body.

Administrator-only operations are protected through role-based authorization.

Local demonstration seeding is disabled in production and does not overwrite existing users' passwords or roles.

### Event Management

- Event codes are normalized and unique.
- Ticket inventory cannot become negative.
- Events with any booking history cannot be deleted.
- Both confirmed and cancelled bookings are protected.

Attempts to delete an event containing booking history return:

```text
409 EVENT_HAS_BOOKINGS
```

### Atomic Ticket Booking

Booking requires a positive integer ticket quantity, an upcoming event, and sufficient available inventory.

The booking operation executes within a database transaction and uses a conditional inventory decrement.

```text
seatsAvailable >= tickets
```

The booking transaction also preserves:

- `unitPriceAtBooking`
- `totalPrice`

Future event price changes do not modify existing booking totals.

### Cancellation

A booking can only be cancelled when:

- The authenticated user owns the booking.
- The booking status is `CONFIRMED`.
- The event has not started.

Cancellation uses a conditional status transition and transactional inventory restoration, preventing duplicate seat restoration.

### Concurrency and Inventory Protection

The following operations acquire PostgreSQL row-level locks on the corresponding event:

- `bookTicketsAtomic`
- `cancelBookingAtomic`
- `addSeats`
- Explicit inventory updates

```sql
SELECT ... FOR UPDATE
```

Time-sensitive decisions evaluate the current time inside the transaction after acquiring the relevant lock.

Cancellation uses an atomic conditional update:

```sql
WHERE id = ? AND status = 'CONFIRMED'
```

Explicit inventory updates enforce:

```text
seatsAvailable + confirmedTickets <= 1,000,000
```

Optimistic conflict detection through `expectedSeatsAvailable` prevents stale administrative updates from overwriting newer inventory values.

Conflicting inventory updates return:

```text
409 STALE_INVENTORY
```

Booking totals are stored as PostgreSQL `BIGINT` and safely converted to JavaScript numbers within the application's supported monetary limits.

## Project Structure

```text
event-ticket-booking-system/
├── backend/
│   ├── prisma/
│   ├── src/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── repositories/
│   │   ├── routes/
│   │   ├── services/
│   │   └── utils/
│   └── tests/
├── frontend/
│   └── src/
├── docs/
│   ├── screenshots/
│   └── test-report/
├── e2e/
├── prompts/
├── .github/
│   └── workflows/
├── docker-compose.yml
├── package.json
└── README.md
```

## Local Setup

### Prerequisites

Ensure the following are installed:

- Node.js 20 or later
- npm
- Git
- Docker and Docker Compose

### 1. Clone the Repository

```bash
git clone https://github.com/aditya1860/event-ticket-booking-system.git
cd event-ticket-booking-system
```

All subsequent commands should be executed from the project root unless otherwise specified.

### 2. Configure Environment Variables

Copy the provided environment templates if the corresponding environment files do not already exist.

**Windows Command Prompt:**

```cmd
if not exist backend\.env copy backend\.env.example backend\.env
if not exist frontend\.env copy frontend\.env.example frontend\.env
```

**Linux, macOS, or Git Bash:**

```bash
[ -f backend/.env ] || cp backend/.env.example backend/.env
[ -f frontend/.env ] || cp frontend/.env.example frontend/.env
```

Generate a strong JWT secret:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Replace the `JWT_SECRET` placeholder inside `backend/.env` with the generated value.

Environment files containing actual secrets must not be committed.

### 3. Install Dependencies

```bash
npm ci
npm --prefix backend ci
npm --prefix frontend ci
```

### 4. Start PostgreSQL Databases

Start Docker Desktop or the Docker engine, then execute:

```bash
npm run db:up
```

Verify that both database containers are healthy:

```bash
docker compose ps
```

| Database | Port | Purpose |
| --- | --- | --- |
| `event_booking` | 5432 | Development |
| `event_booking_test` | 5433 | Automated integration testing |

Separate databases prevent automated tests from interfering with application development data.

### 5. Generate Prisma Client

```bash
npm --prefix backend exec -- prisma generate
```

### 6. Apply Database Migrations

```bash
npm run migrate
npm run migrate:test
```

The test database migration command must be executed from the project root.

### 7. Seed Demonstration Data

```bash
npm run seed
```

The seed script creates a demonstration administrator and sample upcoming events.

### Default Demo Admin Credentials

| Field | Value |
| --- | --- |
| Email | `admin@eventbook.local` |
| Password | `AdminPassword123!` |

These credentials are intended exclusively for local demonstration.

Existing administrator credentials are not overwritten during subsequent seeding.

### 8. Start the Application

```bash
npm run dev
```

The frontend and backend development servers start concurrently.

| Service | URL |
| --- | --- |
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:4000 |
| Health Endpoint | http://localhost:4000/api/health |

Open **http://localhost:5173** to access EventBook.

The backend is a REST API and does not serve a webpage at `/`. Accessing port 4000 directly may therefore display `Cannot GET /`.

The API health endpoint confirms API responsiveness.

## Testing and Verification

The project includes unit tests, real PostgreSQL integration tests, frontend component tests, and browser-based verification.

### Complete Verification

```bash
npm run verify
```

This command executes:

1. Backend and frontend lint checks.
2. TypeScript and production builds.
3. Backend automated tests.
4. Frontend automated tests.

### Backend Tests

```bash
npm --prefix backend test
```

### Frontend Tests

```bash
npm --prefix frontend test
```

### All Automated Tests

```bash
npm test
```

### Coverage Reports

Run backend and frontend coverage independently:

```bash
npm --prefix backend run test:coverage
npm --prefix frontend run test:coverage
```

The combined coverage command may stop before running frontend coverage if the backend coverage threshold fails.

### Lint Checks

```bash
npm run lint
```

### Production Build

```bash
npm run build
```

### End-to-End Browser Testing

Stop any running development servers before executing browser verification. Keep PostgreSQL running.

Install the Chromium browser:

```bash
npx playwright install chromium
```

Run browser verification:

```bash
npm run test:e2e
```

Playwright starts the required application servers, exercises application workflows, and generates screenshots.

Browser verification uses local demonstration data and regenerates files inside `docs/screenshots/`.

## Test Report Summary

The following results are recorded in the existing verification reports.

| Test Suite | Suites / Files | Passed | Failed |
| --- | ---: | ---: | ---: |
| Backend | 10 | 49 | 0 |
| Frontend | 2 | 7 | 0 |
| **Total** | **12** | **56** | **0** |

### Code Coverage

| Metric | Backend | Frontend |
| --- | ---: | ---: |
| Statements | 93.69% | 86.51% |
| Lines | 93.67% | 86.51% |
| Functions | 97.46% | — |
| Branches | 72.02% | 71.30% |

### Test Artifacts

- [Backend JUnit Report](docs/test-report/backend/junit.xml)
- [Frontend Coverage Report](docs/test-report/frontend/index.html)
- [Application Screenshots](docs/screenshots/)

### Testing Methodology

The development workflow uses Red-Green-Refactor:

1. **Red:** Introduce a failing test for the expected behavior.
2. **Green:** Implement the functionality required to satisfy the test.
3. **Refactor:** Improve code quality while preserving tested behavior.

The test suite addresses authentication, authorization, input validation, event management, booking, cancellation, inventory consistency, concurrency, and historical pricing.

## Manual Verification Guide

The following scenarios can be used to evaluate the application independently.

### User Workflow

1. Register a new account.
2. Log in with valid credentials.
3. Browse and filter upcoming events.
4. Book two available tickets.
5. Verify the available inventory decreases.
6. Open My Bookings and inspect the booking total.
7. Cancel the booking.
8. Verify the seats are restored.
9. Attempt a repeated cancellation.
10. Verify sold-out events cannot be booked.

### Administrator Workflow

1. Log in using the demonstration administrator account.
2. Create an event.
3. Edit event details and pricing.
4. Add available seats.
5. Verify updated inventory.
6. Delete an event without booking history.
7. Verify deletion is rejected when booking history exists.

## Known Limitations

- The recorded backend branch coverage is 72.02%, below the configured global 90% threshold. All 49 recorded backend tests pass, but the backend coverage gate does not pass.
- Dependency installation has reported npm audit findings. Production dependency exposure requires further review.
- Demonstration credentials and database configuration are intended for local development, not production deployment.

Production dependency audits can be inspected using:

```bash
npm --prefix backend audit --omit=dev
npm --prefix frontend audit --omit=dev
```

These limitations are documented to distinguish implemented functionality, recorded test results, and remaining engineering improvements.

## Git Bundle Verification

The repository can be packaged with its complete Git history using:

```bash
git bundle create ../Aditya-Joshi.bundle --all
git bundle verify ../Aditya-Joshi.bundle
```

Generate the final bundle after committing all required submission deliverables.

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

### Development Approach

EventBook was developed specifically for this assessment through an iterative AI-assisted software engineering workflow.

The development process involved requirement analysis, architecture evaluation, implementation, regression testing, debugging, technical review, and documentation.

AI assistance was used in both implementation and evaluation.

### AI Tools Used

| Tool | Purpose |
| --- | --- |
| Antigravity (Gemini) | Implementation assistance, project scaffolding, refactoring, automated testing, debugging, and browser verification |
| ChatGPT | Requirement analysis, architecture review, technical guidance, defect identification, testing strategies, documentation review, and conceptual learning |

### How AI Assisted the Project

AI assistance contributed to:

- Evaluating architectural approaches and database design.
- Implementing backend and frontend functionality.
- Understanding transaction boundaries and concurrency control.
- Identifying edge cases in booking and cancellation.
- Improving authentication and authorization.
- Developing regression tests and reviewing verification results.
- Improving code maintainability and technical documentation.

### Reflection on AI-Assisted Development

AI assistance accelerated development and helped identify issues beyond the initial functional requirements.

An important engineering lesson from the development process is that passing tests alone does not establish correctness. A reliable application must also preserve business invariants, handle invalid inputs, enforce authorization boundaries, and remain consistent during concurrent operations.

The iterative development and review process emphasized the importance of database transactions, separation of concerns, dependency injection, meaningful regression tests, and reproducible verification.

AI-generated implementations and recommendations require careful evaluation against the original requirements. Understanding the implementation, its design trade-offs, and its limitations remains an essential part of project ownership.

### AI Conversation Records

The original development and review conversation records belong in the following directory:

[AI Conversation History](prompts/README.md)

The supplementary technical learning and review conversation is available here:

[ChatGPT Technical Learning Conversation](https://chatgpt.com/share/6b1be39c-79b4-83ec-80a6-1d37a355df34)

All required original AI conversation records must be included before final submission.

### Git Contributor Attribution

AI-assisted commits include co-author attribution.

An email placeholder used in earlier commits (`AI@users.noreply.github.com`) appears to have been associated with an unrelated GitHub account (`ai`).

The intended attribution was to AI assistance, not to the individual associated with that GitHub account.

The original development history has been preserved for transparency.

## Future Improvements

Potential extensions include:

- Increased branch coverage.
- Production dependency security review.
- Payment gateway integration.
- Email-based booking confirmations.
- Distributed rate limiting.
- Additional load and performance testing.
- Production deployment and observability.

## Author

**Aditya Joshi**

B.Tech — Computer Science and Engineering

VIT Bhopal University

GitHub: [aditya1860](https://github.com/aditya1860)

---

Developed for the Incubyte Software Engineering Assessment.
