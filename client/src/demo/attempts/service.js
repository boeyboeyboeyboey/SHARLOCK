import { createAttemptRegistry } from '../../../../server/src/modules/attempts/registry.js'
import {
  AttemptError,
  MAX_STATE_BYTES,
  assertEmptyQuery,
  encodePublicJson,
  parseActionInput,
  parseAttemptId,
  parseCompleteInput,
  parseCreateInput,
  parseGameId,
  stableRequestHash,
} from '../../../../server/src/modules/attempts/policy.js'
import { parsePagination } from '../../../../server/src/modules/cohorts/policy.js'
import { clearanceRuleset } from '../../../../server/src/modules/games/clearance-tower/ruleset.js'
import { triageRuleset } from '../../../../server/src/modules/games/phishing-post-mortem/triage/ruleset.js'
import { sqlRuleset } from '../../../../server/src/modules/games/sql-injection-arcade/ruleset.js'

// same class as routes/session.js /me/memberships
const DEMO_CLASS = Object.freeze({
  cohortId: '0123456789abcdef01234569',
  cohortName: 'Demo class',
  institutionName: 'Demo institution',
})
const PAR_CEILING_FACTOR = 10
const SNAPSHOT_BYTES = 131072

const registry = createAttemptRegistry([sqlRuleset, clearanceRuleset, triageRuleset])
const attempts = new Map()

function failure(code, message, status = 409) {
  return new AttemptError(code, message, status)
}

function unavailable() {
  return failure('ATTEMPT_UNAVAILABLE', 'Saved play is unavailable. Please try again later.', 503)
}

function notFound() {
  return failure('ATTEMPT_NOT_FOUND', 'This saved activity is unavailable.', 404)
}

function invalidRequest() {
  return failure('ATTEMPT_INVALID_REQUEST', 'Check the request fields and try again.', 400)
}

function cloneJson(value, maxBytes = MAX_STATE_BYTES) {
  return JSON.parse(encodePublicJson(value, maxBytes))
}

