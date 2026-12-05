import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  accounts,
  automationRules,
  categories,
  db,
  importFiles,
  openFinanceAccountLinks,
  openFinanceConnections,
  tags,
  transactions,
  userSettings,
  users,
} from "@kosh/db";
import type { ToolContext, WriteTool } from "../types";
import { recomputeAccountBalances } from "@/modules/accounts/queries";
import { commitImportCore, uploadImportCore } from "@/modules/imports/mutations";
import { ledgerWritesTools } from "./ledger-writes";

/**
 * Every ledger write tool, executed the way the MCP endpoint runs it:
 * parse → prepare → execute the prepared payload. Each test works on its own
 * user, removed (with everything it owns, by cascade) in afterAll.
 */
const stamp = randomUUID();
const userId = `ledger_writes_${stamp}`;
const ctx: ToolContext = {
  userId,
  currency: "BRL",
  scopes: ["finance:read", "transactions:write", "reviews:write", "rules:write", "automations:write", "settings:write"],
};

const tool = (name: string) => {
  const found = ledgerWritesTools.find((t) => t.name === name);
  if (!found) throw new Error(`missing tool ${name}`);
  return found as WriteTool;
};

async function run(name: string, args: Record<string, unknown>) {
  const t = tool(name);
  const prepared = await t.prepare(ctx, t.input.parse(args));
  const result = await t.execute(ctx, prepared.payload, randomUUID());
  return { prepared, result, data: (result as { data?: unknown }).data as Record<string, unknown> };
}

let bankId: string;
let walletId: string;

beforeAll(async () => {
  await db.insert(users).values({ id: userId, name: "Ledger writes probe", email: `${userId}@kosh.test` });
  const [bank] = await db
    .insert(accounts)
    .values({ userId, name: "Probe Bank", type: "asset", currencyCode: "BRL", openingBalanceMinor: 100_000, currentBalanceMinor: 100_000 })
    .returning();
  const [wallet] = await db
    .insert(accounts)
    .values({ userId, name: "Probe Wallet", type: "wallet", currencyCode: "BRL", openingBalanceMinor: 0, currentBalanceMinor: 0 })
    .returning();
  bankId = bank!.id;
  walletId = wallet!.id;
});

afterAll(async () => {
  await db.delete(users).where(eq(users.id, userId));
});

async function balance(accountId: string) {
  const row = await db.query.accounts.findFirst({ where: eq(accounts.id, accountId) });
  return row!.currentBalanceMinor;
}

describe("categories and tags", () => {
  it("creates a category and a tag, and reports an existing one without writing", async () => {
    const cat = await run("create_category", { name: "Groceries" });
    expect(cat.data.created).toBe(true);
    const again = await run("create_category", { name: "Groceries" });
    expect(again.data).toMatchObject({ created: false, id: cat.data.id });

    const tag = await run("create_tag", { name: "trip" });
    expect(tag.data.created).toBe(true);
    const rows = await db.select().from(tags).where(eq(tags.userId, userId));
    expect(rows.map((r) => r.name)).toEqual(["trip"]);
  });
});

describe("transactions", () => {
  let txId: string;

  // Ledger rows come only from the Open Finance sync (PRD R10): the fixture is
  // written directly, as the sync would, and no tool can create one.
  beforeAll(async () => {
    const [row] = await db
      .insert(transactions)
      .values({
        userId,
        accountId: bankId,
        type: "expense",
        status: "posted",
        date: "2026-10-01",
        amountMinor: -1250,
        currencyCode: "BRL",
        description: "Market",
      })
      .returning({ id: transactions.id });
    txId = row!.id;
    await recomputeAccountBalances([bankId]);
    expect(await balance(bankId)).toBe(100_000 - 1250);
  });

  it("offers no tool that creates a transaction", () => {
    const names = ledgerWritesTools.map((t) => t.name);
    for (const gone of ["create_transaction", "upload_import", "apply_import_mapping", "commit_import"]) {
      expect(names).not.toContain(gone);
    }
  });

  it("updates fields and replaces tags", async () => {
    const { data } = await run("update_transaction", { id: txId, description: "Supermarket", notes: null, tags: [], merchant: "Pão" });
    expect(data.changed).toEqual(expect.arrayContaining(["description", "notes", "tagIds", "merchant"]));
    expect(data.tags).toEqual([]);
    const row = await db.query.transactions.findFirst({ where: eq(transactions.id, txId) });
    expect(row?.description).toBe("Supermarket");
    expect(row?.merchant).toBe("Pão");
  });

  it("rejects, restores and bulk-categorises by id", async () => {
    const rejected = await run("reject_transactions", { ids: [txId] });
    expect(rejected.data).toEqual({ rejected: 1 });
    expect(await balance(bankId)).toBe(100_000);

    const restored = await run("restore_transactions", { ids: [txId] });
    expect(restored.data).toEqual({ restored: 1 });
    const row = await db.query.transactions.findFirst({ where: eq(transactions.id, txId) });
    // Back into the ledger as final: there is no review state since PRD R10.
    expect(row?.status).toBe("posted");

    await db.insert(categories).values({ userId, name: "Food" });
    const bulk = await run("bulk_categorise_transactions", { ids: [txId], category: "Food" });
    expect(bulk.data).toEqual({ updated: 1 });
  });

  it("soft-deletes a transaction and recomputes the balance", async () => {
    const { result } = await run("delete_transaction", { id: txId });
    expect(result.status).toBe("completed");
    const row = await db.query.transactions.findFirst({ where: eq(transactions.id, txId) });
    expect(row?.deletedAt).not.toBeNull();
    expect(await balance(bankId)).toBe(100_000);
  });
});

