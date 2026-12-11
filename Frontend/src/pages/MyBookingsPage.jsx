import { useEffect, useState, useCallback } from "react";
import { motion } from "framer-motion";
import { Calendar, MapPin, Ticket, XCircle, TicketX } from "lucide-react";
import { bookingsApi } from "../api/client.js";
import { formatEventDate, isPastDate } from "../utils/date.js";

export function MyBookingsPage({ onNotify }) {
  const [nowMs] = useState(() => Date.now());
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancellingId, setCancellingId] = useState(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await bookingsApi.myBookings();
      setBookings(res.bookings || []);
    } catch (err) {
      setError(err.message || "Failed to load bookings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    bookingsApi
      .myBookings()
      .then((res) => {
        if (active) {
          setBookings(res.bookings || []);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message || "Failed to load bookings");
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleCancel(booking) {
    setCancellingId(booking.id);
    try {
      await bookingsApi.cancel(booking.id);
      onNotify?.({
        type: "success",
        title: `Booking #${booking.id} cancelled`,
        description: `${booking.tickets} seat(s) restored and cancellation email queued.`,
      });
      await loadBookings();
    } catch (err) {
      onNotify?.({
        type: "error",
        title: "Cancellation failed",
        description: err.message || "Could not cancel booking",
      });
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E6E4DE] pb-7 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-xs tracking-widest text-[#E04F33] uppercase">
            Ticket Wallet
          </p>
          <h1 className="mt-1 font-serif text-4xl tracking-tight text-[#111110] sm:text-5xl">
            My Bookings
          </h1>
        </div>
        <p className="font-mono text-xs text-[#57554F]">
          {loading ? "Loading passes..." : `${bookings.length} reservation(s)`}
        </p>
      </div>

      {error && (
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-8 space-y-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-32 animate-pulse rounded-2xl border border-[#E6E4DE] bg-white/70"
            />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="mt-12 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D4D1C8] bg-white/60 px-6 py-16 text-center">
          <TicketX className="h-8 w-8 text-[#8A877F]" />
          <h2 className="mt-3 text-base font-semibold text-[#111110]">
            No bookings yet
          </h2>
          <p className="mt-1 text-sm text-[#57554F]">
            Explore upcoming events and reserve your first seat.
          </p>
        </div>
      ) : (
        <div className="mt-8 space-y-4">
          {bookings.map((booking, idx) => {
            const isConfirmed = booking.status === "CONFIRMED";
            const eventNotStarted = !isPastDate(booking.event_date, nowMs);
            const canCancel = isConfirmed && eventNotStarted;

            return (
              <motion.article
                key={booking.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(idx * 0.04, 0.2) }}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E6E4DE] bg-white p-5 shadow-2xs sm:flex-row sm:items-center"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-medium text-[#8A877F]">
                      #{booking.id}
                    </span>
                    {booking.event_code && (
                      <span className="rounded bg-[#F2F0EA] px-2 py-0.5 font-mono text-[11px] text-[#57554F]">
                        {booking.event_code}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium ${
                        isConfirmed
                          ? "bg-[#147A53]/10 text-[#147A53]"
                          : "bg-[#F2F0EA] text-[#8A877F]"
                      }`}
                    >
                      {booking.status}
                    </span>
                  </div>

                  <h3 className="text-lg font-semibold text-[#111110]">
                    {booking.event_name || `Event #${booking.event_id}`}
                  </h3>

                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#57554F]">
                    {booking.venue && (
                      <span className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#8A877F]" />
                        {booking.venue}
                      </span>
                    )}
                    {booking.event_date && (
                      <span className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-[#8A877F]" />
                        {formatEventDate(booking.event_date)}
                      </span>
                    )}
                    <span className="flex items-center gap-1.5 font-mono">
                      <Ticket className="h-3.5 w-3.5 text-[#8A877F]" />
                      {booking.tickets} ticket(s) · $
                      {Number(booking.total_price ?? 0).toFixed(2)}
                    </span>
                  </div>
                </div>

                {canCancel && (
                  <div className="shrink-0">
                    <button
                      type="button"
                      disabled={cancellingId === booking.id}
                      onClick={() => handleCancel(booking)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-4 py-2 text-xs font-medium text-red-700 transition hover:border-red-300 hover:bg-red-100 disabled:opacity-60"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>
                        {cancellingId === booking.id ? "Cancelling..." : "Cancel"}
                      </span>
                    </button>
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>
      )}
    </main>
  );
}
