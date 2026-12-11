# Stagepass — Event Ticket Booking System

A full-stack, microservices-based Event Ticket Booking System built with **Node.js, Express, PostgreSQL (NeonDB), Upstash Redis, React, Tailwind CSS, and Framer Motion**, developed using **Test-Driven Development (Red → Green → Refactor)** and automated via **GitHub Actions CI/CD**.

---

## System Architecture

> **[Architecture Diagram Placeholder]**
> _Add your system architecture image here (for example: `![Architecture Diagram](./docs/architecture.png)`)._

```
React Frontend (Vite :5173)
        │  /api/*
        ▼
APIGateway (:3000)
  ├── /api/auth/*      ──▶ AuthService (:2000)         ──▶ PostgreSQL (users)
  ├── /api/events/*    ──▶ BookingService (:2001)      ──▶ PostgreSQL (events, bookings, outbox) + Upstash Redis (locks)
  └── /api/bookings/*  ──▶ BookingService (:2001)
                                   │
                           Outbox Publisher (every 5s)
                                   ▼
                        Upstash Redis Queue (notifications:queue)
                                   │
                                   ▼
                        NotificationService (:2002)    ──▶ Ethereal SMTP (Nodemailer)
```

---

## Services & Data Models

### 1. APIGateway (`APIGateway/` — Port `3000`)
Single entry point for the frontend and API clients using `http-proxy-middleware`.
- Routes `/api/auth/*` → `AuthService` (`2000`)
- Routes `/api/events/*` and `/api/bookings/*` → `BookingService` (`2001`)
- Preserves HTTP methods, query parameters, JSON bodies, `Authorization`, and `Idempotency-Key` headers
- Returns `502 Bad Gateway` when an upstream service is unreachable, and `404` for unknown routes
- Exposes `GET /health` and `GET /health/services` (aggregates health across all 3 backend services)

### 2. AuthService (`AuthService/` — Port `2000`)
Handles user/admin registration, login, password hashing (`bcryptjs`), and JWT issuance (`jsonwebtoken`).
- **Roles:** `user` (default) and `admin` (requires `key: "admin"` during registration; wrong key returns `403`)
- **Endpoints:**
  - `POST /api/auth/register` — Register user or admin (`name`, `email`, `password`, optional `key`)
  - `POST /api/auth/login` — Authenticate and receive JWT
  - `GET /api/auth/me` — Protected profile lookup
  - `GET /health` — Service health check
- **Model (`users` table):**
  | Column | Type | Notes |
  | --- | --- | --- |
  | `id` | `SERIAL PRIMARY KEY` | User ID |
  | `name` | `VARCHAR(255)` | Full name |
  | `email` | `VARCHAR(255) UNIQUE` | Normalized lowercase email |
  | `password_hash` | `TEXT` | Bcrypt hash |
  | `role` | `VARCHAR(20)` | `'user'` or `'admin'` |
  | `created_at` | `TIMESTAMPTZ` | Creation timestamp |

### 3. BookingService (`BookingService/` — Port `2001`)
Manages events, seat inventory, concurrent ticket bookings, cancellations, and the Outbox Publisher.
- **Event Endpoints (JWT protected):**
  - `POST /api/events` _(Admin only)_ — Create event
  - `GET /api/events` — List upcoming events
  - `GET /api/events/search` — Filter by `name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice`
  - `PUT /api/events/:id` _(Admin only)_ — Update event details
  - `DELETE /api/events/:id` _(Admin only)_ — Delete event
  - `POST /api/events/:id/add-seats` _(Admin only)_ — Increase `total_seats` and `available_seats`
- **Booking Endpoints (JWT protected):**
  - `POST /api/events/:id/book` — Book `{ tickets }` with Redis lock, idempotency, PG transaction, and outbox insert
  - `GET /api/bookings/me` — View logged-in user's bookings
  - `POST /api/bookings/:id/cancel` — Cancel own booking, restore seats, and emit outbox event
