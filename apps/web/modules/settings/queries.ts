import "server-only";
import { eq } from "drizzle-orm";
import { db, userSettings } from "@horizon/db";

export interface UserSettingsData {
  country: string;
  currencyCode: string;
  locale: string;
  dateFormat: string;
}

const DEFAULTS: UserSettingsData = {
  country: "BR",
  currencyCode: "BRL",
  locale: "pt-BR",
  dateFormat: "dd MMM yyyy",
};

export async function getUserSettings(userId: string): Promise<UserSettingsData> {
  const row = await db.query.userSettings.findFirst({
    where: eq(userSettings.userId, userId),
  });
  if (!row) return DEFAULTS;
  return {
    country: row.country,
    currencyCode: row.currencyCode,
    locale: row.locale,
    dateFormat: row.dateFormat,
  };
}

/** Whether the user has saved settings; until then the defaults above apply. */
export async function hasSavedSettings(userId: string): Promise<boolean> {
  const row = await db.query.userSettings.findFirst({
    where: eq(userSettings.userId, userId),
    columns: { userId: true },
  });
  return !!row;
}
