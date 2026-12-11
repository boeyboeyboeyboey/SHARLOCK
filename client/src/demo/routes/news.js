import { NewsError, parseNewsQuery } from '../../../../server/src/modules/news/policy.js'
import { createNewsService } from '../../../../server/src/modules/news/service.js'

// no store and no news connection: the service answers with its labelled sample edition
const store = {
  async read() {
    return null
  },
  async reserve() {},
  async write() {},
}
const provider = {
  configured: false,
  fetchEdition() {
    throw new Error('the demo has no news connection')
  },
}
const service = createNewsService({ store, provider })

async function handleNews({ query }) {
  try {
    const data = await service.get(parseNewsQuery(Object.fromEntries(query)))
    return { status: 200, data }
  } catch (error) {
    if (!(error instanceof NewsError)) throw error
    const data = { error: { code: error.code, message: error.message } }
    if (error.retryAt) data.refreshAvailableAt = new Date(error.retryAt).toISOString()
    return { status: error.status, data }
  }
}

export const routes = [{ method: 'GET', path: /^\/news$/, handler: handleNews }]
