import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Minus, Plus, X, TicketCheck } from "lucide-react";
import { bookingsApi } from "../api/client.js";
import { formatEventDate } from "../utils/date.js";

function createIdempotencyKey(eventId) {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `idem-${eventId}-${Math.random().toString(36).slice(2)}`;
}

function BookingModalContent({ event, onClose, onBooked }) {
  const [tickets, setTickets] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [idempotencyKey] = useState(() => createIdempotencyKey(event.id));

  const maxSeats = Math.max(1, Number(event.available_seats || 1));
  const total = (Number(event.ticket_price) * tickets).toFixed(2);

  async function handleConfirm(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const res = await bookingsApi.book(event.id, tickets, idempotencyKey);
      onBooked(res.booking, event);
    } catch (err) {
      setError(err.message || "Unable to complete booking");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-[#111110]/45 backdrop-blur-xs"
      />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-modal-title"
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        transition={{ type: "spring", stiffness: 360, damping: 30 }}
        className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[#E6E4DE] bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-[#E6E4DE] px-6 py-5">
          <div>
            <span className="font-mono text-[11px] font-medium text-[#E04F33] uppercase">
              {event.event_code}
            </span>
            <h2
              id="booking-modal-title"
              className="mt-0.5 text-xl font-semibold text-[#111110]"
            >
              {event.name}
            </h2>
            <p className="mt-1 text-xs text-[#57554F]">
              {event.venue} · {formatEventDate(event.event_date)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking dialog"
            className="rounded-lg p-1.5 text-[#8A877F] transition hover:bg-[#F2F0EA] hover:text-[#111110]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="space-y-5 p-6">
          <div className="flex items-center justify-between rounded-xl border border-[#E6E4DE] bg-[#F8F7F4] p-4">
            <div>
              <p className="text-sm font-medium text-[#111110]">Number of tickets</p>
              <p className="mt-0.5 font-mono text-xs text-[#8A877F]">
                {event.available_seats} seats available
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Decrease tickets"
                onClick={() => setTickets((t) => Math.max(1, t - 1))}
                disabled={tickets <= 1}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6E4DE] bg-white text-[#111110] transition hover:border-[#111110] disabled:opacity-40"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input
                type="number"
                min={1}
                max={maxSeats}
                aria-label="Ticket count"
                value={tickets}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isNaN(val)) {
                    setTickets(Math.min(maxSeats, Math.max(1, val)));
                  }
                }}
                className="w-14 rounded-lg border border-[#E6E4DE] bg-white py-1 text-center font-mono text-sm font-semibold text-[#111110] outline-none"
              />
              <button
                type="button"
                aria-label="Increase tickets"
                onClick={() => setTickets((t) => Math.min(maxSeats, t + 1))}
                disabled={tickets >= maxSeats}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6E4DE] bg-white text-[#111110] transition hover:border-[#111110] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-2 border-t border-dashed border-[#E6E4DE] pt-4 text-sm">
            <div className="flex justify-between text-[#57554F]">
              <span>
                {tickets} × ${Number(event.ticket_price).toFixed(2)}
              </span>
              <span className="font-mono">${total}</span>
            </div>
            <div className="flex justify-between text-base font-semibold text-[#111110]">
              <span>Total Due</span>
              <span className="font-mono">${total}</span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-[#E6E4DE] bg-white px-4 py-2.5 text-sm font-medium text-[#57554F] transition hover:border-[#111110] hover:text-[#111110]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex flex-2 items-center justify-center gap-2 rounded-xl bg-[#111110] px-4 py-2.5 text-sm font-medium text-[#F8F7F4] transition hover:bg-[#E04F33] disabled:opacity-60"
            >
              <TicketCheck className="h-4 w-4" />
              <span>{submitting ? "Reserving..." : `Confirm ($${total})`}</span>
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

export function BookingModal({ event, onClose, onBooked }) {
  return (
    <AnimatePresence>
      {event && (
        <BookingModalContent
          key={event.id}
          event={event}
          onClose={onClose}
          onBooked={onBooked}
        />
      )}
    </AnimatePresence>
  );
}
