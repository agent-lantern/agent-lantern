import fs from 'fs'
import { PID_FILE, PORT_FILE, DATA_DIR } from './paths'

export function readPid(): number | null {
  try {
    return Number(fs.readFileSync(PID_FILE, 'utf8').trim()) || null
  } catch {
    return null
  }
}

export function readPort(): number {
  try {
    return Number(fs.readFileSync(PORT_FILE, 'utf8').trim()) || 7842
  } catch {
    return 7842
  }
}

export function writePid(pid: number, port: number) {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  fs.writeFileSync(PID_FILE, String(pid))
  fs.writeFileSync(PORT_FILE, String(port))
}

export function clearPid() {
  try {
    fs.unlinkSync(PID_FILE)
  } catch {
    /* ok */
  }
}

export function isRunning(): boolean {
  const pid = readPid()
  if (!pid) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    clearPid()
    return false
  }
}
