// node's Buffer is a global in the server modules, so the demo provides the subset they call
if (!globalThis.Buffer) {
  const encoder = new TextEncoder()
  globalThis.Buffer = {
    byteLength(value) {
      return typeof value === 'string' ? encoder.encode(value).byteLength : value.byteLength
    },
    from(value) {
      if (typeof value === 'string') return encoder.encode(value)
      if (value instanceof ArrayBuffer) return new Uint8Array(value)
      if (ArrayBuffer.isView(value)) {
        return new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
      }
      return Uint8Array.from(value)
    },
    isBuffer(value) {
      return value instanceof Uint8Array
    },
  }
}
