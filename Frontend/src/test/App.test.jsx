import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "../App.jsx";

function mockJsonResponse(data, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(data),
  });
}

describe("Stagepass Frontend", () => {
  beforeEach(() => {
    localStorage.clear();
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders HomePage hero and footer on / and links to /events", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByText(/held without doubt\./i)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Browse Upcoming Events/i })
    ).toHaveAttribute("href", "/events");
    expect(
      screen.getByText(/Microservices Box Office/i)
    ).toBeInTheDocument();
  });

  it("supports user login and admin key toggle in registration", async () => {
    render(
      <MemoryRouter initialEntries={["/login"]}>
        <App />
      </MemoryRouter>
    );

    expect(
      screen.getAllByRole("button", { name: /^Sign In$/i }).length
    ).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("button", { name: /Create Account/i }));
    expect(screen.getByPlaceholderText(/Alex Rivera/i)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/Register as an Event Admin/i));
    expect(screen.getByPlaceholderText(/Enter admin key/i)).toBeInTheDocument();
  });

  it("displays upcoming events on /events, disables Book for sold-out and started events, and books tickets", async () => {
    localStorage.setItem("stagepass_token", "valid-token");

    const futureDate = "2028-06-15T20:00:00.000Z";
    const pastDate = "2020-01-01T10:00:00.000Z";

    globalThis.fetch.mockImplementation((url, options) => {
      if (url === "/api/auth/me") {
        return mockJsonResponse({
          user: { id: 10, name: "Alice", email: "alice@example.com", role: "user" },
        });
      }
      if (url === "/api/events") {
        return mockJsonResponse({
          events: [
            {
              id: 1,
              event_code: "EVT-LIVE",
              name: "Neon Echoes Tour",
              venue: "Main Arena",
              category: "Music",
              event_date: futureDate,
              ticket_price: "50.00",
              total_seats: 100,
              available_seats: 25,
            },
            {
              id: 2,
              event_code: "EVT-SOLD",
              name: "Midnight Jazz",
              venue: "Blue Note",
              category: "Music",
              event_date: futureDate,
              ticket_price: "40.00",
              total_seats: 50,
              available_seats: 0,
            },
            {
              id: 3,
              event_code: "EVT-PAST",
              name: "Past Summit",
              venue: "Hall B",
              category: "Tech",
              event_date: pastDate,
              ticket_price: "90.00",
              total_seats: 80,
              available_seats: 20,
            },
          ],
        });
      }
      if (url === "/api/events/1/book" && options?.method === "POST") {
        return mockJsonResponse(
          {
            booking: { id: 77, event_id: 1, tickets: 2, status: "CONFIRMED" },
          },
          201
        );
      }
      return mockJsonResponse({});
    });

    render(
      <MemoryRouter initialEntries={["/events"]}>
        <App />
      </MemoryRouter>
    );

    await waitFor(
      () => {
        expect(screen.getByText("Neon Echoes Tour")).toBeInTheDocument();
      },
      { timeout: 3000 }
    );

    expect(screen.queryByText("Admin Studio")).not.toBeInTheDocument();

    const bookBtn = screen.getByRole("button", { name: /^Book$/i });
    const soldOutBtn = screen.getByRole("button", { name: /Sold Out/i });
    const startedBtn = screen.getByRole("button", { name: /Event Started/i });

    expect(bookBtn).toBeEnabled();
    expect(soldOutBtn).toBeDisabled();
    expect(startedBtn).toBeDisabled();

    fireEvent.click(bookBtn);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Increase tickets/i }));
    fireEvent.click(screen.getByRole("button", { name: /Confirm \(\$100\.00\)/i }));

    await waitFor(() => {
      const bookCall = globalThis.fetch.mock.calls.find(
        ([callUrl]) => callUrl === "/api/events/1/book"
      );
      expect(bookCall).toBeDefined();
      expect(JSON.parse(bookCall[1].body)).toEqual({ tickets: 2 });
      expect(bookCall[1].headers["Idempotency-Key"]).toBeTruthy();
    });
  });

  it("renders My Bookings, cancels CONFIRMED bookings, and logo navigates to HomePage /", async () => {
    localStorage.setItem("stagepass_token", "valid-token");

    globalThis.fetch.mockImplementation((url, options) => {
      if (url === "/api/auth/me") {
        return mockJsonResponse({
          user: { id: 10, name: "Alice", email: "alice@example.com", role: "user" },
        });
      }
      if (url === "/api/bookings/me") {
        return mockJsonResponse({
          bookings: [
            {
              id: 50,
              event_id: 1,
              event_name: "Future Concert",
              venue: "Main Hall",
              event_date: "2028-06-15T20:00:00.000Z",
              tickets: 2,
              total_price: "100.00",
              status: "CONFIRMED",
            },
            {
              id: 51,
              event_id: 2,
              event_name: "Cancelled Show",
              venue: "Club B",
              event_date: "2028-07-01T20:00:00.000Z",
              tickets: 1,
              total_price: "40.00",
              status: "CANCELLED",
            },
          ],
        });
      }
      if (url === "/api/bookings/50/cancel" && options?.method === "POST") {
        return mockJsonResponse({
          booking: { id: 50, status: "CANCELLED" },
        });
      }
      return mockJsonResponse({});
    });

    render(
      <MemoryRouter initialEntries={["/bookings"]}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Future Concert")).toBeInTheDocument();
    });

    const cancelButtons = screen.getAllByRole("button", { name: /^Cancel$/i });
    expect(cancelButtons).toHaveLength(1);

    fireEvent.click(cancelButtons[0]);

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        "/api/bookings/50/cancel",
        expect.objectContaining({ method: "POST" })
      );
    });

    // Clicking the Stagepass logo navigates back to the HomePage (/)
    fireEvent.click(screen.getByRole("link", { name: /Stagepass home/i }));
    await waitFor(() => {
      expect(screen.getByText(/held without doubt\./i)).toBeInTheDocument();
    });
  });

  it("renders Admin Studio for admin role and supports adding seats", async () => {
    localStorage.setItem("stagepass_token", "admin-token");

    globalThis.fetch.mockImplementation((url, options) => {
      if (url === "/api/auth/me") {
        return mockJsonResponse({
          user: { id: 1, name: "Admin", email: "admin@example.com", role: "admin" },
        });
      }
      if (url === "/api/events") {
        return mockJsonResponse({
          events: [
            {
              id: 5,
              event_code: "EVT-5",
              name: "Tech Keynote",
              venue: "Expo Center",
              category: "Tech",
              event_date: "2028-08-01T10:00:00.000Z",
              ticket_price: "120.00",
              total_seats: 100,
              available_seats: 20,
            },
          ],
        });
      }
      if (url === "/api/events/5/add-seats" && options?.method === "POST") {
        return mockJsonResponse({
          event: { id: 5, total_seats: 150, available_seats: 70 },
        });
      }
      return mockJsonResponse({});
    });

    render(
      <MemoryRouter initialEntries={["/admin"]}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Tech Keynote")).toBeInTheDocument();
    });

    expect(screen.getAllByText("Admin Studio").length).toBeGreaterThanOrEqual(1);

    const seatsInput = screen.getByLabelText(/Add seats for Tech Keynote/i);
    fireEvent.change(seatsInput, { target: { value: "50" } });
    fireEvent.click(screen.getByRole("button", { name: /^Add Seats$/i }));

    await waitFor(() => {
      const addSeatsCall = globalThis.fetch.mock.calls.find(
        ([callUrl]) => callUrl === "/api/events/5/add-seats"
      );
      expect(addSeatsCall).toBeDefined();
      expect(JSON.parse(addSeatsCall[1].body)).toEqual({ seats: 50 });
    });
  });
});
