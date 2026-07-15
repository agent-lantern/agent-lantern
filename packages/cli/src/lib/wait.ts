export async function waitForServer(port: number, timeoutMs = 15_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://localhost:${port}/health`)
      if (res.ok) return true
    } catch {
      /* not ready yet */
    }
    process.stdout.write('.')
    await new Promise(r => setTimeout(r, 500))
  }
  return false
}
