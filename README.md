# SeatSync

A full-stack event ticketing platform. Users browse events, pick exact seats on a live seat map, pay through **Razorpay**, and get a QR-code e-ticket. The backend guarantees that **a seat can never be sold twice**, even when many people try to book it at the same moment.

![CI](https://github.com/KarthikProfessor/seatsync/actions/workflows/ci.yml/badge.svg)

![SeatSync home page](docs/home.png)

## Screenshots

### Choose your seats
Live seat map with an order summary. Seats taken by other users disappear within seconds.

![Seat selection](docs/seat-map.png)

### Checkout
Seats are held for 10 minutes while you pay, with a countdown. Without Razorpay keys, a built-in test checkout is shown.

![Checkout](docs/checkout.png)

### E-ticket
Issued only after the payment is verified on the server. The QR code is shown at the venue entrance.

![E-ticket](docs/ticket.png)

### My tickets and login

| My tickets | Login |
|---|---|
| ![My tickets](docs/my-bookings.png) | ![Login](docs/login.png) |

### Mobile

<p>
  <img src="docs/mobile-home.png" alt="Home on mobile" width="260">
  &nbsp;&nbsp;
  <img src="docs/mobile-seats.png" alt="Seat selection on mobile" width="260">
</p>

## Tech stack

| Layer    | Tech |
|----------|------|
| Frontend | React 19, React Router, Tailwind CSS 4, Vite, lucide icons |
| Backend  | Node.js, Express 5, MVC (routes → controllers → services) |
| Database | PostgreSQL 16 (transactions, row-level locks, advisory locks, SQL migrations) |
| Payments | Razorpay Orders API + Checkout, signature verification, webhooks, refunds |
| Auth     | JWT, bcrypt, role-based access (user / admin), rate-limited login |
| Quality  | 27 Jest + Supertest integration tests against a real Postgres, ESLint |
| DevOps   | Docker, Docker Compose, Nginx, GitHub Actions CI |

## How booking works

```
pick seats ──► POST /bookings ──► seats HELD for 10 min (status: pending)
                                    │
                    pay on Razorpay ┤
                                    ▼
      browser callback / webhook ──► signature verified ──► CONFIRMED ──► QR ticket
                                    │
                hold runs out ──────┴──► seats released; a late payment is refunded
```

### 1. No double-booking under concurrency
The naive approach ("check if the seat is free, then save") breaks when two requests both see the seat as free before either saves. SeatSync locks the seat rows inside a transaction (`SELECT ... FOR UPDATE`), so competing requests wait in line. Every one after the first sees the seat is taken and gets `409 Conflict`.

- **Deadlock-free.** Seats are always locked in ascending id order, and always before the booking row, so overlapping requests (A1–A3 vs A2–A4) can't wait on each other in a cycle.
- **All-or-nothing.** If one seat in the request is taken, nothing is booked.
- **Idempotent retries.** Each checkout sends an `Idempotency-Key`. A double-click or network retry returns the original booking instead of creating a second one.

### 2. Payments that can't lose money or seats
- Seats are **held for 10 minutes** while the user pays, with a countdown on the checkout page. Expired holds are released lazily: the next person to book the seat takes it over, so no cron job is needed.
- Payment is confirmed only after the **Razorpay signature** (`HMAC-SHA256(order_id|payment_id)`) is verified on the server. Forged callbacks are rejected.
- A **webhook** (`payment.captured`) confirms the booking even if the user closes the tab right after paying. Confirmation is idempotent, so the browser callback and the webhook can both arrive safely.
- If a payment arrives **after the hold expired** and someone else took the seat, the booking is marked expired and the money is **automatically refunded**. If nobody took the seat, the late payment is still honoured.
- Cancelling a paid booking releases the seats and triggers a refund.

### What the tests prove (`server/tests`)
- **50 users book the same seat at the same moment → exactly 1 succeeds.** With the `FOR UPDATE` lock removed, this test fails: 20 users "won" the same seat in one run.
- 30 users with overlapping, shuffled multi-seat requests → no deadlocks and no seat sold twice.
- 20 users racing for a seat whose hold just expired → exactly 1 winner.
- Forged signatures rejected, webhook idempotent, late payment refunded or honoured, refund on cancellation.

## Run it

### With Docker

```bash
docker compose up --build
```

Open http://localhost:8080, then load sample events and an admin account (`admin@seatsync.dev` / `admin12345`):

```bash
docker compose exec api node src/db/seed.js
```

### Locally

Needs Node 22+ and PostgreSQL.

```bash
createdb seatsync && createdb seatsync_test
cd server && cp .env.example .env && npm install && npm run seed && npm run dev
cd client && npm install && npm run dev     # http://localhost:5173
```

### Payments: test mode vs Razorpay

Without Razorpay keys the app uses a **built-in test checkout** (UPI / card form, plus a "simulate failure" option), so everything works out of the box.

To use real Razorpay checkout, sign up at razorpay.com, switch the dashboard to **Test Mode**, generate API keys and add them to `server/.env`:

```
RAZORPAY_KEY_ID=rzp_test_xxxxxxxx
RAZORPAY_KEY_SECRET=xxxxxxxx
RAZORPAY_WEBHOOK_SECRET=xxxxxxxx   # optional, for the webhook
```

For the webhook, point Razorpay at `https://<your-domain>/api/payments/webhook/razorpay` with the `payment.captured` event.

### Tests

```bash
cd server && npm test
```

## API

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/register` · `/api/auth/login` | – | Get a JWT |
| GET  | `/api/auth/me` | user | Current user |
| GET  | `/api/events?q=&category=&page=&limit=` | – | Search upcoming events with live availability |
| GET  | `/api/events/:id` | – | Event with full seat map |
| POST | `/api/events` | admin | Create event and generate its seat grid |
| POST | `/api/bookings` | user | Hold seats (`{ eventId, seatIds }`, optional `Idempotency-Key`) |
| POST | `/api/bookings/:id/payment-order` | user | Create (or reuse) the Razorpay order |
| POST | `/api/bookings/:id/verify-payment` | user | Verify signature and confirm the booking |
| GET  | `/api/bookings/me` · `/api/bookings/:id` | user | My bookings / one booking |
| POST | `/api/bookings/:id/cancel` | user | Cancel, release seats, refund if paid |
| POST | `/api/payments/webhook/razorpay` | signature | Razorpay webhook |

## Project structure

```
server/
  src/
    routes/        # endpoints + zod request schemas
    controllers/   # HTTP layer
    services/      # business logic & SQL (booking + payment lifecycle)
      payments/    # Razorpay provider + local test provider (same interface)
    middleware/    # auth, validation, error handling
    db/            # pool, transaction helper, migrations, seed
  tests/           # Jest + Supertest integration tests
client/            # React + Tailwind SPA, served by Nginx in Docker
.github/workflows/ # CI: lint, test against Postgres, build Docker images
```
