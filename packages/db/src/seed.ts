/**
 * Demo seed for development, screenshots and the database tests.
 *
 * Creates a demo user (demo@horizon.local / demo1234) with ~3 months of small,
 * Brazilian finances in BRL: a checking account, savings, a credit card, cash
 * and a car loan; Pix, boleto and card spending; budgets, bills, recurring
 * rules, goals, automation rules, and daily balance snapshots. Idempotent:
 * re-running wipes and recreates the demo user's data.
 */
import { config as loadEnv } from "dotenv";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { hashPassword } from "better-auth/crypto";
import {
  balanceDelta,
  computeImportHash,
  toIsoDate,
  addMonthsClamped,
  type LedgerEntry,
} from "@horizon/domain";
import * as schema from "./schema";

const here = dirname(fileURLToPath(import.meta.url));
loadEnv({ path: resolve(here, "../../../.env"), quiet: true });

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgres://kosh:kosh@localhost:5432/kosh";

const DEMO_EMAIL = "demo@horizon.local";
const DEMO_PASSWORD = "demo1234";
const CURRENCY = "BRL";

/** Deterministic PRNG so the demo data is stable between runs. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20260611);
const pick = <T>(arr: T[]): T => arr[Math.floor(rand() * arr.length)]!;
const between = (min: number, max: number) =>
  Math.round(min + rand() * (max - min));
/** Random amount in reais, returned in centavos. */
const reais = (min: number, max: number) => between(min * 100, max * 100);

function iso(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return toIsoDate(d);
}

const TODAY = iso(0);
const HISTORY_DAYS = 90;

interface TxSeed {
  id: string;
  accountId: string;
  transferAccountId?: string | null;
  type: "income" | "expense" | "transfer" | "adjustment" | "opening_balance";
  status: "pending" | "posted" | "rejected";
  date: string;
  amountMinor: number;
  description: string;
  merchant?: string | null;
  rawDescription?: string | null;
  narration?: string | null;
  categoryId?: string | null;
  importHash?: string | null;
  suspectedDuplicateOfId?: string | null;
  notes?: string | null;
}

