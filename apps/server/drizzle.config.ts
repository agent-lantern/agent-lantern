import type { Config } from 'drizzle-kit'
import path from 'path'
import os from 'os'

export default {
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'sqlite',
  dbCredentials: {
    url: path.join(os.homedir(), '.agent-lantern', 'data.db'),
  },
} satisfies Config