describe("rules", () => {
  let ruleId: string;

  it("creates a rule with description, runOnImport and add_tag", async () => {
    const { data, prepared } = await run("create_rule", {
      name: "Tag markets",
      description: "probe",
      runOnImport: false,
      conditions: [{ field: "amount_greater_than", value: "10" }],
      actions: [{ type: "add_tag", value: "trip" }],
    });
    ruleId = data.id as string;
    expect(prepared.fields.find((f) => f.label === "When")?.value).toContain("amount greater than");
    const row = await db.query.automationRules.findFirst({
      where: eq(automationRules.id, ruleId),
      with: { conditions: true, actions: true },
    });
    expect(row).toMatchObject({ description: "probe", runOnImport: false });
    expect(row?.conditions[0]?.value).toBe("1000");
    expect(row?.actions[0]?.type).toBe("add_tag");
  });

  it("updates and deletes the rule", async () => {
    await run("update_rule", {
      id: ruleId,
      name: "Renamed",
      conditions: [{ field: "account_is", value: "Probe Bank" }],
      actions: [{ type: "rename_merchant", value: "Renamed" }],
    });
    const row = await db.query.automationRules.findFirst({
      where: eq(automationRules.id, ruleId),
      with: { conditions: true },
    });
    expect(row?.name).toBe("Renamed");
    expect(row?.conditions[0]?.value).toBe(bankId);

    await run("delete_rule", { id: ruleId });
    expect(await db.query.automationRules.findFirst({ where: eq(automationRules.id, ruleId) })).toBeUndefined();
  });
});

describe("accounts", () => {
  it("creates a credit card account and edits it without resetting other fields", async () => {
    const { data } = await run("create_account", {
      name: "Probe Card",
      type: "credit_card",
      limit: 5000,
      includeInNetWorth: false,
    });
    expect(data).toMatchObject({ currency: "BRL", limitMinor: 500_000, includeInNetWorth: false, openingBalanceMinor: 0 });

    const edited = await run("update_account", { account: "Probe Card", institution: "Nubank", archived: true });
    // includeInNetWorth stays false even though it was not passed.
    expect(edited.data).toMatchObject({ institution: "Nubank", isArchived: true, includeInNetWorth: false, limitMinor: 500_000 });

    const t = tool("update_account");
    await expect(t.prepare(ctx, t.input.parse({ account: "Probe Card", currency: "USD" }))).rejects.toThrow(/currency/);
  });
});

describe("imports", () => {
  it("refuses every import step in the core (PRD R10)", async () => {
    await expect(
      uploadImportCore(userId, { accountId: walletId, fileName: "probe.csv", csvText: "Date,Amount\n01/10/2026,1" }),
    ).rejects.toMatchObject({ status: 409, code: "open_finance_only" });
    await expect(commitImportCore(userId, { importFileId: randomUUID() } as never)).rejects.toMatchObject({
      status: 409,
      code: "open_finance_only",
    });
  });

  it("still deletes an import left over from before the rule", async () => {
    const [file] = await db
      .insert(importFiles)
      .values({ userId, accountId: walletId, fileName: "old.csv" })
      .returning({ id: importFiles.id });
    await run("delete_import", { importFileId: file!.id });
    expect(await db.query.importFiles.findFirst({ where: eq(importFiles.id, file!.id) })).toBeUndefined();
  });
});

describe("settings", () => {
  it("updates only the fields passed", async () => {
    const { data } = await run("update_settings", { locale: "pt-BR", dateFormat: "dd/MM/yyyy" });
    expect(data).toMatchObject({ locale: "pt-BR", dateFormat: "dd/MM/yyyy" });
    const row = await db.query.userSettings.findFirst({ where: eq(userSettings.userId, userId) });
    expect(row?.locale).toBe("pt-BR");
  });
});

describe("open finance", () => {
  it("registers, relinks, syncs (skipped when disabled) and removes a connection", async () => {
    const reg = await run("register_open_finance_connection", { itemId: randomUUID(), label: "Probe Pluggy" });
    const connectionId = reg.data.connectionId as string;
    expect(JSON.stringify(reg.result)).not.toMatch(/itemId/);

    const [link] = await db
      .insert(openFinanceAccountLinks)
      .values({
        userId,
        connectionId,
        providerAccountId: "prov-1",
        providerType: "BANK",
        providerName: "Conta",
        currencyCode: "BRL",
        linkMode: "auto_created",
        accountId: null,
      })
      .returning();
    const relinked = await run("update_open_finance_account_link", { linkId: link!.id, account: "Probe Bank" });
    expect(relinked.data).toMatchObject({ accountId: bankId, linkMode: "manual", isSyncEnabled: true });

    const sync = await run("sync_open_finance_now", { connectionId });
    expect(sync.data).toMatchObject({ status: "skipped", connectionId });

    await run("remove_open_finance_connection", { connectionId });
    expect(
      await db.query.openFinanceConnections.findFirst({ where: eq(openFinanceConnections.id, connectionId) }),
    ).toBeUndefined();
  });
});
