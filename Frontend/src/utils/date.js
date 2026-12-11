export function formatEventDate(dateStr) {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) {
    return dateStr;
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function isPastDate(dateStr, referenceMs) {
  if (!dateStr) {
    return false;
  }
  const time = new Date(dateStr).getTime();
  return !Number.isNaN(time) && time <= referenceMs;
}
