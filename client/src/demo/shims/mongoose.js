// browser stand-in for mongoose: schema definitions only, no database access
const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i

function Mixed() {}
const SCHEMA_TYPES = { Mixed }

export class Schema {
  constructor(definition = {}, options = {}) {
    this.definition = definition
    this.options = { strict: true, _id: true, ...options }
    this.paths = {}
    this.childSchemas = []
    addPaths(this, definition, '')
  }
}
Schema.Types = SCHEMA_TYPES

// a schema type as the registry reads it: instance name plus embedded schema or element type
function schemaTypeOf(schema, value) {
  if (value instanceof Schema) {
    schema.childSchemas.push({ schema: value })
    return { instance: 'Embedded', schema: value }
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return { instance: 'Array' }
    return { instance: 'Array', embeddedSchemaType: schemaTypeOf(schema, unwrapType(value[0])) }
  }
  if (typeof value === 'function') {
    return { instance: value === Mixed ? 'Mixed' : value.name }
  }
  return { instance: String(value) }
}

function unwrapType(value) {
  if (value && typeof value === 'object' && !(value instanceof Schema) && 'type' in value) {
    return value.type
  }
  return value
}

function addPaths(schema, definition, prefix) {
  for (const [key, value] of Object.entries(definition)) {
    const path = prefix ? `${prefix}.${key}` : key
    const isField =
      value instanceof Schema ||
      Array.isArray(value) ||
      typeof value === 'function' ||
      (value && typeof value === 'object' && 'type' in value)
    if (isField) {
      schema.paths[path] = schemaTypeOf(schema, unwrapType(value))
    } else if (value && typeof value === 'object') {
      addPaths(schema, value, path)
    }
  }
}

export const Types = {
  ObjectId: class ObjectId {
    constructor(value) {
      if (value === undefined) value = randomHex()
      if (value instanceof ObjectId) value = value.toHexString()
      if (typeof value !== 'string' || !OBJECT_ID_PATTERN.test(value)) {
        throw new TypeError(
          'Argument passed in must be a single String of 12 bytes or a string of 24 hex characters',
        )
      }
      this.hex = value.toLowerCase()
    }

    static isValid(value) {
      if (value instanceof Types.ObjectId) return true
      return typeof value === 'string' && OBJECT_ID_PATTERN.test(value)
    }

    equals(other) {
      return String(other) === this.hex
    }

    toHexString() {
      return this.hex
    }

    toJSON() {
      return this.hex
    }

    toString() {
      return this.hex
    }
  },
}

function randomHex() {
  const bytes = new Uint8Array(12)
  globalThis.crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

// models need a server; the demo never reaches one
export function model(name) {
  throw new Error(`Mongoose model "${name}" is not available in the demo build`)
}

export default { Schema, Types, model }
