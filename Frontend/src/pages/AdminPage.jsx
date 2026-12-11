import { useEffect, useState, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, Pencil, Trash2, Armchair, X } from "lucide-react";
import { eventsApi } from "../api/client.js";
import { formatEventDate } from "../utils/date.js";

const EMPTY_FORM = {
  event_code: "",
  name: "",
  venue: "",
  category: "",
  event_date: "",
  ticket_price: "",
  total_seats: "",
};

function toDatetimeLocalValue(isoString) {
  if (!isoString) {
    return "";
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function AdminPage({ onNotify }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createForm, setCreateForm] = useState(EMPTY_FORM);
  const [creating, setCreating] = useState(false);

  const [editingEvent, setEditingEvent] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  const [savingEdit, setSavingEdit] = useState(false);

  const [seatInputs, setSeatInputs] = useState({});

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      // Search with empty filters returns all events regardless of past/future
      const res = await eventsApi.search({});
      setEvents(res.events || []);
    } catch (err) {
      onNotify?.({
        type: "error",
        title: "Failed to load events",
        description: err.message,
      });
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  async function handleCreate(e) {
    e.preventDefault();
    setCreating(true);
    try {
      const payload = {
        ...createForm,
        event_date: new Date(createForm.event_date).toISOString(),
        ticket_price: Number(createForm.ticket_price),
        total_seats: Number(createForm.total_seats),
      };
      await eventsApi.create(payload);
      setCreateForm(EMPTY_FORM);
      onNotify?.({
        type: "success",
        title: "Event created",
        description: `${payload.name} (${payload.event_code}) is now live.`,
      });
      await loadEvents();
    } catch (err) {
      onNotify?.({
        type: "error",
        title: "Could not create event",
        description: err.message,
      });
    } finally {
      setCreating(false);
    }
  }

  function openEditModal(event) {
    setEditingEvent(event);
    setEditForm({
      event_code: event.event_code || "",
      name: event.name || "",
      venue: event.venue || "",
      category: event.category || "",
      event_date: toDatetimeLocalValue(event.event_date),
      ticket_price: String(event.ticket_price ?? ""),
      total_seats: String(event.total_seats ?? ""),
    });
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editingEvent) {
      return;
    }
    setSavingEdit(true);
    try {
      await eventsApi.update(editingEvent.id, {
        event_code: editForm.event_code,
        name: editForm.name,
        venue: editForm.venue,
        category: editForm.category,
        event_date: new Date(editForm.event_date).toISOString(),
        ticket_price: Number(editForm.ticket_price),
      });
      setEditingEvent(null);
      onNotify?.({
        type: "success",
        title: "Event updated",
        description: `${editForm.name} details saved.`,
      });
      await loadEvents();
    } catch (err) {
      onNotify?.({
        type: "error",
        title: "Update failed",
        description: err.message,
      });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(event) {
    try {
      await eventsApi.remove(event.id);
      onNotify?.({
        type: "success",
        title: "Event deleted",
        description: `${event.name} was removed.`,
      });
      await loadEvents();
    } catch (err) {
      onNotify?.({
        type: "error",
        title: "Delete failed",
        description: err.message,
      });
    }
  }

  async function handleAddSeats(event) {
    const seats = Number(seatInputs[event.id] ?? 10);
    if (!Number.isInteger(seats) || seats <= 0) {
      onNotify?.({
        type: "error",
        title: "Invalid seat count",
        description: "Enter a positive integer number of seats.",
      });
      return;
    }
    try {
      await eventsApi.addSeats(event.id, seats);
      setSeatInputs((prev) => ({ ...prev, [event.id]: "" }));
      onNotify?.({
        type: "success",
        title: "Seats added",
        description: `Added ${seats} seat(s) to ${event.name}.`,
      });
      await loadEvents();
    } catch (err) {
      onNotify?.({
        type: "error",
        title: "Could not add seats",
        description: err.message,
      });
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="border-b border-[#E6E4DE] pb-7">
        <p className="font-mono text-xs tracking-widest text-[#E04F33] uppercase">
          Admin Studio
        </p>
        <h1 className="mt-1 font-serif text-4xl tracking-tight text-[#111110] sm:text-5xl">
          Event Management
        </h1>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Create Event Panel */}
        <section className="lg:col-span-4">
          <div className="rounded-2xl border border-[#E6E4DE] bg-white p-6 shadow-2xs">
            <h2 className="text-base font-semibold text-[#111110]">
              Create New Event
            </h2>
            <p className="mt-1 text-xs text-[#57554F]">
              Publish a new event to the live box office.
            </p>

            <form onSubmit={handleCreate} className="mt-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-medium text-[#57554F]">
                  Event Code
                  <input
                    type="text"
                    required
                    placeholder="EVT-204"
                    value={createForm.event_code}
                    onChange={(e) =>
                      setCreateForm((f) => ({ ...f, event_code: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/70 px-3 py-2 font-mono text-sm outline-none focus:border-[#111110] focus:bg-white"
                  />
                </label>
                <label className="text-xs font-medium text-[#57554F]">
                  Category
                  <input
                    type="text"
                    required
                    placeholder="Music"
                    value={createForm.category}
                    onChange={(e) =>
                      setCreateForm((f) => ({ ...f, category: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/70 px-3 py-2 text-sm outline-none focus:border-[#111110] focus:bg-white"
                  />
                </label>
              </div>

              <label className="block text-xs font-medium text-[#57554F]">
                Event Name
                <input
                  type="text"
                  required
                  placeholder="Midnight Jazz Sessions"
                  value={createForm.name}
                  onChange={(e) =>
                    setCreateForm((f) => ({ ...f, name: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/70 px-3 py-2 text-sm outline-none focus:border-[#111110] focus:bg-white"
                />
              </label>

              <label className="block text-xs font-medium text-[#57554F]">
                Venue
                <input
                  type="text"
                  required
                  placeholder="Blue Note Hall"
                  value={createForm.venue}
                  onChange={(e) =>
                    setCreateForm((f) => ({ ...f, venue: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/70 px-3 py-2 text-sm outline-none focus:border-[#111110] focus:bg-white"
                />
              </label>

              <label className="block text-xs font-medium text-[#57554F]">
                Date & Time
                <input
                  type="datetime-local"
                  required
                  value={createForm.event_date}
                  onChange={(e) =>
                    setCreateForm((f) => ({ ...f, event_date: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/70 px-3 py-2 text-sm outline-none focus:border-[#111110] focus:bg-white"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-medium text-[#57554F]">
                  Ticket Price ($)
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    placeholder="45.00"
                    value={createForm.ticket_price}
                    onChange={(e) =>
                      setCreateForm((f) => ({ ...f, ticket_price: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/70 px-3 py-2 font-mono text-sm outline-none focus:border-[#111110] focus:bg-white"
                  />
                </label>
                <label className="text-xs font-medium text-[#57554F]">
                  Total Seats
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="120"
                    value={createForm.total_seats}
                    onChange={(e) =>
                      setCreateForm((f) => ({ ...f, total_seats: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/70 px-3 py-2 font-mono text-sm outline-none focus:border-[#111110] focus:bg-white"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={creating}
                className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#111110] px-4 py-2.5 text-sm font-medium text-[#F8F7F4] transition hover:bg-[#E04F33] disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                <span>{creating ? "Publishing..." : "Add Event"}</span>
              </button>
            </form>
          </div>
        </section>

        {/* Events Management Table/Cards */}
        <section className="space-y-4 lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#111110]">
              All Scheduled Events ({events.length})
            </h2>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-28 animate-pulse rounded-2xl border border-[#E6E4DE] bg-white/70"
                />
              ))}
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D4D1C8] bg-white/60 p-10 text-center text-sm text-[#57554F]">
              No events created yet. Use the form to add your first event.
            </div>
          ) : (
            <div className="space-y-3">
              {events.map((event) => (
                <motion.div
                  key={event.id}
                  layout
                  className="rounded-2xl border border-[#E6E4DE] bg-white p-5 shadow-2xs"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-[#F2F0EA] px-2 py-0.5 font-mono text-[11px] font-medium text-[#57554F]">
                          {event.event_code}
                        </span>
                        <span className="text-xs text-[#8A877F]">
                          {event.category}
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-base font-semibold text-[#111110]">
                        {event.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#57554F]">
                        {event.venue} · {formatEventDate(event.event_date)}
                      </p>
                      <p className="mt-2 font-mono text-xs text-[#111110]">
                        ${Number(event.ticket_price).toFixed(2)} ·{" "}
                        {event.available_seats} / {event.total_seats} seats
                        available
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(event)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E6E4DE] bg-white px-3 py-1.5 text-xs font-medium text-[#111110] transition hover:border-[#111110]"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(event)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50/70 px-3 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-100"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>

                  {/* Add Seats Action Row */}
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed border-[#E6E4DE] pt-3">
                    <Armchair className="h-3.5 w-3.5 text-[#8A877F]" />
                    <span className="text-xs text-[#57554F]">Add seats:</span>
                    <input
                      type="number"
                      min="1"
                      placeholder="50"
                      aria-label={`Add seats for ${event.name}`}
                      value={seatInputs[event.id] ?? ""}
                      onChange={(e) =>
                        setSeatInputs((prev) => ({
                          ...prev,
                          [event.id]: e.target.value,
                        }))
                      }
                      className="w-20 rounded-lg border border-[#E6E4DE] bg-[#F8F7F4] px-2.5 py-1 font-mono text-xs outline-none focus:border-[#111110]"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddSeats(event)}
                      className="rounded-lg bg-[#111110] px-3 py-1 text-xs font-medium text-white transition hover:bg-[#E04F33]"
                    >
                      Add Seats
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Edit Event Modal */}
      <AnimatePresence>
        {editingEvent && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingEvent(null)}
              className="fixed inset-0 bg-[#111110]/45 backdrop-blur-xs"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              className="relative z-10 w-full max-w-md rounded-2xl border border-[#E6E4DE] bg-white p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#E6E4DE] pb-4">
                <h2 className="text-lg font-semibold text-[#111110]">
                  Edit Event
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingEvent(null)}
                  className="rounded-lg p-1 text-[#8A877F] hover:bg-[#F2F0EA]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEdit} className="mt-4 space-y-3">
                <label className="block text-xs font-medium text-[#57554F]">
                  Event Name
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, name: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-[#E6E4DE] px-3 py-2 text-sm outline-none focus:border-[#111110]"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-medium text-[#57554F]">
                    Venue
                    <input
                      type="text"
                      required
                      value={editForm.venue}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, venue: e.target.value }))
                      }
                      className="mt-1 w-full rounded-xl border border-[#E6E4DE] px-3 py-2 text-sm outline-none focus:border-[#111110]"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#57554F]">
                    Category
                    <input
                      type="text"
                      required
                      value={editForm.category}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, category: e.target.value }))
                      }
                      className="mt-1 w-full rounded-xl border border-[#E6E4DE] px-3 py-2 text-sm outline-none focus:border-[#111110]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-medium text-[#57554F]">
                    Date & Time
                    <input
                      type="datetime-local"
                      required
                      value={editForm.event_date}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, event_date: e.target.value }))
                      }
                      className="mt-1 w-full rounded-xl border border-[#E6E4DE] px-3 py-2 text-sm outline-none focus:border-[#111110]"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#57554F]">
                    Price ($)
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      value={editForm.ticket_price}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, ticket_price: e.target.value }))
                      }
                      className="mt-1 w-full rounded-xl border border-[#E6E4DE] px-3 py-2 font-mono text-sm outline-none focus:border-[#111110]"
                    />
                  </label>
                </div>

                <div className="flex gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setEditingEvent(null)}
                    className="flex-1 rounded-xl border border-[#E6E4DE] py-2 text-sm font-medium text-[#57554F]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="flex-1 rounded-xl bg-[#111110] py-2 text-sm font-medium text-white hover:bg-[#E04F33]"
                  >
                    {savingEdit ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </main>
  );
}
