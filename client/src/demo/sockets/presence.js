import { FakeSocket } from './fakeSocket.js'
import { randomSid } from './guest.js'
import { parseClientMessage } from '../../../../server/src/modules/presence/protocol.js'

// the wharf presence socket with only the viewer in the room: a snapshot with no peers, moves ignored
export class PresenceDemoSocket extends FakeSocket {
  constructor(url, protocols, options = {}) {
    super(url, options)
    this.sid = randomSid(9)
  }

  connected() {
    this.deliver({ type: 'snapshot', you: this.sid, mode: '3d', peers: [] })
  }

  received(text) {
    const message = parseClientMessage(text)
    // join is staff only, so for the guest it counts as a bad message like any unknown one
    if (!message || message.type === 'join') this.strike()
  }
}
