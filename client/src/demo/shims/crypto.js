// browser stand-in for node:crypto: sha-256 hashing, random bytes, ints and uuids
const SHA256_K = Uint32Array.from([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])
const SHA256_H0 = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
]

const rotr = (value, bits) => (value >>> bits) | (value << (32 - bits))

function sha256(bytes) {
  const bitLength = bytes.length * 8
  const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6)
  padded.set(bytes)
  padded[bytes.length] = 0x80
  const view = new DataView(padded.buffer)
  view.setUint32(padded.length - 8, Math.floor(bitLength / 0x100000000))
  view.setUint32(padded.length - 4, bitLength >>> 0)

  const state = Uint32Array.from(SHA256_H0)
  const words = new Uint32Array(64)
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) words[i] = view.getUint32(offset + i * 4)
    for (let i = 16; i < 64; i++) {
      const x = words[i - 15]
      const y = words[i - 2]
      const s0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)
      const s1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10)
      words[i] = words[i - 16] + s0 + words[i - 7] + s1
    }
    let [a, b, c, d, e, f, g, h] = state
    for (let i = 0; i < 64; i++) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
      const choose = (e & f) ^ (~e & g)
      const t1 = (h + s1 + choose + SHA256_K[i] + words[i]) >>> 0
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
      const majority = (a & b) ^ (a & c) ^ (b & c)
      const t2 = (s0 + majority) >>> 0
      h = g
      g = f
      f = e
      e = (d + t1) >>> 0
      d = c
      c = b
      b = a
      a = (t1 + t2) >>> 0
    }
    const next = [a, b, c, d, e, f, g, h]
    for (let i = 0; i < 8; i++) state[i] += next[i]
  }

  const out = new Uint8Array(32)
  const outView = new DataView(out.buffer)
  state.forEach((word, index) => outView.setUint32(index * 4, word))
  return out
}

function bytesToBinary(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return binary
}

function binaryToBytes(binary) {
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

function encodeBytes(bytes, encoding = 'utf8') {
  switch (String(encoding).toLowerCase()) {
    case 'hex':
      return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
    case 'base64':
      return btoa(bytesToBinary(bytes))
    case 'base64url':
      return btoa(bytesToBinary(bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    case 'latin1':
    case 'binary':
      return bytesToBinary(bytes)
    case 'utf8':
    case 'utf-8':
      return new TextDecoder().decode(bytes)
    default:
      throw new TypeError(`Unknown encoding: ${encoding}`)
  }
}

function decodeString(text, encoding = 'utf8') {
  switch (String(encoding).toLowerCase()) {
    case 'hex':
      return Uint8Array.from(text.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16))
    case 'base64':
    case 'base64url': {
      const standard = text.replace(/-/g, '+').replace(/_/g, '/')
      return binaryToBytes(atob(standard + '='.repeat((4 - (standard.length % 4)) % 4)))
    }
    case 'latin1':
    case 'binary':
      return binaryToBytes(text)
    default:
      return new TextEncoder().encode(text)
  }
}

// the node Buffer subset the server modules call: readUInt32BE/LE and toString(encoding)
export class Bytes extends Uint8Array {
  readUInt32BE(offset = 0) {
    return new DataView(this.buffer, this.byteOffset, this.byteLength).getUint32(offset)
  }

  readUInt32LE(offset = 0) {
    return new DataView(this.buffer, this.byteOffset, this.byteLength).getUint32(offset, true)
  }

  toString(encoding = 'utf8') {
    return encodeBytes(this, encoding)
  }
}

function toBytes(data, encoding) {
  if (typeof data === 'string') return decodeString(data, encoding)
  if (data instanceof ArrayBuffer) return new Uint8Array(data)
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
  throw new TypeError('The data argument must be a string or a binary view.')
}

class Hash {
  constructor(algorithm) {
    if (String(algorithm).toLowerCase() !== 'sha256') throw new Error('Digest method not supported')
    this.chunks = []
    this.finished = false
  }

  update(data, encoding) {
    if (this.finished) throw new Error('Digest already called')
    this.chunks.push(toBytes(data, encoding))
    return this
  }

  digest(encoding) {
    if (this.finished) throw new Error('Digest already called')
    this.finished = true
    const length = this.chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0)
    const joined = new Uint8Array(length)
    let offset = 0
    for (const chunk of this.chunks) {
      joined.set(chunk, offset)
      offset += chunk.byteLength
    }
    const digest = new Bytes(sha256(joined).buffer)
    return encoding ? digest.toString(encoding) : digest
  }
}

export function createHash(algorithm) {
  return new Hash(algorithm)
}

export function randomBytes(size) {
  const out = new Bytes(size)
  for (let offset = 0; offset < size; offset += 65536) {
    globalThis.crypto.getRandomValues(out.subarray(offset, Math.min(size, offset + 65536)))
  }
  return out
}

export function randomInt(minOrMax, maybeMax) {
  const [min, max] = maybeMax === undefined ? [0, minOrMax] : [minOrMax, maybeMax]
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || max <= min) {
    throw new RangeError('The value of "max" must be greater than "min".')
  }
  const range = max - min
  if (range > 0x100000000) throw new RangeError('The range is too large for the demo shim.')
  // rejection sampling keeps every value equally likely
  const limit = 0x100000000 - (0x100000000 % range)
  const word = new Uint32Array(1)
  for (;;) {
    globalThis.crypto.getRandomValues(word)
    if (word[0] < limit) return min + (word[0] % range)
  }
}

export function randomUUID() {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID()
  const bytes = randomBytes(16)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function timingSafeEqual(left, right) {
  if (left.byteLength !== right.byteLength) {
    throw new RangeError('Input buffers must have the same byte length')
  }
  let diff = 0
  for (let index = 0; index < left.byteLength; index++) diff |= left[index] ^ right[index]
  return diff === 0
}

export default { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual, Bytes }
