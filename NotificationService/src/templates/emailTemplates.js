export function buildEmailContent(message) {
  const payload = message?.payload ?? {};
  if (!payload.userEmail) {
    return null;
  }

  if (message.eventType === "BOOKING_CREATED") {
    return {
      to: payload.userEmail,
      subject: `Booking Confirmed (#${payload.bookingId})`,
      text: `Your booking #${payload.bookingId} for ${payload.eventName || "your event"} is confirmed. Tickets: ${payload.tickets}. Total: $${payload.totalPrice ?? "0.00"}.`,
    };
  }

  if (message.eventType === "BOOKING_CANCELLED") {
    return {
      to: payload.userEmail,
      subject: `Booking Cancelled (#${payload.bookingId})`,
      text: `Your booking #${payload.bookingId} has been cancelled and ${payload.tickets} ticket(s) have been released.`,
    };
  }

  return null;
}
