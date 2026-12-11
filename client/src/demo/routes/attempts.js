import { AttemptError } from '../../../../server/src/modules/attempts/policy.js'
import { CohortError } from '../../../../server/src/modules/cohorts/policy.js'
import { demoError } from '../errors.js'
import {
  applyAction,
  completeAttempt,
  getAttempt,
  listContexts,
  startAttempt,
} from '../attempts/service.js'

// maps the server's attempt errors onto the same status and code the real router sends
function answer(status, produce) {
  return (context) => {
    try {
      return { status, data: produce(context) }
    } catch (error) {
      if (error instanceof AttemptError || error instanceof CohortError) {
        throw demoError(error.status, error.code, error.message)
      }
      throw demoError(503, 'ATTEMPT_UNAVAILABLE', 'Saved attempts are temporarily unavailable.')
    }
  }
}

const queryOf = ({ query }) => Object.fromEntries(query)

export const routes = [
  {
    method: 'GET',
    path: /^\/attempt-contexts$/,
    handler: answer(200, ({ query }) => listContexts(query)),
  },
  {
    method: 'POST',
    path: /^\/games\/([^/]+)\/attempts$/,
    handler: answer(201, (context) =>
      startAttempt(context.params[0], context.body, queryOf(context)),
    ),
  },
  {
    method: 'GET',
    path: /^\/attempts\/([^/]+)$/,
    handler: answer(200, (context) => getAttempt(context.params[0], queryOf(context))),
  },
  {
    method: 'POST',
    path: /^\/attempts\/([^/]+)\/actions$/,
    handler: answer(200, (context) =>
      applyAction(context.params[0], context.body, queryOf(context)),
    ),
  },
  {
    method: 'POST',
    path: /^\/attempts\/([^/]+)\/complete$/,
    handler: answer(200, (context) =>
      completeAttempt(context.params[0], context.body, queryOf(context)),
    ),
  },
]
