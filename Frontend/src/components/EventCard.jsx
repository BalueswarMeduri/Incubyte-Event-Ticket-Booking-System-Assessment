import { useState } from "react";
import { motion } from "framer-motion";
import { Calendar, MapPin, Ticket } from "lucide-react";
import { formatEventDate, isPastDate } from "../utils/date.js";

export function EventCard({ event, index = 0, onBookClick }) {
  const [nowMs] = useState(() => Date.now());
  const availableSeats = Number(event.available_seats ?? 0);
  const totalSeats = Math.max(Number(event.total_seats ?? availableSeats), 1);
  const isSoldOut = availableSeats <= 0;
  const hasStarted = isPastDate(event.event_date, nowMs);
  const isBookDisabled = isSoldOut || hasStarted;

  const occupancyPct = Math.min(
    100,
    Math.max(0, Math.round((availableSeats / totalSeats) * 100))
  );

  let buttonLabel = "Book";
  if (hasStarted) {
    buttonLabel = "Event Started";
  } else if (isSoldOut) {
    buttonLabel = "Sold Out";
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.3,
        delay: Math.min(index * 0.04, 0.25),
        ease: [0.22, 1, 0.36, 1],
      }}
      whileHover={isBookDisabled ? undefined : { y: -3 }}
      className="group flex flex-col justify-between rounded-2xl border border-[#E6E4DE] bg-white p-5 transition-shadow hover:shadow-md"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-md bg-[#F2F0EA] px-2 py-0.5 font-mono text-[11px] font-medium text-[#57554F]">
            {event.event_code}
          </span>
          <span className="rounded-full border border-[#E6E4DE] px-2.5 py-0.5 text-[11px] font-medium text-[#57554F]">
            {event.category}
          </span>
        </div>

        <h3 className="mt-3.5 text-lg font-semibold tracking-tight text-[#111110]">
          {event.name}
        </h3>

        <div className="mt-3 space-y-1.5 text-xs text-[#57554F]">
          <p className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8A877F]" />
            <span className="truncate">{event.venue}</span>
          </p>
          <p className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-[#8A877F]" />
            <span>{formatEventDate(event.event_date)}</span>
          </p>
        </div>
      </div>

      <div className="mt-5 border-t border-dashed border-[#E6E4DE] pt-4">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-mono text-[#57554F]">
            {availableSeats} / {event.total_seats} seats left
          </span>
          {!isSoldOut && availableSeats <= 10 && !hasStarted && (
            <span className="font-medium text-[#B45309]">Low availability</span>
          )}
        </div>

        <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-[#EFECE6]">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              isSoldOut
                ? "bg-[#D4D1C8]"
                : availableSeats <= 10
                ? "bg-[#E04F33]"
                : "bg-[#111110]"
            }`}
            style={{ width: `${occupancyPct}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <span className="block text-[10px] tracking-wider text-[#8A877F] uppercase">
              Per Ticket
            </span>
            <span className="font-mono text-lg font-semibold text-[#111110]">
              ${Number(event.ticket_price).toFixed(2)}
            </span>
          </div>

          <button
            type="button"
            disabled={isBookDisabled}
            onClick={() => onBookClick(event)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium transition ${
              isBookDisabled
                ? "cursor-not-allowed border border-[#E6E4DE] bg-[#F2F0EA] text-[#8A877F]"
                : "bg-[#111110] text-[#F8F7F4] hover:bg-[#E04F33]"
            }`}
          >
            <Ticket className="h-3.5 w-3.5" />
            <span>{buttonLabel}</span>
          </button>
        </div>
      </div>
    </motion.article>
  );
}
