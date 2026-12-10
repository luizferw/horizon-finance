import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq, gte, inArray, lt } from "drizzle-orm";
import { budgetPeriods, budgets, db, users } from "@horizon/db";
import { appTimeZone, JOBS } from "@/modules/jobs/runner";
import { ensureCurrentBudgetPeriods } from "./jobs";
import { listBudgetsWithProgress } from "./queries";

/**
 * December 2026: the budget-periods job ran at 00:15 UTC on the 1st, which in
 * São Paulo was still 30 November, so it ensured November and never created
 * December. Pins that the job runs in the app's zone and picks that zone's
 * month, and that the budget list carries the latest amount forward (like
 * the forecast) instead of going blank when a month's period is missing.
 */

const ZONE = "America/Sao_Paulo";
const previousTz = process.env.TZ;
let userId: string;
let budgetIds: string[];

beforeAll(async () => {
  // Node re-reads TZ on assignment; production runs with this one.
  process.env.TZ = ZONE;
  const [u] = await db.select({ id: users.id }).from(users).where(eq(users.email, "demo@horizon.local")).limit(1);
  if (!u) throw new Error("seed demo user missing — run pnpm db:seed");
  userId = u.id;
  const rows = await db.query.budgets.findMany({
    where: and(eq(budgets.userId, userId), eq(budgets.isArchived, false)),
    columns: { id: true },
  });
  budgetIds = rows.map((row) => row.id);
  if (budgetIds.length === 0) throw new Error("demo user has no budgets");
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  // Every period the tests created lies in 2040; the seed's are around today.
  await db.delete(budgetPeriods).where(gte(budgetPeriods.periodStart, "2040-01-01"));
  process.env.TZ = previousTz;
});

describe("budget-periods job", () => {
  it("is scheduled in the app's time zone", () => {
    const job = JOBS.find((candidate) => candidate.name === "budget-periods");
    expect(appTimeZone()).toBe(ZONE);
    expect(job?.timeZone).toBe(ZONE);
  });

  it("creates the local month's periods when it fires at 00:15 on the 1st", async () => {
    // 00:15 on 1 March 2040 in São Paulo (UTC−3) is 03:15 UTC.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2040-03-01T03:15:00Z"));
    await JOBS.find((candidate) => candidate.name === "budget-periods")!.run();

    const created = await db.query.budgetPeriods.findMany({
      where: and(inArray(budgetPeriods.budgetId, budgetIds), eq(budgetPeriods.periodStart, "2040-03-01")),
    });
    expect(created).toHaveLength(budgetIds.length);
    expect(created.every((period) => period.periodEnd === "2040-03-31")).toBe(true);
  });

  it("at 00:15 UTC on the 1st it is still the previous month locally — the bug the zone fixes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2040-06-01T00:15:00Z"));
    await ensureCurrentBudgetPeriods();
    const june = await db.query.budgetPeriods.findMany({
      where: and(inArray(budgetPeriods.budgetId, budgetIds), eq(budgetPeriods.periodStart, "2040-06-01")),
    });
    expect(june).toHaveLength(0);
    const may = await db.query.budgetPeriods.findMany({
      where: and(inArray(budgetPeriods.budgetId, budgetIds), eq(budgetPeriods.periodStart, "2040-05-01")),
    });
    expect(may).toHaveLength(budgetIds.length);
  });
});

describe("budget list without this month's period", () => {
  it("carries the latest planned amount forward and still counts spending", async () => {
    const before = await listBudgetsWithProgress(userId);
    const { periodStart } = before[0]!;
    const own = await db.query.budgetPeriods.findMany({
      where: and(inArray(budgetPeriods.budgetId, budgetIds), eq(budgetPeriods.periodStart, periodStart)),
    });
    expect(own.length).toBeGreaterThan(0);

    // The month's periods go missing, as they did in production in December 2026.
    await db.delete(budgetPeriods).where(inArray(budgetPeriods.id, own.map((period) => period.id)));
    try {
      const after = await listBudgetsWithProgress(userId);
      for (const budget of after) {
        if (!own.some((period) => period.budgetId === budget.id)) continue;
        const was = before.find((row) => row.id === budget.id)!;
        const previous = await db.query.budgetPeriods.findFirst({
          where: and(eq(budgetPeriods.budgetId, budget.id), lt(budgetPeriods.periodStart, periodStart)),
          orderBy: (periods, { desc }) => [desc(periods.periodStart)],
        });
        expect(budget.hasPeriod).toBe(true);
        expect(budget.carriedFrom).toBe(previous!.periodStart.slice(0, 7));
        expect(budget.plannedMinor).toBe(previous!.plannedAmountMinor);
        // Spending is the month's whether or not it had its own period.
        expect(budget.spentMinor).toBe(was.spentMinor);
      }
      expect(after.some((budget) => budget.spentMinor > 0)).toBe(true);
    } finally {
      await db.insert(budgetPeriods).values(own);
    }
  });
});
