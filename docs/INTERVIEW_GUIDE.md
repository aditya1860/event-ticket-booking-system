# Interview Defense Guide — EventBook

## 1. Architecture & Request Lifecycle
- **Layered Backend**: `routes` → `controllers` (HTTP + Zod validation) → `services` (framework-free business rules, DI via interfaces, injected `Clock`) → `repositories` (Prisma ORM + PostgreSQL).
- **Central Error Handling**: `backend/src/middleware/errorHandler.ts` maps typed `AppError` subclasses (`ValidationError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`), `ZodError`, and `SyntaxError` (malformed JSON) to `{ error: { code, message, details? } }`.

## 2. Exact File & Method Map
- **Registration & Login**: `backend/src/services/authService.ts` (`register`, `login`)
- **JWT & Role Guard**: `backend/src/middleware/authMiddleware.ts` (`authenticate`, `requireRole`)
- **Env Validation**: `backend/src/config/env.ts` (`validateEnv`, `getEnv`)
- **Event CRUD & Search**: `backend/src/services/eventService.ts` (`createEvent`, `updateEvent`, `deleteEvent`, `addSeats`, `listUpcoming`, `searchEvents`)
- **Atomic Booking & Cancellation**: `backend/src/repositories/prismaBookingRepository.ts` (`bookTicketsAtomic`, `cancelBookingAtomic`)

## 3. Concurrency & PostgreSQL Locking Strategy
- **Why transactions alone aren't enough**: Under PostgreSQL's default `READ COMMITTED` isolation, two concurrent transactions can both `SELECT` `status = 'CONFIRMED'` before either `UPDATE` commits, causing double seat restoration.
- **Our Fix**:
  - `bookTicketsAtomic` acquires `SELECT ... FOR UPDATE` on the `events` row so existence, `dateTime > now`, `ticketPrice`, and `seatsAvailable >= tickets` are evaluated atomically at a single decision point.
  - `cancelBookingAtomic` acquires `SELECT ... FOR UPDATE` on `events` first (matching lock order `events -> bookings` to prevent deadlocks), then executes an atomic conditional `updateMany` (`WHERE id = ? AND status = 'CONFIRMED'`). Only the single transaction with `count === 1` restores `seatsAvailable`.

## 4. Five-Minute Demo Plan
1. **Start & Seed (30s)**: Show `docker compose up -d`, `npm run migrate`, `npm run seed`.
2. **Discovery & Search (60s)**: Log in as user, filter by category/text/date, show sold-out disabled button.
3. **Booking & My Bookings (60s)**: Open booking modal, adjust stepper, confirm booking, view frozen total in My Bookings, cancel booking and show seats restored.
4. **Admin Panel (60s)**: Log in as admin, create event, add seats, attempt delete on event with bookings (409).
5. **Tests & Concurrency (90s)**: Run `npm run verify` and highlight `concurrency.test.ts` (20 parallel cancellations, 20 parallel bookings).

