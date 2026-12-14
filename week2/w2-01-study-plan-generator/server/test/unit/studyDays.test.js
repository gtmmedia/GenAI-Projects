import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSchedule, MAX_PLAN_DAYS } from "../../src/utils/studyDays.js";
import { AppError } from "../../src/utils/AppError.js";

const NOW = new Date("2026-12-13T15:30:00Z");
const at = (iso) => new Date(iso);
const bad = (goal, now = NOW) => assert.throws(() => computeSchedule(goal, now), (e) => e instanceof AppError && e.status === 400);

test("deadline FOUR days after today, 1.5 h/day -> 5 inclusive days and a 7.5-hour budget", () => {
  const s = computeSchedule({ deadline: at("2026-12-17T00:00:00Z"), hoursPerDay: 1.5 }, NOW);
  assert.equal(s.days, 5);
  assert.equal(s.availableHours, 7.5);
  assert.equal(s.startDate, "2026-12-13");
  assert.equal(s.endDate, "2026-12-17");
  assert.deepEqual(s.dates, ["2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"]);
});

test("deadline TODAY -> a one-day plan, whatever the time of day", () => {
  for (const deadline of ["2026-12-13T00:00:00Z", "2026-12-13T09:00:00Z", "2026-12-13T23:59:59.999Z"]) {
    const s = computeSchedule({ deadline: at(deadline), hoursPerDay: 1.5 }, NOW);
    assert.equal(s.days, 1, deadline);
    assert.equal(s.availableHours, 1.5);
  }
});

test("the CLOCK's time of day does not matter either: 00:00 and 23:59 today give the same answer", () => {
  const goal = { deadline: at("2026-12-17T00:00:00Z"), hoursPerDay: 2 };
  assert.equal(computeSchedule(goal, at("2026-12-13T00:00:00Z")).days, 5);
  assert.equal(computeSchedule(goal, at("2026-12-13T23:59:59.999Z")).days, 5);
  assert.equal(computeSchedule(goal, at("2026-12-14T00:00:00Z")).days, 4); // a new UTC day started
});

test("a deadline that is YESTERDAY (even one second before today) is rejected", () => {
  bad({ deadline: at("2026-12-12T23:59:59Z"), hoursPerDay: 1.5 });
  assert.throws(() => computeSchedule({ deadline: at("2026-12-01T00:00:00Z"), hoursPerDay: 1.5 }, NOW), /already passed/);
});

test("30 days is the maximum: today+29 -> 30 days OK; today+30 -> 31 days rejected", () => {
  assert.equal(MAX_PLAN_DAYS, 30);
  assert.equal(computeSchedule({ deadline: at("2027-01-11T00:00:00Z"), hoursPerDay: 1 }, NOW).days, 30);
  assert.throws(() => computeSchedule({ deadline: at("2027-01-12T00:00:00Z"), hoursPerDay: 1 }, NOW), (e) => e.status === 400 && /31 days/.test(e.message));
});

test("calendar boundaries: month/year change and a leap day are counted correctly", () => {
  assert.equal(computeSchedule({ deadline: at("2027-01-02T00:00:00Z"), hoursPerDay: 1 }, at("2026-12-30T10:00:00Z")).days, 4); // 30, 31, 1, 2
  assert.equal(computeSchedule({ deadline: at("2028-03-01T00:00:00Z"), hoursPerDay: 1 }, at("2028-02-27T10:00:00Z")).days, 4); // 27, 28, 29(leap), 1
  assert.equal(computeSchedule({ deadline: at("2027-03-01T00:00:00Z"), hoursPerDay: 1 }, at("2027-02-27T10:00:00Z")).days, 3); // no leap day in 2027
});

test("the rule is UTC, not the student's timezone: 23:30 in New York is already the NEXT day in UTC", () => {
  const s = computeSchedule({ deadline: at("2026-12-17T23:30:00-05:00"), hoursPerDay: 1 }, NOW); // = 2026-12-18T04:30Z
  assert.equal(s.endDate, "2026-12-18");
  assert.equal(s.days, 6);
});

test("available hours are rounded like money (no 0.30000000000000004)", () => {
  assert.equal(computeSchedule({ deadline: at("2026-12-15T00:00:00Z"), hoursPerDay: 0.1 }, NOW).availableHours, 0.3);
  assert.equal(computeSchedule({ deadline: at("2027-01-11T00:00:00Z"), hoursPerDay: 0.25 }, NOW).availableHours, 7.5);
  assert.equal(computeSchedule({ deadline: at("2026-12-15T00:00:00Z"), hoursPerDay: 24 }, NOW).availableHours, 72);
});

for (const hoursPerDay of [0, -1, NaN, Infinity, 25, "2", null, undefined]) {
  test(`invalid hoursPerDay ${String(hoursPerDay)} -> 400`, () => bad({ deadline: at("2026-12-17T00:00:00Z"), hoursPerDay }));
}
for (const [label, deadline] of [["undefined", undefined], ["a string, not a Date", "2026-12-17"], ["Invalid Date", new Date("nope")], ["null", null]]) {
  test(`invalid deadline (${label}) -> 400`, () => bad({ deadline, hoursPerDay: 1.5 }));
}

test("it is a pure function: same input, same output; the clock defaults to the real time", () => {
  const goal = { deadline: at("2026-12-17T00:00:00Z"), hoursPerDay: 1.5 };
  assert.deepEqual(computeSchedule(goal, NOW), computeSchedule(goal, NOW));
  assert.ok(computeSchedule({ deadline: new Date(Date.now() + 2 * 86_400_000), hoursPerDay: 1 }).days >= 2);
});
