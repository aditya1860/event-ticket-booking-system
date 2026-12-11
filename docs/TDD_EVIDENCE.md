# TDD Evidence Log

This document records genuine Red-Green-Refactor test outputs for every defect fix and feature enhancement.

## P0.1: Concurrent Double Cancellation & Atomic Booking
- **RED (`56f64a9`)**: `npm --prefix backend test -- tests/integration/concurrency.test.ts` failed on 10 concurrent cancel requests (`Expected length: 1, Received length: 2`) and 20 concurrent cancel requests (`Expected length: 1, Received length: 17`).
- **GREEN**: `npm --prefix backend test -- tests/integration/concurrency.test.ts` passed all 6 tests (2, 10, 20 concurrent cancellations, concurrent different bookings, exact start time, full inventory booking).

## P0.2: Security & Env Validation
- **RED (`55e0ba7`)**: `npm --prefix backend test -- tests/integration/security.test.ts` failed (`Cannot find module '../../src/config/env'`).
- **GREEN**: `npm --prefix backend test -- tests/integration/security.test.ts` passed all 5 tests (malformed JSON 400, expired JWT 401, missing claims 401, 72-byte password limit, `validateEnv` checks).

## P1.1: Event Deletion Policy & Numeric Validation
- **RED (`60483e8`)**: `npm --prefix backend test -- tests/integration/validation_and_deletion.test.ts` failed (500 on cancelled-booking deletion, 201 on oversized price).
- **GREEN**: `npm --prefix backend test -- tests/integration/validation_and_deletion.test.ts` passed all 3 tests.
