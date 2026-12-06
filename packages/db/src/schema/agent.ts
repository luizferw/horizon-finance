import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { timestamps } from "./helpers";
import { users } from "./auth";

/**
 * Scoped tokens that let an external MCP client act for one user. Only the
 * SHA-256 hash is stored; the plaintext is shown once at creation. Disabled by
 * default — a user must explicitly mint a token.
 */
export const mcpAccessTokens = pgTable(
  "mcp_access_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** SHA-256 hex of the bearer token. */
    tokenHash: text("token_hash").notNull(),
    /** Granted external read scopes, e.g. ["finance:read","rules:read"]. */
    scopes: jsonb("scopes").$type<string[]>().notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("mcp_tokens_hash_unique").on(t.tokenHash),
    index("mcp_tokens_user_idx").on(t.userId),
  ],
);
