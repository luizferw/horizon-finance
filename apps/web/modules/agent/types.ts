/**
 * Agent spine types — shared by the canonical tool registry, the MCP server
 * and the MCP token settings screen. No `server-only` import: the scope list
 * is consumed by a client component too.
 */
import type { ZodType } from "zod";

/** Risk class governs whether a tool runs immediately or needs confirmation. */
export type RiskClass = "read" | "write" | "sensitive";

/** Identity is always derived server-side from the session or a scoped token —
 * never from anything the model said. */
export interface ToolContext {
  userId: string;
  /** Scopes granted to the caller's MCP token. */
  scopes: Scope[];
  /** Default currency for figures the model didn't specify. */
  currency: string;
}

export type Scope =
  | "finance:read"
  | "transactions:write"
  | "plans:write"
  | "goals:write"
  | "reviews:write"
  | "rules:read"
  | "rules:write"
  | "automations:read"
  | "automations:write"
  | "settings:write";

/** Scopes eligible for an external MCP token. */
export const MCP_SCOPES = [
  "finance:read",
  "transactions:write",
  "plans:write",
  "goals:write",
  "reviews:write",
  "rules:read",
  "rules:write",
  "automations:read",
  "automations:write",
  "settings:write",
] as const satisfies readonly Scope[];

/* ── Write previews ─────────────────────────────────────────────────────── */

/** A field shown on a confirmation card. */
export interface ConfirmField {
  label: string;
  value: string;
  /** For edits — which payload key this maps to. */
  key?: string;
}

export type ExecStatus =
  | "completed"
  | "already_completed"
  | "rejected"
  | "cancelled"
  | "validation_failed"
  | "permission_denied"
  | "temporary_failure";

/* ── Tool definitions (the canonical registry shape) ────────────────────── */

export interface ReadToolResult {
  /** What the MCP caller receives (numbers it must not re-derive). */
  forModel: unknown;
}

// `any` (not `unknown`) is deliberate: tool executors are defined with concrete
// arg types, and the registry holds them in a `Tool[]`; an invariant `unknown`
// would reject every concrete tool. The `define` helpers preserve real types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface ReadTool<A = any> {
  kind: "read";
  name: string;
  title: string;
  description: string;
  risk: "read";
  requiredScope: Scope;
  input: ZodType;
  execute: (ctx: ToolContext, args: A) => Promise<ReadToolResult>;
}

export interface PreparedWrite {
  /** Concrete payload frozen for execution. */
  payload: unknown;
  title: string;
  summary: string;
  fields: ConfirmField[];
  affectedCount?: number;
  warning?: string;
  undoable: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface WriteTool<A = any> {
  kind: "write";
  name: string;
  title: string;
  description: string;
  risk: "write" | "sensitive";
  requiredScope: Scope;
  input: ZodType;
  /** Resolve model args → a concrete, confirmable payload (no mutation yet). */
  prepare: (ctx: ToolContext, args: A) => Promise<PreparedWrite>;
  /** Execute the frozen payload. Must be idempotent on `idempotencyKey`. */
  execute: (
    ctx: ToolContext,
    payload: unknown,
    idempotencyKey: string,
  ) => Promise<{ status: ExecStatus; title: string; detail?: string }>;
}

export type Tool = ReadTool | WriteTool;
