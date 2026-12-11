import { avatarPresets } from '../../../../server/src/modules/auth/avatars.js'
import { publicLook } from '../../../../server/src/modules/presence/look.js'

// the guest identity and class as routes/session.js serves them
export const GUEST = Object.freeze({
  id: '0123456789abcdef01234567',
  username: 'Guest',
  avatarId: avatarPresets[0].id,
  look: publicLook({}),
  cohortId: '0123456789abcdef01234568',
})

export function randomSid(bytes = 9) {
  const buffer = new Uint8Array(bytes)
  globalThis.crypto.getRandomValues(buffer)
  return Array.from(buffer, (byte) => byte.toString(16).padStart(2, '0')).join('')
}
