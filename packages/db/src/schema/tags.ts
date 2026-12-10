import {
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { timestamps } from "./helpers";
import { users } from "./auth";
import { transactions } from "./transactions";

/**
 * A free label the user puts on transactions ("Trip to Floripa", "Renovation",
 * "Reimbursable"), independent of the category: a tag groups rows across
 * categories so their total can be read. It never budgets or projects anything.
 */
export const tags = pgTable(
  "tags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** CSS color token or hex for the chip; null picks one from the name. */
    color: text("color"),
    ...timestamps,
  },
  (t) => [
    index("tags_user_id_idx").on(t.userId),
    // Target of transaction_tags' owner-pinning foreign key.
    uniqueIndex("tags_id_user_unique").on(t.id, t.userId),
    // "Viagem" and "viagem" are the same tag.
    uniqueIndex("tags_user_name_unique").on(t.userId, sql`lower(${t.name})`),
  ],
);

/**
 * Which tags a transaction carries. `userId` is denormalized so both foreign
 * keys can pin the owner: a row can only join a transaction and a tag of the
 * same user, whatever the application code does.
 */
export const transactionTags = pgTable(
  "transaction_tags",
  {
    transactionId: uuid("transaction_id").notNull(),
    tagId: uuid("tag_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (t) => [
    primaryKey({ columns: [t.transactionId, t.tagId] }),
    foreignKey({
      columns: [t.transactionId, t.userId],
      foreignColumns: [transactions.id, transactions.userId],
      name: "transaction_tags_transaction_owner_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.tagId, t.userId],
      foreignColumns: [tags.id, tags.userId],
      name: "transaction_tags_tag_owner_fk",
    }).onDelete("cascade"),
    index("transaction_tags_tag_idx").on(t.tagId),
  ],
);
