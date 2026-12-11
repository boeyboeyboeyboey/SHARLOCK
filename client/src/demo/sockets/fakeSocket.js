const STRIKE_LIMIT = 30
const STRIKE_WINDOW_MS = 10000

// the browser WebSocket surface the client uses, with the server end left to subclasses:
// connected() runs once open, received(text) per client message, disconnected() on any close
export class FakeSocket extends EventTarget {
  constructor(url, { openDelayMs = 20, now = Date.now } = {}) {
    super()
    this.url = String(url)
    this.protocol = ''
    this.extensions = ''
    this.binaryType = 'blob'
    this.bufferedAmount = 0
    this.readyState = FakeSocket.CONNECTING
    this.onopen = this.onmessage = this.onclose = this.onerror = null
    this.strikes = 0
    this.strikeWindowStart = now()
    this.strikeClock = now
    this.openTimer = setTimeout(() => this.open(), openDelayMs)
  }

  open() {
    this.openTimer = null
    if (this.readyState !== FakeSocket.CONNECTING) return
    this.readyState = FakeSocket.OPEN
    this.emit('open')
    this.guard(() => this.connected())
  }

  emit(type, props = {}) {
    const event = Object.assign(new Event(type), props)
    this[`on${type}`]?.call(this, event)
    this.dispatchEvent(event)
  }

  // server to client, delivered after the sender's call stack like a network message
  deliver(message) {
    const data = JSON.stringify(message)
    queueMicrotask(() => {
      if (this.readyState === FakeSocket.OPEN) this.emit('message', { data })
    })
  }

  send(data) {
    if (this.readyState === FakeSocket.CONNECTING) {
      throw new DOMException('The socket is still connecting.', 'InvalidStateError')
    }
    if (this.readyState !== FakeSocket.OPEN) return
    this.guard(() => this.received(typeof data === 'string' ? data : String(data)))
  }

  // a failure in the server end closes this socket alone, as the real server does
  guard(run) {
    try {
      run()
    } catch {
      this.close(1011, 'error')
    }
  }

  strike() {
    const at = this.strikeClock()
    if (at - this.strikeWindowStart > STRIKE_WINDOW_MS) {
      this.strikeWindowStart = at
      this.strikes = 0
    }
    this.strikes += 1
    if (this.strikes >= STRIKE_LIMIT) this.close(4408, 'too many bad messages')
  }

  close(code = 1000, reason = '') {
    if (this.readyState >= FakeSocket.CLOSING) return
    const wasConnecting = this.readyState === FakeSocket.CONNECTING
    clearTimeout(this.openTimer)
    this.readyState = FakeSocket.CLOSING
    if (!wasConnecting) this.disconnected()
    setTimeout(() => {
      this.readyState = FakeSocket.CLOSED
      if (wasConnecting) this.emit('error')
      this.emit('close', {
        code: wasConnecting ? 1006 : code,
        reason: wasConnecting ? '' : String(reason),
        wasClean: !wasConnecting,
      })
    }, 0)
  }

  connected() {}

  received() {}

  disconnected() {}
}

const STATES = { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }
Object.assign(FakeSocket, STATES)
Object.assign(FakeSocket.prototype, STATES)
