import { useEffect, useState, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Search, SlidersHorizontal, RotateCcw, CalendarX2 } from "lucide-react";
import { eventsApi } from "../api/client.js";
import { EventCard } from "../components/EventCard.jsx";
import { BookingModal } from "../components/BookingModal.jsx";

const INITIAL_FILTERS = {
  name: "",
  venue: "",
  category: "",
  startDate: "",
  endDate: "",
  minPrice: "",
  maxPrice: "",
};

export function EventsPage({ onNotify }) {
  const [events, setEvents] = useState([]);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedEvent, setSelectedEvent] = useState(null);

  const loadEvents = useCallback(async (activeFilters = INITIAL_FILTERS) => {
    setLoading(true);
    setError("");
    try {
      const hasAnyFilter = Object.values(activeFilters).some(
        (v) => String(v).trim() !== ""
      );
      const res = hasAnyFilter
        ? await eventsApi.search(activeFilters)
        : await eventsApi.listUpcoming();
      setEvents(res.events || []);
    } catch (err) {
      setError(err.message || "Failed to load events");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents(INITIAL_FILTERS);
  }, [loadEvents]);

  function handleFilterSubmit(e) {
    e.preventDefault();
    loadEvents(filters);
  }

  function handleReset() {
    setFilters(INITIAL_FILTERS);
    loadEvents(INITIAL_FILTERS);
  }

  function handleBooked(booking, event) {
    setSelectedEvent(null);
    onNotify?.({
      type: "success",
      title: `Reserved ${booking.tickets} ticket(s) for ${event.name}`,
      description: `Booking #${booking.id} confirmed — confirmation email queued.`,
    });
    loadEvents(filters);
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Editorial Hero Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E6E4DE] pb-7 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-xs tracking-widest text-[#E04F33] uppercase">
            Live Box Office
          </p>
          <h1 className="mt-1 font-serif text-4xl tracking-tight text-[#111110] sm:text-5xl">
            Upcoming Events
          </h1>
        </div>
        <p className="font-mono text-xs text-[#57554F]">
          {loading ? "Syncing schedule..." : `${events.length} event(s) listed`}
        </p>
      </div>

      {/* Search & Filter Bar */}
      <form
        onSubmit={handleFilterSubmit}
        className="mt-6 rounded-2xl border border-[#E6E4DE] bg-white p-4 shadow-2xs"
      >
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A877F]" />
            <input
              type="text"
              placeholder="Search event name..."
              value={filters.name}
              onChange={(e) => setFilters((f) => ({ ...f, name: e.target.value }))}
              className="w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/70 py-2 pr-3 pl-9 text-sm outline-none transition focus:border-[#111110] focus:bg-white"
            />
          </div>

          <div className="md:col-span-3">
            <input
              type="text"
              placeholder="Venue..."
              value={filters.venue}
              onChange={(e) => setFilters((f) => ({ ...f, venue: e.target.value }))}
              className="w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/70 px-3 py-2 text-sm outline-none transition focus:border-[#111110] focus:bg-white"
            />
          </div>

          <div className="md:col-span-2">
            <input
              type="text"
              placeholder="Category..."
              value={filters.category}
              onChange={(e) =>
                setFilters((f) => ({ ...f, category: e.target.value }))
              }
              className="w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/70 px-3 py-2 text-sm outline-none transition focus:border-[#111110] focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-2 md:col-span-3">
            <button
              type="button"
              onClick={() => setShowAdvanced((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                showAdvanced
                  ? "border-[#111110] bg-[#111110] text-white"
                  : "border-[#E6E4DE] bg-white text-[#57554F] hover:border-[#111110]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filters</span>
            </button>
            <button
              type="submit"
              className="flex-1 rounded-xl bg-[#111110] px-4 py-2 text-sm font-medium text-[#F8F7F4] transition hover:bg-[#E04F33]"
            >
              Search
            </button>
            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset filters"
              className="rounded-xl border border-[#E6E4DE] p-2 text-[#57554F] transition hover:border-[#111110] hover:text-[#111110]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {showAdvanced && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="mt-3 grid gap-3 border-t border-dashed border-[#E6E4DE] pt-3 sm:grid-cols-4">
                <label className="text-xs font-medium text-[#57554F]">
                  From Date
                  <input
                    type="date"
                    value={filters.startDate}
                    onChange={(e) =>
                      setFilters((f) => ({ ...f, startDate: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/70 px-3 py-1.5 text-sm outline-none focus:border-[#111110]"
                  />
                </label>
                <label className="text-xs font-medium text-[#57554F]">
                  To Date
                  <input
                    type="date"
                    value={filters.endDate}
                    onChange={(e) =>
                      setFilters((f) => ({ ...f, endDate: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/70 px-3 py-1.5 text-sm outline-none focus:border-[#111110]"
                  />
                </label>
                <label className="text-xs font-medium text-[#57554F]">
                  Min Price ($)
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={filters.minPrice}
                    onChange={(e) =>
                      setFilters((f) => ({ ...f, minPrice: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/70 px-3 py-1.5 text-sm outline-none focus:border-[#111110]"
                  />
                </label>
                <label className="text-xs font-medium text-[#57554F]">
                  Max Price ($)
                  <input
                    type="number"
                    min="0"
                    placeholder="500"
                    value={filters.maxPrice}
                    onChange={(e) =>
                      setFilters((f) => ({ ...f, maxPrice: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/70 px-3 py-1.5 text-sm outline-none focus:border-[#111110]"
                  />
                </label>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </form>

      {/* Content Grid */}
      {error && (
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-64 animate-pulse rounded-2xl border border-[#E6E4DE] bg-white/70"
            />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="mt-12 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D4D1C8] bg-white/60 px-6 py-16 text-center">
          <CalendarX2 className="h-8 w-8 text-[#8A877F]" />
          <h2 className="mt-3 text-base font-semibold text-[#111110]">
            No events match your criteria
          </h2>
          <p className="mt-1 text-sm text-[#57554F]">
            Try clearing your search filters or check back for new schedules.
          </p>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event, idx) => (
            <EventCard
              key={event.id}
              event={event}
              index={idx}
              onBookClick={setSelectedEvent}
            />
          ))}
        </div>
      )}

      <BookingModal
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onBooked={handleBooked}
      />
    </main>
  );
}
