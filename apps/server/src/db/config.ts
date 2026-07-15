import { db } from './client.js'
import { appConfig } from './schema.js'
import { eq } from 'drizzle-orm'

export function getConfig<T>(key: string, defaultValue: T): T {
  const row = db.select().from(appConfig).where(eq(appConfig.key, key)).get()
  if (!row) return defaultValue
  try {
    return JSON.parse(row.value) as T
  } catch {
    return row.value as unknown as T
  }
}