function newAttemptId() {
  const bytes = new Uint8Array(12)
  globalThis.crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function metadata(attempt, now) {
  return {
    now: new Date(now),
    startedAt: new Date(attempt.startedAt),
    deadlineAt: attempt.deadlineAt ? new Date(attempt.deadlineAt) : null,
    mode: attempt.mode,
    status: attempt.status,
    context: { kind: attempt.context.kind, cohortId: attempt.context.cohortId },
  }
}

function validateSummary(summary, entry) {
  const ceiling = entry.maxScoreIsPar ? entry.maxScore * PAR_CEILING_FACTOR : entry.maxScore
  if (
    !summary ||
    !Number.isFinite(summary.score) ||
    summary.score < 0 ||
    summary.score > ceiling ||
    !summary.feedback ||
    typeof summary.feedback !== 'object' ||
    !Array.isArray(summary.topicOutcomes)
  ) {
    throw unavailable()
  }
  return {
    score: summary.score,
    feedback: cloneJson(summary.feedback, SNAPSHOT_BYTES),
    topicOutcomes: summary.topicOutcomes.map(({ topic, achieved, feedbackCode }) => ({
      topic,
      achieved,
      feedbackCode,
    })),
  }
}

function summarize(attempt, entry, now) {
  return validateSummary(entry.summarize(cloneJson(attempt.state), metadata(attempt, now)), entry)
}

// persisted is false because nothing leaves the browser tab
function publicSnapshot(attempt, entry, now) {
  const publicState = entry.serializePublicState(cloneJson(attempt.state), metadata(attempt, now))
  if (!publicState || typeof publicState !== 'object' || Array.isArray(publicState)) {
    throw unavailable()
  }
  const result = {
    attemptId: attempt.id,
    gameId: attempt.gameId,
    rulesetVersion: attempt.rulesetVersion,
    context: { kind: attempt.context.kind, cohortId: attempt.context.cohortId },
    mode: attempt.mode,
    status: attempt.status,
    revision: attempt.revision,
    startedAt: new Date(attempt.startedAt).toISOString(),
    deadlineAt: attempt.deadlineAt ? new Date(attempt.deadlineAt).toISOString() : null,
    completedAt: attempt.completedAt ? new Date(attempt.completedAt).toISOString() : null,
    score: attempt.score,
    maxScore: attempt.maxScore,
    persisted: false,
    publicState,
  }
  if (attempt.status === 'completed') {
    result.feedback = attempt.feedback
    result.topicOutcomes = attempt.topicOutcomes
  }
  return cloneJson(result, SNAPSHOT_BYTES)
}

function resolveContext(requested) {
  if (requested.kind === 'personal') return requested
  if (requested.cohortId !== DEMO_CLASS.cohortId) {
    throw failure('CAPABILITY_FORBIDDEN', 'This action is unavailable.', 403)
  }
  return { kind: 'cohort', cohortId: DEMO_CLASS.cohortId }
}

function ownedAttempt(attemptId) {
  const attempt = attempts.get(parseAttemptId(attemptId))
  if (!attempt) throw notFound()
  return attempt
}

function recordedOutcome(attempt, actionId, requestHash) {
  const receipt = attempt.receipts.find((item) => item.actionId === actionId)
  if (!receipt) return null
  if (receipt.requestHash !== requestHash) {
    throw failure('ATTEMPT_ACTION_CONFLICT', 'This action ID was already used for another request.')
  }
  return JSON.parse(receipt.outcomeJson)
}

function requireRevision(attempt, expectedRevision) {
  if (attempt.revision !== expectedRevision) {
    throw failure('ATTEMPT_STALE_REVISION', 'This activity changed. Refresh it before continuing.')
  }
}

function commit(candidate, entry, action, requestHash, now) {
  const snapshot = publicSnapshot(candidate, entry, now)
  const outcomeJson = encodePublicJson(snapshot, SNAPSHOT_BYTES)
  candidate.receipts = [
    ...candidate.receipts,
    { actionId: action.actionId, requestHash, outcomeJson },
  ]
  if (candidate.status === 'completed') candidate.finalSnapshotJson = outcomeJson
  attempts.set(candidate.id, candidate)
  return snapshot
}

export function listContexts(query) {
  const { page, limit, ...unknown } = Object.fromEntries(query)
  assertEmptyQuery(unknown)
  if ([page, limit].some((value) => value !== undefined && !/^[1-9]\d*$/.test(value))) {
    throw failure('ATTEMPT_INVALID_REQUEST', 'Use valid pagination values.', 400)
  }
  const pagination = parsePagination({
    page: page === undefined ? 1 : Number(page),
    limit: limit === undefined ? 20 : Number(limit),
  })
  return {
    personal: { kind: 'personal', cohortId: null },
    cohorts: pagination.skip === 0 ? [{ kind: 'cohort', ...DEMO_CLASS }] : [],
    page: pagination.page,
    total: 1,
  }
}

export function startAttempt(gameId, input, query) {
  const receivedAt = new Date()
  assertEmptyQuery(query)
  const id = parseGameId(gameId)
  const { context: requested } = parseCreateInput(input)
  const entry = registry.getCurrent(id)
  if (!entry) throw notFound()
  const context = resolveContext(requested)
  const created = entry.createState({ now: new Date(receivedAt), context: { ...context } })
  if (
    !created ||
    Reflect.ownKeys(created).some((key) => !['state', 'mode', 'deadlineAt'].includes(key)) ||
    !['standard', 'practice'].includes(created.mode)
  ) {
    throw unavailable()
  }
  const deadlineAt = created.deadlineAt === null ? null : new Date(created.deadlineAt)
  if (deadlineAt && !(deadlineAt.getTime() > receivedAt.getTime())) throw unavailable()
  if (created.mode === 'practice' && deadlineAt !== null) throw unavailable()
  const attempt = {
    id: newAttemptId(),
    gameId: entry.id,
    rulesetVersion: entry.rulesetVersion,
    context,
    mode: created.mode,
    status: 'active',
    startedAt: receivedAt,
    deadlineAt,
    completedAt: null,
    revision: 0,
    score: 0,
    maxScore: entry.maxScore,
    state: cloneJson(created.state),
    receipts: [],
    feedback: null,
    topicOutcomes: [],
    finalSnapshotJson: null,
  }
  attempt.score = summarize(attempt, entry, receivedAt).score
  const snapshot = publicSnapshot(attempt, entry, receivedAt)
  attempts.set(attempt.id, attempt)
  return snapshot
}

export function getAttempt(attemptId, query) {
  const receivedAt = new Date()
  assertEmptyQuery(query)
  const attempt = ownedAttempt(attemptId)
  if (attempt.status === 'completed') return JSON.parse(attempt.finalSnapshotJson)
  return publicSnapshot(attempt, registry.get(attempt.gameId, attempt.rulesetVersion), receivedAt)
}

export function applyAction(attemptId, input, query) {
  const receivedAt = new Date()
  assertEmptyQuery(query)
  const action = parseActionInput(input)
  const requestHash = stableRequestHash({
    operation: 'action',
    type: action.type,
    payload: action.payload,
  })
  const attempt = ownedAttempt(attemptId)
  const replay = recordedOutcome(attempt, action.actionId, requestHash)
  if (replay) return replay
  if (attempt.status !== 'active') {
    throw failure('ATTEMPT_CLOSED', 'This activity has already ended.')
  }
  requireRevision(attempt, action.expectedRevision)
  const entry = registry.get(attempt.gameId, attempt.rulesetVersion)
  const candidate = { ...attempt }
  if (action.type === 'abandon') {
    if (Reflect.ownKeys(action.payload).length !== 0) throw invalidRequest()
    candidate.status = 'abandoned'
  } else {
    if (attempt.receipts.length >= entry.maxActions) {
      throw failure('ATTEMPT_ACTION_LIMIT', 'This activity has reached its action limit.')
    }
    if (attempt.deadlineAt && receivedAt.getTime() >= attempt.deadlineAt.getTime()) {
      throw failure(
        'ATTEMPT_DEADLINE_PASSED',
        'The activity deadline has passed. Finish or leave it.',
      )
    }
    const payload = entry.validateAction(action.type, cloneJson(action.payload))
    candidate.state = cloneJson(
      entry.applyAction(
        cloneJson(attempt.state),
        { type: action.type, payload: cloneJson(payload) },
        metadata(attempt, receivedAt),
      ),
    )
    candidate.score = summarize(candidate, entry, receivedAt).score
  }
  candidate.revision = attempt.revision + 1
  return commit(candidate, entry, action, requestHash, receivedAt)
}

export function completeAttempt(attemptId, input, query) {
  const receivedAt = new Date()
  assertEmptyQuery(query)
  const action = parseCompleteInput(input)
  const requestHash = stableRequestHash({ operation: 'complete' })
  const attempt = ownedAttempt(attemptId)
  const replay = recordedOutcome(attempt, action.actionId, requestHash)
  if (replay) return replay
  if (attempt.status === 'completed') return JSON.parse(attempt.finalSnapshotJson)
  if (attempt.status !== 'active') {
    throw failure('ATTEMPT_CLOSED', 'This activity has already ended.')
  }
  requireRevision(attempt, action.expectedRevision)
  const entry = registry.get(attempt.gameId, attempt.rulesetVersion)
  if (entry.canComplete(cloneJson(attempt.state), metadata(attempt, receivedAt)) !== true) {
    throw failure('ATTEMPT_NOT_FINISHED', 'Finish the activity before saving its result.')
  }
  const summary = summarize(attempt, entry, receivedAt)
  const candidate = {
    ...attempt,
    score: summary.score,
    feedback: summary.feedback,
    topicOutcomes: summary.topicOutcomes,
    status: 'completed',
    completedAt: receivedAt,
    revision: attempt.revision + 1,
  }
  return commit(candidate, entry, action, requestHash, receivedAt)
}
