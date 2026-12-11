# Requirements Traceability Matrix

Baseline Commit SHA: `a14d8a0c0970a433ade9e277b885e2ea0085be48`

| Requirement | Implementation File(s) | Test File(s) | Baseline Result | Remaining Issues / Planned Fixes |
| --- | --- | --- | --- | --- |
| Auth: `POST /api/auth/register` (USER only, min 8 char password) | `backend/src/services/authService.ts`, `backend/src/controllers/authController.ts` | `backend/tests/integration/auth.register.test.ts` | PASS | Add bcrypt 72-byte limit check |
| Auth: `POST /api/auth/login` (`{ token, user }`) | `backend/src/services/authService.ts` | `backend/tests/integration/auth.login.test.ts` | PASS | Remove insecure JWT fallback secret; restrict algorithm |
| Events: Admin CRUD & `add-seats` | `backend/src/services/eventService.ts`, `backend/src/repositories/prismaEventRepository.ts` | `backend/tests/integration/events.test.ts` | PASS | Consistent deletion policy (no bookings vs cancelled bookings), concurrent delete/book safety |
| Events: `GET /api/events` & `GET /api/events/search` | `backend/src/services/eventService.ts`, `backend/src/routes/eventRoutes.ts` | `backend/tests/integration/events.test.ts` | PASS | Add stable tie-breaker ordering (`dateTime asc, id asc`) |
| Bookings: `POST /api/events/:id/book` (atomic, frozen price, Clock) | `backend/src/repositories/prismaBookingRepository.ts`, `backend/src/services/bookingService.ts` | `backend/tests/integration/bookings.test.ts` | PASS | Lock event row (`FOR UPDATE`) so price/dateTime/seats are read atomically at decision point |
| Bookings: `GET /api/bookings/me` | `backend/src/repositories/prismaBookingRepository.ts` | `backend/tests/integration/bookings.test.ts` | PASS | None |
| Bookings: `POST /api/bookings/:id/cancel` | `backend/src/repositories/prismaBookingRepository.ts` | `backend/tests/integration/bookings.test.ts` | PASS (sequential) | **P0**: Concurrent double cancellation race condition |
| Frontend: Auth, Dashboard, Search, Booking Modal, My Bookings, Admin | `frontend/src/pages/*.tsx`, `frontend/src/components/*.tsx` | `frontend/src/test/App.test.tsx` | PASS (2 tests) | **P1**: `tsc -b` fails on `ImportMeta.env`; missing pagination UI; end-date filter bug; stale search responses; low test coverage |
| E2E & Screenshots | — | — | NOT RUN | **P1**: Add Playwright E2E suite & capture real screenshots |
| CI & Reproducibility | `package.json`, `docker-compose.yml` | — | PARTIAL | Add `npm run verify`, `db:wait`, sample seed events, GitHub Actions CI |
