import { FakeSocket } from './fakeSocket.js'
import { GUEST, randomSid } from './guest.js'
import { createRound } from '../../../../server/src/modules/games/botnet-tag/rounds.js'
import {
  allowMessage,
  parseClientMessage,
} from '../../../../server/src/modules/games/botnet-tag/protocol.js'

const LOBBY_SNAPSHOT_MS = 500

// one botnet tag round in the browser: the guest plus bots, driven by the server's round state
// machine and answering with the server's message shapes. options: now, rng, tickMs, openDelayMs
export class BotnetTagDemoSocket extends FakeSocket {
  constructor(url, protocols, options = {}) {
    const { now = Date.now, rng = Math.random, tickMs = 1000 / 15, openDelayMs } = options
    super(url, { now, openDelayMs })
    this.clock = now
    this.rng = rng
    this.tickMs = tickMs
    this.sid = randomSid(9)
    this.counters = new Map()
    this.round = null
    this.timer = null
    this.resultsSent = false
    this.lastSnapshotAt = 0
  }

  connected() {
    this.round = createRound({
      id: `r-${randomSid(6)}`,
      cohortId: GUEST.cohortId,
      now: this.clock(),
      rng: this.rng,
      withBots: true,
    })
    this.round.join(
      {
        sid: this.sid,
        username: GUEST.username,
        avatarId: GUEST.avatarId,
        look: GUEST.look,
        isStaff: false,
      },
      this.clock(),
    )
    this.timer = setInterval(() => this.tick(), this.tickMs)
    this.afterChange()
    this.sendSnapshot()
  }

  disconnected() {
    clearInterval(this.timer)
    this.timer = null
    this.round?.leave(this.sid, this.clock())
    this.round = null
  }

  sendSnapshot() {
    if (!this.round) return
    this.deliver({
      type: 'snapshot',
      sid: this.sid,
      ...this.round.snapshot(this.sid, this.clock()),
    })
    this.lastSnapshotAt = this.clock()
  }

  // a timer callback has no caller to catch for it, so a failed tick closes this socket alone
  tick() {
    this.guard(() => {
      const { round } = this
      round.tick(this.clock())
      if (round.idlePlayers(this.clock()).includes(this.sid)) {
        this.close(4410, 'idle')
        return
      }
      this.afterChange()
      const playing = round.phase === 'playing'
      if (playing || this.clock() - this.lastSnapshotAt >= LOBBY_SNAPSHOT_MS) this.sendSnapshot()
    })
  }

  // events go out as they happen; results go out once per round, and nothing is saved in the demo
  afterChange() {
    const { round } = this
    const events = round.drainEvents()
    if (events.length > 0) this.deliver({ type: 'events', events })
    if (round.phase !== 'results') {
      this.resultsSent = false
      return
    }
    if (this.resultsSent) return
    this.resultsSent = true
    this.deliver({
      type: 'results',
      sideWon: round.sideWon,
      unsaved: round.unsavedReason,
      results: round.results(),
    })
    this.deliver({ type: 'saved', saved: false, reason: round.unsavedReason ?? 'demo' })
  }

  received(text) {
    const message = parseClientMessage(text)
    if (!message || !allowMessage(this.counters, message.type, this.clock())) {
      this.strike()
      return
    }
    // join is for staff choosing a class; the guest is placed on connect
    if (message.type === 'join') {
      this.strike()
      return
    }
    const { round } = this
    if (!round) return
    const at = this.clock()
    switch (message.type) {
      case 'ready':
        round.setReady(this.sid, message.ready, at)
        break
      case 'move':
        round.move(this.sid, message, at)
        break
      case 'sprint':
        round.sprint(this.sid, at)
        break
      case 'tag':
        round.tag(this.sid, message.target, at)
        break
      case 'station':
        round.stationStart(this.sid, message.id, at)
        break
      case 'submit':
        round.stationSubmit(this.sid, message.submission, at)
        break
      case 'leave':
        this.close(1000, 'left')
        return
    }
    this.afterChange()
    if (['ready', 'station', 'submit'].includes(message.type)) this.sendSnapshot()
  }
}
