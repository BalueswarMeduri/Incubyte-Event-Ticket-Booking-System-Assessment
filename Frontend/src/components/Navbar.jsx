import { NavLink, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Ticket, CalendarDays, SlidersHorizontal, LogOut, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";

export function Navbar() {
  const { user, logout } = useAuth();

  const navItems = [
    { to: "/", label: "Upcoming Events", icon: CalendarDays, end: true },
    { to: "/bookings", label: "My Bookings", icon: Ticket },
    ...(user?.role === "admin"
      ? [{ to: "/admin", label: "Admin Studio", icon: SlidersHorizontal }]
      : []),
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#E6E4DE] bg-[#F8F7F4]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          to="/"
          aria-label="Stagepass home"
          className="group flex items-center gap-2.5"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#111110] text-[#F8F7F4] transition-transform duration-200 group-hover:scale-105">
            <Ticket className="h-4 w-4 text-[#E04F33]" />
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-serif text-xl tracking-tight text-[#111110]">
              Stagepass
            </span>
            <span className="hidden font-mono text-[10px] tracking-widest text-[#8A877F] uppercase sm:inline">
              Box Office
            </span>
          </div>
        </Link>

        {user && (
          <nav className="flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                      isActive
                        ? "text-[#111110]"
                        : "text-[#57554F] hover:text-[#111110]"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="nav-pill"
                          transition={{ type: "spring", stiffness: 420, damping: 34 }}
                          className="absolute inset-0 rounded-lg border border-[#E6E4DE] bg-white shadow-xs"
                        />
                      )}
                      <Icon className="relative z-10 h-3.5 w-3.5" />
                      <span className="relative z-10">{item.label}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        )}

        <div className="flex items-center gap-3">
          {user ? (
            <>
              <div className="hidden items-center gap-2 rounded-full border border-[#E6E4DE] bg-white px-3 py-1 sm:flex">
                <span className="text-xs font-medium text-[#111110]">
                  {user.name}
                </span>
                {user.role === "admin" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#111110] px-2 py-0.5 font-mono text-[10px] font-medium text-[#F8F7F4] uppercase">
                    <ShieldCheck className="h-2.5 w-2.5 text-[#E04F33]" />
                    Admin
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E4DE] bg-white px-3 py-1.5 text-xs font-medium text-[#57554F] transition hover:border-[#111110] hover:text-[#111110]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="rounded-lg bg-[#111110] px-3.5 py-1.5 text-xs font-medium text-[#F8F7F4] transition hover:bg-[#2A2926]"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
