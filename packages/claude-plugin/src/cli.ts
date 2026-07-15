#!/usr/bin/env node
import { register } from './register'
import { unregister } from './unregister'
import { status } from './status'

const [, , cmd] = process.argv

switch (cmd) {
  case 'register':
    register()
    break
  case 'unregister':
    unregister()
    break
  case 'status':
    status()
    break
  default:
    console.log('Usage: npx @agent-lantern/claude register | unregister | status')
    process.exit(cmd ? 1 : 0)
}
