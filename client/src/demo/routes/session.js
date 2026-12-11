import { avatarPresets } from '../../../../server/src/modules/auth/avatars.js'
import { equippedFrom } from '../../../../server/src/modules/wardrobe/catalog.js'

// mirrors the auth serializeUser shape for a guest student
const GUEST_ID = '0123456789abcdef01234567'
const DEMO_CLASS = Object.freeze({
  id: '0123456789abcdef01234568',
  cohortId: '0123456789abcdef01234569',
  cohortName: 'Demo class',
  institutionName: 'Demo institution',
  status: 'active',
  cohortStatus: 'active',
  institutionStatus: 'active',
  decision: null,
})

function guestUser() {
  return {
    id: GUEST_ID,
    email: 'guest@demo.invalid',
    username: 'Guest',
    avatarId: avatarPresets[0].id,
    globalRoles: ['student'],
    howToPlayDismissed: [],
    wardrobe: equippedFrom({}),
  }
}

function pageNumber(query) {
  const page = Number(query.get('page') ?? 1)
  return Number.isInteger(page) && page > 0 ? page : 1
}

export const routes = [
  {
    method: 'GET',
    path: /^\/auth\/session$/,
    handler: () => ({ status: 200, data: { user: guestUser() } }),
  },
  {
    method: 'GET',
    path: /^\/auth\/csrf$/,
    handler: () => ({ status: 200, data: { csrfToken: 'demo-csrf-token' } }),
  },
  {
    method: 'GET',
    path: /^\/me\/memberships$/,
    handler: ({ query }) => {
      const page = pageNumber(query)
      return {
        status: 200,
        data: { memberships: page === 1 ? [{ ...DEMO_CLASS }] : [], page, total: 1 },
      }
    },
  },
  {
    method: 'GET',
    path: /^\/me\/enrollment$/,
    // a student with an active class has finished onboarding and holds no pending invitation
    handler: () => ({ status: 200, data: { onboardingCompleted: true, hasInvitation: false } }),
  },
]
