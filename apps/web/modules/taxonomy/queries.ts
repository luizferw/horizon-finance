import "server-only";
import { asc, eq } from "drizzle-orm";
import { categories, db } from "@horizon/db";

export async function listCategories(userId: string) {
  return db.query.categories.findMany({
    where: eq(categories.userId, userId),
    orderBy: [asc(categories.name)],
  });
}
