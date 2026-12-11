import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, KeyRound, Mail, Lock, User, Shield } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";

export function AuthPage({ initialMode = "login" }) {
  const [mode, setMode] = useState(initialMode);
  const [isAdminSignup, setIsAdminSignup] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adminKey, setAdminKey] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      if (mode === "login") {
        await login({ email, password });
      } else {
        await register({
          name,
          email,
          password,
          key: isAdminSignup ? adminKey : undefined,
        });
      }
      navigate("/events");
    } catch (err) {
      setError(err.message || "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-12">
      {/* Left editorial showcase */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="space-y-8 lg:col-span-6"
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-[#E6E4DE] bg-white px-3 py-1 font-mono text-[11px] tracking-wider text-[#57554F] uppercase">
          <span className="h-1.5 w-1.5 rounded-full bg-[#E04F33]" />
          Instant Seat Reservation
        </div>

        <div className="space-y-4">
          <h1 className="font-serif text-5xl leading-[1.04] tracking-tight text-[#111110] sm:text-6xl">
            Live experiences,
            <br />
            <span className="italic text-[#E04F33]">reserved with precision.</span>
          </h1>
          <p className="max-w-md text-base leading-relaxed text-[#57554F]">
            Discover upcoming concerts, conferences, and curated nights. Real-time seat
            availability backed by atomic reservations and instant confirmations.
          </p>
        </div>

        {/* Architectural Ticket Preview Card */}
        <div className="max-w-md overflow-hidden rounded-2xl border border-[#E6E4DE] bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-dashed border-[#E6E4DE] px-5 py-3.5">
            <span className="font-mono text-xs font-medium text-[#8A877F]">
              EVT-2026-08
            </span>
            <span className="rounded-full bg-[#147A53]/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#147A53]">
              CONFIRMED PASS
            </span>
          </div>
          <div className="grid grid-cols-3 gap-4 px-5 py-4">
            <div className="col-span-2">
              <p className="text-xs text-[#8A877F]">Featured Venue</p>
              <p className="mt-0.5 font-semibold text-[#111110]">
                Symphony Hall · Main Stage
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#8A877F]">Admit</p>
              <p className="mt-0.5 font-mono font-semibold text-[#111110]">02 SEATS</p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Right form card */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        className="lg:col-span-6 lg:pl-8"
      >
        <div className="mx-auto max-w-md rounded-2xl border border-[#E6E4DE] bg-white p-6 shadow-xs sm:p-8">
          <div className="mb-6 grid grid-cols-2 rounded-xl bg-[#F2F0EA] p-1">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
              }}
              className={`rounded-lg py-2 text-sm font-medium transition ${
                mode === "login"
                  ? "bg-white text-[#111110] shadow-xs"
                  : "text-[#57554F] hover:text-[#111110]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
              }}
              className={`rounded-lg py-2 text-sm font-medium transition ${
                mode === "register"
                  ? "bg-white text-[#111110] shadow-xs"
                  : "text-[#57554F] hover:text-[#111110]"
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <AnimatePresence initial={false}>
              {mode === "register" && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <label className="block text-xs font-medium text-[#57554F]">
                    Full Name
                    <div className="relative mt-1.5">
                      <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A877F]" />
                      <input
                        type="text"
                        required={mode === "register"}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Alex Rivera"
                        className="w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/60 py-2.5 pr-3 pl-9 text-sm text-[#111110] outline-none transition focus:border-[#111110] focus:bg-white"
                      />
                    </div>
                  </label>
                </motion.div>
              )}
            </AnimatePresence>

            <label className="block text-xs font-medium text-[#57554F]">
              Email Address
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A877F]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/60 py-2.5 pr-3 pl-9 text-sm text-[#111110] outline-none transition focus:border-[#111110] focus:bg-white"
                />
              </div>
            </label>

            <label className="block text-xs font-medium text-[#57554F]">
              Password
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A877F]" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/60 py-2.5 pr-3 pl-9 text-sm text-[#111110] outline-none transition focus:border-[#111110] focus:bg-white"
                />
              </div>
            </label>

            {mode === "register" && (
              <div className="space-y-3 pt-1">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#57554F]">
                  <input
                    type="checkbox"
                    checked={isAdminSignup}
                    onChange={(e) => setIsAdminSignup(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-[#D4D1C8] accent-[#111110]"
                  />
                  <Shield className="h-3.5 w-3.5 text-[#8A877F]" />
                  <span>Register as an Event Admin</span>
                </label>

                <AnimatePresence initial={false}>
                  {isAdminSignup && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <label className="block text-xs font-medium text-[#57554F]">
                        Admin Secret Key
                        <div className="relative mt-1.5">
                          <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A877F]" />
                          <input
                            type="password"
                            required={isAdminSignup}
                            value={adminKey}
                            onChange={(e) => setAdminKey(e.target.value)}
                            placeholder="Enter admin key"
                            className="w-full rounded-xl border border-[#E6E4DE] bg-[#F8F7F4]/60 py-2.5 pr-3 pl-9 font-mono text-sm text-[#111110] outline-none transition focus:border-[#111110] focus:bg-white"
                          />
                        </div>
                      </label>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#111110] px-4 py-2.5 text-sm font-medium text-[#F8F7F4] transition hover:bg-[#262522] disabled:opacity-60"
            >
              <span>
                {submitting
                  ? "Please wait..."
                  : mode === "login"
                  ? "Sign In"
                  : "Create Account"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
}
