import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, CalendarDays, Ticket } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { FeatureShowcaseCards } from "../components/FeatureShowcaseCards.jsx";

export function HomePage() {
  const { user } = useAuth();

  return (
    <main>
      {/* Hero Section */}
      <section className="mx-auto max-w-6xl mt-16 px-4 pt-5 pb-16 sm:px-6 sm:pt-20 sm:pb-24">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-7 lg:col-span-7"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[#E6E4DE] bg-white px-3.5 py-1 font-mono text-[11px] tracking-wider text-[#57554F] uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E04F33]" />
              Stagepass Box Office · Season 2026
            </div>

            <h1 className="font-serif text-5xl leading-[1.02] tracking-tight text-[#111110] sm:text-6xl lg:text-7xl">
              Every seat,
              <br />
              <span className="italic text-[#E04F33]">held without doubt.</span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[#57554F] sm:text-lg">
              Discover concerts, design summits, and live shows. Browse real-time
              availability, reserve multiple seats in one pass, and manage
              cancellations effortlessly.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/events"
                className="inline-flex items-center gap-2 rounded-xl bg-[#111110] px-5 py-3 text-sm font-medium text-[#F8F7F4] transition hover:bg-[#E04F33]"
              >
                <CalendarDays className="h-4 w-4" />
                <span>Browse Upcoming Events</span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              {user ? (
                <Link
                  to="/bookings"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E6E4DE] bg-white px-5 py-3 text-sm font-medium text-[#111110] transition hover:border-[#111110]"
                >
                  <Ticket className="h-4 w-4 text-[#E04F33]" />
                  <span>My Bookings</span>
                </Link>
              ) : (
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E6E4DE] bg-white px-5 py-3 text-sm font-medium text-[#111110] transition hover:border-[#111110]"
                >
                  <span>Sign In / Register</span>
                </Link>
              )}
            </div>
          </motion.div>

          {/* Architectural Ticket Pass Showcase */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5"
          >
            <div className="overflow-hidden rounded-3xl border border-[#E6E4DE] bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-dashed border-[#E6E4DE] bg-[#F8F7F4]/60 px-6 py-4">
                <div>
                  <span className="block font-mono text-[10px] tracking-widest text-[#8A877F] uppercase">
                    Featured Pass
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#111110]">
                    EVT-LIVE-2026
                  </span>
                </div>
                <span className="rounded-full bg-[#147A53]/10 px-3 py-1 font-mono text-[11px] font-medium text-[#147A53]">
                  INSTANT ISSUE
                </span>
              </div>

              <div className="space-y-5 p-6">
                <div>
                  <p className="text-xs font-medium text-[#E04F33] uppercase">
                    Main Stage · Live Music
                  </p>
                  <h2 className="mt-1 font-serif text-3xl text-[#111110]">
                    Midnight Jazz Sessions
                  </h2>
                  <p className="mt-1 text-xs text-[#57554F]">
                    Blue Note Hall · Doors open 7:30 PM
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-3 rounded-2xl border border-[#E6E4DE] bg-[#F8F7F4] p-4">
                  <div>
                    <span className="block text-[10px] text-[#8A877F] uppercase">
                      Access
                    </span>
                    <span className="mt-0.5 block font-mono text-xs font-semibold text-[#111110]">
                      GENERAL
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[#8A877F] uppercase">
                      Seat Lock
                    </span>
                    <span className="mt-0.5 block font-mono text-xs font-semibold text-[#111110]">
                      ATOMIC
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="block text-[10px] text-[#8A877F] uppercase">
                      Cancel
                    </span>
                    <span className="mt-0.5 block font-mono text-xs font-semibold text-[#147A53]">
                      1-CLICK
                    </span>
                  </div>
                </div>

                <Link
                  to="/events"
                  className="flex w-full items-center justify-between rounded-xl bg-[#F2F0EA] px-4 py-2.5 text-xs font-medium text-[#111110] transition hover:bg-[#111110] hover:text-white"
                >
                  <span>Explore live schedule</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <FeatureShowcaseCards />
    </main>
  );
}
