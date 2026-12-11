import {
  CliError,
  MAX_SCORE,
  parseCommandBody,
  parseCompleteBody,
  parseEmptyBody,
  parseHintBody,
  parsePauseBody,
  parseRunId,
  parseStart,
} from '../../../../server/src/modules/games/cli-cyber-defender/policy.js'
import { createCliDefenderService } from '../../../../server/src/modules/games/cli-cyber-defender/service.js'
import { demoError } from '../errors.js'

// same guest and demo class ids as session.js, which keeps them private
const GUEST_ID = '0123456789abcdef01234567'
const DEMO_COHORT_ID = '0123456789abcdef01234569'
const BASE = '/games/cli-cyber-defender/runs'

const game = createCliDefenderService()

// run id to score, kept until the run is recorded
const scores = new Map()

// stands in for the attempts module: nothing is stored and persisted is always false
const attempts = {
  async resolveRunContext(_actor, requested) {
    if (requested?.kind === 'personal') return { kind: 'personal', cohortId: null }
    if (requested?.kind === 'cohort' && requested.cohortId === DEMO_COHORT_ID) {
      return { kind: 'cohort', cohortId: DEMO_COHORT_ID }
    }
    throw new CliError('ATTEMPT_INVALID_REQUEST', 'Check the request fields and try again.', 400)
  },
  async recordCompletedAttempt(_actor, gameId, { context, mode, resultKey }) {
    return {
      attemptId: resultKey.replace(/-/g, '').slice(0, 24),
      gameId,
      context,
      mode,
      status: 'completed',
      score: scores.get(resultKey) ?? 0,
      maxScore: MAX_SCORE,
      persisted: false,
    }
  },
}

// maps a game error to the status, code and field errors the real router sends
function toDemoError(error) {
  if (!(error instanceof CliError)) {
    return demoError(
      503,
      'CLI_UNAVAILABLE',
      'The terminal is temporarily unavailable. Please try again shortly.',
    )
  }
  const failure = demoError(error.status, error.code, error.message)
  if (error.fieldErrors) failure.demo.data.error.fieldErrors = error.fieldErrors
  return failure
}

// express gives an empty object when a request has no body
function answer(handler) {
  return async (ctx) => {
    try {
      return { status: 200, data: await handler({ ...ctx, body: ctx.body ?? {} }) }
    } catch (error) {
      throw toDemoError(error)
    }
  }
}

export const routes = [
  {
    method: 'POST',
    path: new RegExp(`^${BASE}$`),
    handler: answer(async ({ body }) => {
      const { mode, context } = parseStart(body)
      const resolved = await attempts.resolveRunContext({ id: GUEST_ID }, context)
      return game.startRun({ mode, context: resolved }, GUEST_ID)
    }),
  },
  {
    method: 'GET',
    path: new RegExp(`^${BASE}/([^/]+)$`),
    handler: answer(({ params }) => game.getRun(parseRunId(params[0]), GUEST_ID)),
  },
  {
    method: 'POST',
    path: new RegExp(`^${BASE}/([^/]+)/hint$`),
    handler: answer(({ params, body }) =>
      game.hintRun(parseRunId(params[0]), parseHintBody(body), GUEST_ID),
    ),
  },
  {
    method: 'POST',
    path: new RegExp(`^${BASE}/([^/]+)/pause$`),
    handler: answer(({ params, body }) =>
      game.pauseRun(parseRunId(params[0]), GUEST_ID, parsePauseBody(body)),
    ),
  },
  {
    method: 'POST',
    path: new RegExp(`^${BASE}/([^/]+)/resume$`),
    handler: answer(({ params, body }) => {
      parseEmptyBody(body)
      return game.resumeRun(parseRunId(params[0]), GUEST_ID)
    }),
  },
  {
    method: 'POST',
    path: new RegExp(`^${BASE}/([^/]+)/commands$`),
    handler: answer(({ params, body }) =>
      game.submitCommand(parseRunId(params[0]), parseCommandBody(body), GUEST_ID),
    ),
  },
  {
    method: 'POST',
    path: new RegExp(`^${BASE}/([^/]+)/complete$`),
    handler: answer(async ({ params, body }) => {
      const runId = parseRunId(params[0])
      const complete = parseCompleteBody(body)
      // a finished run returns its existing completion, so reading the score here is safe
      scores.set(runId, game.completeRun(runId, complete, GUEST_ID).score)
      return game.completeAndRecord(runId, complete, GUEST_ID, attempts)
    }),
  },
]
