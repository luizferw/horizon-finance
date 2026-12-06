import { describe, expect, it } from "vitest";
import { z } from "zod";
import { TOOL_BY_NAME, TOOLS } from "./registry";
import type { Scope, Tool } from "./types";

/** The tools a token with these scopes may call, as /api/mcp decides per call. */
function toolsForScopes(scopes: Scope[]): Tool[] {
  return TOOLS.filter((t) => scopes.includes(t.requiredScope));
}

/* ── schema generation + registry integrity ─────────────────────────────── */

describe("registry", () => {
  it("gives every tool a plain object input, whose shape /api/mcp publishes", () => {
    for (const t of TOOLS) {
      expect(t.input, t.name).toBeInstanceOf(z.ZodObject);
    }
  });

  it("has unique names and valid risk/scope metadata", () => {
    const names = new Set<string>();
    for (const t of TOOLS) {
      expect(names.has(t.name)).toBe(false);
      names.add(t.name);
      expect(["read", "write", "sensitive"]).toContain(t.risk);
      if (t.kind === "read") expect(t.risk).toBe("read");
      if (t.kind === "write") {
        expect(typeof t.prepare).toBe("function");
        expect(typeof t.execute).toBe("function");
      }
    }
  });

  it("filters tools by scope", () => {
    const readOnly = toolsForScopes(["finance:read"]);
    expect(readOnly.length).toBeGreaterThan(0);
    expect(readOnly.every((t) => t.kind === "read")).toBe(true);
    const withWrites = toolsForScopes(["finance:read", "transactions:write"]);
    expect(withWrites.some((t) => t.kind === "write")).toBe(true);
  });

  it("gates rule tools behind rules scopes", () => {
    const names = (scopes: Parameters<typeof toolsForScopes>[0]) =>
      new Set(toolsForScopes(scopes).map((t) => t.name));
    // No rules scopes → no rule tools at all.
    const none = names(["finance:read"]);
    expect(none.has("propose_rule")).toBe(false);
    expect(none.has("create_rule")).toBe(false);
    // read scope exposes proposing/listing but not writing.
    const ro = names(["rules:read"]);
    expect(ro.has("propose_rule")).toBe(true);
    expect(ro.has("list_rules")).toBe(true);
    expect(ro.has("create_rule")).toBe(false);
    // write scope exposes activation/run.
    const rw = names(["rules:write"]);
    expect(rw.has("create_rule")).toBe(true);
    expect(rw.has("run_rule")).toBe(true);
  });

  it("exposes the finance-native read tools through typed schemas", () => {
    const names = new Set(toolsForScopes(["finance:read"]).map((tool) => tool.name));
    for (const name of [
      "get_financial_snapshot",
      "search_transactions",
      "get_spending_breakdown",
      "get_cash_flow",
      "get_budgets",
      "get_goals",
      "get_recurring_transactions",
      "find_unusual_spending",
      "list_missing_setup_items",
    ]) {
      expect(names.has(name), name).toBe(true);
    }
    const unusual = TOOLS.find((tool) => tool.name === "find_unusual_spending")!;
    expect(unusual.input.safeParse({ limit: 9 }).success).toBe(false);
  });

  it("exposes the P0 finance-domain read tools, all gated behind finance:read", () => {
    const financeToolNames = [
      "get_position",
      "get_statement_check",
      "get_projection",
      "get_projected_commitments",
      "get_credit_cards",
      "get_card_statement",
      "get_confidence_breakdown",
      "get_purchase_plans",
      "get_purchase_plan",
      "simulate_purchase",
      "compare_payment_options",
    ];
    const names = new Set(toolsForScopes(["finance:read"]).map((tool) => tool.name));
    for (const name of financeToolNames) {
      expect(names.has(name), name).toBe(true);
      const tool = TOOL_BY_NAME.get(name)!;
      expect(tool.kind, name).toBe("read");
      expect(tool.requiredScope, name).toBe("finance:read");
    }
    // Absent finance:read, none of them are exposed.
    const withoutFinance = new Set(toolsForScopes(["rules:read"]).map((tool) => tool.name));
    for (const name of financeToolNames) {
      expect(withoutFinance.has(name), name).toBe(false);
    }
  });

  it("validates horizonDays (integer, 1..365, default 30) on the forecast-backed finance tools", () => {
    for (const name of ["get_projection", "get_projected_commitments", "get_confidence_breakdown"]) {
      const tool = TOOL_BY_NAME.get(name)!;
      expect(tool.input.parse({}), name).toEqual({ horizonDays: 30 });
      expect(tool.input.safeParse({ horizonDays: 0 }).success, name).toBe(false);
      expect(tool.input.safeParse({ horizonDays: 366 }).success, name).toBe(false);
      expect(tool.input.safeParse({ horizonDays: 1.5 }).success, name).toBe(false);
      expect(tool.input.safeParse({ horizonDays: 90 }).success, name).toBe(true);
    }
  });

  it("get_card_statement and get_purchase_plan require a uuid id", () => {
    const statement = TOOL_BY_NAME.get("get_card_statement")!;
    expect(statement.input.safeParse({ cardId: "not-a-uuid" }).success).toBe(false);
    expect(statement.input.safeParse({}).success).toBe(false);

    const plan = TOOL_BY_NAME.get("get_purchase_plan")!;
    expect(plan.input.safeParse({ id: "not-a-uuid" }).success).toBe(false);
    expect(plan.input.safeParse({}).success).toBe(false);
  });

  it("validates the simulate_purchase option shape and defaults its context", () => {
    const tool = TOOL_BY_NAME.get("simulate_purchase")!;
    const validOption = { id: "opt1", method: "credit_card" as const, amountMinor: 15000 };
    const parsed = tool.input.parse({ option: validOption });
    expect(parsed).toEqual({ option: validOption, context: { horizonDays: 30 } });

    expect(tool.input.safeParse({ option: { ...validOption, method: "crypto" } }).success).toBe(false);
    expect(tool.input.safeParse({ option: { ...validOption, amountMinor: -1 } }).success).toBe(false);
    expect(tool.input.safeParse({ option: { method: "cash", amountMinor: 100 } }).success).toBe(false); // missing id
  });

  it("bounds the compare_payment_options list to 1..10 options", () => {
    const tool = TOOL_BY_NAME.get("compare_payment_options")!;
    const option = (id: string) => ({ id, method: "pix" as const, amountMinor: 1000 });
    expect(tool.input.safeParse({ options: [] }).success).toBe(false);
    expect(tool.input.safeParse({ options: [option("a")] }).success).toBe(true);
    expect(
      tool.input.safeParse({ options: Array.from({ length: 11 }, (_, i) => option(`o${i}`)) }).success,
    ).toBe(false);
  });

  it("exposes recommend_purchase_plan as a read tool gated behind finance:read", () => {
    const names = new Set(toolsForScopes(["finance:read"]).map((tool) => tool.name));
    expect(names.has("recommend_purchase_plan")).toBe(true);
    const tool = TOOL_BY_NAME.get("recommend_purchase_plan")!;
    expect(tool.kind).toBe("read");
    expect(tool.requiredScope).toBe("finance:read");
    expect(toolsForScopes(["rules:read"]).some((t) => t.name === "recommend_purchase_plan")).toBe(false);
  });

  it("validates the recommend_purchase_plan item shape and bounds the list to 1..20 items", () => {
    const tool = TOOL_BY_NAME.get("recommend_purchase_plan")!;
    const item = (label: string) => ({ label, amount: 100 });
    expect(tool.input.safeParse({ items: [] }).success).toBe(false);
    expect(tool.input.safeParse({ items: [item("a")] }).success).toBe(true);
    expect(
      tool.input.safeParse({ items: Array.from({ length: 21 }, (_, i) => item(`i${i}`)) }).success,
    ).toBe(false);
    expect(tool.input.safeParse({ items: [{ label: "phone", amount: -1 }] }).success).toBe(false);
    expect(
      tool.input.safeParse({
        items: [{ label: "phone", amount: 1200, neededBy: "2026-12-01", maxInstallments: 12 }],
        targetDate: "2026-12-01",
      }).success,
    ).toBe(true);
  });
});