async function main() {
  const pool = new Pool({ connectionString: DATABASE_URL, max: 4 });
  const db = drizzle(pool, { schema });

  console.log("Seeding demo data...");

  // --- user (wipe + recreate; everything else cascades) -------------------
  await db.delete(schema.users).where(eq(schema.users.email, DEMO_EMAIL));

  const userId = randomUUID();
  await db.insert(schema.users).values({
    id: userId,
    name: "Demo User",
    email: DEMO_EMAIL,
    emailVerified: true,
  });
  await db.insert(schema.authAccounts).values({
    id: randomUUID(),
    userId,
    accountId: userId,
    providerId: "credential",
    password: await hashPassword(DEMO_PASSWORD),
  });
  await db.insert(schema.userSettings).values({
    userId,
    country: "BR",
    currencyCode: CURRENCY,
    locale: "pt-BR",
    dateFormat: "dd/MM/yyyy",
  });

  // --- accounts ------------------------------------------------------------
  const mkAccount = async (
    values: Omit<typeof schema.accounts.$inferInsert, "userId" | "id">,
  ) => {
    const id = randomUUID();
    await db.insert(schema.accounts).values({ ...values, id, userId });
    return id;
  };

  const openingDate = iso(HISTORY_DAYS);
  const checking = await mkAccount({
    name: "Nubank Conta",
    type: "asset",
    currencyCode: CURRENCY,
    institution: "Nubank",
    accountNumberMask: "••4821",
    openingBalanceMinor: 850_000, // R$ 8.500
    openingBalanceDate: openingDate,
  });
  const savings = await mkAccount({
    name: "Itaú Poupança",
    type: "asset",
    currencyCode: CURRENCY,
    institution: "Itaú",
    accountNumberMask: "••0937",
    openingBalanceMinor: 2_400_000, // R$ 24.000
    openingBalanceDate: openingDate,
  });
  const card = await mkAccount({
    name: "Nubank Cartão",
    type: "credit_card",
    currencyCode: CURRENCY,
    institution: "Nubank",
    accountNumberMask: "••7315",
    openingBalanceMinor: 0,
    openingBalanceDate: openingDate,
    limitMinor: 1_200_000, // R$ 12.000 limit
  });
  const cash = await mkAccount({
    name: "Carteira",
    type: "cash",
    currencyCode: CURRENCY,
    openingBalanceMinor: 30_000, // R$ 300
    openingBalanceDate: openingDate,
  });
  const carLoan = await mkAccount({
    name: "Financiamento do carro",
    type: "liability",
    currencyCode: CURRENCY,
    institution: "Itaú",
    openingBalanceMinor: -3_600_000, // R$ 36.000 outstanding
    openingBalanceDate: openingDate,
    limitMinor: 6_000_000, // original principal R$ 60.000
    notes: "48 parcelas, boleto de R$ 1.450 no dia 7",
  });

  // --- categories ----------------------------------------------------------
  const categoryDefs: Array<[string, string, string]> = [
    ["Salário", "briefcase", "var(--chart-1)"],
    ["Aluguel", "home", "var(--chart-2)"],
    ["Mercado", "cart", "var(--chart-3)"],
    ["Restaurantes", "utensils", "var(--chart-4)"],
    ["Transporte", "car", "var(--chart-5)"],
    ["Contas da casa", "bolt", "var(--chart-1)"],
    ["Assinaturas", "tv", "var(--chart-2)"],
    ["Compras", "bag", "var(--chart-3)"],
    ["Saúde", "heart", "var(--chart-4)"],
    ["Lazer", "film", "var(--chart-5)"],
    ["Investimentos", "trending-up", "var(--chart-2)"],
    ["Financiamento", "credit-card", "var(--chart-3)"],
  ];
  const cat: Record<string, string> = {};
  for (const [name, icon, color] of categoryDefs) {
    const id = randomUUID();
    await db.insert(schema.categories).values({ id, userId, name, icon, color });
    cat[name] = id;
  }

  // --- transaction generation ------------------------------------------------
  const txs: TxSeed[] = [];
  const pix = (name: string) => `PIX ENVIADO ${name.toUpperCase()}`;

  const addTx = (t: Omit<TxSeed, "id">): TxSeed => {
    const full: TxSeed = { id: randomUUID(), ...t };
    if (full.rawDescription && !full.importHash && full.status === "posted") {
      full.importHash = computeImportHash({
        accountId: full.accountId,
        date: full.date,
        amountMinor: full.amountMinor,
        description: full.rawDescription,
      });
    }
    txs.push(full);
    return full;
  };

  let cardSpendThisCycle = 0;
  for (let daysAgo = HISTORY_DAYS; daysAgo >= 0; daysAgo--) {
    const date = iso(daysAgo);
    const day = Number(date.slice(8, 10));

    if (day === 5) {
      addTx({
        accountId: checking,
        type: "income",
        status: "posted",
        date,
        amountMinor: 1_250_000, // R$ 12.500
        description: "Salário — Acme Tecnologia",
        merchant: "Acme Tecnologia",
        rawDescription: `TED RECEBIDA ACME TECNOLOGIA LTDA SALARIO ${date.slice(0, 7)}`,
        categoryId: cat["Salário"],
      });
    }
    if (day === 10) {
      addTx({
        accountId: checking,
        type: "expense",
        status: "posted",
        date,
        amountMinor: -320_000,
        description: "Aluguel — Imobiliária Central",
        merchant: "Imobiliária Central",
        rawDescription: "PAGAMENTO BOLETO IMOBILIARIA CENTRAL",
        categoryId: cat.Aluguel,
      });
    }
    if (day === 6) {
      addTx({
        accountId: checking,
        transferAccountId: savings,
        type: "transfer",
        status: "posted",
        date,
        amountMinor: -150_000,
        description: "Transferência para a poupança",
        rawDescription: "TRANSFERENCIA ENTRE CONTAS ITAU POUPANCA",
        categoryId: cat.Investimentos,
      });
    }
    if (day === 7) {
      addTx({
        accountId: checking,
        transferAccountId: carLoan,
        type: "transfer",
        status: "posted",
        date,
        amountMinor: -145_000,
        description: "Parcela do financiamento",
        rawDescription: "PAGAMENTO BOLETO ITAU FINANCIAMENTO VEICULO",
        categoryId: cat.Financiamento,
      });
    }
    if (day === 3) {
      addTx({
        accountId: card,
        type: "expense",
        status: "posted",
        date,
        amountMinor: -5_590,
        description: "Netflix",
        merchant: "Netflix",
        rawDescription: "NETFLIX.COM",
        categoryId: cat.Assinaturas,
      });
      cardSpendThisCycle += 5_590;
    }
    if (day === 4) {
      addTx({
        accountId: card,
        type: "expense",
        status: "posted",
        date,
        amountMinor: -2_190,
        description: "Spotify",
        merchant: "Spotify",
        rawDescription: "SPOTIFY",
        categoryId: cat.Assinaturas,
      });
      cardSpendThisCycle += 2_190;
    }
    if (day === 15) {
      addTx({
        accountId: checking,
        type: "expense",
        status: "posted",
        date,
        amountMinor: -12_990,
        description: "Vivo Fibra",
        merchant: "Vivo",
        rawDescription: "DEBITO AUTOMATICO VIVO FIBRA",
        categoryId: cat["Contas da casa"],
      });
    }
    // Electricity on the 12th, except in the last few days (left unpaid so the
    // bill shows as overdue in the demo).
    if (day === 12 && daysAgo > 5) {
      addTx({
        accountId: checking,
        type: "expense",
        status: "posted",
        date,
        amountMinor: -reais(160, 260),
        description: "Enel energia",
        merchant: "Enel",
        rawDescription: "PAGAMENTO BOLETO ENEL DISTRIBUICAO",
        categoryId: cat["Contas da casa"],
      });
    }
    // Card statement paid on the 20th.
    if (day === 20 && cardSpendThisCycle > 0) {
      addTx({
        accountId: checking,
        transferAccountId: card,
        type: "transfer",
        status: "posted",
        date,
        amountMinor: -cardSpendThisCycle,
        description: "Pagamento da fatura",
        rawDescription: "PAGAMENTO FATURA NUBANK",
        categoryId: null,
      });
      cardSpendThisCycle = 0;
    }

    if (rand() < 0.25) {
      const grocer = pick(["Pão de Açúcar", "Carrefour", "Assaí", "Hortifruti"]);
      const onCard = rand() < 0.4;
      const amount = -reais(40, 380);
      if (onCard) cardSpendThisCycle += -amount;
      addTx({
        accountId: onCard ? card : checking,
        type: "expense",
        status: "posted",
        date,
        amountMinor: amount,
        description: grocer,
        merchant: grocer,
        rawDescription: onCard ? grocer.toUpperCase() : pix(grocer),
        categoryId: cat.Mercado,
      });
    }
    if (rand() < 0.25) {
      const place = pick(["iFood", "iFood", "Padaria Real", "Outback"]);
      const amount = -reais(25, 160);
      cardSpendThisCycle += -amount;
      addTx({
        accountId: card,
        type: "expense",
        status: "posted",
        date,
        amountMinor: amount,
        description: place,
        merchant: place,
        rawDescription: place.toUpperCase(),
        categoryId: cat.Restaurantes,
      });
    }
    if (rand() < 0.25) {
      const ride = pick(["Uber", "99", "Metrô"]);
      addTx({
        accountId: checking,
        type: "expense",
        status: "posted",
        date,
        amountMinor: -reais(8, 45),
        description: ride,
        merchant: ride,
        rawDescription: pix(ride),
        categoryId: cat.Transporte,
      });
    }
    if (rand() < 0.07) {
      const shop = pick(["Amazon", "Mercado Livre", "Magalu"]);
      const amount = -reais(60, 900);
      cardSpendThisCycle += -amount;
      addTx({
        accountId: card,
        type: "expense",
        status: "posted",
        date,
        amountMinor: amount,
        description: shop,
        merchant: shop,
        rawDescription: shop.toUpperCase(),
        categoryId: cat.Compras,
      });
    }
    if (rand() < 0.05) {
      addTx({
        accountId: checking,
        type: "expense",
        status: "posted",
        date,
        amountMinor: -reais(20, 180),
        description: "Drogasil",
        merchant: "Drogasil",
        rawDescription: pix("Drogasil"),
        categoryId: cat["Saúde"],
      });
    }
    if (rand() < 0.08) {
      addTx({
        accountId: cash,
        type: "expense",
        status: "posted",
        date,
        amountMinor: -reais(5, 40),
        description: pick(["Feira", "Cafezinho", "Estacionamento"]),
        categoryId: pick([cat.Mercado!, cat.Restaurantes!, cat.Transporte!]),
      });
    }
    if (day === 25) {
      addTx({
        accountId: checking,
        type: "expense",
        status: "posted",
        date,
        amountMinor: -reais(220, 300),
        description: "Posto Shell",
        merchant: "Shell",
        rawDescription: pix("Posto Shell"),
        categoryId: cat.Transporte,
      });
    }
    if (day === 14) {
      addTx({
        accountId: checking,
        transferAccountId: cash,
        type: "transfer",
        status: "posted",
        date,
        amountMinor: -20_000,
        description: "Saque",
        rawDescription: "SAQUE BANCO24HORAS",
      });
    }
  }

  // --- one multi-split transaction ----------------------------------------
  const splitTx = addTx({
    accountId: card,
    type: "expense",
    status: "posted",
    date: iso(16),
    amountMinor: -48_500,
    description: "Compra do mês — Atacadão",
    merchant: "Atacadão",
    rawDescription: "ATACADAO SA",
    categoryId: cat.Mercado,
    notes: "Mercado e itens de limpeza",
  });

  // A card authorization that has not settled yet: out of the balance (PRD R3).
  addTx({
    accountId: card,
    type: "expense",
    status: "pending",
    date: iso(0),
    amountMinor: -8_990,
    description: "iFood",
    merchant: "iFood",
    rawDescription: "IFOOD",
    categoryId: cat.Restaurantes,
  });

  // A row excluded from the ledger as a duplicate of an earlier one — how the
  // sync retires a repeated bank row.
  const dupSource = txs.find((t) => t.status === "posted" && t.description === "Netflix")!;
  addTx({
    accountId: card,
    type: "expense",
    status: "rejected",
    date: dupSource.date,
    amountMinor: dupSource.amountMinor,
    description: "Netflix",
    rawDescription: "NETFLIX.COM",
    categoryId: null,
    suspectedDuplicateOfId: dupSource.id,
  });

  // --- recurring rules ---------------------------------------------------------
  const nextOn = (day: string) => {
    const thisMonth = `${TODAY.slice(0, 7)}-${day}`;
    return thisMonth > TODAY ? thisMonth : addMonthsClamped(thisMonth, 1);
  };
  const recurringDefs: Array<typeof schema.recurringTransactions.$inferInsert> = [
    {
      id: randomUUID(),
      userId,
      name: "Salário",
      type: "income",
      accountId: checking,
      categoryId: cat["Salário"],
      amountMinor: 1_250_000,
      currencyCode: CURRENCY,
      description: "Salário — Acme Tecnologia",
      interval: "monthly",
      nextRunDate: nextOn("05"),
      isActive: true,
    },
    {
      id: randomUUID(),
      userId,
      name: "Poupança mensal",
      type: "transfer",
      accountId: checking,
      transferAccountId: savings,
      categoryId: cat.Investimentos,
      amountMinor: -150_000,
      currencyCode: CURRENCY,
      description: "Transferência para a poupança",
      interval: "monthly",
      nextRunDate: nextOn("06"),
      isActive: true,
    },
    {
      id: randomUUID(),
      userId,
      name: "Academia (pausada)",
      type: "expense",
      accountId: checking,
      categoryId: cat["Saúde"],
      amountMinor: -11_990,
      currencyCode: CURRENCY,
      description: "Smart Fit",
      interval: "monthly",
      nextRunDate: nextOn("01"),
      isActive: false,
    },
  ];
  await db.insert(schema.recurringTransactions).values(recurringDefs);

  // --- insert transactions ----------------------------------------------------
  for (let i = 0; i < txs.length; i += 100) {
    await db.insert(schema.transactions).values(
      txs.slice(i, i + 100).map((t) => ({
        ...t,
        currencyCode: CURRENCY,
        userId,
      })),
    );
  }

  // Splits: one per transaction; the Atacadão run gets a real multi-split.
  const splitRows: Array<typeof schema.transactionSplits.$inferInsert> = [];
  for (const t of txs) {
    if (t.id === splitTx.id) continue;
    splitRows.push({
      transactionId: t.id,
      categoryId: t.categoryId ?? null,
      amountMinor: t.amountMinor,
      sortOrder: 0,
    });
  }
  splitRows.push(
    { transactionId: splitTx.id, categoryId: cat.Mercado, amountMinor: -36_000, description: "Mercado", sortOrder: 0 },
    { transactionId: splitTx.id, categoryId: cat["Contas da casa"], amountMinor: -12_500, description: "Limpeza", sortOrder: 1 },
  );
  for (let i = 0; i < splitRows.length; i += 200) {
    await db.insert(schema.transactionSplits).values(splitRows.slice(i, i + 200));
  }

  await db.insert(schema.transactionMetadata).values([
    { transactionId: splitTx.id, key: "receipt_no", value: "AT-118822" },
  ]);

  // --- budgets ------------------------------------------------------------------
  const budgetDefs: Array<{ name: string; categories: string[]; planned: number }> = [
    { name: "Mercado", categories: [cat.Mercado!], planned: 180_000 },
    { name: "Restaurantes", categories: [cat.Restaurantes!], planned: 80_000 },
    { name: "Transporte", categories: [cat.Transporte!], planned: 60_000 },
    { name: "Lazer e assinaturas", categories: [cat.Lazer!, cat.Assinaturas!], planned: 30_000 },
  ];
  for (const def of budgetDefs) {
    const budgetId = randomUUID();
    await db.insert(schema.budgets).values({ id: budgetId, userId, name: def.name });
    await db.insert(schema.budgetCategories).values(
      def.categories.map((categoryId) => ({ budgetId, categoryId })),
    );
    const periods: Array<typeof schema.budgetPeriods.$inferInsert> = [];
    for (let m = 3; m >= 0; m--) {
      const start = addMonthsClamped(`${TODAY.slice(0, 7)}-01`, -m);
      const endDate = new Date(Number(start.slice(0, 4)), Number(start.slice(5, 7)), 0);
      periods.push({
        budgetId,
        periodStart: start,
        periodEnd: toIsoDate(endDate),
        plannedAmountMinor: def.planned,
        currencyCode: CURRENCY,
      });
    }
    await db.insert(schema.budgetPeriods).values(periods);
  }

  // --- bills -----------------------------------------------------------------
  const monthStr = TODAY.slice(0, 7);
  const billDefs: Array<typeof schema.bills.$inferInsert> = [
    {
      id: randomUUID(),
      userId,
      name: "Aluguel",
      expectedAmountMinor: 320_000,
      currencyCode: CURRENCY,
      recurrence: "monthly",
      dueDay: 10,
      nextDueDate: nextOn("10"),
      accountId: checking,
      categoryId: cat.Aluguel,
    },
    {
      id: randomUUID(),
      userId,
      name: "Enel energia",
      expectedAmountMinor: 21_000,
      currencyCode: CURRENCY,
      recurrence: "monthly",
      amountStrategy: "variable",
      dueDay: 12,
      nextDueDate: `${monthStr}-12`,
      accountId: checking,
      categoryId: cat["Contas da casa"],
      lastPaidDate: addMonthsClamped(`${monthStr}-12`, -1),
    },
    {
      id: randomUUID(),
      userId,
      name: "Vivo Fibra",
      expectedAmountMinor: 12_990,
      currencyCode: CURRENCY,
      recurrence: "monthly",
      dueDay: 15,
      nextDueDate: nextOn("15"),
      accountId: checking,
      categoryId: cat["Contas da casa"],
    },
    {
      id: randomUUID(),
      userId,
      name: "IPVA",
      expectedAmountMinor: 180_000,
      currencyCode: CURRENCY,
      recurrence: "yearly",
      nextDueDate: addMonthsClamped(TODAY, 2),
      accountId: checking,
      categoryId: cat.Transporte,
    },
  ];
  await db.insert(schema.bills).values(billDefs);

  // --- savings goals -------------------------------------------------------------
  await db.insert(schema.savingsGoals).values([
    {
      userId,
      name: "Reserva de emergência",
      targetAmountMinor: 4_000_000,
      currentAmountMinor: 2_400_000,
      currencyCode: CURRENCY,
      accountId: savings,
      color: "var(--chart-1)",
    },
    {
      userId,
      name: "Viagem para Floripa",
      targetAmountMinor: 600_000,
      currentAmountMinor: 220_000,
      currencyCode: CURRENCY,
      targetDate: addMonthsClamped(TODAY, 5),
      color: "var(--chart-4)",
    },
  ]);

  // --- automation rules ------------------------------------------------------------
  const mkRule = async (
    name: string,
    description: string,
    matchAll: boolean,
    conditions: Array<{ field: typeof schema.automationRuleConditions.$inferInsert["field"]; value: string }>,
    actions: Array<{ type: typeof schema.automationRuleActions.$inferInsert["type"]; value: string | null }>,
    priority: number,
  ) => {
    const ruleId = randomUUID();
    await db.insert(schema.automationRules).values({ id: ruleId, userId, name, description, matchAll, priority });
    await db.insert(schema.automationRuleConditions).values(
      conditions.map((c) => ({ ruleId, field: c.field, value: c.value })),
    );
    await db.insert(schema.automationRuleActions).values(
      actions.map((a) => ({ ruleId, type: a.type, value: a.value })),
    );
    return ruleId;
  };

  const ruleFood = await mkRule(
    "Delivery → Restaurantes",
    "Pedidos do iFood são restaurante.",
    true,
    [{ field: "description_contains", value: "ifood" }],
    [{ type: "set_category", value: cat.Restaurantes! }],
    10,
  );
  await mkRule(
    "Corridas → Transporte",
    "Uber e 99.",
    false,
    [
      { field: "description_contains", value: "uber" },
      { field: "description_contains", value: "99" },
    ],
    [{ type: "set_category", value: cat.Transporte! }],
    20,
  );
  await mkRule(
    "Salário",
    "TED da Acme é salário.",
    true,
    [
      { field: "raw_text_contains", value: "acme tecnologia" },
      { field: "transaction_type_is", value: "income" },
    ],
    [{ type: "set_category", value: cat["Salário"]! }, { type: "rename_merchant", value: "Acme Tecnologia" }],
    5,
  );

  await db.insert(schema.automationRuns).values([
    {
      ruleId: ruleFood,
      userId,
      trigger: "manual",
      matchedCount: 23,
      appliedCount: 21,
      startedAt: new Date(Date.now() - 86_400_000 * 10),
      finishedAt: new Date(Date.now() - 86_400_000 * 10 + 1800),
    },
  ]);

  // --- daily balance snapshots -----------------------------------------------------
  const accountList = [
    { id: checking, opening: 850_000 },
    { id: savings, opening: 2_400_000 },
    { id: card, opening: 0 },
    { id: cash, opening: 30_000 },
    { id: carLoan, opening: -3_600_000 },
  ];
  const ledger = txs.filter((t) => t.status === "posted");
  const snapshotRows: Array<typeof schema.accountBalances.$inferInsert> = [];
  for (const account of accountList) {
    const deltaByDate = new Map<string, number>();
    for (const t of ledger) {
      const delta = balanceDelta(t as LedgerEntry, account.id);
      if (delta !== 0) deltaByDate.set(t.date, (deltaByDate.get(t.date) ?? 0) + delta);
    }
    let balance = account.opening;
    for (let daysAgo = HISTORY_DAYS; daysAgo >= 0; daysAgo--) {
      const date = iso(daysAgo);
      balance += deltaByDate.get(date) ?? 0;
      // Weekly snapshots + the last 30 days daily keeps charts smooth and rows low.
      if (daysAgo % 7 === 0 || daysAgo <= 30) {
        snapshotRows.push({ accountId: account.id, date, balanceMinor: balance, currencyCode: CURRENCY });
      }
    }
    await db
      .update(schema.accounts)
      .set({ currentBalanceMinor: balance })
      .where(eq(schema.accounts.id, account.id));
  }
  for (let i = 0; i < snapshotRows.length; i += 300) {
    await db.insert(schema.accountBalances).values(snapshotRows.slice(i, i + 300));
  }

  // --- audit log + system jobs ------------------------------------------------------
  await db.insert(schema.auditLogs).values([
    {
      userId,
      action: "rule.executed",
      entityType: "automation_rule",
      entityId: ruleFood,
      data: { matched: 23, applied: 21, trigger: "manual" },
    },
    {
      userId,
      action: "account.created",
      entityType: "account",
      entityId: checking,
      data: { name: "Nubank Conta" },
    },
  ]);

  // system_jobs is operational (not user-scoped), so it isn't covered by the
  // demo-user cascade reset above and may already hold rows from a prior seed
  // or from the in-process jobs runner. Upsert on the unique name to keep the
  // seed re-runnable.
  await db
    .insert(schema.systemJobs)
    .values([
      {
        name: "bill-status-check",
        description: "Matches transactions to bills and flags overdue bills",
        schedule: "0 7 * * *",
        lastRunAt: new Date(Date.now() - 3_600_000 * 4),
        lastStatus: "ok",
        lastDurationMs: 180,
      },
      {
        name: "health-check",
        description: "Records app/database health for the self-hosting screen",
        schedule: "*/30 * * * *",
        lastRunAt: new Date(Date.now() - 60_000 * 12),
        lastStatus: "ok",
        lastDurationMs: 35,
      },
    ])
    .onConflictDoUpdate({
      target: [schema.systemJobs.name],
      set: {
        description: sql`excluded.description`,
        schedule: sql`excluded.schedule`,
        lastRunAt: sql`excluded.last_run_at`,
        lastStatus: sql`excluded.last_status`,
        lastDurationMs: sql`excluded.last_duration_ms`,
        updatedAt: new Date(),
      },
    });

  console.log(
    `Seeded: ${txs.length} transactions, ${accountList.length} accounts, ` +
      `${categoryDefs.length} categories, ${budgetDefs.length} budgets, ${billDefs.length} bills, ` +
      `${recurringDefs.length} recurring rules, 2 goals, 3 rules.`,
  );
  console.log(`Demo login: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);

  await pool.end();
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
