import { readPid, clearPid, isRunning } from '../lib/pid'

export function stop() {
  if (!isRunning()) {
    console.log('Agent Lantern is not running')
    return
  }
  const pid = readPid()!
  process.kill(pid, 'SIGTERM')
  clearPid()
  console.log('Agent Lantern stopped')
}