/* ── purchase plan write tools ──────────────────────────────────────────── */

describe("purchase plan write tools", () => {
  const PLAN_WRITE_TOOLS = [
    "create_purchase_plan",
    "update_purchase_plan",
    "delete_purchase_plan",
    "create_purchase_item",
    "update_purchase_item",
    "set_purchase_item_active",
    "delete_purchase_item",
  ];
  const ID = "11111111-1111-4111-8111-111111111111";

  it("registers all seven as write tools gated behind plans:write", () => {
    for (const name of PLAN_WRITE_TOOLS) {
      const tool = TOOL_BY_NAME.get(name);
      expect(tool, name).toBeDefined();
      expect(tool!.kind, name).toBe("write");
      expect(tool!.requiredScope, name).toBe("plans:write");
    }
    expect(TOOL_BY_NAME.get("delete_purchase_plan")!.risk).toBe("sensitive");
    expect(TOOL_BY_NAME.get("delete_purchase_item")!.risk).toBe("sensitive");
  });

  it("is invisible to a read-only token and visible with plans:write", () => {
    const readOnly = new Set(toolsForScopes(["finance:read"]).map((t) => t.name));
    const withPlans = new Set(toolsForScopes(["finance:read", "plans:write"]).map((t) => t.name));
    for (const name of PLAN_WRITE_TOOLS) {
      expect(readOnly.has(name), name).toBe(false);
      expect(withPlans.has(name), name).toBe(true);
    }
  });

  it("keeps a plain object input so MCP can publish its shape", () => {
    for (const name of PLAN_WRITE_TOOLS) {
      const shape = (TOOL_BY_NAME.get(name)!.input as unknown as { shape?: object }).shape;
      expect(shape && Object.keys(shape).length, name).toBeGreaterThan(0);
    }
  });

  it("requires uuid ids for plans and items", () => {
    for (const name of ["update_purchase_plan", "delete_purchase_plan", "update_purchase_item", "delete_purchase_item"]) {
      const tool = TOOL_BY_NAME.get(name)!;
      expect(tool.input.safeParse({ id: "not-a-uuid" }).success, name).toBe(false);
      expect(tool.input.safeParse({}).success, name).toBe(false);
      expect(tool.input.safeParse({ id: ID }).success, name).toBe(true);
    }
    const active = TOOL_BY_NAME.get("set_purchase_item_active")!;
    expect(active.input.safeParse({ id: "x", isActive: true }).success).toBe(false);
    expect(active.input.safeParse({ id: ID }).success).toBe(false);
    expect(active.input.safeParse({ id: ID, isActive: false }).success).toBe(true);
    const item = TOOL_BY_NAME.get("create_purchase_item")!;
    expect(item.input.safeParse({ planId: "x", name: "Crib", amount: 10 }).success).toBe(false);
  });

  it("validates plan inputs like the plan form does", () => {
    const tool = TOOL_BY_NAME.get("create_purchase_plan")!;
    expect(tool.input.parse({ name: "Layette" })).toEqual({ name: "Layette", status: "active" });
    expect(tool.input.safeParse({ name: "" }).success).toBe(false);
    expect(tool.input.safeParse({ name: "x".repeat(121) }).success).toBe(false);
    expect(tool.input.safeParse({ name: "Layette", budget: -1 }).success).toBe(false);
    expect(tool.input.safeParse({ name: "Layette", targetDate: "01/12/2026" }).success).toBe(false);
    expect(tool.input.safeParse({ name: "Layette", currencyCode: "REAL" }).success).toBe(false);
    expect(tool.input.safeParse({ name: "Layette", status: "deleted" }).success).toBe(false);
    expect(
      tool.input.safeParse({ name: "Layette", budget: 1500.5, targetDate: "2026-12-01", currencyCode: "brl" }).success,
    ).toBe(true);

    const update = TOOL_BY_NAME.get("update_purchase_plan")!;
    expect(update.input.safeParse({ id: ID, budget: null, targetDate: null }).success).toBe(true);
    expect(update.input.safeParse({ id: ID, budget: -5 }).success).toBe(false);
  });

  it("validates item inputs like the item form does", () => {
    const tool = TOOL_BY_NAME.get("create_purchase_item")!;
    expect(tool.input.parse({ planId: ID, name: "Crib", amount: 899.9 })).toEqual({
      planId: ID,
      name: "Crib",
      amount: 899.9,
      installments: 1,
    });
    expect(tool.input.safeParse({ planId: ID, name: "Crib" }).success).toBe(false);
    expect(tool.input.safeParse({ planId: ID, name: "Crib", amount: -1 }).success).toBe(false);
    expect(tool.input.safeParse({ planId: ID, name: "Crib", amount: 1, installments: 0 }).success).toBe(false);
    expect(tool.input.safeParse({ planId: ID, name: "Crib", amount: 1, installments: 2.5 }).success).toBe(false);
    expect(tool.input.safeParse({ planId: ID, name: "Crib", amount: 1, purchaseDate: "2026-13" }).success).toBe(false);

    const update = TOOL_BY_NAME.get("update_purchase_item")!;
    expect(update.input.safeParse({ id: ID, account: null, purchaseDate: null }).success).toBe(true);
    expect(update.input.safeParse({ id: ID, installments: 0 }).success).toBe(false);
  });
});
