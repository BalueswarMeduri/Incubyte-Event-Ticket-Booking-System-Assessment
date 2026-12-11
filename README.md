# StagePass --- Event Ticket Booking System

A full-stack event ticket booking platform built with a **microservices
architecture**. Users can browse events, book tickets, view their
bookings, and cancel upcoming bookings. Admins can manage events and
seat availability.

The project uses **Node.js, Express, PostgreSQL (NeonDB), Upstash Redis,
React, Tailwind CSS, and Framer Motion**. Backend development follows
**Test-Driven Development (TDD)**, and GitHub Actions runs tests and
build checks on pushes and pull requests to `main`.

------------------------------------------------------------------------

## Table of Contents

-   [What the system does](#what-the-system-does)
-   [Architecture](#architecture)
-   [Microservices explained](#microservices-explained)
    -   [API Gateway](#1-api-gateway)
    -   [Auth Service](#2-auth-service)
    -   [Booking Service](#3-booking-service)
    -   [Notification Service](#4-notification-service)
    -   [Frontend](#5-frontend)
-   [Booking flow](#booking-flow)
-   [Important engineering decisions](#important-engineering-decisions)
-   [Edge cases handled](#edge-cases-handled)
-   [Database design](#database-design)
-   [API endpoints](#api-endpoints)
-   [Testing and CI/CD](#testing-and-cicd)
-   [Run locally](#run-locally)
-   [Project structure](#project-structure)
-   [Screenshots](#screenshots)
-   [Development notes](#development-notes)

------------------------------------------------------------------------

## What the system does

-   Users can register, log in, and receive a JWT.
-   Users can browse and search upcoming events.
-   Users can book one or more tickets.
-   Users can view their bookings and cancel their own eligible
    bookings.
-   Admins can create, update, and delete events, and add seats.
-   The system sends booking and cancellation confirmation emails
    through a background notification worker.
-   The booking flow protects seat availability when many users try to
    book at the same time.

## Architecture

The frontend sends API requests through one entry point: the API
Gateway. The gateway forwards each request to the service responsible
for it.

``` text
                         React Frontend
                           Vite :5173
                               |
                         /api requests
                               |
                               v
                         API Gateway
                           :3000
                               |
              +----------------+----------------+
              |                |                |
              v                v                |
          Auth Service    Booking Service       |
             :2000            :2001             |
              |                |                |
              v                v                |
          PostgreSQL       PostgreSQL           |
           (users)       (events, bookings,     |
                          outbox tables)        |
                               |                |
                         Outbox Publisher      |
                           every 5 seconds     |
                               |                |
                               v                |
                         Upstash Redis          |
                       notifications:queue      |
                               |                |
                               v                |
                      Notification Service     |
                             :2002              |
                               |                |
                               v                |
                         Ethereal SMTP          |
                       (confirmation emails)    |
```

**Technology responsibilities**

  -----------------------------------------------------------------------
  Technology                          Purpose
  ----------------------------------- -----------------------------------
  Node.js + Express                   Backend services and REST APIs

  PostgreSQL / NeonDB                 Persistent users, events, bookings,
                                      and outbox records

  Upstash Redis                       Short-lived booking locks and the
                                      notification queue

  React + Vite                        Frontend application

  Tailwind CSS                        Styling

  Framer Motion                       UI animations

  Nodemailer + Ethereal SMTP          Sending test booking and
                                      cancellation emails

  Jest + Supertest                    Backend tests

  Vitest + React Testing Library      Frontend tests

  GitHub Actions                      Automated CI checks
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## Microservices explained

Each backend service has a separate responsibility. This keeps
authentication, booking operations, and email delivery from becoming one
large application.

### 1. API Gateway

**Folder:** `APIGateway/`\
**Port:** `3000`

The API Gateway is the single entry point between the frontend and
backend services.

Instead of making the frontend know the address of every service, it
sends requests to the gateway. The gateway forwards each request to the
correct service.

**Routes**

  Incoming route      Forwarded service
  ------------------- ----------------------------
  `/api/auth/*`       Auth Service --- `2000`
  `/api/events/*`     Booking Service --- `2001`
  `/api/bookings/*`   Booking Service --- `2001`

**What it handles**

-   Forwards requests using `http-proxy-middleware`.
-   Preserves HTTP methods, query parameters, JSON bodies,
    `Authorization`, and `Idempotency-Key` headers.
-   Provides `GET /health` and `GET /health/services`.
-   Returns `502 Bad Gateway` if an upstream service cannot be reached.
-   Returns `404` for unknown routes.

**Why do we need it?**

The frontend only needs one backend URL. If a service's internal address
changes, the frontend does not need to be updated as long as the gateway
route stays the same.

### 2. Auth Service

**Folder:** `AuthService/`\
**Port:** `2000`

The Auth Service manages user accounts and authentication. Other
services can use the JWT sent by the client to identify the logged-in
user and authorize protected operations.

**Responsibilities**

-   Register users and admins.
-   Hash passwords using `bcryptjs`.
-   Verify login credentials.
-   Generate JWT tokens using `jsonwebtoken`.
-   Provide the logged-in user's profile through a protected endpoint.

**Roles**

-   `user` --- the default role during registration.
-   `admin` --- registration requires `key: "admin"`. An incorrect key
    returns `403 Forbidden`.

**Main endpoints**

  Method   Endpoint               Purpose
  -------- ---------------------- --------------------------------------
  `POST`   `/api/auth/register`   Register a user or admin
  `POST`   `/api/auth/login`      Verify credentials and receive a JWT
  `GET`    `/api/auth/me`         Get the authenticated user's profile
  `GET`    `/health`              Check service health

**Important edge cases**

-   **Duplicate email:** The email column is unique, so the same email
    cannot be registered twice.
-   **Password safety:** The database stores a bcrypt password hash, not
    the original password.
-   **Invalid admin key:** Admin registration is rejected with `403`.
-   **Protected profile:** The profile endpoint requires valid
    authentication.

### 3. Booking Service

**Folder:** `BookingService/`\
**Port:** `2001`

This is the main business service of the application. It manages events,
ticket availability, bookings, cancellations, and the outbox publisher.

It uses PostgreSQL as the source of truth for event seats and booking
records. Redis is used to coordinate concurrent booking attempts, but
Redis does not decide how many seats are available.

**Event management**

-   Admins can create, update, and delete events.
-   Users can list upcoming events.
-   Users can search and filter events by name, venue, category, date
    range, and price range.
-   Admins can add more seats to an event.

**Booking management**

When a user books tickets, the service:

1.  Validates the booking request.
2.  Uses a Redis lock to coordinate requests for the same event.
3.  Starts a PostgreSQL transaction.
4.  Checks and deducts available seats using a conditional database
    update.
5.  Creates the booking record.
6.  Adds a notification event to the outbox table.
7.  Commits all database changes together.

If a required database operation fails, the transaction rolls back.

**Cancellation management**

When a user cancels a booking, the service checks that the booking
belongs to that user and has not already been cancelled. It then
restores the seats and writes a cancellation event to the outbox in the
same database transaction.

**Main endpoints**

  -----------------------------------------------------------------------------------
  Method            Endpoint                      Access            Purpose
  ----------------- ----------------------------- ----------------- -----------------
  `POST`            `/api/events`                 Admin             Create an event

  `GET`             `/api/events`                 Authenticated     List upcoming
                                                                    events

  `GET`             `/api/events/search`          Authenticated     Search and filter
                                                                    events

  `PUT`             `/api/events/:id`             Admin             Update event
                                                                    details

  `DELETE`          `/api/events/:id`             Admin             Delete an event

  `POST`            `/api/events/:id/add-seats`   Admin             Increase event
                                                                    seat capacity

  `POST`            `/api/events/:id/book`        Authenticated     Book tickets

  `GET`             `/api/bookings/me`            Authenticated     View the current
                                                                    user's bookings

  `POST`            `/api/bookings/:id/cancel`    Authenticated     Cancel the user's
                                                                    booking
  -----------------------------------------------------------------------------------

### 4. Notification Service

**Folder:** `NotificationService/`\
**Port:** `2002`

The Notification Service sends emails in the background. The booking API
does not wait for an email to be sent before responding to the user.

**How it works**

1.  The Booking Service writes a notification event to PostgreSQL's
    outbox table as part of the booking or cancellation transaction.
2.  The Outbox Publisher checks for pending events every five seconds.
3.  It pushes the event to the Upstash Redis list named
    `notifications:queue`.
4.  The Notification Service takes a message from the queue using
    `LPOP`.
5.  It sends the relevant email using Nodemailer and Ethereal SMTP.

**Email event types**

-   `BOOKING_CREATED` --- booking confirmation.
-   `BOOKING_CANCELLED` --- cancellation confirmation.

**Why use a separate service?**

Email delivery can be slower or temporarily unavailable. Keeping it in a
background service means a slow email provider does not need to block
the ticket booking request.

### 5. Frontend

**Folder:** `Frontend/`\
**Development port:** Vite `5173`

The frontend is built with React 19, Tailwind CSS v4, React Router,
Framer Motion, and Lucide Icons.

**Main pages**

-   **Home (`/`)** --- landing page and architecture showcase.
-   **Upcoming Events (`/events`)** --- browse, search, and filter
    events; view seat availability; open the booking modal.
-   **My Bookings (`/bookings`)** --- view bookings and cancel active
    upcoming bookings.
-   **Admin Studio (`/admin`)** --- admin interface for creating,
    editing, deleting events, and adding seats.

The booking modal generates a UUID for the `Idempotency-Key` header.
This helps the backend recognize retries of the same booking request.

------------------------------------------------------------------------

## Booking flow

Here is what happens when a user books tickets:

1.  The user selects an event and ticket quantity in the frontend.
2.  The frontend sends a request through the API Gateway with the JWT
    and an `Idempotency-Key`.
3.  The gateway forwards the request to the Booking Service.
4.  The Booking Service tries to acquire a Redis lock for that event.
5.  Inside a PostgreSQL transaction, it checks seat availability and
    deducts the requested seats.
6.  It inserts the booking and a `BOOKING_CREATED` outbox event.
7.  PostgreSQL commits the transaction.
8.  The Outbox Publisher later moves the notification event to the Redis
    queue.
9.  The Notification Service processes the message and sends the
    confirmation email.

``` text
User
 |
 v
Frontend
 |
 v
API Gateway
 |
 v
Booking Service
 |
 +----> Redis lock
 |
 +----> PostgreSQL transaction
          |
          +--> Check and deduct seats
          +--> Insert booking
          +--> Insert outbox event
          |
          v
        COMMIT
          |
          v
   Outbox Publisher
          |
          v
   Redis notification queue
          |
          v
 Notification Service
          |
          v
   Confirmation email
```

------------------------------------------------------------------------

## Important engineering decisions

### 1. Redis lock + PostgreSQL as the source of truth

**Problem:** Two or more users may try to book the last available seats
at almost the same time. Without protection, both requests could read
the same availability and attempt to book those seats.

**What the system does**

The Booking Service tries to acquire a lock for the event:

``` text
SET lock:event:<eventId> <token> NX EX 10
```

-   `NX` means Redis creates the lock only if it does not already exist.
-   `EX 10` gives the lock a ten-second expiry.
-   If another request already holds the lock, the service returns
    `409 Conflict`.
-   The service releases the lock in a `finally` block using a Lua
    script. The script deletes the lock only if its stored token matches
    the token owned by the current request.

**Important: the Redis lock is not the final protection against
overbooking.**

A lock can expire while a request is still running. Redis can also
become temporarily unavailable. Therefore, PostgreSQL performs the final
seat check with a conditional update:

``` sql
UPDATE events
SET available_seats = available_seats - $1,
    updated_at = CURRENT_TIMESTAMP
WHERE id = $2
  AND available_seats >= $1
RETURNING *;
```

The update only succeeds when enough seats are available. PostgreSQL
coordinates concurrent updates to the row, so two transactions cannot
both successfully take the same remaining seats.

**In simple words:** Redis helps reduce simultaneous work, while
PostgreSQL makes the final decision about seat availability.

### 2. Idempotency --- preventing duplicate bookings on retries

**Problem:** A user clicks the Book button, but the network times out.
The user retries because they do not know whether the first request
succeeded. Without idempotency, the same action could create two
bookings and deduct seats twice.

**What the system does**

-   The frontend generates a UUID v4 when the booking modal session
    starts.
-   It sends the UUID in the `Idempotency-Key` header.
-   The Booking Service calculates a SHA-256 hash of
    `{ eventId, tickets }`.
-   It checks the combination of `user_id` and `idempotency_key` inside
    the booking transaction.

  -----------------------------------------------------------------------
  Situation                           Result
  ----------------------------------- -----------------------------------
  Same user, same key, same booking   Return the existing booking; do not
  details                             deduct seats again

  Same user, same key, different      Return `409 Conflict`
  booking details                     

  New booking with a new key          Process it as a new booking
  -----------------------------------------------------------------------

**In simple words:** If the same booking request is sent again, the
system recognizes it and avoids creating a duplicate.

### 3. PostgreSQL transaction + Transactional Outbox

**Problem:** Booking a ticket and sending an email involve two different
systems: PostgreSQL and Redis/email delivery. They can fail
independently.

For example:

-   The booking is saved, but Redis is unavailable. The email event
    might never be queued.
-   An email is queued before the database transaction commits, but the
    transaction later rolls back. The user could receive a confirmation
    for a booking that does not exist.

**What the system does**

The Booking Service writes three related database changes in one
PostgreSQL transaction:

1.  Update the event's available seat count.
2.  Insert the booking record.
3.  Insert a `PENDING` notification event into the outbox table.

All three changes commit together, or all are rolled back.

The Outbox Publisher runs every five seconds. It reads pending records
using `FOR UPDATE SKIP LOCKED`, publishes them to the Redis notification
queue, and updates their status. After five failed publishing attempts,
the record is marked `FAILED`.

**In simple words:** The booking and the intention to send an email are
saved together. Email delivery can happen later, even if the
notification system is temporarily unavailable.

------------------------------------------------------------------------

## Edge cases handled

  -----------------------------------------------------------------------
  Edge case                           How the system handles it
  ----------------------------------- -----------------------------------
  Many users book the same event      Redis lock coordinates requests for
                                      the same event.

  Redis lock expires while booking is PostgreSQL's conditional seat
  running                             update prevents the available seat
                                      count from being overdrawn.

  Not enough seats are available      The conditional update does not
                                      return a row, so the booking cannot
                                      proceed.

  Redis is temporarily unavailable    Redis is not the source of truth
                                      for seats; PostgreSQL still
                                      enforces seat availability.

  Client retries after a timeout      The same idempotency key returns
                                      the existing booking instead of
                                      creating another one.

  Same idempotency key is reused with The request hash differs, so the
  different details                   service returns `409 Conflict`.

  User tries to cancel another user's The service checks ownership and
  booking                             returns `403 Forbidden`.

  User tries to cancel an             The service rejects the second
  already-cancelled booking           cancellation with `409 Conflict`.

  Two cancellation requests arrive    The booking row is locked with
  together                            `SELECT ... FOR UPDATE`, and the
                                      status is checked inside the
                                      transaction.

  Cancellation succeeds               The seats are restored and a
                                      `BOOKING_CANCELLED` outbox event is
                                      inserted in the same transaction.

  Notification publishing repeatedly  The outbox publisher increments
  fails                               attempts and marks the record
                                      `FAILED` after five failed
                                      attempts.

  An event is sold out                The frontend disables the booking
                                      button and displays `Sold Out`.

  An event has already started        The frontend disables the booking
                                      button and displays
                                      `Event Started`.

  A regular user tries an admin       Admin-only routes enforce
  operation                           `requireAdmin` and return
                                      `403 Forbidden`.

  An upstream service is unavailable  The API Gateway returns
                                      `502 Bad Gateway`.

  An unknown API route is requested   The API Gateway returns
                                      `404 Not Found`.
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## Database design

The project uses PostgreSQL for persistent application data.

### `users`

Stores registered user and admin accounts.

  Column            Description
  ----------------- ------------------------------------
  `id`              Primary key
  `name`            User's name
  `email`           Unique, normalized lowercase email
  `password_hash`   Bcrypt password hash
  `role`            `user` or `admin`
  `created_at`      Account creation timestamp

### `events`

Stores event details and seat availability.

  Column                        Description
  ----------------------------- ---------------------------
  `id`                          Primary key
  `event_code`                  Event code
  `name`                        Event name
  `venue`                       Event venue
  `category`                    Event category
  `event_date`                  Event date and time
  `ticket_price`                Price per ticket
  `total_seats`                 Total seat capacity
  `available_seats`             Seats currently available
  `created_at` / `updated_at`   Record timestamps

### `bookings`

Stores ticket bookings and their status.

  Column              Description
  ------------------- -------------------------------------------
  `id`                Primary key
  `user_id`           User who made the booking
  `event_id`          Booked event
  `tickets`           Number of tickets
  `ticket_price`      Price per ticket at booking time
  `total_price`       Total booking price
  `status`            `CONFIRMED` or `CANCELLED`
  `idempotency_key`   Client-generated key for retry protection
  `request_hash`      Hash of the booking request
  `created_at`        Booking creation time
  `cancelled_at`      Cancellation time

### `outbox`

Stores notification events that must be published after the booking
transaction commits.

  Column             Description
  ------------------ ------------------------------------------
  `id`               Primary key
  `aggregate_type`   Type of entity associated with the event
  `aggregate_id`     Related entity ID
  `event_type`       For example, `BOOKING_CREATED`
  `payload`          Event data stored as JSONB
  `status`           `PENDING`, `PROCESSED`, or `FAILED`
  `attempts`         Number of publishing attempts
  `created_at`       Event creation time
  `published_at`     Publishing timestamp

------------------------------------------------------------------------

## API endpoints

All frontend requests go through the API Gateway at port `3000`.

### Authentication

  Method   Path                   Description
  -------- ---------------------- --------------------------------
  `POST`   `/api/auth/register`   Register an account
  `POST`   `/api/auth/login`      Log in and receive a JWT
  `GET`    `/api/auth/me`         Get the current user's profile

### Events

  Method     Path                          Description
  ---------- ----------------------------- ---------------------------
  `POST`     `/api/events`                 Create an event --- admin
  `GET`      `/api/events`                 List upcoming events
  `GET`      `/api/events/search`          Search and filter events
  `PUT`      `/api/events/:id`             Update an event --- admin
  `DELETE`   `/api/events/:id`             Delete an event --- admin
  `POST`     `/api/events/:id/add-seats`   Add seats --- admin
  `POST`     `/api/events/:id/book`        Book tickets

### Bookings

  ----------------------------------------------------------------------------
  Method                  Path                         Description
  ----------------------- ---------------------------- -----------------------
  `GET`                   `/api/bookings/me`           View the current user's
                                                       bookings

  `POST`                  `/api/bookings/:id/cancel`   Cancel the current
                                                       user's booking
  ----------------------------------------------------------------------------

### Health checks

  Service                            Health endpoint
  ---------------------------------- ------------------------
  API Gateway                        `GET /health`
  API Gateway --- backend services   `GET /health/services`
  Auth Service                       `GET /health`
  Notification Service               `GET /health`

------------------------------------------------------------------------

## Testing and CI/CD

The backend was developed using **Test-Driven Development (TDD)**:

1.  **Red:** Write a test that describes the expected behavior and
    confirm it fails.
2.  **Green:** Write the minimum implementation needed to pass the test.
3.  **Refactor:** Improve the implementation while keeping the tests
    passing.

**Testing tools**

-   Jest and Supertest for backend unit and API tests.
-   PostgreSQL integration tests for Auth Service and Booking Service.
-   Vitest and React Testing Library for frontend tests.

### Run tests locally

``` bash
# Auth Service
cd AuthService
npm test

# Booking Service
cd BookingService
npm test

# Notification Service
cd NotificationService
npm test

# API Gateway
cd APIGateway
npm test

# Frontend
cd Frontend
npm run lint
npm test
npm run build
```

### GitHub Actions

The workflow at `.github/workflows/ci.yml` runs on pushes and pull
requests to `main`.

It checks:

-   Backend unit tests and coverage for all four backend services.
-   PostgreSQL 16 integration tests for Auth Service and Booking
    Service.
-   Frontend linting with `oxlint`.
-   Frontend tests with Vitest.
-   Frontend production build with Vite.

------------------------------------------------------------------------

## Run locally

### Prerequisites

-   Node.js and npm.
-   PostgreSQL connection details.
-   Upstash Redis connection details.
-   SMTP/Ethereal configuration for email testing.

### 1. Configure environment variables

Create the required `.env` files in:

-   `AuthService/`
-   `BookingService/`
-   `NotificationService/`
-   `APIGateway/`

Add the environment variables required by each service. Use your own
database, Redis, JWT, and SMTP credentials. **Do not commit `.env` files
or secrets to Git.**

> The exact environment variable names are defined by the service
> configuration in the repository; check those files when setting up
> your local environment.

### 2. Install dependencies

Run `npm install` inside each service and the frontend directory.

### 3. Start the services

Open separate terminals and run:

``` bash
# Terminal 1 — Auth Service
cd AuthService
npm run dev
```

``` bash
# Terminal 2 — Booking Service
cd BookingService
npm run dev
```

``` bash
# Terminal 3 — Notification Service
cd NotificationService
npm run dev
```

``` bash
# Terminal 4 — API Gateway
cd APIGateway
npm run dev
```

``` bash
# Terminal 5 — Frontend
cd Frontend
npm run dev
```

The backend services use these ports:

  Service                    Port
  ---------------------- --------
  Auth Service             `2000`
  Booking Service          `2001`
  Notification Service     `2002`
  API Gateway              `3000`
  Frontend (Vite)          `5173`

The frontend is configured to send `/api` requests to the API Gateway.

------------------------------------------------------------------------

## Project structure

``` text
StagePass/
├── APIGateway/
│   └── API routing and service health checks
├── AuthService/
│   └── Registration, login, JWT authentication
├── BookingService/
│   └── Events, bookings, cancellations, outbox publisher
├── NotificationService/
│   └── Redis queue worker and email delivery
├── Frontend/
│   └── React application
├── .github/
│   └── workflows/
│       └── ci.yml
└── README.md
```

------------------------------------------------------------------------

## Screenshots

Add screenshots of the main application pages here.

  Page              Screenshot
  ----------------- ------------------------------
  Home Page         Add `docs/home.png`
  Upcoming Events   Add `docs/events.png`
  Booking Modal     Add `docs/booking-modal.png`
  My Bookings       Add `docs/my-bookings.png`
  Admin Studio      Add `docs/admin.png`

You can add an architecture diagram in `docs/architecture.png` and
display it near the top of this README:

``` markdown
![StagePass Architecture](./docs/architecture.png)
```

------------------------------------------------------------------------

## Development notes

**AI tool used:** Google Antigravity, powered by Gemini 4 Hydrogen.

I personally worked on core controllers and models, including the
initial authentication/registration logic, event creation controller,
and authentication models. AI assistance was used for parts of the
microservices architecture, distributed locking, idempotency,
transactional outbox relay, notification worker, automated tests, CI/CD
workflow, and React/Tailwind/Framer Motion frontend.

------------------------------------------------------------------------

## Key takeaways

This project helped me understand how to build a backend system where
multiple services work together and where failures can happen between
requests, databases, queues, and external services.

The main concepts explored are:

-   Microservices and API Gateway.
-   JWT authentication and role-based access control.
-   Redis distributed locks.
-   PostgreSQL transactions and conditional updates.
-   API idempotency.
-   Transactional Outbox Pattern.
-   Background workers and Redis queues.
-   Automated testing with TDD.
-   CI/CD using GitHub Actions.
