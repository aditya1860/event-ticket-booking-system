# Engineering Audit — Baseline Findings

Baseline Commit SHA: `a14d8a0c0970a433ade9e277b885e2ea0085be48`

## Critical (P0) Defects

1. **Concurrent Double Cancellation Race Condition (`prismaBookingRepository.ts`)**
   - **Severity**: P0
   - **Root Cause**: `cancelBookingAtomic()` reads the booking, increments `event.seatsAvailable`, and then updates `booking.status = 'CANCELLED'` without locking the booking row or using an atomic conditional `updateMany` (`WHERE id = ? AND status = 'CONFIRMED'`). Two concurrent requests can both read `CONFIRMED` and return seats twice.
   - **Planned Fix**: Lock the booking & event rows in a consistent order (`events` then `bookings` or `SELECT ... FOR UPDATE` + atomic `updateMany` on `status = 'CONFIRMED'`), verify `count === 1`, and only then increment `seatsAvailable`.

2. **Non-Atomic Decision Point in `bookTicketsAtomic()` (`prismaBookingRepository.ts`)**
   - **Severity**: P0
   - **Root Cause**: `tx.event.findUnique()` reads `dateTime` and `ticketPrice` without a row lock (`FOR UPDATE`) before `tx.event.updateMany()`. A concurrent admin update to `ticketPrice` or `dateTime` between the read and update can cause stale pricing or booking an event whose start time was moved into the past.
   - **Planned Fix**: Acquire `SELECT ... FOR UPDATE` on the `events` row inside the transaction so existence, `dateTime > now`, `ticketPrice`, and `seatsAvailable >= tickets` are evaluated atomically at the same transactional decision point.

3. **Insecure JWT Fallback Secrets & Missing Env Validation (`authService.ts`, `authMiddleware.ts`)**
   - **Severity**: P0
   - **Root Cause**: Both files fall back to `'dev-secret-change-me'` if `JWT_SECRET` is unset, and do not restrict `algorithms: ['HS256']`.
   - **Planned Fix**: Centralize validated environment config (`backend/src/config/env.ts`) that fails fast on missing/weak secrets, restricts JWT algorithm to `HS256`, limits request body size (`100kb`), and handles malformed JSON as 400 `INVALID_JSON`.

## High (P1) Defects

4. **Frontend Production Build Failure (`frontend/src/api/client.ts`)**
   - **Severity**: P1
   - **Root Cause**: Missing `frontend/src/vite-env.d.ts` (`/// <reference types="vite/client" />`) causes `tsc -b` to fail with `TS2339: Property 'env' does not exist on type 'ImportMeta'`.
   - **Planned Fix**: Add `frontend/src/vite-env.d.ts`.

5. **Event Deletion Policy Mismatch (`eventService.ts` vs `schema.prisma`)**
   - **Severity**: P1
   - **Root Cause**: `EventService.deleteEvent` only checks `CONFIRMED` bookings, whereas `schema.prisma` has `onDelete: Restrict` for *all* bookings (including `CANCELLED`), causing a 500 `P2003` foreign-key error when deleting an event with cancelled bookings.
   - **Planned Fix**: Protect all events with any booking history (`CONFIRMED` or `CANCELLED`) with `409 EVENT_HAS_BOOKINGS`, and map `P2003` to `409`.

6. **Frontend Pagination, End-Date Filter, and Stale Search Responses (`DashboardPage.tsx`, `AdminPage.tsx`)**
   - **Severity**: P1
   - **Root Cause**: Frontend ignores `pagination` metadata, converts `dateTo` to midnight UTC (excluding events later that day), and lacks `AbortController` / request sequencing for rapid filter changes.
   - **Planned Fix**: Add pagination controls, exclusive next-day `dateTo` boundary, and `AbortController` for search requests.

7. **Backend Branch Coverage Below 90% Threshold**
   - **Severity**: P1
   - **Root Cause**: Global branch coverage is `66.33%` (threshold `90%`).
   - **Planned Fix**: Expand unit & integration tests across all error paths, authz matrix, and edge cases.
