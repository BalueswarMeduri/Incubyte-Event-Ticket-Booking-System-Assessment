import { Link } from "react-router-dom";
import { Ticket } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";

const CURRENT_YEAR = new Date().getFullYear();

export function Footer() {
  const { user } = useAuth();

  return (
    <footer className="border-t border-[#E6E4DE] bg-[#F8F7F4]">
      <div className="mx-auto flex max-w-6xl flex-col justify-between gap-6 px-4 py-8 sm:flex-row sm:items-center sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#111110]">
            <Ticket className="h-3.5 w-3.5 text-[#E04F33]" />
          </span>
          <div>
            <span className="font-serif text-lg text-[#111110]">Stagepass</span>
            <p className="font-mono text-[11px] text-[#8A877F]">
              Event Ticket Booking System · Microservices Box Office
            </p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#57554F]">
          <Link to="/" className="transition hover:text-[#111110]">
            Home
          </Link>
          <Link to="/events" className="transition hover:text-[#111110]">
            Upcoming Events
          </Link>
          <Link to="/bookings" className="transition hover:text-[#111110]">
            My Bookings
          </Link>
          {user?.role === "admin" && (
            <Link to="/admin" className="transition hover:text-[#111110]">
              Admin Studio
            </Link>
          )}
        </nav>

        <p className="font-mono text-[11px] text-[#8A877F]">
          © {CURRENT_YEAR} Stagepass
        </p>
      </div>
    </footer>
  );
}
