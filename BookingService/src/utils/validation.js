export function parsePositiveInt(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export function validateCreateEventPayload(body) {
  const {
    event_code,
    name,
    venue,
    category,
    event_date,
    ticket_price,
    total_seats,
  } = body ?? {};

  const price = Number(ticket_price);
  const seats = parsePositiveInt(total_seats);

  if (
    typeof event_code !== "string" ||
    !event_code.trim() ||
    typeof name !== "string" ||
    !name.trim() ||
    typeof venue !== "string" ||
    !venue.trim() ||
    typeof category !== "string" ||
    !category.trim() ||
    !event_date ||
    Number.isNaN(Date.parse(event_date)) ||
    Number.isNaN(price) ||
    price < 0 ||
    !seats
  ) {
    return { error: "Invalid or missing event fields" };
  }

  return {
    data: {
      event_code: event_code.trim(),
      name: name.trim(),
      venue: venue.trim(),
      category: category.trim(),
      event_date,
      ticket_price: price,
      total_seats: seats,
    },
  };
}
