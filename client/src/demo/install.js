import './shims/globals.js'
import { demoAdapter } from './adapter.js'
import { showDemoNotice } from './notice.js'
import { preferHubOnPhones } from './townMode.js'
import { BotnetTagDemoSocket } from './sockets/botnetTag.js'
import { PresenceDemoSocket } from './sockets/presence.js'

// socket paths the demo answers itself; every other socket reaches the real WebSocket
const FAKE_SOCKETS = [
  { path: '/api/botnet-tag', Socket: BotnetTagDemoSocket },
  { path: '/api/presence', Socket: PresenceDemoSocket },
]

export function installDemo(api) {
  api.defaults.adapter = demoAdapter
  showDemoNotice()
  preferHubOnPhones()

  const RealWebSocket = globalThis.WebSocket
  globalThis.WebSocket = class DemoWebSocket {
    constructor(url, protocols) {
      const { pathname } = new URL(url, globalThis.location.href)
      const fake = FAKE_SOCKETS.find((entry) => pathname.endsWith(entry.path))
      if (fake) return new fake.Socket(url, protocols)
      return new RealWebSocket(url, protocols)
    }
  }
  Object.assign(globalThis.WebSocket, {
    CONNECTING: RealWebSocket.CONNECTING,
    OPEN: RealWebSocket.OPEN,
    CLOSING: RealWebSocket.CLOSING,
    CLOSED: RealWebSocket.CLOSED,
  })
}
