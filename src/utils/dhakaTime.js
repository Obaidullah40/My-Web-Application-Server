// Bangladesh time (Asia/Dhaka) is UTC+6 all year (no daylight saving), so a fixed offset is exact.
// Dates typed in the admin panel ("2026-07-02") are stored as midnight UTC of that day.
// These helpers make "today", "end of the due day", months and years follow Dhaka time,
// whatever time zone the server itself runs in.
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

// { year, month (1-12), day } of a moment, as a calendar in Dhaka shows it.
function dhakaParts(date = new Date()) {
  const shifted = new Date(new Date(date).getTime() + DHAKA_OFFSET_MS);
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() };
}

// Today's Dhaka date, stored the same way as a typed date (midnight UTC).
function dhakaToday(now = new Date()) {
  const { year, month, day } = dhakaParts(now);
  return new Date(Date.UTC(year, month - 1, day));
}

// The last moment (23:59:59.999 Dhaka time) of a typed calendar date.
function endOfDhakaDay(dateOnly) {
  const d = new Date(dateOnly);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999) - DHAKA_OFFSET_MS);
}

module.exports = { DHAKA_OFFSET_MS, dhakaParts, dhakaToday, endOfDhakaDay };