- **Models (`events`, `bookings`, `outbox` tables):**
  - **`events`:** `id`, `event_code`, `name`, `venue`, `category`, `event_date`, `ticket_price`, `total_seats`, `available_seats`, `created_at`, `updated_at`
  - **`bookings`:** `id`, `user_id`, `event_id`, `tickets`, `ticket_price`, `total_price`, `status` (`CONFIRMED` / `CANCELLED`), `idempotency_key`, `request_hash`, `created_at`, `cancelled_at`
  - **`outbox`:** `id`, `aggregate_type`, `aggregate_id`, `event_type`, `payload` (`JSONB`), `status` (`PENDING` / `PROCESSED` / `FAILED`), `attempts`, `created_at`, `published_at`

### 4. NotificationService (`NotificationService/` — Port `2002`)
Background queue worker + health endpoint (`GET /health`).
- Polls `notifications:queue` from Upstash Redis (`LPOP`)
- Sends confirmation emails (`BOOKING_CREATED`) and cancellation emails (`BOOKING_CANCELLED`) using **Nodemailer** + **Ethereal SMTP** (`smtp.ethereal.email`)

### 5. Frontend (`Frontend/` — Vite + React 19)
Built with **Tailwind CSS v4**, **Framer Motion**, **React Router**, and **Lucide Icons**.
- **Home Page (`/`):** Editorial hero section, live animated architecture showcase cards, and footer
- **Upcoming Events (`/events`):** Search & filter bar, live seat availability progress bars, disabled `"Sold Out"` / `"Event Started"` buttons, and spring-animated Booking Modal with client UUID generation
- **My Bookings (`/bookings`):** User ticket wallet with one-click cancellation for active upcoming bookings
- **Admin Studio (`/admin`):** Admin-only UI to create, edit, delete events, and add seats

---

## Key Engineering Patterns & How Edge Cases Are Solved

### 1. Redis Distributed Lock (Coordination) + PostgreSQL (Source of Truth)
When multiple users try to book the same event at the exact same moment:
1. `BookingService` tries to acquire `lock:event:<id>` in Upstash Redis using `SET key token NX EX 10`.
2. If another request holds the lock, it immediately returns `409 Conflict` so requests don't pile up on the database.
3. When finished, the lock is released in `finally` using an atomic **Lua script** that checks `GET key == token` before calling `DEL`, preventing a slow worker from deleting another request's lock.

**Edge Case — What if the Redis lock expires before the booking finishes (or Redis is temporarily down)?**
- Redis is used **only for coordination**, never as the source of truth for seats.
- Inside the PostgreSQL transaction, seats are deducted using a **conditional atomic update**:
  ```sql
  UPDATE events
  SET available_seats = available_seats - $1, updated_at = CURRENT_TIMESTAMP
  WHERE id = $2 AND available_seats >= $1
  RETURNING *;
  ```
- PostgreSQL row-level locking ensures only one transaction can decrement those seats at a time, and `available_seats >= $1` makes overbooking impossible even if the Redis lock expired. If anything inside the transaction fails, the entire transaction rolls back.

### 2. API Idempotency (`Idempotency-Key` UUID + `request_hash`)
When a user opens the booking modal in the frontend:
- The client generates a **UUID v4** (`crypto.randomUUID()`) once for that booking modal session and sends it in the `Idempotency-Key` HTTP header.
- `BookingService` hashes `{ eventId, tickets }` into a SHA-256 `request_hash` and checks `(user_id, idempotency_key)` inside the booking transaction:
  - **Retry with same key & same payload:** Returns `200 OK` with the existing booking without deducting seats or sending duplicate notifications.
  - **Same key reused with different payload:** Returns `409 Conflict` to protect against mismatched mutations.
  - **Separate booking for more tickets:** Opening a new booking modal generates a new UUID, allowing users to purchase additional tickets for the same event in separate bookings.

