// studyDays.js - ALL calendar-day maths for study plans, in plain JavaScript.
// No database, no model: tests can check every date rule without Gemini or MongoDB.
//
// Rules (from the assignment):
//   - days are INCLUSIVE calendar days in UTC: today AND the deadline day both count
//     (deadline 4 days after today -> 5 days; deadline today -> 1 day)
//   - a deadline before today is rejected
//   - a plan longer than 30 days is rejected
import { AppError } from "./AppError.js";

export const MAX_PLAN_DAYS = 30;
export const MAX_HOURS_PER_DAY = 24;
const MS_PER_DAY = 86_400_000;

// "Which UTC calendar day is this?" as a whole number. The time of day is thrown away on purpose:
// a deadline of 2026-12-17T23:59Z and one of 2026-12-17T00:00Z are the SAME day.
const utcDayNumber = (date) => Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / MS_PER_DAY);
const dayNumberToIso = (n) => new Date(n * MS_PER_DAY).toISOString().slice(0, 10); // "YYYY-MM-DD"

// Money-style rounding: 1.5 * 5 = 7.5, but 0.1 * 3 = 0.30000000000000004 in floating point.
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * @param {{ deadline: Date, hoursPerDay: number }} goal  values read from MongoDB, never from the client
 * @param {Date} [now]  injectable clock, so tests can pretend it is any day
 * @returns {{ days: number, availableHours: number, startDate: string, endDate: string, dates: string[] }}
 * @throws {AppError} 400 when the goal cannot be planned
 */
export function computeSchedule({ deadline, hoursPerDay }, now = new Date()) {
  if (!(deadline instanceof Date) || Number.isNaN(deadline.getTime())) {
    throw new AppError(400, "The goal has no valid deadline.");
  }
  if (typeof hoursPerDay !== "number" || !Number.isFinite(hoursPerDay) || hoursPerDay <= 0 || hoursPerDay > MAX_HOURS_PER_DAY) {
    throw new AppError(400, `The goal's hoursPerDay must be a number greater than 0 and at most ${MAX_HOURS_PER_DAY}.`);
  }

  const today = utcDayNumber(now);
  const last = utcDayNumber(deadline);
  const days = last - today + 1; // +1 because BOTH ends count

  if (days < 1) {
    throw new AppError(400, "The goal's deadline has already passed. Update the deadline to generate a plan.");
  }
  if (days > MAX_PLAN_DAYS) {
    throw new AppError(400, `The deadline is ${days} days away; plans are limited to ${MAX_PLAN_DAYS} days. Choose a nearer deadline.`);
  }

  return {
    days,
    availableHours: round2(days * hoursPerDay),
    startDate: dayNumberToIso(today),
    endDate: dayNumberToIso(last),
    dates: Array.from({ length: days }, (_, i) => dayNumberToIso(today + i)),
  };
}
