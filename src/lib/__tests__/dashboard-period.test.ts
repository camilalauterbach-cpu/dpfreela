import { describe, it, expect } from "vitest";
import { overlapsPeriod, presetPeriod, countByStatus } from "@/lib/dashboard-period";

const dec = { from: "2026-12-01", to: "2026-12-31" };
describe("dashboard period", () => {
  it("counts a record that overlaps the period", () => {
    expect(overlapsPeriod("2026-11-20", "2026-12-03", dec)).toBe(true);
  });
  it("excludes a record that ended before the period", () => {
    expect(overlapsPeriod("2026-07-22", "2026-10-28", dec)).toBe(false);
  });
  it("excludes a record that starts after the period", () => {
    expect(overlapsPeriod("2027-01-04", "2027-01-10", dec)).toBe(false);
  });
  it("counts a running record without end date", () => {
    expect(overlapsPeriod("2026-10-01", null, dec)).toBe(true);
  });
  it("counts everything when no period is chosen", () => {
    expect(overlapsPeriod(null, null, { from: null, to: null })).toBe(true);
  });
  it("this month preset covers the whole month", () => {
    expect(presetPeriod("mes", new Date(Date.UTC(2026, 11, 10)))).toEqual(dec);
  });
  it("groups by status", () => {
    expect(countByStatus([{ status: "active" }, { status: "active" }, { status: "completed" }])).toEqual({ active: 2, completed: 1 });
  });
});
