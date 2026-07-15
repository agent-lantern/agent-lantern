import fs from 'fs'
import { LOG_FILE } from '../lib/paths'

export function logs({ follow, lines }: { follow: boolean; lines: number }) {
  if (!fs.existsSync(LOG_FILE)) {
    console.log('No log file yet. Start the server first: agent-lantern start')
    return
  }

  const content = fs.readFileSync(LOG_FILE, 'utf8')
  const all = content.split('\n')
  const tail = all.slice(-lines).join('\n')
  process.stdout.write(tail)
  if (!tail.endsWith('\n')) process.stdout.write('\n')

  if (!follow) return

  // Follow mode — watch for new bytes appended to the file
  let size = fs.statSync(LOG_FILE).size
  const watcher = fs.watch(LOG_FILE, () => {
    const newSize = fs.statSync(LOG_FILE).size
    if (newSize <= size) return
    const fd = fs.openSync(LOG_FILE, 'r')
    const buf = Buffer.alloc(newSize - size)
    fs.readSync(fd, buf, 0, buf.length, size)
    fs.closeSync(fd)
    size = newSize
    process.stdout.write(buf)
  })

  process.on('SIGINT', () => {
    watcher.close()
    process.exit(0)
  })
}