## 5. 30+ Likely Interview Questions & Grounded Answers
1. **Why store `ticketPrice` as integer cents?** Avoids IEEE-754 floating-point rounding errors.
2. **Why inject `Clock`?** Makes time-dependent rules (`dateTime <= now`) deterministic in tests without `sleep` or mocking globals.
3. **How do you prevent privilege escalation on register?** `AuthService.register` hardcodes `role: 'USER'` and ignores any `role` field in `req.body`.
4. **How do you prevent bcrypt 72-byte truncation?** `authController.ts` validates `Buffer.byteLength(val, 'utf8') <= 72`.
5. **Why `HS256` explicitly in `jwt.verify`?** Prevents algorithm-confusion attacks (`alg: none` or `RS256` downgrade).
6. **How do you handle `eventCode` uniqueness under race conditions?** Service normalizes (`trim().toUpperCase()`) and checks, plus DB `UNIQUE` constraint (`P2002`) is mapped to `409 EVENT_CODE_EXISTS`.
7. **Why block deleting events with cancelled bookings?** `schema.prisma` uses `onDelete: Restrict` to preserve financial/booking audit history; `PrismaEventRepository.delete` also maps `P2003` to `409 EVENT_HAS_BOOKINGS`.
8. **How do you prevent stale search responses in React?** `DashboardPage.tsx` uses `AbortController` in `useEffect` cleanup to cancel in-flight requests when filters change.
9. **How did you fix the `dateTo` filter bug?** `DashboardPage.tsx` appends `T23:59:59.999` so events later on the selected end date are included.
10. **What is Red-Green-Refactor?** Write a failing test first (RED), write minimal code to pass (GREEN), clean up while keeping tests green (REFACTOR).
11. **Why test against real Postgres (`db_test`) instead of SQLite/in-memory?** Row locks (`FOR UPDATE`), `CHECK` constraints, and `P2002`/`P2003` error codes behave differently in Postgres.
12. **How do you prevent deadlocks between booking and cancellation?** Both `bookTicketsAtomic` and `cancelBookingAtomic` lock `events` before touching `bookings`.
13. **What happens if a booking fails after validation?** Inside `$transaction`, any thrown `AppError` rolls back the entire transaction—`seatsAvailable` is never decremented.
14. **Why `limit: '100kb'` on `express.json`?** Protects against oversized JSON payload DoS attacks.
15. **How is malformed JSON handled?** `errorHandler.ts` catches `SyntaxError` with `'body' in err` and returns `400 INVALID_JSON`.
16. **How does the frontend handle 401?** `apiFetch` invokes `registerUnauthorizedHandler(logout)` to clear `sessionStorage` and redirect to `/login`.
17. **Where is the JWT stored on the frontend?** In-memory variable + `sessionStorage` (cleared on tab close/logout).
18. **Why define `GET /events/search` before `GET /events/:id`?** Prevents Express from matching `"search"` as an `:id` parameter.
19. **What DB constraints back up your validation?** `events_seats_available_non_negative` (`>= 0`) and `bookings_tickets_positive` (`>= 1`).
20. **How do you test services without a database?** Services depend on `IUserRepository`, `IEventRepository`, `IBookingRepository`, and `Clock` interfaces, tested with in-memory fakes in `tests/unit/services.test.ts`.
21. **How is pagination implemented?** Backend returns `{ events, pagination: { page, limit, total, totalPages } }` with stable `[{ dateTime: 'asc' }, { id: 'asc' }]` ordering; `DashboardPage` renders Previous/Next controls and resets to page 1 on filter change.
22. **What happens if an event's price changes after booking?** `Booking` stores `unitPriceAtBooking` and `totalPrice` at booking time, so historical bookings are unaffected.
23. **Why `npm ci` in CI?** Installs exact versions from `package-lock.json` reproducibly.
24. **How are admin accounts created?** Idempotent `backend/prisma/seed.ts` reading `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` from env vars.
25. **What is the max ticket price and seat limit?** `MAX_TICKET_PRICE = 10_000_000` ($100,000) and `MAX_SEATS = 1_000_000` to prevent integer overflow.
26. **How do you prevent double-click booking in the UI?** `BookingModal` disables the Confirm button while `submitting` is true.
27. **How is accessibility handled?** Semantic `<main>`, `<header>`, `<nav>`, `<article>`, `aria-modal`, `Escape` key handler, `role="alert"`, `role="status"`, and visible `focus:ring-2`.
28. **What are the known limitations?** Playwright browser E2E tests and live screenshots were not executed in this environment; `prompts/` requires manual export by the candidate.
29. **How would you scale this further?** Add read replicas for `GET /api/events/search`, Redis rate-limiting store for multi-instance deployments, and idempotency keys on `POST /book`.
30. **How do you verify the repository bundle?** `git bundle create event-booking.bundle --all && git bundle verify event-booking.bundle`.
