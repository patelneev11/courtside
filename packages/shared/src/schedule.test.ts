import { describe, expect, it } from "vitest";
import { dayOfWeekOf, occursOn, todayIn, weekOf } from "./schedule";

describe("schedule", () => {
  it("knows the weekday of a date", () => {
    expect(dayOfWeekOf("2026-12-20")).toBe(0); // Sunday
    expect(dayOfWeekOf("2026-12-22")).toBe(2); // Tuesday
  });

  const tuesThurs = { daysOfWeek: [2, 4], startsOn: "2027-01-05", endsOn: "2027-01-28" };

  it("occurs on matching weekdays inside the date range", () => {
    expect(occursOn(tuesThurs, "2027-01-05")).toBe(true); // first Tuesday
    expect(occursOn(tuesThurs, "2027-01-07")).toBe(true); // Thursday
    expect(occursOn(tuesThurs, "2027-01-06")).toBe(false); // Wednesday
    expect(occursOn(tuesThurs, "2026-12-29")).toBe(false); // Tuesday before start
    expect(occursOn(tuesThurs, "2027-02-02")).toBe(false); // Tuesday after end
    expect(occursOn({ ...tuesThurs, endsOn: null }, "2027-06-01")).toBe(true); // open-ended
  });

  it("gives today in the coach's timezone", () => {
    const now = new Date("2026-12-21T03:00:00Z"); // still Dec 20 in Chicago
    expect(todayIn("America/Chicago", now)).toBe("2026-12-20");
    expect(todayIn("UTC", now)).toBe("2026-12-21");
  });

  it("returns the Sunday-to-Saturday week", () => {
    expect(weekOf("2026-12-23")).toEqual([
      "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26",
    ]);
  });
});
