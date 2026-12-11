const API_BASE = import.meta.env.VITE_API_URL || "";

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export function getStoredToken() {
  return localStorage.getItem("stagepass_token");
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem("stagepass_token", token);
  } else {
    localStorage.removeItem("stagepass_token");
  }
}

async function request(path, { method = "GET", body, headers = {} } = {}) {
  const token = getStoredToken();
  const finalHeaders = {
    ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  };

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: finalHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(
      data?.error || `Request failed with status ${response.status}`,
      response.status,
      data
    );
  }

  return data;
}

export const authApi = {
  register({ name, email, password, key }) {
    const payload = { name, email, password };
    if (key && key.trim()) {
      payload.key = key.trim();
    }
    return request("/api/auth/register", { method: "POST", body: payload });
  },

  login({ email, password }) {
    return request("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });
  },

  me() {
    return request("/api/auth/me");
  },
};

export const eventsApi = {
  listUpcoming() {
    return request("/api/events");
  },

  search(filters = {}) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) {
      if (v !== undefined && v !== null && String(v).trim() !== "") {
        params.set(k, String(v).trim());
      }
    }
    const qs = params.toString();
    return request(qs ? `/api/events/search?${qs}` : "/api/events");
  },

  create(payload) {
    return request("/api/events", { method: "POST", body: payload });
  },

  update(id, payload) {
    return request(`/api/events/${id}`, { method: "PUT", body: payload });
  },

  remove(id) {
    return request(`/api/events/${id}`, { method: "DELETE" });
  },

  addSeats(id, seats) {
    return request(`/api/events/${id}/add-seats`, {
      method: "POST",
      body: { seats: Number(seats) },
    });
  },
};

export const bookingsApi = {
  book(eventId, tickets, idempotencyKey) {
    return request(`/api/events/${eventId}/book`, {
      method: "POST",
      body: { tickets: Number(tickets) },
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {},
    });
  },

  myBookings() {
    return request("/api/bookings/me");
  },

  cancel(bookingId) {
    return request(`/api/bookings/${bookingId}/cancel`, { method: "POST" });
  },
};
