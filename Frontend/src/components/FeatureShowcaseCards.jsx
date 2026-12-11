import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Lock, Check, MailCheck, Fingerprint, ArrowRight } from "lucide-react";

const SEATS = ["A1", "A2", "A3", "A4", "A5", "A6"];

function SeatLockPreview() {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setStep((s) => (s + 1) % 4);
    }, 1500);
    return () => clearInterval(id);
  }, []);

  // step 0: all open, step 1: A2/A3 locking via Redis, step 2: A2/A3 committed in PG, step 3: A5 locking
  const lockingSeats = step === 1 ? ["A2", "A3"] : step === 3 ? ["A5"] : [];
  const reservedSeats = step >= 2 ? ["A2", "A3"] : [];

  return (
    <div className="rounded-xl border border-[#E6E4DE] bg-[#F8F7F4] p-3.5">
      <div className="mb-2.5 flex items-center justify-between font-mono text-[10px]">
        <span className="flex items-center gap-1.5 text-[#57554F]">
          <motion.span
            animate={{ scale: lockingSeats.length > 0 ? [1, 1.35, 1] : 1 }}
            transition={{ duration: 0.8, repeat: Infinity }}
            className={`h-1.5 w-1.5 rounded-full ${
              lockingSeats.length > 0 ? "bg-[#E04F33]" : "bg-[#147A53]"
            }`}
          />
          {lockingSeats.length > 0 ? "REDIS LOCK ACTIVE" : "PG TRANSACTION SAFE"}
        </span>
        <span className="text-[#8A877F]">
          {6 - reservedSeats.length}/6 FREE
        </span>
      </div>

      <div className="grid grid-cols-6 gap-1.5">
        {SEATS.map((seat) => {
          const isLocking = lockingSeats.includes(seat);
          const isReserved = reservedSeats.includes(seat);

          return (
            <motion.div
              key={seat}
              animate={{
                scale: isLocking ? [1, 1.07, 1] : 1,
              }}
              transition={{ duration: 0.45 }}
              className={`flex h-8 items-center justify-center rounded-lg border font-mono text-[10px] font-medium transition-colors ${
                isLocking
                  ? "border-[#E04F33] bg-[#E04F33]/12 text-[#E04F33]"
                  : isReserved
                  ? "border-[#111110] bg-[#111110] text-white"
                  : "border-[#E6E4DE] bg-white text-[#57554F]"
              }`}
            >
              {isLocking ? <Lock className="h-3 w-3" /> : seat}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function IdempotencyPreview() {
  const [isRetry, setIsRetry] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      setIsRetry((r) => !r);
    }, 2000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="rounded-xl border border-[#E6E4DE] bg-[#F8F7F4] p-3.5 font-mono text-[10px]">
      <div className="flex items-center justify-between text-[#57554F]">
        <span className="flex items-center gap-1.5">
          <Fingerprint className="h-3.5 w-3.5 text-[#E04F33]" />
          <span>uuid: 9f4c…a21e</span>
        </span>
        <span className="rounded bg-white px-1.5 py-0.5 text-[9px] text-[#8A877F]">
          HEADER
        </span>
      </div>

      <div className="mt-2.5 flex items-center justify-between rounded-lg border border-[#E6E4DE] bg-white px-2.5 py-2">
        <motion.span
          key={isRetry ? "retry" : "first"}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-[#111110]"
        >
          {isRetry ? "Retry #2 (same key)" : "Request #1"}
        </motion.span>
        <motion.span
          key={isRetry ? "200" : "201"}
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-semibold ${
            isRetry
              ? "bg-[#147A53]/10 text-[#147A53]"
              : "bg-[#111110] text-white"
          }`}
        >
          <Check className="h-2.5 w-2.5" />
          {isRetry ? "200 REPLAYED" : "201 CREATED"}
        </motion.span>
      </div>
    </div>
  );
}

function OutboxPipelinePreview() {
  const [stage, setStage] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setStage((s) => (s + 1) % 3);
    }, 1600);
    return () => clearInterval(id);
  }, []);

  const stages = ["OUTBOX", "REDIS Q", "EMAIL"];

  return (
    <div className="rounded-xl border border-[#E6E4DE] bg-[#F8F7F4] p-3.5 font-mono text-[10px]">
      <div className="mb-2.5 flex items-center justify-between text-[#57554F]">
        <span className="flex items-center gap-1.5">
          <MailCheck className="h-3.5 w-3.5 text-[#147A53]" />
          <span>{stage === 2 ? "Confirmation Delivered" : "Relay Active (5s)"}</span>
        </span>
        <span className="text-[#8A877F]">ETHEREAL</span>
      </div>

      <div className="flex items-center justify-between gap-1.5">
        {stages.map((label, idx) => {
          const active = stage === idx;
          const completed = stage > idx || (stage === 2 && idx === 2);

          return (
            <div key={label} className="flex flex-1 items-center gap-1.5">
              <motion.div
                animate={{
                  scale: active ? 1.04 : 1,
                }}
                transition={{ duration: 0.25 }}
                className={`flex w-full items-center justify-center rounded-lg border py-1.5 text-[9px] font-semibold transition-colors ${
                  completed && idx === 2
                    ? "border-[#147A53] bg-[#147A53] text-white"
                    : active
                    ? "border-[#E04F33] bg-[#E04F33]/12 text-[#E04F33]"
                    : completed
                    ? "border-[#111110] bg-[#111110] text-white"
                    : "border-[#E6E4DE] bg-white text-[#8A877F]"
                }`}
              >
                {label}
              </motion.div>
              {idx < stages.length - 1 && (
                <ArrowRight className="h-3 w-3 shrink-0 text-[#B5B2AA]" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const FEATURE_CARDS = [
  {
    tag: "01 · CONCURRENCY",
    title: "Atomic Seat Locking",
    description:
      "Concurrent bookings are coordinated with distributed locks and PostgreSQL transactions so seats are never oversold.",
    Preview: SeatLockPreview,
  },
  {
    tag: "02 · RELIABILITY",
    title: "Idempotent Checkout",
    description:
      "Every booking attempt generates a client UUID key so network retries never create duplicate reservations.",
    Preview: IdempotencyPreview,
  },
  {
    tag: "03 · DELIVERY",
    title: "Instant Confirmations",
    description:
      "Reliable outbox delivery dispatches confirmation and cancellation emails the moment your reservation settles.",
    Preview: OutboxPipelinePreview,
  },
];

export function FeatureShowcaseCards() {
  return (
    <section className="border-t border-[#E6E4DE] bg-white/70">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="mb-8 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] tracking-widest text-[#E04F33] uppercase">
              Under The Hood
            </p>
            <h2 className="mt-1 font-serif text-3xl text-[#111110]">
              Built for zero-oversell precision
            </h2>
          </div>
          <p className="font-mono text-xs text-[#8A877F]">
            Live interactive telemetry preview
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {FEATURE_CARDS.map((card, idx) => {
            const { Preview } = card;
            return (
              <motion.article
                key={card.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  duration: 0.35,
                  delay: idx * 0.08,
                  ease: [0.22, 1, 0.36, 1],
                }}
                whileHover={{ y: -4 }}
                className="group flex flex-col justify-between rounded-2xl border border-[#E6E4DE] bg-white p-5 transition-shadow hover:shadow-md"
              >
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <span className="font-mono text-[10px] font-medium tracking-wider text-[#8A877F] uppercase">
                      {card.tag}
                    </span>
                    <span className="h-1.5 w-1.5 rounded-full bg-[#E04F33] opacity-60 transition group-hover:opacity-100" />
                  </div>

                  <Preview />

                  <h3 className="mt-5 text-base font-semibold text-[#111110]">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#57554F]">
                    {card.description}
                  </p>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
