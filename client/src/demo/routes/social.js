import { AttemptError } from '../../../../server/src/modules/attempts/policy.js'
import { createLlmAdapter } from '../../../../server/src/modules/games/social-engineering-simulator/llm/adapter.js'
import { createShiftService } from '../../../../server/src/modules/games/social-engineering-simulator/shiftService.js'
import {
  SocialEngError,
  unavailable,
} from '../../../../server/src/modules/games/social-engineering-simulator/policy.js'
import {
  parseShiftDecision,
  parseShiftId,
  parseShiftMessage,
  parseShiftStart,
  parseShiftTool,
} from '../../../../server/src/modules/games/social-engineering-simulator/shiftPolicy.js'
import { demoError } from '../errors.js'

// same ids as routes/session.js, which does not export them
const GUEST_ID = '0123456789abcdef01234567'
const DEMO_COHORT_ID = '0123456789abcdef01234569'

// no llm and no colleague model: every reply is scripted
const shifts = createShiftService({ adapter: createLlmAdapter(), colleagueAdapter: null })

// the demo keeps nothing, so every completed shift fails to save with an attempt error
const attempts = {
  async resolveRunContext(context) {
    if (context.kind === 'personal' && (context.cohortId ?? null) === null) {
      return { kind: 'personal', cohortId: null }
    }
    if (context.kind === 'cohort' && context.cohortId === DEMO_COHORT_ID) {
      return { kind: 'cohort', cohortId: DEMO_COHORT_ID }
    }
    throw demoError(403, 'CAPABILITY_FORBIDDEN', 'This action is unavailable.')
  },
  async recordCompletedAttempt() {
    throw new AttemptError('DEMO_NOT_SAVED', 'Results are not saved in this demo.', 503)
  },
}

// maps a shift error to the status and body the real router sends
function failure(error) {
  const safe = error instanceof SocialEngError ? error : unavailable()
  const demo = demoError(safe.status, safe.code, safe.message)
  if (safe.fieldErrors) demo.demo.data.error.fieldErrors = safe.fieldErrors
  return demo
}

function shiftRoute(name, action) {
  return {
    method: 'POST',
    path: new RegExp(`^/games/social-engineering-simulator/shift/${name}$`),
    handler: async ({ body }) => {
      try {
        return { status: 200, data: await action(body) }
      } catch (error) {
        if (error.demo) throw error
        throw failure(error)
      }
    },
  }
}

export const routes = [
  shiftRoute('start', async (body) => {
    const { context } = parseShiftStart(body)
    const resolved = await attempts.resolveRunContext(context)
    return shifts.startShift({ playerId: GUEST_ID, context: resolved })
  }),
  shiftRoute('message', (body) => {
    const { shiftId, content } = parseShiftMessage(body)
    return shifts.sendMessage(shiftId, content, GUEST_ID)
  }),
  shiftRoute('colleague', (body) => {
    const { shiftId, content } = parseShiftMessage(body)
    return shifts.askColleague(shiftId, content, GUEST_ID)
  }),
  shiftRoute('tool', (body) => {
    const { shiftId, tool } = parseShiftTool(body)
    return shifts.useTool(shiftId, tool, GUEST_ID)
  }),
  shiftRoute('hint', (body) => {
    const { shiftId } = parseShiftId(body)
    return shifts.hint(shiftId, GUEST_ID)
  }),
  shiftRoute('nudge', (body) => {
    const { shiftId } = parseShiftId(body)
    return shifts.nudge(shiftId, GUEST_ID)
  }),
  shiftRoute('decide', (body) => {
    const { shiftId, decision } = parseShiftDecision(body)
    return shifts.decide(shiftId, decision, GUEST_ID)
  }),
  shiftRoute('next', (body) => {
    const { shiftId } = parseShiftId(body)
    return shifts.nextCall(shiftId, GUEST_ID)
  }),
  shiftRoute('complete', (body) => {
    const { shiftId } = parseShiftId(body)
    return shifts.completeAndRecord(shiftId, GUEST_ID, attempts)
  }),
]
