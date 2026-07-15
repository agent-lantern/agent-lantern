import os from 'os'
import path from 'path'
import fs from 'fs'

export const DATA_DIR = path.join(os.homedir(), '.agent-lantern')
export const PID_FILE = path.join(DATA_DIR, 'agent-lantern.pid')
export const LOG_FILE = path.join(DATA_DIR, 'agent-lantern.log')
export const PORT_FILE = path.join(DATA_DIR, 'port')

export function findServerEntry(): string {
  let dir = __dirname
  for (let i = 0; i < 8; i++) {
    if (fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) {
      return path.join(dir, 'apps', 'server', 'dist', 'index.js')
    }
    dir = path.dirname(dir)
  }
  throw new Error(
    'Cannot locate server entry point. Run `pnpm build` from the monorepo root first.',
  )
}