### 3. PostgreSQL Transactions & the Transactional Outbox Pattern
Why not publish directly to Redis or send emails inside the `POST /book` API handler?
- If the database commits and Redis fails, the user never receives their email.
- If Redis publishes first and the database rolls back, a confirmation email is sent for a booking that does not exist.

**How our Outbox Pattern solves this:**
1. Inside **one single PostgreSQL transaction** (`BEGIN` ... `COMMIT`), `BookingService`:
   - Deducts `available_seats` on `events`
   - Inserts the row into `bookings`
   - Inserts a `PENDING` event into `outbox` (`BOOKING_CREATED` or `BOOKING_CANCELLED`)
2. Either **all 3 happen together**, or **none of them happen** (`ROLLBACK`).
3. Every **5 seconds**, the **Outbox Publisher Controller** (`outboxPublisherController.js`) polls `outbox` using `FOR UPDATE SKIP LOCKED`, pushes each event to the `notifications:queue` Redis list, and marks it `PROCESSED` (or increments `attempts` and marks `FAILED` after 5 failed attempts).
4. `NotificationService` pops messages from `notifications:queue` and dispatches the Ethereal email.

### 4. Additional Edge Cases Handled
- **Double Cancellation Protection:** `POST /api/bookings/:id/cancel` locks the booking row with `SELECT ... FOR UPDATE`, verifies ownership (`403` if another user tries to cancel), rejects already-cancelled bookings (`409`), restores `available_seats`, and inserts `BOOKING_CANCELLED` in one transaction.
- **Sold-Out & Started Events:** The frontend disables the `"Book"` button as `"Sold Out"` or `"Event Started"` when `available_seats <= 0` or `event_date <= now`.
- **Admin Access Control:** Admin registration checks `key === "admin"`, and admin routes enforce `requireAdmin` (`403` for regular users).

---

## Testing & CI/CD

Every backend feature followed **TDD (Red → Green → Refactor)** using **Jest** and **Supertest**, with **Vitest** and **React Testing Library** on the frontend.

Run tests locally per service:
```bash
# AuthService (Unit tests / PostgreSQL integration tests)
cd AuthService && npm test

# BookingService (Unit tests / PostgreSQL integration tests)
cd BookingService && npm test

# NotificationService (Unit tests)
cd NotificationService && npm test

# APIGateway (Proxy & Health tests)
cd APIGateway && npm test

# Frontend (Lint, Vitest component tests, and production build)
cd Frontend && npm run lint && npm test && npm run build
```

**GitHub Actions (`.github/workflows/ci.yml`)** automatically runs on every push/PR to `main`:
- Unit tests + coverage for `AuthService`, `BookingService`, `NotificationService`, and `APIGateway`
- Live PostgreSQL (`postgres:16-alpine`) integration tests for `AuthService` and `BookingService`
- `oxlint`, `vitest`, and `vite build` for `Frontend`

---

## Running Locally

Create `.env` files in each backend service (`AuthService`, `BookingService`, `NotificationService`, `APIGateway`), then start each service:

```bash
cd AuthService && npm run dev          # Port 2000
cd BookingService && npm run dev       # Port 2001
cd NotificationService && npm run dev  # Port 2002
cd APIGateway && npm run dev           # Port 3000
cd Frontend && npm run dev             # Vite dev server (proxies /api -> :3000)
```

---

## Development Notes & AI Tool Attribution

- **AI Tool Used:** **Google Antigravity** (powered by **Gemini 4 Hydrogen**)
- **Work Split:** I personally wrote core controllers and models such as the initial auth/register logic, event creation controller, and auth models, while the remaining microservices architecture, distributed locking, idempotency, transactional outbox relay, notification worker, automated test suites, CI/CD workflow, and React/Tailwind/Framer Motion frontend were built with AI assistance.

---

## Website Screenshots

> **[Website Screenshots Placeholder]**
> _Add screenshots of the Home Page, Upcoming Events, Booking Modal, My Bookings, and Admin Studio here._
