import { stop } from './stop'
import { start, StartArgs } from './start'

export async function restart(args: StartArgs) {
  stop()
  await new Promise(r => setTimeout(r, 1000))
  await start(args)
}
